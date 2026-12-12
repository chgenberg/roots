import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  PROXY_CLIENT_IP_HEADER,
  PROXY_SECRET_HEADER,
  createChainShapeSampler,
  describeChainShape,
  traceClientIp,
  type ClientIpTrace,
} from "@roots/contracts";

/**
 * Hur länge vi väntar på backend innan vi ger upp. Måste vara längre än de
 * långsammaste legitima anropen men klart kortare än undicis default, så
 * användaren får ett riktigt felmeddelande i stället för ett rått "fetch
 * failed".
 *
 * Taket är per rutt, inte globalt. Webbläsaren går alltid via den här proxyn
 * (`getBrowserApiBase()` returnerar "/api"), så ett globalt tak på 25 s klippte
 * håranalysen — den får ta 120 s på API-sidan och användaren fick en 504
 * medan API:et fortfarande arbetade.
 */
const DEFAULT_TIMEOUT_MS = Number(process.env.API_PROXY_TIMEOUT_MS) || 25_000;

/**
 * Håranalysen: API:et tillåter OPENAI_HAIR_ANALYSIS_TIMEOUT_MS (120 s) med ett
 * hårt tak på 180 s. Vi lägger oss strax ovanför taket så att API:ets eget
 * timeout-svar hinner fram — då får användaren dess felmeddelande i stället
 * för vårt 504.
 */
const HAIR_ANALYSIS_TIMEOUT_MS =
  Number(process.env.API_PROXY_AI_TIMEOUT_MS) || 185_000;

/** Övriga AI-rutter: chat/streaming avbryts av API:et efter ~30 s. */
const AI_TIMEOUT_MS = 60_000;

function timeoutForPath(backendPath: string): number {
  if (backendPath.startsWith("/v1/ai/hair-analysis")) {
    return HAIR_ANALYSIS_TIMEOUT_MS;
  }
  if (backendPath.startsWith("/v1/ai/")) return AI_TIMEOUT_MS;
  if (
    backendPath.includes("/conductor-desks/") &&
    (backendPath.endsWith("/chat") || backendPath.endsWith("/group"))
  ) {
    return AI_TIMEOUT_MS;
  }
  if (backendPath.endsWith("/conductor-desks/group")) return AI_TIMEOUT_MS;
  return DEFAULT_TIMEOUT_MS;
}

/** Hono API root (no `/v1` suffix), e.g. https://roots-xxx.up.railway.app */
export function getBackendBase(): string {
  const b =
    process.env.API_BACKEND_URL ||
    process.env.API_URL ||
    "http://127.0.0.1:4000";
  return b.replace(/\/$/, "");
}

/** Strip Domain / relax SameSite so the browser stores the cookie on the web origin. */
export function rewriteSetCookieForBrowser(cookie: string): string {
  let c = cookie.trim();
  c = c.replace(/;\s*Domain=[^;]*/gi, "");
  c = c.replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
  return c;
}

/**
 * Headers som bara den här proxyn får sätta mot API:t. Det webbläsaren
 * skickar i dem släpps aldrig igenom.
 */
const CLIENT_ADDRESS_HEADERS = new Set([
  "x-forwarded-for",
  "x-real-ip",
  PROXY_CLIENT_IP_HEADER,
  PROXY_SECRET_HEADER,
]);

type EnvLike = Record<string, string | undefined>;

/**
 * Det API:t får veta om klientens adress.
 *
 * Adressen räknas ur kedjan i `x-forwarded-for` från höger, förbi betrodda
 * proxyer (se `traceClientIp` i `@roots/contracts`), så att det klienten
 * själv skrivit i headern aldrig väljs. Den skickas som enda post i
 * `x-forwarded-for`. Är `INTERNAL_PROXY_SECRET` satt skickas den dessutom i en
 * egen header tillsammans med hemligheten: då vet API:t att adressen kommer
 * från webben och inte från någon som anropar API:t direkt.
 *
 * `TRUSTED_PROXY_HOPS` överstyr uträkningen om den är satt, och
 * `TRUSTED_PROXY_CIDRS` lägger till betrodda proxynät.
 */
export function clientAddressHeaders(
  incoming: Headers,
  env: EnvLike = process.env
): { headers: Record<string, string>; trace: ClientIpTrace } {
  const trace = traceClientIp({
    forwardedFor: incoming.get("x-forwarded-for"),
    cfConnectingIp: incoming.get("cf-connecting-ip"),
    trustedProxyCidrs: env.TRUSTED_PROXY_CIDRS,
    trustedProxyHops: env.TRUSTED_PROXY_HOPS,
  });

  const headers: Record<string, string> = {};
  if (trace.ip) headers["x-forwarded-for"] = trace.ip;
  const secret = env.INTERNAL_PROXY_SECRET?.trim();
  if (secret) {
    headers[PROXY_SECRET_HEADER] = secret;
    if (trace.ip) headers[PROXY_CLIENT_IP_HEADER] = trace.ip;
  }
  return { headers, trace };
}

// Modulen kan laddas en gång per rutt (/api/v1 och /api/trpc). Tillståndet
// ligger på globalThis så att loggraden ändå kommer högst en gång per process.
const diagnostics = ((
  globalThis as typeof globalThis & {
    __rootsProxyDiagnostics?: {
      sampler: ReturnType<typeof createChainShapeSampler>;
      warnedMissingSecret: boolean;
    };
  }
).__rootsProxyDiagnostics ??= {
  sampler: createChainShapeSampler(),
  warnedMissingSecret: false,
});

/**
 * Högst en rad var tionde minut om hur kedjan ser ut: antal poster, typ per
 * post och var `cf-connecting-ip` hör hemma. Inga adresser. Raden är till för
 * att bekräfta i driftloggen att antagandena om proxykedjan håller.
 */
function logChainShape(trace: ClientIpTrace, env: EnvLike = process.env): void {
  const hasSecret = Boolean(env.INTERNAL_PROXY_SECRET?.trim());
  if (!hasSecret && env.NODE_ENV === "production" && !diagnostics.warnedMissingSecret) {
    diagnostics.warnedMissingSecret = true;
    console.warn(
      "[proxy] INTERNAL_PROXY_SECRET saknas. API:t litar då inte på adressen härifrån utan räknar själv, och spärrarna per adress kan delas av alla besökare. Sätt samma värde på webben och API:t."
    );
  }
  const report = diagnostics.sampler.record(describeChainShape(trace));
  if (report) {
    console.info(
      `[proxy] klientadress, kedjans form: ${JSON.stringify({
        ...report,
        hemlighet: hasSecret ? "satt" : "saknas",
      })}`
    );
  }
}

export async function proxyRequestToBackend(
  req: NextRequest,
  backendPath: string
): Promise<Response> {
  const search = req.nextUrl.search;
  const target = `${getBackendBase()}${backendPath}${search}`;

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    const l = key.toLowerCase();
    if (
      l === "host" ||
      l === "connection" ||
      l === "content-length" ||
      l === "transfer-encoding" ||
      l === "cookie" ||
      // Sätts om nedan, se clientAddressHeaders().
      CLIENT_ADDRESS_HEADERS.has(l)
    ) {
      return;
    }
    headers.set(key, value);
  });

  // API:et räknar alla spärrar per adress på det som skickas här
  // (inloggningsförsök, registrering, kassa, AI-budgetar). `x-forwarded-for`
  // är inte förbjuden i fetch-specen, så en webbläsare kan sätta den själv.
  // Vidarebefordrade vi headern rakt igenom räckte det att räkna upp ett tal
  // per anrop för att kringgå samtliga gränser.
  const client = clientAddressHeaders(req.headers);
  for (const [name, value] of Object.entries(client.headers)) {
    headers.set(name, value);
  }
  logChainShape(client.trace);

  const cookieHeader =
    req.headers.get("cookie") ||
    req.cookies
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
  if (cookieHeader) {
    headers.set("Cookie", cookieHeader);
  }

  const init: RequestInit = {
    method: req.method,
    headers,
    redirect: "manual",
    // Utan egen timeout ärver vi undicis headers-timeout: anropet hänger ~30 s
    // och kastar sedan ett rått "fetch failed" som blir en 500 för användaren.
    // Hellre ett tydligt 504 i tid — men taket måste rymma rutten, se
    // timeoutForPath().
    signal: AbortSignal.timeout(timeoutForPath(backendPath)),
  };

  if (!["GET", "HEAD"].includes(req.method)) {
    const buf = await req.arrayBuffer();
    if (buf.byteLength > 0) init.body = buf;
  }

  let res: Response;
  try {
    res = await fetch(target, init);
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    console.error(
      `[proxy] ${req.method} ${backendPath} ${timedOut ? "timeout" : "misslyckades"}`,
      err
    );
    const localeHeader = req.headers.get("x-roots-locale");
    const en = localeHeader === "en";
    return NextResponse.json(
      {
        error: timedOut
          ? en
            ? "The server did not respond in time. Please try again."
            : "Servern svarade inte i tid. Försök igen."
          : en
            ? "Could not reach the server. Please try again."
            : "Kunde inte nå servern. Försök igen.",
      },
      { status: timedOut ? 504 : 502 }
    );
  }

  const outHeaders = new Headers();
  res.headers.forEach((value, key) => {
    const l = key.toLowerCase();
    if (l === "set-cookie") return;
    if (l === "content-encoding" || l === "transfer-encoding") return;
    outHeaders.append(key, value);
  });

  const cookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie")
        ? [res.headers.get("set-cookie")!]
        : [];

  for (const c of cookies) {
    outHeaders.append("Set-Cookie", rewriteSetCookieForBrowser(c));
  }

  return new NextResponse(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: outHeaders,
  });
}
