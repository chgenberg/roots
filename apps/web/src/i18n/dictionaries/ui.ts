import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

/** Småtexter i gemensamma komponenter. */
const uiSource = {
  sv: {
    loading: "Laddar…",
    toLightMode: "Byt till ljust läge",
    toDarkMode: "Byt till mörkt läge",
    copyLink: "Kopiera länk",
    email: "E-post",
    orgNumber: "Org.nr",
    country: "Sverige",
    chooseLanguage: "Välj språk",
    /** Filnamn på nedladdade listor, utan mellanslag och prickar. */
    fileOrders: "bestallningar",
    fileTeam: "lag",
    fileClubOrders: "klubb-bestallningar",
    productType: {
      basic: "Paket — schampo och balsam",
      exclusive: "Paket — fyra flaskor",
      bundle: "Paket — alla tre",
      shampoo: "Schampo",
      conditioner: "Balsam",
      bodyWash: "Body Wash",
      other: "Produkt",
    },
    globalError: {
      eyebrow: "Något gick fel",
      title: "Ett oväntat fel uppstod",
      body: "Vi beklagar besväret. Försök att ladda om sidan eller gå tillbaka till startsidan.",
      retry: "Försök igen",
      home: "Till startsidan",
    },
    cookies: {
      title: "Cookies på roots.nu",
      body: "Vi vill använda Google Analytics för att se hur sajten används, så att vi kan göra den bättre. Det sätter analyscookies. Inget används för annonsering.",
      readMore: "Läs mer",
      accept: "Acceptera",
      deny: "Neka",
      settings: "Cookieinställningar",
    },
  },
  en: {
    loading: "Loading…",
    toLightMode: "Switch to light mode",
    toDarkMode: "Switch to dark mode",
    copyLink: "Copy link",
    email: "Email",
    orgNumber: "Company reg. no.",
    country: "Sweden",
    chooseLanguage: "Choose language",
    fileOrders: "orders",
    fileTeam: "team",
    fileClubOrders: "club-orders",
    productType: {
      basic: "Pack — shampoo and conditioner",
      exclusive: "Pack — four bottles",
      bundle: "Pack — all three",
      shampoo: "Shampoo",
      conditioner: "Conditioner",
      bodyWash: "Body Wash",
      other: "Product",
    },
    globalError: {
      eyebrow: "Something went wrong",
      title: "An unexpected error occurred",
      body: "Sorry about that. Please try reloading the page or go back to the home page.",
      retry: "Try again",
      home: "Back to home",
    },
    cookies: {
      title: "Cookies on roots.nu",
      body: "We'd like to use Google Analytics to see how the site is used so we can improve it. This sets analytics cookies. Nothing is used for advertising.",
      readMore: "Read more",
      accept: "Accept",
      deny: "Decline",
      settings: "Cookie settings",
    },
  },
} as const satisfies Record<SourceLocale, unknown>;
export type UiTexts = Texts<typeof uiSource>;
export const ui = withTranslations("ui", uiSource);
