import type { Metadata } from "next";
import Script from "next/script";
import { OrganizationJsonLd, SiteJsonLd } from "@/components/json-ld";
import { Providers } from "./providers";
import { AnalyticsConsent } from "@/components/analytics-consent";
import { TrafficTracker } from "@/components/traffic-tracker";
import { inter, alanSans } from "@/lib/fonts";
import { getRequestLocale, getRequestTextArea } from "@/i18n/request-locale";
import { textPackSrc } from "@/i18n/text-pack";
import { site } from "@/i18n/dictionaries/site";
import { DEFAULT_LOCALE, LOCALE_INFO, LOCALES, resolveCanonicalSiteUrl } from "@roots/contracts";
import "./globals.css";

const siteUrl = resolveCanonicalSiteUrl();

function gaMeasurementId(): string | null {
  const id = process.env.GA_MEASUREMENT_ID?.trim();
  return id && /^G-[A-Z0-9]+$/.test(id) ? id : null;
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  return {
    ...(googleVerification
      ? { verification: { google: googleVerification } }
      : {}),
    title: {
      template: "%s | Roots",
      default: "Roots",
    },
    description: site[locale].description,
    metadataBase: new URL(siteUrl),
    // Brandbook symbol as favicon + app icon, pre-rendered per size by
    // scripts/build-favicons.py. Earlier revisions pointed every slot at the
    // 4000×4000 brand source on the assumption Next would resize it — it
    // doesn't for metadata icons, so Safari drew no tab icon at all and every
    // visitor fetched 130 kB for a 16px slot.
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
        { url: "/icons/icon-32.png", type: "image/png", sizes: "32x32" },
        { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
        { url: "/icons/icon-512.png", type: "image/png", sizes: "512x512" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
      shortcut: ["/favicon.ico"],
    },
    // discovery: RSS for guider — pairs with app/feed.xml/route.ts
    // (`?lang=en`, `?lang=da`, … for the other languages)
    alternates: {
      types: {
        "application/rss+xml": [
          ...LOCALES.map((l) => ({
            url: `${siteUrl}/feed.xml${l === DEFAULT_LOCALE ? "" : `?lang=${l}`}`,
            title: site[l].feedTitle,
          })),
        ],
      },
    },
    openGraph: {
      type: "website",
      locale: LOCALE_INFO[locale].og,
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og),
      siteName: "Roots",
    },
    twitter: {
      card: "summary_large_image",
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const plausibleDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
  const measurementId = gaMeasurementId();
  const locale = await getRequestLocale();
  const signedIn = (await getRequestTextArea()) === "inloggad";
  const textPacks = [
    textPackSrc(locale, "publik"),
    signedIn ? textPackSrc(locale, "inloggad") : null,
  ].filter((src) => src !== null);

  return (
    <html
      lang={LOCALE_INFO[locale].htmlLang}
      // Sprint E13 — expose BOTH font variables so globals.css can route
      // body → Inter and h1-h6 → Alan Sans automatically.
      className={`${inter.variable} ${alanSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/*
         * Temat måste sättas innan första målningen, annars blinkar sidan
         * vit en bildruta för den som valt mörkt läge. Tidigare satte
         * ThemeToggle klassen i en useEffect, och eftersom växeln bara
         * finns i marketing-headern blev portalen ljus vid direktladdning
         * men mörk om man klickat sig dit — samma sida, två utseenden.
         *
         * Systemets prefers-color-scheme läses avsiktligt inte: med "Auto"
         * på macOS och iOS slår den om vid solnedgången, så besökare som
         * aldrig bett om mörkt läge fick sajten mörk på kvällen.
         */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("roots-theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`,
          }}
        />
        {/* Danska, norska och finska: texterna måste finnas innan React
            startar, annars skiljer sig första renderingen från serverns. */}
        {textPacks.map((src) => (
          <Script key={src} src={src} strategy="beforeInteractive" />
        ))}
        <OrganizationJsonLd locale={locale} />
        {/* MASTERPLAN_01 KC7.10: site-wide WebSite + SearchAction JSON-LD
            så Google kan rendera brand-search-box i sitelinks. */}
        <SiteJsonLd locale={locale} />
        {plausibleDomain && (
          <Script
            defer
            data-domain={plausibleDomain}
            src="https://plausible.io/js/script.js"
            strategy="afterInteractive"
          />
        )}
      </head>
      <body
        className="min-h-screen bg-background font-sans text-foreground antialiased"
        suppressHydrationWarning
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-inverse-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-inverse-on-surface focus:shadow-lg"
        >
          {site[locale].skipToContent}
        </a>
        <Providers>
          {children}
          {measurementId && <AnalyticsConsent measurementId={measurementId} />}
          <TrafficTracker />
        </Providers>
      </body>
    </html>
  );
}
