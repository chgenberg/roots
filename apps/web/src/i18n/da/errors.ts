import type { CancelDeletionTexts, ErrorsTexts } from "../dictionaries/errors";

export const errors: ErrorsTexts = {
  eyebrow: "Noget gik galt",
  title: "Der opstod en uventet fejl",
  body: "Genindlæs siden, og prøv igen. Virker det ikke, så gå tilbage til forsiden.",
  retry: "Prøv igen",
  home: "Til forsiden",
  close: "Luk",
  closeToast: "Luk beskeden",
};

export const cancelDeletion: CancelDeletionTexts = {
  metaTitle: "Annuller sletning – Roots",
  metaDescription: "Annuller den igangværende sletning af din Roots-konto.",
  title: "Annuller sletningen af din Roots-konto",
  body: "Klik på knappen herunder for at beholde din konto.",
  successTitle: "Sletningen er annulleret.",
  successBody: "Din konto findes stadig, og du kan logge ind som normalt.",
  expiredTitle: "Linket er ikke længere gyldigt.",
  expiredBody: "Vil du beholde kontoen? Log ind, og vælg \"Annuller sletning\" under Indstillinger, hvis knappen er der, eller skriv til",
  cancelFailed: "Sletningen kunne ikke annulleres ({status}). Prøv igen.",
  genericError: "Noget gik galt. Prøv igen.",
  submitting: "Annullerer…",
  keepAccount: "Behold min konto",
  backToLogin: "Tilbage til login",
};
