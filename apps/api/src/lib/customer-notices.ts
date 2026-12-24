import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, type SQL } from "drizzle-orm";
import { db } from "@roots/db";
import {
  campaigns,
  customerOrderRefunds,
  customerOrders,
  guardianApprovals,
  sellers,
  teams,
  users,
} from "@roots/db/schema";
import { stockholmDateIso } from "./date";
import { localizeDemoTeamName } from "./demo-i18n";
import { getEmailSender } from "./email";
import {
  orderRefundedEmail,
  orderShippedEmail,
  sellerShopOpenEmail,
} from "./email/templates";
import { childLogger } from "./logger";
import { mailLocale } from "./mail-locale";
import { buyerFacingSellerName } from "./stored-text";
import { isEmailPaused } from "./orchestrator/probes";
import { issueOrderViewToken, ORDER_VIEW_TOKEN_TTL_S } from "./order-view-tokens";
import { isOrgApprovedForPublicSales } from "./org-approval";
import { getShippingSettings } from "./platform-settings";
import { redis } from "./redis";
import { shopOrderAvailability, upcomingDeliveryDate } from "./shop-availability";
import { pauseBetweenSends } from "./team-invite-email";
import type { UiLocale } from "./ui-locale";

/**
 * Mejlen som berättar att något har hänt med en order eller en butik:
 *
 *   - köparen, när Roots har betalat tillbaka pengar;
 *   - köparen, när varan har lämnat lagret;
 *   - en säljare under 18 år, när vårdnadshavaren har godkänt och butiken
 *     är öppen.
 *
 * De går från ett jobb i stället för från knappen i portalen. En grupp på
 * hundra ordrar kan markeras som skickad på en gång, och Resend tar emot
 * ungefär två mejl i sekunden. Jobbet tar dem i lugn takt, och det som inte
 * gick iväg försöks igen.
 *
 * Varje mejl går högst en gång: raden märks innan mejlet skickas, och
 * märkningen tas bort bara när utskicket misslyckades.
 */

const log = childLogger("customer-notices");

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export const CUSTOMER_NOTICES_JOB = "customer-notices";
export const CUSTOMER_NOTICES_INTERVAL_MS = 2 * MINUTE_MS;

/**
 * Så länge väntar mejlet om en skickad vara. En felmarkering hinner ångras
 * i portalen innan köparen får veta något. Texterna i portalen säger tio
 * minuter; ändra båda samtidigt.
 */
export const SHIPPED_NOTICE_DELAY_MS = 10 * MINUTE_MS;

/** Äldre händelser mejlas inte. Då är beskedet mer förvirrande än till hjälp. */
export const ORDER_NOTICE_WINDOW_MS = 7 * DAY_MS;

/**
 * En godkänd säljare kan få vänta på att försäljningen startar. Så länge
 * efter godkännandet är det fortfarande värt att säga att butiken är öppen.
 */
export const SHOP_OPEN_NOTICE_WINDOW_MS = 60 * DAY_MS;

/** Jobben i schemaläggaren körs efter varandra, så en omgång ska vara kort. */
const RUN_BUDGET_MS = 45_000;
const CANDIDATE_LIMIT = 200;
/** Säger Resend nej så här många gånger i rad är det Resend, inte adressen. */
const MAX_CONSECUTIVE_FAILURES = 3;

/** Ett mejl som inte gick iväg vilar en stund, så att det inte stoppar kön. */
const WAIT_PREFIX = "customer-notices:wait:";
const WAIT_AFTER_FAILURE_S = 15 * 60;

export type NoticeOutcome =
  | "sent"
  /** Inget att skicka: redan skickat, ångrat, eller mejlen är pausade. */
  | "skipped"
  /** Utskicket misslyckades. Märkningen är borttagen, så att det kan tas om. */
  | "failed";

type OrderRow = typeof customerOrders.$inferSelect;

/**
 * Säljaren, laget och leveransdagen som mejlen till köparen nämner. Länken
 * räknas från händelsen, så att ett omtag blir samma mejl och inte ett nytt.
 */
async function orderMailContext(order: OrderRow, locale: UiLocale, happenedAt: Date | null) {
  const [row] = await db
    .select({
      shopSlug: sellers.shopSlug,
      sellerName: sellers.displayName,
      teamName: teams.name,
      deliveryDate: campaigns.deliveryDate,
    })
    .from(sellers)
    .innerJoin(teams, eq(teams.id, order.teamId))
    .innerJoin(campaigns, eq(campaigns.id, order.campaignId))
    .where(eq(sellers.id, order.sellerId))
    .limit(1);
  if (!row) throw new Error("order without seller, team or campaign");
  return {
    shopSlug: row.shopSlug,
    sellerName: buyerFacingSellerName(row.sellerName),
    teamName: localizeDemoTeamName(locale, row.teamName),
    deliveryDate: upcomingDeliveryDate(row.deliveryDate, stockholmDateIso()),
    viewToken: issueOrderViewToken(order.id, ORDER_VIEW_TOKEN_TTL_S, happenedAt ?? undefined),
  };
}

/**
 * Skickar och släpper märkningen igen om mejlet inte gick iväg. Resend svarar
 * `success: false` i stället för att kasta när den säger nej.
 */
async function sendClaimed(input: {
  what: Record<string, unknown>;
  /** Samma händelse har alltid samma nyckel, se `EmailMessage.idempotencyKey`. */
  key: string;
  send: () => Promise<{ to: string; subject: string; html: string }>;
  release: () => Promise<unknown>;
}): Promise<NoticeOutcome> {
  try {
    const result = await getEmailSender().sendEmail({
      ...(await input.send()),
      idempotencyKey: input.key,
    });
    if (!result?.success) {
      throw new Error(result?.error || "Email provider returned success=false");
    }
    return "sent";
  } catch (err) {
    log.error({ err, ...input.what }, "mejlet gick inte iväg, försöker igen senare");
    await input.release().catch((releaseErr: unknown) => {
      log.error({ err: releaseErr, ...input.what }, "märkningen kunde inte tas bort");
    });
    return "failed";
  }
}

/** Till köparen: pengarna är på väg tillbaka. */
export async function sendRefundNotice(refundId: string): Promise<NoticeOutcome> {
  if (isEmailPaused()) return "skipped";
  const claimedAt = new Date();
  const [refund] = await db
    .update(customerOrderRefunds)
    .set({ emailSentAt: claimedAt })
    .where(
      and(
        eq(customerOrderRefunds.id, refundId),
        eq(customerOrderRefunds.status, "SUCCEEDED"),
        isNull(customerOrderRefunds.emailSentAt)
      )
    )
    .returning();
  if (!refund) return "skipped";

  return sendClaimed({
    what: { refundId, orderId: refund.orderId },
    key: `order-refund-${refundId}`,
    send: async () => {
      const [order] = await db
        .select()
        .from(customerOrders)
        .where(eq(customerOrders.id, refund.orderId))
        .limit(1);
      if (!order) throw new Error("refund without order");
      const locale = mailLocale(order.locale);
      const { shopSlug, viewToken } = await orderMailContext(order, locale, refund.updatedAt);
      return {
        to: order.customerEmail,
        ...orderRefundedEmail({
          customerName: order.customerName,
          orderId: order.id,
          shopSlug,
          viewToken,
          amountOre: refund.amountOre,
          totalOre: order.totalOre,
          refundedOre: order.refundedOre,
          willNotShip:
            order.status === "REFUNDED" && !order.sentToWarehouseAt && !order.shippedAt,
          locale,
        }),
      };
    },
    release: () =>
      db
        .update(customerOrderRefunds)
        .set({ emailSentAt: null })
        .where(
          and(
            eq(customerOrderRefunds.id, refundId),
            eq(customerOrderRefunds.emailSentAt, claimedAt)
          )
        ),
  });
}

/** Till köparen: varan har lämnat lagret. */
export async function sendShippedNotice(orderId: string): Promise<NoticeOutcome> {
  if (isEmailPaused()) return "skipped";
  const claimedAt = new Date();
  // Statusen prövas i samma uppdatering: en order som hunnit ångras,
  // återbetalas eller levereras ger inget mejl.
  const [order] = await db
    .update(customerOrders)
    .set({ shippedEmailSentAt: claimedAt })
    .where(
      and(
        eq(customerOrders.id, orderId),
        eq(customerOrders.status, "SHIPPED"),
        isNull(customerOrders.shippedEmailSentAt)
      )
    )
    .returning();
  if (!order) return "skipped";

  return sendClaimed({
    what: { orderId },
    key: `order-shipped-${orderId}`,
    send: async () => {
      const locale = mailLocale(order.locale);
      const direct = order.deliveryType === "DIRECT";
      return {
        to: order.customerEmail,
        ...orderShippedEmail({
          customerName: order.customerName,
          orderId: order.id,
          deliveryType: direct ? "DIRECT" : "BULK",
          shippingAddress: direct
            ? {
                line1: order.shippingAddressLine1,
                line2: order.shippingAddressLine2,
                postalCode: order.shippingPostalCode,
                city: order.shippingCity,
              }
            : null,
          ...(await orderMailContext(order, locale, order.shippedAt)),
          locale,
        }),
      };
    },
    release: () =>
      db
        .update(customerOrders)
        .set({ shippedEmailSentAt: null })
        .where(
          and(
            eq(customerOrders.id, orderId),
            eq(customerOrders.shippedEmailSentAt, claimedAt)
          )
        ),
  });
}

/**
 * Till en säljare under 18 år: butiken är öppen, eller öppnar en bestämd
 * dag. Är den inte öppen av något annat skäl (försäljningen har inte
 * startat) skickas inget, och jobbet frågar igen senare. Mejlet kommer på
 * barnets språk, även när vårdnadshavaren svarat på en annan sida.
 */
export async function sendShopOpenNotice(approvalId: string): Promise<NoticeOutcome> {
  if (isEmailPaused()) return "skipped";
  const [target] = await db
    .select({
      email: users.email,
      locale: users.locale,
      sellerName: sellers.displayName,
      shopSlug: sellers.shopSlug,
      teamName: teams.name,
      orgId: teams.orgId,
      campaign: campaigns,
    })
    .from(guardianApprovals)
    .innerJoin(users, eq(guardianApprovals.userId, users.id))
    .innerJoin(sellers, eq(sellers.userId, users.id))
    .innerJoin(teams, eq(sellers.teamId, teams.id))
    .innerJoin(campaigns, eq(sellers.campaignId, campaigns.id))
    .where(
      and(
        eq(guardianApprovals.id, approvalId),
        eq(guardianApprovals.decision, "APPROVED"),
        isNull(guardianApprovals.sellerNotifiedAt),
        eq(users.role, "SELLER"),
        isNotNull(users.guardianConsentAt),
        isNull(users.deletedAt),
        isNull(users.scheduledDeletionAt),
        eq(sellers.status, "ACTIVE")
      )
    )
    .orderBy(asc(sellers.createdAt))
    .limit(1);
  if (!target) return "skipped";

  const { reason } = shopOrderAvailability({
    campaign: target.campaign,
    orgApproved: await isOrgApprovedForPublicSales(target.orgId),
    shipping: await getShippingSettings(),
    today: stockholmDateIso(),
  });
  if (reason !== null && reason !== "BEFORE_SALES_PERIOD") return "skipped";

  const claimedAt = new Date();
  const claimed = await db
    .update(guardianApprovals)
    .set({ sellerNotifiedAt: claimedAt })
    .where(and(eq(guardianApprovals.id, approvalId), isNull(guardianApprovals.sellerNotifiedAt)))
    .returning({ id: guardianApprovals.id });
  if (claimed.length === 0) return "skipped";

  return sendClaimed({
    what: { approvalId },
    key: `shop-open-${approvalId}`,
    send: async () => ({
      to: target.email,
      ...sellerShopOpenEmail({
        sellerName: target.sellerName,
        teamName: target.teamName,
        shopSlug: target.shopSlug,
        opensOn: reason === "BEFORE_SALES_PERIOD" ? target.campaign.startDate : null,
        locale: mailLocale(target.locale),
      }),
    }),
    release: () =>
      db
        .update(guardianApprovals)
        .set({ sellerNotifiedAt: null })
        .where(
          and(
            eq(guardianApprovals.id, approvalId),
            eq(guardianApprovals.sellerNotifiedAt, claimedAt)
          )
        ),
  });
}

export interface CustomerNoticesResult {
  skipped?: "email-paused";
  refunds: number;
  shipped: number;
  shops: number;
  failed: number;
}

type Due = {
  kind: "refunds" | "shipped" | "shops";
  id: string;
  send: () => Promise<NoticeOutcome>;
};

async function resting(keys: string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  try {
    const marks = await redis.mget(keys.map((key) => `${WAIT_PREFIX}${key}`));
    return new Set(keys.filter((_, i) => marks[i] !== null));
  } catch (err) {
    log.warn({ err }, "kunde inte läsa väntemärken; försöker med alla");
    return new Set();
  }
}

async function rest(key: string): Promise<void> {
  try {
    await redis.set(`${WAIT_PREFIX}${key}`, "1", "EX", WAIT_AFTER_FAILURE_S);
  } catch (err) {
    log.warn({ err }, "kunde inte spara väntemärke");
  }
}

/** En omgång. `within` begränsar testerna till sina egna rader. */
export async function runCustomerNotices(
  options: { now?: Date; within?: { orders?: SQL; users?: SQL } } = {}
): Promise<CustomerNoticesResult> {
  const result: CustomerNoticesResult = { refunds: 0, shipped: 0, shops: 0, failed: 0 };
  if (isEmailPaused()) return { ...result, skipped: "email-paused" };

  const startedAt = Date.now();
  const now = options.now ?? new Date();
  const since = (ms: number) => new Date(now.getTime() - ms);

  const refunds = await db
    .select({ id: customerOrderRefunds.id })
    .from(customerOrderRefunds)
    .innerJoin(customerOrders, eq(customerOrderRefunds.orderId, customerOrders.id))
    .where(
      and(
        eq(customerOrderRefunds.status, "SUCCEEDED"),
        isNull(customerOrderRefunds.emailSentAt),
        gte(customerOrderRefunds.updatedAt, since(ORDER_NOTICE_WINDOW_MS)),
        options.within?.orders
      )
    )
    .orderBy(asc(customerOrderRefunds.updatedAt))
    .limit(CANDIDATE_LIMIT);

  const shipped = await db
    .select({ id: customerOrders.id })
    .from(customerOrders)
    .where(
      and(
        eq(customerOrders.status, "SHIPPED"),
        eq(customerOrders.paymentMethod, "STRIPE"),
        isNull(customerOrders.shippedEmailSentAt),
        gte(customerOrders.shippedAt, since(ORDER_NOTICE_WINDOW_MS)),
        lt(customerOrders.shippedAt, since(SHIPPED_NOTICE_DELAY_MS)),
        options.within?.orders
      )
    )
    .orderBy(asc(customerOrders.shippedAt))
    .limit(CANDIDATE_LIMIT);

  const shops = await db
    .selectDistinct({ id: guardianApprovals.id, decidedAt: guardianApprovals.decidedAt })
    .from(guardianApprovals)
    .innerJoin(users, eq(guardianApprovals.userId, users.id))
    .innerJoin(sellers, eq(sellers.userId, users.id))
    .innerJoin(campaigns, eq(sellers.campaignId, campaigns.id))
    .where(
      and(
        eq(guardianApprovals.decision, "APPROVED"),
        isNull(guardianApprovals.sellerNotifiedAt),
        gte(guardianApprovals.decidedAt, since(SHOP_OPEN_NOTICE_WINDOW_MS)),
        isNull(users.deletedAt),
        eq(sellers.status, "ACTIVE"),
        inArray(campaigns.status, ["DRAFT", "ACTIVE"]),
        options.within?.users
      )
    )
    .orderBy(asc(guardianApprovals.decidedAt))
    .limit(CANDIDATE_LIMIT);

  const due: Due[] = [
    ...refunds.map((r) => ({ kind: "refunds" as const, id: r.id, send: () => sendRefundNotice(r.id) })),
    ...shipped.map((o) => ({ kind: "shipped" as const, id: o.id, send: () => sendShippedNotice(o.id) })),
    ...shops.map((a) => ({ kind: "shops" as const, id: a.id, send: () => sendShopOpenNotice(a.id) })),
  ];
  const waiting = await resting(due.map((d) => d.id));

  let mailed = false;
  let failuresInRow = 0;
  for (const notice of due) {
    if (waiting.has(notice.id)) continue;
    if (Date.now() - startedAt > RUN_BUDGET_MS) break;
    if (mailed) await pauseBetweenSends();
    const outcome = await notice.send().catch((err: unknown): NoticeOutcome => {
      log.error({ err, kind: notice.kind, id: notice.id }, "beskedet kunde inte behandlas");
      return "failed";
    });
    mailed = outcome !== "skipped";
    if (outcome === "sent") {
      result[notice.kind] += 1;
      failuresInRow = 0;
    }
    if (outcome === "failed") {
      result.failed += 1;
      failuresInRow += 1;
      await rest(notice.id);
      if (failuresInRow >= MAX_CONSECUTIVE_FAILURES) break;
    }
  }
  return result;
}
