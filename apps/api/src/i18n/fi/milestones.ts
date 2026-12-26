import type { GradeLabelsTexts, MilestoneRemainingTexts, MilestoneTextsTexts } from "../texts/milestones";

export const gradeLabels: GradeLabelsTexts = {
  diamond: "Timantti",
  gold: "Kulta",
  silver: "Hopea",
  bronze: "Pronssi",
  starter: "Aloittelija",
};

export const milestoneTexts: MilestoneTextsTexts = {
  first_sale: {
    label: "Ensimmäinen myynti!",
    description: "Teit ensimmäisen myyntisi. Hyvä alku!",
  },
  "5_packages": {
    label: "5 pakettia myyty",
    description: "Mahtavaa! Olet myynyt 5 pakettia.",
  },
  "10_packages": {
    label: "10 pakettia myyty",
    description: "Kaksinumeroinen luku! 10 pakettia myyty.",
  },
  "5000_sek": {
    label: "5 000 SEK",
    description: "Olette ylittäneet 5 000 SEK myynnissä!",
  },
  halfway: {
    label: "Puolivälissä!",
    description: "Puolet tavoitteesta on koossa. Jatkakaa!",
  },
  "25_packages": {
    label: "25 pakettia myyty",
    description: "Upeaa! 25 pakettia myyty.",
  },
  "10000_sek": {
    label: "10 000 SEK",
    description: "Mahtavaa! Yli 10 000 SEK!",
  },
  "50_packages": {
    label: "50 pakettia myyty",
    description: "50 pakettia! Olette todellinen myyntikone!",
  },
  goal_reached: {
    label: "Tavoite saavutettu!",
    description: "Onnittelut! Olette saavuttaneet myyntitavoitteenne!",
  },
};

export const milestoneRemaining: MilestoneRemainingTexts = {
  packagesOne: "{n} paketti jäljellä",
  packages: "{n} pakettia jäljellä",
  amount: "{amount} jäljellä",
};
