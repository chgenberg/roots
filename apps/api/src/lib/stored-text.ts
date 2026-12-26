import { publicSellerName } from "@roots/contracts";
import { stored } from "../i18n/texts/stored";
import { fromSwedish } from "../i18n/translations";
import type { UiLocale } from "./ui-locale";

/**
 * Skälet till en återbetalning är en intern anteckning. På ordern, som lag
 * och förening kan läsa, står bara att den är återbetald.
 */
export const PUBLIC_REFUND_REASON = stored.sv.refundedToCustomer;
export const EXTERNAL_REFUND_REASON = stored.sv.refundedInStripe;
export const ABANDONED_REFUND_MESSAGE = stored.sv.abandonedRefund;
export const DELETED_SELLER_NAME = stored.sv.deletedSeller;

/**
 * Säljarens namn i mejl och kvitton till köparen. Ett raderat konto har inget
 * namn kvar att visa, och "Borttagen S." ser ut som en person.
 */
export function buyerFacingSellerName(name: string | null | undefined): string | null {
  return name === DELETED_SELLER_NAME ? null : publicSellerName(name) || null;
}

/** Allt annat, till exempel ett skäl som någon skrivit själv, visas som det är. */
export function localizeStored<T extends string | null | undefined>(
  locale: UiLocale,
  text: T
): T | string {
  return fromSwedish(stored[locale], stored.sv, text);
}
