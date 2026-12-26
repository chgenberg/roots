import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/**
 * Demoföreningens texter ligger på svenska i databasen (`packages/db`). På de
 * andra språken visas de här i stället, se `lib/demo-i18n.ts`.
 */
const demoCampaignsSource = {
  "demo-varkampanj-2026": {
    sv: {
      name: "Vårkampanj 2026 (Demo)",
      description: "Insamling till nya tröjor och bortamatcher.",
      story:
        "Demo Fotbollsklubb samlar in pengar för att kunna åka på den årliga försäsongsturneringen i Malmö. Varje paket ger föreningen 35 % i bidrag.",
    },
    en: {
      name: "Spring Campaign 2026 (Demo)",
      description: "Fundraising for new jerseys and away matches.",
      story:
        "Demo Football Club is raising money for the annual pre-season tournament in Malmö. Every pack gives the club a 35% contribution.",
    },
  },
  "demo-hostkampanj-2026": {
    sv: {
      name: "Höstkampanj 2026 (Demo)",
      description:
        "Föreningen säljer Roots-paket för att finansiera ungdoms-cup i Helsingborg.",
      story:
        "Demo IF Sundsvall samlar in pengar till en gemensam ungdoms-cup. Varje paket ger föreningen 35 % i bidrag — pengarna går till resa, boende och matchanmälningar.",
    },
    en: {
      name: "Autumn Campaign 2026 (Demo)",
      description: "The club sells Roots packs to fund a youth cup in Helsingborg.",
      story:
        "Demo IF Sundsvall is raising money for a shared youth cup. Every pack gives the club a 35% contribution — funds go to travel, accommodation and match fees.",
    },
  },
};
export type DemoCampaignsTexts = Texts<typeof demoCampaignsSource>;
export const demoCampaigns = withTranslations("demoCampaigns", demoCampaignsSource);

const demoNamesSource = {
  sv: {
    footballClub: "Demo Fotbollsklubb",
    clubAdmin: "Anna Klubbsson",
    seller: "Erik Säljare",
    bandySociety: "Stockholm Allmänna Bandysällskap",
    menFirstTeam: "Herr A-lag (Demo)",
    u14Blue: "P14 Blå (Demo)",
  },
  en: {
    footballClub: "Demo Football Club",
    clubAdmin: "Anna Clubson",
    seller: "Erik Seller",
    bandySociety: "Stockholm Public Bandy Society",
    menFirstTeam: "Men's First Team (Demo)",
    u14Blue: "U14 Blue (Demo)",
  },
};
export type DemoNamesTexts = Texts<typeof demoNamesSource>;
export const demoNames = withTranslations("demoNames", demoNamesSource);

/** Standardnamnet från snabbstarten ("Roots-försäljning hösten 2026"). */
const defaultCampaignNameSource = {
  sv: {
    spring: "Roots-försäljning våren {year}",
    autumn: "Roots-försäljning hösten {year}",
  },
  en: {
    spring: "Roots sale spring {year}",
    autumn: "Roots sale autumn {year}",
  },
};
export type DefaultCampaignNameTexts = Texts<typeof defaultCampaignNameSource>;
export const defaultCampaignName = withTranslations("defaultCampaignName", defaultCampaignNameSource);
