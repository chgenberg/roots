import type { CancelDeletionTexts, ErrorsTexts } from "../dictionaries/errors";

export const errors: ErrorsTexts = {
  eyebrow: "Noe gikk galt",
  title: "Det oppstod en uventet feil",
  body: "Last inn siden på nytt og prøv igjen. Hvis det ikke virker, gå tilbake til forsiden.",
  retry: "Prøv igjen",
  home: "Til forsiden",
  close: "Lukk",
  closeToast: "Lukk meldingen",
};

export const cancelDeletion: CancelDeletionTexts = {
  metaTitle: "Avbryt sletting – Roots",
  metaDescription: "Avbryt den pågående slettingen av Roots-kontoen din.",
  title: "Avbryt slettingen av Roots-kontoen din",
  body: "Klikk på knappen nedenfor for å beholde kontoen.",
  successTitle: "Slettingen er avbrutt.",
  successBody: "Kontoen din finnes fortsatt, og du kan logge inn som vanlig.",
  expiredTitle: "Lenken er ikke lenger gyldig.",
  expiredBody: "Vil du beholde kontoen? Logg inn og velg «Avbryt sletting» under Innstillinger hvis knappen finnes der, eller send e-post til",
  cancelFailed: "Kunne ikke avbryte slettingen ({status}). Prøv igjen.",
  genericError: "Noe gikk galt. Prøv igjen.",
  submitting: "Avbryter…",
  keepAccount: "Behold kontoen",
  backToLogin: "Tilbake til innlogging",
};
