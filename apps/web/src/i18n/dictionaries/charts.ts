import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Diagrammen. De visas både för inloggade och i den publika kalkylatorn. */
const chartsSource = {
  sv: {
    vsPrevious: "vs förra perioden",
    empty: "Ingen data ännu. Grafen fylls i automatiskt när ni får era första betalda ordrar.",
    trendAria: "Försäljningstrend",
    splitAria: "Fördelning",
    goalAria: "Mål-progress",
    ofGoal: "av målet",
    goal: "Mål: {amount}",
    noGoal: "Inget mål satt ännu",
    paymentMethod: {
      swish: "Via laget",
      card: "Kort",
      klarna: "Stripe",
      stripe: "Stripe",
      cash: "Via laget",
      viaTeam: "Via laget",
      unknown: "Okänd",
    },
  },
  en: {
    vsPrevious: "vs previous period",
    empty: "No data yet. The chart fills in automatically once you get your first paid orders.",
    trendAria: "Sales trend",
    splitAria: "Breakdown",
    goalAria: "Goal progress",
    ofGoal: "of goal",
    goal: "Goal: {amount}",
    noGoal: "No goal set yet",
    paymentMethod: {
      swish: "Via the team",
      card: "Card",
      klarna: "Stripe",
      stripe: "Stripe",
      cash: "Via the team",
      viaTeam: "Via the team",
      unknown: "Unknown",
    },
  },
};
export type ChartsTexts = Texts<typeof chartsSource>;
export const charts = withTranslations("charts", chartsSource);
