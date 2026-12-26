/**
 * Vakt på axeln. Hårda nej utan modell. Mjuk skrubb finns i desk-brain.
 * Underkänd text når inte Godkänn.
 */

import { guardReasons } from "../../i18n/texts/agent";
import { phrasesFor } from "./phrases";
import type { UiLocale } from "../ui-locale";

export type GuardVerdict = { ok: true } | { ok: false; reason: string };

export type GuardReason = keyof typeof guardReasons.sv;

/** Gäller på alla språk. Nejen på de andra språken ligger i `phrases.ts`. */
const FORBIDDEN: [RegExp, GuardReason][] = [
  [/\bdeploy(?:a|as|ing)?\b/i, "deploy"],
  [/\bpaid\b|markera som betald|tryck(?:er)? paid/i, "paid"],
  [/lyft mejlpaus|feature_email_disabled|slå på (riktig )?mejl/i, "emailPause"],
  [/skicka (till )?fortnox|bokför (nu|direkt)|fortnox-skick/i, "fortnox"],
  [/banköverför|för över till bank/i, "bank"],
];

export function guardDraft(
  text: string,
  locale: UiLocale = "sv"
): GuardVerdict {
  const say = (reason: GuardReason) => ({
    ok: false as const,
    reason: guardReasons[locale][reason],
  });
  const phrases = phrasesFor(locale);
  let t = text.trim();
  if (!t) return say("empty");
  if (phrases) t = t.replace(phrases.paidEvent, "order event");
  for (const [re, reason] of [...FORBIDDEN, ...(phrases?.forbidden ?? [])]) {
    if (re.test(t)) return say(reason);
  }
  return { ok: true };
}

export function guardDrafts(
  rows: { title: string; action?: string }[],
  locale: UiLocale = "sv"
): GuardVerdict {
  for (const row of rows) {
    const hit = guardDraft(`${row.title} ${row.action ?? ""}`, locale);
    if (!hit.ok) return hit;
  }
  return { ok: true };
}
