import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();

vi.mock("stripe", () => ({
  default: class {
    checkout = { sessions: { create } };
  },
}));

import { createCheckoutSession } from "./stripe";

describe("createCheckoutSession", () => {
  const previousKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_unit_dummy";
    create.mockReset();
    create.mockResolvedValue({
      id: "cs_test_1",
      url: "https://checkout.stripe.test/cs_test_1",
    });
  });

  afterEach(() => {
    if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previousKey;
  });

  it("tar alltid betalt i kronor och stänger av Adaptive Pricing", async () => {
    await createCheckoutSession({
      orderId: "order-1",
      customerEmail: "kund@example.com",
      locale: "sv",
      lineItems: [{ name: "Roots Premiumpaket", quantity: 2, unitAmountOre: 39_900 }],
      successUrl: "https://roots.nu/ok",
      cancelUrl: "https://roots.nu/avbrutet",
      metadata: { site: "https://roots.nu" },
    });

    expect(create).toHaveBeenCalledTimes(1);
    const params = create.mock.calls[0]![0];
    expect(params.currency).toBe("sek");
    expect(params.adaptive_pricing).toEqual({ enabled: false });
    expect(
      params.line_items.every(
        (line: { price_data: { currency: string } }) =>
          line.price_data.currency === "sek"
      )
    ).toBe(true);
  });

  it("erbjuder bara kort, oavsett vad som är påslaget på Stripe-kontot", async () => {
    await createCheckoutSession({
      orderId: "order-2",
      customerEmail: "kund@example.com",
      locale: "sv",
      lineItems: [{ name: "Roots Basicpaket", quantity: 1, unitAmountOre: 29_900 }],
      successUrl: "https://roots.nu/ok",
      cancelUrl: "https://roots.nu/avbrutet",
      metadata: { site: "https://roots.nu" },
    });

    const params = create.mock.calls[0]![0];
    expect(params.payment_method_types).toEqual(["card"]);
    // Automatiska betalsätt och en egen lista går inte ihop hos Stripe.
    expect(params.automatic_payment_methods).toBeUndefined();
    expect(params.payment_method_configuration).toBeUndefined();
  });

  it("skapar en låtsassession i stubbläge utan att anropa Stripe", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    const previousStub = process.env.ROOTS_STRIPE_STUB;
    process.env.ROOTS_STRIPE_STUB = "true";
    try {
      const session = await createCheckoutSession({
        orderId: "order-3",
        customerEmail: "kund@example.com",
        locale: "sv",
        lineItems: [{ name: "Roots Basicpaket", quantity: 1, unitAmountOre: 29_900 }],
        successUrl: "https://roots.nu/ok",
        cancelUrl: "https://roots.nu/avbrutet",
        metadata: { site: "https://roots.nu" },
      });
      expect(session.sessionId).toMatch(/^cs_test_stub_/);
      expect(session.checkoutUrl).toBe("https://roots.nu/ok");
      expect(create).not.toHaveBeenCalled();
    } finally {
      if (previousStub === undefined) delete process.env.ROOTS_STRIPE_STUB;
      else process.env.ROOTS_STRIPE_STUB = previousStub;
    }
  });
});
