import {
  formatNumber,
  formatPercent,
  formatSek,
  LOCALE_INFO,
  localeTag,
  withCurrency,
  type Locale,
} from "@roots/contracts";

/**
 * Formatering av pengar.
 *
 * Alla belopp lagras i öre. Priser är hela kronor, men härledda tal
 * (marginaler, andelar, moms) blir sällan jämna — och `(ore / 100)
 * .toLocaleString("sv-SE")` visade dem då med decimal: lagets förtjänst
 * renderades "396,3 kr" mitt bland kolumner som annars visade hela kronor.
 * Antalet decimaler varierade dessutom med värdet.
 *
 * Hjälparen fanns tidigare kopierad i sju filer. Den bor här nu så att
 * beloppen ser likadana ut oavsett vilken vy man tittar på.
 */

export { formatPercent, withCurrency };

/** Öre → "12 300 kr", "SEK 12,300", "12.300 SEK" (inga decimaler). */
export function formatKr(ore: number, locale: Locale = "sv"): string {
  return formatSek(Math.round(ore / 100), locale);
}

/** Beloppet på en knapp: hålls ihop på en rad. Inte för stora summor i kort. */
export function formatKrUnbroken(ore: number, locale: Locale = "sv"): string {
  return formatKr(ore, locale).replaceAll(" ", "\u00a0");
}

/** Öre → "12 300" utan enhet, för när vyn sätter enheten själv. */
export function formatKrValue(ore: number, locale: Locale = "sv"): string {
  return formatNumber(Math.round(ore / 100), locale);
}

/** Öre → kompakt "12,3k" / "12.3k" för axel- och stapeletiketter. */
export function formatKrShort(
  ore: number,
  locale: Locale = "sv"
): string {
  const kr = ore / 100;
  if (kr >= 1000) {
    const n = kr / 1000;
    const digits = kr >= 10000 ? 0 : 1;
    const formatted = n.toLocaleString(localeTag(locale), {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    });
    return `${formatted}k`;
  }
  return `${Math.round(kr)}`;
}

/** Decimaltecknet i en CSV-fil. Excel läser komma i alla länder här utom på engelska. */
export function csvDecimal(amount: string, locale: Locale): string {
  return localeUsesDecimalPoint(locale) ? amount : amount.replace(".", ",");
}

function localeUsesDecimalPoint(locale: Locale): boolean {
  return formatNumber(0.5, locale).includes(".");
}

/** Antal med rätt böjning: `1 order`, `2 ordrar`, `1 200 paket`. */
export function countOf(
  count: number,
  singular: string,
  plural: string,
  locale: Locale
): string {
  return `${formatNumber(count, locale)} ${count === 1 ? singular : plural}`;
}

/**
 * Datum utan klockslag. Svenska: "2026-12-12". Andra språk skriver ut månaden,
 * "12 Dec 2026", "12. dec. 2026": 12/12/2026 läses som månad först i USA och
 * dag först i Storbritannien. Ett datum utan tid ("2026-12-12") tolkas som en
 * kalenderdag och flyttas inte av tidszonen.
 */
export function formatDate(
  value: string | number | Date,
  locale: Locale = "sv"
): string {
  const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const timeZone = dateOnly ? "UTC" : undefined;
  const options: Intl.DateTimeFormatOptions =
    locale === "sv" ? {} : { day: "numeric", month: "short", year: "numeric" };
  return d.toLocaleDateString(localeTag(locale), { ...options, timeZone });
}

/** Språkets namn på läsarens språk: "danska", "Danish". */
export function languageName(language: Locale, locale: Locale): string {
  const names = new Intl.DisplayNames([localeTag(locale)], { type: "language" });
  return names.of(language) ?? LOCALE_INFO[language].ownName;
}
