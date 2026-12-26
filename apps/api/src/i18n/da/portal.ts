import type { OnboardingStepsTexts, PublicCalculatorTexts, ReviewerTextsTexts, SystemStatusTexts, WeekdaysShortTexts } from "../texts/portal";

export const onboardingSteps: OnboardingStepsTexts = {
  approval: {
    label: "Vi gennemgår foreningen",
    approved: "Foreningen er godkendt og kan tage imod bestillinger.",
    rejected: "Vi kunne ikke godkende foreningen endnu. Ret oplysningerne under Indstillinger og gem, så kigger vi på dem igen.",
    waiting: "Før jeres butik kan tage imod betalinger, tjekker vi, at oplysningerne er rigtige. I kan sætte alt andet op imens.",
    correct: "Ret oplysningerne",
    complete: "Udfyld oplysningerne",
    view: "Vis oplysninger",
  },
  orgDetails: {
    label: "Udfyld foreningens oplysninger",
    description: "Vi skal bruge organisationsnummeret for at kunne fakturere og udbetale.",
    todo: "Udfyld nu",
    done: "Vis oplysninger",
  },
  campaign: {
    label: "Start jeres første kampagne",
    description: "Sæt mål, start- og slutdato. Det bliver jeres fælles salgsperiode.",
    todo: "Start kampagne",
    done: "Administrer kampagne",
  },
  team: {
    label: "Opret eller inviter et hold",
    description: "Holdlederne inviterer derefter sælgere. I kan starte med et enkelt hold.",
    todo: "Opret hold",
    done: "Administrer hold",
  },
  deliveryAddress: {
    label: "Tilføj leveringsadressen",
    description: "Hertil leveres kasserne, når salget er slut. I kan ændre den indtil da.",
    todo: "Udfyld nu",
    done: "Vis adressen",
  },
  teamLeader: {
    label: "Få en holdleder på plads",
    description: "Når nogen klikker på jeres invitationslink og tilmelder sig, får I en holdleder.",
    todo: "Se afventende invitationer",
    done: "Vis holdledere",
  },
  firstSale: {
    label: "Få jeres første betalte ordre",
    description: "Når en kunde har betalt den første bestilling, kan den ses her. Så er I rigtigt i gang.",
    todo: "Inviter sælgere",
    done: "Se salget",
  },
  payoutDetails: {
    label: "Tilføj bankoplysninger til udbetalingen",
    description: "Vi skal vide, hvor foreningens andel skal udbetales efter afregningen. Det kan vente, til kampagnen nærmer sig sin slutning.",
    todo: "Udfyld nu",
    done: "Vis oplysninger",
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
  email: "E-mail (Resend)",
  payments: "Betaling (Stripe)",
  fortnoxOn: "Fortnox (aktiv)",
  fortnoxOff: "Fortnox (slået fra)",
};

export const publicCalculator: PublicCalculatorTexts = {
  linkName: "Åben beregner (hjemmesiden)",
  yourClub: "jeres forening",
};

export const reviewerTexts: ReviewerTextsTexts = {
  fallbackNoted: "Jeg har noteret det. Hvis det er rigtigt, kan du klikke på Send – eller skrive mere, hvis der mangler noget.",
  fallbackClarify: "Kan du uddybe lidt – hvilken side drejer det sig om, og hvad skal der ske i stedet?",
  notUnderstood: "Jeg fik ikke helt styr på det lige nu. Kan du skrive det om med en sætning om, hvilken side det drejer sig om, og hvad der skal ske i stedet?",
  thanks: "Sendt. Christopher kan se det i sin oversigt. Start en ny chat, hvis der er mere, der skal ændres.",
};
