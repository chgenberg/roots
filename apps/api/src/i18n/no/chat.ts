import type { ClaimsBlockedTexts, PortalChatTextsTexts, PublicChatTextsTexts } from "../texts/chat";

export const publicChatTexts: PublicChatTextsTexts = {
  rateLimited: "Du har sendt for mange meldinger. Prøv igjen om litt.",
  dailyCap: "Agenten har nådd dagens kapasitetsgrense. Prøv igjen etter midnatt.",
  invalid: "Ugyldig melding.",
  tooLong: "Meldingen kan ha høyst {max} tegn.",
  fallback: "Agenten er ikke tilgjengelig akkurat nå. Kontakt oss på hej@roots.nu, så hjelper vi deg.",
  streamError: "Noe gikk galt. Prøv igjen eller kontakt hej@roots.nu.",
  completionError: "Noe gikk galt. Prøv igjen eller kontakt oss på hej@roots.nu.",
  disclaimer: "Svar fra agenten – sjekk viktig informasjon",
};

export const portalChatTexts: PortalChatTextsTexts = {
  fallbacks: [
    "Akkurat nå er agenten ikke tilgjengelig. Kontakt oss på hej@roots.nu, så hjelper vi deg.",
    "Agenten er midlertidig nede. Du finner vanlige spørsmål på nettsiden vår, eller send e-post til hej@roots.nu.",
  ],
  disclaimer: "Svar fra agenten – sjekk viktig informasjon",
  notLoggedIn: "Ikke innlogget.",
  sessionError: "Feil med økten.",
  sessionExpired: "Økten har utløpt.",
  notAllowed: "Denne chatten er bare for portalen.",
  rateLimited: "Du har sendt for mange meldinger. Prøv igjen om litt.",
  dailyCap: "Agenten har nådd dagens kapasitetsgrense. Prøv igjen etter midnatt.",
  invalidMessage: "Ugyldig melding.",
  messageMissingOrTooLong: "Meldingen mangler eller er for lang.",
  streamUnavailable: "Agenten er midlertidig utilgjengelig.",
};

export const claimsBlocked: ClaimsBlockedTexts = {
  reply: "Der vil jeg ikke gjette. Roots er hud- og hårpleie, ikke legemidler, så jeg kan ikke uttale meg om hudplager eller behandlinger. Gjelder det noe som plager deg, er frisør, hudterapeut eller lege rette vedkommende. Vil du vite hva produktene inneholder og hvordan de brukes, svarer jeg gjerne på det – eller send e-post til hej@roots.nu.",
};
