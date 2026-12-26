import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Chatten på den publika sajten. */
const publicChatTextsSource = {
  sv: {
    rateLimited: "Du har skickat för många meddelanden. Försök igen om en stund.",
    dailyCap: "Agenten har nått dagens kapacitetstak. Försök igen efter midnatt.",
    invalid: "Ogiltigt meddelande.",
    tooLong: "Meddelandet får vara max {max} tecken.",
    fallback:
      "Agenten är inte tillgänglig just nu. Kontakta oss på hej@roots.nu så hjälper vi dig.",
    streamError: "Något gick fel. Försök igen eller kontakta hej@roots.nu.",
    completionError: "Något gick fel. Försök igen eller kontakta oss på hej@roots.nu.",
    disclaimer: "Svar från agenten — verifiera viktig information",
  },
  en: {
    rateLimited: "You have sent too many messages. Please try again in a moment.",
    dailyCap: "The agent has reached today's capacity. Please try again after midnight.",
    invalid: "Invalid message.",
    tooLong: "Messages may be at most {max} characters.",
    fallback:
      "The agent is unavailable right now. Contact us at hej@roots.nu and we will help you.",
    streamError: "Something went wrong. Please try again or contact hej@roots.nu.",
    completionError: "Something went wrong. Please try again or contact us at hej@roots.nu.",
    disclaimer: "Reply from the agent — please verify important information",
  },
} as const;
export type PublicChatTextsTexts = Texts<typeof publicChatTextsSource>;
export const publicChatTexts = withTranslations("publicChatTexts", publicChatTextsSource);

/** Chatten i portalen. */
const portalChatTextsSource = {
  sv: {
    fallbacks: [
      "Just nu är agenten inte tillgänglig. Kontakta oss på hej@roots.nu så hjälper vi dig.",
      "Agenten är tillfälligt nedstängd. Du hittar vanliga frågor på vår hemsida, eller maila hej@roots.nu.",
    ],
    disclaimer: "Svar från agenten — verifiera viktig information",
    notLoggedIn: "Inte inloggad.",
    sessionError: "Sessionsfel.",
    sessionExpired: "Sessionen har gått ut.",
    notAllowed: "Den här chatten är bara för portalen.",
    rateLimited:
      "Du har skickat för många meddelanden. Försök igen om en stund.",
    dailyCap:
      "Agenten har nått dagens kapacitetstak. Försök igen efter midnatt.",
    invalidMessage: "Ogiltigt meddelande.",
    messageMissingOrTooLong: "Meddelandet saknas eller är för långt.",
    streamUnavailable: "Agenten tillfälligt otillgänglig.",
  },
  en: {
    fallbacks: [
      "The agent is unavailable right now. Contact us at hej@roots.nu and we will help you.",
      "The agent is temporarily offline. You can find common questions on our website, or email hej@roots.nu.",
    ],
    disclaimer: "Reply from the agent — please verify important information",
    notLoggedIn: "Not signed in.",
    sessionError: "Session error.",
    sessionExpired: "Your session has expired.",
    notAllowed: "This chat is only available in the portal.",
    rateLimited:
      "You have sent too many messages. Please try again in a moment.",
    dailyCap:
      "The agent has reached today's capacity. Please try again after midnight.",
    invalidMessage: "Invalid message.",
    messageMissingOrTooLong: "The message is missing or too long.",
    streamUnavailable: "The agent is temporarily unavailable.",
  },
} as const;
export type PortalChatTextsTexts = Texts<typeof portalChatTextsSource>;
export const portalChatTexts = withTranslations("portalChatTexts", portalChatTextsSource);

/** Vad användaren ser i stället för ett svar med medicinska påståenden. */
const claimsBlockedSource = {
  sv: {
    reply:
      "Där vill jag inte gissa. Roots är hudvård och hårvård, inte läkemedel, så jag kan inte uttala mig om hudbesvär eller behandlingar. Handlar det om något som besvärar dig är frisör, hudterapeut eller läkare rätt instans. Vill du veta vad produkterna innehåller och hur de används svarar jag gärna på det — eller maila hej@roots.nu.",
  },
  en: {
    reply:
      "I would rather not guess there. Roots is skin and hair care, not medicine, so I cannot comment on skin conditions or treatments. If something is bothering you, a hairdresser, skin therapist or doctor is the right place to turn. If you want to know what is in the products and how to use them, I am happy to help — or email hej@roots.nu.",
  },
} as const;
export type ClaimsBlockedTexts = Texts<typeof claimsBlockedSource>;
export const claimsBlocked = withTranslations("claimsBlocked", claimsBlockedSource);
