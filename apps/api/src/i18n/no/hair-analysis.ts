import type { HairAnalysisTextsTexts } from "../texts/hair-analysis";

export const hairAnalysisTexts: HairAnalysisTextsTexts = {
  unavailable: "Funksjonen er ikke tilgjengelig.",
  invalidJson: "Ugyldig JSON",
  consentRequired: "Samtykke kreves",
  ageRequired: "Analysen krever at du er 18 år eller eldre, eller har samtykke fra foresatte.",
  emailRequired: "En gyldig e-postadresse kreves",
  bothImages: "Begge bildene kreves",
  imagesTooLarge: "Bildene er for store. Prøv mindre filer.",
  invalidImage: "Ugyldig bildeformat. Bruk JPEG, PNG eller WebP.",
  overloaded: "Tjenesten er midlertidig overbelastet. Prøv igjen om litt.",
  dailyLimit: "Du har nådd grensen for antall analyser i dag. Prøv igjen i morgen.",
  globalCap: "Bildeanalysen har nådd dagens kapasitetsgrense. Prøv igjen etter midnatt eller kontakt oss.",
  disclaimerIndicative: "Veiledende informasjon – erstatter ikke profesjonell behandling.",
  disclaimerAi: "KI-generert analyse – sjekk viktig informasjon. Erstatter ikke profesjonell behandling.",
  notHair: "Vi fant ikke noe hår på bildene. Last opp nye bilder som viser håret ditt tydelig.",
  fallback: {
    notConfigured: "KI er ikke konfigurert på serveren. Kontakt oss på hej@roots.nu for personlige råd.",
    failed: "Vi kunne ikke lage en full analyse akkurat nå, men du kan begynne her. Send e-post til hej@roots.nu, så kommer vi tilbake til deg med personlige råd.",
    lifestyleTips: [
      "Vask håret 2–3 ganger i uken med en mild sjampo.",
      "Unngå for mye varme (føn på lav temperatur, dropp rettetangen når du kan).",
      "Bruk balsam jevnlig – konsentrer deg om lengdene, ikke hodebunnen.",
    ],
    nutritionTips: [
      "Drikk nok vann hver dag.",
      "Spis variert, med vekt på protein, omega-3 og jernrik mat.",
    ],
    recommendation: "Roots Premiumpakke er en enkel rutine i tre steg for daglig vedlikehold.",
    disclaimer: "Veiledende informasjon – erstatter ikke profesjonell behandling hos frisør eller hudlege.",
  },
};
