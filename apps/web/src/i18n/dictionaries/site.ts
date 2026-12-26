import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

/** Texter som bara servern skriver: delningsbild, flöde, metadata, proxyn. */
const siteSource = {
  sv: {
    description:
      "Naturlig hårvård för föreningslivet. Schampo, balsam och body wash — utvecklat i Norden.",
    skipToContent: "Hoppa till innehåll",
    ogTagline: "Föreningsnära hårvård",
    feedTitle: "Roots Guider",
    feedDescription: "Guider om föreningsförsäljning, hårvård och Roots produkter.",
    homeTitle: "Hårvård som föreningar säljer",
    homeDescription:
      "Schampo, balsam och body wash. Föreningar säljer Roots och behåller 35 % av varje köp.",
    organizationDescription:
      "Naturlig hårvård för föreningslivet i Sverige. Premiumprodukter som säljs via föreningsförsäljning.",
    backendTimeout: "Servern svarade inte i tid. Försök igen.",
    backendUnreachable: "Kunde inte nå servern. Försök igen.",
  },
  en: {
    description:
      "Natural hair care for sports clubs. Shampoo, conditioner and body wash — developed in the Nordics.",
    skipToContent: "Skip to content",
    ogTagline: "Natural hair care for clubs",
    feedTitle: "Roots Guides",
    feedDescription: "Guides on club fundraising, hair care and Roots products.",
    homeTitle: "Hair care that clubs sell",
    homeDescription:
      "Shampoo, conditioner and body wash. Clubs sell Roots and keep 35% of every purchase.",
    organizationDescription:
      "Natural hair care for sports clubs in Sweden. Premium products sold through club fundraising.",
    backendTimeout: "The server did not respond in time. Please try again.",
    backendUnreachable: "Could not reach the server. Please try again.",
  },
} as const satisfies Record<SourceLocale, Record<string, string>>;
export type SiteTexts = Texts<typeof siteSource>;
export const site = withTranslations("site", siteSource);
