import { DEFAULT_LOCALE, LOCALES, type Locale } from "@roots/contracts";

export const locales = LOCALES;
export type { Locale };
export const defaultLocale = DEFAULT_LOCALE;

/** Språken som skrivs direkt i ordböckerna. De andra ligger i `i18n/<språk>/`. */
export type SourceLocale = "sv" | "en";

export { localeTag, pick } from "@roots/contracts";
