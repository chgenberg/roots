import {
  orderLines,
  productBlurbs,
  productNames,
} from "../i18n/texts/catalog";
import type { UiLocale } from "./ui-locale";

type Slug = keyof typeof productNames;

const SLUG_BY_SKU: Record<string, Slug> = {
  "ROOTS-SH-001": "shampoo",
  "ROOTS-CO-001": "conditioner",
  "ROOTS-BW-001": "body-wash",
  "ROOTS-KIT-001": "paket",
  "ROOTS-KIT-002": "paket-basic",
  "ROOTS-KIT-003": "paket-exclusive",
};

function knownSlug(opts: { slug?: string | null; sku?: string | null }): Slug | undefined {
  if (opts.slug && Object.hasOwn(productNames, opts.slug)) return opts.slug as Slug;
  return opts.sku ? SLUG_BY_SKU[opts.sku] : undefined;
}

export function localizedProductName(
  locale: UiLocale,
  opts: { slug?: string | null; sku?: string | null; fallback: string }
): string {
  const slug = knownSlug(opts);
  if (slug) return productNames[slug][locale];
  // Fallback: map known Swedish bundle name when DB has no slug match.
  if (/komplett\s*paket/i.test(opts.fallback)) return productNames.paket[locale];
  return opts.fallback;
}

export function localizedProductDescription(
  locale: UiLocale,
  opts: { slug?: string | null; sku?: string | null; fallback: string }
): string {
  const slug = knownSlug(opts);
  return slug ? productBlurbs[slug][locale] : opts.fallback;
}

export function shippingLineName(locale: UiLocale): string {
  return orderLines[locale].shipping;
}
