import { isLocale, localePath } from "@roots/contracts";
import { defaultLocale, type Locale } from "./config";

/** Read the active locale from a pathname (`/en/...` → `en`, else default). */
export function getLocaleFromPathname(pathname: string): Locale {
  const segment = pathname.split("/").filter(Boolean)[0];
  return isLocale(segment) ? segment : defaultLocale;
}

/** Remove a leading locale segment (`/sv`, `/en`, `/da`, …), leaving the locale-agnostic path. */
export function stripLocalePrefix(pathname: string): string {
  const segments = pathname.split("/");
  if (!isLocale(segments[1])) {
    return pathname || "/";
  }
  // Utan prefixet får "/en//example.com" inte bli "//example.com", som
  // webbläsaren läser som en annan sajt.
  const rest = segments.slice(2).join("/").replace(/^[/\\]+/, "");
  return rest ? `/${rest}` : "/";
}

/**
 * Prefix an internal href with the locale when needed.
 * Default locale (`sv`) stays unprefixed; the others become `/en/...`, `/da/...`.
 * Absolute URLs, protocol-relative URLs, and bare hashes are left unchanged.
 */
export function withLocale(href: string, locale: Locale): string {
  if (
    href.startsWith("http://") ||
    href.startsWith("https://") ||
    href.startsWith("//") ||
    href.startsWith("#") ||
    href.startsWith("mailto:") ||
    href.startsWith("tel:")
  ) {
    return href;
  }

  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;

  const queryIndex = withoutHash.indexOf("?");
  const search = queryIndex >= 0 ? withoutHash.slice(queryIndex) : "";
  const path = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;

  const bare = stripLocalePrefix(path || "/");
  return `${localePath(bare, locale)}${search}${hash}`;
}

/**
 * Build an absolute site URL with the active locale prefix.
 * `path` should be locale-agnostic (`/shop/foo`, `/registrera/saljare/…`).
 */
export function absoluteLocaleUrl(
  siteUrl: string,
  path: string,
  locale: Locale
): string {
  const base = siteUrl.replace(/\/$/, "");
  return `${base}${withLocale(path, locale)}`;
}
