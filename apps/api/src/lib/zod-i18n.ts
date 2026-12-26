import { validation } from "../i18n/texts/validation";
import type { UiLocale } from "./ui-locale";

type MessageKey = keyof typeof validation.sv;

/** Äldre svenska formuleringar som fortfarande kan komma från ett schema. */
const OLDER: Record<string, MessageKey> = { "Föreningens namn krävs": "clubName" };

type Flattened = {
  formErrors: string[];
  fieldErrors: Record<string, string[] | undefined>;
};

/**
 * Zod schemas in @roots/contracts carry one message each, in English or
 * Swedish. Find it in the dictionary and return it in the reader's language.
 * Zod's own messages are not in there and pass through.
 */
export function localizeZodMessage(
  msg: string,
  locale: UiLocale
): string {
  const { sv, en } = validation;
  const key =
    OLDER[msg] ??
    (Object.keys(en) as MessageKey[]).find((k) => en[k] === msg || sv[k] === msg);
  return key ? validation[locale][key] : msg;
}

export function localizeZodFlatten<T extends Flattened>(
  flattened: T,
  locale: UiLocale
): T {
  const fieldErrors: Record<string, string[] | undefined> = {};
  for (const [key, msgs] of Object.entries(flattened.fieldErrors)) {
    fieldErrors[key] = msgs?.map((m) => localizeZodMessage(m, locale));
  }

  return {
    ...flattened,
    formErrors: flattened.formErrors.map((m) =>
      localizeZodMessage(m, locale)
    ),
    fieldErrors,
  };
}
