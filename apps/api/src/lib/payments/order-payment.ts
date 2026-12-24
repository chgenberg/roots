import { and, eq, isNull } from "drizzle-orm";
import { db } from "@roots/db";
import {
  sellers,
  products,
  campaigns,
  customerOrders,
  customerOrderLines,
  payouts,
  teams,
  organizations,
} from "@roots/db/schema";
import { countsAsRevenue } from "@roots/contracts";
import type { StripeSessionSnapshot } from "./stripe";
import {
  alertAmountMismatch,
  alertPaidAfterClosed,
  alertPaidAfterPayout,
  alertPaidButRefunded,
  type LatePaymentPayoutEffect,
} from "./payment-alerts";
import { localizedProductName } from "../product-i18n";
import { getEmailSender } from "../email";
import { orderConfirmationEmail } from "../email/templates";
import { childLogger } from "../logger";
import { auditLog, requestContext } from "../audit";
import { noteConductorEvent } from "../orchestrator/conductor-rules";
import { issueOrderViewToken, ORDER_VIEW_TOKEN_TTL_S } from "../order-view-tokens";
import { isEmailPaused } from "../orchestrator/probes";
import { stockholmDateIso } from "../date";
import { localizeDemoOrgName, localizeDemoTeamName } from "../demo-i18n";
import { upcomingDeliveryDate } from "../shop-availability";
import {
  computeTeamSettlement,
  lockCampaignSettlement,
  payoutReviewState,
} from "../settlement/compute";
import { mailLocale } from "../mail-locale";
import { buyerFacingSellerName } from "../stored-text";
import type { UiLocale } from "../ui-locale";

/**
 * Vägen från Stripes besked till en betald eller stängd order.
 *
 * Tre saker kan komma med beskedet: webhooken, kvittosidans kontroll och
 * avstämningen av obetalda ordrar (`reconcile-unpaid.ts`). Alla går genom
 * funktionerna här, så att en betalning räknas en gång, beloppet alltid
 * kontrolleras mot ordern och bekräftelsen skickas en gång, oavsett vem som
 * hinner först.
 */

const log = childLogger("checkout");

type OrderRow = typeof customerOrders.$inferSelect;

export type StripePaymentSource =
  | "stripe_webhook"
  | "confirm_polling"
  | "reconcile_job";

type Header = (name: string) => string | undefined;

/** För anrop utan HTTP-förfrågan bakom sig (schemalagda jobb). */
export const noRequestHeaders: Header = () => undefined;

/**
 * MASTERPLAN_01 KC1.7 + P2.17 (audit 2026-05-26): order-confirmation
 * måste skickas oavsett om PAID-transitionen sker via Stripe-webhook
 * eller /confirm-polling, men aldrig dubbelt — inte ens med två
 * API-replicas som race:ar på samma PAID-händelse.
 *
 * Tidigare gjordes dedup av en process-local Set vilket inte
 * skyddade mot andra processer. Nu gör vi en konditional UPDATE
 * `SET confirmation_email_sent_at = now() WHERE id = $1 AND
 * confirmation_email_sent_at IS NULL` och skickar bara mailet om
 * raden ändrades. Det är atomiskt över processer.
 */
export type ConfirmationOutcome =
  /** Mejlet gick iväg nu. */
  | "sent"
  /** Inget att skicka: redan skickat, inte betald, eller mejlen är pausade. */
  | "skipped"
  /** Utskicket misslyckades. Markeringen är borttagen, så att det kan tas om. */
  | "failed";

export async function sendOrderConfirmationIfNeeded(
  orderId: string,
  /** Språket hos den som frågar. Används bara när ordern saknar eget. */
  causedBy?: UiLocale
): Promise<ConfirmationOutcome> {
  const [order] = await db
    .select()
    .from(customerOrders)
    .where(eq(customerOrders.id, orderId))
    .limit(1);
  if (!order || !order.customerEmail) return "skipped";
  // Även en order som hunnit skickas ska få sitt kvitto, om det dröjt.
  if (!countsAsRevenue(order.status)) return "skipped";
  if (order.confirmationEmailSentAt) return "skipped";
  if (isEmailPaused()) {
    log.info({ orderId }, "Order confirmation skipped — email paused");
    return "skipped";
  }

  // P2.17: atomisk "ta first dibs på mailet". Det är OK att vi sätter
  // sent_at innan mailet faktiskt går iväg — alternativet (sätt efter)
  // race:ar dubbelmail om båda replicas hinner select:a.
  //
  // Scout fix 2026-05-26 (DB HIGH-002): claim:en sparas så att vi vid
  // send-failure kan rollback:a EXAKT den här claim:en (WHERE
  // confirmation_email_sent_at = claimedAt) istället för att blint
  // sätta NULL och clobbra en eventuell parallell successfull claim.
  const claimedAt = new Date();
  const claimed = await db
    .update(customerOrders)
    .set({ confirmationEmailSentAt: claimedAt })
    .where(
      and(
        eq(customerOrders.id, orderId),
        isNull(customerOrders.confirmationEmailSentAt)
      )
    )
    .returning({ id: customerOrders.id });
  if (claimed.length === 0) return "skipped";

  const locale = mailLocale(order.locale, causedBy);
  try {
    const orderLines = await db
      .select({
        name: products.name,
        slug: products.slug,
        sku: products.sku,
        qty: customerOrderLines.qty,
        unitPriceOre: customerOrderLines.unitPriceOre,
      })
      .from(customerOrderLines)
      .innerJoin(products, eq(customerOrderLines.productId, products.id))
      .where(eq(customerOrderLines.orderId, order.id));

    const [seller] = await db
      .select()
      .from(sellers)
      .where(eq(sellers.id, order.sellerId))
      .limit(1);
    const [team] = await db
      .select({ name: teams.name, associationName: organizations.name })
      .from(teams)
      .innerJoin(organizations, eq(teams.orgId, organizations.id))
      .where(eq(teams.id, order.teamId))
      .limit(1);
    const [campaign] = await db
      .select({ deliveryDate: campaigns.deliveryDate })
      .from(campaigns)
      .where(eq(campaigns.id, order.campaignId))
      .limit(1);

    const result = await getEmailSender().sendEmail({
      to: order.customerEmail,
      idempotencyKey: `order-confirmation-${order.id}`,
      ...orderConfirmationEmail({
        customerName: order.customerName,
        orderId: order.id,
        totalOre: order.totalOre,
        shippingOre: order.shippingOre,
        shopSlug: seller?.shopSlug || "",
        deliveryType: order.deliveryType === "DIRECT" ? "DIRECT" : "BULK",
        shippingAddress:
          order.deliveryType === "DIRECT"
            ? {
                line1: order.shippingAddressLine1,
                line2: order.shippingAddressLine2,
                postalCode: order.shippingPostalCode,
                city: order.shippingCity,
              }
            : null,
        sellerName: buyerFacingSellerName(seller?.displayName),
        teamName: team ? localizeDemoTeamName(locale, team.name) : null,
        associationName: team ? localizeDemoOrgName(locale, team.associationName) : null,
        deliveryDate: upcomingDeliveryDate(campaign?.deliveryDate, stockholmDateIso()),
        items: orderLines.map((l) => ({
          name: localizedProductName(locale, {
            slug: l.slug,
            sku: l.sku,
            fallback: l.name,
          }),
          qty: l.qty,
          unitPriceOre: l.unitPriceOre,
        })),
        // P1.5: signera order-status-länken så den inte är åtkomlig
        // för någon annan än mailmottagaren.
        viewToken: issueOrderViewToken(
          order.id,
          ORDER_VIEW_TOKEN_TTL_S,
          order.paidAt ?? undefined
        ),
        locale,
      }),
    });
    // Scout fix 2026-05-26 (Integration CRIT-email): MockEmailSender
    // returnerar { success: true } även när inget skickas, och Resend
    // returnerar { success: false } vid 4xx/5xx istället för att kasta.
    // Utan kontrollen rullas claim:en inte tillbaka och kunden får aldrig
    // sitt kvitto.
    if (!result?.success) {
      throw new Error(result?.error || "Email provider returned success=false");
    }
    return "sent";
  } catch (err) {
    // P2.17: vid send-failure, rollback:a vår claim så att en retry
    // kan försöka igen. Scout fix 2026-05-26 (DB HIGH-002): jämför mot
    // exakt claimedAt så vi inte skriver över en parallell successfull
    // claim (annars skickas mailet två gånger).
    await db
      .update(customerOrders)
      .set({ confirmationEmailSentAt: null })
      .where(
        and(
          eq(customerOrders.id, order.id),
          eq(customerOrders.confirmationEmailSentAt, claimedAt)
        )
      )
      .catch(() => {});
    log.error({ err, orderId }, "Order confirmation email failed");
    return "failed";
  }
}

/**
 * Flyttar ordern till betald och håller lagets utbetalning i takt, i en
 * transaktion.
 *
 * Låset är samma som avräkning, återbetalning och avbokning tar, och i
 * samma ordning: kampanjen, utbetalningsraden, sedan ordern. En avräkning
 * som pågår hinner alltså klart först, och då syns dess utbetalning här.
 *
 * Är kampanjen redan avräknad kom betalningen för sent för avräkningen, som
 * inte går att köra om. Då måste utbetalningen följa med här, annars får
 * föreningen aldrig sin andel av ordern:
 *
 *   - väntande utbetalning: räknas om så att ordern är med;
 *   - ingen utbetalning (laget hade inget sålt vid avräkningen): en
 *     väntande läggs upp, som avräkningen hade gjort;
 *   - fakturerad eller betald: beloppen rörs inte. Utbetalningen flaggas
 *     (`review_required_at`), det larmas, och en människa reglerar saken.
 *
 * Att betala ut gör alltid en människa.
 */
async function transitionToPaid(
  order: OrderRow,
  snapshot: StripeSessionSnapshot
): Promise<{ paid: false } | { paid: true; payout: LatePaymentPayoutEffect }> {
  return db.transaction(async (tx) => {
    await lockCampaignSettlement(tx, order.campaignId);
    const [payout] = await tx
      .select()
      .from(payouts)
      .where(
        and(eq(payouts.campaignId, order.campaignId), eq(payouts.teamId, order.teamId))
      )
      .for("update")
      .limit(1);
    const [campaign] = await tx
      .select({ status: campaigns.status, orgId: campaigns.orgId })
      .from(campaigns)
      .where(eq(campaigns.id, order.campaignId))
      .limit(1);
    const settled = !!payout || campaign?.status === "SETTLED";

    // Lagets andel före betalningen, så att det går att säga vad just den
    // här ordern lägger till. Behövs bara när kampanjen redan är avräknad.
    const before = settled
      ? await computeTeamSettlement(tx, order.campaignId, order.teamId)
      : null;

    const now = new Date();
    // Stripes tid för betalningen när svaret bär den. En order som lagas i
    // efterhand ska stå på dagen kunden betalade, inte dagen vi märkte det.
    const paidAt =
      snapshot.paidAt && snapshot.paidAt.getTime() <= now.getTime() ? snapshot.paidAt : now;
    const updated = await tx
      .update(customerOrders)
      .set({
        status: "PAID",
        selectedPaymentMethod: snapshot.selectedPaymentMethod,
        paidAt,
        updatedAt: now,
      })
      .where(
        and(eq(customerOrders.id, order.id), eq(customerOrders.status, "PENDING"))
      )
      .returning({ id: customerOrders.id });
    if (updated.length === 0) return { paid: false as const };
    if (!before) return { paid: true as const, payout: { kind: "none" as const } };

    const current = await computeTeamSettlement(tx, order.campaignId, order.teamId);
    const amounts = {
      totalSalesOre: current.totalSalesOre,
      teamShareOre: current.teamShareOre,
      rootsShareOre: current.rootsShareOre,
    };

    if (!payout) {
      if (!campaign || current.totalSalesOre === 0) {
        return { paid: true as const, payout: { kind: "none" as const } };
      }
      const [created] = await tx
        .insert(payouts)
        .values({
          campaignId: order.campaignId,
          orgId: campaign.orgId,
          teamId: order.teamId,
          ...amounts,
          status: "PENDING",
        })
        .returning({ id: payouts.id });
      return {
        paid: true as const,
        payout: { kind: "created" as const, payoutId: created.id, after: amounts },
      };
    }

    if (payout.status !== "PENDING") {
      // Belopp och status rörs inte. Flaggan gör att utbetalningen syns som
      // underbetald på /portal/utbetalningar och i Idag tills någon reglerat
      // mellanskillnaden och kvitterat, på samma sätt som en återbetalning
      // efter utbetalningen.
      if (current.teamShareOre !== before.teamShareOre) {
        await tx
          .update(payouts)
          .set({ reviewRequiredAt: now })
          .where(eq(payouts.id, payout.id));
      }
      const review = payoutReviewState(payout, current);
      return {
        paid: true as const,
        payout: {
          kind: "locked" as const,
          payoutId: payout.id,
          payoutStatus: payout.status as "INVOICED" | "PAID",
          paidTeamShareOre: payout.teamShareOre,
          correctTeamShareOre: current.teamShareOre,
          orderTeamShareOre: Math.max(0, current.teamShareOre - before.teamShareOre),
          missingTeamShareOre: review.outstandingUnderpaidOre,
          overpaidTeamShareOre: review.outstandingOre,
        },
      };
    }

    const unchanged =
      payout.totalSalesOre === current.totalSalesOre &&
      payout.teamShareOre === current.teamShareOre &&
      payout.rootsShareOre === current.rootsShareOre;
    if (unchanged) return { paid: true as const, payout: { kind: "none" as const } };

    await tx
      .update(payouts)
      .set({ ...amounts, updatedAt: now })
      .where(and(eq(payouts.id, payout.id), eq(payouts.status, "PENDING")));
    return {
      paid: true as const,
      payout: {
        kind: "recalculated" as const,
        payoutId: payout.id,
        before: {
          totalSalesOre: payout.totalSalesOre,
          teamShareOre: payout.teamShareOre,
          rootsShareOre: payout.rootsShareOre,
        },
        after: amounts,
      },
    };
  });
}

export type MarkPaidResult =
  | { outcome: "paid"; payout: LatePaymentPayoutEffect }
  | { outcome: "already" }
  | { outcome: "mismatch" }
  /**
   * Betald hos Stripe, men pengar har redan gått tillbaka till kunden
   * (någon har återbetalat i Stripes panel). Ordern lämnas obetald och
   * det larmas: en människa avgör vad som gäller.
   */
  | { outcome: "refunded" };

/**
 * Avstämningen skickar mejl i följd och väntar in vart och ett, så att den
 * kan hålla Resends takt. Kvittosidan och webhooken svarar utan att vänta.
 */
async function deliver(source: StripePaymentSource, mail: Promise<unknown>): Promise<void> {
  const settled = mail.catch(() => undefined);
  if (source === "reconcile_job") await settled;
}

export async function markOrderPaidFromStripe(opts: {
  order: OrderRow;
  snapshot: StripeSessionSnapshot;
  source: StripePaymentSource;
  header: Header;
}): Promise<MarkPaidResult> {
  const { order, snapshot, source, header } = opts;

  if (
    snapshot.amountTotalOre !== null &&
    snapshot.amountTotalOre !== order.totalOre
  ) {
    log.error(
      {
        orderId: order.id,
        stripeAmount: snapshot.amountTotalOre,
        expectedAmount: order.totalOre,
        source,
      },
      "Stripe amount mismatch — refusing PAID transition"
    );
    if (order.status === "PENDING") {
      await db
        .update(customerOrders)
        .set({ status: "FAILED", updatedAt: new Date() })
        .where(
          and(
            eq(customerOrders.id, order.id),
            eq(customerOrders.status, "PENDING")
          )
        );
    }
    void auditLog({
      userId: null,
      action: "order.failed",
      entityType: "customer_order",
      entityId: order.id,
      meta: {
        ...requestContext(header),
        reason: "stripe_amount_mismatch",
        source,
        stripeSessionId: snapshot.sessionId,
        stripeAmountOre: snapshot.amountTotalOre,
        expectedAmountOre: order.totalOre,
        orgId: order.orgId,
      },
    });
    void noteConductorEvent("order.failed", order.id);
    await deliver(
      source,
      alertAmountMismatch({
        orderId: order.id,
        expectedOre: order.totalOre,
        stripeAmountOre: snapshot.amountTotalOre,
        stripeCurrency: snapshot.currency,
      })
    );
    return { outcome: "mismatch" };
  }

  if (snapshot.currency && snapshot.currency !== "SEK") {
    log.error(
      { orderId: order.id, currency: snapshot.currency, source },
      "Stripe currency mismatch — refusing PAID transition"
    );
    await deliver(
      source,
      alertAmountMismatch({
        orderId: order.id,
        expectedOre: order.totalOre,
        stripeAmountOre: snapshot.amountTotalOre,
        stripeCurrency: snapshot.currency,
      })
    );
    return { outcome: "mismatch" };
  }

  // En väntande order som Stripe redan betalat tillbaka på har lösts utanför
  // portalen (oftast i Stripes panel, när ordern såg obetald ut). Markerades
  // den betald skulle den gå till lagret och räknas i föreningens andel.
  // En återbetalning gjord från portalen gäller alltid en order som redan
  // är betald hos oss, och når aldrig hit.
  if (
    order.status === "PENDING" &&
    snapshot.amountRefundedOre !== null &&
    snapshot.amountRefundedOre > 0
  ) {
    log.error(
      {
        orderId: order.id,
        stripeSessionId: snapshot.sessionId,
        stripeAmountOre: snapshot.amountTotalOre,
        stripeRefundedOre: snapshot.amountRefundedOre,
        source,
      },
      "Stripe reports a payment that is already refunded — refusing PAID transition"
    );
    void auditLog({
      userId: null,
      action: "order.paid_refunded_in_stripe",
      entityType: "customer_order",
      entityId: order.id,
      meta: {
        ...requestContext(header),
        source,
        stripeSessionId: snapshot.sessionId,
        stripeAmountOre: snapshot.amountTotalOre,
        stripeRefundedOre: snapshot.amountRefundedOre,
        orgId: order.orgId,
      },
    });
    await deliver(
      source,
      alertPaidButRefunded({
        orderId: order.id,
        stripeAmountOre: snapshot.amountTotalOre,
        refundedOre: snapshot.amountRefundedOre,
      })
    );
    return { outcome: "refunded" };
  }

  const transition = await transitionToPaid(order, snapshot);

  if (!transition.paid) {
    // Vanligast är att ordern redan är betald (webhook och polling möts).
    // Men är den stängd har kortet dragits för en order som inte finns
    // kvar, och det får aldrig passera tyst: någon måste betala tillbaka.
    const [current] = await db
      .select({
        status: customerOrders.status,
        totalOre: customerOrders.totalOre,
        refundedOre: customerOrders.refundedOre,
      })
      .from(customerOrders)
      .where(eq(customerOrders.id, order.id))
      .limit(1);
    // En order som betalats och sedan återbetalats i sin helhet är stängd på
    // rätt sätt. Larmet gäller ordrar som stängts utan att pengarna gått
    // tillbaka.
    const refundedInFull =
      current?.status === "REFUNDED" && current.refundedOre >= current.totalOre;
    if (
      current &&
      !countsAsRevenue(current.status) &&
      current.status !== "PENDING" &&
      !refundedInFull
    ) {
      log.error(
        { orderId: order.id, status: current.status, source, stripeSessionId: snapshot.sessionId },
        "Stripe reports a payment for an order that is closed — the customer has paid and must be refunded"
      );
      void auditLog({
        userId: null,
        action: "order.paid_after_closed",
        entityType: "customer_order",
        entityId: order.id,
        meta: {
          ...requestContext(header),
          source,
          status: current.status,
          stripeSessionId: snapshot.sessionId,
          stripeAmountOre: snapshot.amountTotalOre,
          orgId: order.orgId,
        },
      });
      void noteConductorEvent("order.failed", order.id);
      await deliver(
        source,
        alertPaidAfterClosed({
          orderId: order.id,
          status: current.status,
          stripeAmountOre: snapshot.amountTotalOre,
        })
      );
    }
    return { outcome: "already" };
  }

  void auditLog({
    userId: null,
    action: "order.paid",
    entityType: "customer_order",
    entityId: order.id,
    meta: {
      ...requestContext(header),
      source,
      stripeSessionId: snapshot.sessionId,
      orgId: order.orgId,
      totalOre: order.totalOre,
      stripeAmountOre: snapshot.amountTotalOre,
      ...(transition.payout.kind === "none" ? {} : { payout: transition.payout }),
    },
  });

  if (transition.payout.kind === "locked") {
    log.error(
      {
        orderId: order.id,
        payoutId: transition.payout.payoutId,
        payoutStatus: transition.payout.payoutStatus,
        missingTeamShareOre: transition.payout.missingTeamShareOre,
        source,
      },
      "Order paid after the team's payout was invoiced or paid — payout left untouched"
    );
    // Avstämningen larmar själv om ordern den lagat, med det här i samma
    // larm, så att en order aldrig ger två.
    if (source !== "reconcile_job") {
      void alertPaidAfterPayout({
        orderId: order.id,
        totalOre: order.totalOre,
        payout: transition.payout,
      });
    }
  }

  // Avstämningen skickar bekräftelsen själv, en i taget och med paus mellan
  // mejlen (`reconcile-unpaid.ts`).
  if (source !== "reconcile_job") {
    sendOrderConfirmationIfNeeded(order.id, snapshot.locale).catch(() => {});
  }
  void noteConductorEvent("order.paid", order.id);
  return { outcome: "paid", payout: transition.payout };
}

export async function markOrderFailedFromStripe(opts: {
  order: OrderRow;
  snapshot: Pick<StripeSessionSnapshot, "sessionId">;
  source: StripePaymentSource;
  reason: "stripe_expired" | "stripe_payment_failed" | "stripe_session_unknown";
  header: Header;
}): Promise<"failed" | "already"> {
  const { order, snapshot, source, reason, header } = opts;
  if (order.status !== "PENDING") return "already";

  const updated = await db
    .update(customerOrders)
    .set({ status: "FAILED", updatedAt: new Date() })
    .where(
      and(eq(customerOrders.id, order.id), eq(customerOrders.status, "PENDING"))
    )
    .returning({ id: customerOrders.id });

  if (updated.length === 0) return "already";

  void noteConductorEvent("order.failed", order.id);
  void auditLog({
    userId: null,
    action: "order.failed",
    entityType: "customer_order",
    entityId: order.id,
    meta: {
      ...requestContext(header),
      reason,
      source,
      stripeSessionId: snapshot.sessionId,
      orgId: order.orgId,
    },
  });
  return "failed";
}

export type SessionCheckResult =
  | MarkPaidResult
  /** Betalsidan har stängt utan betalning. Ordern är stängd. */
  | { outcome: "expired" }
  /** Betalsidan är öppen och obetald. Ordern väntar vidare. */
  | { outcome: "open" };

/**
 * Tillämpar Stripes läge för sessionen på en order som väntar på betalning.
 * Kvittosidan och avstämningen frågar båda Stripe själva och går sedan hit.
 */
export async function applyStripeSessionToPendingOrder(opts: {
  order: OrderRow;
  snapshot: StripeSessionSnapshot;
  source: StripePaymentSource;
  header: Header;
}): Promise<SessionCheckResult> {
  const { order, snapshot, source, header } = opts;
  if (snapshot.paid) {
    return markOrderPaidFromStripe({ order, snapshot, source, header });
  }
  if (snapshot.expired) {
    const result = await markOrderFailedFromStripe({
      order,
      snapshot,
      source,
      reason: "stripe_expired",
      header,
    });
    return result === "failed" ? { outcome: "expired" } : { outcome: "already" };
  }
  return { outcome: "open" };
}
