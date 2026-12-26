import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

const fundraisingSource = {
  sv: {
    roleAssociation: "Förening",
    roleTeamLeader: "Lagansvarig",
    roleSeller: "Säljare",
    navOverview: "Översikt",
    navStats: "Statistik",
    navGetStarted: "Kom igång",
    navTeams: "Lag",
    navGoals: "Mål",
    navCalendar: "Kalender",
    navSettlement: "Avräkning",
    navSettings: "Inställningar",
    navSellers: "Säljare",
    navOrders: "Beställningar",
    navChat: "Chatt",
    navMyShop: "Min shop",
    navTeamChat: "Chatt med laget",
  },
  en: {
    roleAssociation: "Club",
    roleTeamLeader: "Team leader",
    roleSeller: "Seller",
    navOverview: "Overview",
    navStats: "Statistics",
    navGetStarted: "Get started",
    navTeams: "Teams",
    navGoals: "Goals",
    navCalendar: "Calendar",
    navSettlement: "Settlement",
    navSettings: "Settings",
    navSellers: "Sellers",
    navOrders: "Orders",
    navChat: "Chat",
    navMyShop: "My shop",
    navTeamChat: "Team chat",
  },
} as const satisfies Record<SourceLocale, Record<string, string>>;
export type FundraisingTexts = Texts<typeof fundraisingSource>;
export const fundraising = withTranslations("fundraising", fundraisingSource);
