import { isValidEmail, nameProblem, needsGuardianApproval } from "@roots/contracts";

export const MIN_PASSWORD_LENGTH = 12;
/** Samma gräns som API:t. */
const MAX_PASSWORD_LENGTH = 128;

/** Nyckel i ordlistan `auth.fieldErrors`. */
export type FieldErrorKey =
  | "orgName"
  | "name"
  | "nameTooLong"
  | "email"
  | "password"
  | "passwordTooLong"
  | "birthYear"
  | "guardianName"
  | "guardianEmail";

export type FieldErrors<F extends string> = Partial<Record<F, FieldErrorKey>>;

function nameError(value: string, missing: FieldErrorKey): FieldErrorKey | undefined {
  const problem = nameProblem(value);
  if (!problem) return undefined;
  return problem === "tooLong" ? "nameTooLong" : missing;
}

function passwordError(value: string): FieldErrorKey | undefined {
  if (value.length < MIN_PASSWORD_LENGTH) return "password";
  return value.length > MAX_PASSWORD_LENGTH ? "passwordTooLong" : undefined;
}

/** Tar bort fälten utan fel. Ordningen är formulärets, så första nyckeln är första felet. */
function onlyErrors<F extends string>(
  all: Record<F, FieldErrorKey | undefined>
): FieldErrors<F> {
  return Object.fromEntries(
    Object.entries(all).filter(([, error]) => error)
  ) as FieldErrors<F>;
}

export function associationErrors(v: {
  orgName: string;
  contactName: string;
  email: string;
  password: string;
}) {
  return onlyErrors({
    orgName: nameError(v.orgName, "orgName"),
    contactName: nameError(v.contactName, "name"),
    email: isValidEmail(v.email) ? undefined : "email",
    password: passwordError(v.password),
  });
}

export function teamLeaderErrors(v: {
  contactName: string;
  email: string;
  password: string;
}) {
  return onlyErrors({
    contactName: nameError(v.contactName, "name"),
    email: isValidEmail(v.email) ? undefined : "email",
    password: passwordError(v.password),
  });
}

export function isBirthYear(value: string, currentYear: number): boolean {
  const year = Number(value);
  return /^\d{4}$/.test(value) && year <= currentYear && year >= currentYear - 100;
}

export function sellerErrors(
  v: {
    displayName: string;
    email: string;
    password: string;
    birthYear: string;
    guardianName: string;
    guardianEmail: string;
  },
  currentYear: number
) {
  const validYear = isBirthYear(v.birthYear, currentYear);
  const guardian = validYear && needsGuardianApproval(Number(v.birthYear), currentYear);
  return onlyErrors({
    displayName: nameError(v.displayName, "name"),
    email: isValidEmail(v.email) ? undefined : "email",
    password: passwordError(v.password),
    birthYear: validYear ? undefined : "birthYear",
    guardianName: guardian ? nameError(v.guardianName, "guardianName") : undefined,
    guardianEmail: guardian && !isValidEmail(v.guardianEmail) ? "guardianEmail" : undefined,
  });
}

/** Bekräftelseordet, oavsett stora och små bokstäver: telefonen skriver gärna "Radera". */
export function matchesConfirmWord(value: string, word: string): boolean {
  return value.trim().toUpperCase() === word.toUpperCase();
}

/** Flyttar markören till fältet och rullar dit, även när det ligger i en stängd ruta. */
export function focusField(id: string): boolean {
  const field = document.getElementById(id);
  if (!field) return false;
  field.closest("details")?.setAttribute("open", "");
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center" });
  return true;
}

export const INVALID_FIELD = "ring-2 ring-destructive/50";

/** Felen som text, redo att visas vid fälten. */
export function fieldErrorTexts(
  errors: FieldErrors<string>,
  texts: Record<FieldErrorKey, string>
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).flatMap(([field, key]) => (key ? [[field, texts[key]]] : []))
  );
}
