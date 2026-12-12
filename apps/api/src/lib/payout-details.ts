import type { organizationPayoutDetails } from "@roots/db/schema";
import type { ErrorKey } from "./ui-locale";

/**
 * Föreningens bankuppgifter: vart Roots betalar ut föreningens andel.
 *
 * Uppgifterna får bara lämna API:t till föreningens egen admin och till
 * intern admin, och de skrivs aldrig i loggar eller mejl. I audit-loggen
 * står bara vilket sätt som valts och en maskad form av numret.
 */

export const PAYOUT_METHODS = ["BANKGIRO", "PLUSGIRO", "BANK_ACCOUNT"] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

/** Så länge visas varningen om nyligen ändrade uppgifter på utbetalningen. */
export const PAYOUT_DETAILS_RECENT_DAYS = 14;

export type PayoutDetailsRow = typeof organizationPayoutDetails.$inferSelect;

export interface PayoutDetailsValue {
  method: PayoutMethod;
  /** Bara siffror. Bankgiro eller plusgiro i sin helhet, annars kontonumret. */
  accountNumber: string;
  /** Bara för bankkonto. */
  clearingNumber: string | null;
  accountHolder: string;
}

/** Kontrollsiffra enligt modulus 10 (Luhn), räknad på hela numret. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Tar bort mellanslag, bindestreck och punkter som folk skriver i nummer. */
export function digitsOnly(input: unknown): string {
  return typeof input === "string" ? input.replace(/[\s.\-–]/g, "") : "";
}

/** Organisationsnummer: tio siffror med kontrollsiffra enligt modulus 10. */
export function isValidOrgNumber(input: string | null | undefined): boolean {
  const digits = digitsOnly(input ?? "");
  return /^\d{10}$/.test(digits) && luhnValid(digits);
}

/** Samma nummer oavsett hur det skrivits (med eller utan bindestreck). */
export function sameNumber(a: string | null | undefined, b: string | null | undefined): boolean {
  return digitsOnly(a ?? "") === digitsOnly(b ?? "");
}

function cleanHolder(input: unknown): string {
  if (typeof input !== "string") return "";
  return Array.from(input, (ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127 ? " " : ch;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

export type ParsedPayoutDetails =
  | { ok: true; value: PayoutDetailsValue }
  | { ok: false; error: ErrorKey };

/**
 * Läser och kontrollerar bankuppgifter ur en request-body.
 *
 *   - Bankgiro: 7–8 siffror, kontrollsiffra enligt modulus 10.
 *   - Plusgiro: 2–8 siffror, kontrollsiffra enligt modulus 10.
 *   - Bankkonto: clearingnummer 4–5 siffror (fem bara i 8-serien, där den
 *     femte är en kontrollsiffra) och kontonummer 5–12 siffror.
 *
 * Kontonumrets kontrollsiffra räknas olika hos varje bank och kontrolleras
 * inte här. Därför visas hela numret för intern admin före en utbetalning.
 */
export function parsePayoutDetails(body: unknown): ParsedPayoutDetails {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const method = input.method;
  if (typeof method !== "string" || !(PAYOUT_METHODS as readonly string[]).includes(method)) {
    return { ok: false, error: "payoutMethodInvalid" };
  }
  const accountHolder = cleanHolder(input.accountHolder);
  if (accountHolder.length < 2 || accountHolder.length > 120) {
    return { ok: false, error: "payoutHolderRequired" };
  }
  const number = digitsOnly(input.number);

  if (method === "BANKGIRO") {
    if (!/^\d{7,8}$/.test(number) || !luhnValid(number)) {
      return { ok: false, error: "payoutBankgiroInvalid" };
    }
    return {
      ok: true,
      value: { method, accountNumber: number, clearingNumber: null, accountHolder },
    };
  }
  if (method === "PLUSGIRO") {
    if (!/^\d{2,8}$/.test(number) || !luhnValid(number)) {
      return { ok: false, error: "payoutPlusgiroInvalid" };
    }
    return {
      ok: true,
      value: { method, accountNumber: number, clearingNumber: null, accountHolder },
    };
  }

  const clearingNumber = digitsOnly(input.clearingNumber);
  if (!/^[1-9]\d{3}$/.test(clearingNumber) && !/^8\d{4}$/.test(clearingNumber)) {
    return { ok: false, error: "payoutClearingInvalid" };
  }
  if (!/^\d{5,12}$/.test(number)) {
    return { ok: false, error: "payoutAccountInvalid" };
  }
  return {
    ok: true,
    value: { method: "BANK_ACCOUNT", accountNumber: number, clearingNumber, accountHolder },
  };
}

/** Numret som det skrivs på en betalning: 123-4567, 12 34 56-7, 8327-9 1234567. */
export function formatPayoutNumber(details: {
  method: string;
  accountNumber: string;
  clearingNumber: string | null;
}): string {
  const n = details.accountNumber;
  if (details.method === "BANKGIRO") {
    return `${n.slice(0, n.length - 4)}-${n.slice(-4)}`;
  }
  if (details.method === "PLUSGIRO") {
    return `${n.slice(0, -1)}-${n.slice(-1)}`;
  }
  const c = details.clearingNumber ?? "";
  const clearing = c.length === 5 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
  return `${clearing} ${n}`.trim();
}

/**
 * Numret för audit-loggen: de sista siffrorna syns, resten är dolt. Minst
 * hälften av siffrorna döljs alltid, så ett kort plusgiro inte avslöjas.
 */
export function maskNumber(number: string | null | undefined): string {
  const digits = digitsOnly(number ?? "");
  if (!digits) return "";
  const visible = Math.min(4, Math.floor(digits.length / 2));
  return `${"•".repeat(digits.length - visible)}${digits.slice(digits.length - visible)}`;
}

/** Vad som får stå i audit-loggen om en uppsättning bankuppgifter. */
export function payoutDetailsAuditMeta(details: {
  method: string;
  accountNumber: string;
} | null): { method: string | null; numberMasked: string | null } {
  if (!details) return { method: null, numberMasked: null };
  return { method: details.method, numberMasked: maskNumber(details.accountNumber) };
}

export type PayoutDetailsState = "MISSING" | "NEW" | "CHANGED" | "OK";

export interface PayoutDetailsStatus {
  state: PayoutDetailsState;
  /** När uppgifterna senast sparades. */
  updatedAt: string | null;
}

/**
 * Läget som intern admin ska se före en utbetalning: saknas uppgifterna,
 * är de nya eller ändrade de senaste 14 dagarna, eller har de legat orörda.
 * Nyinlagda och ändrade uppgifter är båda skäl att dubbelkolla med
 * föreningen: ett kapat konto ser likadant ut i båda fallen.
 */
export function payoutDetailsStatus(
  row: Pick<PayoutDetailsRow, "createdAt" | "updatedAt"> | null | undefined,
  now: Date = new Date()
): PayoutDetailsStatus {
  if (!row) return { state: "MISSING", updatedAt: null };
  const recent =
    now.getTime() - row.updatedAt.getTime() < PAYOUT_DETAILS_RECENT_DAYS * 24 * 60 * 60 * 1000;
  // Första gången sparas båda tidpunkterna med samma värde.
  const changed = row.updatedAt.getTime() !== row.createdAt.getTime();
  return {
    state: recent ? (changed ? "CHANGED" : "NEW") : "OK",
    updatedAt: row.updatedAt.toISOString(),
  };
}

export interface PayoutDetailsView {
  method: PayoutMethod;
  accountNumber: string;
  clearingNumber: string | null;
  accountHolder: string;
  /** Numret formaterat för läsning. */
  formatted: string;
  updatedAt: string;
}

/** Hela uppgifterna. Bara till föreningens admin och intern admin. */
export function payoutDetailsView(row: PayoutDetailsRow | null | undefined): PayoutDetailsView | null {
  if (!row) return null;
  return {
    method: row.method as PayoutMethod,
    accountNumber: row.accountNumber,
    clearingNumber: row.clearingNumber,
    accountHolder: row.accountHolder,
    formatted: formatPayoutNumber(row),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Felet utan frågans parametrar. Databasdrivrutinen kan lägga värdena som
 * skulle sparas på felobjektet, och de får inte hamna i loggen.
 */
export function errorWithoutValues(err: unknown): { name: string; code: string | null } {
  const e = (err && typeof err === "object" ? err : {}) as { name?: unknown; code?: unknown };
  return {
    name: typeof e.name === "string" ? e.name : "Error",
    code: typeof e.code === "string" ? e.code : null,
  };
}
