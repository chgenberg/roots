import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/**
 * Texter som servern själv sparar på svenska i databasen och översätter när de
 * visas. Den svenska texten är nyckeln till det som redan är sparat: ändras den
 * visas gamla rader på svenska för alla.
 */
const storedSource = {
  sv: {
    refundedToCustomer: "Återbetald till kunden av Roots",
    refundedInStripe: "Återbetald direkt i Stripe, bokförd i efterhand",
    abandonedRefund: "Avbrutet försök. Stripe har ingen återbetalning för det.",
    deletedSeller: "Borttagen säljare",
  },
  en: {
    refundedToCustomer: "Refunded to the customer by Roots",
    refundedInStripe: "Refunded directly in Stripe, recorded afterwards",
    abandonedRefund: "Interrupted attempt. Stripe has no refund for it.",
    deletedSeller: "Deleted seller",
  },
};
export type StoredTexts = Texts<typeof storedSource>;
export const stored = withTranslations("stored", storedSource);
