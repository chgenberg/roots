/**
 * Kassans regler för köparens uppgifter. Delas av kassan och
 * `POST /v1/checkout/create`, så att det formuläret släpper igenom också
 * godtas av servern.
 */

/** Så långt varje fält får vara i databasen (`customer_orders`). */
export const CHECKOUT_FIELD_MAX = {
  customerName: 255,
  customerEmail: 254,
  customerPhone: 50,
  shippingAddressLine1: 255,
  shippingAddressLine2: 255,
  shippingCity: 100,
  shippingPostalCode: 20,
} as const;

export type CheckoutTextField = keyof typeof CHECKOUT_FIELD_MAX;

const HAS_LETTER = /\p{L}/u;

export function isDeliverableAddress(value: unknown): boolean {
  const address = typeof value === "string" ? value.trim() : "";
  return address.length >= 2 && HAS_LETTER.test(address);
}

/** Kortaste svenska ortnamnet är en bokstav: Å. */
export function isTownName(value: unknown): boolean {
  return typeof value === "string" && HAS_LETTER.test(value);
}

/** Svenska postnummer går från 10000-serien i Stockholm till 984 99 i Pajala. */
export function isSwedishPostalCode(value: unknown): boolean {
  const digits = typeof value === "string" ? value.replace(/\s+/g, "") : "";
  if (!/^\d{5}$/.test(digits)) return false;
  const number = Number(digits);
  return number >= 10_000 && number <= 98_499;
}

/**
 * En adress utan siffra kan vara en gård på landet, så den godtas. Kassan
 * frågar bara om den stämmer.
 */
export function isMissingHouseNumber(value: unknown): boolean {
  return isDeliverableAddress(value) && !/\d/.test(value as string);
}

/** Första fältet som är längre än databasen tar emot, annars null. */
export function tooLongCheckoutField(
  fields: Partial<Record<CheckoutTextField, unknown>>
): CheckoutTextField | null {
  for (const key of Object.keys(CHECKOUT_FIELD_MAX) as CheckoutTextField[]) {
    const value = fields[key];
    if (value === undefined || value === null) continue;
    if (String(value).trim().length > CHECKOUT_FIELD_MAX[key]) return key;
  }
  return null;
}
