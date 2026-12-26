import type { ChartsTexts } from "../dictionaries/charts";

export const charts: ChartsTexts = {
  vsPrevious: "vs. forrige periode",
  empty: "Ingen data ennå. Grafen fylles ut automatisk når dere får de første betalte ordrene.",
  trendAria: "Salgsutvikling",
  splitAria: "Fordeling",
  goalAria: "Fremgang mot målet",
  ofGoal: "av målet",
  goal: "Mål: {amount}",
  noGoal: "Ikke satt noe mål ennå",
  paymentMethod: {
    swish: "Via laget",
    card: "Kort",
    klarna: "Stripe",
    stripe: "Stripe",
    cash: "Via laget",
    viaTeam: "Via laget",
    unknown: "Ukjent",
  },
};
