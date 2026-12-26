import {
  isAgentFigure,
  type DeskAccent,
  AGENT_FIGURES,
  fillText,
  LOCALES,
} from "@roots/contracts";
import { stampBlocks } from "./briefing-blocks";
import { formatIntake } from "./desk-topics";
import {
  actionLabel,
  eventLabel,
  type ConductorAction,
  type ConductorEvent,
} from "./conductor-catalog";
import {
  attachOrphanRules,
  listDesks,
  createDesk,
  updateDesk,
} from "./conductor-store";
import { agentReplies, seedDesks } from "../../i18n/texts/agent";
import { phrasesFor } from "./phrases";
import type { UiLocale } from "../ui-locale";

type SeedKey = keyof typeof seedDesks;

const SEED_ACCENTS: Record<SeedKey, DeskAccent> = {
  forening: "ink",
  orderliv: "orange",
  pengar: "cerise",
  mejl: "faint",
  drift: "orange",
};

export const SEED_DESKS = (Object.keys(SEED_ACCENTS) as SeedKey[]).map((key) => ({
  key,
  accent: SEED_ACCENTS[key],
  ...seedDesks[key].sv,
}));

const isSeedKey = (key: string): key is SeedKey => Object.hasOwn(SEED_ACCENTS, key);

export { DESK_ACCENTS, isDeskAccent } from "@roots/contracts";

/**
 * Sådda bord visas på läsarens språk så länge namnet eller raden är kvar som
 * den såddes. Det någon har skrivit själv visas som det är.
 */
export function localizeDesk<
  T extends { key: string; name: string; blurb: string },
>(desk: T, locale: UiLocale): T {
  if (!isSeedKey(desk.key)) return desk;
  const { sv, [locale]: shown } = seedDesks[desk.key];
  return {
    ...desk,
    name: desk.name === sv.name ? shown.name : desk.name,
    blurb: desk.blurb === sv.blurb ? shown.blurb : desk.blurb,
  };
}

/** Sant när raden bara är såddraden, visad på något av språken. */
export function isSeedBlurb(key: string, blurb: string): boolean {
  return isSeedKey(key) && LOCALES.some((l) => seedDesks[key][l].blurb === blurb.trim());
}

export async function ensureSeededDesks(): Promise<void> {
  const existing = await listDesks();
  const have = new Set(existing.map((d) => d.key));
  for (const seed of SEED_DESKS) {
    if (have.has(seed.key)) continue;
    await createDesk({
      key: seed.key,
      name: seed.name,
      blurb: seed.blurb,
      accent: seed.accent,
    });
  }
  await ensurePortraits();
  await attachOrphanRules();
}

export async function ensurePortraits(): Promise<void> {
  const desks = await listDesks();
  const used = new Set<number>();
  for (const desk of desks) {
    const keep =
      desk.portrait &&
      isAgentFigure(desk.portrait) &&
      !used.has(desk.portrait);
    if (keep) {
      used.add(desk.portrait as number);
      continue;
    }
    let next: number | null = null;
    for (let n = 1; n <= AGENT_FIGURES; n++) {
      if (!used.has(n)) {
        next = n;
        break;
      }
    }
    if (!next) break;
    used.add(next);
    await updateDesk(desk.id, { portrait: next });
  }
}

export function followUpForText(
  text: string,
  locale: UiLocale = "sv"
): string | null {
  const lower = text.toLowerCase();
  const phrases = phrasesFor(locale);
  const t = agentReplies[locale];
  const when =
    phrases?.when.test(lower) ||
    /(^|[.!?]\s)(när|om|efter|vid)\b|så fort|när en |när någon |när en order|när en kampanj|när en förening|\binbjud|\blead/.test(
      lower
    );
  const then =
    phrases?.then.test(lower) ||
    /skriv|skicka|öppna|lägg|mejla|maila|fortnox|kort|påminn|utkast|mall/.test(
      lower
    );
  if (text.trim().length < 12) return t.tooShort;
  if (!when && then) return t.askWhen;
  if (when && !then) return t.askWhat;
  return null;
}

export function looksLikeAutomation(
  text: string,
  locale: UiLocale = "sv"
): boolean {
  const lower = text.toLowerCase();
  if (phrasesFor(locale)?.automation.test(lower)) return true;
  return /när |så fort|skriv fortnox|öppna (ett )?kort|skicka (en )?mall|lägg (ett )?utkast/.test(
    lower
  );
}

export function looksLikeTraining(
  text: string,
  locale: UiLocale = "sv"
): boolean {
  const lower = text.toLowerCase();
  if (phrasesFor(locale)?.training.test(lower)) return true;
  return /du ska |din uppgift|din roll|ta hand om|sköt |sköta |hantera |ansvar(?:ar)? för|utbilda|arbetsbeskriv|från och med nu|jag vill att du/.test(
    lower
  );
}

export function looksLikeOpenJob(
  text: string,
  locale: UiLocale = "sv"
): boolean {
  return looksLikeTraining(text, locale);
}

export function briefingNeedsIntake(briefing: string | null | undefined): boolean {
  const t = briefing?.trim() ?? "";
  if (!t) return false;
  return /KLART:\s*nej|SAKNAS:/i.test(t);
}

export function briefingIsReady(briefing: string | null | undefined): boolean {
  const t = briefing?.trim() ?? "";
  if (!t) return false;
  return !briefingNeedsIntake(t);
}

export function openBriefingStub(
  text: string,
  existing?: string | null
): string | null {
  if (briefingIsReady(existing)) return null;
  return stampBlocks({
    existing,
    jag: existing?.trim() ? undefined : `Uppdrag: ${text.trim().slice(0, 200)}`,
    saknas: "när, vad, vem godkänner, vad som är klart",
    ready: false,
  });
}

export function intakeFallback(
  name: string,
  text: string,
  desk?: { key?: string; name?: string },
  locale: UiLocale = "sv"
): string {
  return formatIntake(name, text, desk ?? { name }, locale);
}

export function replyForDraft(args: {
  title: string;
  trigger: ConductorEvent;
  action: ConductorAction;
  locale?: UiLocale;
}): string {
  const locale = args.locale ?? "sv";
  const t = agentReplies[locale];
  const template = {
    "card.open": t.draft,
    "email.draft": t.draftEmail,
    "fortnox.draft": t.draftFortnox,
  }[args.action];
  return fillText(template, {
    title: args.title,
    when: eventLabel(args.trigger, locale),
    then: actionLabel(args.action, locale),
  });
}

export function greetingForDesk(args: {
  name: string;
  on: number;
  waiting: number;
  titles: string[];
  locale?: UiLocale;
}): string {
  const t = agentReplies[args.locale ?? "sv"];
  return [
    fillText(t.greetingIam, { name: args.name }),
    args.titles.length > 0
      ? fillText(t.greetingTasks, { titles: args.titles.slice(0, 3).join(", ") })
      : t.greetingNoTasks,
    args.on > 0 && fillText(args.on === 1 ? t.greetingOneOn : t.greetingOn, { n: args.on }),
    args.waiting > 0 &&
      fillText(args.waiting === 1 ? t.greetingOneWaiting : t.greetingWaiting, {
        n: args.waiting,
      }),
    t.greetingEnd,
  ]
    .filter(Boolean)
    .join(" ");
}
