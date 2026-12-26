/**
 * Språken sajten finns på. Samma lista i webb, API, databas och mejl.
 *
 * Ett språk som läggs till här blir ett typfel överallt där text eller format
 * saknas för det (`pick`, `LOCALE_INFO`, språkfilerna). Så ska det vara: ingen
 * yta får tyst falla tillbaka på svenska.
 */
export const LOCALES = ["sv", "en", "da", "no", "fi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE = "sv" satisfies Locale;

/** Språken som ligger i egna språkfiler. Svenska och engelska är förlagan. */
export const TRANSLATED_LOCALES = ["da", "no", "fi"] as const;
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number];

type LocaleInfo = {
  /** Språktaggen för Intl och toLocaleString. */
  tag: string;
  /** `<html lang>`, `hreflang` och skärmläsare. Norska är bokmål, "nb". */
  htmlLang: string;
  /** Open Graph, `sv_SE`. */
  og: string;
  /** Språkets namn på sitt eget språk. */
  ownName: string;
  /** Bokstäverna i språkväljaren. */
  short: string;
  /** Språkets namn på engelska, för instruktioner till språkmodellen och JSON-LD. */
  englishName: string;
};

export const LOCALE_INFO: Record<Locale, LocaleInfo> = {
  sv: { tag: "sv-SE", htmlLang: "sv", og: "sv_SE", ownName: "Svenska", short: "SV", englishName: "Swedish" },
  en: { tag: "en-GB", htmlLang: "en", og: "en_GB", ownName: "English", short: "EN", englishName: "English" },
  da: { tag: "da-DK", htmlLang: "da", og: "da_DK", ownName: "Dansk", short: "DA", englishName: "Danish" },
  no: { tag: "nb-NO", htmlLang: "nb", og: "nb_NO", ownName: "Norsk", short: "NO", englishName: "Norwegian" },
  fi: { tag: "fi-FI", htmlLang: "fi", og: "fi_FI", ownName: "Suomi", short: "FI", englishName: "Finnish" },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Språktaggen för Intl och toLocaleString: `sv-SE`, `nb-NO`. */
export function localeTag(locale: Locale): string {
  return LOCALE_INFO[locale].tag;
}

/** Välj per språk. Alla språk måste finnas med, annars är det ett typfel. */
export function pick<T>(locale: Locale, byLocale: Record<Locale, T>): T {
  return byLocale[locale];
}

/**
 * Språket ur `Accept-Language`, bara det första valet. Norska skickas som
 * `nb`, `nn` eller `no`. Okänt språk ger null.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  const first = header?.split(",")[0]?.trim().toLowerCase().split(/[-_;]/)[0] ?? "";
  if (first === "nb" || first === "nn") return "no";
  return isLocale(first) ? first : null;
}

/** Språket i början av en adress: `/da/shop` → `da`. Utan prefix: svenska. */
export function localeFromPath(pathname: string): Locale {
  const segment = pathname.split("/")[1];
  return isLocale(segment) ? segment : DEFAULT_LOCALE;
}

/** Sätt språkprefix på en adress utan prefix: `/shop` → `/da/shop`. */
export function localePath(path: string, locale: Locale): string {
  const bare = path.startsWith("/") ? path : `/${path}`;
  if (locale === DEFAULT_LOCALE) return bare;
  return bare === "/" ? `/${locale}` : `/${locale}${bare}`;
}

/** `/en`, `/da`, … : adressprefixen för alla språk utom svenska. */
export const LOCALE_PREFIXES: readonly string[] = LOCALES.filter(
  (locale) => locale !== DEFAULT_LOCALE
).map((locale) => `/${locale}`);

/**
 * Hur belopp och procent skrivs. Allt säljs i svenska kronor. På svenska står
 * det "kr"; på de andra språken "SEK", eftersom "kr" i Danmark och Norge
 * läses som den egna kronan. Beloppen får
 * brytas före valutan: stora summor ryms annars inte i korten på mobil.
 */
const NBSP = "\u00a0";
const MONEY: Record<Locale, (amount: string) => string> = {
  sv: (amount) => `${amount} kr`,
  en: (amount) => `SEK ${amount}`,
  da: (amount) => `${amount} SEK`,
  no: (amount) => `${amount} SEK`,
  fi: (amount) => `${amount} SEK`,
};
const PERCENT: Record<Locale, (value: string) => string> = {
  sv: (value) => `${value} %`,
  en: (value) => `${value}%`,
  da: (value) => `${value}${NBSP}%`,
  no: (value) => `${value}${NBSP}%`,
  fi: (value) => `${value}${NBSP}%`,
};

/** Ett redan formaterat belopp med valuta: "299 kr", "SEK 299", "299 SEK". */
export function withCurrency(amount: string | number, locale: Locale): string {
  return MONEY[locale](String(amount));
}

/** Procent: "35 %", på engelska "35%". */
export function formatPercent(value: string | number, locale: Locale): string {
  return PERCENT[locale](String(value));
}

/** Tal enligt språket: "12 300", "12,300", "12.300". */
export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions
): string {
  return value.toLocaleString(localeTag(locale), options);
}

/** Kronor med valuta: "12 300 kr", "SEK 12,300", "12.300 SEK". */
export function formatSek(
  kronor: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions
): string {
  return withCurrency(formatNumber(kronor, locale, options), locale);
}
