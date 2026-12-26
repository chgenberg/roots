import { localize, type Localized, type TranslatedLocale } from "@roots/contracts";
import * as da from "./da";
import * as fi from "./fi";
import * as no from "./no";

const files: Record<TranslatedLocale, Record<string, unknown>> = { da, no, fi };

/**
 * Lägg danska, norska och finska till en ordbok. `name` är namnet språkfilen
 * exporterar (`i18n/da/errors.ts` → `errors`). Språkfilerna skrivs av
 * `scripts/i18n`, se README.md där.
 */
export function withTranslations<T>(name: string, source: T): Localized<T> {
  return localize(source, (locale) => files[locale][name]);
}

/**
 * Visa en text som sparats på svenska i databasen på läsarens språk. En text
 * som inte finns i ordboken, till exempel något någon skrivit själv, visas
 * som den är.
 */
export function fromSwedish<T extends string | null | undefined>(
  texts: Record<string, string>,
  swedish: Record<string, string>,
  text: T
): T | string {
  if (!text) return text;
  const key = Object.keys(swedish).find((k) => swedish[k] === text);
  return key === undefined ? text : texts[key];
}
