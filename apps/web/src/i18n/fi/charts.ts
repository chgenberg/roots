import type { ChartsTexts } from "../dictionaries/charts";

export const charts: ChartsTexts = {
  vsPrevious: "vs. edellinen jakso",
  empty: "Ei vielä tietoja. Kaavio täyttyy automaattisesti, kun saatte ensimmäiset maksetut tilaukset.",
  trendAria: "Myynnin kehitys",
  splitAria: "Jakauma",
  goalAria: "Tavoitteen edistyminen",
  ofGoal: "tavoitteesta",
  goal: "Tavoite: {amount}",
  noGoal: "Ei vielä tavoitetta",
  paymentMethod: {
    swish: "Joukkueen kautta",
    card: "Kortti",
    klarna: "Stripe",
    stripe: "Stripe",
    cash: "Joukkueen kautta",
    viaTeam: "Joukkueen kautta",
    unknown: "Tuntematon",
  },
};
