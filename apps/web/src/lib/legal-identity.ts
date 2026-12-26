import type { Locale } from "@/i18n/config";
import { ui } from "@/i18n/dictionaries/ui";

/**
 * Centralised legal / company identity used across the site and emails.
 *
 * Keep this in one place so:
 * - JSON-LD (Organization / Product), footer, checkout receipt and legal
 *   pages all quote the same values.
 * - Updating address or contact email is a single edit.
 *
 * Values intentionally live in code (not env) because they are public and
 * should never silently differ between environments.
 */

export const LEGAL_IDENTITY = {
  legalName: "Ourroots AB",
  tradingName: "Roots",
  orgNumber: "559355-7126",
  address: {
    street: "Mossängsvägen 4",
    postalCode: "429 34",
    city: "Kullavik",
    country: "Sverige",
    countryCode: "SE",
  },
  contact: {
    email: "hej@roots.nu",
    phone: "0760-223111" as string | null,
    phoneE164: "+46760223111",
  },
  social: {
    instagram: "https://www.instagram.com/roots.nordic",
    linkedin: "https://www.linkedin.com/company/roots-nordic",
  },
} as const;

/** Telefonnumret som det skrivs i Sverige, annars med landsnummer. */
export function contactPhone(locale: Locale): string | null {
  const { phone } = LEGAL_IDENTITY.contact;
  return phone && (locale === "sv" ? phone : "+46 760 22 31 11");
}

/** Landets namn på sidans språk. Resten av adressen översätts inte. */
export function countryName(locale: Locale): string {
  return ui[locale].country;
}

export function formatAddressSingleLine(locale: Locale = "sv"): string {
  const a = LEGAL_IDENTITY.address;
  return `${a.street}, ${a.postalCode} ${a.city}, ${countryName(locale)}`;
}
