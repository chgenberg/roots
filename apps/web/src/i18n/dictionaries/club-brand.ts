import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

const clubBrandSource = {
  sv: {
    websiteLabel: "Föreningens webbplats eller webbshop",
    websiteHint:
      "Vi hämtar loggan och föreningens färger därifrån, så att shoppen, inloggningen och dashboards känns som föreningens egna.",
    reading: "Läser föreningens webbplats…",
    fetch: "Hämta logga och färger",
    fetchAgain: "Hämta igen",
    found: "Det här hittade vi",
    nothing: "Hittade ingen tydlig logga på sidan. Du kan välja färg själv.",
    unreachable: "Webbplatsen svarade inte. Kontrollera adressen eller välj färg själv.",
    invalid: "Webbadressen ser inte rätt ut.",
    limited: "För många försök just nu. Vänta en stund.",
    logo: "Logga",
    noLogo: "Ingen logga",
    colours: "Färger",
    mainColour: "Huvudfärg",
    pickMain: "Välj som huvudfärg",
    ownColour: "Egen färg",
    removeLogo: "Ta bort loggan",
    reset: "Använd Roots färger",
    preview: "Så här ser det ut",
    previewGoal: "Lagets mål",
    previewButton: "Köp",
    saved: "Föreningens profil är sparad.",
    save: "Spara profilen",
    sectionTitle: "Föreningens logga och färger",
    sectionBody:
      "Visas i föreningens shoppar, på inbjudningssidorna och i dashboards för föreningen, lagen och säljarna — tillsammans med Roots färger.",
  },
  en: {
    websiteLabel: "Club website or web shop",
    websiteHint:
      "We fetch the logo and the club's colours from there, so the shop, sign-in and dashboards feel like the club's own.",
    reading: "Reading the club's website…",
    fetch: "Fetch logo and colours",
    fetchAgain: "Fetch again",
    found: "This is what we found",
    nothing: "No clear logo on the page. You can pick a colour yourself.",
    unreachable: "The website did not respond. Check the address or pick a colour yourself.",
    invalid: "The web address does not look right.",
    limited: "Too many attempts right now. Please wait a moment.",
    logo: "Logo",
    noLogo: "No logo",
    colours: "Colours",
    mainColour: "Main colour",
    pickMain: "Use as main colour",
    ownColour: "Custom colour",
    removeLogo: "Remove logo",
    reset: "Use Roots colours",
    preview: "Preview",
    previewGoal: "Team goal",
    previewButton: "Buy",
    saved: "The club profile is saved.",
    save: "Save profile",
    sectionTitle: "Club logo and colours",
    sectionBody:
      "Shown in the club's shops, on the invite pages and in the dashboards for the club, teams and sellers — together with Roots' colours.",
  },
} as const;
export type ClubBrandTexts = Texts<typeof clubBrandSource>;
export const clubBrand = withTranslations("clubBrand", clubBrandSource);
