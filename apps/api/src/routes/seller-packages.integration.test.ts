/**
 * INTEGRATIONSTEST — delmålet "5 paket sålda" räknar paket, inte ordrar.
 *
 * En order kan innehålla flera paket, eller bara lösa flaskor. Tidigare
 * gav fem ordrar delmålet oavsett innehåll, och en order med fem paket gav
 * det inte.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { BUNDLE_SLUG } from "@roots/contracts";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

interface SellerBody {
  stats: { orderCount: number; packageCount: number };
  milestones: { achieved: Array<{ id: string }>; next: { id: string; remaining: string } | null };
}

interface TeamBody {
  stats: { totalOrders: number; totalPackages: number };
  milestones: { achieved: Array<{ id: string }> };
}

describe.skipIf(!HAS_DB)("sålda paket i säljarens delmål (integration)", () => {
  let fx: SalesFixture;
  let sellerCookie = "";
  let leaderCookie = "";
  let packageProductId = "";
  let createdPackageProduct = false;

  async function get<T>(path: string, cookie: string): Promise<T> {
    const res = await fx.request(path, { headers: { cookie } });
    expect(res.status).toBe(200);
    return (await res.json()) as T;
  }

  /** En betald order där raden är `qty` stycken av produkten. */
  async function paidOrder(productId: string, qty: number) {
    const orderId = await fx.seedPaidCardOrder({ goodsOre: 39_900 * qty, qty });
    await fx.db
      .update(fx.schema.customerOrderLines)
      .set({ productId })
      .where(fx.eq(fx.schema.customerOrderLines.orderId, orderId));
    return orderId;
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "paket" });
    sellerCookie = (await fx.asUser(fx.ids.sellerUser)).cookie;
    leaderCookie = (await fx.asUser(fx.ids.leaderUser)).cookie;

    // Ett paket känns igen på sin slug. Finns Premiumpaketet redan i
    // databasen används det, annars läggs ett in för testet.
    const [existing] = await fx.db
      .select({ id: fx.schema.products.id })
      .from(fx.schema.products)
      .where(fx.eq(fx.schema.products.slug, BUNDLE_SLUG));
    if (existing) {
      packageProductId = existing.id;
    } else {
      const [created] = await fx.db
        .insert(fx.schema.products)
        .values({
          sku: `E2E-PAKET-${randomUUID().slice(0, 8)}`,
          name: "E2E Roots Premiumpaket",
          slug: BUNDLE_SLUG,
          priceOre: 39_900,
          active: true,
        })
        .returning();
      packageProductId = created.id;
      createdPackageProduct = true;
    }
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
    if (createdPackageProduct) {
      await fx.db
        .delete(fx.schema.products)
        .where(fx.eq(fx.schema.products.id, packageProductId));
    }
  });

  it("ger inte '5 paket sålda' för fem ordrar med lösa flaskor", async () => {
    for (let i = 0; i < 5; i += 1) {
      await paidOrder(fx.ids.productA, 1);
    }

    const seller = await get<SellerBody>("/v1/dashboard/seller", sellerCookie);
    expect(seller.stats.orderCount).toBe(5);
    expect(seller.stats.packageCount).toBe(0);
    const achieved = seller.milestones.achieved.map((m) => m.id);
    expect(achieved).toContain("first_sale");
    expect(achieved).not.toContain("5_packages");
    expect(seller.milestones.next).toMatchObject({ id: "5_packages", remaining: "5 paket kvar" });
  });

  it("räknar paketen i ordern: en order med fem paket ger delmålet", async () => {
    await paidOrder(packageProductId, 5);

    const seller = await get<SellerBody>("/v1/dashboard/seller", sellerCookie);
    expect(seller.stats.orderCount).toBe(6);
    expect(seller.stats.packageCount).toBe(5);
    const achieved = seller.milestones.achieved.map((m) => m.id);
    expect(achieved).toContain("5_packages");
    expect(achieved).not.toContain("10_packages");
  });

  it("räknar lagets paket på samma sätt", async () => {
    const team = await get<TeamBody>(`/v1/dashboard/team/${fx.ids.team}`, leaderCookie);
    expect(team.stats.totalOrders).toBe(6);
    expect(team.stats.totalPackages).toBe(5);
    const achieved = team.milestones.achieved.map((m) => m.id);
    expect(achieved).toContain("5_packages");
    expect(achieved).not.toContain("10_packages");
  });

  it("räknar inte paket i en order som återbetalats helt", async () => {
    const orderId = await paidOrder(packageProductId, 5);
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ status: "REFUNDED" })
      .where(fx.eq(fx.schema.customerOrders.id, orderId));

    const seller = await get<SellerBody>("/v1/dashboard/seller", sellerCookie);
    expect(seller.stats.packageCount).toBe(5);
  });
});
