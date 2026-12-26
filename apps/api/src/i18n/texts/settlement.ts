import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Avräkningsnotan som Excel och CSV: föreningens underlag för bokföringen. */
const settlementSource = {
  sv: {
    title: "Avräkningsnota",
    preliminaryTitle: "Preliminär avräkningsnota",
    from: "Från",
    association: "Förening",
    orgNumber: "Organisationsnummer",
    campaign: "Kampanj",
    period: "Period",
    created: "Skapad",
    payoutStatus: "Utbetalning",
    order: "Ordernummer",
    date: "Datum",
    team: "Lag",
    goods: "Varuvärde (kr)",
    refunded: "Återbetalt (kr)",
    net: "Försäljning (kr)",
    percent: "Andel (%)",
    share: "Föreningens andel (kr)",
    note: "Anmärkning",
    fullyRefunded: "Helt återbetald",
    partlyRefunded: "Delvis återbetald",
    sum: "Summa",
    totalSales: "Summa försäljning",
    clubShare: "Föreningens andel",
    perTeam: "Per lag",
    orders: "Antal ordrar",
    paidOut: "Utbetalt (kr)",
    paidAt: "Betald",
    reference: "Referens",
    differs:
      "Utbetalt belopp skiljer sig från underlaget eftersom en order återbetalats efter utbetalningen. Roots reglerar mellanskillnaden med föreningen.",
    differsLatePayment:
      "Utbetalt belopp är lägre än underlaget eftersom en order betalades efter utbetalningen. Roots betalar ut mellanskillnaden till föreningen.",
    differenceSettled:
      "{team}: utbetalt belopp skiljer sig från underlaget eftersom en order ändrats efter utbetalningen. Mellanskillnaden reglerades {date}.",
    basis:
      "Varuvärdet är det kunderna betalat för varor, utan frakt. Återbetalt är avdraget. Föreningens andel räknas per order.",
    unverified: "Manuella ordrar som inte är bekräftade ingår inte: {count} st, {amount}.",
    statuses: {
      NONE: "Inte avräknad",
      PENDING: "Väntar på utbetalning",
      INVOICED: "Fakturerad",
      PAID: "Utbetald",
      PARTLY_PAID: "Delvis utbetald",
      NOTHING_DUE: "Inget att betala ut",
    },
  },
  en: {
    title: "Settlement statement",
    preliminaryTitle: "Preliminary settlement statement",
    from: "From",
    association: "Club",
    orgNumber: "Company registration number",
    campaign: "Campaign",
    period: "Period",
    created: "Created",
    payoutStatus: "Payout",
    order: "Order number",
    date: "Date",
    team: "Team",
    goods: "Goods value (SEK)",
    refunded: "Refunded (SEK)",
    net: "Sales (SEK)",
    percent: "Share (%)",
    share: "Club share (SEK)",
    note: "Note",
    fullyRefunded: "Fully refunded",
    partlyRefunded: "Partly refunded",
    sum: "Total",
    totalSales: "Total sales",
    clubShare: "Club share",
    perTeam: "Per team",
    orders: "Orders",
    paidOut: "Paid out (SEK)",
    paidAt: "Paid",
    reference: "Reference",
    differs:
      "The amount paid differs from this statement because an order was refunded after the payout. Roots settles the difference with the club.",
    differsLatePayment:
      "The amount paid is lower than this statement because an order was paid after the payout. Roots pays the difference to the club.",
    differenceSettled:
      "{team}: the amount paid differs from this statement because an order changed after the payout. The difference was settled on {date}.",
    basis:
      "Goods value is what customers paid for goods, without shipping. Refunds are deducted. The club share is calculated per order.",
    unverified: "Manual orders that are not confirmed are not included: {count}, {amount}.",
    statuses: {
      NONE: "Not settled",
      PENDING: "Awaiting payout",
      INVOICED: "Invoiced",
      PAID: "Paid out",
      PARTLY_PAID: "Partly paid out",
      NOTHING_DUE: "Nothing to pay out",
    },
  },
};
export type SettlementTexts = Texts<typeof settlementSource>;
export const settlement = withTranslations("settlement", settlementSource);
