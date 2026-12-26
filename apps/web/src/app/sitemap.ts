import type { MetadataRoute } from "next";
import { HAIR_ANALYSIS_ENABLED } from "@/lib/feature-flags";
import { GUIDE_SLUGS, guides } from "@/lib/guides";
import {
  DEFAULT_LOCALE,
  LOCALE_INFO,
  localePath,
  LOCALES,
  resolveCanonicalSiteUrl,
  type Locale,
} from "@roots/contracts";
import { connectedClubs } from "@/content/clubs";

const BASE_URL = resolveCanonicalSiteUrl();
// Läs grindflaggan vid varje anrop, inte vid bygget.
export const dynamic = "force-dynamic";

function guideEntries(): MetadataRoute.Sitemap {
  const bySlug = new Map(guides.map((g) => [g.slug, g]));
  return GUIDE_SLUGS.map((slug) => {
    const meta = bySlug.get(slug);
    return {
      url: `${BASE_URL}/guider/${slug}`,
      lastModified: meta?.updatedAt ? new Date(meta.updatedAt) : new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    };
  });
}

/** Varje sida en gång per språk, med hänvisning mellan språken. */
function withLocaleVariants(entries: MetadataRoute.Sitemap): MetadataRoute.Sitemap {
  return entries.flatMap((entry) => {
    const path = entry.url.slice(BASE_URL.length) || "/";
    if (path === "/feed.xml") return [entry];
    const url = (locale: Locale) =>
      path === "/" && locale === DEFAULT_LOCALE ? BASE_URL : `${BASE_URL}${localePath(path, locale)}`;
    const languages = Object.fromEntries(
      LOCALES.map((locale) => [LOCALE_INFO[locale].htmlLang, url(locale)])
    );
    return LOCALES.map((locale) => ({
      ...entry,
      url: url(locale),
      alternates: { languages },
    }));
  });
}

export default function sitemap(): MetadataRoute.Sitemap {
  // Grinden skriver om publika sidor till grindsidan — lista inget förrän den är av.
  if (process.env.PREVIEW_GATE_DISABLED !== "true") return [];
  const staticEntries: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/produkter`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE_URL}/produkter/shampoo`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/produkter/conditioner`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/produkter/body-wash`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/produkter/paket`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/produkter/paket-basic`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/produkter/paket-exclusive`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/sa-fungerar-det`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE_URL}/sa-har-gar-det-till`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE_URL}/intresseanmalan`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE_URL}/prova`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/hjalp`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/guider`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.9 },
    // RSS för guider — discovery för crawlers/LLM:er (även i llms.txt + layout alternates).
    { url: `${BASE_URL}/feed.xml`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.5 },
    { url: `${BASE_URL}/om-oss`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    ...connectedClubs.map((club) => ({
      url: `${BASE_URL}/klubbar/${club.slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    { url: `${BASE_URL}/kontakt`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    // Sidan svarar 404 medan håranalysen är dold — den får inte ligga kvar
    // i sitemapen och bjuda in crawlers till en död URL.
    ...(HAIR_ANALYSIS_ENABLED
      ? [
          {
            url: `${BASE_URL}/haranalys`,
            lastModified: new Date(),
            changeFrequency: "monthly" as const,
            priority: 0.8,
          },
        ]
      : []),
    { url: `${BASE_URL}/integritet`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/villkor`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
  ];

  // Säljarnas butiker listas aldrig: de ska inte gå att hitta via sökmotorer.
  return withLocaleVariants([...staticEntries, ...guideEntries()]);
}
