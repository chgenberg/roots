import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import {
  isStripeFailEvent,
  isStripePaidEvent,
  localeFromCheckout,
  snapshotFromSession,
  snapshotFromWebhookEvent,
} from "./stripe";

function session(
  overrides: Partial<Stripe.Checkout.Session> = {}
): Stripe.Checkout.Session {
  return {
    id: "cs_test_123",
    object: "checkout.session",
    payment_status: "paid",
    status: "complete",
    amount_total: 19900,
    currency: "sek",
    locale: "sv",
    client_reference_id: "order-1",
    metadata: { orderId: "order-1", locale: "sv" },
    payment_method_types: ["card"],
    payment_intent: "pi_test_1",
    ...overrides,
  } as Stripe.Checkout.Session;
}

describe("localeFromCheckout", () => {
  it("ger sajtens språk, även när Stripe skriver det på sitt sätt", () => {
    expect(["sv", "en", "en-GB", "da", "nb", "fi"].map(localeFromCheckout)).toEqual([
      "sv",
      "en",
      "en",
      "da",
      "no",
      "fi",
    ]);
  });

  it("blir svenska när språket saknas eller är okänt", () => {
    expect([null, undefined, "", "auto", "de"].map(localeFromCheckout)).toEqual(
      Array(5).fill("sv")
    );
  });
});

describe("stripe checkout helpers", () => {
  it("classifies paid and failed webhook events", () => {
    expect(isStripePaidEvent("checkout.session.completed")).toBe(true);
    expect(isStripePaidEvent("checkout.session.async_payment_succeeded")).toBe(
      true
    );
    expect(isStripeFailEvent("checkout.session.expired")).toBe(true);
    expect(isStripeFailEvent("checkout.session.async_payment_failed")).toBe(
      true
    );
    expect(isStripePaidEvent("customer.created")).toBe(false);
  });

  it("reads order id, amount and currency from a session", () => {
    const snap = snapshotFromSession(session());
    expect(snap.sessionId).toBe("cs_test_123");
    expect(snap.orderId).toBe("order-1");
    expect(snap.paid).toBe(true);
    expect(snap.expired).toBe(false);
    expect(snap.amountTotalOre).toBe(19900);
    expect(snap.currency).toBe("SEK");
    expect(snap.selectedPaymentMethod).toBe("card");
    expect(snap.locale).toBe("sv");
  });

  it("marks expired unpaid sessions", () => {
    const snap = snapshotFromSession(
      session({
        payment_status: "unpaid",
        status: "expired",
      })
    );
    expect(snap.paid).toBe(false);
    expect(snap.expired).toBe(true);
  });

  it("reads the payment time and the refunded amount from the expanded charge", () => {
    const snap = snapshotFromSession(
      session({
        payment_intent: {
          id: "pi_test_1",
          object: "payment_intent",
          payment_method: { id: "pm_1", type: "card" },
          latest_charge: {
            id: "ch_1",
            object: "charge",
            created: 1_765_530_000,
            amount_refunded: 5_000,
          },
        } as unknown as Stripe.PaymentIntent,
      })
    );
    expect(snap.paymentIntentId).toBe("pi_test_1");
    expect(snap.paidAt?.toISOString()).toBe(new Date(1_765_530_000 * 1000).toISOString());
    expect(snap.amountRefundedOre).toBe(5_000);
  });

  it("knows nothing about refunds or payment time without the expanded charge", () => {
    const snap = snapshotFromSession(session());
    expect(snap.paidAt).toBeNull();
    expect(snap.amountRefundedOre).toBeNull();
  });

  it("uses the event time as payment time for a paid webhook", () => {
    const snap = snapshotFromWebhookEvent({
      id: "evt_2",
      type: "checkout.session.completed",
      created: 1_765_530_123,
      data: { object: session() },
    } as unknown as Stripe.Event);
    expect(snap?.paidAt?.toISOString()).toBe(new Date(1_765_530_123 * 1000).toISOString());
    expect(snap?.amountRefundedOre).toBeNull();
  });

  it("ignores unrelated webhook events", () => {
    expect(
      snapshotFromWebhookEvent({
        id: "evt_1",
        type: "customer.created",
        data: { object: session() },
      } as unknown as Stripe.Event)
    ).toBeNull();
  });
});
