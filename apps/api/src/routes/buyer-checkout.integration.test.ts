/**
 * INTEGRATIONSTEST — det köparen möter i butiken, kassan och på ordersidan:
 * begripliga fel i stället för tekniska, en order med samma betalsida när
 * köpet skickas två gånger, och vem köparen stöttar.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

const stripe = vi.hoisted(() => ({ delayMs: 0, fail: false }));

vi.mock("../lib/payments/stripe", async (importOriginal) => {
  const original = await importOriginal<typeof import("../lib/payments/stripe")>();
  return {
    ...original,
    createCheckoutSession: async (
      input: Parameters<typeof original.createCheckoutSession>[0]
    ) => {
      await new Promise((resolve) => setTimeout(resolve, stripe.delayMs));
      if (stripe.fail) throw new Error("Stripe svarar inte");
      const sessionId = `cs_test_stub_${randomUUID().slice(0, 8)}`;
      return { sessionId, checkoutUrl: `https://betalsida.test/${sessionId}` };
    },
    getCheckoutUrl: async (sessionId: string) => `https://betalsida.test/${sessionId}`,
  };
});

describe.skipIf(!HAS_DB)("köparens väg (integration)", () => {
  let fx: SalesFixture;

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "kopare", deliveryType: "BOTH" });
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
  });

  const purchase = (extra: Record<string, unknown> = {}) => ({
    sellerSlug: fx.shopSlug,
    customerName: "Karin Köpare",
    customerEmail: `karin-${randomUUID().slice(0, 6)}@roots-test.local`,
    deliveryType: "BULK",
    items: [{ productId: fx.ids.productA, qty: 1 }],
    acceptTerms: true,
    ...extra,
  });

  const create = (body: unknown) => fx.json("/v1/checkout/create", "POST", body);

  const createWithKey = (body: unknown, key: string) =>
    fx.request("/v1/checkout/create", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify(body),
    });

  it("svarar med fältets namn när ett fält är för långt", async () => {
    const phone = await create(
      purchase({ customerPhone: "070-111 22 33 eller 08-123 45 67 (ring helst efter kl 18)" })
    );
    expect(phone.status).toBe(400);
    expect(phone.body).toEqual({
      error: "Fältet telefon får vara högst 50 tecken.",
      field: "customerPhone",
    });
    expect((await create(purchase({ customerName: "a".repeat(300) }))).body.field).toBe(
      "customerName"
    );
    expect((await create(purchase({ shippingCity: "o".repeat(120) }))).body.field).toBe(
      "shippingCity"
    );
  });

  it("stoppar adresser som inte går att leverera till", async () => {
    const home = {
      deliveryType: "DIRECT",
      shippingAddressLine1: "Älggatan 3",
      shippingPostalCode: "123 45",
      shippingCity: "Å",
    };
    for (const wrong of [
      { shippingPostalCode: "00000" },
      { shippingPostalCode: "99999" },
      { shippingAddressLine1: ".." },
      { shippingCity: "123" },
    ]) {
      const res = await create(purchase({ ...home, ...wrong }));
      expect(res.status).toBe(400);
      expect(Object.keys(res.body.fields as object)).toHaveLength(1);
    }
    // Orten Å stoppas inte av fältkontrollen (hemleverans kan vara stängd).
    expect((await create(purchase(home))).body).not.toHaveProperty("fields");
  });

  it("visar inget id när en vara inte längre säljs", async () => {
    const gone = randomUUID();
    const res = await create(
      purchase({ items: [{ productId: fx.ids.productA, qty: 1 }, { productId: gone, qty: 1 }] })
    );
    expect(res.status).toBe(400);
    expect(String(res.body.error)).toContain("säljs inte längre");
    expect(String(res.body.error)).not.toContain(gone);

    const tooMany = await create(purchase({ items: [{ productId: fx.ids.productA, qty: 500 }] }));
    expect(tooMany.body.error).toBe("Antalet av varje vara måste vara mellan 1 och 100.");
  });

  it("ger samma betalsida när köpet skickas två gånger samtidigt", async () => {
    stripe.delayMs = 700;
    try {
      const body = purchase();
      const key = randomUUID();
      const answers = await Promise.all([createWithKey(body, key), createWithKey(body, key)]);
      const [a, b] = (await Promise.all(answers.map((r) => r.json()))) as Array<
        Record<string, unknown>
      >;
      expect(answers.map((r) => r.status)).toEqual([200, 200]);
      expect(a.orderId).toBe(b.orderId);
      expect(a.checkoutUrl).toMatch(/^https:\/\/betalsida\.test\//);
      expect(b.checkoutUrl).toBe(a.checkoutUrl);
    } finally {
      stripe.delayMs = 0;
    }
  });

  it("säger att inga pengar dragits när betalningen inte går att starta", async () => {
    stripe.fail = true;
    try {
      const body = purchase();
      const key = randomUUID();
      const first = await createWithKey(body, key);
      expect(first.status).toBe(502);
      expect(((await first.json()) as { error: string }).error).toContain(
        "Inga pengar har dragits"
      );
      // Samma köp igen får samma besked, inte ett lyckat svar utan betalsida.
      expect((await createWithKey(body, key)).status).toBe(502);
    } finally {
      stripe.fail = false;
    }
  });

  it("visar lag, förening och en leveransdag som ligger framåt på ordersidan", async () => {
    const created = await create(purchase());
    expect(created.status).toBe(200);
    const status = async () =>
      (await (
        await fx.request(
          `/v1/checkout/order-status/${created.body.orderId}?t=${encodeURIComponent(
            created.body.viewToken as string
          )}`
        )
      ).json()) as Record<string, unknown>;
    const setDeliveryDate = (deliveryDate: string) =>
      fx.db
        .update(fx.schema.campaigns)
        .set({ deliveryDate })
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));

    await setDeliveryDate("2099-01-15");
    expect(await status()).toMatchObject({
      teamName: `E2E Lag ${fx.run}`,
      associationName: `E2E Förening ${fx.run}`,
      deliveryDate: "2099-01-15",
    });
    await setDeliveryDate("2020-01-15");
    expect((await status()).deliveryDate).toBeNull();
  });

  it("skiljer en pausad butik från en som inte finns", async () => {
    const setStatus = (status: "ACTIVE" | "INACTIVE") =>
      fx.db
        .update(fx.schema.sellers)
        .set({ status })
        .where(fx.eq(fx.schema.sellers.id, fx.ids.seller));
    const shop = () => fx.request(`/v1/shop/by-slug/${fx.shopSlug}`);

    await setStatus("INACTIVE");
    const paused = await shop();
    expect(paused.status).toBe(410);
    // Sparas svaret ser butiken stängd ut även efter att den öppnats igen.
    expect(paused.headers.get("cache-control")).toBe("no-store");
    expect(await paused.json()).toEqual({
      error: "Butiken tar inte emot beställningar just nu.",
    });

    // Ett konto på väg att raderas har ingen butik kvar.
    const setDeletion = (scheduledDeletionAt: Date | null) =>
      fx.db
        .update(fx.schema.users)
        .set({ scheduledDeletionAt })
        .where(fx.eq(fx.schema.users.id, fx.ids.sellerUser));
    await setDeletion(new Date());
    expect((await shop()).status).toBe(404);
    await setDeletion(null);

    await setStatus("ACTIVE");
    expect((await shop()).status).toBe(200);
    expect((await fx.request("/v1/shop/by-slug/finns-inte-alls")).status).toBe(404);
  });
});
