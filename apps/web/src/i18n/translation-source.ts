import type { TranslatedLocale } from "@roots/contracts";
import * as da from "./da";
import * as fi from "./fi";
import * as no from "./no";

/**
 * Språkfilerna på servern. I webbläsarbygget byts modulen mot
 * `translation-source.browser.ts` (next.config.ts), så att sidornas JS inte
 * släpar med tre språk som besökaren inte läser.
 */
const files: Record<TranslatedLocale, Record<string, unknown>> = { da, no, fi };

export function translationsFor(
  locale: TranslatedLocale
): Record<string, unknown> | undefined {
  return files[locale];
}
