import { createHash } from "node:crypto";
import {
  TRANSLATED_LOCALES,
  type Locale,
  type TranslatedLocale,
} from "@roots/contracts";
import type { TextArea } from "./text-area";
import { translationsFor } from "./translation-source";

/**
 * Danska, norska och finska till webbläsaren.
 *
 * Svenska och engelska följer med sidornas JS. De tre andra ligger i egna
 * skript som bara laddas på sidor på det språket: ett för den publika sajten
 * och ett till för inloggade ytor. Rotlayouten laddar dem före React.
 */

/** Ordböcker som bara sidorna för inloggade läser. */
const SIGNED_IN = new Set([
  "agentDesks",
  "associationFinance",
  "deskMap",
  "fundraising",
  "fundraisingPages",
  "ordersCsv",
  "outreach",
  "portal",
  "portalPages",
  "traffic",
]);

/** Ordböcker, eller delar av dem, som aldrig läses i webbläsaren. */
const SERVER_ONLY = new Set([
  "clubTexts",
  "filmSubtitles",
  "guideCategories",
  "guideTexts",
  "home",
  "howItWorks",
  "pages.foreningsliv",
  "pages.guiderArticle",
  "pages.guiderIndex",
  "pages.integritet",
  "pages.omOss",
  "pages.produkter",
  "pages.villkor",
  "serviceUnavailable",
]);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function textsFor(locale: TranslatedLocale, area: TextArea): Record<string, unknown> {
  const all = Object.entries(translationsFor(locale) ?? {});
  return Object.fromEntries(
    all.flatMap(([name, texts]) => {
      if (SERVER_ONLY.has(name)) return [];
      if (SIGNED_IN.has(name) !== (area === "inloggad")) return [];
      if (!isObject(texts)) return [[name, texts]];
      const sent = Object.entries(texts).filter(([part]) => !SERVER_ONLY.has(`${name}.${part}`));
      return [[name, Object.fromEntries(sent)]];
    })
  );
}

export type TextPack = { body: string; version: string };
const packs = new Map<string, TextPack>();

export function textPack(locale: TranslatedLocale, area: TextArea): TextPack {
  const key = `${locale}-${area}`;
  const known = packs.get(key);
  if (known) return known;
  const json = JSON.stringify(textsFor(locale, area));
  const body = `(function(w){var a=w.__rootsTexts=w.__rootsTexts||{};a.${locale}=Object.assign(a.${locale}||{},${json})})(window);`;
  const version = createHash("sha256").update(body).digest("hex").slice(0, 12);
  const pack = { body, version };
  // I utveckling ska en ändrad språkfil synas utan omstart.
  if (process.env.NODE_ENV === "production") packs.set(key, pack);
  return pack;
}

export function isTranslatedLocale(value: unknown): value is TranslatedLocale {
  return (TRANSLATED_LOCALES as readonly unknown[]).includes(value);
}

/** Skriptets adress, eller null för svenska och engelska som inte behöver något. */
export function textPackSrc(locale: Locale, area: TextArea): string | null {
  if (!isTranslatedLocale(locale)) return null;
  return `/texter/${locale}-${area}.js?v=${textPack(locale, area).version}`;
}
