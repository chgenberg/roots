import type { OnboardingStepsTexts, PublicCalculatorTexts, ReviewerTextsTexts, SystemStatusTexts, WeekdaysShortTexts } from "../texts/portal";

export const onboardingSteps: OnboardingStepsTexts = {
  approval: {
    label: "Vi går gjennom klubben",
    approved: "Klubben er godkjent og kan ta imot bestillinger.",
    rejected: "Vi kunne ikke godkjenne klubben ennå. Rett opplysningene under Innstillinger og lagre, så ser vi på det igjen.",
    waiting: "Før butikken deres kan ta imot betalinger, sjekker vi at opplysningene stemmer. Dere kan sette opp alt annet i mellomtiden.",
    correct: "Rett opplysningene",
    complete: "Fyll ut opplysninger",
    view: "Vis opplysninger",
  },
  orgDetails: {
    label: "Fyll ut klubbens opplysninger",
    description: "Vi trenger organisasjonsnummeret for å kunne fakturere og gjøre utbetalinger.",
    todo: "Fyll ut nå",
    done: "Vis opplysninger",
  },
  campaign: {
    label: "Start den første kampanjen",
    description: "Sett mål, startdato og sluttdato. Det blir den felles salgsperioden deres.",
    todo: "Start kampanje",
    done: "Administrer kampanje",
  },
  team: {
    label: "Opprett eller inviter et lag",
    description: "Laglederne inviterer deretter selgere. Du kan starte med bare ett lag.",
    todo: "Opprett lag",
    done: "Administrer lag",
  },
  deliveryAddress: {
    label: "Legg inn leveringsadressen",
    description: "Hit leveres eskene når salget er over. Dere kan endre adressen frem til da.",
    todo: "Fyll ut nå",
    done: "Vis adressen",
  },
  teamLeader: {
    label: "Få på plass en lagleder",
    description: "Når noen klikker på invitasjonslenken og registrerer seg, får dere en lagleder.",
    todo: "Vis ventende invitasjoner",
    done: "Vis lagledere",
  },
  firstSale: {
    label: "Få den første betalte ordren",
    description: "Når en kunde har betalt den første bestillingen, vises den her. Da er dere i gang for alvor.",
    todo: "Inviter selgere",
    done: "Vis salget",
  },
  payoutDetails: {
    label: "Legg inn bankopplysninger til utbetalingen",
    description: "Vi må vite hvor klubbens andel skal betales etter oppgjøret. Det kan vente til kampanjen nærmer seg slutten.",
    todo: "Fyll ut nå",
    done: "Vis opplysninger",
  },
};

export const weekdaysShort: WeekdaysShortTexts = [
  "Man",
  "Tir",
  "Ons",
  "Tor",
  "Fre",
  "Lør",
  "Søn",
];

export const systemStatus: SystemStatusTexts = {
  ok: "I drift",
  down: "Nede",
  email: "E-post (Resend)",
  payments: "Betaling (Stripe)",
  fortnoxOn: "Fortnox (aktiv)",
  fortnoxOff: "Fortnox (slått av)",
};

export const publicCalculator: PublicCalculatorTexts = {
  linkName: "Åpen kalkulator (nettstedet)",
  yourClub: "klubben deres",
};

export const reviewerTexts: ReviewerTextsTexts = {
  fallbackNoted: "Jeg har notert det. Stemmer det, kan du klikke på Send – eller skriv mer hvis noe mangler.",
  fallbackClarify: "Kan du utdype litt – hvilken side gjelder det, og hva skal skje i stedet?",
  notUnderstood: "Jeg fikk det ikke helt til å henge sammen. Kan du skrive det på nytt med en setning om hvilken side det gjelder og hva som skal skje i stedet?",
  thanks: "Sendt. Christopher ser det i oversikten sin. Start en ny chat hvis noe mer skal endres.",
};
