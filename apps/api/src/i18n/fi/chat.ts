import type { ClaimsBlockedTexts, PortalChatTextsTexts, PublicChatTextsTexts } from "../texts/chat";

export const publicChatTexts: PublicChatTextsTexts = {
  rateLimited: "Olet lähettänyt liian monta viestiä. Yritä hetken kuluttua uudelleen.",
  dailyCap: "Agentin päivän kapasiteetti on täynnä. Yritä uudelleen puolenyön jälkeen.",
  invalid: "Virheellinen viesti.",
  tooLong: "Viestissä voi olla enintään {max} merkkiä.",
  fallback: "Agentti ei ole juuri nyt käytettävissä. Ota yhteyttä osoitteeseen hej@roots.nu, niin autamme.",
  streamError: "Jokin meni vikaan. Yritä uudelleen tai ota yhteyttä osoitteeseen hej@roots.nu.",
  completionError: "Jokin meni vikaan. Yritä uudelleen tai ota yhteyttä osoitteeseen hej@roots.nu.",
  disclaimer: "Agentin vastaus – tarkista tärkeät tiedot",
};

export const portalChatTexts: PortalChatTextsTexts = {
  fallbacks: [
    "Agentti ei ole juuri nyt käytettävissä. Ota yhteyttä osoitteeseen hej@roots.nu, niin autamme.",
    "Agentti on tilapäisesti pois käytöstä. Yleisimmät kysymykset löydät verkkosivuiltamme, tai kirjoita osoitteeseen hej@roots.nu.",
  ],
  disclaimer: "Agentin vastaus – tarkista tärkeät tiedot",
  notLoggedIn: "Et ole kirjautunut sisään.",
  sessionError: "Istuntovirhe.",
  sessionExpired: "Istunto on vanhentunut.",
  notAllowed: "Tämä chatti on vain portaalia varten.",
  rateLimited: "Olet lähettänyt liian monta viestiä. Yritä hetken kuluttua uudelleen.",
  dailyCap: "Agentin päivän kapasiteetti on täynnä. Yritä uudelleen puolenyön jälkeen.",
  invalidMessage: "Virheellinen viesti.",
  messageMissingOrTooLong: "Viesti puuttuu tai on liian pitkä.",
  streamUnavailable: "Agentti ei ole hetkellisesti käytettävissä.",
};

export const claimsBlocked: ClaimsBlockedTexts = {
  reply: "Sitä en halua arvailla. Roots on ihon- ja hiustenhoitoa, ei lääke, joten en voi ottaa kantaa iho-ongelmiin tai hoitoihin. Jos jokin vaivaa sinua, käänny kampaajan, ihonhoitajan tai lääkärin puoleen. Jos haluat tietää, mitä tuotteissa on ja miten niitä käytetään, kerron mielelläni – tai kirjoita osoitteeseen hej@roots.nu.",
};
