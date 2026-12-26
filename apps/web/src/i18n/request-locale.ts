import { headers } from "next/headers";
import { isLocale } from "@roots/contracts";
import { defaultLocale, type Locale } from "./config";
import { AREA_HEADER, type TextArea } from "./text-area";

export const LOCALE_HEADER = "x-roots-locale";

/** Server Components: locale set by middleware on every request. */
export async function getRequestLocale(): Promise<Locale> {
  const h = await headers();
  const value = h.get(LOCALE_HEADER);
  return isLocale(value) ? value : defaultLocale;
}

/** Server Components: which text packs the page needs, set by middleware. */
export async function getRequestTextArea(): Promise<TextArea> {
  const h = await headers();
  return h.get(AREA_HEADER) === "inloggad" ? "inloggad" : "publik";
}
