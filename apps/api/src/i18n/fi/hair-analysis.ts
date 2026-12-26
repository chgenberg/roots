import type { HairAnalysisTextsTexts } from "../texts/hair-analysis";

export const hairAnalysisTexts: HairAnalysisTextsTexts = {
  unavailable: "Toiminto ei ole käytettävissä.",
  invalidJson: "Virheellinen JSON",
  consentRequired: "Suostumus vaaditaan",
  ageRequired: "Analyysi edellyttää, että olet vähintään 18-vuotias tai että sinulla on huoltajan suostumus.",
  emailRequired: "Kelvollinen sähköpostiosoite vaaditaan",
  bothImages: "Molemmat kuvat vaaditaan",
  imagesTooLarge: "Kuvat ovat liian suuria. Kokeile pienempiä tiedostoja.",
  invalidImage: "Virheellinen kuvamuoto. Käytä JPEG-, PNG- tai WebP-muotoa.",
  overloaded: "Palvelu on tilapäisesti ylikuormitettu. Yritä hetken kuluttua uudelleen.",
  dailyLimit: "Olet saavuttanut päivän analyysien enimmäismäärän. Yritä huomenna uudelleen.",
  globalCap: "Kuva-analyysin päivän kapasiteetti on täynnä. Yritä uudelleen puolenyön jälkeen tai ota meihin yhteyttä.",
  disclaimerIndicative: "Suuntaa-antavaa tietoa – ei korvaa ammattilaisen hoitoa.",
  disclaimerAi: "Tekoälyn tuottama analyysi – tarkista tärkeät tiedot. Ei korvaa ammattilaisen hoitoa.",
  notHair: "Emme tunnistaneet kuvista hiuksia. Lataa uudet kuvat, joissa hiuksesi näkyvät selvästi.",
  fallback: {
    notConfigured: "Palvelimelle ei ole määritetty tekoälyä. Ota yhteyttä osoitteeseen hej@roots.nu, niin saat henkilökohtaista neuvontaa.",
    failed: "Emme voineet juuri nyt tehdä täydellistä analyysia, mutta tästä voit aloittaa. Kirjoita osoitteeseen hej@roots.nu, niin palaamme asiaan henkilökohtaisilla neuvoilla.",
    lifestyleTips: [
      "Pese hiukset 2–3 kertaa viikossa miedolla shampoolla.",
      "Vältä liiallista kuumuutta (föönaa miedolla lämmöllä ja jätä suoristusrauta väliin, kun voit).",
      "Käytä hoitoainetta säännöllisesti – latvoihin ja pituuksiin, ei hiuspohjaan.",
    ],
    nutritionTips: [
      "Juo riittävästi vettä joka päivä.",
      "Syö monipuolisesti ja suosi proteiinia, omega-3-rasvahappoja ja rautapitoisia ruokia.",
    ],
    recommendation: "Roots Premium-paketti on helppo kolmivaiheinen rutiini päivittäiseen hoitoon.",
    disclaimer: "Suuntaa-antavaa tietoa – ei korvaa kampaajan tai ihotautilääkärin ammattiapua.",
  },
};
