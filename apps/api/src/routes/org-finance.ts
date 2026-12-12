/**
 * Intern admin: en förenings organisationsnummer och bankuppgifter.
 *
 *   GET   /v1/admin/organizations/:orgId/finance
 *   PUT   /v1/admin/organizations/:orgId/payout-details  { method, number, clearingNumber?, accountHolder, reason }
 *   PATCH /v1/admin/organizations/:orgId/org-number      { orgNumber, reason }
 *
 * När föreningen är godkänd är de här uppgifterna låsta för föreningen
 * själv. Ett byte går genom Roots, som kontrollerar med föreningen och gör
 * ändringen här. Varje ändring kräver ett skäl och skrivs i audit-loggen med
 * numret maskat. Uppgifterna skrivs aldrig i andra loggar.
 *
 * Det seedade demokontot har ingen tvåfaktor: det ser bara om uppgifter
 * finns, inte vilka de är, och kan inte ändra något.
 */

import { Hono } from "hono";
import type { Context } from "hono";
import { eq } from "drizzle-orm";
import { db } from "@roots/db";
import { organizationPayoutDetails, organizations } from "@roots/db/schema";
import { auditLog, requestContext } from "../lib/audit";
import { requireSession } from "../lib/http-session";
import { childLogger } from "../lib/logger";
import {
  digitsOnly,
  errorWithoutValues,
  isValidOrgNumber,
  maskNumber,
  parsePayoutDetails,
  payoutDetailsAuditMeta,
  payoutDetailsStatus,
  payoutDetailsView,
} from "../lib/payout-details";
import { loadPayoutDetails } from "../lib/payout-details-store";
import { isDemoSession } from "../lib/session";
import type { SessionData } from "../lib/session";
import { resolveUiLocale, uiError, type UiLocale } from "../lib/ui-locale";

const log = childLogger("org-finance");

export const orgFinanceAdmin = new Hono();

const UUID_RE = /^[0-9a-f-]{36}$/i;

type Guarded = { session: SessionData; locale: UiLocale; orgId: string } | Response;

async function guard(c: Context, opts: { write: boolean }): Promise<Guarded> {
  const locale = resolveUiLocale(c);
  const session = await requireSession(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (opts.write && isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotChangePayoutDetails") }, 403);
  }
  const orgId = c.req.param("orgId") ?? "";
  if (!UUID_RE.test(orgId)) return c.json({ error: uiError(locale, "invalidOrgId") }, 400);
  return { session, locale, orgId };
}

function readReason(body: unknown): string | null {
  const reason = (body as { reason?: unknown } | null)?.reason;
  const text = typeof reason === "string" ? reason.trim() : "";
  return text.length >= 3 && text.length <= 500 ? text : null;
}

orgFinanceAdmin.get("/organizations/:orgId/finance", async (c) => {
  const guarded = await guard(c, { write: false });
  if (guarded instanceof Response) return guarded;
  const { session, locale, orgId } = guarded;

  try {
    const [org] = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        displayName: organizations.displayName,
        orgNumber: organizations.orgNumber,
        verified: organizations.verified,
      })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    if (!org) return c.json({ error: uiError(locale, "associationNotFoundPeriod") }, 404);
    const row = await loadPayoutDetails(orgId);
    const demo = isDemoSession(session);

    c.header("Cache-Control", "no-store");
    return c.json({
      organization: {
        id: org.id,
        name: org.displayName ?? org.name,
        orgNumber: org.orgNumber,
        orgNumberValid: org.orgNumber ? isValidOrgNumber(org.orgNumber) : null,
        verified: org.verified,
      },
      // Låst för föreningen själv, inte för intern admin.
      orgNumberLocked: org.verified && Boolean(org.orgNumber),
      payoutDetailsLocked: org.verified && Boolean(row),
      payoutDetails: demo ? null : payoutDetailsView(row),
      payoutDetailsStatus: payoutDetailsStatus(row),
      redacted: demo,
    });
  } catch (err) {
    log.error({ err: errorWithoutValues(err), orgId }, "organisation finance get failed");
    return c.json({ error: uiError(locale, "couldNotFetchPayoutDetails") }, 500);
  }
});

orgFinanceAdmin.put("/organizations/:orgId/payout-details", async (c) => {
  const guarded = await guard(c, { write: true });
  if (guarded instanceof Response) return guarded;
  const { session, orgId } = guarded;
  let { locale } = guarded;

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJsonShort") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown } | null)?.locale);

  const reason = readReason(body);
  if (!reason) return c.json({ error: uiError(locale, "changeReasonRequired") }, 400);
  const parsed = parsePayoutDetails(body);
  if (!parsed.ok) return c.json({ error: uiError(locale, parsed.error) }, 400);
  const value = parsed.value;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [org] = await tx
        .select({ name: organizations.name, verified: organizations.verified })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .for("update")
        .limit(1);
      if (!org) return null;
      const existing = await loadPayoutDetails(orgId, tx);
      const now = new Date();
      const [saved] = await tx
        .insert(organizationPayoutDetails)
        .values({
          orgId,
          method: value.method,
          accountNumber: value.accountNumber,
          clearingNumber: value.clearingNumber,
          accountHolder: value.accountHolder,
          createdByUserId: session.userId ?? null,
          updatedByUserId: session.userId ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: organizationPayoutDetails.orgId,
          set: {
            method: value.method,
            accountNumber: value.accountNumber,
            clearingNumber: value.clearingNumber,
            accountHolder: value.accountHolder,
            updatedByUserId: session.userId ?? null,
            updatedAt: now,
          },
        })
        .returning();
      return { org, existing, saved };
    });
    if (!outcome) return c.json({ error: uiError(locale, "associationNotFoundPeriod") }, 404);

    void auditLog({
      userId: session.userId,
      action: "admin.organization.payout_details.changed",
      entityType: "organization",
      entityId: orgId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgName: outcome.org.name,
        reason,
        ...payoutDetailsAuditMeta(outcome.saved),
        previous: outcome.existing ? payoutDetailsAuditMeta(outcome.existing) : null,
        wasLocked: outcome.org.verified && Boolean(outcome.existing),
      },
    });

    c.header("Cache-Control", "no-store");
    return c.json({
      ok: true,
      payoutDetails: payoutDetailsView(outcome.saved),
      payoutDetailsStatus: payoutDetailsStatus(outcome.saved),
    });
  } catch (err) {
    log.error({ err: errorWithoutValues(err), orgId }, "admin payout details save failed");
    return c.json({ error: uiError(locale, "couldNotSavePayoutDetails") }, 500);
  }
});

orgFinanceAdmin.patch("/organizations/:orgId/org-number", async (c) => {
  const guarded = await guard(c, { write: true });
  if (guarded instanceof Response) return guarded;
  const { session, orgId } = guarded;
  let { locale } = guarded;

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJsonShort") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown } | null)?.locale);

  const reason = readReason(body);
  if (!reason) return c.json({ error: uiError(locale, "changeReasonRequired") }, 400);
  const digits = digitsOnly((body as { orgNumber?: unknown } | null)?.orgNumber);
  if (!isValidOrgNumber(digits)) {
    return c.json({ error: uiError(locale, "orgNumberChecksum") }, 400);
  }
  const orgNumber = `${digits.slice(0, 6)}-${digits.slice(6)}`;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [org] = await tx
        .select({
          name: organizations.name,
          orgNumber: organizations.orgNumber,
          verified: organizations.verified,
        })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .for("update")
        .limit(1);
      if (!org) return null;
      await tx
        .update(organizations)
        .set({ orgNumber, updatedAt: new Date() })
        .where(eq(organizations.id, orgId));
      return org;
    });
    if (!outcome) return c.json({ error: uiError(locale, "associationNotFoundPeriod") }, 404);

    void auditLog({
      userId: session.userId,
      action: "admin.organization.org_number.changed",
      entityType: "organization",
      entityId: orgId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgName: outcome.name,
        reason,
        numberMasked: maskNumber(orgNumber),
        previousNumberMasked: outcome.orgNumber ? maskNumber(outcome.orgNumber) : null,
        wasLocked: outcome.verified && Boolean(outcome.orgNumber),
      },
    });

    return c.json({ ok: true, orgNumber });
  } catch (err) {
    log.error({ err: errorWithoutValues(err), orgId }, "admin org number change failed");
    return c.json({ error: uiError(locale, "couldNotUpdateAssociation") }, 500);
  }
});
