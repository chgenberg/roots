import type { GradeLabelsTexts, MilestoneRemainingTexts, MilestoneTextsTexts } from "../texts/milestones";

export const gradeLabels: GradeLabelsTexts = {
  diamond: "Diamant",
  gold: "Guld",
  silver: "Sølv",
  bronze: "Bronze",
  starter: "Begynder",
};

export const milestoneTexts: MilestoneTextsTexts = {
  first_sale: {
    label: "Første salg!",
    description: "Du har lavet dit første salg. God start!",
  },
  "5_packages": {
    label: "5 pakker solgt",
    description: "Fantastisk! Du har solgt 5 pakker.",
  },
  "10_packages": {
    label: "10 pakker solgt",
    description: "Tocifret! 10 pakker solgt.",
  },
  "5000_sek": {
    label: "5.000 SEK",
    description: "I har passeret et salg på 5.000 SEK!",
  },
  halfway: {
    label: "Halvvejs!",
    description: "I er halvvejs til målet. Bliv ved!",
  },
  "25_packages": {
    label: "25 pakker solgt",
    description: "Imponerende! 25 pakker solgt.",
  },
  "10000_sek": {
    label: "10.000 SEK",
    description: "Fantastisk! Over 10.000 SEK!",
  },
  "50_packages": {
    label: "50 pakker solgt",
    description: "50 pakker! I er en rigtig salgsmaskine!",
  },
  goal_reached: {
    label: "Målet er nået!",
    description: "Tillykke! I har nået jeres salgsmål!",
  },
};

export const milestoneRemaining: MilestoneRemainingTexts = {
  packagesOne: "{n} pakke tilbage",
  packages: "{n} pakker tilbage",
  amount: "{amount} tilbage",
};
