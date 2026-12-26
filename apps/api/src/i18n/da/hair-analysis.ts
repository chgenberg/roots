import type { HairAnalysisTextsTexts } from "../texts/hair-analysis";

export const hairAnalysisTexts: HairAnalysisTextsTexts = {
  unavailable: "Funktionen er ikke tilgængelig.",
  invalidJson: "Ugyldig JSON",
  consentRequired: "Samtykke er påkrævet",
  ageRequired: "Analysen kræver, at du er mindst 18 år eller har din forælders eller værges tilladelse.",
  emailRequired: "Der kræves en gyldig e-mailadresse",
  bothImages: "Begge billeder er påkrævet",
  imagesTooLarge: "Billederne er for store. Prøv mindre filer.",
  invalidImage: "Ugyldigt billedformat. Brug JPEG, PNG eller WebP.",
  overloaded: "Tjenesten er midlertidigt overbelastet. Prøv igen om lidt.",
  dailyLimit: "Du har nået dagens grænse for analyser. Prøv igen i morgen.",
  globalCap: "Billedanalysen har nået dagens loft. Prøv igen efter midnat, eller kontakt os.",
  disclaimerIndicative: "Vejledende information – erstatter ikke professionel behandling.",
  disclaimerAi: "AI-genereret analyse – tjek vigtige oplysninger. Erstatter ikke professionel behandling.",
  notHair: "Vi kunne ikke genkende hår på billederne. Upload nye billeder, der tydeligt viser dit hår.",
  fallback: {
    notConfigured: "AI er ikke konfigureret på serveren. Kontakt os på hej@roots.nu for personlig rådgivning.",
    failed: "Vi kunne ikke lave en komplet analyse lige nu, men du kan starte her. Skriv til hej@roots.nu, så vender vi tilbage med personlig rådgivning.",
    lifestyleTips: [
      "Vask håret 2–3 gange om ugen med en mild shampoo.",
      "Undgå for meget varme (føntør ved lav varme, og drop glattejernet, når du kan).",
      "Brug balsam jævnligt – fokusér på længderne, ikke hovedbunden.",
    ],
    nutritionTips: [
      "Drik nok vand hver dag.",
      "Spis varieret med vægt på protein, omega-3 og jernrige fødevarer.",
    ],
    recommendation: "Roots Premiumpakke er en enkel rutine i tre trin til daglig pleje.",
    disclaimer: "Vejledende information – erstatter ikke professionel rådgivning fra frisør eller hudlæge.",
  },
};
