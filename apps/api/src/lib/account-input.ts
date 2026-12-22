import {
  isValidEmail,
  MAX_NAME_LENGTH,
  nameProblem,
} from "@roots/contracts";
import { uiError, uiErrorFill, type UiLocale } from "./ui-locale";

export type AccountFieldError = { error: string; field: string };

/** Kontots obligatoriska namn och e-post, samma regler i alla registreringar. */
export function accountIdentityError(
  locale: UiLocale,
  names: Array<{
    field: string;
    value: unknown;
    missingKey: "enterYourName" | "enterClubName";
  }>,
  email: unknown
): AccountFieldError | null {
  for (const { field, value, missingKey } of names) {
    const problem = nameProblem(value);
    if (problem === "missing") return { error: uiError(locale, missingKey), field };
    if (problem === "tooLong") return tooLong(locale, field, MAX_NAME_LENGTH);
  }
  if (!isValidEmail(email)) {
    return { error: uiError(locale, "checkEmailAddress"), field: "email" };
  }
  return null;
}

function tooLong(locale: UiLocale, field: string, max: number): AccountFieldError {
  return { error: uiErrorFill(locale, "textTooLong", { max: String(max) }), field };
}

/** Kolumnernas längd i `users` och `organizations`. */
const OPTIONAL_FIELD_LIMITS = {
  orgNumber: 20,
  nationalFederation: 255,
  sportType: 100,
  phone: 50,
  addressLine1: 255,
  city: 100,
  postalCode: 20,
} as const;

export type OptionalAccountField = keyof typeof OPTIONAL_FIELD_LIMITS;

/** Frivillig text utan mellanslag i kanterna; tomt eller fel typ blir null. */
export function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function optionalFieldsError(
  locale: UiLocale,
  values: Partial<Record<OptionalAccountField, string | null>>
): AccountFieldError | null {
  for (const [field, max] of Object.entries(OPTIONAL_FIELD_LIMITS)) {
    const value = values[field as OptionalAccountField];
    if (value && value.length > max) return tooLong(locale, field, max);
  }
  return null;
}
