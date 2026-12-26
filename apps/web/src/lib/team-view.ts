import { localeTag, type Locale } from "@/i18n/config";
import { withCurrency } from "@/lib/format";

/** Små rena regler för lagledarens och säljarens vyer. */

/** Listor visar så här många rader innan "Visa fler". */
export const PAGE_SIZE = 50;

/**
 * Beloppet en orderrad räknas med: varorna efter återbetalning, samma underlag
 * som summorna. Äldre svar saknar fältet.
 */
export function rowAmountOre(order: { goodsOre?: number; totalOre: number }): number {
  return order.goodsOre ?? order.totalOre;
}

/** Öre → "333,33 kr" / "400 kr": ören visas bara när de finns. */
export function formatKrExact(ore: number, locale: Locale = "sv"): string {
  const digits = ore % 100 === 0 ? 0 : 2;
  const amount = (ore / 100).toLocaleString(localeTag(locale), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return withCurrency(amount, locale);
}

/**
 * Ett mål i hela kronor, med eller utan mellanslag som tusentalsavgränsare.
 * Null för allt annat, så att "1500,50" aldrig tyst blir 150 050.
 */
export function parseGoalKr(input: string): number | null {
  const digits = input.replace(/\s/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

/** Dagen i svensk tid som "ÅÅÅÅ-MM-DD". */
export function stockholmDay(value: string | Date): string {
  return new Date(value).toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
}
