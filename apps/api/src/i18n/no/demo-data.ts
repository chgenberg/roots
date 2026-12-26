import type { DefaultCampaignNameTexts, DemoCampaignsTexts, DemoNamesTexts } from "../texts/demo-data";

export const demoCampaigns: DemoCampaignsTexts = {
  "demo-varkampanj-2026": {
    name: "Vårkampanje 2026 (Demo)",
    description: "Innsamling til nye drakter og bortekamper.",
    story: "Demo Fotballklubb samler inn penger for å kunne dra på den årlige oppkjøringsturneringen i Malmö. Hver pakke gir klubben 35 % i støtte.",
  },
  "demo-hostkampanj-2026": {
    name: "Høstkampanje 2026 (Demo)",
    description: "Klubben selger Roots-pakker for å finansiere en ungdomscup i Helsingborg.",
    story: "Demo IF Sundsvall samler inn penger til en felles ungdomscup. Hver pakke gir klubben 35 % i støtte – pengene går til reise, overnatting og kampavgifter.",
  },
};

export const demoNames: DemoNamesTexts = {
  footballClub: "Demo Fotballklubb",
  clubAdmin: "Anna Klubbsson",
  seller: "Erik Selger",
  bandySociety: "Stockholm Allmänna Bandysällskap",
  menFirstTeam: "Herrer A-lag (Demo)",
  u14Blue: "G14 Blå (Demo)",
};

export const defaultCampaignName: DefaultCampaignNameTexts = {
  spring: "Roots-salg våren {year}",
  autumn: "Roots-salg høsten {year}",
};
