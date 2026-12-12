import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@roots/db";
import { users } from "@roots/db/schema";
import type { ErrorKey } from "../ui-locale";

/**
 * Föreningens leveransadress, dit samlade leveranser går.
 *
 * Föreningen har ingen egen kolumn för en gatuadress. Adressen ligger i
 * adressfälten på en av föreningens administratörer, där registreringen
 * redan sparar den: gatuadress i `address_line1`, postnummer, ort och
 * mottagarens namn i `address_line2`. Kontot som bär adressen är den äldsta
 * administratören som har en gatuadress, annars den äldsta administratören.
 * Läsning och skrivning väljer konto på samma sätt, så en andra
 * administratör som sparar ändrar samma adress.
 */

export interface OrgDeliveryAddress {
  /** Mottagare på paketet. Saknas den står kontots namn. */
  recipient: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  /** Kontot som bär adressen: namn, telefon och e-post för lagrets avisering. */
  contactName: string | null;
  phone: string | null;
  email: string | null;
}

export interface DeliveryAddressInput {
  recipient: string | null;
  street: string;
  postalCode: string;
  city: string;
}

type Reader = Pick<typeof db, "select">;
type Writer = Pick<typeof db, "select" | "update">;

const holderColumns = {
  userId: users.id,
  orgId: users.orgId,
  createdAt: users.createdAt,
  contactName: users.contactName,
  phone: users.phone,
  email: users.email,
  addressLine1: users.addressLine1,
  addressLine2: users.addressLine2,
  postalCode: users.postalCode,
  city: users.city,
};

type HolderRow = {
  userId: string;
  orgId: string | null;
  contactName: string | null;
  phone: string | null;
  email: string;
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  city: string | null;
};

const adminsOf = (orgIds: string[]) =>
  and(
    inArray(users.orgId, orgIds),
    eq(users.role, "ASSOCIATION_ADMIN"),
    isNull(users.deletedAt)
  );

/** Raderna ska vara sorterade äldst först. */
function pickHolders(rows: HolderRow[]): Map<string, HolderRow> {
  const out = new Map<string, HolderRow>();
  for (const row of rows) {
    if (!row.orgId) continue;
    const current = out.get(row.orgId);
    if (!current || (!current.addressLine1?.trim() && row.addressLine1?.trim())) {
      out.set(row.orgId, row);
    }
  }
  return out;
}

function toAddress(row: HolderRow): OrgDeliveryAddress {
  const clean = (v: string | null) => v?.trim() || null;
  return {
    recipient: clean(row.addressLine2),
    street: clean(row.addressLine1),
    postalCode: clean(row.postalCode),
    city: clean(row.city),
    contactName: clean(row.contactName),
    phone: clean(row.phone),
    email: row.email,
  };
}

/** Gatuadress, postnummer och ort finns: det lagret behöver. */
export function isCompleteDeliveryAddress(
  address: Pick<OrgDeliveryAddress, "street" | "postalCode" | "city"> | null | undefined
): boolean {
  return Boolean(address?.street && address.postalCode && address.city);
}

export async function loadOrgDeliveryAddresses(
  orgIds: string[],
  executor: Reader = db
): Promise<Map<string, OrgDeliveryAddress>> {
  const unique = [...new Set(orgIds)];
  if (unique.length === 0) return new Map();
  const rows = await executor
    .select(holderColumns)
    .from(users)
    .where(adminsOf(unique))
    .orderBy(asc(users.createdAt), asc(users.id));
  const out = new Map<string, OrgDeliveryAddress>();
  for (const [orgId, row] of pickHolders(rows)) out.set(orgId, toAddress(row));
  return out;
}

export async function loadOrgDeliveryAddress(
  orgId: string,
  executor: Reader = db
): Promise<OrgDeliveryAddress | null> {
  return (await loadOrgDeliveryAddresses([orgId], executor)).get(orgId) ?? null;
}

/** Text som hamnar på en etikett: inga styrtecken eller radbrytningar. */
function oneLine(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  return Array.from(raw, (ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127 ? " " : ch;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function parseDeliveryAddress(
  body: unknown
):
  | { ok: true; value: DeliveryAddressInput }
  | { ok: false; error: ErrorKey } {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const street = oneLine(input.street, 255);
  const postalCode = oneLine(input.postalCode, 20).replace(/\s+/g, "");
  const city = oneLine(input.city, 100);
  const recipient = oneLine(input.recipient, 255) || null;
  if (street.length < 2 || !/^\d{5}$/.test(postalCode) || city.length < 2) {
    return { ok: false, error: "deliveryAddressIncomplete" };
  }
  return { ok: true, value: { recipient, street, postalCode, city } };
}

/**
 * Sparar adressen på kontot som bär den. Ska köras i en transaktion: kontona
 * låses så att två samtidiga sparanden hamnar på samma konto.
 */
export async function saveOrgDeliveryAddress(
  orgId: string,
  value: DeliveryAddressInput,
  tx: Writer
): Promise<{ previous: OrgDeliveryAddress; saved: OrgDeliveryAddress } | null> {
  const rows = await tx
    .select(holderColumns)
    .from(users)
    .where(adminsOf([orgId]))
    .orderBy(asc(users.createdAt), asc(users.id))
    .for("update");
  const holder = pickHolders(rows).get(orgId);
  if (!holder) return null;
  await tx
    .update(users)
    .set({
      addressLine1: value.street,
      addressLine2: value.recipient,
      postalCode: value.postalCode,
      city: value.city,
      updatedAt: new Date(),
    })
    .where(eq(users.id, holder.userId));
  return {
    previous: toAddress(holder),
    saved: toAddress({
      ...holder,
      addressLine1: value.street,
      addressLine2: value.recipient,
      postalCode: value.postalCode,
      city: value.city,
    }),
  };
}

/** Det webben visar: adressen utan kontots e-post. */
export function deliveryAddressView(address: OrgDeliveryAddress | null | undefined) {
  if (!address) return null;
  return {
    recipient: address.recipient,
    street: address.street,
    postalCode: address.postalCode,
    city: address.city,
    contactName: address.contactName,
    complete: isCompleteDeliveryAddress(address),
  };
}

/** Audit-loggen får veta vad som ändrades, inte adressen. */
export function deliveryAddressChangedFields(
  previous: OrgDeliveryAddress,
  saved: OrgDeliveryAddress
): string[] {
  const fields: Array<keyof OrgDeliveryAddress> = ["recipient", "street", "postalCode", "city"];
  return fields.filter((f) => (previous[f] ?? null) !== (saved[f] ?? null));
}
