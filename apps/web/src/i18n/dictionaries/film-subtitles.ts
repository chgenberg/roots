import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/**
 * Filmens undertexter, en rad per inslag. Webbläsaren läser dem som
 * `public/film/roots-film-v3-<språk>.vtt`; filerna för danska, norska och
 * finska skrivs härifrån av `scripts/i18n` med tiderna ur den engelska.
 */
const filmSubtitlesSource = {
  sv: [
    "Ska laget på cup?",
    "Sälj något som alla använder.\nPremiumpaket, 399 kr",
    "Lagledaren delar en QR-kod.",
    "Varje spelare får en egen butik.",
    "Köpt med fyra tryck.",
    "35 % till laget på varje köp.",
    "Köp efter köp.",
    "Målet nått!\n16 758 kr till laget.",
    "Inga listor. Inget lager. Inga pengar att räkna.",
    "35 % till föreningen.\nVardagsprodukter som tar slut.",
    "Allt i översikten.",
    "Utbetalt till föreningen.",
    "Allt levereras samlat till laget.",
    "Premium för föreningslivet.\n35 % stannar i föreningen.",
    "Kom igång på roots.nu\nFöreningen, laget, spelarna och köparna i filmen är påhittade.",
  ],
  en: [
    "Is the team going to a cup?",
    "Sell something everyone uses.\nPremium pack, SEK 399",
    "The team leader shares a QR code.",
    "Every player gets their own shop.",
    "Bought in four taps.",
    "35% to the team on every purchase.",
    "Purchase after purchase.",
    "Goal reached!\nSEK 16,758 to the team.",
    "No lists. No stock. No money to count.",
    "35% to the club.\nEveryday products that run out.",
    "Everything in the overview.",
    "Paid out to the club.",
    "Everything is delivered together to the team.",
    "Premium for club life.\n35% stays with the club.",
    "Get started at roots.nu\nThe club, team, players and buyers in the film are made up.",
  ],
};
export type FilmSubtitlesTexts = Texts<typeof filmSubtitlesSource>;
export const filmSubtitles = withTranslations("filmSubtitles", filmSubtitlesSource);
