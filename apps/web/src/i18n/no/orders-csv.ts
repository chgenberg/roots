import type { OrdersCsvTexts } from "../dictionaries/orders-csv";

export const ordersCsv: OrdersCsvTexts = {
  customer: [
    "Ordre-ID",
    "Dato",
    "Kunde",
    "E-post",
    "Selger",
    "Status",
    "Betalingsmåte",
    "Levering",
    "Beløp (SEK)",
    "Tilbakebetalt (SEK)",
  ],
  portal: [
    "Ordre-ID",
    "Dato",
    "Klubb",
    "Status",
    "Faktura",
    "Fortnox-ID",
    "Beløp (SEK)",
  ],
};
