import type { GradeLabelsTexts, MilestoneRemainingTexts, MilestoneTextsTexts } from "../texts/milestones";

export const gradeLabels: GradeLabelsTexts = {
  diamond: "Diamant",
  gold: "Gull",
  silver: "Sølv",
  bronze: "Bronse",
  starter: "Nybegynner",
};

export const milestoneTexts: MilestoneTextsTexts = {
  first_sale: {
    label: "Første salg!",
    description: "Du har gjort ditt første salg. En god start!",
  },
  "5_packages": {
    label: "5 pakker solgt",
    description: "Fantastisk! Du har solgt 5 pakker.",
  },
  "10_packages": {
    label: "10 pakker solgt",
    description: "Tosifret! 10 pakker solgt.",
  },
  "5000_sek": {
    label: "5 000 SEK",
    description: "Dere har passert 5 000 SEK i salg!",
  },
  halfway: {
    label: "Halvveis!",
    description: "Dere er halvveis til målet. Stå på!",
  },
  "25_packages": {
    label: "25 pakker solgt",
    description: "Imponerende! 25 pakker solgt.",
  },
  "10000_sek": {
    label: "10 000 SEK",
    description: "Fantastisk! Over 10 000 SEK!",
  },
  "50_packages": {
    label: "50 pakker solgt",
    description: "50 pakker! Dere er en skikkelig salgsmaskin!",
  },
  goal_reached: {
    label: "Målet er nådd!",
    description: "Gratulerer! Dere har nådd salgsmålet!",
  },
};

export const milestoneRemaining: MilestoneRemainingTexts = {
  packagesOne: "{n} pakke igjen",
  packages: "{n} pakker igjen",
  amount: "{amount} igjen",
};
