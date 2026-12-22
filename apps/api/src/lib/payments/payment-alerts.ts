import { createHash } from "node:crypto";
import { sendOpsAlert, clearOpsAlert, type OpsAlertOutcome } from "../monitoring/ops-alert";

/**
 * Larmen kring betalningar. Varje larm gäller en order och skickas en gång
 * för den ordern, hur många gånger felet än upptäcks (webhookens omförsök,
 * nästa körning av avstämningen).
 *
 * Larmen bär bara order-id och belopp. Vem som köpt slås upp i portalen.
 */

const DAY_S = 24 * 60 * 60;
/** Längre än en order kan ligga kvar i avstämningen. */
const ORDER_ALERT_QUIET_S = 30 * DAY_S;
/** Samma takt som driftkontrollens larm. */
const JOB_ALERT_QUIET_S = 4 * 60 * 60;

const JOB_FAILED_KEY = "payment-reconcile-failed";

const ORDERS_PAGE = "Ordern finns under Kundordrar i portalen (/portal/kundordrar).";

function kr(ore: number): string {
  return `${(ore / 100).toLocaleString("sv-SE", {
    minimumFractionDigits: ore % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} kr`;
}

/** Vad en sen betalning gjorde med lagets utbetalning. */
export type LatePaymentPayoutEffect =
  /** Kampanjen är inte avräknad, eller så ändrades inte lagets andel. */
  | { kind: "none" }
  /** Utbetalningen väntade och har räknats om så att ordern är med. */
  | {
      kind: "recalculated";
      payoutId: string;
      before: { totalSalesOre: number; teamShareOre: number; rootsShareOre: number };
      after: { totalSalesOre: number; teamShareOre: number; rootsShareOre: number };
    }
  /**
   * Kampanjen var avräknad utan utbetalning för laget (inget sålt då). En
   * väntande utbetalning har lagts upp.
   */
  | {
      kind: "created";
      payoutId: string;
      after: { totalSalesOre: number; teamShareOre: number; rootsShareOre: number };
    }
  /** Utbetalningen är fakturerad eller betald och har inte rörts. */
  | {
      kind: "locked";
      payoutId: string;
      payoutStatus: "INVOICED" | "PAID";
      paidTeamShareOre: number;
      correctTeamShareOre: number;
      /** Föreningens andel av just den här ordern. */
      orderTeamShareOre: number;
      /** Allt föreningen har kvar att få, utöver det som redan reglerats (aldrig negativt). */
      missingTeamShareOre: number;
      /** Det föreningen ändå fått för mycket, efter tidigare återbetalningar (aldrig negativt). */
      overpaidTeamShareOre: number;
    };

function lockedPayoutLines(
  payout: Extract<LatePaymentPayoutEffect, { kind: "locked" }>
): string[] {
  const balance =
    payout.missingTeamShareOre > 0
      ? `Sammanlagt har föreningen ${kr(payout.missingTeamShareOre)} kvar att få utöver utbetalningen, och det behöver regleras för hand.`
      : payout.overpaidTeamShareOre > 0
        ? `Sammanlagt har föreningen ändå fått ${kr(payout.overpaidTeamShareOre)} för mycket, eftersom en order återbetalats tidigare. Det behöver regleras för hand.`
        : "Sammanlagt stämmer det föreningen fått, så ingenting behöver betalas. Flaggan behöver ändå kvitteras.";
  return [
    `Betalningen kom efter att lagets utbetalning ${payout.payoutStatus === "PAID" ? "betalats ut" : "fakturerats"}. Utbetalningen har inte ändrats.`,
    `Föreningens andel av ordern är ${kr(payout.orderTeamShareOre)}. ${balance}`,
    "Utbetalningen är flaggad under Utbetalningar i portalen (/portal/utbetalningar) och på Idag tills mellanskillnaden är reglerad och kvitterad.",
  ];
}

export interface RepairedOrder {
  orderId: string;
  totalOre: number;
  payout: LatePaymentPayoutEffect;
  /** Köparens bekräftelse gick inte iväg. Avstämningen skickar den före larmet. */
  confirmationFailed: boolean;
}

function repairedOrderLines(order: RepairedOrder): string[] {
  const lines = [
    `Order ${order.orderId} på ${kr(order.totalOre)} var betald hos Stripe men låg som obetald hos oss.`,
  ];
  if (order.payout.kind === "recalculated") {
    lines.push(
      `Kampanjen var redan avräknad. Lagets väntande utbetalning är omräknad från ${kr(order.payout.before.teamShareOre)} till ${kr(order.payout.after.teamShareOre)}.`
    );
  }
  if (order.payout.kind === "created") {
    lines.push(
      `Kampanjen var redan avräknad, och laget hade då ingen försäljning. En väntande utbetalning på ${kr(order.payout.after.teamShareOre)} är upplagd för laget.`
    );
  }
  if (order.payout.kind === "locked") {
    lines.push(...lockedPayoutLines(order.payout));
  }
  return lines;
}

/**
 * Avstämningen hittade ordrar som var betalda hos Stripe men obetalda hos
 * oss. Ett larm per omgång, med en rad per order. Kom en betalning efter
 * avräkningen står det vid den ordern.
 */
export function alertOrdersRepaired(orders: RepairedOrder[]): Promise<OpsAlertOutcome> {
  const many = orders.length > 1;
  const unconfirmed = orders.filter((o) => o.confirmationFailed).length;
  const lines = orders.flatMap(repairedOrderLines);
  lines.push(
    many
      ? "Avstämningen har markerat dem som betalda, och de går vidare till lagerkön."
      : "Avstämningen har markerat den som betald, och den går vidare till lagerkön."
  );
  lines.push(
    unconfirmed === 0
      ? many
        ? "Köparna har fått sin bekräftelse."
        : "Köparen har fått sin bekräftelse."
      : `Bekräftelsen gick inte iväg till ${unconfirmed === orders.length ? (many ? "köparna" : "köparen") : `${unconfirmed} av köparna`}. Avstämningen försöker igen under ett dygn.`
  );
  lines.push(ORDERS_PAGE);
  const ids = orders.map((o) => o.orderId).sort();
  return sendOpsAlert({
    key: `order-repaired:${createHash("sha256").update(ids.join(",")).digest("hex").slice(0, 32)}`,
    // En låst utbetalning betyder pengar som föreningen inte fått.
    severity: orders.some((o) => o.payout.kind === "locked") ? "critical" : "warning",
    title: many
      ? `${orders.length} betalda ordrar låg som obetalda och har lagats`
      : "En betald order låg som obetald och har lagats",
    lines,
    quietSeconds: ORDER_ALERT_QUIET_S,
  });
}

/**
 * Stripe har tagit betalt för en väntande order, men pengar har redan gått
 * tillbaka till kunden. Ordern har inte markerats som betald.
 */
export function alertPaidButRefunded(input: {
  orderId: string;
  stripeAmountOre: number | null;
  refundedOre: number;
}): Promise<OpsAlertOutcome> {
  const amount = input.stripeAmountOre === null ? "ett belopp" : kr(input.stripeAmountOre);
  return sendOpsAlert({
    key: `order-paid-refunded:${input.orderId}`,
    severity: "critical",
    title: "Betalning som redan är återbetald i Stripe",
    lines: [
      `Stripe har tagit emot ${amount} för order ${input.orderId} och har redan betalat tillbaka ${kr(input.refundedOre)}.`,
      "Ordern låg som obetald hos oss och har inte markerats som betald. Den går inte till lagret och räknas inte i föreningens andel.",
      "Kontrollera betalningen i Stripe och avgör om köparen ska ha sin beställning.",
      ORDERS_PAGE,
    ],
    quietSeconds: ORDER_ALERT_QUIET_S,
  });
}

/** Stripe har tagit ett annat belopp eller en annan valuta än ordern säger. */
export function alertAmountMismatch(input: {
  orderId: string;
  expectedOre: number;
  stripeAmountOre: number | null;
  stripeCurrency: string | null;
}): Promise<OpsAlertOutcome> {
  const stripeAmount =
    input.stripeAmountOre === null
      ? "ett okänt belopp"
      : input.stripeCurrency && input.stripeCurrency !== "SEK"
        ? `${(input.stripeAmountOre / 100).toLocaleString("sv-SE")} ${input.stripeCurrency}`
        : kr(input.stripeAmountOre);
  return sendOpsAlert({
    key: `order-amount-mismatch:${input.orderId}`,
    severity: "critical",
    title: "Betalt belopp stämmer inte med ordern",
    lines: [
      `Order ${input.orderId} är på ${kr(input.expectedOre)}, men Stripe har tagit emot ${stripeAmount}.`,
      "Ordern har inte markerats som betald och går inte till lagret. Kontrollera betalningen i Stripe och betala tillbaka om den är fel.",
      ORDERS_PAGE,
    ],
    quietSeconds: ORDER_ALERT_QUIET_S,
  });
}

/** Stripe har tagit betalt för en order som redan är stängd hos oss. */
export function alertPaidAfterClosed(input: {
  orderId: string;
  status: string;
  stripeAmountOre: number | null;
}): Promise<OpsAlertOutcome> {
  const amount =
    input.stripeAmountOre === null ? "ett belopp" : kr(input.stripeAmountOre);
  return sendOpsAlert({
    key: `order-paid-after-closed:${input.orderId}`,
    severity: "critical",
    title: "Betalning för en stängd order",
    lines: [
      `Stripe har tagit emot ${amount} för order ${input.orderId}, som är stängd hos oss (status ${input.status}).`,
      "Köparen har betalat utan att få någon order. Betala tillbaka i Stripe eller hör av er till köparen.",
    ],
    quietSeconds: ORDER_ALERT_QUIET_S,
  });
}

/**
 * En order blev betald efter att lagets utbetalning fakturerats eller
 * betalats, och beskedet kom via kvittosidan eller webhooken. (Lagar
 * avstämningen ordern står samma sak i dess eget larm.)
 */
export function alertPaidAfterPayout(input: {
  orderId: string;
  totalOre: number;
  payout: Extract<LatePaymentPayoutEffect, { kind: "locked" }>;
}): Promise<OpsAlertOutcome> {
  return sendOpsAlert({
    key: `order-paid-after-payout:${input.orderId}`,
    severity: "critical",
    title: "Order betald efter att utbetalningen var klar",
    lines: [
      `Order ${input.orderId} på ${kr(input.totalOre)} är betald.`,
      ...lockedPayoutLines(input.payout),
    ],
    quietSeconds: ORDER_ALERT_QUIET_S,
  });
}

/** Avstämningen mot Stripe gick inte att köra. */
export function alertReconcileJobFailed(input: {
  reason: string;
  pending: number;
}): Promise<OpsAlertOutcome> {
  return sendOpsAlert({
    key: JOB_FAILED_KEY,
    severity: "critical",
    title: "Avstämningen av obetalda ordrar mot Stripe fungerar inte",
    lines: [
      `Jobbet som fångar betalda ordrar som ligger som obetalda har misslyckats två omgångar i rad: ${input.reason}`,
      input.pending > 0
        ? `${input.pending} ordrar väntar på att stämmas av. En köpare som stängt fliken före kvittot får varken bekräftelse eller paket förrän det fungerar igen.`
        : "En köpare som stänger fliken före kvittot får varken bekräftelse eller paket förrän det fungerar igen.",
      "Samma larm skickas igen tidigast om fyra timmar.",
    ],
    quietSeconds: JOB_ALERT_QUIET_S,
  });
}

/** Jobbet fungerar igen, så nästa fel larmar direkt. */
export function clearReconcileJobFailed(): Promise<void> {
  return clearOpsAlert(JOB_FAILED_KEY);
}
