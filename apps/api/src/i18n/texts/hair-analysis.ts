import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Håranalysen: fel, reservsvaret och det modellen svarar när bilden inte visar hår. */
const hairAnalysisTextsSource = {
  sv: {
    unavailable: "Funktionen är inte tillgänglig.",
    invalidJson: "Ogiltig JSON",
    consentRequired: "Samtycke krävs",
    ageRequired: "Analysen kräver att du är 18 år eller äldre, eller har målsmans godkännande.",
    emailRequired: "En giltig e-postadress krävs",
    bothImages: "Båda bilderna krävs",
    imagesTooLarge: "Bilderna är för stora. Prova mindre filer.",
    invalidImage: "Ogiltigt bildformat. Använd JPEG, PNG eller WebP.",
    overloaded: "Tjänsten är tillfälligt överbelastad. Försök igen om en stund.",
    dailyLimit: "Du har nått maxgränsen för analyser idag. Försök igen imorgon.",
    globalCap: "Vision-analysen har nått dagens kapacitetstak. Försök igen efter midnatt eller kontakta oss.",
    disclaimerIndicative: "Indikativ information — ersätter inte professionell vård.",
    disclaimerAi: "AI-genererad analys — verifiera viktig information. Ersätter inte professionell vård.",
    notHair:
      "Vi kunde inte identifiera hår i bilderna. Ladda upp nya bilder som tydligt visar ditt hår.",
    fallback: {
      notConfigured:
        "AI är inte konfigurerat på servern. Kontakta oss på hej@roots.nu för personlig rådgivning.",
      failed:
        "Vi kunde inte göra en fullständig analys just nu, men du kan börja här. Maila hej@roots.nu så återkommer vi med personlig rådgivning.",
      lifestyleTips: [
        "Tvätta håret 2–3 gånger i veckan med ett milt schampo.",
        "Undvik överdriven värme (föna på låg temp, hoppa över plattången när det går).",
        "Använd balsam regelbundet — fokusera på längderna, inte hårbotten.",
      ],
      nutritionTips: [
        "Drick tillräckligt med vatten varje dag.",
        "Ät varierat med fokus på protein, omega-3 och järnrika livsmedel.",
      ],
      recommendation:
        "Roots Premiumpaket fungerar som en enkel trestegsrutin för dagligt underhåll.",
      disclaimer:
        "Indikativ information — ersätter inte professionell vård av frisör eller hudläkare.",
    },
  },
  en: {
    unavailable: "This feature is not available.",
    invalidJson: "Invalid JSON",
    consentRequired: "Consent is required",
    ageRequired: "The analysis requires that you are 18 or older, or have a guardian's consent.",
    emailRequired: "A valid email address is required",
    bothImages: "Both photos are required",
    imagesTooLarge: "The photos are too large. Please try smaller files.",
    invalidImage: "Invalid image format. Use JPEG, PNG or WebP.",
    overloaded: "The service is temporarily overloaded. Please try again in a moment.",
    dailyLimit: "You have reached today's analysis limit. Please try again tomorrow.",
    globalCap: "Vision analysis has reached today's capacity. Please try again after midnight or contact us.",
    disclaimerIndicative: "Indicative information — does not replace professional care.",
    disclaimerAi: "AI-generated analysis — please verify important information. Does not replace professional care.",
    notHair:
      "We could not identify hair in the photos. Please upload new photos that clearly show your hair.",
    fallback: {
      notConfigured:
        "AI is not configured on the server. Contact us at hej@roots.nu for personal advice.",
      failed:
        "We could not complete a full analysis right now, but you can start here. Email hej@roots.nu and we will get back with personal advice.",
      lifestyleTips: [
        "Wash your hair 2–3 times a week with a mild shampoo.",
        "Avoid excessive heat (blow-dry on low heat, skip the straightener when you can).",
        "Use conditioner regularly — focus on the lengths, not the scalp.",
      ],
      nutritionTips: [
        "Drink enough water every day.",
        "Eat a varied diet with protein, omega-3 and iron-rich foods.",
      ],
      recommendation:
        "The Roots Premium pack is a simple three-step routine for everyday maintenance.",
      disclaimer:
        "Indicative information — does not replace professional care from a hairdresser or dermatologist.",
    },
  },
} as const;
export type HairAnalysisTextsTexts = Texts<typeof hairAnalysisTextsSource>;
export const hairAnalysisTexts = withTranslations("hairAnalysisTexts", hairAnalysisTextsSource);
