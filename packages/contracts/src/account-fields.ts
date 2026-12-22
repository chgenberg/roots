/**
 * Reglerna för namn och e-post när någon skapar konto. Delas av API:t och
 * formulären, så att det formuläret släpper igenom också godtas av servern
 * och går att logga in med.
 */

export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 120;
export const MAX_EMAIL_LENGTH = 254;

// Före @: samma tecken som webbläsarens type="email" godtar. Inloggningens
// fält använder den kontrollen, så en adress utanför den går inte att logga in
// med. Domänen måste ha en punkt.
const EMAIL_PATTERN =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])$/iu;

// Tecken som inte syns: nollbreddsmellanslag, mjukt bindestreck, textriktning
// och styrtecken. U+200C och U+200D är kvar, de hör till skriften i vissa språk och till emojier.
const INVISIBLE = /[\u00AD\u061C\u115F\u1160\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0]/g;

/** Utan osynliga tecken, utan mellanslag i kanterna och med högst ett mellan orden. */
export function normalizeName(value: unknown): string {
  if (typeof value !== "string") return "";
  const name = value
    .replace(/\s+/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
    .replace(INVISIBLE, "")
    .replace(/ {2,}/g, " ")
    .trim();
  return /[\p{L}\p{N}]/u.test(name) ? name : "";
}

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidEmail(value: unknown): boolean {
  const email = normalizeEmail(value);
  return email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email);
}

export function nameProblem(value: unknown): "missing" | "tooLong" | null {
  const name = normalizeName(value);
  if (name.length < MIN_NAME_LENGTH) return "missing";
  return name.length > MAX_NAME_LENGTH ? "tooLong" : null;
}
