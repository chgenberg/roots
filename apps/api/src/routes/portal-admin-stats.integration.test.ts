/**
 * INTEGRATIONSTEST — siffrorna för intern admin räknas på kortförsäljningen.
 *
 * Översikt, statistik och intäkter räknade tidigare den gamla
 * grossisttabellen `orders`. Nu räknas det köparna betalat i kassan:
 * betalda ordrar, varuvärde utan frakt och utan återbetalt, och bara ordrar
 * som räknas i statistiken.
 *
 * Underlaget prövas mot fixturens egen kampanj, så att andra testfilers
 * data i samma databas inte påverkar. Portalens svar gäller hela
 * plattformen och jämförs därför med samma beräkning utan avgränsning.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!HAS_DB)("adminsiffror från kortförsäljningen (integration)", () => {
  let fx: SalesFixture;
  let sales: typeof import("../lib/card-sales");
  let internal: { cookie: string };
  let association: { cookie: string };
  let wholesaleOrderId = "";

  // Det som ska räknas.
  const PLAIN = 39_900; // betald, utan frakt
  const WITH_SHIPPING = 29_900; // + 55 kr frakt som inte räknas
  const SHIPPING = 5500;
  const PARTLY_REFUNDED = 69_800; // 100 kr av varorna återbetalt
  const REFUNDED_PART = 10_000;
  const SHIPPED = 19_900; // skickad är fortfarande betald
  const EARLIER = 39_900; // betald för 45 dagar sedan
  const OUTSIDE_PERIOD = 27_900; // köpt när säljperioden var slut
  // Det som inte ska räknas.
  const UNPAID = 29_900;
  const REFUNDED = 39_900;
  const BY_HAND = 49_900;
  const WHOLESALE = 1_000_000_000;

  const recent = PLAIN + WITH_SHIPPING + (PARTLY_REFUNDED - REFUNDED_PART) + SHIPPED + OUTSIDE_PERIOD;
  const all = recent + EARLIER;

  const scope = () => eq(fx.schema.customerOrders.campaignId, fx.ids.campaign);

  async function setOrder(orderId: string, values: Record<string, unknown>) {
    await fx.db
      .update(fx.schema.customerOrders)
      .set(values)
      .where(fx.eq(fx.schema.customerOrders.id, orderId));
  }

  async function get<T>(path: string, cookie: string): Promise<{ status: number; body: T }> {
    const res = await fx.request(path, { headers: { cookie } });
    return { status: res.status, body: (await res.json()) as T };
  }

  /**
   * Portalens svar gäller hela plattformen, och andra testfiler kan skriva
   * ordrar samtidigt. Jämförelsen görs därför i ett fönster där underlaget
   * var detsamma före och efter anropet.
   */
  async function stable<T, B>(
    read: () => Promise<T>,
    path: string
  ): Promise<{ expected: T; body: B }> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const before = await read();
      const res = await get<B>(path, internal.cookie);
      expect(res.status).toBe(200);
      const after = await read();
      if (JSON.stringify(before) === JSON.stringify(after)) {
        return { expected: before, body: res.body };
      }
    }
    throw new Error("underlaget ändrades hela tiden under jämförelsen");
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "adminstats" });
    sales = await import("../lib/card-sales");
    internal = await fx.asUser(fx.ids.internalUser);
    association = await fx.asUser(fx.ids.associationUser);

    await fx.seedPaidCardOrder({ goodsOre: PLAIN });
    await fx.seedPaidCardOrder({ goodsOre: WITH_SHIPPING, shippingOre: SHIPPING });
    const partly = await fx.seedPaidCardOrder({ goodsOre: PARTLY_REFUNDED });
    await setOrder(partly, { refundedOre: REFUNDED_PART, refundedAt: new Date() });
    await fx.seedPaidCardOrder({ goodsOre: SHIPPED, status: "SHIPPED" });
    await fx.seedPaidCardOrder({
      goodsOre: EARLIER,
      paidAt: new Date(Date.now() - 45 * DAY),
    });

    await fx.seedPaidCardOrder({ goodsOre: OUTSIDE_PERIOD, countsTowardStats: false });
    const unpaid = await fx.seedPaidCardOrder({ goodsOre: UNPAID });
    await setOrder(unpaid, { status: "PENDING", paidAt: null });
    const refunded = await fx.seedPaidCardOrder({ goodsOre: REFUNDED });
    await setOrder(refunded, {
      status: "REFUNDED",
      refundedOre: REFUNDED,
      refundedAt: new Date(),
    });
    const byHand = await fx.seedPaidCardOrder({ goodsOre: BY_HAND });
    await setOrder(byHand, {
      isManual: true,
      paymentMethod: "DIRECT_TO_LEADER",
      stripeCheckoutSessionId: null,
      verifiedAt: new Date(),
    });

    // En gammal grossistbeställning, betald mot faktura. Den hör inte till
    // kortförsäljningen och är så stor att den hade synts direkt.
    const [wholesale] = await fx.db
      .insert(fx.schema.orders)
      .values({
        orgId: fx.ids.org,
        userId: fx.ids.associationUser,
        status: "DELIVERED",
        totalOre: WHOLESALE,
        invoiceStatus: "PAID",
      })
      .returning();
    wholesaleOrderId = wholesale.id;
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    if (wholesaleOrderId) {
      await fx.db.delete(fx.schema.orders).where(eq(fx.schema.orders.id, wholesaleOrderId));
    }
    await fx.cleanup();
  });

  it("räknar betalda kortordrar på varuvärdet, utan frakt och utan återbetalt", async () => {
    const total = await sales.cardSalesAggregate({}, scope());
    expect(total.orderCount).toBe(6);
    expect(total.revenueOre).toBe(all);
    expect(total.sellers).toBe(1);
  });

  it("delar upp försäljningen på när ordern betalades", async () => {
    const now = Date.now();
    const last30 = await sales.cardSalesAggregate({ since: new Date(now - 30 * DAY) }, scope());
    expect(last30.orderCount).toBe(5);
    expect(last30.revenueOre).toBe(recent);

    const before30 = await sales.cardSalesAggregate(
      { since: new Date(now - 60 * DAY), until: new Date(now - 30 * DAY) },
      scope()
    );
    expect(before30.orderCount).toBe(1);
    expect(before30.revenueOre).toBe(EARLIER);

    // Per månad, nyast först. Summan är densamma hur månaderna än faller.
    const months = await sales.cardSalesByMonth(12, scope());
    expect(months.length).toBeGreaterThanOrEqual(1);
    expect(months.every((m) => /^\d{4}-\d{2}$/.test(m.month))).toBe(true);
    expect([...months].sort((a, b) => b.month.localeCompare(a.month))).toEqual(months);
    expect(months.reduce((sum, m) => sum + m.revenueOre, 0)).toBe(all);
    expect(months.reduce((sum, m) => sum + m.orderCount, 0)).toBe(6);
  });

  it("listar sålda produkter ur samma underlag", async () => {
    const top = await sales.cardSalesTopProducts(new Date(Date.now() - 90 * DAY), 5, scope());
    expect(top).toHaveLength(1);
    expect(top[0]).toMatchObject({ productId: fx.ids.productA, soldUnits: 6 });
    // Radernas pris: delåterbetalningen går inte att knyta till en rad.
    expect(top[0].revenueOre).toBe(all + REFUNDED_PART);
  });

  it("visar kortförsäljningen i översikten för intern admin", async () => {
    interface Overview {
      stats: { totalOrders: number; mrrOre: number; mrr: string };
    }
    const { expected, body } = await stable<
      Awaited<ReturnType<typeof sales.cardSalesAggregate>>,
      Overview
    >(() => sales.cardSalesAggregate(), "/v1/portal/dashboard");
    expect(body.stats.totalOrders).toBe(expected.orderCount);
    expect(body.stats.mrrOre).toBe(expected.revenueOre);
    // Fixturens försäljning är med, grossistbeställningen är det inte.
    expect(body.stats.mrrOre).toBeGreaterThanOrEqual(all);
    expect(body.stats.mrrOre).toBeLessThan(WHOLESALE);
  });

  it("visar kortförsäljningen i statistiken för intern admin", async () => {
    interface Stats {
      monthlyData: Array<{ month: string; orderCount: number; orders: number; revenueOre: number }>;
      totals: { orders: number; revenueOre: number };
      kpis: {
        totalRevenueOre: number;
        totalOrders: number;
        avgOrderValueOre: number;
        activeMembersThisPeriod: number;
      };
      topProducts: Array<{ productId: string; soldUnits: number; revenueOre: number }>;
    }
    const now = Date.now();
    const { expected, body: stats } = await stable(
      async () => ({
        total: await sales.cardSalesAggregate(),
        months: await sales.cardSalesByMonth(12),
      }),
      "/v1/portal/statistics"
    ) as {
      expected: {
        total: Awaited<ReturnType<typeof sales.cardSalesAggregate>>;
        months: Awaited<ReturnType<typeof sales.cardSalesByMonth>>;
      };
      body: Stats;
    };
    expect(stats.totals.orders).toBe(expected.total.orderCount);
    expect(stats.totals.revenueOre).toBe(expected.total.revenueOre);
    expect(stats.totals.revenueOre).toBeLessThan(WHOLESALE);

    // Diagrammet läser månaderna äldst först.
    expect(stats.monthlyData.map((m) => m.month)).toEqual(
      expected.months.map((m) => m.month).reverse()
    );
    expect(stats.monthlyData.map((m) => m.revenueOre)).toEqual(
      expected.months.map((m) => m.revenueOre).reverse()
    );
    expect(stats.monthlyData.every((m) => m.orders === m.orderCount)).toBe(true);

    // De senaste 30 dagarna: fixturens fyra färska ordrar är med.
    expect(stats.kpis.totalOrders).toBeGreaterThanOrEqual(5);
    expect(stats.kpis.totalRevenueOre).toBeGreaterThanOrEqual(recent);
    expect(stats.kpis.totalRevenueOre).toBeLessThan(WHOLESALE);
    expect(stats.kpis.activeMembersThisPeriod).toBeGreaterThanOrEqual(1);
    const last30 = await sales.cardSalesAggregate({ since: new Date(now - 30 * DAY) });
    if (last30.orderCount === stats.kpis.totalOrders) {
      expect(stats.kpis.avgOrderValueOre).toBe(
        Math.round(stats.kpis.totalRevenueOre / stats.kpis.totalOrders)
      );
    }
    expect(stats.topProducts.length).toBeLessThanOrEqual(5);
  });

  it("visar kortförsäljningen per månad på intäktssidan för intern admin", async () => {
    interface Income {
      months: Array<{ month: string; revenueOre: number; orderCount: number }>;
      totalEarnedOre: number;
    }
    const { expected, body } = await stable(
      async () => ({
        total: await sales.cardSalesAggregate(),
        months: await sales.cardSalesByMonth(6),
      }),
      "/v1/portal/income"
    ) as {
      expected: {
        total: Awaited<ReturnType<typeof sales.cardSalesAggregate>>;
        months: Awaited<ReturnType<typeof sales.cardSalesByMonth>>;
      };
      body: Income;
    };
    expect(body.totalEarnedOre).toBe(expected.total.revenueOre);
    expect(body.totalEarnedOre).toBeLessThan(WHOLESALE);
    expect(body.months).toEqual(expected.months);
  });

  it("visar föreningens kortförsäljning på Föreningar, med samma underlag", async () => {
    interface Clubs {
      clubs: Array<{ id: string; revenueOre: number; lastOrderAt: string | null }>;
    }
    // Sökningen avgränsar listan till fixturens förening.
    const res = await get<Clubs>(`/v1/portal/clubs?q=${encodeURIComponent(fx.run)}`, internal.cookie);
    expect(res.status).toBe(200);
    const club = res.body.clubs.find((c) => c.id === fx.ids.org);
    expect(club).toBeDefined();
    // Alla betalda statusar, varuvärdet utan frakt och utan återbetalt. Inte
    // frakten, inte de obetalda eller återbetalda, inte grossistbeställningen.
    const expected = await sales.cardSalesAggregate({}, scope());
    expect(club!.revenueOre).toBe(expected.revenueOre);
    expect(club!.revenueOre).toBe(all);

    // Senaste order är den senaste betalningen som räknas, i UTC som kolumnen.
    const byOrg = await sales.cardSalesByOrg([fx.ids.org]);
    expect(club!.lastOrderAt).toBe(byOrg.get(fx.ids.org)!.lastSaleAt!.toISOString());
    const age = Date.now() - new Date(club!.lastOrderAt!).getTime();
    expect(age).toBeGreaterThanOrEqual(-1000);
    expect(age).toBeLessThan(60 * 60 * 1000);
  });

  it("släpper inte in föreningens roller på plattformens siffror", async () => {
    for (const path of ["/v1/portal/dashboard", "/v1/portal/statistics", "/v1/portal/income"]) {
      expect((await get(path, association.cookie)).status).toBe(403);
      expect((await get(path, "")).status).toBe(401);
    }
  });
});
