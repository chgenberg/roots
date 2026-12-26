import { localize, type Localized } from "@roots/contracts";
import { translationsFor } from "./translation-source";

/**
 * Lägg danska, norska och finska till en ordbok. `name` är namnet språkfilen
 * exporterar (`i18n/da/shop.ts` → `shop`).
 */
export function withTranslations<T>(name: string, source: T): Localized<T> {
  return localize(source, (locale) => translationsFor(locale)?.[name]);
}
