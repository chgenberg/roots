import type { DefaultCampaignNameTexts, DemoCampaignsTexts, DemoNamesTexts } from "../texts/demo-data";

export const demoCampaigns: DemoCampaignsTexts = {
  "demo-varkampanj-2026": {
    name: "Forårskampagne 2026 (Demo)",
    description: "Indsamling til nye trøjer og udekampe.",
    story: "Demo Fodboldklub samler penge ind for at kunne tage til den årlige opstartsturnering i Malmö. Hver pakke giver foreningen 35 % i bidrag.",
  },
  "demo-hostkampanj-2026": {
    name: "Efterårskampagne 2026 (Demo)",
    description: "Foreningen sælger Roots-pakker for at finansiere et ungdomsstævne i Helsingborg.",
    story: "Demo IF Sundsvall samler penge ind til et fælles ungdomsstævne. Hver pakke giver foreningen 35 % i bidrag – pengene går til rejse, overnatning og tilmelding til kampene.",
  },
};

export const demoNames: DemoNamesTexts = {
  footballClub: "Demo Fodboldklub",
  clubAdmin: "Anna Klubsen",
  seller: "Erik Sælger",
  bandySociety: "Stockholm Allmänna Bandysällskap",
  menFirstTeam: "Herrernes førstehold (Demo)",
  u14Blue: "U14 Blå (Demo)",
};

export const defaultCampaignName: DefaultCampaignNameTexts = {
  spring: "Roots-salg foråret {year}",
  autumn: "Roots-salg efteråret {year}",
};
