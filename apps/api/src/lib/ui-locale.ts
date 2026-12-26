import type { Context } from "hono";
import {
  DEFAULT_LOCALE,
  fillText,
  isLocale,
  localeFromAcceptLanguage,
  type Locale,
} from "@roots/contracts";
import { errors } from "../i18n/texts/errors";

export type UiLocale = Locale;

/** Resolve UI locale from body, header, or Accept-Language. */
export function resolveUiLocaleFromHeaders(
  getHeader: (name: string) => string | undefined | null,
  bodyLocale?: unknown
): UiLocale {
  if (isLocale(bodyLocale)) return bodyLocale;
  const header = getHeader("x-roots-locale");
  if (isLocale(header)) return header;
  return localeFromAcceptLanguage(getHeader("accept-language")) ?? DEFAULT_LOCALE;
}

export function resolveUiLocale(
  c: Context,
  bodyLocale?: unknown
): UiLocale {
  return resolveUiLocaleFromHeaders((n) => c.req.header(n), bodyLocale);
}

export type ErrorKey = keyof typeof errors;

export function uiError(locale: UiLocale, key: ErrorKey): string {
  return errors[key][locale];
}

/** Replace `{name}`-style placeholders in a localized error string. */
export function uiErrorFill(
  locale: UiLocale,
  key: ErrorKey,
  vars: Record<string, string>
): string {
  return fillText(errors[key][locale], vars);
}
