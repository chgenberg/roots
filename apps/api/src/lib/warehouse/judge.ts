import { countsAsRevenue, fillText, formatSek } from "@roots/contracts";
import { warehouse } from "../../i18n/texts/warehouse";
import type { StripePaymentState } from "../payments/stripe";
import type { UiLocale } from "../ui-locale";

/**
 * Avstämning av en order mot betalningen hos Stripe, innan den går till
 * lagret: betald, rätt belopp, rätt valuta och inte återbetald.
 */
export const RECONCILE_STATUSES = [
  "OK",
  /** Stämmer med Stripe, men en del är återbetald. En människa avgör vad som ska skickas. */
  "PARTLY_REFUNDED",
  "NOT_PAID",
  "AMOUNT_MISMATCH",
  "CURRENCY_MISMATCH",
  /** Stripe och vi är inte överens om hur mycket som återbetalats. */
  "REFUND_MISMATCH",
  /** Ordern har ingen kortbetalning hos Stripe att stämma av mot. */
  "NO_STRIPE_PAYMENT",
  /** Ordern är inte längre betald hos oss (avbokad, återbetald). */
  "NOT_OPEN",
  "STRIPE_ERROR",
] as const;
export type ReconcileStatus = (typeof RECONCILE_STATUSES)[number];

export interface ReconcileVerdict {
  status: ReconcileStatus;
  /** Siffrorna bakom en avvikelse, för den som ska reda ut den. */
  note: string | null;
}

/** Stämmer ordern, så att den får gå till lagret utan vidare? */
export function isReconciled(status: string | null | undefined): boolean {
  return status === "OK";
}

/** Avvikelser som en människa får godkänna efter att ha tittat på ordern. */
export function needsAcknowledgement(status: string | null | undefined): boolean {
  return status === "PARTLY_REFUNDED";
}

export interface OrderForReconcile {
  id: string;
  status: string;
  paymentMethod: string;
  stripeCheckoutSessionId: string | null;
  totalOre: number;
  refundedOre: number;
}

const notes = warehouse.notes;
const kr = (ore: number) => `${(ore / 100).toFixed(2).replace(".", ",")} kr`;

/**
 * Jämför ordern med läget hos Stripe. `state = null` betyder att Stripe är
 * stubbat (bara utveckling och test), och då finns inget att jämföra med.
 */
export function judgePayment(
  order: OrderForReconcile,
  state: StripePaymentState | null
): ReconcileVerdict {
  if (!countsAsRevenue(order.status)) {
    return { status: "NOT_OPEN", note: fillText(notes.sv.orderStatus, { status: order.status }) };
  }
  if (order.paymentMethod !== "STRIPE" || !order.stripeCheckoutSessionId) {
    return {
      status: "NO_STRIPE_PAYMENT",
      note: fillText(notes.sv.noStripePayment, { method: order.paymentMethod }),
    };
  }
  if (state !== null) {
    if (!state.paid) {
      return { status: "NOT_PAID", note: notes.sv.notPaid };
    }
    if (state.currency !== "SEK") {
      return {
        status: "CURRENCY_MISMATCH",
        note: state.currency
          ? fillText(notes.sv.currency, { currency: state.currency })
          : notes.sv.unknownCurrency,
      };
    }
    if (state.amountTotalOre !== order.totalOre) {
      return {
        status: "AMOUNT_MISMATCH",
        note:
          state.amountTotalOre === null
            ? fillText(notes.sv.unknownAmount, { order: kr(order.totalOre) })
            : fillText(notes.sv.amount, {
                stripe: kr(state.amountTotalOre),
                order: kr(order.totalOre),
              }),
      };
    }
    if (state.amountRefundedOre !== order.refundedOre) {
      return {
        status: "REFUND_MISMATCH",
        note: fillText(notes.sv.refund, {
          stripe: kr(state.amountRefundedOre),
          ours: kr(order.refundedOre),
        }),
      };
    }
  }
  if (order.refundedOre > 0) {
    return {
      status: "PARTLY_REFUNDED",
      note: fillText(notes.sv.partlyRefunded, {
        refunded: kr(order.refundedOre),
        total: kr(order.totalOre),
      }),
    };
  }
  return { status: "OK", note: state === null ? notes.sv.stubbed : null };
}

/** "399,00 kr" → "SEK 399.00", "399,00 SEK". Andra värden lämnas som de är. */
function localizeAmount(value: string, locale: UiLocale): string {
  const match = /^(-?\d+),(\d{2}) kr$/.exec(value);
  if (!match) return value;
  return formatSek(Number(`${match[1]}.${match[2]}`), locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  });
}

/** Känner igen en sparad förklaring på den svenska texten. */
const NOTE_PATTERNS = (Object.keys(notes.sv) as Array<keyof typeof notes.sv>)
  // "Betald i okänd valuta" ska prövas före "Betald i {currency}".
  .sort((a, b) => notes.sv[a].split("{").length - notes.sv[b].split("{").length)
  .map((key) => {
    const names: string[] = [];
    const source = notes.sv[key]
      .replace(/[.*+?^$()|[\]\\]/g, "\\$&")
      .replace(/\{(\w+)\}/g, (_, name: string) => {
        names.push(name);
        return "(.+)";
      });
    return { key, names, pattern: new RegExp(`^${source}$`) };
  });

/** Förklaringen på sidans språk. En text som inte känns igen (Stripes egna fel) visas som den är. */
export function localizeReconcileNote(locale: UiLocale, note: string | null): string | null {
  if (!note || locale === "sv") return note;
  for (const { key, names, pattern } of NOTE_PATTERNS) {
    const match = pattern.exec(note);
    if (!match) continue;
    return fillText(
      notes[locale][key],
      Object.fromEntries(names.map((name, i) => [name, localizeAmount(match[i + 1], locale)]))
    );
  }
  return note;
}
