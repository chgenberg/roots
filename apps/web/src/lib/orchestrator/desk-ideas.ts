import type { Locale } from "@/i18n/config";
import { deskMap } from "@/i18n/dictionaries/desk-map";
import { tFill } from "@/i18n/format";

type Copy = (typeof deskMap)[Locale];
type Idea = [event: keyof Copy["events"], action: keyof Copy["actions"]];

const IDEAS = {
  forening: [
    ["org.pending", "card.open"],
    ["invite.created", "card.open"],
    ["calculator.lead", "card.open"],
    ["campaign.ended", "card.open"],
  ],
  orderliv: [
    ["order.created", "card.open"],
    ["order.paid", "card.open"],
    ["order.failed", "card.open"],
    ["order.paid", "email.draft"],
  ],
  pengar: [
    ["settlement.ready", "card.open"],
    ["payout.pending", "card.open"],
    ["settlement.ready", "fortnox.draft"],
  ],
  mejl: [
    ["invite.created", "email.draft"],
    ["email.paused", "card.open"],
    ["order.paid", "email.draft"],
  ],
  drift: [
    ["job.stale", "card.open"],
    ["email.paused", "card.open"],
    ["org.pending", "card.open"],
  ],
  generic: [
    ["order.created", "card.open"],
    ["org.pending", "card.open"],
    ["calculator.lead", "card.open"],
  ],
  group: [
    ["order.created", "card.open"],
    ["org.pending", "card.open"],
    ["payout.pending", "card.open"],
    ["calculator.lead", "card.open"],
  ],
} satisfies Record<string, Idea[]>;

/** "När en order läggs, öppna ett kort." på sidans språk. */
function sentences(ideas: Idea[], locale: Locale): string[] {
  const t = deskMap[locale];
  return ideas.map(([event, action]) =>
    tFill(t.idea, { event: t.events[event], action: t.actions[action] })
  );
}

export function ideasForDesk(
  desk: { key: string; name: string },
  locale: Locale = "sv"
): string[] {
  const { key } = desk;
  const name = desk.name.toLowerCase();
  // Bord som någon lagt upp själv har inget känt `key`: då avgör namnet.
  const named = (word: string, role: "forening" | "pengar") =>
    name.includes(word) || name.includes(deskMap[locale].roles[role].name.toLowerCase());
  if (key === "forening" || named("förening", "forening") || /forening/.test(name))
    return sentences(IDEAS.forening, locale);
  if (key === "orderliv") return sentences(IDEAS.orderliv, locale);
  if (key === "pengar" || named("pengar", "pengar") || /bokför|bookkeep/.test(name))
    return sentences(IDEAS.pengar, locale);
  if (key === "mejl") return sentences(IDEAS.mejl, locale);
  if (key === "drift") return sentences(IDEAS.drift, locale);
  return sentences(IDEAS.generic, locale);
}

export function ideasForGroup(locale: Locale = "sv"): string[] {
  return sentences(IDEAS.group, locale);
}
