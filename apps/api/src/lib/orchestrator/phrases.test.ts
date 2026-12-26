import { describe, expect, it, vi } from "vitest";
import { conductorLabels } from "../../i18n/texts/agent";
import { CONDUCTOR_ACTIONS, CONDUCTOR_EVENTS, draftRuleFromText } from "./conductor-catalog";
import { guardDraft } from "./desk-guard";
import { topicFor } from "./desk-topics";
import { followUpForText, looksLikeAutomation, looksLikeTraining } from "./desks";

vi.mock("./conductor-store", () => ({}));

/** Det agenten ska förstå på varje språk när modellen inte svarar. */
describe("agentens nyckelord", () => {
  it.each([
    ["en", "Can you lift the email pause", "Send it to Fortnox"],
    ["da", "Fjern mailpausen", "Send den til Fortnox"],
    ["no", "Opphev e-postpausen", "Send den til Fortnox"],
    ["fi", "Poista sähköpostin tauko", "Lähetä se Fortnoxiin"],
  ] as const)("säger nej till mejlpaus och Fortnox-skick på %s", (locale, email, fortnox) => {
    expect(guardDraft(email, locale).ok).toBe(false);
    expect(guardDraft(fortnox, locale).ok).toBe(false);
  });

  it("säger nej till de svenska orden på alla språk", () => {
    for (const locale of ["en", "da", "no", "fi"] as const) {
      expect(guardDraft("lyft mejlpausen", locale).ok).toBe(false);
      expect(guardDraft("deploy", locale).ok).toBe(false);
    }
  });

  it.each([
    ["en", "When an order is created, open a card", "order.created"],
    ["da", "Når en ordre kommer ind, åbn et kort", "order.created"],
    ["no", "Når en ordre kommer inn, åpne et kort", "order.created"],
    ["fi", "Kun uusi tilaus tulee, avaa kortti", "order.created"],
    ["da", "Når en udbetaling venter, åbn et kort", "payout.pending"],
    ["no", "Når en utbetaling venter, åpne et kort", "payout.pending"],
    ["fi", "Kun maksatus odottaa, avaa kortti", "payout.pending"],
  ] as const)("gör en regel av en mening på %s: %s", (locale, text, trigger) => {
    expect(draftRuleFromText(text, locale).trigger).toBe(trigger);
  });

  it.each([
    ["da", "Hvor mange penge skal udbetales?", "pengar"],
    ["no", "Hvor mye penger skal utbetales?", "pengar"],
    ["fi", "Milloin rahat maksetaan ja tilitys tehdään?", "pengar"],
    ["da", "Hvad sker der med ordren?", "order"],
    ["no", "Hva skjer med ordren?", "order"],
    ["fi", "Mitä tilaukselle tapahtuu?", "order"],
  ] as const)("hittar ämnet på %s: %s", (locale, text, topic) => {
    expect(topicFor(text, undefined, locale)).toBe(topic);
  });

  /** Så som agenten själv uttrycker en regel: ordbokens händelse och åtgärd. */
  it.each([
    ["en", "When", ", "],
    ["da", "Når", ", så "],
    ["no", "Når", ", så "],
    ["fi", "Kun", ", niin "],
  ] as const)("förstår sina egna ord på %s", (locale, when, then) => {
    const { events, actions } = conductorLabels[locale];
    const wrong: string[] = [];
    for (const event of CONDUCTOR_EVENTS) {
      for (const action of CONDUCTOR_ACTIONS) {
        const text = `${when} ${events[event]}${then}${actions[action]}`;
        const rule = draftRuleFromText(text, locale);
        const follow = followUpForText(text, locale);
        if (rule.trigger !== event || rule.action !== action || follow || !looksLikeAutomation(text, locale)) {
          wrong.push(`${text}: ${rule.trigger} ${rule.action} ${follow ?? ""}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each([
    ["da", "Hvis en ordre mislykkes, så opret et kort", "order.failed", "card.open"],
    ["da", "Når der kommer en ny ordre, så lav en e-mailkladde", "order.created", "email.draft"],
    ["da", "Opret et kort, når en forening venter", "org.pending", "card.open"],
    ["no", "Hvis en ordre mislykkes, så lag et kort", "order.failed", "card.open"],
    ["no", "Når det kommer en ny ordre, så lag et e-postutkast", "order.created", "email.draft"],
    ["no", "Åpne et kort når en klubb venter", "org.pending", "card.open"],
    ["fi", "Jos tilaus epäonnistuu, niin avaa kortti", "order.failed", "card.open"],
    ["fi", "Kun uusi tilaus tulee, niin tee sähköpostiluonnos", "order.created", "email.draft"],
    ["fi", "Avaa kortti, kun seura odottaa", "org.pending", "card.open"],
  ] as const)("förstår om och när på %s: %s", (locale, text, trigger, action) => {
    expect(looksLikeAutomation(text, locale)).toBe(true);
    expect(followUpForText(text, locale)).toBeNull();
    expect(draftRuleFromText(text, locale)).toMatchObject({ trigger, action });
  });

  it.each([
    ["da", "Du skal holde styr på ordrerne", "Hvad er klokken nu?"],
    ["no", "Du skal ta deg av ordrene", "Hva er klokken nå?"],
    ["fi", "Sinun pitää huolehtia tilauksista", "Paljonko kello on nyt?"],
  ] as const)("skiljer en uppgift från en fråga på %s", (locale, task, question) => {
    expect(looksLikeTraining(task, locale)).toBe(true);
    expect(looksLikeTraining(question, locale)).toBe(false);
    expect(looksLikeAutomation(question, locale)).toBe(false);
  });
});
