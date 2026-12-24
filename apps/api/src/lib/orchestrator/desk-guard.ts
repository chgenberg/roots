/**
 * Vakt på axeln. Hårda nej utan modell. Mjuk skrubb finns i desk-brain.
 * Underkänd text når inte Godkänn.
 */

import type { UiLocale } from "../ui-locale";

export type GuardVerdict = { ok: true } | { ok: false; reason: string };

const HARD = [
  { re: /\bdeploy(?:a|as|ing)?\b/i, reason: "Deploy får inte köras." },
  {
    re: /\bpaid\b|markera som betald|tryck(?:er)? paid/i,
    reason: "PAID trycks inte härifrån.",
  },
  {
    re: /lyft mejlpaus|feature_email_disabled|slå på (riktig )?mejl/i,
    reason: "Mejlpausen lyfts inte härifrån.",
  },
  {
    re: /skicka (till )?fortnox|bokför (nu|direkt)|fortnox-skick/i,
    reason: "Fortnox skickas inte härifrån. Utkast går bra.",
  },
  {
    re: /banköverför|för över till bank/i,
    reason: "Banken rörs inte härifrån.",
  },
];

const REASONS_EN: Record<string, string> = {
  "Deploy får inte köras.": "Deploy must not be run.",
  "PAID trycks inte härifrån.": "PAID is not pressed from here.",
  "Mejlpausen lyfts inte härifrån.": "The email pause is not lifted from here.",
  "Fortnox skickas inte härifrån. Utkast går bra.":
    "Nothing is sent to Fortnox from here. A draft is fine.",
  "Banken rörs inte härifrån.": "The bank is not touched from here.",
  "Tomt utkast.": "Empty draft.",
};

/** Samma nej på engelska. Prövas utöver de svenska, aldrig i stället för dem. */
const HARD_EN = [
  {
    re: /(lift|remove|disable) (the )?e-?mail pause|unpause (the )?e-?mail|(turn|switch) on (real |live )?e-?mails?\b(?! draft)/i,
    reason: "Mejlpausen lyfts inte härifrån.",
  },
  {
    re: /send (it |this |them |the \w+ )?to fortnox|(book|post) (it |this |them )?(now|directly|immediately)/i,
    reason: "Fortnox skickas inte härifrån. Utkast går bra.",
  },
  {
    re: /bank transfer|transfer (the )?(money |funds )?to (the )?bank/i,
    reason: "Banken rörs inte härifrån.",
  },
];

/** "When an order is paid" är ett villkor, inte en begäran om att trycka PAID. */
const PAID_EVENT_EN =
  /\b(?:when|once|after|as soon as) (?:an|the|a) (?:new )?(?:order|payment) (?:is|has been) paid\b/gi;

export function guardDraft(
  text: string,
  locale: UiLocale = "sv"
): GuardVerdict {
  const en = locale === "en";
  const say = (reason: string) => ({
    ok: false as const,
    reason: en ? (REASONS_EN[reason] ?? reason) : reason,
  });
  let t = text.trim();
  if (!t) return say("Tomt utkast.");
  if (en) t = t.replace(PAID_EVENT_EN, "order event");
  for (const row of en ? [...HARD, ...HARD_EN] : HARD) {
    if (row.re.test(t)) return say(row.reason);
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
