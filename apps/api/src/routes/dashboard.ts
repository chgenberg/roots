import { Hono } from "hono";
import { eq, and, sql, inArray, gte, desc, getTableColumns } from "drizzle-orm";
import { db } from "@roots/db";
import {
  campaigns,
  teams,
  sellers,
  users,
  customerOrders,
  customerOrderLines,
  customerOrderRefunds,
  teamGoals,
  products,
  payouts,
} from "@roots/db/schema";
import {
  BUNDLE_SLUGS,
  LOCKED_MARGIN_PERCENT,
  REVENUE_ORDER_STATUSES,
  countsAsRevenue,
  goodsNetOre,
  normalizeName,
} from "@roots/contracts";
import { isDemoSession } from "../lib/session";
import { requireSession } from "../lib/http-session";
import { getAchievedMilestones, getNextMilestone, getSellerGrade } from "../lib/milestones";
import { isOrgApprovedForPublicSales } from "../lib/org-approval";
import { getShippingSettings } from "../lib/platform-settings";
import {
  shopOrderAvailability,
  type CampaignSalesFields,
} from "../lib/shop-availability";
import { childLogger } from "../lib/logger";
import { stockholmDateIso } from "../lib/date";
import { goodsSumSql } from "../lib/order-money";
import { listedOrderSql } from "../lib/order-visibility";
import { packagesByTeam } from "../lib/packages-by-team";
import { sellerAccountClosed } from "../lib/seller-account";
import { beginPayoutAdjustment, teamShareSumSql } from "../lib/settlement/compute";
import { fulfillmentPatch, fulfillmentRefusal } from "../lib/fulfillment";
import { auditLog, requestContext } from "../lib/audit";
import {
  guardianApprovalState,
  guardianInputError,
  isGuardianApprovalPending,
  isNewGuardianEmail,
  resendGuardianApproval,
  sellerGuardianStatus,
} from "../lib/guardian-approval";
import {
  guardianAddressChangeRateLimit,
  guardianApprovalResendRateLimit,
} from "../lib/rate-limit";
import { localizeStored } from "../lib/stored-text";
import { resolveUiLocale, uiError } from "../lib/ui-locale";
import { localizedProductName } from "../lib/product-i18n";
import {
  localizeDemoCampaignFields,
  localizeDemoTeamName,
} from "../lib/demo-i18n";

const log = childLogger("dashboard");

/**
 * Var en kortorder befinner sig i förhållande till pengarna. Avbokning,
 * leveransmarkering och knapparna i orderdialogen utgår från samma svar.
 */
/**
 * Stripes betalsida lever i två timmar (se `expires_at` i stripe.ts). Efter
 * tre har den säkert löpt ut och kan inte längre betalas.
 */
const CHECKOUT_SESSION_GONE_MS = 3 * 60 * 60 * 1000;

function cardOrderState(order: {
  paymentMethod: string;
  stripeCheckoutSessionId: string | null;
  status: string;
  sentToWarehouseAt: Date | null;
  createdAt: Date;
}) {
  const isCard = order.paymentMethod === "STRIPE" || order.paymentMethod === "KLARNA";
  const hasStripePayment = order.paymentMethod === "STRIPE" && !!order.stripeCheckoutSessionId;
  return {
    isCard,
    hasStripePayment,
    /**
     * Betalsidan hos Stripe kan fortfarande vara öppen, eller är på väg att
     * skapas (DRAFT, innan ordern fått sitt sessions-id).
     */
    awaitingPayment:
      order.paymentMethod === "STRIPE" &&
      (order.status === "PENDING" || order.status === "DRAFT") &&
      Date.now() - order.createdAt.getTime() < CHECKOUT_SESSION_GONE_MS,
    paid: isCard && countsAsRevenue(order.status),
    /** Betald hos Stripe men ännu inte lämnad till lagret av Roots. */
    awaitingWarehouse:
      hasStripePayment &&
      !order.sentToWarehouseAt &&
      (order.status === "PAID" || order.status === "CONFIRMED"),
  };
}

export const dashboard = new Hono();

type SalesState = "AWAITING_APPROVAL" | "NOT_STARTED" | "OPEN" | "ENDED";

/**
 * Läget för försäljningen, för raden överst hos lagledaren och säljaren.
 * Byggt på butikens egna spärrar, så att raden och butiken aldrig säger
 * olika saker. `state` är null när det inte finns något att säga (ingen
 * kampanj, eller butiken stängd av ett skäl som Roots själv rättar).
 */
async function salesStatus(
  campaign: (CampaignSalesFields & { id: string }) | null | undefined,
  team: { id: string; orgId: string } | null | undefined
): Promise<{ state: SalesState | null; startDate: string | null; payoutPaid: boolean }> {
  if (!campaign || !team) return { state: null, startDate: null, payoutPaid: false };
  const orgApproved = await isOrgApprovedForPublicSales(team.orgId);
  const { reason } = shopOrderAvailability({
    campaign,
    orgApproved,
    shipping: await getShippingSettings(),
    today: stockholmDateIso(),
  });
  let state: SalesState | null;
  switch (reason) {
    case null:
      state = "OPEN";
      break;
    case "CAMPAIGN_ENDED":
    case "AFTER_SALES_PERIOD":
      state = "ENDED";
      break;
    case "ORG_NOT_APPROVED":
      state = "AWAITING_APPROVAL";
      break;
    case "CAMPAIGN_NOT_STARTED":
      state = orgApproved ? "NOT_STARTED" : "AWAITING_APPROVAL";
      break;
    case "BEFORE_SALES_PERIOD":
      state = "NOT_STARTED";
      break;
    default:
      state = null;
  }
  const [paid] = await db
    .select({ id: payouts.id })
    .from(payouts)
    .where(
      and(
        eq(payouts.teamId, team.id),
        eq(payouts.campaignId, campaign.id),
        eq(payouts.status, "PAID")
      )
    )
    .limit(1);
  return {
    state,
    startDate: reason === "BEFORE_SALES_PERIOD" ? campaign.startDate : null,
    payoutPaid: Boolean(paid),
  };
}

/**
 * Får den inloggade användaren bekräfta den här manuella ordern?
 *
 * Samma villkor som POST /orders/:orderId/verify faktiskt tillämpar. Vi
 * svarar på frågan i orderlistan i stället för att låta varje vy räkna ut
 * den själv: en vy som gissar fel visar antingen en knapp som ger 403,
 * eller ingen knapp åt någon som hade fått bekräfta.
 *
 * Den viktigaste raden är den sista. Den som registrerat ordern får inte
 * godkänna den — annars är kontrollen meningslös för precis det scenario
 * den finns till för.
 */
function canVerifyManualOrder(
  session: { userId: string; role: string; orgId: string | null },
  order: { isManual: boolean; orgId: string; placedByUserId: string | null },
  team: { leaderId: string | null }
): boolean {
  if (!order.isManual) return false;
  const inScope =
    session.role === "INTERNAL_ADMIN" ||
    (session.role === "ASSOCIATION_ADMIN" && session.orgId === order.orgId) ||
    (session.role === "TEAM_LEADER" && team.leaderId === session.userId);
  if (!inScope) return false;
  return order.placedByUserId !== session.userId;
}

/* ───────────────────────── Statistik / grafer ─────────────────────────
 * Tidsserie-data för dashboard-graferna. Alla aggregat räknar samma
 * betalda ordrar som KPI:erna och avräkningen — även ordrar utanför
 * säljperioden — så graferna och siffrorna alltid stämmer överens. Endpoints returnerar
 * självständig data så varje statistik-sida klarar sig med ETT anrop.
 * ------------------------------------------------------------------- */

const STATS_WINDOW_DAYS = 90;
// REVENUE_ORDER_STATUSES i stället för bara "PAID": leveransstatus skriver
// över betalstatus i samma kolumn, så ett `= 'PAID'` tappade varje order
// som hunnit markeras som skickad eller levererad. Grafer och KPI:er visade
// då mindre än laget faktiskt sålt.
const PAID_IN_STATS = inArray(customerOrders.status, REVENUE_ORDER_STATUSES);

/**
 * Antal sålda paket (Basic, Premium, Exclusive) i betalda ordrar. En order
 * kan innehålla flera paket eller bara lösa flaskor, så antalet ordrar säger
 * inte hur många paket som sålts. Delmålen "5 paket sålda" räknar härifrån.
 */
async function packagesSold(scope: ReturnType<typeof and> | undefined): Promise<number> {
  const [row] = await db
    .select({ qty: sql<number>`COALESCE(SUM(${customerOrderLines.qty}), 0)` })
    .from(customerOrderLines)
    .innerJoin(customerOrders, eq(customerOrderLines.orderId, customerOrders.id))
    .innerJoin(products, eq(customerOrderLines.productId, products.id))
    .where(and(scope, PAID_IN_STATS, inArray(products.slug, [...BUNDLE_SLUGS])));
  return Number(row?.qty ?? 0);
}

/**
 * Ordertiden i svensk tid. Kolumnen lagrar UTC utan tidszon, så ett köp strax
 * efter midnatt hade annars räknats på gårdagen.
 */
const createdAtStockholm = sql`((${customerOrders.createdAt} AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Stockholm')`;

/** Vårdnadshavaren sa nej: laget och föreningen får inget om barnet. */
function guardianDeclined(s: {
  userRole: string;
  guardianEmail: string | null;
  guardianConsentAt: Date | null;
  status: string;
  deletedAt: Date | null;
  scheduledDeletionAt: Date | null;
}): boolean {
  return (
    sellerAccountClosed(s) &&
    isGuardianApprovalPending({
      role: s.userRole,
      guardianEmail: s.guardianEmail,
      guardianConsentAt: s.guardianConsentAt,
    })
  );
}

/** Ett raderat konto visas bara så länge dess beställningar finns i listorna. */
const deletedWithoutOrders = (s: { deletedAt: Date | null }, hasOrders: boolean) =>
  !!s.deletedAt && !hasOrders;

/** Lagets eget mål för kampanjen, om föreningen har satt ett. */
async function teamGoalFor(teamId: string, campaignId: string) {
  const [goal] = await db
    .select({ goalType: teamGoals.goalType, goalValue: teamGoals.goalValue })
    .from(teamGoals)
    .where(and(eq(teamGoals.teamId, teamId), eq(teamGoals.campaignId, campaignId)))
    .limit(1);
  return goal && goal.goalValue > 0 ? goal : null;
}

/** Tidigaste datum vi tar med i tidsserien. */
function statsSince(): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - STATS_WINDOW_DAYS);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/** Daglig försäljning (öre) + antal ordrar för ett godtyckligt scope. */
async function dailySeries(scope: ReturnType<typeof and> | undefined) {
  const rows = await db
    .select({
      day: sql<string>`to_char(${createdAtStockholm}, 'YYYY-MM-DD')`,
      salesOre: goodsSumSql,
      orders: sql<number>`COUNT(*)`,
    })
    .from(customerOrders)
    .where(and(scope, PAID_IN_STATS, gte(customerOrders.createdAt, statsSince())))
    .groupBy(sql`to_char(${createdAtStockholm}, 'YYYY-MM-DD')`)
    .orderBy(sql`to_char(${createdAtStockholm}, 'YYYY-MM-DD')`);
  return rows.map((r) => ({
    day: r.day,
    salesOre: Number(r.salesOre),
    orders: Number(r.orders),
  }));
}

/** Försäljning per betalmetod (Swish/Stripe/Kort/Kontant) för ett scope. */
async function paymentSeries(scope: ReturnType<typeof and> | undefined) {
  const methodExpr = sql<string>`LOWER(COALESCE(NULLIF(${customerOrders.selectedPaymentMethod}, ''), ${customerOrders.paymentMethod}::text, 'unknown'))`;  const rows = await db
    .select({
      method: methodExpr,
      salesOre: goodsSumSql,
      count: sql<number>`COUNT(*)`,
    })
    .from(customerOrders)
    .where(and(scope, PAID_IN_STATS))
    .groupBy(methodExpr)
    .orderBy(sql`${goodsSumSql} DESC`);
  return rows.map((r) => ({
    method: r.method,
    salesOre: Number(r.salesOre),
    count: Number(r.count),
  }));
}

/** Försäljning per veckodag (0=söndag … 6=lördag). */
async function weekdaySeries(
  scope: ReturnType<typeof and> | undefined,
  locale: "sv" | "en" = "sv"
) {
  const dowExpr = sql<number>`EXTRACT(DOW FROM ${createdAtStockholm})`;
  const rows = await db
    .select({
      dow: dowExpr,
      salesOre: goodsSumSql,
      orders: sql<number>`COUNT(*)`,
    })
    .from(customerOrders)
    .where(and(scope, PAID_IN_STATS, gte(customerOrders.createdAt, statsSince())))
    .groupBy(dowExpr);
  const byDow = new Map(rows.map((r) => [Number(r.dow), Number(r.salesOre)]));
  // Returnera må–sö (Mon–Sun) in calendar order.
  const order = [1, 2, 3, 4, 5, 6, 0];
  const labels =
    locale === "en"
      ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
      : ["Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"];
  return order.map((dow, i) => ({
    label: labels[i],
    salesOre: byDow.get(dow) ?? 0,
  }));
}

dashboard.get("/association", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);

  if (
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }

  const orgId = session.orgId;

  try {
    const campaignList = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.orgId, orgId));

    const teamList = await db
      .select()
      .from(teams)
      .where(eq(teams.orgId, orgId));

    const sellerList = (
      await db
        .select({
          id: sellers.id,
          displayName: sellers.displayName,
          teamId: sellers.teamId,
          shopSlug: sellers.shopSlug,
          userRole: users.role,
          guardianEmail: users.guardianEmail,
          guardianConsentAt: users.guardianConsentAt,
          scheduledDeletionAt: users.scheduledDeletionAt,
          deletedAt: users.deletedAt,
          status: sellers.status,
          hasOrders: sql<boolean>`exists (select 1 from ${customerOrders} where ${customerOrders.sellerId} = ${sellers.id} and ${listedOrderSql})`,
        })
        .from(sellers)
        .innerJoin(teams, eq(sellers.teamId, teams.id))
        .innerJoin(users, eq(sellers.userId, users.id))
        .where(eq(teams.orgId, orgId))
    ).filter((s) => !guardianDeclined(s) && !deletedWithoutOrders(s, s.hasOrders)).map(({ userRole, guardianEmail, guardianConsentAt, scheduledDeletionAt, deletedAt, status, hasOrders: _hasOrders, ...s }) => ({
      ...s,
      displayName: localizeStored(locale, s.displayName),
      accountClosed: sellerAccountClosed({ status, deletedAt, scheduledDeletionAt }),
      guardianApproval: guardianApprovalState({
        role: userRole,
        guardianEmail,
        guardianConsentAt,
        scheduledDeletionAt,
      }),
    }));

    const salesByTeam = await db
      .select({
        teamId: customerOrders.teamId,
        total: goodsSumSql,
        count: sql<number>`COUNT(*)`,
      })
      .from(customerOrders)
      .where(
        and(
          eq(customerOrders.orgId, orgId),
          // Samma urval som avräkningen: alla betalda ordrar, även
          // webbshopsordrar utanför säljperioden.
          inArray(customerOrders.status, REVENUE_ORDER_STATUSES)
        )
      )
      .groupBy(customerOrders.teamId);

    const totalSales = salesByTeam.reduce((s, r) => s + Number(r.total), 0);
    const totalOrders = salesByTeam.reduce((s, r) => s + Number(r.count), 0);

    const goals = await db
      .select()
      .from(teamGoals)
      .innerJoin(teams, eq(teamGoals.teamId, teams.id))
      .where(eq(teams.orgId, orgId));

    const recentOrders = await db
      .select()
      .from(customerOrders)
      .where(and(eq(customerOrders.orgId, orgId), listedOrderSql))
      .orderBy(desc(customerOrders.createdAt))
      .limit(10);

    return c.json({
      campaigns: campaignList.map((camp) => {
        const demo = localizeDemoCampaignFields(locale, camp);
        return {
          ...camp,
          name: demo.name,
          description: demo.description,
          story: demo.story,
          marginPercent: LOCKED_MARGIN_PERCENT,
        };
      }),
      teams: teamList.map((t) => {
        const sales = salesByTeam.find((s) => s.teamId === t.id);
        const goal = goals.find((g) => g.team_goals.teamId === t.id);
        return {
          id: t.id,
          name: localizeDemoTeamName(locale, t.name),
          // Räkna säljarna vi faktiskt hämtat i stället för att lita på
          // `teams.memberCount`. Den kolumnen ökas vid registrering men
          // minskas aldrig, så den drev iväg: dashboarden visade "Säljare 3"
          // i KPI:n (riktiga rader) och "5 säljare" på lagraden (räknaren).
          memberCount: sellerList.filter((s) => s.teamId === t.id && !s.accountClosed).length,
          leaderId: t.leaderId,
          totalSalesOre: Number(sales?.total || 0),
          orderCount: Number(sales?.count || 0),
          goalValue: goal?.team_goals.goalValue || 0,
          // P2.11 (audit 2026-05-26): tidigare läckte vi seller-
          // invite-token rakt i dashboard-payloaden för alla
          // ASSOCIATION_ADMIN-sessioner. En komprometterad admin-
          // cookie räckte för att skörda alla teams seller-tokens
          // och spam-registrera fake sellers. Skicka bara en
          // boolean — token rotateras/hämtas via dedikerad endpoint.
          hasInviteToken: Boolean(t.inviteToken),
        };
      }),
      sellers: sellerList,
      stats: { totalSalesOre: totalSales, totalOrders },
      orders: recentOrders.map((o) => ({
        id: o.id,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        totalOre: o.totalOre,
        shippingOre: o.shippingOre,
        refundedOre: o.refundedOre,
        goodsOre: goodsNetOre(o),
        status: o.status,
        paymentMethod: o.paymentMethod,
        selectedPaymentMethod: o.selectedPaymentMethod,
        deliveryType: o.deliveryType,
        sellerId: o.sellerId,
        isManual: o.isManual,
        countsTowardStats: o.countsTowardStats,
        createdAt: o.createdAt,
        verifiedAt: o.verifiedAt,
      })),
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch association dashboard");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});

// Sprint E12: ASSOCIATION_ADMIN sets per-team goals from /forening/mal.
// Reuses the existing `team_goals` table (unique on team_id+campaign_id)
// instead of adding a column to `teams`, so the data model stays aligned
// with the tRPC `campaigns.setGoal` path that already exists.
dashboard.patch("/association/team-goals", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  // P3.29 (audit 2026-05-26): demo-konton ska inte muta:a DB.
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeTeamGoals") }, 403);
  }

  type Body = {
    teamId?: string;
    campaignId?: string;
    goalValue?: number;
    goalType?: "AMOUNT" | "PACKAGES";
  };
  let body: Body;
  try {
    body = await c.req.json<Body>();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  const teamId = (body.teamId ?? "").trim();
  const campaignId = (body.campaignId ?? "").trim();
  const goalValue = Number(body.goalValue);
  const goalType = body.goalType === "PACKAGES" ? "PACKAGES" : "AMOUNT";
  if (!teamId || !campaignId) {
    return c.json({ error: uiError(locale, "teamIdAndCampaignIdRequired") }, 400);
  }
  if (!Number.isFinite(goalValue) || goalValue < 0) {
    return c.json({ error: uiError(locale, "goalValuePositive") }, 400);
  }

  try {
    // Tenancy: a non-admin association admin must only edit goals for
    // their own teams. Verify both team and campaign belong to org.
    const [team] = await db
      .select({ id: teams.id, orgId: teams.orgId, campaignId: teams.campaignId })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    if (!team) return c.json({ error: uiError(locale, "teamNotFoundThe") }, 404);
    if (
      session.role !== "INTERNAL_ADMIN" &&
      team.orgId !== session.orgId
    ) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    // Laget måste tillhöra kampanjen målet sätts för — annars kan en
    // (teamId, campaignId)-rad skapas för fel kombination och förvränga
    // statistiken.
    if (team.campaignId !== campaignId) {
      return c.json(
        { error: uiError(locale, "teamNotInCampaign") },
        400
      );
    }

    const [campaign] = await db
      .select({ id: campaigns.id, orgId: campaigns.orgId })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);
    if (!campaign) return c.json({ error: uiError(locale, "campaignNotFoundThe") }, 404);
    if (
      session.role !== "INTERNAL_ADMIN" &&
      campaign.orgId !== session.orgId
    ) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    await db
      .insert(teamGoals)
      .values({
        teamId,
        campaignId,
        goalType,
        goalValue: Math.floor(goalValue),
      })
      .onConflictDoUpdate({
        target: [teamGoals.teamId, teamGoals.campaignId],
        set: {
          goalType,
          goalValue: Math.floor(goalValue),
        },
      });

    return c.json({ ok: true, teamId, campaignId, goalValue, goalType });
  } catch (err) {
    log.error({ err }, "Failed to upsert team goal");
    return c.json({ error: uiError(locale, "couldNotSaveGoal") }, 500);
  }
});

dashboard.get("/my-team", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);

  try {
    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.leaderId, session.userId))
      .limit(1);

    if (!team) return c.json({ error: uiError(locale, "noTeamFound") }, 404);

    return c.json({ teamId: team.id });
  } catch (err) {
    log.error({ err }, "Failed to fetch my-team");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});

dashboard.get("/team/:teamId", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);

  const teamId = c.req.param("teamId");

  try {
    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);

    if (!team) return c.json({ error: uiError(locale, "teamNotFoundShort") }, 404);

    const hasAccess =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === team.orgId) ||
      (session.role === "TEAM_LEADER" && team.leaderId === session.userId);

    if (!hasAccess) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    if (isDemoSession(session) && session.role === "INTERNAL_ADMIN") {
      return c.json({ error: uiError(locale, "demoNoAccess") }, 403);
    }
    const seesBuyerContact =
      session.role === "INTERNAL_ADMIN" || session.role === "ASSOCIATION_ADMIN";

    const sellerList = await db
      .select({
        ...getTableColumns(sellers),
        userRole: users.role,
        guardianEmail: users.guardianEmail,
        guardianConsentAt: users.guardianConsentAt,
        scheduledDeletionAt: users.scheduledDeletionAt,
        deletedAt: users.deletedAt,
      })
      .from(sellers)
      .innerJoin(users, eq(sellers.userId, users.id))
      .where(eq(sellers.teamId, teamId));

    const salesBySeller = await db
      .select({
        sellerId: customerOrders.sellerId,
        total: goodsSumSql,
        teamShare: teamShareSumSql,
        count: sql<number>`COUNT(*)`,
      })
      .from(customerOrders)
      .where(
        and(
          eq(customerOrders.teamId, teamId),
          inArray(customerOrders.status, REVENUE_ORDER_STATUSES)
        )
      )
      .groupBy(customerOrders.sellerId);

    const orders = await db
      .select()
      .from(customerOrders)
      .where(and(eq(customerOrders.teamId, teamId), listedOrderSql))
      .orderBy(desc(customerOrders.createdAt));

    const totalSales = salesBySeller.reduce((s, r) => s + Number(r.total), 0);
    const totalOrderCount = salesBySeller.reduce((s, r) => s + Number(r.count), 0);
    const totalPackages = await packagesSold(eq(customerOrders.teamId, teamId));

    // Villkoret speglar settlement.ts: en manuell order som är betald men
    // obekräftad räknas i statistiken men hålls utanför utbetalningen.
    // Skulle de två någon gång glida ifrån varandra visar lagledaren en
    // siffra som avräkningen inte känner igen, så de hör ihop.
    const unverifiedManual = orders.reduce(
      (acc, o) => {
        if (o.isManual && countsAsRevenue(o.status) && !o.verifiedAt) {
          acc.ore += goodsNetOre(o);
          acc.count += 1;
        }
        return acc;
      },
      { ore: 0, count: 0 }
    );

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, team.campaignId))
      .limit(1);

    const marginPercent = LOCKED_MARGIN_PERCENT;
    // Avrundat per order, så att lagets siffra är densamma som avräkningens.
    const teamEarningsOre = salesBySeller.reduce((s, r) => s + Number(r.teamShare), 0);
    // Delmålen gäller laget. Utan eget mål räknas inget "halvvägs" mot hela
    // föreningens.
    const teamGoal = campaign ? await teamGoalFor(teamId, campaign.id) : null;
    const goalOre = teamGoal?.goalType === "AMOUNT" ? teamGoal.goalValue * 100 : undefined;
    const goalPackages = teamGoal?.goalType === "PACKAGES" ? teamGoal.goalValue : undefined;
    const achieved = getAchievedMilestones(
      totalSales,
      totalPackages,
      goalOre,
      goalPackages,
      locale
    );
    const next = getNextMilestone(
      totalSales,
      totalPackages,
      goalOre,
      goalPackages,
      locale
    );

    const demoCampaign = campaign
      ? localizeDemoCampaignFields(locale, campaign)
      : null;

    return c.json({
      team: {
        ...team,
        ...(isDemoSession(session) ? { inviteToken: null } : {}),
        name: localizeDemoTeamName(locale, team.name),
      },
      campaign: campaign
        ? {
            ...campaign,
            name: demoCampaign!.name,
            description: demoCampaign!.description,
            story: demoCampaign!.story,
            marginPercent: LOCKED_MARGIN_PERCENT,
          }
        : null,
      sellers: sellerList.filter(
        (s) => !guardianDeclined(s) && !deletedWithoutOrders(s, orders.some((o) => o.sellerId === s.id))
      ).map((s) => {
        const sales = salesBySeller.find((ss) => ss.sellerId === s.id);
        const sellerSalesOre = Number(sales?.total || 0);
        return {
          id: s.id,
          displayName: localizeStored(locale, s.displayName),
          shopSlug: s.shopSlug,
          totalSalesOre: sellerSalesOre,
          orderCount: Number(sales?.count || 0),
          individualGoal: s.individualGoal,
          grade: getSellerGrade(sellerSalesOre, locale),
          // Sprint E12: surface status so /lag/saljare can show paused
          // sellers separately and hide them from the live ranking.
          status: s.status,
          accountClosed: sellerAccountClosed(s),
          // Bara läget, aldrig vårdnadshavarens adress.
          guardianApproval: guardianApprovalState({
            role: s.userRole,
            guardianEmail: s.guardianEmail,
            guardianConsentAt: s.guardianConsentAt,
            scheduledDeletionAt: s.scheduledDeletionAt,
          }),
        };
      }),
      orders: orders.map((o) => ({
        id: o.id,
        customerName: o.customerName,
        // Lagledaren får köparens namn, inte e-postadressen.
        ...(seesBuyerContact ? { customerEmail: o.customerEmail } : {}),
        totalOre: o.totalOre,
        shippingOre: o.shippingOre,
        refundedOre: o.refundedOre,
        goodsOre: goodsNetOre(o),
        status: o.status,
        paymentMethod: o.paymentMethod,
        selectedPaymentMethod: o.selectedPaymentMethod,
        deliveryType: o.deliveryType,
        sellerId: o.sellerId,
        isManual: o.isManual,
        countsTowardStats: o.countsTowardStats,
        createdAt: o.createdAt,
        // En obekräftad manuell order räknas inte in i någon utbetalning.
        // Utan det här fältet kan gränssnittet inte skilja på "väntar på
        // dig" och "klar", och lagledaren har ingen aning om varför
        // avräkningen är lägre än vad laget sagt.
        verifiedAt: o.verifiedAt,
        // Reglerna för vem som får bekräfta bor i verify-endpointen. Vi
        // svarar hellre på frågan här än låter varje vy försöka räkna ut
        // dem igen och riskera att gissa fel.
        canVerify: canVerifyManualOrder(session, o, team),
      })),
      stats: {
        totalSalesOre: totalSales,
        totalOrders: totalOrderCount,
        totalPackages,
        teamEarningsOre,
        marginPercent,
        // Summan som väntar på bekräftelse, så avräkningsvyn kan visa
        // varför den skiljer sig från lagets egen räkning i stället för
        // att bara redovisa ett lägre tal.
        unverifiedManualOre: unverifiedManual.ore,
        unverifiedManualCount: unverifiedManual.count,
      },
      milestones: {
        achieved: achieved.map((m) => ({
          id: m.id,
          label: m.label,
          description: m.description,
        })),
        next: next
          ? { id: next.id, label: next.label, remaining: next.remaining }
          : null,
      },
      salesStatus: await salesStatus(campaign, team),
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch team dashboard");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});

// Sprint E10: update a seller's individual goal. Access rules mirror
// the team-level RBAC used in `/team/:teamId/sellers` above — only the
// team's own leader, the team's association admin, or an internal admin
// can change the goal. We only allow `individualGoal` (in kronor) so a
// bug in the UI can't accidentally PATCH e.g. role or shopSlug.
dashboard.patch("/sellers/:sellerId", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  // MASTERPLAN_01 KC2.1: en demo-INTERNAL_ADMIN passerar role-checken
  // nedan men skulle annars kunna ändra status på en RIKTIG säljare
  // (t.ex. inaktivera dem). Stoppa innan vi rör DB.
  if (isDemoSession(session)) {
    return c.json(
      { error: uiError(locale, "demoCannotChangeSellers") },
      403
    );
  }

  const sellerId = c.req.param("sellerId");
  if (!/^[0-9a-f-]{36}$/i.test(sellerId)) {
    return c.json({ error: uiError(locale, "invalidSellerId") }, 400);
  }

  // Sprint E12: this endpoint now also handles seller status changes
  // (ACTIVE / INACTIVE). Either field may be present; at least one must
  // be. Inactivating a seller hides them from team ranking + goal totals
  // — see /v1/dashboard/team/:teamId aggregation logic.
  let body: { individualGoal?: number; status?: "ACTIVE" | "INACTIVE" };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  const goalRaw = body.individualGoal;
  const statusRaw = body.status;

  const wantsGoal = goalRaw !== undefined;
  const wantsStatus = statusRaw !== undefined;

  if (!wantsGoal && !wantsStatus) {
    return c.json(
      { error: uiError(locale, "individualGoalOrStatusRequired") },
      400
    );
  }

  if (wantsGoal) {
    if (
      !Number.isFinite(goalRaw) ||
      !Number.isInteger(goalRaw) ||
      (goalRaw as number) < 0 ||
      (goalRaw as number) > 10_000_000
    ) {
      return c.json(
        { error: uiError(locale, "individualGoalRange") },
        400
      );
    }
  }

  if (wantsStatus && statusRaw !== "ACTIVE" && statusRaw !== "INACTIVE") {
    return c.json(
      { error: uiError(locale, "statusActiveOrInactive") },
      400
    );
  }

  try {
    const [seller] = await db
      .select()
      .from(sellers)
      .where(eq(sellers.id, sellerId))
      .limit(1);
    if (!seller) return c.json({ error: uiError(locale, "sellerNotFound") }, 404);

    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, seller.teamId))
      .limit(1);
    if (!team) return c.json({ error: uiError(locale, "teamNotFoundShort") }, 404);

    const hasAccess =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === team.orgId) ||
      (session.role === "TEAM_LEADER" && team.leaderId === session.userId);

    if (!hasAccess) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    // Ett konto som är raderat eller väntar på radering (t.ex. när
    // vårdnadshavaren nekat) får inte öppna butiken igen.
    if (wantsStatus && statusRaw === "ACTIVE") {
      const [owner] = await db
        .select({ deletedAt: users.deletedAt, scheduledDeletionAt: users.scheduledDeletionAt })
        .from(users)
        .where(eq(users.id, seller.userId))
        .limit(1);
      if (!owner || owner.deletedAt || owner.scheduledDeletionAt) {
        return c.json({ error: uiError(locale, "sellerAccountClosed") }, 409);
      }
    }

    const patch: { individualGoal?: number; status?: "ACTIVE" | "INACTIVE"; updatedAt: Date } = {
      updatedAt: new Date(),
    };
    if (wantsGoal) patch.individualGoal = goalRaw as number;
    if (wantsStatus) patch.status = statusRaw as "ACTIVE" | "INACTIVE";

    const [updated] = await db
      .update(sellers)
      .set(patch)
      .where(eq(sellers.id, sellerId))
      .returning();

    return c.json({
      id: updated.id,
      individualGoal: updated.individualGoal,
      status: updated.status,
    });
  } catch (err) {
    log.error({ err }, "Failed to update seller");
    return c.json({ error: uiError(locale, "couldNotUpdateSeller") }, 500);
  }
});

/**
 * Säljare går med via lagets länk eller QR-kod och väljer själva sitt
 * lösenord. Ingen annan, inte heller lagledaren, får sätta eller se det, så
 * att lägga till och importera säljare med lösenord är borttaget. Adresserna
 * svarar 410 så att en äldre klient får ett besked och inte ett okänt fel.
 */
dashboard.post("/team/:teamId/sellers", (c) =>
  c.json({ error: "sellersJoinViaInviteLink" }, 410)
);

dashboard.post("/team/:teamId/sellers/import", (c) =>
  c.json({ error: "sellersJoinViaInviteLink" }, 410)
);

/**
 * Hämta säljar-invite-token för ett lag.
 *
 * GET /association skickar bara `hasInviteToken` (P2.11) så en stulen
 * admin-cookie inte automatiskt skördar alla tokens. Frontenden hämtar
 * den faktiska tokenen här — annars blir kopieringsfältet
 * `/registrera/saljare/undefined`.
 */
dashboard.get("/team/:teamId/invite-token", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);

  const teamId = c.req.param("teamId");
  if (!/^[0-9a-f-]{36}$/i.test(teamId)) {
    return c.json({ error: uiError(locale, "invalidTeamId") }, 400);
  }

  try {
    const [team] = await db
      .select({
        id: teams.id,
        orgId: teams.orgId,
        leaderId: teams.leaderId,
        inviteToken: teams.inviteToken,
        inviteTokenExpiresAt: teams.inviteTokenExpiresAt,
        inviteTokenMaxUses: teams.inviteTokenMaxUses,
        inviteTokenUseCount: teams.inviteTokenUseCount,
      })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    if (!team) return c.json({ error: uiError(locale, "teamNotFoundShort") }, 404);

    const hasAccess =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === team.orgId) ||
      (session.role === "TEAM_LEADER" && team.leaderId === session.userId);
    if (!hasAccess) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    return c.json({
      teamId: team.id,
      hasInviteToken: Boolean(team.inviteToken),
      inviteToken: isDemoSession(session) ? null : team.inviteToken || null,
      expiresAt: team.inviteTokenExpiresAt?.toISOString() ?? null,
      maxUses: team.inviteTokenMaxUses,
      useCount: team.inviteTokenUseCount,
    });
  } catch (err) {
    log.error({ err }, "team invite-token fetch failed");
    return c.json({ error: uiError(locale, "couldNotFetchInviteLink") }, 500);
  }
});

/**
 * MASTERPLAN_01 KC3.4: rotera säljar-invite-token för ett lag.
 *
 * Behörighet:
 *   - TEAM_LEADER (om de leder laget)
 *   - ASSOCIATION_ADMIN (samma org)
 *   - INTERNAL_ADMIN
 *
 * Body (alla optional):
 *   - expiresInDays?: number   (default 30, max 365, 0 = ingen utgång)
 *   - maxUses?: number         (default null = obegränsat)
 *
 * Sidoeffekter:
 *   - Genererar ny token (gamla blir omedelbart ogiltig).
 *   - Nollar inviteTokenUseCount till 0.
 *   - Sätter inviteTokenCreatedAt till now.
 *   - Audit-loggar rotationen (vem, varför inte — vi vet bara att den hänt).
 *
 * Demo-block redan upptaget av isDemoSession (importerades i KC2.1).
 */
dashboard.post("/team/:teamId/rotate-invite-token", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (isDemoSession(session)) {
    return c.json(
      { error: uiError(locale, "demoCannotRotateInviteTokens") },
      403
    );
  }

  const teamId = c.req.param("teamId");
  if (!/^[0-9a-f-]{36}$/i.test(teamId)) {
    return c.json({ error: uiError(locale, "invalidTeamId") }, 400);
  }

  let body: { expiresInDays?: number; maxUses?: number; locale?: unknown } = {};
  try {
    body = await c.req.json();
  } catch {
    // Body är valfri.
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  // expiresInDays: 0 = "ingen utgång", default 30, cap 365 för att
  // motverka oavsiktlig "evig token".
  const rawDays =
    typeof body.expiresInDays === "number" && Number.isFinite(body.expiresInDays)
      ? Math.floor(body.expiresInDays)
      : 30;
  if (rawDays < 0 || rawDays > 365) {
    return c.json(
      { error: uiError(locale, "expiresInDaysRange") },
      400
    );
  }
  const expiresAt =
    rawDays === 0 ? null : new Date(Date.now() + rawDays * 24 * 60 * 60 * 1000);

  // maxUses: positiv int eller null. 0 vore "inga användningar"
  // vilket är meningslöst → behandla som 400.
  const rawMaxUses = body.maxUses;
  let maxUses: number | null = null;
  if (rawMaxUses !== undefined && rawMaxUses !== null) {
    if (
      typeof rawMaxUses !== "number" ||
      !Number.isFinite(rawMaxUses) ||
      rawMaxUses < 1 ||
      rawMaxUses > 10_000
    ) {
      return c.json(
        { error: uiError(locale, "maxUsesRange") },
        400
      );
    }
    maxUses = Math.floor(rawMaxUses);
  }

  try {
    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    if (!team) return c.json({ error: uiError(locale, "teamNotFoundShort") }, 404);

    const hasAccess =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === team.orgId) ||
      (session.role === "TEAM_LEADER" && team.leaderId === session.userId);
    if (!hasAccess) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    // 32 chars hex = 128 bits entropy. Samma form som existerande
    // tokens (auth.ts:711) så frontenden inte ser någon skillnad.
    const newToken = crypto.randomUUID().replace(/-/g, "").slice(0, 32);
    const now = new Date();

    const [updated] = await db
      .update(teams)
      .set({
        inviteToken: newToken,
        inviteTokenExpiresAt: expiresAt,
        inviteTokenMaxUses: maxUses,
        inviteTokenUseCount: 0,
        inviteTokenCreatedAt: now,
        updatedAt: now,
      })
      .where(eq(teams.id, teamId))
      .returning();

    void auditLog({
      userId: session.userId,
      action: "team.invite_token.rotated",
      entityType: "team",
      entityId: teamId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgId: team.orgId,
        expiresAt: expiresAt?.toISOString() ?? null,
        maxUses,
      },
    });

    return c.json({
      ok: true,
      inviteToken: updated.inviteToken,
      expiresAt: updated.inviteTokenExpiresAt?.toISOString() ?? null,
      maxUses: updated.inviteTokenMaxUses,
      useCount: 0,
      rotatedAt: updated.inviteTokenCreatedAt.toISOString(),
    });
  } catch (err) {
    log.error({ err }, "team invite-token rotate failed");
    return c.json({ error: uiError(locale, "couldNotRotateInviteLink") }, 500);
  }
});

dashboard.get("/seller", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);

  try {
    const [seller] = await db
      .select()
      .from(sellers)
      .where(eq(sellers.userId, session.userId))
      .limit(1);

    if (!seller) return c.json({ error: uiError(locale, "noSellerProfile") }, 404);

    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, seller.teamId))
      .limit(1);

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, seller.campaignId))
      .limit(1);

    const salesResult = await db
      .select({
        total: goodsSumSql,
        count: sql<number>`COUNT(*)`,
      })
      .from(customerOrders)
      .where(
        and(
          eq(customerOrders.sellerId, seller.id),
          inArray(customerOrders.status, REVENUE_ORDER_STATUSES)
        )
      );

    const orders = await db
      .select()
      .from(customerOrders)
      .where(and(eq(customerOrders.sellerId, seller.id), listedOrderSql))
      .orderBy(desc(customerOrders.createdAt));

    const totalSalesOre = Number(salesResult[0]?.total || 0);
    const orderCount = Number(salesResult[0]?.count || 0);
    const packageCount = await packagesSold(eq(customerOrders.sellerId, seller.id));
    const sellerGoalOre = seller.individualGoal ? seller.individualGoal * 100 : undefined;

    const achieved = getAchievedMilestones(
      totalSalesOre,
      packageCount,
      sellerGoalOre,
      undefined,
      locale
    );
    const next = getNextMilestone(
      totalSalesOre,
      packageCount,
      sellerGoalOre,
      undefined,
      locale
    );

    const marginPercent = LOCKED_MARGIN_PERCENT;
    const estimatedEarningsOre = Math.round(totalSalesOre * (marginPercent / 100));

    const demoCampaign = campaign
      ? localizeDemoCampaignFields(locale, campaign)
      : null;

    return c.json({
      seller,
      team: team
        ? { id: team.id, name: localizeDemoTeamName(locale, team.name) }
        : null,
      campaign: campaign
        ? {
            id: campaign.id,
            name: demoCampaign!.name,
            story: demoCampaign!.story,
            marginPercent: LOCKED_MARGIN_PERCENT,
          }
        : null,
      stats: {
        totalSalesOre,
        orderCount,
        packageCount,
        estimatedEarningsOre,
      },
      grade: getSellerGrade(totalSalesOre, locale),
      milestones: {
        achieved: achieved.map((m) => ({
          id: m.id,
          label: m.label,
          description: m.description,
        })),
        next: next
          ? { id: next.id, label: next.label, remaining: next.remaining }
          : null,
      },
      orders: orders.map((o) => ({
        id: o.id,
        customerName: o.customerName,
        totalOre: o.totalOre,
        shippingOre: o.shippingOre,
        refundedOre: o.refundedOre,
        goodsOre: goodsNetOre(o),
        status: o.status,
        createdAt: o.createdAt,
        // Säljaren ska se att en egen registrerad order väntar på
        // lagledaren. Annars ser den ut som klar, och när avräkningen
        // landar lägre än väntat finns ingen förklaring i gränssnittet.
        isManual: o.isManual,
        verifiedAt: o.verifiedAt,
      })),
      salesStatus: await salesStatus(campaign, team),
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch seller dashboard");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});

/**
 * Säljarens läge hos vårdnadshavaren. Under 18 år öppnar butiken först när
 * vårdnadshavaren har godkänt via länken i sitt mejl.
 */
dashboard.get("/seller/guardian-approval", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "SELLER") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  try {
    const status = await sellerGuardianStatus(session.userId);
    if (!status) return c.json({ error: uiError(locale, "userNotFound") }, 404);
    return c.json(status);
  } catch (err) {
    log.error({ err }, "Failed to fetch guardian approval status");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});

/**
 * Skicka länken till vårdnadshavaren igen, eventuellt med rättat namn eller
 * rättad adress. Tidigare länkar slutar gälla.
 */
dashboard.post("/seller/guardian-approval/resend", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "SELLER") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotPerformAction") }, 403);
  }

  let body: { guardianName?: unknown; guardianEmail?: unknown; locale?: unknown };
  try {
    body = (await c.req.json()) ?? {};
  } catch {
    body = {};
  }
  locale = resolveUiLocale(c, body.locale);

  const guardianName =
    typeof body.guardianName === "string" ? normalizeName(body.guardianName) : undefined;
  const guardianEmail =
    typeof body.guardianEmail === "string"
      ? body.guardianEmail.toLowerCase().trim()
      : undefined;
  const inputError = guardianInputError({ name: guardianName, email: guardianEmail });
  if (inputError) {
    return c.json({ error: uiError(locale, inputError), code: inputError }, 400);
  }

  try {
    const status = await sellerGuardianStatus(session.userId);
    if (status?.status !== "PENDING") {
      return c.json({ error: "notPending" }, 409);
    }
    const newAddress =
      guardianEmail !== undefined && (await isNewGuardianEmail(session.userId, guardianEmail));
    const rl = newAddress
      ? await guardianAddressChangeRateLimit(session.userId)
      : await guardianApprovalResendRateLimit(session.userId);
    if (!rl.allowed) {
      c.header("Retry-After", String(rl.resetInSeconds));
      return c.json(
        { error: newAddress ? "tooManyAddressChanges" : "tooManyRequests" },
        429
      );
    }
    const result = await resendGuardianApproval({
      userId: session.userId,
      guardianName,
      guardianEmail,
      locale,
    });
    if (!result.ok) return c.json({ error: "notPending" }, 409);

    void auditLog({
      userId: session.userId,
      action: "guardian.request_resent",
      entityType: "user",
      entityId: session.userId,
      meta: { ...requestContext((n) => c.req.header(n)), sent: result.sent },
    });
    return c.json({ ok: true, sent: result.sent });
  } catch (err) {
    log.error({ err }, "Failed to resend guardian approval");
    return c.json({ error: uiError(locale, "somethingWrong") }, 500);
  }
});

/**
 * Manuella ordrar är avstängda (beslut 12 nov 2026). All försäljning går via
 * säljarens butik och betalas med kort i kassan.
 *
 * Tidigare registrerade säljaren här en order som betalats kontant eller med
 * Swish vid dörren. De pengarna passerade aldrig plattformen, men räknades
 * ändå in i lagets utbetalning.
 *
 * Vägen ligger kvar och svarar med ett tydligt besked, så en gammal klient
 * inte får ett okänt fel. Äldre manuella ordrar finns kvar i databasen och
 * hanteras som förut av bekräftelse, avbokning och avräkning.
 */
dashboard.post("/seller/orders", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  return c.json({ error: uiError(locale, "manualOrdersClosed") }, 410);
});

/**
 * Single order detail for the logged-in seller's own order. Used by
 * the order-detail dialog. Returns the customer's name, line items with
 * product names, and status/payment metadata.
 *
 * RBAC: the order must reference the seller row that belongs to the
 * caller. INTERNAL_ADMIN and the team's leader / association admin
 * can also view. The customer's e-mail, phone and shipping address are
 * only included for the association admin and internal admin.
 */
dashboard.get("/seller/orders/:orderId", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);

  const orderId = c.req.param("orderId");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    return c.json({ error: uiError(locale, "invalidOrderId") }, 400);
  }

  try {
    const [order] = await db
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.id, orderId))
      .limit(1);
    if (!order) return c.json({ error: uiError(locale, "orderNotFound") }, 404);

    const [orderSeller] = await db
      .select()
      .from(sellers)
      .where(eq(sellers.id, order.sellerId))
      .limit(1);
    if (!orderSeller) {
      // Defensive: an order without a seller row should not exist —
      // treat as 404 rather than leak the order's internals.
      return c.json({ error: uiError(locale, "orderNotFound") }, 404);
    }

    const [orderTeam] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, order.teamId))
      .limit(1);

    const isOwner = orderSeller.userId === session.userId;
    const isInternalAdmin = session.role === "INTERNAL_ADMIN";
    const isTeamLeader =
      session.role === "TEAM_LEADER" &&
      !!orderTeam &&
      orderTeam.leaderId === session.userId;
    const isAssocAdmin =
      session.role === "ASSOCIATION_ADMIN" &&
      session.orgId === order.orgId;

    if (!isOwner && !isInternalAdmin && !isTeamLeader && !isAssocAdmin) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    if (isDemoSession(session) && isInternalAdmin) {
      return c.json({ error: uiError(locale, "demoNoAccess") }, 403);
    }
    const seesBuyerContact = isInternalAdmin || isAssocAdmin;

    const card = cardOrderState(order);

    // Genomförda återbetalningar visas för den som får se ordern. Skälet är
    // en intern anteckning och följer bara med till intern admin.
    const refunds = await db
      .select({
        id: customerOrderRefunds.id,
        amountOre: customerOrderRefunds.amountOre,
        shippingOre: customerOrderRefunds.shippingOre,
        reason: customerOrderRefunds.reason,
        createdAt: customerOrderRefunds.createdAt,
      })
      .from(customerOrderRefunds)
      .where(
        and(
          eq(customerOrderRefunds.orderId, order.id),
          eq(customerOrderRefunds.status, "SUCCEEDED")
        )
      )
      .orderBy(customerOrderRefunds.createdAt);

    // Ett försök som blev liggande: Stripe kan ha betalat tillbaka utan att
    // det är bokfört. Intern admin ska se det och kunna reda ut det.
    const [unfinishedRefund] = isInternalAdmin
      ? await db
          .select({
            amountOre: customerOrderRefunds.amountOre,
            createdAt: customerOrderRefunds.createdAt,
          })
          .from(customerOrderRefunds)
          .where(
            and(
              eq(customerOrderRefunds.orderId, order.id),
              eq(customerOrderRefunds.status, "PENDING")
            )
          )
          .limit(1)
      : [];

    // Load order lines + product names in one query. We intentionally
    // don't ship product description/price-history fields — the dialog
    // only needs name, qty and the unit price captured at order time
    // (so the dialog still reflects what the customer was charged even
    // if the product price has since changed).
    const lines = await db
      .select({
        id: customerOrderLines.id,
        productId: customerOrderLines.productId,
        productName: products.name,
        productSku: products.sku,
        qty: customerOrderLines.qty,
        unitPriceOre: customerOrderLines.unitPriceOre,
      })
      .from(customerOrderLines)
      .leftJoin(products, eq(customerOrderLines.productId, products.id))
      .where(eq(customerOrderLines.orderId, order.id));

    return c.json({
      order: {
        id: order.id,
        status: order.status,
        paymentMethod: order.paymentMethod,
        selectedPaymentMethod: order.selectedPaymentMethod,
        isManual: order.isManual,
        deliveryType: order.deliveryType,
        totalOre: order.totalOre,
        shippingOre: order.shippingOre,
        klarnaOrderId: order.klarnaOrderId,
        // Betalningens id hos Stripe säger bara något för den som kan slå upp
        // den. Säljare och lagledare ser betalsättet ("Kort").
        stripeCheckoutSessionId: seesBuyerContact ? order.stripeCheckoutSessionId : null,
        note: order.note,
        shippedAt: order.shippedAt,
        deliveredAt: order.deliveredAt,
        cancelledAt: order.cancelledAt,
        cancelReason: localizeStored(locale, order.cancelReason),
        refundedOre: order.refundedOre,
        refundedShippingOre: order.refundedShippingOre,
        refundedAt: order.refundedAt,
        sentToWarehouseAt: order.sentToWarehouseAt,
        // Betald, men Roots har inte lämnat den till lagret än. Lag och
        // förening kan då inte markera den som skickad eller levererad.
        awaitingWarehouse: card.awaitingWarehouse,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        // Säljaren ser att den egna ordern väntar på lagledaren, och
        // lagledaren får knappen. Bara den ena av dem får `canVerify`.
        verifiedAt: order.verifiedAt,
        canVerify:
          !!orderTeam &&
          canVerifyManualOrder(session, order, orderTeam),
        // Behörigheterna räknas ut här istället för i klienten. Dialogen
        // visas för fyra olika roller och skulle annars behöva känna till
        // reglerna själv — och då hamnar en knapp förr eller senare framför
        // någon som inte får trycka på den.
        canManageFulfillment:
          isInternalAdmin ||
          ((isTeamLeader || isAssocAdmin) && !card.awaitingWarehouse),
        // En kortorder kan inte avbokas eller markeras återbetald av lag
        // eller förening: pengarna ligger hos Stripe och går bara tillbaka
        // via Roots återbetalning. Medan kunden kan stå på betalsidan får
        // ingen stänga den. Samma regler som i /cancel nedan.
        canCancel:
          !card.awaitingPayment &&
          (card.paid
            ? isInternalAdmin && !card.hasStripePayment
            : isInternalAdmin ||
              isTeamLeader ||
              isAssocAdmin ||
              // Säljaren får rätta sin egen felregistrering fram till att
              // lagledaren bekräftat den.
              (isOwner &&
                order.isManual &&
                !order.verifiedAt &&
                order.placedByUserId === session.userId)),
        // Återbetalning via Stripe: bara intern admin, bara betalda kortordrar.
        canRefund:
          isInternalAdmin &&
          !isDemoSession(session) &&
          card.paid &&
          card.hasStripePayment &&
          order.refundedOre < order.totalOre,
        // Säljaren (ofta ett barn) och lagledaren får köparens namn, inget
        // mer. E-post, telefon och adress lämnar bara API:t till föreningens
        // admin och intern admin.
        customer: seesBuyerContact
          ? {
              name: order.customerName,
              email: order.customerEmail,
              phone: order.customerPhone,
            }
          : { name: order.customerName },
        ...(seesBuyerContact
          ? {
              shipping: {
                line1: order.shippingAddressLine1,
                line2: order.shippingAddressLine2,
                city: order.shippingCity,
                postalCode: order.shippingPostalCode,
              },
            }
          : {}),
      },
      lines: lines.map((l) => ({
        id: l.id,
        productId: l.productId,
        productName: localizedProductName(locale, {
          sku: l.productSku,
          fallback: l.productName ?? uiError(locale, "unknownProduct"),
        }),
        productSku: l.productSku ?? null,
        qty: l.qty,
        unitPriceOre: l.unitPriceOre,
        lineTotalOre: l.qty * l.unitPriceOre,
      })),
      refunds: refunds.map((r) => ({
        id: r.id,
        amountOre: r.amountOre,
        shippingOre: r.shippingOre,
        reason: isInternalAdmin ? localizeStored(locale, r.reason) : null,
        createdAt: r.createdAt,
      })),
      unfinishedRefund: unfinishedRefund ?? null,
    });
  } catch (err) {
    log.error({ err, orderId }, "Failed to fetch seller order detail");
    return c.json({ error: uiError(locale, "couldNotFetchOrder") }, 500);
  }
});

/**
 * MASTERPLAN_02: leveransspårning för en enskild order.
 *
 * PATCH /v1/dashboard/orders/:orderId/fulfillment
 *   body: { status: "SHIPPED" | "DELIVERED" | "PAID" }
 *
 * Behörighet: lagledaren för orderns lag, föreningens admin (samma org)
 * eller intern admin. Sätter shipped_at/delivered_at när relevant.
 */
dashboard.patch("/orders/:orderId/fulfillment", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeDelivery") }, 403);
  }

  const orderId = c.req.param("orderId");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    return c.json({ error: uiError(locale, "invalidOrderId") }, 400);
  }

  let body: { status?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);
  const status = body.status;
  if (status !== "SHIPPED" && status !== "DELIVERED" && status !== "PAID") {
    return c.json(
      { error: uiError(locale, "statusShippedDeliveredPaid") },
      400
    );
  }

  try {
    const [order] = await db
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.id, orderId))
      .limit(1);
    if (!order) return c.json({ error: uiError(locale, "orderNotFound") }, 404);

    const [orderTeam] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, order.teamId))
      .limit(1);

    const hasAccess =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === order.orgId) ||
      (session.role === "TEAM_LEADER" &&
        !!orderTeam &&
        orderTeam.leaderId === session.userId);
    if (!hasAccess) return c.json({ error: uiError(locale, "permissionDenied") }, 403);

    // Spärrarna ligger i lib/fulfillment.ts och delas med gruppmarkeringen i
    // lagervyn: en stängd order (avbokad, återbetald, misslyckad) får aldrig
    // tillbaka en betald status, och bara en betald order kan skickas.
    const refusal = fulfillmentRefusal(order);
    if (refusal === "closed") {
      return c.json(
        {
          error: uiError(locale, "orderCancelledOrRefundedLocked"),
        },
        400
      );
    }
    if (refusal === "not_paid") {
      return c.json(
        { error: uiError(locale, "onlyPaidOrdersShipDeliver") },
        400
      );
    }

    // Roots lämnar ordern till lagret (avstämd mot Stripe och godkänd) innan
    // den kan vara skickad eller levererad. Annars kunde en markering från
    // laget ta ordern ur lagerkön utan att den någonsin plockats.
    if (
      session.role !== "INTERNAL_ADMIN" &&
      status !== "PAID" &&
      cardOrderState(order).awaitingWarehouse
    ) {
      return c.json({ error: uiError(locale, "orderNotSentFromWarehouse") }, 400);
    }

    const patch = fulfillmentPatch(order, status);

    const [updated] = await db
      .update(customerOrders)
      .set(patch)
      .where(
        and(
          eq(customerOrders.id, orderId),
          // Optimistisk låsning: en avbokning eller återbetalning som hann
          // emellan får inte skrivas över med en leveransstatus.
          eq(customerOrders.status, order.status)
        )
      )
      .returning();

    if (!updated) {
      return c.json({ error: uiError(locale, "orderChangedByOther") }, 409);
    }

    return c.json({
      ok: true,
      order: {
        id: updated.id,
        status: updated.status,
        shippedAt: updated.shippedAt,
        deliveredAt: updated.deliveredAt,
      },
      // Köparen får ett mejl per order (customer-notices.ts).
      buyerWillBeMailed:
        updated.status === "SHIPPED" &&
        updated.paymentMethod === "STRIPE" &&
        !updated.shippedEmailSentAt,
    });
  } catch (err) {
    log.error({ err, orderId }, "Failed to update order fulfillment");
    return c.json({ error: uiError(locale, "couldNotUpdateDelivery") }, 500);
  }
});

/**
 * Bekräfta (eller ta tillbaka bekräftelsen på) en manuell order.
 *
 * En manuell order är säljarens egen registrering av "jag fick 300 kr i
 * handen". Den syns i statistiken direkt, men räknas inte in i någon
 * utbetalning förrän lagledaren eller föreningsadmin bekräftat att pengarna
 * finns. Säljaren kan aldrig bekräfta sin egen order.
 *
 *   POST /v1/dashboard/orders/:orderId/verify   { verified: boolean }
 */
dashboard.post("/orders/:orderId/verify", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotConfirmOrders") }, 403);
  }
  if (
    session.role !== "TEAM_LEADER" &&
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }

  const orderId = c.req.param("orderId");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    return c.json({ error: uiError(locale, "invalidOrderId") }, 400);
  }

  let body: { verified?: boolean };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);
  const verified = body.verified !== false;

  try {
    const [order] = await db
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.id, orderId))
      .limit(1);
    if (!order) return c.json({ error: uiError(locale, "orderNotFound") }, 404);
    if (!order.isManual) {
      return c.json(
        { error: uiError(locale, "onlyManualOrdersNeedConfirm") },
        400
      );
    }
    if (order.status === "CANCELLED" || order.status === "REFUNDED") {
      return c.json(
        { error: uiError(locale, "orderCancelledCannotConfirm") },
        400
      );
    }

    const [orderTeam] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, order.teamId))
      .limit(1);

    const hasAccess =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === order.orgId) ||
      (session.role === "TEAM_LEADER" &&
        !!orderTeam &&
        orderTeam.leaderId === session.userId);
    if (!hasAccess) return c.json({ error: uiError(locale, "permissionDenied") }, 403);

    // Den som lade ordern får inte godkänna den. Annars är kontrollen
    // meningslös för precis det scenario den finns till för.
    if (order.placedByUserId && order.placedByUserId === session.userId) {
      return c.json(
        { error: uiError(locale, "cannotConfirmOwnOrder") },
        403
      );
    }

    const [updated] = await db
      .update(customerOrders)
      .set({
        verifiedAt: verified ? (order.verifiedAt ?? new Date()) : null,
        verifiedByUserId: verified ? session.userId : null,
        updatedAt: new Date(),
      })
      .where(eq(customerOrders.id, orderId))
      .returning();

    void auditLog({
      userId: session.userId,
      action: verified
        ? "order.manual.verified"
        : "order.manual.verification_revoked",
      entityType: "customer_order",
      entityId: orderId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        totalOre: order.totalOre,
        teamId: order.teamId,
      },
    });

    return c.json({
      ok: true,
      order: {
        id: updated.id,
        verifiedAt: updated.verifiedAt,
        verifiedByUserId: updated.verifiedByUserId,
      },
    });
  } catch (err) {
    log.error({ err, orderId }, "Failed to verify manual order");
    return c.json({ error: uiError(locale, "orderConfirmFailed") }, 500);
  }
});

/**
 * Avboka eller återbetala en kundorder.
 *
 *   POST /v1/dashboard/orders/:orderId/cancel
 *   body: { status: "CANCELLED" | "REFUNDED", reason: string, force?: boolean }
 *
 * CANCELLED och REFUNDED har funnits i statusenumen sedan första
 * migrationen men sattes aldrig av någon kodväg. En felregistrerad manuell
 * order gick alltså bara att rätta direkt i databasen, och en order som
 * kunden fått pengarna tillbaka för låg kvar som intäkt i lagets förtjänst.
 *
 * Skillnaden mellan de två statusarna är om pengar hunnit röra sig:
 * CANCELLED betyder att ordern aldrig blev en betalning, REFUNDED att den
 * blev det och gick tillbaka. Båda faller ur REVENUE_ORDER_STATUSES och
 * därmed ur avräkningen.
 */
dashboard.post("/orders/:orderId/cancel", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotCancelOrders") }, 403);
  }

  const orderId = c.req.param("orderId");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    return c.json({ error: uiError(locale, "invalidOrderId") }, 400);
  }

  let body: { status?: string; reason?: string; force?: boolean };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  const target = body.status;
  if (target !== "CANCELLED" && target !== "REFUNDED") {
    return c.json(
      { error: uiError(locale, "statusCancelledOrRefunded") },
      400
    );
  }

  // Skälet är inte formalia. Utan det går det inte att i efterhand skilja
  // "kunden ångrade sig" från "säljaren skrev fel belopp", och det är just
  // den skillnaden som avgör om försäljningen ska räknas om eller inte.
  const reason = (body.reason ?? "").trim();
  if (reason.length < 3) {
    return c.json({ error: uiError(locale, "enterReasonMin3") }, 400);
  }
  if (reason.length > 500) {
    return c.json({ error: uiError(locale, "reasonMax500") }, 400);
  }

  try {
    const [order] = await db
      .select()
      .from(customerOrders)
      .where(eq(customerOrders.id, orderId))
      .limit(1);
    if (!order) return c.json({ error: uiError(locale, "orderNotFound") }, 404);

    // Redan avbokad — svara med nuvarande läge istället för att fela, så
    // att en dubbelklick inte ser ut som ett fel för användaren.
    if (order.status === "CANCELLED" || order.status === "REFUNDED") {
      return c.json({
        ok: true,
        alreadyClosed: true,
        order: {
          id: order.id,
          status: order.status,
          cancelledAt: order.cancelledAt,
          cancelReason: localizeStored(locale, order.cancelReason),
        },
      });
    }

    const [orderTeam] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, order.teamId))
      .limit(1);

    const isLeaderOrAbove =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === order.orgId) ||
      (session.role === "TEAM_LEADER" &&
        !!orderTeam &&
        orderTeam.leaderId === session.userId);

    // En säljare får rätta sin egen felregistrering så länge lagledaren inte
    // hunnit bekräfta den. Efter bekräftelse är den en del av underlaget för
    // utbetalning och då krävs lagledare eller uppåt — annars kunde en
    // säljare i efterhand plocka bort spår av en order som redan räknats.
    const isOwnUnverifiedManual =
      order.isManual &&
      !order.verifiedAt &&
      !!order.placedByUserId &&
      order.placedByUserId === session.userId;

    if (!isLeaderOrAbove && !isOwnUnverifiedManual) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    const card = cardOrderState(order);

    // Kunden kan stå på Stripes betalsida just nu. Stängde vi ordern här
    // och betalningen sedan gick igenom hade kortet dragits utan att någon
    // order blev betald. Ordern stängs av sig själv när betalsidan löper ut.
    if (card.awaitingPayment) {
      return c.json({ error: uiError(locale, "cardOrderAwaitingPayment") }, 400);
    }

    // Kundens pengar ligger hos Stripe. En statusändring här flyttar dem
    // inte, så en kortbetald order kan varken avbokas eller markeras som
    // återbetald den här vägen. Återbetalningen görs av intern admin via
    // Stripe (POST /v1/admin/orders/:id/refund), och det är den som sätter
    // REFUNDED när pengarna faktiskt gått tillbaka.
    //
    // Undantaget är äldre kortordrar utan betalning hos Stripe (från tiden
    // före Stripe). Dem finns det inget att återbetala via, så intern admin
    // får stänga dem för hand.
    if (card.paid && (card.hasStripePayment || session.role !== "INTERNAL_ADMIN")) {
      return c.json(
        {
          error: uiError(locale, "refundViaRootsOnly"),
        },
        400
      );
    }

    // Pengar som redan lämnat oss kan inte tas tillbaka genom en
    // statusändring. Avräkningen skyddar fakturerade och utbetalda payouts
    // mot omräkning, vilket betyder att en avbokning här skulle göra
    // underlaget och det utbetalda beloppet oense. Kräv ett aktivt val.
    const [lockedPayout] = await db
      .select({ id: payouts.id, status: payouts.status })
      .from(payouts)
      .where(
        and(
          eq(payouts.campaignId, order.campaignId),
          eq(payouts.teamId, order.teamId),
          inArray(payouts.status, ["INVOICED", "PAID"])
        )
      )
      .limit(1);

    const countedInPayout = countsAsRevenue(order.status) && !!lockedPayout;
    if (countedInPayout && body.force !== true) {
      return c.json(
        {
          error: uiError(locale, "teamPayoutAlreadyInvoicedCancel"),
          requiresForce: true,
          payoutStatus: lockedPayout.status,
        },
        409
      );
    }

    const now = new Date();
    // Orderändringen och utbetalningen hör ihop: en väntande utbetalning
    // räknas om direkt, en fakturerad eller betald flaggas för manuell
    // hantering. Görs i samma transaktion så att de inte kan glida isär.
    const { updated, payoutAdjustment } = await db.transaction(async (tx) => {
      const payout = countsAsRevenue(order.status)
        ? await beginPayoutAdjustment(tx, {
            campaignId: order.campaignId,
            teamId: order.teamId,
            orderId: order.id,
          })
        : null;
      const [row] = await tx
        .update(customerOrders)
        .set({
          status: target,
          cancelledAt: now,
          cancelledByUserId: session.userId,
          cancelReason: reason,
          updatedAt: now,
        })
        .where(
          and(
            eq(customerOrders.id, orderId),
            // Optimistisk låsning: någon annan kan ha avbokat under tiden.
            eq(customerOrders.status, order.status)
          )
        )
        .returning();
      if (!row) return { updated: undefined, payoutAdjustment: null };
      return { updated: row, payoutAdjustment: payout ? await payout.finish() : null };
    });

    if (!updated) {
      return c.json(
        { error: uiError(locale, "orderChangedByOther") },
        409
      );
    }

    void auditLog({
      userId: session.userId,
      action: target === "REFUNDED" ? "order.refunded" : "order.cancelled",
      entityType: "customer_order",
      entityId: orderId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        previousStatus: order.status,
        totalOre: order.totalOre,
        teamId: order.teamId,
        campaignId: order.campaignId,
        isManual: order.isManual,
        paymentMethod: order.paymentMethod,
        reason,
        countedInLockedPayout: countedInPayout,
        forced: countedInPayout && body.force === true,
        payout: payoutAdjustment,
      },
    });

    return c.json({
      ok: true,
      order: {
        id: updated.id,
        status: updated.status,
        cancelledAt: updated.cancelledAt,
        cancelReason: localizeStored(locale, updated.cancelReason),
      },
      payout: payoutAdjustment,
    });
  } catch (err) {
    log.error({ err, orderId }, "Failed to cancel order");
    return c.json({ error: uiError(locale, "couldNotCancelOrder") }, 500);
  }
});

/**
 * MASTERPLAN_02: samlad leverans till klubben.
 *
 * POST /v1/dashboard/campaign/:campaignId/ship-bulk
 *   Markerar alla betalda BULK-ordrar i kampanjen som SHIPPED på en gång
 *   (när lådan skickas till föreningen). Endast föreningens admin eller
 *   intern admin.
 */
dashboard.post("/campaign/:campaignId/ship-bulk", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeDelivery") }, 403);
  }
  if (
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }

  const campaignId = c.req.param("campaignId");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) {
    return c.json({ error: uiError(locale, "invalidCampaignId") }, 400);
  }

  try {
    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);
    if (!campaign) return c.json({ error: uiError(locale, "campaignNotFoundThe") }, 404);
    if (
      session.role !== "INTERNAL_ADMIN" &&
      campaign.orgId !== session.orgId
    ) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    const now = new Date();
    const updated = await db
      .update(customerOrders)
      .set({ status: "SHIPPED", shippedAt: now, updatedAt: now })
      .where(
        and(
          eq(customerOrders.campaignId, campaignId),
          eq(customerOrders.status, "PAID"),
          // Endast samlade BULK-ordrar skickas till klubben på en gång.
          // Hemleveranser (DIRECT) skickas individuellt och får inte
          // flaggas som skickade av bulk-knappen.
          eq(customerOrders.deliveryType, "BULK"),
          // Föreningen kan bara markera det Roots redan lämnat till lagret.
          // Kortordrar som väntar i lagerkön rörs inte härifrån.
          session.role === "INTERNAL_ADMIN"
            ? undefined
            : sql`(${customerOrders.sentToWarehouseAt} IS NOT NULL OR ${customerOrders.paymentMethod} <> 'STRIPE' OR ${customerOrders.stripeCheckoutSessionId} IS NULL)`
        )
      )
      .returning({ id: customerOrders.id });

    return c.json({ ok: true, shipped: updated.length });
  } catch (err) {
    log.error({ err, campaignId }, "Bulk ship failed");
    return c.json({ error: uiError(locale, "couldNotMarkDelivery") }, 500);
  }
});

function todayIso(): string {
  return stockholmDateIso();
}

function clampPeriodStart(campaignStart: string | null | undefined): string {
  const windowStart = statsSince().toISOString().slice(0, 10);
  if (campaignStart && campaignStart > windowStart) return campaignStart;
  return windowStart;
}

/**
 * Statistik för FÖRENINGEN — daglig trend, betalmetoder, veckodagar,
 * lag-topplista och mål-progress. Allt org-scopat och PAID-filtrerat.
 */
dashboard.get("/association/stats", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  const orgId = session.orgId;
  const scope = and(eq(customerOrders.orgId, orgId));

  try {
    const [daily, payments, weekday] = await Promise.all([
      dailySeries(scope),
      paymentSeries(scope),
      weekdaySeries(scope, locale),
    ]);

    const byTeam = await db
      .select({
        id: teams.id,
        name: teams.name,
        salesOre: goodsSumSql,
        orders: sql<number>`COUNT(*)`,
      })
      .from(customerOrders)
      .innerJoin(teams, eq(customerOrders.teamId, teams.id))
      .where(and(eq(customerOrders.orgId, orgId), PAID_IN_STATS))
      .groupBy(teams.id, teams.name)
      .orderBy(sql`${goodsSumSql} DESC`);

    // Mål-gaugen visar kronor, så summera bara AMOUNT-mål (× 100 = öre).
    // PACKAGES-mål (antal paket) kan inte summeras in i en kr-gauge —
    // tidigare gav det t.ex. 500 paket → "50 000 kr" och fel progress-%.
    const goalRows = await db
      .select({ g: sql<number>`COALESCE(SUM(${teamGoals.goalValue}), 0)` })
      .from(teamGoals)
      .innerJoin(teams, eq(teamGoals.teamId, teams.id))
      .where(and(eq(teams.orgId, orgId), eq(teamGoals.goalType, "AMOUNT")));
    const goalOre = Number(goalRows[0]?.g ?? 0) * 100;

    const totalsRow = await db
      .select({
        sales: goodsSumSql,
        orders: sql<number>`COUNT(*)`,
      })
      .from(customerOrders)
      .where(and(eq(customerOrders.orgId, orgId), PAID_IN_STATS));

    const campRows = await db
      .select({ start: sql<string | null>`MIN(${campaigns.startDate})` })
      .from(campaigns)
      .where(eq(campaigns.orgId, orgId));

    const salesOre = Number(totalsRow[0]?.sales ?? 0);
    const orders = Number(totalsRow[0]?.orders ?? 0);
    return c.json({
      scope: "association",
      daily,
      payments,
      weekday,
      breakdown: byTeam.map((t) => ({
        id: t.id,
        name: t.name,
        salesOre: Number(t.salesOre),
        orders: Number(t.orders),
      })),
      goalOre,
      currentOre: salesOre,
      totals: {
        salesOre,
        orders,
        avgOrderOre: orders > 0 ? Math.round(salesOre / orders) : 0,
      },
      periodStart: clampPeriodStart(campRows[0]?.start ?? null),
      periodEnd: todayIso(),
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch association stats");
    return c.json({ error: uiError(locale, "couldNotFetchStats") }, 500);
  }
});

/**
 * Statistik för LAGET — daglig trend, betalmetoder, veckodagar,
 * säljar-topplista och mål-progress (kampanjmål).
 */
dashboard.get("/team/:teamId/stats", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  const teamId = c.req.param("teamId");

  try {
    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    if (!team) return c.json({ error: uiError(locale, "teamNotFoundShort") }, 404);

    const hasAccess =
      session.role === "INTERNAL_ADMIN" ||
      (session.role === "ASSOCIATION_ADMIN" && session.orgId === team.orgId) ||
      (session.role === "TEAM_LEADER" && team.leaderId === session.userId);
    if (!hasAccess) return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    if (isDemoSession(session) && session.role === "INTERNAL_ADMIN") {
      return c.json({ error: uiError(locale, "demoNoAccess") }, 403);
    }

    const scope = and(eq(customerOrders.teamId, teamId));
    const [daily, payments, weekday] = await Promise.all([
      dailySeries(scope),
      paymentSeries(scope),
      weekdaySeries(scope, locale),
    ]);

    const bySeller = await db
      .select({
        id: sellers.id,
        name: sellers.displayName,
        salesOre: goodsSumSql,
        orders: sql<number>`COUNT(*)`,
      })
      .from(customerOrders)
      .innerJoin(sellers, eq(customerOrders.sellerId, sellers.id))
      .where(and(eq(customerOrders.teamId, teamId), PAID_IN_STATS))
      .groupBy(sellers.id, sellers.displayName)
      .orderBy(sql`${goodsSumSql} DESC`);

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, team.campaignId))
      .limit(1);
    // Lagets eget mål går före. Föreningens används bara när laget saknar ett,
    // och vyn säger då att det är föreningens. Ett paketmål skickas för sig,
    // i paket, och ger inget kronmål.
    const teamGoal = campaign ? await teamGoalFor(teamId, campaign.id) : null;
    const goal = teamGoal ?? (campaign?.goalValue ? campaign : null);
    const goalSource = teamGoal ? "team" : goal ? "campaign" : null;
    const goalOre = goal?.goalType === "AMOUNT" ? goal.goalValue * 100 : 0;
    const packageGoal =
      campaign && goal?.goalType === "PACKAGES"
        ? {
            goal: goal.goalValue,
            current:
              (await packagesByTeam([campaign.id])).find((r) => r.teamId === teamId)?.c ?? 0,
          }
        : null;

    const totalsRow = await db
      .select({
        sales: goodsSumSql,
        orders: sql<number>`COUNT(*)`,
      })
      .from(customerOrders)
      .where(and(eq(customerOrders.teamId, teamId), PAID_IN_STATS));

    const salesOre = Number(totalsRow[0]?.sales ?? 0);
    const orders = Number(totalsRow[0]?.orders ?? 0);
    return c.json({
      scope: "team",
      daily,
      payments,
      weekday,
      breakdown: bySeller.map((s) => ({
        id: s.id,
        name: localizeStored(locale, s.name),
        salesOre: Number(s.salesOre),
        orders: Number(s.orders),
      })),
      goalOre,
      goalSource,
      packageGoal,
      currentOre: salesOre,
      totals: {
        salesOre,
        orders,
        avgOrderOre: orders > 0 ? Math.round(salesOre / orders) : 0,
      },
      periodStart: clampPeriodStart(campaign?.startDate ?? null),
      periodEnd: todayIso(),
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch team stats");
    return c.json({ error: uiError(locale, "couldNotFetchStats") }, 500);
  }
});

/**
 * Statistik för SÄLJAREN — daglig trend, betalmetoder, veckodagar,
 * produkt-fördelning och mål-progress (individuellt mål).
 */
dashboard.get("/seller/stats", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);

  try {
    const [seller] = await db
      .select()
      .from(sellers)
      .where(eq(sellers.userId, session.userId))
      .limit(1);
    if (!seller) return c.json({ error: uiError(locale, "noSellerProfile") }, 404);

    const scope = and(eq(customerOrders.sellerId, seller.id));
    const [daily, payments, weekday] = await Promise.all([
      dailySeries(scope),
      paymentSeries(scope),
      weekdaySeries(scope, locale),
    ]);

    const byProduct = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        sku: products.sku,
        salesOre: sql<number>`COALESCE(SUM(${customerOrderLines.qty} * ${customerOrderLines.unitPriceOre}), 0)`,
        units: sql<number>`COALESCE(SUM(${customerOrderLines.qty}), 0)`,
      })
      .from(customerOrderLines)
      .innerJoin(
        customerOrders,
        eq(customerOrderLines.orderId, customerOrders.id)
      )
      .innerJoin(products, eq(customerOrderLines.productId, products.id))
      .where(and(eq(customerOrders.sellerId, seller.id), PAID_IN_STATS))
      .groupBy(products.id, products.name, products.slug, products.sku)
      .orderBy(
        sql`COALESCE(SUM(${customerOrderLines.qty} * ${customerOrderLines.unitPriceOre}), 0) DESC`
      );

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, seller.campaignId))
      .limit(1);

    const totalsRow = await db
      .select({
        sales: goodsSumSql,
        orders: sql<number>`COUNT(*)`,
        partlyRefunded: sql<number>`COUNT(*) FILTER (WHERE ${customerOrders.refundedOre} > 0)`,
      })
      .from(customerOrders)
      .where(and(eq(customerOrders.sellerId, seller.id), PAID_IN_STATS));

    const salesOre = Number(totalsRow[0]?.sales ?? 0);
    const orders = Number(totalsRow[0]?.orders ?? 0);
    const goalOre = seller.individualGoal ? seller.individualGoal * 100 : 0;
    return c.json({
      scope: "seller",
      daily,
      payments,
      weekday,
      breakdown: byProduct.map((p) => ({
        id: p.id,
        name: localizedProductName(locale, {
          slug: p.slug,
          sku: p.sku,
          fallback: p.name,
        }),
        salesOre: Number(p.salesOre),
        units: Number(p.units),
      })),
      goalOre,
      // En delåterbetalning går inte att knyta till en viss vara, så
      // topplistan visar det sålda före den. Vyn säger det.
      hasPartialRefunds: Number(totalsRow[0]?.partlyRefunded ?? 0) > 0,
      currentOre: salesOre,
      totals: {
        salesOre,
        orders,
        avgOrderOre: orders > 0 ? Math.round(salesOre / orders) : 0,
      },
      periodStart: clampPeriodStart(campaign?.startDate ?? null),
      periodEnd: todayIso(),
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch seller stats");
    return c.json({ error: uiError(locale, "couldNotFetchStats") }, 500);
  }
});
