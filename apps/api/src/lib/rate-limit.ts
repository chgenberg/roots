import { createHash } from "node:crypto";
import { redis } from "./redis";
import { childLogger } from "./logger";
import { ipRateKey } from "./client-ip";

const log = childLogger("rate-limit");
const IS_PROD = process.env.NODE_ENV === "production";

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInSeconds: number;
  /** True when the limit decision was a degraded-mode fallback (Redis down). */
  degraded?: boolean;
}

/**
 * MASTERPLAN_01 KC5.2: fail-CLOSED i prod.
 *
 * Tidigare: Redis-hick → `allowed: true` på allt → obegränsad public-chat,
 * hair-analysis och login. Kostnadsexplosion + möjlig brute-force.
 *
 * Nu:
 *   - prod: Redis-error → `allowed: false` med kort retryAfter (30 s).
 *     Logga en warn så ops ser. Klienten ser "tjänsten tillfälligt
 *     överbelastad" istället för obegränsad åtkomst.
 *   - dev: behåll fail-open så `pnpm dev` funkar utan Redis.
 */
export async function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  try {
    const redisKey = `rl:${key}`;

    const current = await redis.incr(redisKey);
    if (current === 1) {
      await redis.expire(redisKey, windowSeconds);
    }

    const ttl = await redis.ttl(redisKey);

    return {
      allowed: current <= maxAttempts,
      remaining: Math.max(0, maxAttempts - current),
      resetInSeconds: ttl > 0 ? ttl : windowSeconds,
    };
  } catch (err) {
    // Nyckeln innehåller adress och ibland e-post. Bara spärrens namn loggas.
    const bucket = key.split(":")[0];
    if (IS_PROD) {
      log.error(
        { err, bucket },
        "rate-limit Redis lookup failed — failing closed"
      );
      return { allowed: false, remaining: 0, resetInSeconds: 30, degraded: true };
    }
    log.warn({ err, bucket }, "rate-limit Redis unavailable — allowing in dev");
    return {
      allowed: true,
      remaining: maxAttempts,
      resetInSeconds: windowSeconds,
      degraded: true,
    };
  }
}

const LOGIN_WINDOW_S = 15 * 60;
const LOGIN_ACCOUNT_MAX_FAILED = 50;

const loginKey = (ip: string, email: string) => `login:${ipRateKey(ip)}:${email}`;
const loginAccountKey = (email: string) => `login-account:${email}`;
const KNOWN_ADDRESS_TTL_S = 30 * 24 * 60 * 60;
const knownAddressKey = (ip: string, email: string) =>
  `login-known:${createHash("sha256").update(`${ipRateKey(ip)}:${email}`).digest("hex")}`;

async function isKnownAddress(ip: string, email: string): Promise<boolean> {
  try {
    return (await redis.exists(knownAddressKey(ip, email))) === 1;
  } catch {
    return false;
  }
}

// Räknaren kan ha gått ut under försöket. Då finns inget att lämna tillbaka,
// och en ny nyckel utan utgångstid får inte skapas.
const RELEASE_ATTEMPT = `
local n = tonumber(redis.call('get', KEYS[1]))
if n and n > 0 then return redis.call('decr', KEYS[1]) end
return 0`;

/** Tar bort ett försök ur räknaren när det visat sig vara rätt. */
async function releaseAttempt(key: string): Promise<void> {
  try {
    await redis.eval(RELEASE_ATTEMPT, 1, `rl:${key}`);
  } catch (err) {
    log.warn({ err, bucket: key.split(":")[0] }, "rate-limit release failed");
  }
}

async function clearAttempts(...keys: string[]): Promise<void> {
  try {
    await redis.del(...keys.map((k) => `rl:${k}`));
  } catch (err) {
    log.warn({ err, bucket: keys[0]?.split(":")[0] }, "rate-limit reset failed");
  }
}

/**
 * Inloggningsförsök: 5 per kvart för en adress mot ett konto, och 50
 * misslyckade i timmen mot kontot oavsett adress. Taket för kontot gäller inte
 * en adress där ägaren loggat in de senaste 30 dagarna, så att någon annans
 * försök inte stänger ute ägaren. Försöket räknas innan
 * lösenordet prövas, så att många samtidiga anrop inte slipper förbi.
 * `releaseLoginAttempt` lämnar tillbaka det när lösenordet var rätt.
 */
export async function loginRateLimit(
  ip: string,
  email: string
): Promise<RateLimitResult> {
  const perAddress = await checkRateLimit(loginKey(ip, email), 5, LOGIN_WINDOW_S);
  if (!perAddress.allowed) return perAddress;
  const perAccount = await checkRateLimit(
    loginAccountKey(email),
    LOGIN_ACCOUNT_MAX_FAILED,
    60 * 60
  );
  if (perAccount.allowed || (await isKnownAddress(ip, email))) return perAddress;
  // Ett stoppat försök prövar inget lösenord och räknas därför inte.
  await releaseAttempt(loginAccountKey(email));
  return perAccount;
}

/** Lösenordet var rätt: försöket räknas inte som misslyckat mot kontot. */
export async function releaseLoginAttempt(email: string): Promise<void> {
  await releaseAttempt(loginAccountKey(email));
}

/** Inloggningen är klar: adressens räknare börjar om och adressen räknas som ägarens. */
export async function clearLoginAttempts(ip: string, email: string): Promise<void> {
  await clearAttempts(loginKey(ip, email));
  try {
    await redis.set(knownAddressKey(ip, email), "1", "EX", KNOWN_ADDRESS_TTL_S);
  } catch (err) {
    log.warn({ err }, "known login address not saved");
  }
}

/** Nytt lösenord via mejlet: det nya ska gå att använda direkt. */
export async function clearLoginLimits(ip: string, email: string): Promise<void> {
  await clearAttempts(loginKey(ip, email), loginAccountKey(email));
}

/**
 * MASTERPLAN_01 KC2.9: cap 5 registrations per hour per IP. Stops
 * trivial signup floods that would otherwise spam our email sender
 * (welcome emails ut till slumpmässiga adresser = bounce-rate ↑ =
 * Resend-domänen flaggas). Per-IP räcker som första lager; per-email
 * dedupe sker redan i `users`-tabellen via UNIQUE-constraint.
 */
export async function registrationRateLimit(ip: string): Promise<RateLimitResult> {
  const key = `register:${ipRateKey(ip)}`;
  return checkRateLimit(key, 5, 60 * 60); // 5 per hour per IP
}

/**
 * Registrering via lagets inbjudningslänk. Ett helt lag registrerar sig ofta
 * på samma träning och samma wifi, alltså från en adress: cirka 40 personer
 * på en timme, och varje försök räknas, även de som faller på ett fält som
 * saknas. 120 ger tre försök per person. Utan giltig länk skapas inget konto
 * och inget mejl skickas, så taket öppnar inte för registrering utan
 * inbjudan. Registrering av förening har kvar sitt eget, lägre tak.
 */
export async function inviteRegistrationRateLimit(ip: string): Promise<RateLimitResult> {
  return checkRateLimit(`register-invite:${ipRateKey(ip)}`, 120, 60 * 60);
}

/**
 * Tak per lag för konton som skapas via inbjudningslänken, oavsett adress.
 * En länk som hamnat fel ska inte kunna fylla laget med konton och skicka
 * välkomstmejl i vårt namn från många adresser samtidigt. 100 i timmen är
 * mer än dubbelt så mycket som ett lag som registrerar sig på en kväll, och
 * 150 per dygn hindrar att samma länk töms timme efter timme.
 */
export async function inviteRegistrationTeamRateLimit(
  teamId: string
): Promise<RateLimitResult> {
  const hourly = await checkRateLimit(`register-invite-team:${teamId}`, 100, 60 * 60);
  if (!hourly.allowed) return hourly;
  return checkRateLimit(`register-invite-team-day:${teamId}`, 150, 24 * 60 * 60);
}

/**
 * Lösenordsbyte kräver nuvarande lösenord, vilket gör endpointen till ett
 * orakel för den som redan kapat en session. Utan tak kan den gissa fritt.
 */
export async function changePasswordRateLimit(
  userId: string
): Promise<RateLimitResult> {
  return checkRateLimit(`chpw:${userId}`, 5, 15 * 60); // 5 per 15 min
}

/**
 * TOTP-försök. En sexsiffrig kod har en miljon möjliga värden och fönstret
 * ±1 gör tre av dem giltiga samtidigt, så utan tak är andra faktorn i
 * praktiken bara en fördröjning. Taket räknas per konto OCH per IP, så att
 * en angripare inte kan sprida gissningarna över många adresser.
 */
export async function mfaAttemptRateLimit(
  ip: string,
  userId: string
): Promise<RateLimitResult> {
  const perUser = await checkRateLimit(`mfa:user:${userId}`, 8, 15 * 60);
  if (!perUser.allowed) return perUser;
  return checkRateLimit(`mfa:ip:${ipRateKey(ip)}`, 30, 15 * 60);
}

/** Rätt kod: kontots räknare börjar om och försöket räknas inte mot adressen. */
export async function clearMfaAttempts(ip: string, userId: string): Promise<void> {
  await clearAttempts(`mfa:user:${userId}`);
  await releaseAttempt(`mfa:ip:${ipRateKey(ip)}`);
}

/** Begäran om återställningslänk — per IP och per e-post. */
export async function passwordResetRequestRateLimit(
  ip: string,
  email: string
): Promise<RateLimitResult> {
  return checkRateLimit(`pwreset-req:${ipRateKey(ip)}:${email}`, 5, 60 * 60);
}

/**
 * Inlösen av återställningstoken — bromsar token-gissning.
 *
 * 30 per timme och adress: varje försök räknas, även ett nytt lösenord som
 * inte uppfyller kraven, och flera i samma lag kan byta lösenord från samma
 * wifi. Länken är signerad och går inte att gissa sig till i den takten.
 */
export async function passwordResetConfirmRateLimit(
  ip: string
): Promise<RateLimitResult> {
  return checkRateLimit(`pwreset-confirm:${ipRateKey(ip)}`, 30, 60 * 60);
}

export async function aiRateLimit(userId: string): Promise<RateLimitResult> {
  const key = `ai:${userId}`;
  return checkRateLimit(key, 30, 60); // 30 requests per minute
}

/** Public hair-analysis endpoint — tight limit per IP */
export async function hairAnalysisIpRateLimit(ip: string): Promise<RateLimitResult> {
  const key = `hair:${ipRateKey(ip)}`;
  return checkRateLimit(key, 15, 24 * 60 * 60); // 15 per 24h per IP
}

/**
 * Föreningskalkylatorns publika lead-capture. Den publika sidan är ogated
 * så en bot kan annars spamma in falska leads till säljaren. 10 per timme
 * per IP räcker gott för en legitim förening som testräknar ett par gånger.
 */
export async function calculatorLeadRateLimit(ip: string): Promise<RateLimitResult> {
  const key = `calc-lead:${ipRateKey(ip)}`;
  return checkRateLimit(key, 10, 60 * 60); // 10 per hour per IP
}

/**
 * Scout fix 2026-05-26 (AI-CRIT-01): per-IP/per-user-budgetar räcker
 * inte mot distribuerad abuse (botnet med N IPs × 15 vision/dag =
 * okontrollerad OpenAI-faktura). Vi adderar ett GLOBALT dygnstak
 * per AI-yta som hard-stop på request-nivå. Konfigurerbart via env
 * så ops kan justera utan deploy.
 *
 *   AI_GLOBAL_CHAT_DAILY_CAP        (default 5 000)
 *   AI_GLOBAL_VISION_DAILY_CAP      (default 300)
 *
 * Taken sänktes 2026-08-03: 50 000 chattsvar och 2 000 vision-anrop per
 * dygn är inte ett kostnadstak för ett bolag av vår storlek, det är ett
 * teoretiskt maxtak. Ett dygn på taket ska kosta något vi kan bära utan
 * att bli förvånade. Höj medvetet när trafiken motiverar det.
 *
 * Bucket-key inkluderar UTC-datum så räknaren auto-rullar varje
 * midnatt utan att vi behöver ttl:a manuellt.
 */
function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function readCap(envName: string, defaultValue: number): number {
  const raw = process.env[envName];
  if (!raw) return defaultValue;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : defaultValue;
}

export async function aiGlobalChatDailyCap(): Promise<RateLimitResult> {
  const cap = readCap("AI_GLOBAL_CHAT_DAILY_CAP", 5_000);
  const key = `ai-global:chat:${todayUtcKey()}`;
  return checkRateLimit(key, cap, 26 * 60 * 60); // TTL > 24h så vi inte tappar mätning vid DST/restart
}

export async function aiGlobalVisionDailyCap(): Promise<RateLimitResult> {
  const cap = readCap("AI_GLOBAL_VISION_DAILY_CAP", 300);
  const key = `ai-global:vision:${todayUtcKey()}`;
  return checkRateLimit(key, cap, 26 * 60 * 60);
}

/**
 * P2.42 (audit 2026-05-26): /v1/checkout/create var helt
 * unrate-limit:ad. En enkel skript-spam mot publika personal
 * shop-slugs kunde skapa tusentals PENDING-orders + Stripe-sessions
 * per minut → Stripe-quota brann + databasen växte med skräp.
 *
 * 120 försök per timme per IP: en adress kan vara ett helt klubbhus eller
 * en mobiloperatörs delade adress, inte bara en familj. 40 köpare med tre
 * försök var ryms, medan ett skript stannar vid två ordrar i minuten.
 */
export async function checkoutCreateRateLimit(ip: string): Promise<RateLimitResult> {
  const key = `checkout:${ipRateKey(ip)}`;
  return checkRateLimit(key, 120, 60 * 60); // 120 per hour per IP
}

/**
 * P2.41 (audit 2026-05-26): /v1/auth/cancel-deletion var
 * unrate-limit:ad. Eftersom endpointen tar en token i URLen kan en
 * angripare med token-leak bombardera oss för att höra "ja" eller
 * "nej" på olika kandidater. Dessutom kan en angripare som lärt sig
 * URL-format försöka brute-force HMAC:en via timing-bias. 10 per
 * 10 minuter per IP är generöst för en legitim användare.
 */
export async function deletionCancelRateLimit(ip: string): Promise<RateLimitResult> {
  const key = `cancel-deletion:${ipRateKey(ip)}`;
  return checkRateLimit(key, 10, 10 * 60); // 10 per 10 min per IP
}

/**
 * P3.25 (audit 2026-05-26): BankID-endpoints var publika utan rate limit.
 * En angripare kunde spam:a auth/start/collect/cancel och bränna
 * provider-quotan.
 *
 * Pre-push fix 2026-05-26: tidigare delade /auth/start, /auth/collect
 * och /auth/cancel samma bucket (`bankid:{ip}` 30/5min). Normal
 * collect-polling kör var 2:e sekund → 30 polls = 60s, sedan blir
 * användarens egen autentisering rate-limited mitt i BankID-flödet.
 * Lös genom att skilja på endpoint-typ: start/cancel är dyra (kallar
 * provider) men ovanliga, collect är billig men frekvent.
 */
export async function bankidStartRateLimit(
  ip: string,
): Promise<RateLimitResult> {
  // start + cancel räknas ihop: en användare som öppnar appen,
  // ångrar sig, försöker igen ska få några försök innan vi stoppar.
  const key = `bankid:start:${ipRateKey(ip)}`;
  return checkRateLimit(key, 20, 5 * 60); // 20 starts/cancels per 5 min per IP
}

export async function bankidCollectRateLimit(
  ip: string,
): Promise<RateLimitResult> {
  // Collect poll:as var 2:e sekund och kan i BankID-flödet pågå
  // upp till 180s = max ~90 polls per försök. 300/5min ger ~3 fulla
  // försök parallellt utan att låsa ute legitima användare.
  const key = `bankid:collect:${ipRateKey(ip)}`;
  return checkRateLimit(key, 300, 5 * 60);
}

/** @deprecated använd bankidStartRateLimit eller bankidCollectRateLimit. */
export async function bankidRateLimit(ip: string): Promise<RateLimitResult> {
  return bankidStartRateLimit(ip);
}

/** Nya inbjudningar till lagledare: högst 60 i timmen och förening. */
export async function teamInviteCreateRateLimit(orgId: string): Promise<RateLimitResult> {
  return checkRateLimit(`team-invite-create:${orgId}`, 60, 60 * 60);
}

/** Skicka igen: högst 5 per 10 minuter och inbjudan. */
export async function teamInviteResendRateLimit(
  inviteId: string
): Promise<RateLimitResult> {
  const key = `team-invite-resend:${inviteId}`;
  return checkRateLimit(key, 5, 10 * 60);
}

/**
 * Högst ett utskick i minuten per inbjudan. Räknas först när mejlet
 * faktiskt ska gå, så att ett försök som stoppas av något annat inte
 * spärrar nästa.
 */
export async function teamInviteResendCooldown(
  inviteId: string
): Promise<RateLimitResult> {
  return checkRateLimit(`team-invite-resend-minute:${inviteId}`, 1, 60);
}

/**
 * Vårdnadshavarens länk, läsning och svar, räknat per länk (hashen, aldrig
 * själva länken). Länken är 32 slumpade byte och går inte att gissa, så en
 * spärr per adress skyddar inget. Den hade dessutom delats av alla
 * vårdnadshavare så länge API:t inte får besökarens adress från webben, och
 * en enda besökare hade kunnat stänga sidan för alla.
 */
export async function guardianApprovalRateLimit(tokenHash: string): Promise<RateLimitResult> {
  return checkRateLimit(`guardian-approval:${tokenHash}`, 30, 10 * 60);
}

/** Säljarens "skicka igen" till vårdnadshavaren: tre mejl per dygn. */
export async function guardianApprovalResendRateLimit(
  userId: string
): Promise<RateLimitResult> {
  return checkRateLimit(`guardian-approval-resend:${userId}`, 3, 24 * 60 * 60);
}

/**
 * Ändrad adress till vårdnadshavaren: eget tak, så att den som skickat om
 * till en felskriven adress ändå kan rätta den samma dag.
 */
export async function guardianAddressChangeRateLimit(
  userId: string
): Promise<RateLimitResult> {
  return checkRateLimit(`guardian-approval-address:${userId}`, 3, 24 * 60 * 60);
}

/**
 * P3.59 (audit 2026-05-26): /v1/auth/delete-account verifierade
 * lösenord men hade ingen throttle utöver session-auth. Stulen session
 * → online password guessing. 5 försök per 15 min per user.
 */
export async function deleteAccountRateLimit(
  userId: string
): Promise<RateLimitResult> {
  const key = `delete-account:${userId}`;
  return checkRateLimit(key, 5, 15 * 60);
}

/**
 * P3.60 (audit 2026-05-26): internal cron Bearer-validation returnerade
 * bara 401 utan throttling. Kort token → online guessing. 10 fel per
 * 15 min per IP innan vi failar closed på den IP:n.
 */
export async function internalCronFailRateLimit(
  ip: string
): Promise<RateLimitResult> {
  const key = `internal-cron-fail:${ipRateKey(ip)}`;
  return checkRateLimit(key, 10, 15 * 60);
}
