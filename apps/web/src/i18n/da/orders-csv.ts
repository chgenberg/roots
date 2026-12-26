import type { OrdersCsvTexts } from "../dictionaries/orders-csv";

export const ordersCsv: OrdersCsvTexts = {
  customer: [
    "Ordre-ID",
    "Dato",
    "Kunde",
    "E-mail",
    "Sælger",
    "Status",
    "Betalingsmåde",
    "Levering",
    "Beløb (SEK)",
    "Tilbagebetalt (SEK)",
  ],
  portal: [
    "Ordre-ID",
    "Dato",
    "Klub",
    "Status",
    "Faktura",
    "Fortnox-ID",
    "Beløb (SEK)",
  ],
};
