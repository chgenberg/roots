import { getGuides } from "@/content/guides";
import {
  DEFAULT_LOCALE,
  isLocale,
  localeTag,
  resolveCanonicalSiteUrl,
} from "@roots/contracts";
import { site } from "@/i18n/dictionaries/site";
import { withLocale } from "@/i18n/paths";

const SITE_URL = resolveCanonicalSiteUrl();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang");
  const locale = isLocale(lang) ? lang : DEFAULT_LOCALE;
  const t = site[locale];
  const guides = getGuides(locale);

  const items = [...guides]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .map((guide) => {
      const link = `${SITE_URL}${withLocale(`/guider/${guide.slug}`, locale)}`;
      const pubDate = new Date(
        `${guide.publishedAt}T00:00:00.000Z`
      ).toUTCString();
      return `    <item>
      <title>${escapeXml(guide.title)}</title>
      <description>${escapeXml(guide.description)}</description>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pubDate}</pubDate>
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(t.feedTitle)}</title>
    <link>${SITE_URL}${locale === DEFAULT_LOCALE ? "" : `/${locale}`}</link>
    <description>${escapeXml(t.feedDescription)}</description>
    <language>${localeTag(locale)}</language>
${items}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600",
    },
  });
}
