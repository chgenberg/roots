import {
  isAgentFigure,
  type DeskAccent,
  AGENT_FIGURES,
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
import type { UiLocale } from "../ui-locale";

export type SeedDesk = {
  key: string;
  name: string;
  blurb: string;
  nameEn: string;
  blurbEn: string;
  accent: DeskAccent;
};

export const SEED_DESKS: SeedDesk[] = [
  {
    key: "forening",
    name: "Förening",
    nameEn: "Club",
    blurb: "Granskning, inbjudningar, kalkyl-leads och onboarding.",
    blurbEn:
      "Review, invitations, calculator leads and onboarding.",
    accent: "ink",
  },
  {
    key: "orderliv",
    name: "Orderliv",
    nameEn: "Orders",
    blurb: "Kassa, bekräftelse och vad som händer när en order rör sig.",
    blurbEn:
      "Checkout, confirmation and what happens when an order moves.",
    accent: "orange",
  },
  {
    key: "pengar",
    name: "Pengar",
    nameEn: "Money",
    blurb: "Avräkning och utbetalning. Du trycker PAID. Inget skickas av sig självt.",
    blurbEn:
      "Settlement and payout. You press PAID. Nothing is sent on its own.",
    accent: "cerise",
  },
  {
    key: "mejl",
    name: "Mejl",
    nameEn: "Email",
    blurb: "Utkast till utskick. Mejlpausen lyfter jag inte.",
    blurbEn:
      "Drafts for mailings. I do not lift the email pause.",
    accent: "faint",
  },
  {
    key: "drift",
    name: "Drift",
    nameEn: "Operations",
    blurb: "Heartbeat, grind och tysta jobb. Aldrig deploy.",
    blurbEn:
      "Heartbeat, gates and jobs that go quiet. Never deploy.",
    accent: "orange",
  },
];

export { DESK_ACCENTS, isDeskAccent } from "@roots/contracts";

/**
 * Sådda bord visas på engelska så länge namnet eller raden är kvar som den
 * såddes. Det någon har skrivit själv visas som det är.
 */
export function localizeDesk<
  T extends { key: string; name: string; blurb: string },
>(desk: T, locale: UiLocale): T {
  if (locale !== "en") return desk;
  const seed = SEED_DESKS.find((s) => s.key === desk.key);
  if (!seed) return desk;
  return {
    ...desk,
    name: desk.name === seed.name ? seed.nameEn : desk.name,
    blurb: desk.blurb === seed.blurb ? seed.blurbEn : desk.blurb,
  };
}

/** Sant när raden bara är den engelska visningen av såddraden. */
export function isSeedBlurbEn(key: string, blurb: string): boolean {
  return SEED_DESKS.some((s) => s.key === key && s.blurbEn === blurb.trim());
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
  const en = locale === "en";
  const whenEn =
    en && /(^|[.!?]\s)(when|if|after)\b|as soon as|when an? |when someone|\binvit|\bleads?\b/.test(lower);
  const thenEn =
    en && /write|send|open|\badd\b|e-?mail|fortnox|card|remind|draft|template/.test(lower);
  const when =
    whenEn ||
    /(^|[.!?]\s)(när|om|efter|vid)\b|så fort|när en |när någon |när en order|när en kampanj|när en förening|\binbjud|\blead/.test(
      lower
    );
  const then =
    thenEn ||
    /skriv|skicka|öppna|lägg|mejla|maila|fortnox|kort|påminn|utkast|mall/.test(
      lower
    );
  if (text.trim().length < 12) {
    return en
      ? "Short one. When should I do it, and what should I do? One sentence is enough."
      : "Det var kort. När ska jag göra det, och vad ska jag göra? En mening räcker.";
  }
  if (!when && then) {
    return en
      ? "What should trigger it? For example when an order is placed, when a club is waiting or when someone leaves a lead."
      : "Vad ska utlösa det? Till exempel när en order läggs, när en förening väntar eller när någon lämnar en lead.";
  }
  if (when && !then) {
    return en
      ? "What should I do then? Open a card, add an email draft or a Fortnox draft?"
      : "Vad ska jag göra då? Öppna ett kort, lägga mejlutkast eller Fortnox-utkast?";
  }
  return null;
}

export function looksLikeAutomation(
  text: string,
  locale: UiLocale = "sv"
): boolean {
  const lower = text.toLowerCase();
  if (
    locale === "en" &&
    /\bwhen(ever)? |as soon as|write (a )?fortnox|open (a )?card|send (a |the )?template|add (a |an )?(e-?mail |fortnox )?draft/.test(
      lower
    )
  ) {
    return true;
  }
  return /när |så fort|skriv fortnox|öppna (ett )?kort|skicka (en )?mall|lägg (ett )?utkast/.test(
    lower
  );
}

export function looksLikeTraining(
  text: string,
  locale: UiLocale = "sv"
): boolean {
  const lower = text.toLowerCase();
  if (
    locale === "en" &&
    /you should|you will|your (task|job|role)|take care of|look after|\bhandle\b|responsible for|train you|job description|from now on|i want you to/.test(
      lower
    )
  ) {
    return true;
  }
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
  const when = eventLabel(args.trigger, locale);
  const then = actionLabel(args.action, locale);
  if (locale === "en") {
    const note =
      args.action === "fortnox.draft"
        ? " It is a Fortnox draft. Nothing is sent. You do the bookkeeping."
        : args.action === "email.draft"
          ? " No email goes out until you approve. I do not lift the email pause."
          : "";
    return `I will add the draft “${args.title}”. When ${when} → ${then}.${note} Approve it under the tasks when it looks right.`;
  }
  const money =
    args.action === "fortnox.draft"
      ? " Det är ett Fortnox-utkast. Inget skickas. Du trycker bokför."
      : args.action === "email.draft"
        ? " Mejl går inte förrän du godkänner. Mejlpausen lyfter jag inte."
        : "";
  return `Jag lägger utkastet “${args.title}”. När ${when} → ${then}.${money} Godkänn det under uppgifterna när det stämmer.`;
}

export function greetingForDesk(args: {
  name: string;
  on: number;
  waiting: number;
  titles: string[];
  locale?: UiLocale;
}): string {
  if (args.locale === "en") {
    const have =
      args.titles.length > 0
        ? ` I already have: ${args.titles.slice(0, 3).join(", ")}.`
        : " I have no tasks yet.";
    const pending =
      args.waiting > 0
        ? args.waiting === 1
          ? " 1 draft is waiting for your approval."
          : ` ${args.waiting} drafts are waiting for your approval.`
        : "";
    const active = args.on > 0 ? ` ${args.on} ${args.on === 1 ? "is" : "are"} on.` : "";
    return `I am ${args.name}.${have}${active}${pending} Tell me what to do, as you would a member of staff.`;
  }
  const jobs =
    args.titles.length > 0
      ? ` Jag har redan: ${args.titles.slice(0, 3).join(", ")}.`
      : " Jag har inga uppdrag än.";
  const wait =
    args.waiting > 0
      ? ` ${args.waiting} utkast väntar på att du godkänner.`
      : "";
  const on = args.on > 0 ? ` ${args.on} är på.` : "";
  return `Jag är ${args.name}.${jobs}${on}${wait} Säg vad jag ska göra, som till en anställd.`;
}
