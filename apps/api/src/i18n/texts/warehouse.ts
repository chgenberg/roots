import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Lagervyn: plocklistan som skickas till lagret och avstämningen mot Stripe. */
const warehouseSource = {
  columns: {
    sv: {
      shipment: "Sändning",
      order: "Order",
      paid: "Betald",
      delivery: "Leverans",
      recipient: "Mottagare",
      address: "Adress",
      address2: "Adress 2",
      postalCode: "Postnummer",
      city: "Ort",
      phone: "Telefon",
      email: "E-post",
      sku: "Artikelnummer",
      product: "Produkt",
      qty: "Antal",
      association: "Förening",
      team: "Lag",
      campaign: "Kampanj",
      seller: "Säljare",
      customer: "Kund",
      customerNote: "Meddelande från kund",
      remark: "Anmärkning",
    },
    en: {
      shipment: "Shipment",
      order: "Order",
      paid: "Paid",
      delivery: "Delivery",
      recipient: "Recipient",
      address: "Address",
      address2: "Address 2",
      postalCode: "Postcode",
      city: "Town",
      phone: "Phone",
      email: "Email",
      sku: "Item number",
      product: "Product",
      qty: "Quantity",
      association: "Club",
      team: "Team",
      campaign: "Campaign",
      seller: "Seller",
      customer: "Customer",
      customerNote: "Message from customer",
      remark: "Note",
    },
  },
  picklist: {
    sv: {
      sheet: "Plocklista",
      summary: "Summa per artikel",
      direct: "Hemleverans",
      bulk: "Samlad till föreningen",
      doNotShip: "Återbetald eller avbokad. Skicka inte.",
      partlyRefunded: "Delvis återbetald {amount}. Kontrollera vad som ska skickas.",
      addressMissing: "Adress saknas. Kontakta föreningen.",
    },
    en: {
      sheet: "Picking list",
      summary: "Total per item",
      direct: "Home delivery",
      bulk: "Delivery to the club",
      doNotShip: "Refunded or cancelled. Do not ship.",
      partlyRefunded: "Partly refunded {amount}. Check what should be shipped.",
      addressMissing: "Address missing. Contact the club.",
    },
  },
  /**
   * Förklaringen till en avvikelse. Sparas på ordern på svenska och känns igen
   * på den svenska texten: ändras den visas gamla rader på svenska för alla.
   */
  notes: {
    sv: {
      orderStatus: "Orderstatus {status}",
      noStripePayment: "Betalsätt {method}, ingen betalning hos Stripe",
      notPaid: "Stripe visar ingen genomförd betalning",
      unknownCurrency: "Betald i okänd valuta",
      currency: "Betald i {currency}",
      unknownAmount: "Stripe okänt belopp, ordern {order}",
      amount: "Stripe {stripe}, ordern {order}",
      refund: "Återbetalt hos Stripe {stripe}, hos oss {ours}",
      partlyRefunded: "Delvis återbetald: {refunded} av {total}",
      stubbed: "Stripe stubbat (utvecklingsläge)",
      unknownError: "Okänt fel från Stripe",
    },
    en: {
      orderStatus: "Order status {status}",
      noStripePayment: "Payment method {method}, no payment at Stripe",
      notPaid: "Stripe shows no completed payment",
      unknownCurrency: "Paid in an unknown currency",
      currency: "Paid in {currency}",
      unknownAmount: "Stripe unknown amount, the order {order}",
      amount: "Stripe {stripe}, the order {order}",
      refund: "Refunded at Stripe {stripe}, with us {ours}",
      partlyRefunded: "Partly refunded: {refunded} of {total}",
      stubbed: "Stripe stubbed (development mode)",
      unknownError: "Unknown error from Stripe",
    },
  },
};
export type WarehouseTexts = Texts<typeof warehouseSource>;
export const warehouse = withTranslations("warehouse", warehouseSource);
