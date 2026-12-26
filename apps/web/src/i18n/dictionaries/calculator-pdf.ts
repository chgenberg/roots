import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

/** Räknesnurrans PDF. {share} är redan skriven som "35 %". */
const calculatorPdfSource = {
  sv: {
    title: "Vad kan {club} tjäna?",
    titleNoClub: "Vad kan er förening tjäna?",
    intro:
      "Ett räkneexempel utifrån era egna antaganden. Föreningen får {share} av allt som säljs, och Roots sköter material, digitala butiker, packning och leverans.",
    earns: "Er förening tjänar",
    wholeShare: "Hela {share} till föreningen",
    example: "Ett räkneexempel",
    stepSellers: "{n} säljande medlemmar",
    stepPerMember: "x {amount} per medlem",
    stepSales: "= {amount} i försäljning",
    stepShare: "x {share} till föreningen",
    stepResult: "{amount} till föreningen",
    sellers: "Antal säljande medlemmar",
    perMember: "Försäljning per medlem",
    totalSales: "Total försäljning",
    clubShare: "Föreningens andel",
    clubPerMember: "Till föreningen per medlem",
    goal: "Föreningens mål",
    closing: "Tillsammans skapar vi en försäljning som är smidig och värdefull för hela föreningen.",
    contact: "Kontakt",
    prepared: "Framtaget {date}",
    disclaimer: "En uppskattning. Faktisk förtjänst beror på hur mycket föreningen säljer.",
    tagline: "Premium för föreningslivet",
    /** Filnamnet, utan mellanslag och prickar. */
    fileName: "Roots-Raknesnurra",
  },
  en: {
    title: "What can {club} earn?",
    titleNoClub: "What can your club earn?",
    intro:
      "An example based on your own assumptions. The club keeps {share} of everything sold, and Roots handles material, digital shops, packing and delivery.",
    earns: "Your club earns",
    wholeShare: "{share} to the club",
    example: "An example",
    stepSellers: "{n} members selling",
    stepPerMember: "x {amount} per member",
    stepSales: "= {amount} in sales",
    stepShare: "x {share} to the club",
    stepResult: "{amount} to the club",
    sellers: "Members selling",
    perMember: "Sales per member",
    totalSales: "Total sales",
    clubShare: "Club share",
    clubPerMember: "To the club per member",
    goal: "Club goal",
    closing: "Together we create a sale that is smooth and valuable for the whole club.",
    contact: "Contact",
    prepared: "Prepared {date}",
    disclaimer: "An estimate. Actual earnings depend on how much the club sells.",
    tagline: "Premium for club life",
    fileName: "Roots-Calculator",
  },
} as const satisfies Record<SourceLocale, Record<string, string>>;
export type CalculatorPdfTexts = Texts<typeof calculatorPdfSource>;
export const calculatorPdf = withTranslations("calculatorPdf", calculatorPdfSource);
