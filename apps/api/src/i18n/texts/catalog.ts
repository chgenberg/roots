import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Catalog display names for Stripe, emails and order status (not marketing copy). */
const productNamesSource = {
  shampoo: { sv: "Roots Schampoo", en: "Roots Schampoo" },
  conditioner: { sv: "Roots Conditioner", en: "Roots Conditioner" },
  "body-wash": { sv: "Roots Body Wash", en: "Roots Body Wash" },
  "paket-basic": { sv: "Roots Basicpaket", en: "Roots Basic pack" },
  paket: { sv: "Roots Premiumpaket", en: "Roots Premium pack" },
  "paket-exclusive": { sv: "Roots Exclusivepaket", en: "Roots Exclusive pack" },
};
export type ProductNamesTexts = Texts<typeof productNamesSource>;
export const productNames = withTranslations("productNames", productNamesSource);

/** Short shop/catalog blurbs. The DB seeds are Swedish. */
const productBlurbsSource = {
  shampoo: {
    sv: "Rengör på riktigt. Sockerbaserade tensider, SyriCalm®, neutral doft. 250 ml.",
    en: "A real clean. Sugar-based surfactants, SyriCalm®, neutral scent. 250 ml.",
  },
  conditioner: {
    sv: "Mjukt följsamt hår. Panthenol, E-vitamin och SyriCalm®. 250 ml.",
    en: "Soft, smooth hair. Panthenol, vitamin E and SyriCalm®. 250 ml.",
  },
  "body-wash": {
    sv: "Skonsam dusch. Milda tensider, Panthenol och SyriCalm®. 250 ml.",
    en: "A gentle shower. Mild surfactants, panthenol and SyriCalm®. 250 ml.",
  },
  "paket-basic": {
    sv: "Grunden för håret. Schampo och balsam. 2 × 250 ml.",
    en: "The foundation for your hair. Shampoo and conditioner. 2 × 250 ml.",
  },
  paket: {
    sv: "Tre flaskor. En rutin. Schampo, balsam och body wash. 3 × 250 ml.",
    en: "Three bottles. One routine. Shampoo, conditioner and body wash. 3 × 250 ml.",
  },
  "paket-exclusive": {
    sv: "Hela rutinen med ett extra schampo. Två schampo, balsam och body wash. 4 × 250 ml.",
    en: "The whole routine plus an extra shampoo. Two shampoos, conditioner and body wash. 4 × 250 ml.",
  },
};
export type ProductBlurbsTexts = Texts<typeof productBlurbsSource>;
export const productBlurbs = withTranslations("productBlurbs", productBlurbsSource);

/** Hair-analysis pack names shown to the end user. */
const hairPackNamesSource = {
  maintenance: { sv: "Roots Underhåll", en: "Roots Maintenance" },
  extraMoisture: { sv: "Roots Extra Fukt", en: "Roots Extra Moisture" },
  balanced: { sv: "Roots Balanserad Rutin", en: "Roots Balanced Routine" },
};
export type HairPackNamesTexts = Texts<typeof hairPackNamesSource>;
export const hairPackNames = withTranslations("hairPackNames", hairPackNamesSource);

const orderLinesSource = {
  sv: { shipping: "Frakt" },
  en: { shipping: "Shipping" },
};
export type OrderLinesTexts = Texts<typeof orderLinesSource>;
export const orderLines = withTranslations("orderLines", orderLinesSource);
