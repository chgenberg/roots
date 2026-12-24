/**
 * Personliga adminkonton (INTERNAL_ADMIN): skapa, bjuda in, lista, stänga av.
 *
 * Ett nytt konto får aldrig ett lösenord härifrån. Det skapas med en
 * platshållare i stället för hash och en engångslänk av samma slag som
 * "glömt lösenord" (lib/password-reset-tokens.ts). Länken är signerad över
 * platshållaren, så den slutar gälla när lösenordet väljs eller när en ny
 * länk skickas. Lösenordet hashas av /v1/auth/reset-password.
 *
 * Avstängt konto = `deleted_at` satt. Det är den spärr som inloggning,
 * sessioner och lösenordsåterställning redan respekterar. Uppgifterna på
 * kontot ligger kvar, till skillnad från ett raderat konto som anonymiseras.
 *
 * Modulen läser och skriver bara i databasen. Sessioner, mejl och audit-logg
 * sköts av anroparen (routes/admin-accounts.ts och scripts/create-admin.ts).
 */

import { randomUUID } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { isReviewerEmail, resolveCanonicalSiteUrl } from "@roots/contracts";
import { db } from "@roots/db";
import { users } from "@roots/db/schema";
import { withLocalePath } from "./email/templates";
import { mailLocale } from "./mail-locale";
import { mfaRequiredForRole } from "./mfa";
import { issuePasswordResetToken } from "./password-reset-tokens";
import { isDemoEmail } from "./session";
import type { UiLocale } from "./ui-locale";

/** Inbjudan från portalen. */
export const ADMIN_INVITE_TTL_S = 48 * 60 * 60;
/** Länken som skriptet skriver ut i terminalen. */
export const ADMIN_SCRIPT_LINK_TTL_S = 60 * 60;

const PENDING_PREFIX = "invite-pending-";
const PENDING_EXPIRY_RE = /^invite-pending-(\d{9,11})-/;
/** E-postadressen som ett raderat (anonymiserat) konto får, se deletion-purge.ts. */
const TOMBSTONE_EMAIL_RE = /^deleted-.*@roots\.invalid$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 120;

export type AdminAccountErrorCode =
  | "invalid_email"
  | "invalid_name"
  | "email_not_allowed"
  | "account_exists"
  | "not_found"
  | "already_active"
  | "account_disabled"
  | "demo_account"
  | "cannot_disable_self"
  | "last_admin"
  | "actor_not_active"
  | "deletion_pending";

export class AdminAccountError extends Error {
  constructor(public readonly code: AdminAccountErrorCode) {
    super(code);
    this.name = "AdminAccountError";
  }
}

export type AdminAccountStatus = "invited" | "active" | "disabled";

export interface AdminAccount {
  id: string;
  email: string;
  name: string;
  status: AdminAccountStatus;
  mfaEnabled: boolean;
  isDemo: boolean;
  createdAt: Date;
  /** Bara för inbjudna: när länken i den senaste inbjudan slutar gälla. */
  inviteExpiresAt: Date | null;
  disabledAt: Date | null;
}

export interface AdminInvite {
  account: AdminAccount;
  inviteUrl: string;
  expiresAt: Date;
  /** Språket i länken, och därmed i mejlet: kontots eget, annars den som bjuder in. */
  locale: UiLocale;
}

type AdminRow = {
  id: string;
  email: string;
  contactName: string | null;
  passwordHash: string;
  mfaEnabledAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
};

const adminColumns = {
  id: users.id,
  email: users.email,
  contactName: users.contactName,
  passwordHash: users.passwordHash,
  mfaEnabledAt: users.mfaEnabledAt,
  deletedAt: users.deletedAt,
  createdAt: users.createdAt,
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** En ändring i taget bland adminkontona, så att två samtidiga avstängningar inte kan ta de två sista. */
async function lockAdminAccounts(tx: Tx): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('roots:admin-accounts'))`);
}

function pendingPlaceholder(expiresAt: Date): string {
  return `${PENDING_PREFIX}${Math.floor(expiresAt.getTime() / 1000)}-${randomUUID()}${randomUUID()}`;
}

function statusOf(row: Pick<AdminRow, "passwordHash" | "deletedAt">): AdminAccountStatus {
  if (row.deletedAt) return "disabled";
  if (row.passwordHash.startsWith(PENDING_PREFIX)) return "invited";
  return "active";
}

/**
 * Ett konto som faktiskt kan sköta portalen: eget lösenord, inte avstängt
 * och inte ett demokonto. Tvåfaktor krävs bara när MFA_REQUIRED_ROLES slår
 * på kravet för intern admin (mfa.ts).
 */
function canAdminister(row: AdminRow): boolean {
  return (
    !row.deletedAt &&
    row.passwordHash.startsWith("$argon2") &&
    (!mfaRequiredForRole("INTERNAL_ADMIN") || !!row.mfaEnabledAt) &&
    !isDemoEmail(row.email)
  );
}

function toAccount(row: AdminRow): AdminAccount {
  const status = statusOf(row);
  const expiry = status === "invited" ? PENDING_EXPIRY_RE.exec(row.passwordHash) : null;
  return {
    id: row.id,
    email: row.email,
    name: row.contactName || row.email,
    status,
    mfaEnabled: !!row.mfaEnabledAt,
    isDemo: isDemoEmail(row.email),
    createdAt: row.createdAt,
    inviteExpiresAt: expiry ? new Date(Number(expiry[1]) * 1000) : null,
    disabledAt: row.deletedAt,
  };
}

function buildInviteUrl(params: {
  userId: string;
  placeholder: string;
  ttlSeconds: number;
  locale: UiLocale;
  siteUrl?: string;
}): string {
  const token = issuePasswordResetToken(params.userId, params.placeholder, params.ttlSeconds);
  const site = (params.siteUrl ?? resolveCanonicalSiteUrl()).replace(/\/$/, "");
  // `inbjudan=1` låter sidan tala om att kontot är nytt i stället för att
  // lösenordet byttes.
  return `${site}${withLocalePath("/aterstall-losenord", params.locale)}?token=${encodeURIComponent(token)}&inbjudan=1`;
}

export function normalizeAdminEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

export function normalizeAdminName(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
}

/**
 * Skapar ett nytt INTERNAL_ADMIN-konto utan lösenord och returnerar
 * engångslänken där personen väljer sitt lösenord. Skriver aldrig över ett
 * konto som redan finns, oavsett roll.
 */
export async function createInternalAdminInvite(input: {
  email: string;
  name: string;
  ttlSeconds: number;
  locale?: UiLocale;
  siteUrl?: string;
}): Promise<AdminInvite> {
  const email = normalizeAdminEmail(input.email);
  const name = normalizeAdminName(input.name);
  if (!EMAIL_RE.test(email) || email.length > 255) {
    throw new AdminAccountError("invalid_email");
  }
  if (!name || name.length > MAX_NAME_LENGTH) {
    throw new AdminAccountError("invalid_name");
  }
  // Demoadresser är delade och feedbackkontot har en egen yta. Ingen av dem
  // får bli intern admin.
  if (isDemoEmail(email) || isReviewerEmail(email) || TOMBSTONE_EMAIL_RE.test(email)) {
    throw new AdminAccountError("email_not_allowed");
  }

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);
  if (existing) throw new AdminAccountError("account_exists");

  const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
  const placeholder = pendingPlaceholder(expiresAt);
  const [created] = await db
    .insert(users)
    .values({
      email,
      passwordHash: placeholder,
      role: "INTERNAL_ADMIN",
      orgId: null,
      contactName: name,
      locale: input.locale ?? null,
    })
    .onConflictDoNothing({ target: users.email })
    .returning(adminColumns);
  if (!created) throw new AdminAccountError("account_exists");

  const locale = mailLocale(input.locale);
  return {
    account: toAccount(created),
    expiresAt,
    locale,
    inviteUrl: buildInviteUrl({
      userId: created.id,
      placeholder,
      ttlSeconds: input.ttlSeconds,
      locale,
      siteUrl: input.siteUrl,
    }),
  };
}

/**
 * Ny engångslänk till ett konto som inte är aktivt. Den gamla länken slutar
 * gälla. Ett inbjudet konto får bara en ny länk. Ett avstängt konto slås på
 * igen som inbjudet (nytt lösenord och ny tvåfaktor) när `reviveDisabled`
 * är satt. Ett aktivt konto rörs aldrig.
 */
export async function reissueInternalAdminInvite(input: {
  userId?: string;
  email?: string;
  ttlSeconds: number;
  reviveDisabled?: boolean;
  locale?: UiLocale;
  siteUrl?: string;
}): Promise<AdminInvite & { revived: boolean }> {
  const email = input.email ? normalizeAdminEmail(input.email) : null;
  if (!input.userId && !email) throw new AdminAccountError("not_found");

  return db.transaction(async (tx) => {
    await lockAdminAccounts(tx);
    const [row] = await tx
      .select({
        ...adminColumns,
        role: users.role,
        locale: users.locale,
        scheduledDeletionAt: users.scheduledDeletionAt,
      })
      .from(users)
      .where(input.userId ? eq(users.id, input.userId) : sql`lower(${users.email}) = ${email}`)
      .limit(1);
    if (!row || row.role !== "INTERNAL_ADMIN" || TOMBSTONE_EMAIL_RE.test(row.email)) {
      throw new AdminAccountError("not_found");
    }
    if (isDemoEmail(row.email)) throw new AdminAccountError("demo_account");

    const status = statusOf(row);
    if (status === "active") throw new AdminAccountError("already_active");
    if (status === "disabled" && !input.reviveDisabled) {
      throw new AdminAccountError("account_disabled");
    }
    // Personen har själv begärt radering. Slogs kontot på igen skulle det
    // anonymiseras vid nästa körning av raderingsjobbet.
    if (status === "disabled" && row.scheduledDeletionAt) {
      throw new AdminAccountError("deletion_pending");
    }

    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const placeholder = pendingPlaceholder(expiresAt);
    const [updated] = await tx
      .update(users)
      .set({
        passwordHash: placeholder,
        updatedAt: new Date(),
        ...(status === "disabled"
          ? {
              deletedAt: null,
              mfaSecret: null,
              mfaEnabledAt: null,
              mfaBackupCodes: null,
            }
          : {}),
      })
      .where(eq(users.id, row.id))
      .returning(adminColumns);

    const locale = mailLocale(row.locale, input.locale);
    return {
      account: toAccount(updated),
      expiresAt,
      locale,
      revived: status === "disabled",
      inviteUrl: buildInviteUrl({
        userId: row.id,
        placeholder,
        ttlSeconds: input.ttlSeconds,
        locale,
        siteUrl: input.siteUrl,
      }),
    };
  });
}

/** Alla interna adminkonton, äldst först. Raderade (anonymiserade) konton visas inte. */
export async function listInternalAdmins(): Promise<AdminAccount[]> {
  const rows = await db
    .select(adminColumns)
    .from(users)
    .where(eq(users.role, "INTERNAL_ADMIN"))
    .orderBy(asc(users.createdAt));
  return rows.filter((r) => !TOMBSTONE_EMAIL_RE.test(r.email)).map(toAccount);
}

/**
 * Stänger av ett adminkonto. Aldrig sitt eget, aldrig ett demokonto och
 * aldrig så att inget aktivt adminkonto blir kvar. Den som
 * stänger av måste själv vara ett aktivt adminkonto när ändringen görs, inte
 * bara när anropet kom in.
 */
export async function disableInternalAdmin(input: {
  actorId: string;
  targetId: string;
}): Promise<{ account: AdminAccount; alreadyDisabled: boolean }> {
  return db.transaction(async (tx) => {
    await lockAdminAccounts(tx);
    const rows = await tx
      .select({ ...adminColumns, scheduledDeletionAt: users.scheduledDeletionAt })
      .from(users)
      .where(eq(users.role, "INTERNAL_ADMIN"));

    const target = rows.find((r) => r.id === input.targetId);
    if (!target || TOMBSTONE_EMAIL_RE.test(target.email)) {
      throw new AdminAccountError("not_found");
    }
    if (target.id === input.actorId) throw new AdminAccountError("cannot_disable_self");
    if (isDemoEmail(target.email)) throw new AdminAccountError("demo_account");
    if (target.deletedAt) return { account: toAccount(target), alreadyDisabled: true };

    const stillActive = rows.some(
      (r) => r.id !== target.id && !r.scheduledDeletionAt && canAdminister(r)
    );
    if (!stillActive) throw new AdminAccountError("last_admin");
    const actor = rows.find((r) => r.id === input.actorId);
    if (!actor || !canAdminister(actor)) throw new AdminAccountError("actor_not_active");

    const now = new Date();
    const [updated] = await tx
      .update(users)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(users.id, target.id))
      .returning(adminColumns);
    return { account: toAccount(updated), alreadyDisabled: false };
  });
}

/**
 * Schemalägger raderingen av ett eget adminkonto. Aldrig så att inget annat
 * aktivt adminkonto blir kvar; konton som själva väntar på radering räknas inte.
 */
export async function scheduleAdminDeletion(input: {
  userId: string;
  now: Date;
  scheduledAt: Date;
}): Promise<void> {
  await db.transaction(async (tx) => {
    await lockAdminAccounts(tx);
    const rows = await tx
      .select({ ...adminColumns, scheduledDeletionAt: users.scheduledDeletionAt })
      .from(users)
      .where(eq(users.role, "INTERNAL_ADMIN"));
    const otherRemains = rows.some(
      (r) => r.id !== input.userId && !r.scheduledDeletionAt && canAdminister(r)
    );
    if (!otherRemains) throw new AdminAccountError("last_admin");
    await tx
      .update(users)
      .set({
        deletionRequestedAt: input.now,
        scheduledDeletionAt: input.scheduledAt,
        updatedAt: input.now,
      })
      .where(eq(users.id, input.userId));
  });
}

/** Har kontot eget lösenord (och tvåfaktor när det krävs), och är det varken avstängt eller demo? */
export async function isActiveInternalAdmin(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ ...adminColumns, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return !!row && row.role === "INTERNAL_ADMIN" && canAdminister(row);
}
