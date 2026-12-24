/**
 * Startsidan för intern admin — bara INTERNAL_ADMIN.
 *
 *   GET /v1/admin/today
 *
 * Allt som väntar på en människa, i grupper med antal, äldsta ålder och de
 * äldsta raderna. Bara läsning: varje rad länkar till sidan där saken löses,
 * och ingenting ändras härifrån.
 *
 * Demokonton får antal och ålder men inga rader. Raderna innehåller
 * föreningars, avsändares och anmälares namn och kontaktuppgifter, och det
 * seedade demokontot har ingen tvåfaktor.
 */

import { Hono } from "hono";
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { db } from "@roots/db";
import {
  campaigns,
  contactMessages,
  customerOrderRefunds,
  customerOrders,
  organizations,
  payouts,
  quotes,
  reviewerThreads,
  teams,
  users,
  waitlistSignups,
} from "@roots/db/schema";
import { isDemoSession } from "../lib/session";
import { requireSession } from "../lib/http-session";
import { childLogger } from "../lib/logger";
import { localizeDemoCampaignName } from "../lib/demo-i18n";
import { resolveUiLocale, uiError, type UiLocale } from "../lib/ui-locale";
import { stockholmDateIso } from "../lib/date";
import { goodsOreSql } from "../lib/order-money";
import { computeTeamSettlement, payoutReviewState } from "../lib/settlement/compute";
import { pendingOrgReviewWhere } from "../lib/org-approval";
import { shortOrderId } from "../lib/warehouse/picklist";
import {
  INTEREST_INCOMPLETE_WINDOW_MS,
  REFUND_STUCK_MS,
  TODAY_ITEM_LIMIT,
  UNPAID_CHECK_AFTER_MS,
  WAREHOUSE_STALE_MS,
  buildTodayGroup,
  buildTodayResponse,
  dayAfter,
  type TodayGroup,
  type TodayGroupKey,
  type TodayRow,
} from "../lib/today";

const log = childLogger("today");

export const todayAdmin = new Hono();

/** Hela gruppens antal, räknat före LIMIT. */
const groupTotal = () => sql<number>`count(*) over()`.mapWith(Number);

// Samma urval som lagervyn (routes/warehouse.ts), så att antalen här är
// desamma som på flikarna i /portal/kundordrar.
const OPEN_STATUSES: Array<"PAID" | "CONFIRMED"> = ["PAID", "CONFIRMED"];
const inWarehouseQueue = and(
  inArray(customerOrders.status, OPEN_STATUSES),
  isNull(customerOrders.sentToWarehouseAt)
);
const atWarehouse = and(
  inArray(customerOrders.status, OPEN_STATUSES),
  isNotNull(customerOrders.sentToWarehouseAt)
);
const paidMoment = sql`COALESCE(${customerOrders.paidAt}, ${customerOrders.createdAt})`;

const orgLabel = (org: { name: string | null; displayName: string | null }) =>
  org.displayName || org.name || "";

const join = (...parts: Array<string | null | undefined>) =>
  parts.filter((p): p is string => !!p).join(" · ") || null;

/** Kortordrar med förening, kampanj och varuvärde, äldst först. */
async function loadOrders(where: SQL | undefined, orderBy: SQL) {
  return db
    .select({
      id: customerOrders.id,
      orgName: organizations.name,
      orgDisplayName: organizations.displayName,
      campaignName: campaigns.name,
      paidAt: customerOrders.paidAt,
      createdAt: customerOrders.createdAt,
      sentToWarehouseAt: customerOrders.sentToWarehouseAt,
      reconciledAt: customerOrders.reconciledAt,
      reconcileStatus: customerOrders.reconcileStatus,
      goodsOre: sql<number>`${goodsOreSql}`.mapWith(Number),
      total: groupTotal(),
    })
    .from(customerOrders)
    .leftJoin(organizations, eq(customerOrders.orgId, organizations.id))
    .leftJoin(campaigns, eq(customerOrders.campaignId, campaigns.id))
    .where(where)
    .orderBy(orderBy)
    .limit(TODAY_ITEM_LIMIT);
}

type OrderRow = Awaited<ReturnType<typeof loadOrders>>[number];

function orderToRow(
  o: OrderRow,
  locale: UiLocale,
  at: Date,
  code: string | null = null
): TodayRow {
  return {
    id: o.id,
    title: orgLabel({ name: o.orgName, displayName: o.orgDisplayName }),
    detail: join(localizeDemoCampaignName(locale, o.campaignName), `#${shortOrderId(o.id)}`),
    code,
    amountOre: o.goodsOre,
    at,
    total: o.total,
  };
}

async function orgReview(): Promise<TodayRow[]> {
  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      orgNumber: organizations.orgNumber,
      sportType: organizations.sportType,
      createdAt: organizations.createdAt,
      total: groupTotal(),
    })
    .from(organizations)
    // Samma urval som /v1/admin/organizations/pending och /portal/granskning.
    .where(pendingOrgReviewWhere)
    .orderBy(asc(organizations.createdAt))
    .limit(TODAY_ITEM_LIMIT);
  // Raden leder till föreningens kort i granskningen. Där syns varningarna
  // (dubbletter, kontrollsiffra, bankuppgifter) som ett godkännande kräver.
  return rows.map((r) => ({
    id: r.id,
    title: r.name,
    detail: join(r.orgNumber, r.sportType),
    at: r.createdAt,
    href: `/portal/granskning#org-${r.id}`,
    total: r.total,
  }));
}

async function warehouseQueue(locale: UiLocale): Promise<TodayRow[]> {
  const rows = await loadOrders(inWarehouseQueue, asc(paidMoment));
  return rows.map((o) => orderToRow(o, locale, o.paidAt ?? o.createdAt, o.reconcileStatus));
}

async function warehouseStale(now: Date, locale: UiLocale): Promise<TodayRow[]> {
  const cutoff = new Date(now.getTime() - WAREHOUSE_STALE_MS);
  const rows = await loadOrders(
    and(atWarehouse, lt(customerOrders.sentToWarehouseAt, cutoff)),
    asc(customerOrders.sentToWarehouseAt)
  );
  return rows.map((o) => orderToRow(o, locale, o.sentToWarehouseAt ?? o.createdAt));
}

/**
 * Avvikelser bland ordrarna som väntar på lagret. En order som redan gått
 * till lagret, eller som inte längre är betald, är inte längre en fråga här.
 */
async function reconcileIssues(locale: UiLocale): Promise<TodayRow[]> {
  const rows = await loadOrders(
    and(
      inWarehouseQueue,
      isNotNull(customerOrders.reconcileStatus),
      ne(customerOrders.reconcileStatus, "OK")
    ),
    asc(customerOrders.reconciledAt)
  );
  return rows.map((o) =>
    orderToRow(o, locale, o.reconciledAt ?? o.paidAt ?? o.createdAt, o.reconcileStatus)
  );
}

/**
 * Kortordrar som fortfarande är obetalda när betalsidan stängt. De flesta
 * är övergivna köp, men utan webhook kan en betald order ligga kvar här.
 */
async function unpaidCheckStripe(now: Date, locale: UiLocale): Promise<TodayRow[]> {
  const cutoff = new Date(now.getTime() - UNPAID_CHECK_AFTER_MS);
  const rows = await loadOrders(
    and(
      eq(customerOrders.status, "PENDING"),
      eq(customerOrders.paymentMethod, "STRIPE"),
      isNotNull(customerOrders.stripeCheckoutSessionId),
      lt(customerOrders.createdAt, cutoff)
    ),
    asc(customerOrders.createdAt)
  );
  return rows.map((o) => orderToRow(o, locale, o.createdAt));
}

async function stuckRefunds(now: Date, locale: UiLocale): Promise<TodayRow[]> {
  const cutoff = new Date(now.getTime() - REFUND_STUCK_MS);
  const rows = await db
    .select({
      id: customerOrderRefunds.id,
      orderId: customerOrderRefunds.orderId,
      amountOre: customerOrderRefunds.amountOre,
      createdAt: customerOrderRefunds.createdAt,
      orgName: organizations.name,
      orgDisplayName: organizations.displayName,
      campaignName: campaigns.name,
      total: groupTotal(),
    })
    .from(customerOrderRefunds)
    .innerJoin(customerOrders, eq(customerOrderRefunds.orderId, customerOrders.id))
    .leftJoin(organizations, eq(customerOrders.orgId, organizations.id))
    .leftJoin(campaigns, eq(customerOrders.campaignId, campaigns.id))
    .where(
      and(
        eq(customerOrderRefunds.status, "PENDING"),
        // Räknat från senaste anropet till Stripe, som i routes/refunds.ts.
        or(
          lt(customerOrderRefunds.lastAttemptAt, cutoff),
          and(
            isNull(customerOrderRefunds.lastAttemptAt),
            lt(customerOrderRefunds.createdAt, cutoff)
          )
        )
      )
    )
    .orderBy(asc(customerOrderRefunds.createdAt))
    .limit(TODAY_ITEM_LIMIT);
  return rows.map((r) => ({
    id: r.id,
    title: orgLabel({ name: r.orgName, displayName: r.orgDisplayName }),
    detail: join(localizeDemoCampaignName(locale, r.campaignName), `#${shortOrderId(r.orderId)}`),
    amountOre: r.amountOre,
    at: r.createdAt,
    total: r.total,
  }));
}

async function loadPayouts(where: SQL | undefined, orderBy: SQL) {
  return db
    .select({
      id: payouts.id,
      campaignId: payouts.campaignId,
      teamId: payouts.teamId,
      status: payouts.status,
      teamShareOre: payouts.teamShareOre,
      createdAt: payouts.createdAt,
      reviewRequiredAt: payouts.reviewRequiredAt,
      reviewResolvedAt: payouts.reviewResolvedAt,
      reviewResolvedTeamShareOre: payouts.reviewResolvedTeamShareOre,
      orgName: organizations.name,
      orgDisplayName: organizations.displayName,
      campaignName: campaigns.name,
      teamName: teams.name,
      total: groupTotal(),
    })
    .from(payouts)
    .leftJoin(organizations, eq(payouts.orgId, organizations.id))
    .leftJoin(campaigns, eq(payouts.campaignId, campaigns.id))
    .leftJoin(teams, eq(payouts.teamId, teams.id))
    .where(where)
    .orderBy(orderBy)
    .limit(TODAY_ITEM_LIMIT);
}

type PayoutRow = Awaited<ReturnType<typeof loadPayouts>>[number];

function payoutToRow(p: PayoutRow, locale: UiLocale, at: Date): TodayRow {
  return {
    id: p.id,
    title: orgLabel({ name: p.orgName, displayName: p.orgDisplayName }),
    detail: join(localizeDemoCampaignName(locale, p.campaignName), p.teamName),
    code: p.status,
    // Beloppet som står på utbetalningen, samma som /portal/utbetalningar visar.
    amountOre: p.teamShareOre,
    at,
    total: p.total,
  };
}

/**
 * "Att betala" på /portal/utbetalningar: allt som inte är betalt. En
 * utbetalning på noll kronor (allt återbetalt) väntar inte på någon.
 */
async function payoutsPending(locale: UiLocale): Promise<TodayRow[]> {
  const rows = await loadPayouts(
    and(ne(payouts.status, "PAID"), gt(payouts.teamShareOre, 0)),
    asc(payouts.createdAt)
  );
  return rows.map((p) => payoutToRow(p, locale, p.createdAt));
}

/** Samma villkor som `payoutReviewState().needsReview` i settlement/compute.ts. */
async function payoutsFlagged(locale: UiLocale): Promise<TodayRow[]> {
  const rows = await loadPayouts(
    and(
      isNotNull(payouts.reviewRequiredAt),
      or(
        isNull(payouts.reviewResolvedAt),
        lt(payouts.reviewResolvedAt, payouts.reviewRequiredAt)
      )
    ),
    asc(payouts.reviewRequiredAt)
  );
  // Beloppet är det som återstår att reglera, och koden säger åt vilket håll.
  return Promise.all(
    rows.map(async (p) => {
      const review = payoutReviewState(p, await computeTeamSettlement(db, p.campaignId, p.teamId));
      const row = payoutToRow(p, locale, p.reviewRequiredAt ?? p.createdAt);
      if (review.outstandingOre > 0) {
        return { ...row, code: "OVERPAID", amountOre: review.outstandingOre };
      }
      if (review.outstandingUnderpaidOre > 0) {
        return { ...row, code: "UNDERPAID", amountOre: review.outstandingUnderpaidOre };
      }
      return { ...row, code: "BALANCED", amountOre: null };
    })
  );
}

/**
 * Kampanjer där föreningen inte gjort klart: aktiva fast slutdatumet
 * passerat, eller avslutade utan att avräkningen startats. Utan avräkning
 * blir det ingen utbetalning. Intern admin kan göra båda stegen på
 * /portal/utbetalningar.
 */
async function campaignsOverdue(now: Date, locale: UiLocale): Promise<TodayRow[]> {
  const rows = await db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      endDate: campaigns.endDate,
      orgName: organizations.name,
      orgDisplayName: organizations.displayName,
      total: groupTotal(),
    })
    .from(campaigns)
    .leftJoin(organizations, eq(campaigns.orgId, organizations.id))
    .where(
      or(
        eq(campaigns.status, "ENDED"),
        and(eq(campaigns.status, "ACTIVE"), lt(campaigns.endDate, stockholmDateIso(now)))
      )
    )
    .orderBy(asc(campaigns.endDate))
    .limit(TODAY_ITEM_LIMIT);
  return rows.map((r) => ({
    id: r.id,
    title: localizeDemoCampaignName(locale, r.name),
    detail: orgLabel({ name: r.orgName, displayName: r.orgDisplayName }) || null,
    code: r.endDate,
    at: dayAfter(r.endDate),
    total: r.total,
  }));
}

/** Kontaktmeddelanden som inte markerats som hanterade på /portal/feedback. */
async function openContactMessages(): Promise<TodayRow[]> {
  const rows = await db
    .select({
      id: contactMessages.id,
      subject: contactMessages.subject,
      name: contactMessages.name,
      createdAt: contactMessages.createdAt,
      total: groupTotal(),
    })
    .from(contactMessages)
    .where(isNull(contactMessages.handledAt))
    .orderBy(asc(contactMessages.createdAt))
    .limit(TODAY_ITEM_LIMIT);
  return rows.map((r) => ({
    id: r.id,
    title: r.subject,
    detail: r.name,
    at: r.createdAt,
    total: r.total,
  }));
}

/** Inskickad feedback som inte markerats som klar ("Ny" på /portal/feedback). */
async function newFeedback(): Promise<TodayRow[]> {
  const rows = await db
    .select({
      id: reviewerThreads.id,
      title: reviewerThreads.title,
      updatedAt: reviewerThreads.updatedAt,
      authorName: users.contactName,
      total: groupTotal(),
    })
    .from(reviewerThreads)
    .leftJoin(users, eq(reviewerThreads.userId, users.id))
    .where(eq(reviewerThreads.status, "submitted"))
    .orderBy(asc(reviewerThreads.updatedAt))
    .limit(TODAY_ITEM_LIMIT);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    detail: r.authorName,
    at: r.updatedAt,
    total: r.total,
  }));
}

/**
 * Webbleads från intresseanmälan (steg 2) som ingen säljare har och som
 * ingen skrivit offert till. Samma LEAD-steg som pipelinen visar.
 */
async function interestLeads(): Promise<TodayRow[]> {
  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      createdAt: organizations.createdAt,
      total: groupTotal(),
    })
    .from(organizations)
    .where(
      and(
        eq(organizations.crmStatus, "LEAD"),
        eq(organizations.leadSource, "WEB"),
        isNull(organizations.assignedAsmUserId),
        sql`NOT EXISTS (SELECT 1 FROM ${quotes} WHERE ${quotes.orgId} = ${organizations.id})`
      )
    )
    .orderBy(asc(organizations.createdAt))
    .limit(TODAY_ITEM_LIMIT);
  return rows.map((r) => ({
    id: r.id,
    title: r.name,
    at: r.createdAt,
    total: r.total,
    href: `/portal/pipeline?lead=${r.id}`,
  }));
}

/**
 * Intresseanmälningar som lämnade telefonnummer i steg 1 men aldrig
 * kompletterade med förening, och därför aldrig blev en lead. Mobilnumret
 * sätts bara av intresseformuläret, inte av den äldre e-postlistan.
 */
async function interestIncomplete(now: Date): Promise<TodayRow[]> {
  const since = new Date(now.getTime() - INTEREST_INCOMPLETE_WINDOW_MS);
  const rows = await db
    .select({
      id: waitlistSignups.id,
      name: waitlistSignups.name,
      email: waitlistSignups.email,
      phone: waitlistSignups.phone,
      customerType: waitlistSignups.customerType,
      createdAt: waitlistSignups.createdAt,
      total: groupTotal(),
    })
    .from(waitlistSignups)
    .where(
      and(
        isNotNull(waitlistSignups.phone),
        isNull(waitlistSignups.organizationId),
        gte(waitlistSignups.createdAt, since)
      )
    )
    .orderBy(asc(waitlistSignups.createdAt))
    .limit(TODAY_ITEM_LIMIT);
  return rows.map((r) => ({
    id: r.id,
    title: r.name || r.email,
    detail: r.phone,
    code: r.customerType,
    at: r.createdAt,
    href: r.phone ? `tel:${r.phone.replace(/[^\d+]/g, "")}` : null,
    total: r.total,
  }));
}

todayAdmin.get("/today", async (c) => {
  const locale = resolveUiLocale(c);
  const session = await requireSession(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  const demo = isDemoSession(session);
  const now = new Date();

  const sources: Array<[TodayGroupKey, string | null, () => Promise<TodayRow[]>]> = [
    ["stuckRefunds", "/portal/kundordrar", () => stuckRefunds(now, locale)],
    ["reconcileIssues", "/portal/kundordrar", () => reconcileIssues(locale)],
    ["unpaidCheckStripe", "/portal/kundordrar", () => unpaidCheckStripe(now, locale)],
    ["payoutsFlagged", "/portal/utbetalningar", () => payoutsFlagged(locale)],
    ["warehouseStale", "/portal/kundordrar", () => warehouseStale(now, locale)],
    ["warehouseQueue", "/portal/kundordrar", () => warehouseQueue(locale)],
    ["orgReview", "/portal/granskning", orgReview],
    ["payoutsPending", "/portal/utbetalningar", () => payoutsPending(locale)],
    ["campaignsOverdue", "/portal/utbetalningar", () => campaignsOverdue(now, locale)],
    ["contactMessages", "/portal/feedback", openContactMessages],
    ["feedback", "/portal/feedback", newFeedback],
    ["interestLeads", "/portal/pipeline", interestLeads],
    // Ingen vy i portalen: raden ringer upp anmälaren.
    ["interestIncomplete", null, () => interestIncomplete(now)],
  ];

  try {
    const groups: TodayGroup[] = await Promise.all(
      sources.map(async ([key, href, load]) =>
        buildTodayGroup(key, href, await load(), { now, demo })
      )
    );
    c.header("Cache-Control", "no-store");
    return c.json(buildTodayResponse(groups, { now, demo }));
  } catch (err) {
    log.error({ err }, "today overview failed");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});
