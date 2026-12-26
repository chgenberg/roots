import type { TranslatedLocale } from "@roots/contracts";

/**
 * Språkfilerna i webbläsaren. De kommer i egna skript (`/texter/da-publik.js`,
 * se `text-pack.ts`) som rotlayouten laddar före React, och bara på sidor på
 * det språket.
 */
declare global {
  interface Window {
    __rootsTexts?: Partial<Record<TranslatedLocale, Record<string, unknown>>>;
  }
}

export function translationsFor(
  locale: TranslatedLocale
): Record<string, unknown> | undefined {
  return typeof window === "undefined" ? undefined : window.__rootsTexts?.[locale];
}
