import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { bodyLimit } from "hono/body-limit";
import { trpcHandler } from "./trpc/handler";
import { fortnoxWebhook } from "./routes/fortnox-webhook";
import { aiChat } from "./routes/ai-chat";
import { hairAnalysis } from "./routes/hair-analysis";
import { publicChat } from "./routes/public-chat";
import { auth } from "./routes/auth";
import { shop } from "./routes/shop";
import { checkout } from "./routes/checkout";
import { dashboard } from "./routes/dashboard";
import { chat } from "./routes/chat";
import { settlement } from "./routes/settlement";
import { payoutsRoute } from "./routes/payouts";
import { internalCron } from "./routes/internal-cron";
import { sharing } from "./routes/sharing";
import { bankid } from "./routes/bankid";
import { contact } from "./routes/contact";
import { portal } from "./routes/portal";
import { calculatorAdmin } from "./routes/calculator-admin";
import { calculator } from "./routes/calculator";
import { association } from "./routes/association";
import { sales } from "./routes/sales";
import { admin } from "./routes/admin";
import { orchestratorAdmin } from "./routes/orchestrator";
import { conductorAdmin } from "./routes/conductor";
import { refundsAdmin } from "./routes/refunds";
import { warehouseAdmin } from "./routes/warehouse";
import { todayAdmin } from "./routes/today";
import { orgFinanceAdmin } from "./routes/org-finance";
import { adminAccounts } from "./routes/admin-accounts";
import { reviewer } from "./routes/reviewer";
import { notifications } from "./routes/notifications";
import { preview } from "./routes/preview";
import { clientErrors } from "./routes/client-errors";
import { trafficTelemetry } from "./routes/traffic";
import { outreach } from "./routes/outreach";
import { brand } from "./routes/brand";
import { securityHeaders } from "./middleware/security-headers";
import { resolveUiLocale, uiError } from "./lib/ui-locale";
import { mfaRequired } from "./middleware/mfa-required";
import { generateCsrfToken, verifyCsrfToken } from "./lib/csrf";
import { checkReadiness } from "./lib/health-checks";
import { captureException } from "./lib/sentry";
import { childLogger } from "./lib/logger";
import { getSession, SESSION_COOKIE_NAME as ACTUAL_SESSION_COOKIE_NAME } from "./lib/session";

const errLog = childLogger("hono-error");

export const app = new Hono();

app.use("*", logger());
app.use("*", securityHeaders);

/**
 * Tak för request-body.
 *
 * Varje handler anropar `c.req.json()` på en obegränsad ström. Storleks-
 * kontrollerna som finns ligger EFTER parsningen — t.ex. hår-analysens
 * bildtak i routes/hair-analysis.ts — så en oautentiserad POST med en
 * flerhundra-megabyte-body tar minnet i containern innan kontrollen ens hinner
 * köra. Taket sätts därför här, innan kroppen läses.
 *
 * Bilduppladdningen (base64 i JSON) behöver mer utrymme än övriga endpoints,
 * och säljar-importen tar upp till 2000 rader, så de får egna gränser.
 */
const MB = 1024 * 1024;
const bodyLimitFor = (mb: number) =>
  bodyLimit({
    maxSize: mb * MB,
    onError: (c) =>
      c.json({ error: uiError(resolveUiLocale(c), "requestTooLarge") }, 413),
  });

// Ett enda tak per request. Registrerar vi flera `app.use` körs de alla, och
// då skulle det generella taket avvisa de endpoints som medvetet får mer.
const defaultLimit = bodyLimitFor(1);
const largeLimits: Array<[RegExp, ReturnType<typeof bodyLimitFor>]> = [
  // Hår-analysen skickar två bilder som base64 i JSON.
  [/^\/v1\/ai\/hair-analysis$/, bodyLimitFor(8)],
  // Säljar-importen tar upp till 2000 rader.
  [/^\/v1\/dashboard\/team\/[^/]+\/sellers\/import$/, bodyLimitFor(4)],
  // Feedback-skärmdumpar (PNG/JPEG upp till 3.5 MB).
  [/^\/v1\/reviewer\/upload$/, bodyLimitFor(4)],
  // Lead-listor som Excel (base64 i JSON). Den nationella listan är ~1 MB.
  [/^\/v1\/outreach\/senders\/[^/]+\/import$/, bodyLimitFor(15)],
];

app.use("*", (c, next) => {
  const match = largeLimits.find(([re]) => re.test(c.req.path));
  return (match ? match[1] : defaultLimit)(c, next);
});

/**
 * MASTERPLAN_01 KC8.8 + Sentry user-context: tagg:a varje request med
 * en kort request-id och, om en session-cookie finns, läs session så
 * vi kan bifoga userId/role till framtida felrapporter.
 *
 * Vi sätter värdena på `c` så `onError` nedan kan plocka ut dem
 * synchronously utan ny Redis-fråga i 500-pathen. Sessionsläsning är
 * best-effort — Redis-fel ska inte blocka requests.
 */
// P2.40 (audit 2026-05-26): cookienamnet här var fel — den faktiska
// sessionscookien heter `rootsSessionId` (se lib/session.ts) men
// Sentry-context-middleware:n läste från `roots_session` så
// userId/role/orgId saknades på alla 500-rapporter. Vi importerar
// nu det auktoritativa namnet från session.ts så de aldrig glider isär.
const SENTRY_SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME || ACTUAL_SESSION_COOKIE_NAME;

app.use("*", async (c, next) => {
  // 8 hex chars = 4 bytes; tillräckligt unikt för att korsreferera
  // mellan API-pino-log och Sentry/web-error-toast.
  const reqId =
    c.req.header("x-request-id") ||
    Math.random().toString(16).slice(2, 10);
  c.set("requestId" as never, reqId as never);
  c.header("x-request-id", reqId);

  const cookie = c.req.header("cookie") || "";
  const match = cookie.match(new RegExp(`${SENTRY_SESSION_COOKIE_NAME}=([^;]+)`));
  if (match) {
    try {
      const session = await getSession(match[1]);
      if (session) {
        c.set(
          "sessionUser" as never,
          {
            userId: session.userId,
            role: session.role,
            orgId: session.orgId,
          } as never
        );
      }
    } catch {
      // Redis hick — ignorera så att routen kör vidare. /me-handlern
      // får själva detektera saknad session.
    }
  }

  return next();
});
app.use(
  "*",
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3003",
    credentials: true,
  })
);

const CSRF_SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_EXEMPT_PATHS = [
  "/v1/integrations/fortnox/webhook",
  // Stripe pushes checkout.session.completed here. Auth is the
  // Stripe-Signature HMAC inside the route handler.
  "/v1/checkout/webhook/stripe",
  "/health",
  // Sprint D: Railway/Cloud Run/k8s liveness + readiness probes never
  // carry a CSRF token. They're GET-only so the safe-method check
  // already lets them through, but listing them here documents intent
  // and protects against accidental method changes later.
  "/healthz",
  "/readyz",
  // Preview gate: served before the visitor has the chance to fetch
  // a CSRF token (the gate page is the very first thing they see).
  // Protected instead by per-IP rate limits in routes/preview.ts.
  "/v1/preview/unlock",
  "/v1/preview/waitlist",
  "/v1/preview/waitlist/complete",
  // MASTERPLAN_01 KC2.7 + P3.30 (audit 2026-05-26): interna cron-jobb
  // triggas av Railway cron eller GitHub Actions med Bearer-token.
  // Tidigare exempterades hela /v1/internal/cron-prefixet, vilket gjorde
  // att framtida endpoints under den prefixen automatiskt ärvde CSRF-
  // bypass. Listet är nu explicit per-endpoint så nya rutter måste
  // läggas till medvetet och granskas separat.
  "/v1/internal/cron/deletion-purge",
  "/v1/internal/cron/lead-retention",
  "/v1/internal/cron/monitoring-check",
  "/v1/internal/cron/orchestrator-heartbeat",
  "/v1/internal/cron/payment-reconcile",
  // Felrapportering från webben. Ett fel kan inträffa innan sidan hunnit
  // hämta en CSRF-token — och en global-error-boundary har ofta ingen
  // fungerande app kvar att hämta den med. Att kräva token här skulle
  // betyda att vi missar precis de allvarligaste felen. Skyddet är i
  // stället hårt tak per IP i routes/client-errors.ts, och det finns
  // inget tillstånd att ändra: endpointen skriver bara till Sentry.
  "/v1/telemetry/client-errors",
  // Anonym besöksstatistik via sendBeacon, se routes/traffic.ts. Samma
  // resonemang: ingen session, inget tillstånd att ändra, tak per IP.
  "/v1/telemetry/traffic",
];

// Pre-push fix 2026-05-26: tidigare användes startsWith vilket gjorde
// att en framtida endpoint som t.ex. /v1/internal/cron/deletion-purge-
// backup automatiskt skulle ärva CSRF-undantaget utan att läggas till
// i listan. Exact match tvingar in oss till medvetna review-beslut.
const CSRF_EXEMPT_PATH_SET = new Set(CSRF_EXEMPT_PATHS);

// Scout fix 2026-05-26 (Auth-H2): tidigare släpptes ALLA muterande
// requests igenom utan token om NODE_ENV !== "production". Det gjorde
// staging/dev trivialt CSRF-bart. Vi enforcar nu alltid när NODE_ENV
// inte är "test" (vitest sätter "test" vid setup), så pnpm dev får
// samma policy som prod. Tester som behöver bypass ska sätta header
// eller köra mot dedikerad fixture.
const CSRF_ENFORCEMENT_DISABLED = process.env.NODE_ENV === "test";

app.use("*", async (c, next) => {
  if (CSRF_SAFE_METHODS.has(c.req.method)) return next();
  if (CSRF_EXEMPT_PATH_SET.has(c.req.path)) return next();

  const token = c.req.header("x-csrf-token");
  if (token && verifyCsrfToken(token)) return next();

  if (CSRF_ENFORCEMENT_DISABLED) return next();
  return c.json({ error: "Invalid or missing CSRF token." }, 403);
});

// Efter CSRF, före rutterna: en administratörsroll som kräver tvåfaktor men
// saknar den får bara nå sig själv och registreringsflödet.
app.use("*", mfaRequired);

app.get("/", (c) =>
  c.json({
    name: "Roots Nordic API",
    version: "1.0.0",
    status: "ok",
    docs: "/health",
  })
);

app.get("/health", (c) =>
  c.json({ status: "ok", timestamp: new Date().toISOString() })
);

// Sprint D: split the legacy `/health` into Kubernetes-style probes.
// `/health` stays for back-compat with any external monitors.
//
// /healthz — LIVENESS: does the process respond at all? No external
// deps touched so a flapping DB/Redis can NEVER trigger a restart loop.
app.get("/healthz", (c) =>
  c.json({ status: "ok", timestamp: new Date().toISOString() })
);

// /readyz — READINESS: pings DB + Redis with a strict timeout. 503 if
// either is down so a load balancer can drain the instance.
app.get("/readyz", async (c) => {
  const report = await checkReadiness();
  if (!report.ok) {
    // Detaljerna (drivrutinens felmeddelande) kan innehålla host- och
    // databasnamn. De hör i loggen, inte i ett publikt svar — endpointen är
    // Railways healthcheck och därmed nåbar utan autentisering.
    childLogger("readyz").error({ report }, "readiness check failed");
  }
  return c.json(
    {
      status: report.ok ? "ok" : "degraded",
      db: report.db.ok,
      redis: report.redis.ok,
    },
    report.ok ? 200 : 503
  );
});

app.get("/v1/csrf-token", (c) => {
  return c.json({ token: generateCsrfToken() });
});

app.route("/v1/auth", auth);
app.route("/v1/shop", shop);
app.route("/v1/checkout", checkout);
app.route("/v1/dashboard", dashboard);
app.route("/v1/chat", chat);
app.route("/v1/settlement", settlement);
app.route("/v1/payouts", payoutsRoute);
app.route("/v1/internal/cron", internalCron);
app.route("/v1/sharing", sharing);
app.route("/v1/bankid", bankid);
app.route("/v1/contact", contact);
app.route("/v1/portal/calculators", calculatorAdmin);
app.route("/v1/portal", portal);
app.route("/v1/calculator", calculator);
app.route("/v1/association", association);
app.route("/v1/sales", sales);
app.route("/v1/admin", admin);
app.route("/v1/admin", orchestratorAdmin);
app.route("/v1/admin", conductorAdmin);
app.route("/v1/admin", refundsAdmin);
app.route("/v1/admin/warehouse", warehouseAdmin);
app.route("/v1/admin", todayAdmin);
app.route("/v1/admin", orgFinanceAdmin);
app.route("/v1/admin", adminAccounts);
app.route("/v1/reviewer", reviewer);
app.route("/v1/notifications", notifications);
app.route("/v1/preview", preview);
app.route("/v1/telemetry", clientErrors);
app.route("/v1/telemetry", trafficTelemetry);
app.route("/v1/outreach", outreach);
app.route("/v1/brand", brand);
app.route("/v1/integrations/fortnox", fortnoxWebhook);

const v1Ai = new Hono();
v1Ai.route("/", aiChat);
v1Ai.route("/", hairAnalysis);
v1Ai.route("/", publicChat);
app.route("/v1/ai", v1Ai);

app.all("/trpc/*", trpcHandler);

// Sprint D+1: central error handler. Hono swallows route exceptions by
// default and returns 500 with no body — opaque both for users and for
// our incident response. We:
//   1. Log a single structured pino line so it shows up in Railway.
//   2. Forward to Sentry with route + method tags for grouping.
//   3. Return a stable JSON shape so the frontend's `apiFetch` can
//      surface a non-empty `error` field.
// We intentionally do NOT leak the original error message in
// production — could expose stack/internal table names.
app.onError((err, c) => {
  const isProd = process.env.NODE_ENV === "production";
  const reqId = c.get("requestId" as never) as string | undefined;
  const sessionUser = c.get("sessionUser" as never) as
    | { userId: string; role: string; orgId: string | null }
    | undefined;

  errLog.error(
    {
      err,
      path: c.req.path,
      method: c.req.method,
      reqId,
      userId: sessionUser?.userId,
      role: sessionUser?.role,
    },
    "unhandled route error"
  );

  // MASTERPLAN_01 KC8 ops-hardening: enrich Sentry-events med
  // request-id + (när inloggad) userId/role/orgId. Tidigare gav
  // Sentry en helt anonymisera-d 500 utan vägen tillbaka till
  // användarens incident-ticket; nu kan supporten klistra in
  // x-request-id-headern och hitta exakt event.
  captureException(err, {
    tags: {
      route: c.req.path,
      method: c.req.method,
      ...(reqId ? { reqId } : {}),
      ...(sessionUser?.role ? { role: sessionUser.role } : {}),
    },
    extra: {
      ...(sessionUser
        ? {
            userId: sessionUser.userId,
            orgId: sessionUser.orgId,
          }
        : {}),
    },
  });
  return c.json(
    {
      error: isProd
        ? "Internal server error"
        : err instanceof Error
          ? err.message
          : String(err),
      ...(reqId ? { requestId: reqId } : {}),
    },
    500
  );
});

export type AppType = typeof app;
