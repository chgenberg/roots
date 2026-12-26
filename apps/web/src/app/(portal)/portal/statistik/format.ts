import { localeTag, type Locale } from "@/i18n/config";

/** Ett decimaltal på användarens språk: 35,4 på svenska, 35.4 på engelska. */
export function formatDecimal(value: number, locale: Locale): string {
  return value.toLocaleString(localeTag(locale), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** Stapelns höjd i procent av den högsta. */
export function barHeight(value: number, max: number): number {
  return max > 0 ? Math.round((value / max) * 100) : 0;
}
