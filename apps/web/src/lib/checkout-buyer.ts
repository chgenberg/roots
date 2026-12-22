/**
 * Det köparen skrivit i kassan, sparat i fliken. Den som avbryter
 * betalningen hos Stripe, backar eller laddar om ska inte behöva skriva om
 * något, och framför allt inte få ett annat leveranssätt än det valda.
 * Rensas på bekräftelsesidan.
 */
export interface CheckoutBuyer {
  name: string;
  email: string;
  phone: string;
  note: string;
  deliveryType: "BULK" | "DIRECT";
  address: string;
  postalCode: string;
  city: string;
}

export const buyerStorageKey = (slug: string) => `roots.buyer:${slug}`;

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** Läser det sparade. Saknade eller trasiga värden blir tomma fält. */
export function parseSavedBuyer(raw: string | null): CheckoutBuyer {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") saved = parsed as Record<string, unknown>;
  } catch {
    /* trasigt värde: fälten börjar tomma */
  }
  return {
    name: text(saved.name),
    email: text(saved.email),
    phone: text(saved.phone),
    note: text(saved.note),
    deliveryType: saved.deliveryType === "DIRECT" ? "DIRECT" : "BULK",
    address: text(saved.address),
    postalCode: text(saved.postalCode),
    city: text(saved.city),
  };
}
