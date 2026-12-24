/**
 * INTERNAL_ADMIN endpoints — Sprint E11.
 *
 *   GET /v1/admin/audit-log
 *     List audit events with optional filters (action prefix,
 *     entityType, userId, date range) and cursor-based pagination.
 *     Restricted to role=INTERNAL_ADMIN — these events include things
 *     like password changes and CSRF rejections, which we must not
 *     leak to other roles.
 *
 *   GET /v1/admin/audit-log/actions
 *     Distinct action strings currently in the log, used to populate
 *     the filter dropdown in the UI.
 */

import { Hono } from "hono";
import type { Context } from "hono";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, like, lt, lte, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { db } from "@roots/db";
import {
  auditLogs,
  users,
  organizations,
  organizationReviewRejections,
  reviewerThreads,
  reviewerMessages,
  contactMessages,
  trafficEvents,
} from "@roots/db/schema";
import { ShippingSettingsSchema } from "@roots/contracts";
import { isDemoSession } from "../lib/session";
import type { SessionData } from "../lib/session";
import { requireSession } from "../lib/http-session";
import { childLogger } from "../lib/logger";
import { auditLog, requestContext } from "../lib/audit";
import { mailLocale } from "../lib/mail-locale";
import { resolveUiLocale, uiError } from "../lib/ui-locale";
import { pendingOrgReviewWhere, rejectedOrgReviewWhere } from "../lib/org-approval";
import { onOrgApproved, type OrgApprovalEffects } from "../lib/org-onboarding";
import { findDuplicateOrganizations } from "../lib/org-duplicates";
import {
  isValidOrgNumber,
  payoutDetailsStatus,
  payoutDetailsView,
} from "../lib/payout-details";
import { loadPayoutDetailsForOrgs } from "../lib/payout-details-store";
import {
  deliveryAddressChangedFields,
  deliveryAddressView,
  isCompleteDeliveryAddress,
  loadOrgDeliveryAddress,
  loadOrgDeliveryAddresses,
  parseDeliveryAddress,
  saveOrgDeliveryAddress,
} from "../lib/warehouse/delivery-address";
import { getEmailSender, isRealEmailSend } from "../lib/email";
import { associationRejectedEmail, withLocalePath } from "../lib/email/templates";
import { pauseBetweenSends } from "../lib/team-invite-email";
import { resolveCanonicalSiteUrl } from "@roots/contracts";
import {
  getShippingSettingsMeta,
  setShippingSettings,
} from "../lib/platform-settings";

const log = childLogger("admin");

export const admin = new Hono();

type GuardResult =
  | { ok: true; session: SessionData }
  | { ok: false; status: 401 | 403; error: string };

async function requireInternalAdmin(c: Context): Promise<GuardResult> {
  const locale = resolveUiLocale(c);
  const session = await requireSession(c);
  if (!session) return { ok: false, status: 401, error: uiError(locale, "notLoggedIn") };
  if (session.role !== "INTERNAL_ADMIN") {
    return { ok: false, status: 403, error: uiError(locale, "permissionDenied") };
  }
  return { ok: true, session };
}

// ── GET /audit-log ───────────────────────────────────────────────
admin.get("/audit-log", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(resolveUiLocale(c), "demoNoAccess") }, 403);
  }

  const q = c.req.query();
  const actionPrefix = (q.action ?? "").trim().slice(0, 100);
  const entityType = (q.entityType ?? "").trim().slice(0, 50);
  const userIdQ = (q.userId ?? "").trim();
  const fromDate = (q.from ?? "").trim();
  const toDate = (q.to ?? "").trim();
  const limit = Math.min(200, Math.max(1, Number.parseInt(q.limit ?? "50", 10) || 50));
  const offset = Math.max(0, Number.parseInt(q.offset ?? "0", 10) || 0);

  // Build the WHERE clause incrementally. Each filter is optional;
  // we only apply a clause when the value is non-empty + valid.
  const clauses: SQL[] = [];
  if (actionPrefix) {
    clauses.push(like(auditLogs.action, `${actionPrefix}%`));
  }
  if (entityType) {
    clauses.push(eq(auditLogs.entityType, entityType));
  }
  if (userIdQ && /^[0-9a-f-]{36}$/i.test(userIdQ)) {
    clauses.push(eq(auditLogs.userId, userIdQ));
  }
  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    clauses.push(gte(auditLogs.createdAt, new Date(`${fromDate}T00:00:00Z`)));
  }
  if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    const next = new Date(`${toDate}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    clauses.push(lt(auditLogs.createdAt, next));
  }

  const where = clauses.length > 0 ? and(...clauses) : undefined;

  try {
    // Fetch one extra row so the UI can decide whether a "next page"
    // link makes sense without a second count query.
    const rows = await db
      .select({
        id: auditLogs.id,
        userId: auditLogs.userId,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        meta: auditLogs.meta,
        createdAt: auditLogs.createdAt,
        userEmail: users.email,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit + 1)
      .offset(offset);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    const [{ count }] = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(auditLogs)
      .where(where);

    return c.json({
      items: items.map((r) => ({
        id: r.id,
        userId: r.userId,
        userEmail: r.userEmail,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        meta: r.meta,
        createdAt: r.createdAt.toISOString(),
      })),
      total: Number(count) || 0,
      limit,
      offset,
      hasMore,
    });
  } catch (err) {
    log.error({ err }, "audit-log list failed");
    return c.json({ error: uiError(resolveUiLocale(c), "couldNotFetchAuditLog") }, 500);
  }
});

// ── GET /audit-log/actions ───────────────────────────────────────
admin.get("/audit-log/actions", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(resolveUiLocale(c), "demoNoAccess") }, 403);
  }
  try {
    // Top-1000 distinct actions, recent first via MAX(createdAt) so
    // active actions float to the top of the dropdown.
    const rows = await db
      .select({
        action: auditLogs.action,
        lastSeen: sql<Date>`MAX(${auditLogs.createdAt})`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(auditLogs)
      .groupBy(auditLogs.action)
      .orderBy(desc(sql`MAX(${auditLogs.createdAt})`))
      .limit(200);

    return c.json({
      actions: rows.map((r) => ({
        action: r.action,
        lastSeen: r.lastSeen?.toISOString?.() ?? null,
        count: Number(r.count) || 0,
      })),
    });
  } catch (err) {
    log.error({ err }, "audit-log actions failed");
    return c.json({ error: uiError(resolveUiLocale(c), "couldNotFetchActionList") }, 500);
  }
});

/**
 * ── Godkännande av självregistrerade föreningar ──────────────────────
 *
 * En förening som registrerar sig själv får ASSOCIATION_ADMIN direkt, men
 * kan inte ta emot publika betalningar förrän någon hos oss tittat på
 * uppgifterna. Se apps/api/src/lib/org-approval.ts för varför.
 *
 *   GET  /v1/admin/organizations/pending          väntar, och avvisade för sig
 *   POST /v1/admin/organizations/:orgId/approve   { approved?: boolean }
 *   POST /v1/admin/organizations/:orgId/reject    { reason }
 *   GET  /v1/admin/organizations/:orgId/delivery-address
 *   PUT  /v1/admin/organizations/:orgId/delivery-address  { street, postalCode, city, recipient? }
 */

/** Föreningar för granskningen, en rad per förening med alla kontaktpersoner. */
async function loadReviewOrganizations(where: SQL | undefined) {
  return db
    .select({
      id: organizations.id,
      name: organizations.name,
      orgNumber: organizations.orgNumber,
      nationalFederation: organizations.nationalFederation,
      sportType: organizations.sportType,
      createdAt: organizations.createdAt,
      // Alla kontaktpersoner samlade på föreningens rad.
      //
      // Joinen gav tidigare en rad per administratör, så en förening med två
      // admins dök upp två gånger och `limit(200)` räknade joinade rader i
      // stället för föreningar — med tillräckligt många dubbletter kunde en
      // förening som väntar på granskning falla utanför listan helt och
      // därmed aldrig bli godkänd.
      contacts: sql<
        Array<{ email: string; name: string | null; phone: string | null }>
      >`coalesce(
          jsonb_agg(
            distinct jsonb_build_object(
              'email', ${users.email},
              'name', ${users.contactName},
              'phone', ${users.phone}
            )
          ) filter (where ${users.email} is not null),
          '[]'::jsonb
        )`,
    })
    .from(organizations)
    // Kontaktpersonen är det granskaren faktiskt behöver — namnet på
    // föreningen säger ingenting om vem som skrev in det.
    .leftJoin(
      users,
      and(eq(users.orgId, organizations.id), eq(users.role, "ASSOCIATION_ADMIN"))
    )
    .where(where)
    // Föreningens id är primärnyckel, så Postgres tillåter att de övriga
    // kolumnerna väljs utan att räknas upp här.
    .groupBy(organizations.id)
    .orderBy(desc(organizations.createdAt));
}

admin.get("/organizations/pending", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);

  try {
    // Avvisade föreningar ligger i en egen avdelning: de väntar på att
    // föreningen rättar något, men ska gå att hitta och godkänna ändå.
    const [rows, rejectedRows] = await Promise.all([
      loadReviewOrganizations(pendingOrgReviewWhere),
      loadReviewOrganizations(rejectedOrgReviewWhere),
    ]);
    const all = [...rows, ...rejectedRows];

    // Det granskaren behöver för att säga ja eller nej: stämmer
    // organisationsnumret, finns föreningen redan, och vart ska pengarna.
    const [duplicates, bank, delivery, rejections] = await Promise.all([
      findDuplicateOrganizations(all),
      loadPayoutDetailsForOrgs(all.map((r) => r.id)),
      loadOrgDeliveryAddresses(all.map((r) => r.id)),
      rejectedRows.length === 0
        ? Promise.resolve([])
        : db
            .select({
              orgId: organizationReviewRejections.orgId,
              reason: organizationReviewRejections.reason,
              rejectedAt: organizationReviewRejections.rejectedAt,
            })
            .from(organizationReviewRejections)
            .where(
              inArray(
                organizationReviewRejections.orgId,
                rejectedRows.map((r) => r.id)
              )
            ),
    ]);
    // Det seedade demokontot får bara veta om bankuppgifter och adress finns,
    // inte vilka de är, och ser inga riktiga kontaktpersoner.
    const demo = isDemoSession(guard.session);
    const view = (r: (typeof all)[number]) => ({
      ...r,
      contacts: demo ? [] : r.contacts,
      contactsHidden: demo,
      orgNumberValid: r.orgNumber ? isValidOrgNumber(r.orgNumber) : null,
      duplicates: duplicates.get(r.id) ?? [],
      payoutDetails: demo ? null : payoutDetailsView(bank.get(r.id)),
      payoutDetailsStatus: payoutDetailsStatus(bank.get(r.id)),
      deliveryAddress: demo ? null : deliveryAddressView(delivery.get(r.id)),
      deliveryAddressComplete: isCompleteDeliveryAddress(delivery.get(r.id)),
    });

    c.header("Cache-Control", "no-store");
    return c.json({
      organizations: rows.map(view),
      rejected: rejectedRows
        .map((r) => {
          const rejection = rejections.find((x) => x.orgId === r.id);
          return {
            ...view(r),
            rejection: rejection
              ? { reason: rejection.reason, rejectedAt: rejection.rejectedAt.toISOString() }
              : null,
          };
        })
        .sort((a, b) =>
          (b.rejection?.rejectedAt ?? "").localeCompare(a.rejection?.rejectedAt ?? "")
        ),
    });
  } catch (err) {
    log.error({ err }, "pending organizations failed");
    return c.json({ error: uiError(resolveUiLocale(c), "couldNotFetchOrgsToReview") }, 500);
  }
});

admin.post("/organizations/:orgId/approve", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);

  const locale = resolveUiLocale(c);
  // Godkännandet öppnar kassan och mejlar lagledare. Det ska inte gå att
  // göra, eller ångra, med det delade demolösenordet.
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(locale, "demoCannotApproveOrganizations") }, 403);
  }
  const orgId = c.req.param("orgId");
  if (!/^[0-9a-f-]{36}$/i.test(orgId)) {
    return c.json({ error: uiError(locale, "invalidOrgId") }, 400);
  }

  let body: { approved?: boolean } = {};
  try {
    body = await c.req.json();
  } catch {
    // Tom body betyder godkänn — det är det vanliga fallet.
  }
  const approved = body.approved !== false;

  try {
    // Övergången avgörs i samma uppdatering, så att två samtidiga klick inte
    // båda tror att de godkände först.
    const [firstApproval] = approved
      ? await db
          .update(organizations)
          .set({
            verified: true,
            verifiedAt: new Date(),
            verifiedByUserId: guard.session.userId,
            updatedAt: new Date(),
          })
          .where(and(eq(organizations.id, orgId), eq(organizations.verified, false)))
          .returning()
      : [];

    // Ett återkallat godkännande behåller tidpunkten och vem som godkände.
    // `verifiedAt` visar då att föreningen har varit godkänd, och det håller
    // organisationsnummer och bankuppgifter låsta för föreningen (se
    // orgHasBeenApproved i lib/org-approval.ts).
    const [updated] = firstApproval
      ? [firstApproval]
      : approved
        ? await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1)
        : await db
            .update(organizations)
            .set({ verified: false, updatedAt: new Date() })
            .where(eq(organizations.id, orgId))
            .returning();

    if (!updated) {
      return c.json({ error: uiError(locale, "associationNotFoundPeriod") }, 404);
    }

    // En tidigare avvisning gäller inte längre när föreningen godkänns.
    if (approved) {
      await db
        .delete(organizationReviewRejections)
        .where(eq(organizationReviewRejections.orgId, orgId));
    }

    // Kampanj i väntan och köade inbjudningar släpps vid varje godkännande,
    // så att ett nytt klick löser det som fastnat. Föreningen får besked
    // bara första gången.
    let onboarding: OrgApprovalEffects | null = null;
    if (approved) {
      try {
        onboarding = await onOrgApproved(orgId, { notifyAssociation: Boolean(firstApproval) });
      } catch (err) {
        log.error({ err, orgId }, "onboarding effects after approval failed");
      }
    }

    void auditLog({
      userId: guard.session.userId,
      action: approved
        ? "admin.organization.approved"
        : "admin.organization.approval_revoked",
      entityType: "organization",
      entityId: orgId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgName: updated.name,
        ...(onboarding ?? {}),
      },
    });

    return c.json({
      ok: true,
      organization: {
        id: updated.id,
        name: updated.name,
        verified: updated.verified,
        verifiedAt: updated.verifiedAt,
      },
      onboarding,
    });
  } catch (err) {
    log.error({ err, orgId }, "organization approval failed");
    return c.json({ error: uiError(locale, "couldNotUpdateAssociation") }, 500);
  }
});

/**
 * Avvisa en förening i granskningen. Föreningens administratörer får ett
 * mejl med motiveringen, och föreningen lämnar kön tills den sparat sina
 * uppgifter på nytt (PATCH /v1/association/org) eller godkänns ändå.
 * Ingenting tas bort: kontot finns kvar, men kassan förblir stängd.
 */
admin.post("/organizations/:orgId/reject", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);

  let locale = resolveUiLocale(c);
  // Mejlet går från vår domän med fri text. Det ska inte gå att skicka med
  // det delade demolösenordet.
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(locale, "demoCannotRejectOrganizations") }, 403);
  }
  const orgId = c.req.param("orgId");
  if (!/^[0-9a-f-]{36}$/i.test(orgId)) {
    return c.json({ error: uiError(locale, "invalidOrgId") }, 400);
  }

  let body: { reason?: unknown; locale?: unknown };
  try {
    const parsed: unknown = await c.req.json();
    if (!parsed || typeof parsed !== "object") throw new Error("not an object");
    body = parsed;
  } catch {
    return c.json({ error: uiError(locale, "invalidJsonShort") }, 400);
  }
  locale = resolveUiLocale(c, body.locale);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5 || reason.length > 500) {
    return c.json({ error: uiError(locale, "rejectReasonRequired") }, 400);
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [org] = await tx
        .select({
          id: organizations.id,
          name: organizations.name,
          verified: organizations.verified,
          crmStatus: organizations.crmStatus,
        })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .for("update")
        .limit(1);
      if (!org) return { kind: "not_found" as const };
      // En godkänd förening säljer redan. Återkalla godkännandet först.
      if (org.verified || org.crmStatus === "LEAD") return { kind: "not_in_review" as const };
      // Två klick ger ett mejl: bara den som lägger raden går vidare.
      const inserted = await tx
        .insert(organizationReviewRejections)
        .values({ orgId, reason, rejectedByUserId: guard.session.userId ?? null })
        .onConflictDoNothing()
        .returning({ orgId: organizationReviewRejections.orgId });
      if (inserted.length === 0) return { kind: "not_in_review" as const };
      return { kind: "rejected" as const, org };
    });

    if (outcome.kind === "not_found") {
      return c.json({ error: uiError(locale, "associationNotFoundPeriod") }, 404);
    }
    if (outcome.kind === "not_in_review") {
      return c.json({ error: uiError(locale, "orgNotInReview") }, 409);
    }

    let adminsNotified = 0;
    try {
      const recipients = await db
        .select({ email: users.email, contactName: users.contactName, locale: users.locale })
        .from(users)
        .where(
          and(
            eq(users.orgId, orgId),
            eq(users.role, "ASSOCIATION_ADMIN"),
            isNull(users.deletedAt)
          )
        );
      for (const [i, recipient] of recipients.entries()) {
        if (i > 0) await pauseBetweenSends();
        const recipientLocale = mailLocale(recipient.locale);
        const result = await getEmailSender().sendEmail({
          to: recipient.email,
          ...associationRejectedEmail({
            contactName: recipient.contactName,
            orgName: outcome.org.name,
            reason,
            settingsUrl: `${resolveCanonicalSiteUrl()}${withLocalePath("/installningar", recipientLocale)}`,
            locale: recipientLocale,
          }),
        });
        if (isRealEmailSend(result)) adminsNotified += 1;
      }
    } catch (err) {
      log.warn({ err, orgId }, "rejection notice to association failed");
    }

    void auditLog({
      userId: guard.session.userId,
      action: "admin.organization.rejected",
      entityType: "organization",
      entityId: orgId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgName: outcome.org.name,
        reason,
        adminsNotified,
      },
    });

    return c.json({
      ok: true,
      organization: { id: outcome.org.id, name: outcome.org.name },
      adminsNotified,
    });
  } catch (err) {
    log.error({ err, orgId }, "organization rejection failed");
    return c.json({ error: uiError(locale, "couldNotUpdateAssociation") }, 500);
  }
});

/**
 * Föreningens leveransadress för samlade leveranser. Intern admin kan fylla
 * i eller rätta den från granskningen och från föreningens uppgifter, till
 * exempel när föreningen ringer in adressen.
 */
admin.get("/organizations/:orgId/delivery-address", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  const locale = resolveUiLocale(c);
  const orgId = c.req.param("orgId");
  if (!/^[0-9a-f-]{36}$/i.test(orgId)) {
    return c.json({ error: uiError(locale, "invalidOrgId") }, 400);
  }
  try {
    const [org] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    if (!org) return c.json({ error: uiError(locale, "associationNotFoundPeriod") }, 404);
    const address = await loadOrgDeliveryAddress(orgId);
    const demo = isDemoSession(guard.session);
    c.header("Cache-Control", "no-store");
    return c.json({
      deliveryAddress: demo ? null : deliveryAddressView(address),
      complete: isCompleteDeliveryAddress(address),
      hasAdmin: address !== null,
      redacted: demo,
    });
  } catch (err) {
    log.error({ err, orgId }, "delivery address fetch failed");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});

admin.put("/organizations/:orgId/delivery-address", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  let locale = resolveUiLocale(c);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeAssociation") }, 403);
  }
  const orgId = c.req.param("orgId");
  if (!/^[0-9a-f-]{36}$/i.test(orgId)) {
    return c.json({ error: uiError(locale, "invalidOrgId") }, 400);
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJsonShort") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown } | null)?.locale);
  const parsed = parseDeliveryAddress(body);
  if (!parsed.ok) return c.json({ error: uiError(locale, parsed.error) }, 400);

  try {
    const result = await db.transaction((tx) => saveOrgDeliveryAddress(orgId, parsed.value, tx));
    if (!result) return c.json({ error: uiError(locale, "deliveryAddressNoAdmin") }, 409);
    void auditLog({
      userId: guard.session.userId,
      action: "admin.organization.delivery_address.updated",
      entityType: "organization",
      entityId: orgId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        fields: deliveryAddressChangedFields(result.previous, result.saved),
      },
    });
    return c.json({ ok: true, deliveryAddress: deliveryAddressView(result.saved) });
  } catch (err) {
    log.error({ err, orgId }, "delivery address update failed");
    return c.json({ error: uiError(locale, "couldNotSaveDeliveryAddress") }, 500);
  }
});

function parseReviewerUrls(raw: string): string[] {
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((u): u is string => typeof u === "string") : [];
  } catch {
    return [];
  }
}

admin.get("/feedback", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(resolveUiLocale(c), "demoNoAccess") }, 403);
  }

  const threads = await db
    .select()
    .from(reviewerThreads)
    .where(inArray(reviewerThreads.status, ["submitted", "done"]))
    .orderBy(desc(reviewerThreads.updatedAt));

  const threadIds = threads.map((t) => t.id);
  const userIds = [...new Set(threads.map((t) => t.userId))];
  const messages =
    threadIds.length === 0
      ? []
      : await db
          .select()
          .from(reviewerMessages)
          .where(inArray(reviewerMessages.threadId, threadIds))
          .orderBy(asc(reviewerMessages.createdAt));
  const authors =
    userIds.length === 0
      ? []
      : await db
          .select({
            id: users.id,
            email: users.email,
            contactName: users.contactName,
          })
          .from(users)
          .where(inArray(users.id, userIds));
  const authorById = new Map(authors.map((u) => [u.id, u]));
  const messagesByThread = new Map<string, typeof messages>();
  for (const m of messages) {
    const list = messagesByThread.get(m.threadId) ?? [];
    list.push(m);
    messagesByThread.set(m.threadId, list);
  }

  return c.json({
    threads: threads.map((t) => {
      const author = authorById.get(t.userId);
      return {
        id: t.id,
        title: t.title,
        status: t.status,
        cursorPrompt: t.cursorPrompt,
        updatedAt: t.updatedAt.toISOString(),
        fromName: author?.contactName || author?.email || "Feedback",
        messages: (messagesByThread.get(t.id) ?? []).map((m) => ({
          id: m.id,
          role: m.role,
          body: m.body,
          imageUrls: parseReviewerUrls(m.imageUrls),
        })),
      };
    }),
  });
});

admin.patch("/feedback", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(resolveUiLocale(c), "demoNoAccess") }, 403);
  }

  const body = (await c.req.json().catch(() => null)) as {
    id?: unknown;
    action?: unknown;
  } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return c.json({ error: "MISSING_ID" }, 400);
  if (body?.action !== "done" && body?.action !== "submitted") {
    return c.json({ error: "INVALID_ACTION" }, 400);
  }

  const updated = await db
    .update(reviewerThreads)
    .set({ status: body.action, updatedAt: new Date() })
    .where(
      and(
        eq(reviewerThreads.id, id),
        inArray(reviewerThreads.status, ["submitted", "done"])
      )
    )
    .returning({ id: reviewerThreads.id });
  if (updated.length === 0) return c.json({ error: "NOT_FOUND" }, 404);
  return c.json({ ok: true });
});

admin.get("/contact-messages", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(resolveUiLocale(c), "demoNoAccess") }, 403);
  }

  const rows = await db
    .select()
    .from(contactMessages)
    .orderBy(desc(contactMessages.createdAt))
    .limit(200);
  return c.json({
    messages: rows.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      subject: m.subject,
      message: m.message,
      locale: m.locale,
      emailed: m.emailed,
      handledAt: m.handledAt?.toISOString() ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
  });
});

admin.patch("/contact-messages", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(resolveUiLocale(c), "demoNoAccess") }, 403);
  }

  const body = (await c.req.json().catch(() => null)) as {
    id?: unknown;
    handled?: unknown;
  } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return c.json({ error: "MISSING_ID" }, 400);
  }
  if (typeof body?.handled !== "boolean") {
    return c.json({ error: "INVALID_ACTION" }, 400);
  }

  const updated = await db
    .update(contactMessages)
    .set({ handledAt: body.handled ? new Date() : null })
    .where(eq(contactMessages.id, id))
    .returning({ id: contactMessages.id });
  if (updated.length === 0) return c.json({ error: "NOT_FOUND" }, 404);
  return c.json({ ok: true });
});

// ── GET /traffic ─────────────────────────────────────────────────
// Live-vyn på /portal/trafik. Raderna är anonyma (se schema/traffic-events).
const TRAFFIC_HOURS = new Set([1, 24, 168]);

admin.get("/traffic", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);

  const hoursRaw = Number(c.req.query("hours"));
  const hours = TRAFFIC_HOURS.has(hoursRaw) ? hoursRaw : 24;
  const kindRaw = c.req.query("kind");
  const kind = kindRaw === "pages" ? "page" : kindRaw === "clicks" ? "click" : null;
  const q = (c.req.query("q") ?? "").trim().slice(0, 80);
  const path = (c.req.query("path") ?? "").trim().slice(0, 300);

  const since = new Date(Date.now() - hours * 60 * 60 * 1000);
  const inWindow = gte(trafficEvents.createdAt, since);
  const conds: SQL[] = [inWindow];
  if (kind) conds.push(eq(trafficEvents.kind, kind));
  if (path) conds.push(eq(trafficEvents.path, path));
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    conds.push(
      or(
        ilike(trafficEvents.path, pattern),
        ilike(trafficEvents.label, pattern),
        ilike(trafficEvents.href, pattern),
        ilike(trafficEvents.source, pattern)
      )!
    );
  }
  const where = and(...conds);

  const [rows, [totals], [recent], kindCounts, topPages] = await Promise.all([
    db
      .select()
      .from(trafficEvents)
      .where(where)
      .orderBy(desc(trafficEvents.createdAt))
      .limit(200),
    db.select({ n: sql<number>`count(*)::int` }).from(trafficEvents).where(where),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(trafficEvents)
      .where(gte(trafficEvents.createdAt, new Date(Date.now() - 5 * 60 * 1000))),
    db
      .select({ kind: trafficEvents.kind, n: sql<number>`count(*)::int` })
      .from(trafficEvents)
      .where(inWindow)
      .groupBy(trafficEvents.kind),
    db
      .select({ path: trafficEvents.path, n: sql<number>`count(*)::int` })
      .from(trafficEvents)
      .where(and(inWindow, eq(trafficEvents.kind, "page")))
      .groupBy(trafficEvents.path)
      .orderBy(desc(sql`count(*)`))
      .limit(8),
  ]);

  return c.json({
    rows: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      path: r.path,
      label: r.label,
      href: r.href,
      source: r.source,
      device: r.device,
      at: r.createdAt.toISOString(),
    })),
    total: totals?.n ?? 0,
    last5m: recent?.n ?? 0,
    pageViews: kindCounts.find((k) => k.kind === "page")?.n ?? 0,
    clicks: kindCounts.find((k) => k.kind === "click")?.n ?? 0,
    topPages: topPages.map((p) => ({ path: p.path, count: p.n })),
  });
});

// ── Frakt vid hemleverans ────────────────────────────────────────
//
// Avgiften och gränsen för fri frakt är priser mot kund. De sätts bara här,
// av en inloggad intern admin, och varje ändring hamnar i audit-loggen med
// värdet före och efter. Föreningar och kampanjer kan inte sätta frakt.

admin.get("/settings/shipping", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  try {
    const { settings, updatedAt } = await getShippingSettingsMeta();
    return c.json({ shipping: settings, updatedAt });
  } catch (err) {
    log.error({ err }, "shipping settings fetch failed");
    return c.json({ error: uiError(resolveUiLocale(c), "couldNotFetchData") }, 500);
  }
});

admin.put("/settings/shipping", async (c) => {
  const guard = await requireInternalAdmin(c);
  if (!guard.ok) return c.json({ error: guard.error }, guard.status);
  let locale = resolveUiLocale(c);
  if (isDemoSession(guard.session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeSettings") }, 403);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown } | null)?.locale);

  const parsed = ShippingSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: uiError(locale, "invalidShippingSettings") }, 400);
  }
  // En gräns för fri frakt utan avgift betyder ingenting, och ser i
  // efterhand ut som att hemleverans är öppen fast den inte är det.
  if (
    parsed.data.homeDeliveryFeeOre === null &&
    parsed.data.freeShippingThresholdOre !== null
  ) {
    return c.json({ error: uiError(locale, "shippingThresholdNeedsFee") }, 400);
  }

  try {
    const { previous, current } = await setShippingSettings(
      parsed.data,
      guard.session.userId
    );
    void auditLog({
      userId: guard.session.userId,
      action: "settings.shipping.updated",
      entityType: "platform_setting",
      entityId: null,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        key: "shipping",
        previous,
        current,
      },
    });
    return c.json({ ok: true, shipping: current });
  } catch (err) {
    log.error({ err }, "shipping settings update failed");
    return c.json({ error: uiError(locale, "couldNotSave") }, 500);
  }
});

// keep `lte`/`requireInternalAdmin`-helpers from being tree-shaken if
// future endpoints want them.
export const _unused = { lte };
