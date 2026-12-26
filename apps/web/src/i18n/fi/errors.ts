import type { CancelDeletionTexts, ErrorsTexts } from "../dictionaries/errors";

export const errors: ErrorsTexts = {
  eyebrow: "Jokin meni vikaan",
  title: "Tapahtui odottamaton virhe",
  body: "Lataa sivu uudelleen ja yritä uudestaan. Jos se ei auta, palaa etusivulle.",
  retry: "Yritä uudelleen",
  home: "Etusivulle",
  close: "Sulje",
  closeToast: "Sulje viesti",
};

export const cancelDeletion: CancelDeletionTexts = {
  metaTitle: "Peru poisto – Roots",
  metaDescription: "Peru Roots-tilisi vireillä oleva poisto.",
  title: "Peru Roots-tilisi poisto",
  body: "Klikkaa alla olevaa painiketta, niin tilisi säilyy.",
  successTitle: "Poisto on peruttu.",
  successBody: "Tilisi on edelleen olemassa, ja voit kirjautua sisään tavalliseen tapaan.",
  expiredTitle: "Linkki ei ole enää voimassa.",
  expiredBody: "Haluatko pitää tilin? Kirjaudu sisään ja valitse kohdassa Asetukset ”Peru poisto”, jos painike näkyy siellä, tai lähetä sähköpostia osoitteeseen",
  cancelFailed: "Poistoa ei voitu perua ({status}). Yritä uudelleen.",
  genericError: "Jokin meni vikaan. Yritä uudelleen.",
  submitting: "Perutaan…",
  keepAccount: "Säilytä tilini",
  backToLogin: "Takaisin kirjautumiseen",
};
