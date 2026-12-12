/**
 * INTEGRATIONSTEST — hur länge köparens länk till sin order gäller.
 *
 * Länken i bekräftelsen bär ett utgångsdatum 30 dagar fram. En samleverans
 * kommer ofta senare, och då ska länken fortfarande visa ordern: tills
 * varorna är levererade och 30 dagar till. Obetalda och stängda ordrar får
 * aldrig mer än länkens egna 30 dagar.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!HAS_DB)("köparens länk till ordern (integration)", () => {
  let fx: SalesFixture;
  let tokens: typeof import("../lib/order-view-tokens");

  /** En länk vars eget utgångsdatum passerade för en minut sedan. */
  const expiredLink = (orderId: string) => tokens.issueOrderViewToken(orderId, -60);

  const view = (orderId: string, token: string) =>
    fx.request(`/v1/checkout/order-status/${orderId}?t=${encodeURIComponent(token)}`);
  const confirm = (orderId: string, token: string) =>
    fx.request(`/v1/checkout/confirm/${orderId}?t=${encodeURIComponent(token)}`);

  async function setOrder(orderId: string, values: Record<string, unknown>) {
    await fx.db
      .update(fx.schema.customerOrders)
      .set(values)
      .where(fx.eq(fx.schema.customerOrders.id, orderId));
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "orderlink" });
    tokens = await import("../lib/order-view-tokens");
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
  });

  it("visar en betald order som väntar på samleveransen, fast länken är äldre än 30 dagar", async () => {
    const orderId = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
    await setOrder(orderId, { createdAt: new Date(Date.now() - 60 * DAY) });

    const res = await view(orderId, expiredLink(orderId));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ orderId, status: "PAID" });

    // Kvittosidan använder samma länk och ger ut en ny.
    const receipt = await confirm(orderId, expiredLink(orderId));
    expect(receipt.status).toBe(200);
    const body = (await receipt.json()) as { viewToken: string };
    expect(tokens.verifyOrderViewToken(orderId, body.viewToken)).not.toBeNull();
  });

  it("visar köparen vad som betalades och vad som betalats tillbaka", async () => {
    const paidAt = new Date(Date.now() - 2 * DAY);
    const orderId = await fx.seedPaidCardOrder({ goodsOre: 39_900, shippingOre: 4_900, paidAt });
    const link = tokens.issueOrderViewToken(orderId);

    const before = (await (await view(orderId, link)).json()) as Record<string, unknown>;
    expect(before).toMatchObject({ status: "PAID", totalOre: 44_800, refundedOre: 0, refundedAt: null });
    expect(new Date(before.paidAt as string).getTime()).toBe(paidAt.getTime());

    // Delåterbetalning: ordern står kvar som betald.
    const refundedAt = new Date();
    await setOrder(orderId, { refundedOre: 10_050, refundedAt });
    const partly = (await (await view(orderId, link)).json()) as Record<string, unknown>;
    expect(partly).toMatchObject({ status: "PAID", totalOre: 44_800, refundedOre: 10_050 });
    expect(new Date(partly.refundedAt as string).getTime()).toBe(refundedAt.getTime());

    // Hel återbetalning.
    await setOrder(orderId, { status: "REFUNDED", refundedOre: 44_800, refundedShippingOre: 4_900 });
    const full = (await (await view(orderId, link)).json()) as Record<string, unknown>;
    expect(full).toMatchObject({ status: "REFUNDED", totalOre: 44_800, refundedOre: 44_800 });
    // Inga köparuppgifter utöver förnamnet.
    expect(JSON.stringify(full)).not.toContain("roots-test.local");
  });

  it("visar en levererad order i 30 dagar efter leveransen, sedan inte", async () => {
    const orderId = await fx.seedPaidCardOrder({ goodsOre: 39_900, status: "DELIVERED" });
    await setOrder(orderId, {
      createdAt: new Date(Date.now() - 90 * DAY),
      deliveredAt: new Date(Date.now() - 29 * DAY),
    });
    expect((await view(orderId, expiredLink(orderId))).status).toBe(200);

    await setOrder(orderId, { deliveredAt: new Date(Date.now() - 31 * DAY) });
    expect((await view(orderId, expiredLink(orderId))).status).toBe(401);
    // En länk som inte gått ut gäller som förut.
    expect((await view(orderId, tokens.issueOrderViewToken(orderId))).status).toBe(200);
  });

  it("förlänger inte för en order som inte är betald", async () => {
    const created = await fx.placeOrder({ items: [{ productId: fx.ids.productA, qty: 1 }] });
    const orderId = created.body.orderId as string;
    expect((await fx.getOrder(orderId)).status).toBe("PENDING");

    expect((await view(orderId, expiredLink(orderId))).status).toBe(401);
    // Kvittosidan får inte heller flytta ordern till betald med en utgången länk.
    expect((await confirm(orderId, expiredLink(orderId))).status).toBe(401);
    expect((await fx.getOrder(orderId)).status).toBe("PENDING");

    await setOrder(orderId, { status: "CANCELLED" });
    expect((await view(orderId, expiredLink(orderId))).status).toBe(401);
  });

  it("godtar aldrig en annan orders länk eller en länk utan signatur", async () => {
    const a = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
    const b = await fx.seedPaidCardOrder({ goodsOre: 29_900 });

    expect((await view(a, expiredLink(b))).status).toBe(401);
    expect((await view(a, tokens.issueOrderViewToken(b))).status).toBe(401);
    expect((await fx.request(`/v1/checkout/order-status/${a}`)).status).toBe(401);
    expect((await view(a, "1.deadbeef")).status).toBe(401);
    // En order som inte finns ger samma svar som en ogiltig länk.
    const missing = "00000000-0000-4000-8000-000000000000";
    expect((await view(missing, expiredLink(missing))).status).toBe(401);
  });
});
