import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Stegen på föreningens "Kom igång". Knappens text byts när steget är klart. */
const onboardingStepsSource = {
  sv: {
    approval: {
      label: "Vi granskar föreningen",
      approved: "Föreningen är godkänd och kan ta emot beställningar.",
      rejected:
        "Vi kunde inte godkänna föreningen ännu. Rätta uppgifterna under Inställningar och spara, så tittar vi igen.",
      waiting:
        "Innan er butik kan ta emot betalningar kontrollerar vi att uppgifterna stämmer. Ni kan sätta upp allt annat under tiden.",
      correct: "Rätta uppgifterna",
      complete: "Komplettera uppgifter",
      view: "Visa uppgifter",
    },
    orgDetails: {
      label: "Fyll i föreningens uppgifter",
      description:
        "Vi behöver organisationsnummer för att kunna fakturera och göra utbetalningar.",
      todo: "Fyll i nu",
      done: "Visa uppgifter",
    },
    campaign: {
      label: "Starta din första kampanj",
      description:
        "Sätt mål, start- och slutdatum. Den blir er gemensamma försäljningsperiod.",
      todo: "Starta kampanj",
      done: "Hantera kampanj",
    },
    team: {
      label: "Skapa eller bjud in ett lag",
      description:
        "Lagansvariga bjuder sedan in säljare. Du kan börja med ett enda lag.",
      todo: "Skapa lag",
      done: "Hantera lag",
    },
    deliveryAddress: {
      label: "Lägg in leveransadressen",
      description:
        "Hit levereras lådorna när försäljningen är klar. Ni kan ändra den fram till dess.",
      todo: "Fyll i nu",
      done: "Visa adressen",
    },
    teamLeader: {
      label: "Få en lagansvarig på plats",
      description:
        "När någon klickar på er inbjudningslänk och registrerar sig får ni en lagansvarig.",
      todo: "Visa pågående inbjudningar",
      done: "Visa lagansvariga",
    },
    firstSale: {
      label: "Få in er första betalda order",
      description:
        "När en kund har betalat den första beställningen syns den här. Då är ni igång på riktigt.",
      todo: "Bjud in säljare",
      done: "Visa försäljning",
    },
    payoutDetails: {
      label: "Lägg in bankuppgifter för utbetalningen",
      description:
        "Vi behöver veta vart föreningens andel ska betalas efter avräkningen. Det kan vänta tills kampanjen närmar sig slutet.",
      todo: "Fyll i nu",
      done: "Visa uppgifter",
    },
  },
  en: {
    approval: {
      label: "We are reviewing the club",
      approved: "The club is approved and can accept orders.",
      rejected:
        "We could not approve the club yet. Correct the details under Settings and save, and we will look again.",
      waiting:
        "Before your shop can accept payments we check that the details are correct. You can set everything else up in the meantime.",
      correct: "Correct the details",
      complete: "Complete details",
      view: "View details",
    },
    orgDetails: {
      label: "Fill in the club details",
      description:
        "We need your company registration number (org.nr) to invoice and pay out.",
      todo: "Fill in now",
      done: "View details",
    },
    campaign: {
      label: "Start your first campaign",
      description:
        "Set a goal and start/end dates. This becomes your shared sales period.",
      todo: "Start campaign",
      done: "Manage campaign",
    },
    team: {
      label: "Create or invite a team",
      description:
        "Team leaders then invite sellers. You can start with a single team.",
      todo: "Create team",
      done: "Manage teams",
    },
    deliveryAddress: {
      label: "Add the delivery address",
      description:
        "Where the boxes are delivered when the sale is over. You can change it until then.",
      todo: "Fill in now",
      done: "View address",
    },
    teamLeader: {
      label: "Get a team leader in place",
      description:
        "When someone clicks your invitation link and registers, you get a team leader.",
      todo: "View pending invites",
      done: "View team leaders",
    },
    firstSale: {
      label: "Get your first paid order",
      description:
        "When a customer has paid the first order it shows up here — then you are truly up and running.",
      todo: "Invite sellers",
      done: "View sales",
    },
    payoutDetails: {
      label: "Add bank details for the payout",
      description:
        "We need to know where to pay the club share after the settlement. This can wait until the campaign is coming to an end.",
      todo: "Fill in now",
      done: "View details",
    },
  },
};
export type OnboardingStepsTexts = Texts<typeof onboardingStepsSource>;
export const onboardingSteps = withTranslations("onboardingSteps", onboardingStepsSource);

/** Kortnamn på veckodagarna i diagram, måndag först. */
const weekdaysShortSource = {
  sv: ["Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};
export type WeekdaysShortTexts = Texts<typeof weekdaysShortSource>;
export const weekdaysShort = withTranslations("weekdaysShort", weekdaysShortSource);

/** Driftstatus på portalens systemsida. */
const systemStatusSource = {
  sv: {
    ok: "Operativ",
    down: "Nere",
    email: "E-post (Resend)",
    payments: "Betalning (Stripe)",
    fortnoxOn: "Fortnox (aktiv)",
    fortnoxOff: "Fortnox (avstängd)",
  },
  en: {
    ok: "Operational",
    down: "Down",
    email: "Email (Resend)",
    payments: "Payments (Stripe)",
    fortnoxOn: "Fortnox (active)",
    fortnoxOff: "Fortnox (disabled)",
  },
};
export type SystemStatusTexts = Texts<typeof systemStatusSource>;
export const systemStatus = withTranslations("systemStatus", systemStatusSource);

/**
 * Den öppna kalkylatorns länk. `linkName` är namnet den sparas under på
 * svenska: ändras svenskan känns den gamla raden inte igen.
 */
const publicCalculatorSource = {
  sv: { linkName: "Öppen kalkylator (webbplatsen)", yourClub: "er förening" },
  en: { linkName: "Open calculator (website)", yourClub: "your club" },
};
export type PublicCalculatorTexts = Texts<typeof publicCalculatorSource>;
export const publicCalculator = withTranslations("publicCalculator", publicCalculatorSource);

/** Svaren i granskarens chatt. De två första är modellens reservsvar, som sparas på svenska. */
const reviewerTextsSource = {
  sv: {
    fallbackNoted:
      "Jag har antecknat det. Om det stämmer kan du klicka på Skicka — eller skriv mer om något saknas.",
    fallbackClarify:
      "Kan du förtydliga lite mer — vilken sida gäller det, och vad ska hända istället?",
    notUnderstood:
      "Jag fick inte ihop det just nu. Kan du skriva om det med en mening om vilken sida det gäller och vad som ska hända istället?",
    thanks:
      "Skickat. Christopher ser det i sin översikt. Starta en ny chatt om något mer ska ändras.",
  },
  en: {
    fallbackNoted:
      "I have noted that. If it is correct you can click Send — or write more if something is missing.",
    fallbackClarify:
      "Could you clarify a little — which page is it about, and what should happen instead?",
    notUnderstood:
      "I could not work that out just now. Could you rewrite it with a sentence about which page it concerns and what should happen instead?",
    thanks:
      "Sent. Christopher will see it in his overview. Start a new chat if there is something else to change.",
  },
};
export type ReviewerTextsTexts = Texts<typeof reviewerTextsSource>;
export const reviewerTexts = withTranslations("reviewerTexts", reviewerTextsSource);
