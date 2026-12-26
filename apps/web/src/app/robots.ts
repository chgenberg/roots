import type { MetadataRoute } from "next";
import { LOCALE_PREFIXES, resolveCanonicalSiteUrl } from "@roots/contracts";

const BASE_URL = resolveCanonicalSiteUrl();

// Läs grindflaggan vid varje anrop, inte vid bygget.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  // Så länge preview-grinden är på skrivs varje publik sida om till
  // grindsidan. Då ska inget indexeras, annars hamnar grinden i sökresultaten.
  if (process.env.PREVIEW_GATE_DISABLED !== "true") {
    return { rules: [{ userAgent: "*", disallow: ["/"] }] };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        // Säljarnas butiker är inte sökbara: säljarna är ofta barn och
        // butiken delas med länk och QR-kod, inte via sökmotorer. Butikerna
        // står ändå inte här. Robotarna som bygger delningskortet (Facebook,
        // Messenger, X) läser robots.txt, och en spärrad butik delas då utan
        // namn och bild. Sökmotorerna måste dessutom kunna hämta sidan för
        // att se `noindex`. Spärren är metataggen i butikens layout och
        // headern X-Robots-Tag i next.config.ts.
        //
        // Inloggade ytor, interna verktyg, inloggningssidor och butikens
        // kassa, bekräftelse och ordersida är stängda.
        //
        // AI-crawlers (GPTBot, ClaudeBot, Google-Extended m.fl.) tillåts
        // medvetet på publik marknadsföring — intentional LLM SEO. De
        // träffas av samma disallow-lista nedan för auth/kassa/portal.
        disallow: [
          "/api/",
          "/trpc/",
          "/portal/",
          "/forening/",
          "/lag/",
          "/min-shop/",
          // P3.57 (audit 2026-05-26): /konto/avbryt-radering länkar
          // innehåller HMAC-token; crawler-besök som följer länken
          // riskerar att aktivera token:en eller exponera den i logs.
          "/konto/",
          // Vårdnadshavarens godkännande: token i länken, barnets namn på sidan.
          "/godkann/",
          ...LOCALE_PREFIXES.map((prefix) => `${prefix}/godkann/`),
          "/login",
          "/registrera",
          "/glomt-losenord",
          "/aterstall-losenord",
          "/preview-gate",
          "/kalkylator/",
          // Kassa, bekräftelse och ordersida, även under språkprefix
          // (Google stödjer * i robots.txt).
          "/*/kassa",
          "/*/bekraftelse",
          "/*/order/",
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
