import { shortTitle } from "./short-title";
import type { UiLocale } from "../ui-locale";

export const REPLY_SHAPE =
  "Svara i 2–4 korta stycken med en tom rad mellan. En sak per stycke. Inte en enda klump. Frågorna läggs i questions, inte som en numrerad vägg i reply.";

export type DeskTopic =
  | "pengar"
  | "mejl"
  | "order"
  | "forening"
  | "drift"
  | "open";

export function topicFor(
  text: string,
  desk?: { key?: string; name?: string },
  locale: UiLocale = "sv"
): DeskTopic {
  const lower = `${text} ${desk?.key ?? ""} ${desk?.name ?? ""}`.toLowerCase();
  if (locale === "en") {
    if (/bookkeep|pay-?out|settlement|money/.test(lower)) return "pengar";
    if (/e-?mail|invit|receipt/.test(lower) && !/order/.test(lower)) return "mejl";
    if (/order|checkout/.test(lower)) return "order";
    if (/\bclubs?\b|\bteams?\b|seller|campaign|\blead/.test(lower)) return "forening";
    if (/\bgate\b|\bjobs?\b|operations/.test(lower)) return "drift";
  }
  if (/fortnox|bokför|utbetal|avräkn|pengar/.test(lower)) return "pengar";
  if (/mejl|mail|inbjud|kvitto/.test(lower) && !/order/.test(lower)) return "mejl";
  if (/order|kassa|stripe|beställ/.test(lower)) return "order";
  if (/förening|lag|säljare|kampanj|lead/.test(lower)) return "forening";
  if (/grind|heartbeat|jobb|drift|preview/.test(lower)) return "drift";
  if (desk?.key === "pengar") return "pengar";
  if (desk?.key === "mejl") return "mejl";
  if (desk?.key === "orderliv") return "order";
  if (desk?.key === "forening") return "forening";
  if (desk?.key === "drift") return "drift";
  return "open";
}

const QUESTIONS_EN: Record<DeskTopic, string[]> = {
  pengar: [
    "Which event: a settlement is ready or a payout is waiting?",
    "Should I only open a card, or add a Fortnox draft?",
    "Who presses PAID and enters the bank reference?",
  ],
  mejl: [
    "Which template: invitation, receipt or reminder?",
    "To whom, and how often should I check?",
    "Who approves before anything goes out? I do not lift the email pause.",
  ],
  order: [
    "Which event: a new order, a paid one or a failed one?",
    "A card or an email draft?",
    "Who approves if it involves money?",
  ],
  forening: [
    "Is it about review, an invitation, a calculator lead or a campaign?",
    "What should the first delivery be?",
    "Who approves the club before the shop opens?",
  ],
  drift: [
    "What should I watch: the gate, jobs that go quiet or the email pause?",
    "Opening a card is usually enough. I never run a deploy.",
  ],
  open: [
    "What exactly needs doing, and what is the first delivery?",
    "When and how often?",
    "Who approves before anything goes out?",
  ],
};

export function topicQuestions(
  topic: DeskTopic,
  locale: UiLocale = "sv"
): string[] {
  if (locale === "en") return [...QUESTIONS_EN[topic]];
  switch (topic) {
    case "pengar":
      return [
        "Vilken händelse — avräkning redo eller utbetalning väntar?",
        "Ska jag bara öppna ett kort, eller lägga ett Fortnox-utkast?",
        "Vem trycker PAID och skriver bankreferensen?",
      ];
    case "mejl":
      return [
        "Vilken mall — inbjudan, kvitto eller påminnelse?",
        "Till vem, och hur ofta ska jag kika?",
        "Vem godkänner innan något lämnar huset? Mejlpausen lyfter jag inte.",
      ];
    case "order":
      return [
        "Vilken händelse — ny order, betald eller misslyckad?",
        "Kort eller mejlutkast?",
        "Vem godkänner om det rör pengar?",
      ];
    case "forening":
      return [
        "Gäller det granskning, inbjudan, kalkyl-lead eller kampanj?",
        "Vad ska första leveransen vara?",
        "Vem godkänner föreningen innan shoppen öppnar?",
      ];
    case "drift":
      return [
        "Vad ska jag vakta — grind, tysta jobb eller mejlpaus?",
        "Öppna kort räcker oftast. Deploy kör jag aldrig.",
      ];
    default:
      return [
        "Vad ska göras, konkret — första leveransen?",
        "När och hur ofta?",
        "Vem godkänner innan något går ut?",
      ];
  }
}

export function formatIntake(
  name: string,
  text: string,
  desk?: { key?: string; name?: string },
  locale: UiLocale = "sv"
): string {
  const qs = topicQuestions(topicFor(text, desk, locale), locale);
  const heard = shortTitle(text);
  const intro =
    locale === "en"
      ? `I am ${name}. I hear “${heard}”.`
      : `Jag är ${name}. Jag hör “${heard}”.`;
  return `${intro}\n\n${qs.join("\n\n")}`;
}
