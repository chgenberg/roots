import type { Context } from "hono";
import { DEFAULT_LOCALE, isLocale } from "@roots/contracts";
import type { UiLocale } from "./ui-locale";

function known(value: unknown): UiLocale | null {
  return isLocale(value) ? value : null;
}

/**
 * Språket i ett mejl: mottagarens eget (`users.locale`), annars språket hos
 * den som orsakade mejlet, annars svenska.
 *
 * `causedBy` skickas bara med när det säger något om mottagaren, som när hen
 * själv begärt mejlet (glömt lösenord). När Roots godkänner, avvisar eller
 * betalar ut utelämnas det, annars hade föreningen fått administratörens
 * språk. Den som bjuds in utan konto (lagledaren, vårdnadshavaren) har inget
 * eget språk: där går avsändarens sida först och avsändarens konto sedan.
 */
export function mailLocale(
  recipient: string | null | undefined,
  causedBy?: string | null
): UiLocale {
  return known(recipient) ?? known(causedBy) ?? DEFAULT_LOCALE;
}

/**
 * Språket sidan som anropar visas på, eller null när anropet inte säger det.
 * Det är det som sparas på kontot. Webbläsarens `Accept-Language` räknas inte
 * här: en svensk förening med engelsk webbläsare ska inte få engelska mejl.
 */
export function pageLocale(c: Context, bodyLocale?: unknown): UiLocale | null {
  return known(bodyLocale) ?? known(c.req.header("x-roots-locale"));
}
