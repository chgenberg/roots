import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

const gradeLabelsSource = {
  diamond: { sv: "Diamant", en: "Diamond" },
  gold: { sv: "Guld", en: "Gold" },
  silver: { sv: "Silver", en: "Silver" },
  bronze: { sv: "Brons", en: "Bronze" },
  starter: { sv: "Nybörjare", en: "Starter" },
};
export type GradeLabelsTexts = Texts<typeof gradeLabelsSource>;
export const gradeLabels = withTranslations("gradeLabels", gradeLabelsSource);

const milestoneTextsSource = {
  first_sale: {
    sv: {
      label: "Första försäljningen!",
      description: "Du har gjort din första försäljning. Bra start!",
    },
    en: {
      label: "First sale!",
      description: "You have made your first sale. Great start!",
    },
  },
  "5_packages": {
    sv: {
      label: "5 paket sålda",
      description: "Fantastiskt! Du har sålt 5 paket.",
    },
    en: {
      label: "5 packs sold",
      description: "Fantastic! You have sold 5 packs.",
    },
  },
  "10_packages": {
    sv: {
      label: "10 paket sålda",
      description: "Dubbla siffror! 10 paket sålda.",
    },
    en: {
      label: "10 packs sold",
      description: "Double digits! 10 packs sold.",
    },
  },
  "5000_sek": {
    sv: {
      label: "5 000 kr",
      description: "Ni har passerat 5 000 kr i försäljning!",
    },
    en: {
      label: "SEK 5,000",
      description: "You have passed SEK 5,000 in sales!",
    },
  },
  halfway: {
    sv: {
      label: "Halvvägs!",
      description: "Ni är halvvägs till målet. Fortsätt!",
    },
    en: {
      label: "Halfway!",
      description: "You are halfway to the goal. Keep going!",
    },
  },
  "25_packages": {
    sv: {
      label: "25 paket sålda",
      description: "Imponerande! 25 paket sålda.",
    },
    en: {
      label: "25 packs sold",
      description: "Impressive! 25 packs sold.",
    },
  },
  "10000_sek": {
    sv: {
      label: "10 000 kr",
      description: "Fantastiskt! Över 10 000 kr!",
    },
    en: {
      label: "SEK 10,000",
      description: "Fantastic! Over SEK 10,000!",
    },
  },
  "50_packages": {
    sv: {
      label: "50 paket sålda",
      description: "50 paket! Ni är en riktig säljmaskin!",
    },
    en: {
      label: "50 packs sold",
      description: "50 packs! You are a real sales machine!",
    },
  },
  goal_reached: {
    sv: {
      label: "Mål uppnått!",
      description: "Grattis! Ni har nått ert försäljningsmål!",
    },
    en: {
      label: "Goal reached!",
      description: "Congratulations! You have reached your sales goal!",
    },
  },
};
export type MilestoneTextsTexts = Texts<typeof milestoneTextsSource>;
export const milestoneTexts = withTranslations("milestoneTexts", milestoneTextsSource);

const milestoneRemainingSource = {
  sv: {
    packagesOne: "{n} paket kvar",
    packages: "{n} paket kvar",
    amount: "{amount} kvar",
  },
  en: {
    packagesOne: "{n} pack left",
    packages: "{n} packs left",
    amount: "{amount} left",
  },
};
export type MilestoneRemainingTexts = Texts<typeof milestoneRemainingSource>;
export const milestoneRemaining = withTranslations("milestoneRemaining", milestoneRemainingSource);
