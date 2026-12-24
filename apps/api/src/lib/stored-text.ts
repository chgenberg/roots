import { publicSellerName } from "@roots/contracts";
import type { UiLocale } from "./ui-locale";

/**
 * Texter som servern själv sparar på svenska i databasen. De sparas som
 * förut och översätts när de visas. Allt annat, till exempel ett skäl som
 * någon skrivit själv, visas som det är.
 */
/**
 * Skälet till en återbetalning är en intern anteckning. På ordern, som lag
 * och förening kan läsa, står bara att den är återbetald.
 */
export const PUBLIC_REFUND_REASON = "Återbetald till kunden av Roots";
export const EXTERNAL_REFUND_REASON = "Återbetald direkt i Stripe, bokförd i efterhand";
export const ABANDONED_REFUND_MESSAGE =
  "Avbrutet försök. Stripe har ingen återbetalning för det.";
export const DELETED_SELLER_NAME = "Borttagen säljare";

const STORED_EN: Record<string, string> = {
  [PUBLIC_REFUND_REASON]: "Refunded to the customer by Roots",
  [EXTERNAL_REFUND_REASON]: "Refunded directly in Stripe, recorded afterwards",
  [ABANDONED_REFUND_MESSAGE]: "Interrupted attempt. Stripe has no refund for it.",
  [DELETED_SELLER_NAME]: "Deleted seller",
};

/**
 * Säljarens namn i mejl och kvitton till köparen. Ett raderat konto har inget
 * namn kvar att visa, och "Borttagen S." ser ut som en person.
 */
export function buyerFacingSellerName(name: string | null | undefined): string | null {
  return name === DELETED_SELLER_NAME ? null : publicSellerName(name) || null;
}

export function localizeStored<T extends string | null | undefined>(
  locale: UiLocale,
  text: T
): T | string {
  if (!text || locale !== "en") return text;
  return STORED_EN[text] ?? text;
}
