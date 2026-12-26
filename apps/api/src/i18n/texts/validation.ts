import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Meddelandena i formulärens scheman (`@roots/contracts`). Se `lib/zod-i18n.ts`. */
const validationSource = {
  sv: {
    password8: "Lösenord måste vara minst 8 tecken",
    password12: "Lösenord måste vara minst 12 tecken",
    clubName: "Föreningsnamn krävs",
    emailInvalid: "Ogiltig e-postadress",
    emailRequired: "En giltig e-postadress krävs",
    contactName: "Kontaktperson krävs",
    teamName: "Lagnamn krävs",
    name: "Namn krävs",
    currentPassword: "Nuvarande lösenord krävs",
    newPassword8: "Nytt lösenord måste vara minst 8 tecken",
    newPasswordTooLong: "Nytt lösenord är för långt",
    campaignName: "Kampanjnamn krävs",
    goalPositive: "Mål måste vara positivt",
  },
  en: {
    password8: "Password must be at least 8 characters",
    password12: "Password must be at least 12 characters",
    clubName: "Club name is required",
    emailInvalid: "Invalid email address",
    emailRequired: "A valid email address is required",
    contactName: "Contact name is required",
    teamName: "Team name is required",
    name: "Name is required",
    currentPassword: "Current password is required",
    newPassword8: "New password must be at least 8 characters",
    newPasswordTooLong: "New password is too long",
    campaignName: "Campaign name is required",
    goalPositive: "Goal must be a positive number",
  },
};
export type ValidationTexts = Texts<typeof validationSource>;
export const validation = withTranslations("validation", validationSource);
