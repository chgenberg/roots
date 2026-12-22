import { getLocaleFromPathname, stripLocalePrefix, withLocale } from "@/i18n/paths";

/** Sidor som bara visas för den som är inloggad. */
const SIGNED_IN_PREFIXES = ["/forening", "/lag", "/min-shop", "/installningar", "/portal"];

/** Sätts när sessionen tagit slut på en öppen sida; inloggningen förklarar varför. */
export const SIGNED_OUT_PARAM = "utloggad";

/**
 * Inloggningen med vägen tillbaka till sidan man var på. null på öppna
 * sidor: där är ett 401 inget skäl att skicka bort någon.
 */
export function loginAfterSignOut(location: {
  pathname: string;
  search: string;
  hash: string;
}): string | null {
  const bare = stripLocalePrefix(location.pathname);
  if (!SIGNED_IN_PREFIXES.some((p) => bare === p || bare.startsWith(`${p}/`))) return null;
  const query = new URLSearchParams({
    next: `${location.pathname}${location.search}${location.hash}`,
    [SIGNED_OUT_PARAM]: "1",
  });
  return `${withLocale("/login", getLocaleFromPathname(location.pathname))}?${query}`;
}
