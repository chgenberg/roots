import { shortTitle } from "./short-title";
import { fillText } from "@roots/contracts";
import { agentReplies, deskQuestions } from "../../i18n/texts/agent";
import { phrasesFor } from "./phrases";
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
  const topics = phrasesFor(locale)?.topics;
  if (topics) {
    if (topics.pengar.test(lower)) return "pengar";
    if (topics.mejl.test(lower) && !topics.order.test(lower)) return "mejl";
    if (topics.order.test(lower)) return "order";
    if (topics.forening.test(lower)) return "forening";
    if (topics.drift.test(lower)) return "drift";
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

export function topicQuestions(
  topic: DeskTopic,
  locale: UiLocale = "sv"
): string[] {
  return [...deskQuestions[topic][locale]];
}

export function formatIntake(
  name: string,
  text: string,
  desk?: { key?: string; name?: string },
  locale: UiLocale = "sv"
): string {
  const qs = topicQuestions(topicFor(text, desk, locale), locale);
  const intro = fillText(agentReplies[locale].heard, { name, text: shortTitle(text) });
  return `${intro}\n\n${qs.join("\n\n")}`;
}
