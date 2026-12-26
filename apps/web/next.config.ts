import type { NextConfig } from "next";
import { resolve } from "node:path";
import { LOCALE_PREFIXES } from "@roots/contracts";

/** Adressen på alla språk: `/shop/:path*`, `/en/shop/:path*`, … */
const PREFIXES = ["", ...LOCALE_PREFIXES];
const onEveryLocale = (path: string) => PREFIXES.map((prefix) => `${prefix}${path}`);

const SHOP_PATH_PATTERNS = onEveryLocale("/shop/:path*");
const SHOP_ROBOTS_TAG = "noindex, nofollow";
// Vårdnadshavarens godkännande visar barnets namn och födelseår.
const GUARDIAN_APPROVAL_PATH_PATTERNS = onEveryLocale("/godkann/:path*");

const nextConfig: NextConfig = {
  output: "standalone",
  // Dölj Next.js dev-indikatorn (nere till vänster) — den ska inte synas
  // i demofilm-inspelningar. Ingen effekt i produktion.
  devIndicators: false,
  transpilePackages: ["@roots/ui", "@roots/contracts"],
  webpack(config, { isServer, webpack }) {
    // Webbläsaren får danska, norska och finska i egna skript, bara på sidor
    // på det språket (src/i18n/text-pack.ts), i stället för i varje sidas JS.
    if (!isServer) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /\/translation-source$/,
          resolve(__dirname, "src/i18n/translation-source.browser.ts")
        )
      );
    }
    return config;
  },
  typescript: {
    // P2.38 (audit 2026-05-26): vi vill att build alltid type-checkar.
    // Tidigare lät vi Dockerfile sätta SKIP_TYPECHECK=true permanent
    // → typfel kunde åka rakt ut i prod-image. Nu kräver vi att opt-
    // out:en är en explicit env (ROOTS_FORCE_SKIP_TYPECHECK) och vi
    // håller SKIP_TYPECHECK kvar bara för retro-kompatibilitet
    // medan vi rullar ut nya Dockerfiles. Hela CI/CD bör i normalfall
    // ha varken satt så typecheck körs.
    ignoreBuildErrors:
      process.env.SKIP_TYPECHECK === "true" ||
      process.env.ROOTS_FORCE_SKIP_TYPECHECK === "true",
  },
  eslint: {
    // P2.39 (audit 2026-05-26): aktivera ESLint under next build.
    // Tidigare ignoreDuringBuilds: true → no-floating-promise,
    // exhaustive-deps, no-explicit-any landade tyst i prod. Kan
    // opt-as via ROOTS_FORCE_SKIP_LINT under akut hotfix.
    ignoreDuringBuilds: process.env.ROOTS_FORCE_SKIP_LINT === "true",
  },
  images: {
    remotePatterns: [],
    // Bildoptimeringen körs i samma container som resten av sajten och har
    // ingen egen CPU att ta av. Tidigare kodade den AVIF i 3840 px ur 5 MB-
    // källor, vilket tog längre tid än Railways 300-sekundersgräns: klienten
    // fick 502 och kodningen låste CPU:n så att kön bakom den — inklusive
    // logotypen — också föll. Tre justeringar håller varje kodning under en
    // sekund.
    //
    // 1. WebP i stället för AVIF. AVIF ger ca 20 % mindre filer men kodar en
    //    tiopotens långsammare, och det är kodningstiden som fäller oss.
    formats: ["image/webp"],
    // 2. Inget 3840. Största variant blir 2048, vilket täcker en 1024 px bred
    //    yta på dubbel pixeltäthet. Källbilderna är ändå bara 2400 px breda,
    //    så 3840 var uppskalning av något vi inte har.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    // 3. Behåll det som kodats. Standard är 60 sekunder, så en bild som ingen
    //    råkar begära under en minut kodas om från grunden nästa gång.
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  async headers() {
    // P2.37 (audit 2026-05-26): CSP är nu enforced.
    //
    // Tidigare körde vi report-only vilket inte stoppade XSS-payloads
    // utan bara loggade dem. Vi tillåter Plausible och Sentry.
    // `'unsafe-inline'` på script är fortfarande
    // tyvärr nödvändigt p.g.a. Next.js inline-bootstrap; planerad
    // upgrade till nonce/hash gör att vi kan ta bort det senare.
    //
    // Sätt `ROOTS_CSP_REPORT_ONLY=true` i staging för att kunna iterera
    // utan att bryta checkout. I prod är policyn alltid enforced.
    //
    // P3.49 (audit 2026-05-26): `'unsafe-eval'` behövs bara av
    // Next.js dev-server (HMR + react-refresh). Ta bort den i
    // produktion så att en eventuell XSS inte kan svänga till eval-
    // baserad RCE.
    // P3.50 (audit 2026-05-26): bibehåller `'unsafe-inline'` på
    // script-src tills vi kan rulla ut nonce-baserad CSP. Planen
    // är att en framtida middleware injicerar per-request nonce
    // och vi då kan lägga till 'strict-dynamic'. För nu är allow-
    // listan över Plausible/Sentry den faktiska kontrollen.
    const isProd = process.env.NODE_ENV === "production";
    const scriptSrc = [
      "script-src",
      "'self'",
      "'unsafe-inline'",
      ...(!isProd ? ["'unsafe-eval'"] : []),
      "https://plausible.io",
      "https://*.sentry.io",
      "https://www.googletagmanager.com",
    ].join(" ");

    const cspDirectives = [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com",
      "font-src 'self' data:",
      "connect-src 'self' https://*.railway.app https://plausible.io https://*.sentry.io https://*.ingest.sentry.io https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
      "frame-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self' https://checkout.stripe.com",
      "object-src 'none'",
      // P3.50 (audit 2026-05-26): explicit worker-src så att Service
      // Workers inte kan injiceras från tredje part.
      "worker-src 'self' blob:",
      // P3.50 (audit 2026-05-26): manifest-src för PWA-säkerhet.
      "manifest-src 'self'",
      "upgrade-insecure-requests",
    ];
    const cspValue = cspDirectives.join("; ");
    const cspHeaderKey =
      process.env.ROOTS_CSP_REPORT_ONLY === "true"
        ? "Content-Security-Policy-Report-Only"
        : "Content-Security-Policy";

    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            // P3.51 (audit 2026-05-26): utöka deny-list till sensorer
            // vi inte använder.
            // Pre-push fix 2026-05-26: tidigare hade vi `payment=()`
            // Hosted Stripe Checkout körs på checkout.stripe.com.
            value:
              "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.stripe.com\"), usb=(), accelerometer=(), gyroscope=(), magnetometer=(), interest-cohort=()",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          // P3.51 (audit 2026-05-26): Cross-Origin Opener Policy isolerar
          // browsing-context från popups (skydd mot Spectre + tab-
          // napping). `same-origin` är säker eftersom vi själva inte
          // litar på cross-origin window-handlar.
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          // P3.51 (audit 2026-05-26): Cross-Origin Resource Policy gör
          // att andra origins inte kan embed:a våra svar (skydd mot
          // ClickJacking-liknande exfiltrering). Stripe Checkout är
          // hosted redirect, inte iframe på vår sida, så same-site är OK.
          {
            key: "Cross-Origin-Resource-Policy",
            value: "same-site",
          },
          // OBS: vi sätter MEDVETET inte Cross-Origin-Embedder-Policy
          // (COEP). COEP kräver att alla externa resurser exponerar
          // CORP-headers eller använder credentialless mode, vilket
          // skulle bryta tredjeparts-embeds. Stripe Checkout är hosted
          // redirect så COEP kan införas senare efter audit.
          {
            key: cspHeaderKey,
            value: cspValue,
          },
        ],
      },
      // Säljarnas butiker ska inte synas i sökmotorer (säljarna är ofta
      // barn). robots.txt släpper in robotarna så att delningskortet byggs
      // och `noindex` blir läst; headern gäller även när metataggen inte
      // hinner renderas, och för allt under butiken.
      ...SHOP_PATH_PATTERNS.map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: SHOP_ROBOTS_TAG }],
      })),
      ...GUARDIAN_APPROVAL_PATH_PATTERNS.map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: SHOP_ROBOTS_TAG }],
      })),
    ];
  },
  async redirects() {
    return PREFIXES.map((prefix) => ({
      source: `${prefix}/guider/jamfor-godisforsaljning`,
      destination: `${prefix}/guider/foreningsforsaljning`,
      permanent: true,
    }));
  },
};

export default nextConfig;
