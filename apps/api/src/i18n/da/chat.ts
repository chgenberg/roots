import type { ClaimsBlockedTexts, PortalChatTextsTexts, PublicChatTextsTexts } from "../texts/chat";

export const publicChatTexts: PublicChatTextsTexts = {
  rateLimited: "Du har sendt for mange beskeder. Prøv igen om lidt.",
  dailyCap: "Agenten har nået dagens loft. Prøv igen efter midnat.",
  invalid: "Ugyldig besked.",
  tooLong: "Beskeden må højst være på {max} tegn.",
  fallback: "Agenten er ikke tilgængelig lige nu. Kontakt os på hej@roots.nu, så hjælper vi dig.",
  streamError: "Noget gik galt. Prøv igen, eller kontakt hej@roots.nu.",
  completionError: "Noget gik galt. Prøv igen, eller kontakt os på hej@roots.nu.",
  disclaimer: "Svar fra agenten – tjek vigtige oplysninger",
};

export const portalChatTexts: PortalChatTextsTexts = {
  fallbacks: [
    "Lige nu er agenten ikke tilgængelig. Kontakt os på hej@roots.nu, så hjælper vi dig.",
    "Agenten er midlertidigt lukket ned. Du finder ofte stillede spørgsmål på vores hjemmeside, eller skriv til hej@roots.nu.",
  ],
  disclaimer: "Svar fra agenten – tjek vigtige oplysninger",
  notLoggedIn: "Du er ikke logget ind.",
  sessionError: "Fejl i sessionen.",
  sessionExpired: "Sessionen er udløbet.",
  notAllowed: "Den her chat er kun til portalen.",
  rateLimited: "Du har sendt for mange beskeder. Prøv igen om lidt.",
  dailyCap: "Agenten har nået dagens loft. Prøv igen efter midnat.",
  invalidMessage: "Ugyldig besked.",
  messageMissingOrTooLong: "Beskeden mangler eller er for lang.",
  streamUnavailable: "Agenten er midlertidigt utilgængelig.",
};

export const claimsBlocked: ClaimsBlockedTexts = {
  reply: "Der vil jeg ikke gætte. Roots er hud- og hårpleje, ikke medicin, så jeg kan ikke udtale mig om hudproblemer eller behandlinger. Har du noget, der generer dig, er det frisøren, en hudterapeut eller en læge, du skal tale med. Vil du vide, hvad produkterne indeholder, og hvordan de bruges, svarer jeg gerne på det – eller skriv til hej@roots.nu.",
};
