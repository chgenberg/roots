import type { DefaultCampaignNameTexts, DemoCampaignsTexts, DemoNamesTexts } from "../texts/demo-data";

export const demoCampaigns: DemoCampaignsTexts = {
  "demo-varkampanj-2026": {
    name: "Kevätkampanja 2026 (demo)",
    description: "Varainkeruu uusiin pelipaitoihin ja vierasotteluihin.",
    story: "Demo Fotbollsklubb kerää rahaa, jotta se pääsee jokavuotiseen ennakkokauden turnaukseen Malmöön. Jokaisesta paketista seura saa 35 % tukea.",
  },
  "demo-hostkampanj-2026": {
    name: "Syyskampanja 2026 (demo)",
    description: "Seura myy Roots-paketteja rahoittaakseen junioriturnauksen Helsingborgissa.",
    story: "Demo IF Sundsvall kerää rahaa yhteiseen junioriturnaukseen. Jokaisesta paketista seura saa 35 % tukea – rahat menevät matkoihin, majoitukseen ja osallistumismaksuihin.",
  },
};

export const demoNames: DemoNamesTexts = {
  footballClub: "Demo-jalkapalloseura",
  clubAdmin: "Anna Klubbsson",
  seller: "Erik Myyjä",
  bandySociety: "Tukholman yleinen bandyseura",
  menFirstTeam: "Miesten edustusjoukkue (demo)",
  u14Blue: "P14 Siniset (demo)",
};

export const defaultCampaignName: DefaultCampaignNameTexts = {
  spring: "Roots-myynti, kevät {year}",
  autumn: "Roots-myynti, syksy {year}",
};
