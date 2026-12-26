import {
  TRANSLATED_LOCALES,
  type TranslatedLocale,
} from "./locales";

/**
 * Texter på fem språk.
 *
 * Förlagan skrivs som `{ sv: …, en: … }` i en ordbok, på valfritt djup. Danska,
 * norska och finska ligger i egna filer per språk och innehåller bara text.
 * `localize` lägger ihop dem, så att koden läser `ordbok.block[locale]`.
 */

/**
 * Fält som är likadana på alla språk och läses av koden: adresser, bilder,
 * nycklar. De står bara i förlagan och hämtas därifrån.
 */
export const TECHNICAL_KEYS = [
  "href",
  "slug",
  "image",
  "src",
  "icon",
  "flow",
  "group",
  "productSlugs",
  "id",
] as const;
type TechnicalKey = (typeof TECHNICAL_KEYS)[number];

type Pair = { sv: unknown; en: unknown };

/** Ordbokens typ med danska, norska och finska inlagda bredvid svenska och engelska. */
export type Localized<T> = T extends { sv: unknown; en: infer E }
  ? T & Record<TranslatedLocale, E>
  : T extends string | readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]: Localized<T[K]> }
      : T;

type HasText<V> = V extends string
  ? true
  : V extends readonly (infer I)[]
    ? HasText<I>
    : V extends object
      ? true
      : false;

type TextsOf<E> = E extends string
  ? string
  : E extends readonly unknown[]
    ? { readonly [I in keyof E]: TextsOf<E[I]> }
    : E extends object
      ? {
          readonly [K in keyof E as K extends TechnicalKey
            ? never
            : true extends HasText<E[K]>
              ? K
              : never]: TextsOf<E[K]>;
        }
      : E;

/**
 * Det en språkfil ska innehålla för en ordbok: samma form, ett språk, bara
 * text. En nyckel som saknas eller är för mycket är ett typfel.
 */
export type Texts<T> = T extends { sv: unknown; en: infer E }
  ? TextsOf<E>
  : { readonly [K in keyof T]: Texts<T[K]> };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isPair(value: unknown): value is Pair {
  return isObject(value) && "sv" in value && "en" in value;
}

/** Texterna i språkfilen ovanpå förlagans form. Fält som bara är teknik följer med. */
function overlay(base: unknown, texts: unknown): unknown {
  if (typeof base === "string") return typeof texts === "string" ? texts : base;
  if (Array.isArray(base)) {
    return base.map((item, i) => overlay(item, isObject(texts) ? texts[i] : undefined));
  }
  if (!isObject(base)) return base;
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => [
      key,
      overlay(value, isObject(texts) ? texts[key] : undefined),
    ])
  );
}

/**
 * Ge ordboken alla språk. `source` slås upp först när en text på språket
 * efterfrågas, och resultatet sparas så att samma text är samma objekt nästa
 * gång (React jämför på identitet).
 *
 * Finns ingen språkfil att läsa visas engelskan. Det händer bara om
 * webbläsaren inte fått språkpaketet; i språkfilerna kan inget saknas.
 */
export function localize<const T>(
  base: T,
  source: (locale: TranslatedLocale) => unknown
): Localized<T> {
  function walk(node: unknown, path: string[]): unknown {
    if (!isObject(node) || Array.isArray(node)) return node;
    if (!isPair(node)) {
      return Object.fromEntries(
        Object.entries(node).map(([key, value]) => [key, walk(value, [...path, key])])
      );
    }
    const result: Record<string, unknown> = { ...node };
    for (const locale of TRANSLATED_LOCALES) {
      let cached: unknown;
      Object.defineProperty(result, locale, {
        enumerable: true,
        get() {
          if (cached !== undefined) return cached;
          const all = source(locale);
          if (all === undefined || all === null) return node.en;
          const texts = path.reduce<unknown>(
            (at, key) => (isObject(at) ? at[key] : undefined),
            all
          );
          // Paketet för sidan har inte kommit fram än: spara inte engelskan.
          if (texts === undefined) return node.en;
          cached = overlay(node.en, texts);
          return cached;
        },
      });
    }
    return result;
  }
  return walk(base, []) as Localized<T>;
}

/** Byt `{namn}` i en text. Okända platshållare lämnas som de är. */
export function fillText(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : whole
  );
}
