/**
 * Det lead-mejlens API skriver ut på skärmen.
 *
 * Bara gränssnittet översätts. Mejlen, mallarna och det som sparas i databasen
 * (status, lastError) är kvar på svenska och översätts först när det visas.
 */

import { fillText } from "@roots/contracts";
import { outreachTexts } from "../../i18n/texts/outreach";
import { fromSwedish } from "../../i18n/translations";
import type { UiLocale } from "../ui-locale";

const { messages, statuses, stored } = outreachTexts;

export function outreachText(
  locale: UiLocale,
  key: keyof (typeof messages)["sv"],
  vars: Record<string, string | number> = {}
): string {
  return fillText(messages[locale][key], vars);
}

export function statusLabels(locale: UiLocale): Record<string, string> {
  return statuses[locale];
}

export const SEND_INTERRUPTED = stored.sv.interrupted;
export const SEND_PAUSED_REASON = stored.sv.paused;
export const SEND_UNKNOWN_REASON = stored.sv.unknownError;

/** Mallens svenska texter. Övrigt (t.ex. Resends fel) visas som det är. */
export function missingText(locale: UiLocale, missing: string[]): string[] {
  return missing.map((text) => fromSwedish(stored[locale], stored.sv, text));
}

export function lastErrorText(locale: UiLocale, error: string | null): string | null {
  if (!error) return error;
  const whole = fromSwedish(stored[locale], stored.sv, error);
  return whole === error ? missingText(locale, error.split(", ")).join(", ") : whole;
}
