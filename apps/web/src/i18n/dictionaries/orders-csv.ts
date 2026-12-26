import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Kolumnrubriker i orderexporterna. */
const ordersCsvSource = {
  sv: {
    customer: [
      "Order-ID",
      "Datum",
      "Kund",
      "E-post",
      "Säljare",
      "Status",
      "Betalsätt",
      "Leverans",
      "Belopp (kr)",
      "Återbetalt (kr)",
    ],
    portal: [
      "Order-ID",
      "Datum",
      "Klubb",
      "Status",
      "Faktura",
      "Fortnox-ID",
      "Belopp (kr)",
    ],
  },
  en: {
    customer: [
      "Order ID",
      "Date",
      "Customer",
      "Email",
      "Seller",
      "Status",
      "Payment method",
      "Delivery",
      "Amount (SEK)",
      "Refunded (SEK)",
    ],
    portal: [
      "Order ID",
      "Date",
      "Club",
      "Status",
      "Invoice",
      "Fortnox ID",
      "Amount (SEK)",
    ],
  },
};
export type OrdersCsvTexts = Texts<typeof ordersCsvSource>;
export const ordersCsv = withTranslations("ordersCsv", ordersCsvSource);
