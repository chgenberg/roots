/**
 * Det lead-mejlens API skriver ut på skärmen, på svenska och engelska.
 *
 * Bara gränssnittet översätts. Mejlen, mallarna och det som sparas i databasen
 * (status, lastError) är kvar på svenska och översätts först när det visas.
 */

import type { UiLocale } from "../ui-locale";

const MESSAGES = {
  notLoggedIn: { sv: "Ej inloggad", en: "Not signed in" },
  forbidden: { sv: "Behörighet saknas", en: "You do not have access" },
  demoDenied: {
    sv: "Demokontot visar bara antal, inga namn eller adresser.",
    en: "The demo account only shows counts, no names or addresses.",
  },
  unknownSender: { sv: "Okänd avsändare", en: "Unknown sender" },
  unknownLead: { sv: "Okänd förening", en: "Unknown club" },
  senderInvalid: {
    sv: 'Fyll i namn (utan tecken som < > " , ;) och en e-postadress som slutar på @{domain}',
    en: 'Enter a name (without characters such as < > " , ;) and an email address ending in @{domain}',
  },
  noAccount: {
    sv: "Det finns inget konto med den e-postadressen",
    en: "There is no account with that email address",
  },
  adminOnlyAddress: {
    sv: "Bara admin kan byta avsändaradress",
    en: "Only an admin can change the sender address",
  },
  adminOnlyCap: {
    sv: "Bara admin kan ändra antal mejl per dag",
    en: "Only an admin can change the number of emails per day",
  },
  fileUnreadable: { sv: "Filen kunde inte läsas", en: "The file could not be read" },
  notExcel: {
    sv: "Filen är inte en Excel-fil (.xlsx)",
    en: "The file is not an Excel file (.xlsx)",
  },
  chooseColumns: {
    sv: "Välj vilken kolumn som är förening och vilken som är e-post",
    en: "Choose which column is the club and which is the email address",
  },
  sheetMissing: { sv: "Bladet finns inte i filen", en: "The sheet is not in the file" },
  invalidDetails: { sv: "Ogiltiga uppgifter", en: "Invalid details" },
  alreadySent: {
    sv: "Mejlet är redan skickat och kan inte ändras",
    en: "The email has already been sent and cannot be changed",
  },
  onlyApprovedToDraft: {
    sv: "Bara godkända eller misslyckade mejl kan göras om till utkast",
    en: "Only approved or failed emails can be moved back to draft",
  },
  alreadyReplied: {
    sv: "Mottagaren har redan svarat på ett tidigare mejl. Nejet går inte att ångra.",
    en: "The recipient has already replied to an earlier email. The no cannot be undone.",
  },
  severalSenders: {
    sv: "Adressen finns hos flera avsändare. Be en administratör ångra nejet.",
    en: "The address is on more than one sender's list. Ask an administrator to undo the no.",
  },
  beingSent: {
    sv: "Mejlet håller på att skickas. Försök igen om en stund.",
    en: "The email is being sent. Please try again in a moment.",
  },
  notSentYet: {
    sv: "Markera svar och möten först när mejlet är skickat",
    en: "Mark replies and meetings only after the email has been sent",
  },
  badWebsite: {
    sv: "Webbplatsen ser inte ut som en adress",
    en: "The website does not look like a web address",
  },
  rowChanged: {
    sv: "Raden ändrades just. Ladda om och försök igen.",
    en: "This row has just changed. Reload and try again.",
  },
  sentNotRemoved: { sv: "Skickade mejl tas inte bort", en: "Sent emails cannot be removed" },
  declinedKept: {
    sv: "Ett nej sparas, så att adressen inte importeras igen.",
    en: "A no is kept, so that the address is not imported again.",
  },
  noneSelected: { sv: "Inga föreningar valda", en: "No clubs selected" },
  emailPaused: {
    sv: "Mejl är pausade. Inget skickades.",
    en: "Email is paused. Nothing was sent.",
  },
  sendUnavailable: {
    sv: "Utskicket kunde inte starta just nu. Försök igen om en stund.",
    en: "Sending could not start right now. Please try again in a moment.",
  },
  sendInProgress: {
    sv: "Ett utskick pågår redan för den här avsändaren.",
    en: "Emails are already being sent for this sender.",
  },
  demoSender: { sv: "Avsändare {n}", en: "Sender {n}" },
} as const;

export function outreachText(
  locale: UiLocale,
  key: keyof typeof MESSAGES,
  vars: Record<string, string | number> = {}
): string {
  return MESSAGES[key][locale].replace(/\{(\w+)\}/g, (match, name: string) =>
    vars[name] === undefined ? match : String(vars[name])
  );
}

export const STATUS_LABELS: Record<string, string> = {
  draft: "Utkast",
  approved: "Godkänd",
  sending: "Skickas",
  sent: "Skickad",
  replied: "Har svarat",
  meeting: "Möte bokat",
  declined: "Inte intresserad",
  failed: "Misslyckades",
};

const STATUS_LABELS_EN: Record<string, string> = {
  draft: "Draft",
  approved: "Approved",
  sending: "Sending",
  sent: "Sent",
  replied: "Replied",
  meeting: "Meeting booked",
  declined: "Not interested",
  failed: "Failed",
};

export function statusLabels(locale: UiLocale): Record<string, string> {
  return locale === "en" ? STATUS_LABELS_EN : STATUS_LABELS;
}

export const SEND_INTERRUPTED =
  "Utskicket avbröts. Kolla i Skickat om mejlet gick iväg innan du godkänner igen.";
export const SEND_PAUSED_REASON = "Mejl är pausade";
export const SEND_UNKNOWN_REASON = "Okänt fel";

/** Sparade och mallens svenska texter. Övrigt (t.ex. Resends fel) visas som det är. */
const STORED_EN: Record<string, string> = {
  "Föreningsnamn saknas": "Club name is missing",
  "Antal medlemmar saknas": "Number of members is missing",
  [SEND_INTERRUPTED]:
    "Sending was interrupted. Check in Sent whether the email went out before you approve it again.",
  [SEND_PAUSED_REASON]: "Email is paused",
  [SEND_UNKNOWN_REASON]: "Unknown error",
};

export function missingText(locale: UiLocale, missing: string[]): string[] {
  return locale === "en" ? missing.map((m) => STORED_EN[m] ?? m) : missing;
}

export function lastErrorText(locale: UiLocale, error: string | null): string | null {
  if (locale !== "en" || !error) return error;
  return STORED_EN[error] ?? missingText(locale, error.split(", ")).join(", ");
}
