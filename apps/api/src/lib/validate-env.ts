/**
 * Production env-validation (Sprint D — Prod-konfig).
 *
 * Runs once at API boot before we accept HTTP traffic. In `NODE_ENV=
 * production` it fails fast with a clear, single-line error if any
 * required variable is missing OR if it looks like the still-unrotated
 * dev placeholder. Outside of production it just logs warnings so
 * `pnpm dev` keeps working with the example values.
 *
 * Why a separate module:
 *   - Some env-vars are guarded individually (`csrf.ts` already throws
 *     on missing `CSRF_SECRET`), but those checks happen lazily on first
 *     use. We want the orchestrator to see the failure during boot so
 *     it can roll the deploy back BEFORE a single user request runs.
 *   - Centralised list = a single place to update when a new credential
 *     becomes mandatory.
 *
 * Categories:
 *   - REQUIRED:    boot fails (prod) / loud warning (dev)
 *   - RECOMMENDED: warn in prod, silent in dev (feature degrades cleanly)
 *   - PLACEHOLDER_PATTERNS: substrings that signal "this is the example
 *     value, please rotate me before going live"
 */

import { childLogger } from "./logger";

const log = childLogger("env");

interface EnvVar {
  name: string;
  /** Hint about what this controls — surfaces in the error message. */
  purpose: string;
}

/**
 * Variables WITHOUT which the API cannot safely serve a production
 * request. Refusing to boot is the right call:
 *   - `DATABASE_URL` — no DB, no anything.
 *   - `REDIS_URL` — sessions require Redis in prod (see session.ts).
 *   - `CSRF_SECRET` — mintable tokens without a secret = trivial CSRF.
 *   - `CORS_ORIGIN` — wrong CORS = either broken site or open API.
 *   - `NEXT_PUBLIC_SITE_URL` — used in Stripe redirect / email links.
 */
const REQUIRED_IN_PROD: ReadonlyArray<EnvVar> = [
  { name: "DATABASE_URL", purpose: "Postgres connection string" },
  { name: "REDIS_URL", purpose: "Redis connection (sessions, rate-limit)" },
  { name: "CSRF_SECRET", purpose: "HMAC secret for CSRF tokens" },
  { name: "CORS_ORIGIN", purpose: "Allowed browser origin for /v1/* calls" },
  {
    name: "NEXT_PUBLIC_SITE_URL",
    purpose: "Canonical site URL used in payment redirects + emails",
  },
  // P1.8 (audit 2026-05-26): SESSION_SECRET används idag som
  // fallback-HMAC i deletion-tokens.ts och order-view-tokens.ts. Om
  // varken DELETION_TOKEN_SECRET eller ORDER_VIEW_TOKEN_SECRET finns
  // ramlar koden tillbaka hit. Måste finnas i prod så vi inte minter
  // signaturer mot en hårdkodad dev-default.
  {
    name: "SESSION_SECRET",
    purpose: "HMAC base for deletion-cancel + order-view tokens (fallback when dedicated secrets saknas)",
  },
  // Scout fix 2026-05-26 (Integration CRIT-email + post-deploy 2026-05-26):
  // RESEND_API_KEY hanteras conditionally längre ner — required när
  // FEATURE_EMAIL_DISABLED inte är "true". Annars blev en "Stripe+mail
  // off"-deploy en boot-loop bara för att man inte hunnit konfa Resend.
  //
  // STRIPE_WEBHOOK_SECRET krävs när STRIPE_SECRET_KEY är sk_live_ —
  // se checkEnv. Testnyckel varnas. Utan secret blir ordrar PAID bara
  // om bekräftelsesidan öppnas.
];

/**
 * Variables that gate optional integrations. Missing → feature is off,
 * not a boot failure. Logged once at startup so ops can see at a glance
 * what's been wired up in this environment.
 */
const RECOMMENDED_IN_PROD: ReadonlyArray<EnvVar> = [
  {
    name: "OPENAI_API_KEY",
    purpose: "Hair-analysis vision + Open Claw assistant (AI features off without it)",
  },
  // MASTERPLAN_01 KC8.1: utan dessa går inga riktiga betalningar genom
  // Stripe i prod. Saknas de bör vi varna högt vid boot så ops vet att
  // checkout är degraderad.
  {
    name: "STRIPE_SECRET_KEY",
    purpose: "Stripe secret key (sk_test_… / sk_live_…) — utan denna kan inga checkout-sessions skapas",
  },
  {
    name: "FORTNOX_WEBHOOK_SECRET",
    purpose: "HMAC verification of Fortnox invoice webhooks (no fallback)",
  },
  {
    // Audit 2.43 (2026-05-26): runtime-koden i invoicing/index.ts
    // läser FORTNOX_ACCESS_TOKEN. Tidigare warnade vi på fel namn
    // (FORTNOX_TOKEN) vilket gjorde att Fortnox-onboarding glided
    // igenom validate-env men sedan föll tillbaka till NullProvider.
    name: "FORTNOX_ACCESS_TOKEN",
    purpose: "Bearer-token för Fortnox API. Om FORTNOX_ENABLED=true men token saknas degraderas vi tyst till NullProvider",
  },
  {
    name: "SENTRY_DSN",
    purpose: "Error tracking + alerting (no DSN → uncaught errors only land in stdout)",
  },
  // P3.52 (audit 2026-05-26): INTERNAL_CRON_TOKEN är RECOMMENDED, inte
  // REQUIRED. Anledning: vi vill INTE blockera API-boot på Railway om
  // ops råkar saknas variabel — då blir det boot-loop och hela sajten
  // går ner. Istället låter vi internal-cron.ts svara 503 vid
  // anropet (se internal-cron.ts authorize()), så att synthetic-checken
  // larmar utan att äta hela trafiken. Lägg till variabeln i Railway
  // INNAN ni schemalägger cron-jobben.
  {
    name: "INTERNAL_CRON_TOKEN",
    purpose: "Bearer-token för /v1/internal/cron/* — utan denna failar cron-jobben med 503 men API:t bootar fortfarande",
  },
  // Valfri: utan den räknar API:t klientens adress ur sin egen kedja och
  // litar inte på adressen webben skickar. Allt fungerar, men spärrarna per
  // adress kan då delas av alla besökare.
  {
    name: "INTERNAL_PROXY_SECRET",
    purpose: "Delad hemlighet med tjänsten web (samma värde på båda) — utan den litar API:t inte på webbens uträknade klientadress för spärrarna per adress",
  },
];

/**
 * MASTERPLAN_01 KC8.1: vissa optional integrationer måste fail-fast i
 * prod när de är explicit enabled men misconfigured. Annars degraderar
 * vi tyst (NullProvider, skip-webhook etc.) och fakturor skapas aldrig.
 */
interface ConditionalRequirement {
  enabledByEnv: string;
  enabledValue: string;
  requires: ReadonlyArray<EnvVar>;
}

const CONDITIONAL_REQUIREMENTS: ReadonlyArray<ConditionalRequirement> = [
  {
    enabledByEnv: "FORTNOX_ENABLED",
    enabledValue: "true",
    requires: [
      // Audit 2.43: matchar invoicing/index.ts som läser
      // FORTNOX_ACCESS_TOKEN. Felaktig FORTNOX_TOKEN-validering
      // tidigare lät Fortnox bli silent NullProvider.
      { name: "FORTNOX_ACCESS_TOKEN", purpose: "Fortnox bearer-token" },
      { name: "FORTNOX_CLIENT_SECRET", purpose: "Fortnox client secret" },
    ],
  },
];

/**
 * Strings that strongly suggest someone deployed `.env.example` without
 * rotating the placeholders. Case-insensitive substring match against
 * each REQUIRED var's value.
 */
const PLACEHOLDER_PATTERNS: ReadonlyArray<string> = [
  "change-me",
  "REPLACE-ME",
  "your-",
  "stub",
  "dev-csrf-secret",
];

function looksLikePlaceholder(value: string): boolean {
  const lower = value.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((p) => lower.includes(p.toLowerCase()));
}

interface ValidationReport {
  ok: boolean;
  missing: string[];
  placeholders: string[];
  recommendedMissing: string[];
  /** Vars som krävs pga en aktiverad feature (ex: FORTNOX_ENABLED=true). */
  conditionalMissing: string[];
  /**
   * Variabler som var för sig ser rätt ut men tillsammans är fel — eller
   * dev-genvägar som aldrig får vara på i prod.
   */
  conflicts: string[];
}

/** Normaliserar en URL till "https://host" för jämförelse. */
function originOf(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

/**
 * Korskontroller.
 *
 * Varje variabel kan vara satt och ändå ge en trasig produktion, för det
 * som gör dem rätt är hur de förhåller sig till varandra. Ett CORS_ORIGIN
 * som inte matchar NEXT_PUBLIC_SITE_URL ger en sajt där varje inloggning
 * tystnar i preflight — allt ser konfigurerat ut, inget fungerar. Den
 * klassen av fel är dyrast att felsöka i efterhand och billigast att
 * stoppa vid boot.
 *
 * Här ligger också dev-genvägarna: stubbad Stripe, osignerade webhooks,
 * Redis avstängt, demoskrivningar. De är rimliga lokalt och oacceptabla i
 * prod, så de fäller bootan i stället för att ligga kvar och glömmas.
 */
function crossCheck(env: NodeJS.ProcessEnv): string[] {
  const conflicts: string[] = [];

  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim();
  const corsOrigin = env.CORS_ORIGIN?.trim();

  if (siteUrl) {
    const site = originOf(siteUrl);
    if (!site) {
      conflicts.push(
        `NEXT_PUBLIC_SITE_URL är inte en giltig absolut URL ("${siteUrl}"). Förväntat format: https://roots.nu`
      );
    } else {
      if (!site.startsWith("https://")) {
        conflicts.push(
          `NEXT_PUBLIC_SITE_URL måste vara https i prod (är "${site}"). Stripe-redirects och e-postlänkar bygger på den.`
        );
      }
      if (corsOrigin) {
        // CORS_ORIGIN kan vara kommaseparerad lista.
        const allowed = corsOrigin
          .split(",")
          .map((o) => originOf(o))
          .filter((o): o is string => o !== null);
        if (allowed.length === 0) {
          conflicts.push(
            `CORS_ORIGIN innehåller inga giltiga origins ("${corsOrigin}").`
          );
        } else if (!allowed.includes(site)) {
          conflicts.push(
            `CORS_ORIGIN (${allowed.join(", ")}) saknar NEXT_PUBLIC_SITE_URL:s origin (${site}). ` +
              "Webben kommer få CORS-fel på varje /v1-anrop."
          );
        }
      }
    }
  }

  // Hemligheter: för korta secrets ger signaturer som går att brute-forca,
  // och samma värde på två secrets betyder att en läcka blir två.
  const secretMinLength = 32;
  const secrets = [
    "CSRF_SECRET",
    "SESSION_SECRET",
    "DELETION_TOKEN_SECRET",
    "ORDER_VIEW_TOKEN_SECRET",
    "PASSWORD_RESET_TOKEN_SECRET",
    "INTERNAL_CRON_TOKEN",
    "INTERNAL_PROXY_SECRET",
  ];
  const seen = new Map<string, string>();
  for (const name of secrets) {
    const value = env[name]?.trim();
    if (!value) continue;
    if (value.length < secretMinLength) {
      conflicts.push(
        `${name} är bara ${value.length} tecken. Minst ${secretMinLength} krävs (openssl rand -hex 32).`
      );
    }
    const previous = seen.get(value);
    if (previous) {
      conflicts.push(
        `${name} har samma värde som ${previous}. Använd separata hemligheter så en läcka inte blir två.`
      );
    } else {
      seen.set(value, name);
    }
  }

  // Dev-genvägar som aldrig får följa med till prod.
  const forbiddenWhenTrue: ReadonlyArray<[string, string]> = [
    [
      "REDIS_DISABLED",
      "Sessioner, rate-limits och settlement-lås kräver Redis i prod.",
    ],
    [
      "ROOTS_STRIPE_STUB",
      "Stubbad Stripe markerar ordrar som betalda utan att pengar rört sig.",
    ],
    [
      "ROOTS_ALLOW_UNSIGNED_STRIPE_WEBHOOK",
      "Utan HMAC kan vem som helst markera en order som PAID.",
    ],
    [
      "ROOTS_ALLOW_DEMO_WRITES",
      "Demokonton skulle kunna skriva i skarp data.",
    ],
    [
      "SCHEDULER_DISABLED",
      "Utan schemaläggaren körs inga cron-jobb (avräkning, retention).",
    ],
  ];
  for (const [name, why] of forbiddenWhenTrue) {
    if (env[name]?.trim().toLowerCase() === "true") {
      conflicts.push(`${name}=true är inte tillåtet i produktion. ${why}`);
    }
  }

  // MFA_REQUIRED_ROLES ersätter standardrollerna, den lägger inte till. En
  // tom lista, en felstavad roll eller en lista utan INTERNAL_ADMIN tar därför
  // bort tvåfaktor från kontot som ser allt. Osatt variabel ger
  // standardrollerna, se mfa.ts.
  const mfaRoles = env.MFA_REQUIRED_ROLES;
  if (mfaRoles !== undefined) {
    const named = mfaRoles
      .split(",")
      .map((role) => role.trim().toUpperCase())
      .filter(Boolean);
    if (!named.includes("INTERNAL_ADMIN")) {
      conflicts.push(
        "MFA_REQUIRED_ROLES är satt utan INTERNAL_ADMIN, vilket stänger av tvåfaktor för intern admin. " +
          "Ta bort variabeln för standardrollerna, eller låt listan innehålla INTERNAL_ADMIN (t.ex. INTERNAL_ADMIN,SALES_ADMIN)."
      );
    }
  }

  // Demokonton i prod kräver ett eget, starkt lösenord — se auth.ts.
  if (env.ROOTS_ENABLE_DEMO_ACCOUNTS?.trim().toLowerCase() === "true") {
    const demoPw = env.ROOTS_DEMO_PASSWORD?.trim();
    if (!demoPw || demoPw.length < 12) {
      conflicts.push(
        "ROOTS_ENABLE_DEMO_ACCOUNTS=true kräver ROOTS_DEMO_PASSWORD med minst 12 tecken. " +
          "Utan det är demokontona avstängda och inloggningen misslyckas ändå."
      );
    }
  }

  return conflicts;
}

/** Pure function so tests can drive it without touching `process.exit`. */
export function checkEnv(
  env: NodeJS.ProcessEnv,
  isProd: boolean
): ValidationReport {
  const missing: string[] = [];
  const placeholders: string[] = [];
  const recommendedMissing: string[] = [];
  const conditionalMissing: string[] = [];
  const conflicts: string[] = crossCheck(env);

  for (const v of REQUIRED_IN_PROD) {
    const raw = env[v.name];
    if (!raw || raw.trim() === "") {
      missing.push(`${v.name} (${v.purpose})`);
      continue;
    }
    if (isProd && looksLikePlaceholder(raw)) {
      placeholders.push(`${v.name} (${v.purpose})`);
    }
  }

  if (isProd) {
    for (const v of RECOMMENDED_IN_PROD) {
      const raw = env[v.name];
      if (!raw || raw.trim() === "" || looksLikePlaceholder(raw)) {
        recommendedMissing.push(`${v.name} (${v.purpose})`);
      }
    }

    for (const cr of CONDITIONAL_REQUIREMENTS) {
      const flagRaw = env[cr.enabledByEnv]?.trim().toLowerCase();
      if (flagRaw !== cr.enabledValue) continue;
      for (const v of cr.requires) {
        const raw = env[v.name];
        if (!raw || raw.trim() === "" || looksLikePlaceholder(raw)) {
          conditionalMissing.push(
            `${v.name} (${v.purpose}) — krävs när ${cr.enabledByEnv}=${cr.enabledValue}`
          );
        }
      }
    }

    // P1.7 (audit 2026-05-26): preview-gate-lösenord måste finnas i
    // prod om inte gaten explicit är avstängd via
    // PREVIEW_GATE_DISABLED=true. Annars defaultade vi tidigare till
    // ett hårdkodat lösenord vilket både gate:ade publika sajten
    // bakom ett gissningsbart secret och blockerade crawlers.
    const gateDisabled = env.PREVIEW_GATE_DISABLED?.trim().toLowerCase() === "true";
    if (!gateDisabled) {
      const pw = env.SITE_PREVIEW_PASSWORD;
      if (!pw || pw.trim() === "" || looksLikePlaceholder(pw)) {
        conditionalMissing.push(
          "SITE_PREVIEW_PASSWORD (Lösenord till pre-launch-gaten) — krävs när PREVIEW_GATE_DISABLED inte är 'true'"
        );
      }
    }

    // Post-deploy fix 2026-05-26: RESEND_API_KEY var hårt REQUIRED men
    // det blockerade boot för deploys som inte vill skicka mail än
    // (staging-miljöer, pre-launch). Vi gör det conditional på
    // FEATURE_EMAIL_DISABLED. Default = email på → krav på nyckel
    // (annars MockEmailSender = silent failure). Opt-out via
    // FEATURE_EMAIL_DISABLED=true → vi tillåter att bootta utan nyckel,
    // men email/index.ts faller tillbaka till mock och loggar varning.
    const emailDisabled =
      env.FEATURE_EMAIL_DISABLED?.trim().toLowerCase() === "true";
    if (!emailDisabled) {
      const apiKey = env.RESEND_API_KEY;
      if (!apiKey || apiKey.trim() === "" || looksLikePlaceholder(apiKey)) {
        conditionalMissing.push(
          "RESEND_API_KEY (Transactional email) — krävs när FEATURE_EMAIL_DISABLED inte är 'true'. " +
            "Sätt nyckeln för riktig mail, eller FEATURE_EMAIL_DISABLED=true för att tillfälligt stänga av mail."
        );
      }
    }

    const stripeKey = env.STRIPE_SECRET_KEY?.trim();
    if (stripeKey) {
      const hmac = env.STRIPE_WEBHOOK_SECRET;
      const webhookMissing =
        !hmac || hmac.trim() === "" || looksLikePlaceholder(hmac);
      if (webhookMissing && stripeKey.startsWith("sk_live_")) {
        conditionalMissing.push(
          "STRIPE_WEBHOOK_SECRET (HMAC-verifiering av Stripe webhooks) — krävs när STRIPE_SECRET_KEY är sk_live_. " +
            "Utan den markeras ordrar PAID bara om bekräftelsesidan öppnas."
        );
      } else if (webhookMissing) {
        recommendedMissing.push(
          "STRIPE_WEBHOOK_SECRET (HMAC-verifiering av Stripe webhooks). " +
            "Testnyckel får boota utan den; live-nyckel får inte."
        );
      }
    }
  }

  // In dev, REQUIRED is "soft": we log warnings but `ok` stays true so
  // `pnpm dev` doesn't break for first-time contributors who haven't
  // copied `.env.example` yet.
  const ok = isProd
    ? missing.length === 0 &&
      placeholders.length === 0 &&
      conditionalMissing.length === 0 &&
      conflicts.length === 0
    : true;
  return {
    ok,
    missing,
    placeholders,
    recommendedMissing,
    conditionalMissing,
    conflicts,
  };
}

/**
 * Boot-time entry point. Call once from `index.ts` before `serve()`.
 * Logs are line-oriented so Railway/Cloud Run console viewers don't wrap.
 */
export function validateEnvOrExit(): void {
  const isProd = process.env.NODE_ENV === "production";
  const report = checkEnv(process.env, isProd);

  if (report.recommendedMissing.length > 0) {
    log.warn(
      { recommendedMissing: report.recommendedMissing },
      `${report.recommendedMissing.length} recommended env-vars missing — related features are disabled`
    );
  }

  if (report.missing.length > 0) {
    if (isProd) {
      log.error(
        { missing: report.missing },
        "Required env-vars missing — refusing to start"
      );
      process.exit(1);
    } else {
      log.warn(
        { missing: report.missing },
        "Required env-vars missing (would refuse to start in production)"
      );
    }
  }

  if (report.placeholders.length > 0) {
    if (isProd) {
      log.error(
        { placeholders: report.placeholders },
        "Required env-vars contain dev placeholders — refusing to start"
      );
      process.exit(1);
    } else {
      log.warn(
        { placeholders: report.placeholders },
        "Env-vars contain dev placeholders (rotate before going live)"
      );
    }
  }

  // MASTERPLAN_01 KC8.1: conditional misconfig (t.ex. FORTNOX_ENABLED=true
  // utan token) ska fail-fast i prod, inte degradera tyst.
  if (report.conditionalMissing.length > 0) {
    if (isProd) {
      log.error(
        { conditionalMissing: report.conditionalMissing },
        "Activated integration is misconfigured — refusing to start"
      );
      process.exit(1);
    } else {
      log.warn(
        { conditionalMissing: report.conditionalMissing },
        "Activated integration is misconfigured (would refuse to start in production)"
      );
    }
  }

  if (report.conflicts.length > 0) {
    if (isProd) {
      log.error(
        { conflicts: report.conflicts },
        "Env-vars conflict or contain unsafe dev overrides — refusing to start"
      );
      process.exit(1);
    } else {
      // Lokalt är flera av de här flaggorna avsiktliga (REDIS_DISABLED,
      // korta dev-secrets). Debug i stället för warn så dev-loggen inte
      // fylls med brus vi lärt oss att ignorera.
      log.debug(
        { conflicts: report.conflicts },
        "Env-vars would be rejected in production"
      );
    }
  }

  if (report.ok && isProd) {
    log.info("env validation passed — all required production vars set");
  }
}
