/**
 * Sprint E12: tiny CSV-export helpers so /lag/bestallningar and
 * /portal/bestallningar can give the user a one-click "Export CSV"
 * button without pulling a CSV dependency.
 *
 * Excel on Swedish locales reads the semicolon dialect natively, so we
 * emit `;`-separated fields. We also prepend a UTF-8 BOM so åäö don't
 * become mojibake when the file is opened in Excel on Windows.
 */

import type { Locale } from "@/i18n/config";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { paymentLabel } from "@/components/charts/theme";
import { rowAmountOre, stockholmDay } from "@/lib/team-view";

function escapeCell(value: unknown): string {
  if (value == null) return "";
  let s = String(value);
  // Excel tolkar text som börjar med =, +, - eller @ som en formel. Samma
  // regel som i lagrets plocklista; telefonnummer lämnas som de är.
  if (!/^[+-][\d\s()-]*$/.test(s) && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  // Wrap fields containing the separator, quotes, or newlines in double
  // quotes; embedded quotes get doubled (RFC 4180-ish, Excel-friendly).
  if (s.includes(";") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsv(headers: string[], rows: string[][]): string {
  const lines = [headers.map(escapeCell).join(";")];
  for (const row of rows) lines.push(row.map(escapeCell).join(";"));
  // Excel sniffs UTF-8 BOM to render åäö correctly.
  return "\uFEFF" + lines.join("\n");
}

function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function dateLocale(locale: Locale): string {
  return locale === "en" ? "en-GB" : "sv-SE";
}

function csvDate(value: string | Date, locale: Locale): string {
  return new Date(value).toLocaleDateString(dateLocale(locale), {
    timeZone: "Europe/Stockholm",
  });
}

function csvAmount(ore: number): string {
  return ore % 100 === 0 ? String(ore / 100) : (ore / 100).toFixed(2).replace(".", ",");
}

function orderStatusCsvLabel(status: string, locale: Locale): string {
  const key = status.toUpperCase() as keyof typeof fundraisingPages.orderStatus.sv;
  return (
    fundraisingPages.orderStatus[locale][key] ??
    fundraisingPages.orderStatus.sv[key] ??
    status
  );
}

function deliveryTypeCsvLabel(
  deliveryType: string | null | undefined,
  locale: Locale
): string {
  if (!deliveryType) return "";
  const t = fundraisingPages.common[locale];
  const key = deliveryType.toUpperCase();
  if (key === "BULK") return t.deliveryBulk;
  if (key === "DIRECT") return t.deliveryDirect;
  if (key === "BOTH") return t.deliveryBoth;
  return deliveryType;
}

export interface CustomerOrderCsvRow {
  id: string;
  createdAt: string | Date;
  customerName: string;
  customerEmail?: string | null;
  sellerName?: string | null;
  status: string;
  paymentMethod?: string | null;
  deliveryType?: string | null;
  totalOre: number;
  goodsOre?: number;
  refundedOre?: number;
}

const CUSTOMER_HEADERS: Record<Locale, string[]> = {
  sv: [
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
  en: [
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
};

// E-post, säljare, betalsätt och leverans.
const OPTIONAL_COLUMNS = [3, 4, 6, 7];

/** Lagets och säljarens gemensamma export. Beloppet är varorna efter återbetalning. */
export function customerOrdersCsv(rows: CustomerOrderCsvRow[], locale: Locale = "sv"): string {
  const body = rows.map((o) => [
    o.id,
    csvDate(o.createdAt, locale),
    o.customerName,
    o.customerEmail ?? "",
    o.sellerName ?? "",
    orderStatusCsvLabel(o.status, locale),
    o.paymentMethod ? paymentLabel(o.paymentMethod, locale) : "",
    deliveryTypeCsvLabel(o.deliveryType, locale),
    csvAmount(rowAmountOre(o)),
    csvAmount(o.refundedOre ?? 0),
  ]);
  // En kolumn utan något innehåll utgår: lagledaren får till exempel inte
  // köparnas e-postadresser från API:t.
  const empty = new Set(OPTIONAL_COLUMNS.filter((i) => body.every((row) => !row[i])));
  const keep = (cells: string[]) => cells.filter((_, i) => !empty.has(i));
  return buildCsv(keep(CUSTOMER_HEADERS[locale]), body.map(keep));
}

export function downloadCustomerOrdersCsv(
  filenamePrefix: string,
  rows: CustomerOrderCsvRow[],
  locale: Locale = "sv"
) {
  triggerDownload(
    `${filenamePrefix}-${stockholmDay(new Date())}.csv`,
    customerOrdersCsv(rows, locale)
  );
}

export interface PortalOrderCsvRow {
  id: string;
  createdAt: string | Date;
  orgName?: string | null;
  status: string;
  invoiceStatus?: string | null;
  fortnoxInvoiceId?: string | null;
  totalOre: number;
}

const PORTAL_HEADERS: Record<Locale, string[]> = {
  sv: [
    "Order-ID",
    "Datum",
    "Klubb",
    "Status",
    "Faktura",
    "Fortnox-ID",
    "Belopp (kr)",
  ],
  en: [
    "Order ID",
    "Date",
    "Club",
    "Status",
    "Invoice",
    "Fortnox ID",
    "Amount (SEK)",
  ],
};

export function downloadPortalOrdersCsv(
  filenamePrefix: string,
  rows: PortalOrderCsvRow[],
  locale: Locale = "sv"
) {
  const body = rows.map((o) => [
    o.id,
    csvDate(o.createdAt, locale),
    o.orgName ?? "",
    orderStatusCsvLabel(o.status, locale),
    o.invoiceStatus ?? "",
    o.fortnoxInvoiceId ?? "",
    String(Math.round(o.totalOre / 100)),
  ]);
  const csv = buildCsv(PORTAL_HEADERS[locale], body);
  triggerDownload(`${filenamePrefix}-${stockholmDay(new Date())}.csv`, csv);
}
