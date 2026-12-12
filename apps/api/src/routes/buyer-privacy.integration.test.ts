/**
 * INTEGRATIONSTEST — vem som får se vad om köpare och säljare.
 *
 * Säljaren är ofta ett barn. Säljaren och lagledaren behöver köparens namn,
 * vad som köpts och leveransläget, inget mer: e-post, telefon och adress
 * lämnar inte API:t till dem. Föreningens admin och intern admin behåller
 * uppgifterna.
 *
 * Utåt är det tvärtom säljaren som skyddas: den publika butiken svarar med
 * förnamn och efternamnets initial, aldrig hela namnet.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

interface OrderDetailBody {
  order: {
    status: string;
    deliveryType: string;
    customer: Record<string, unknown>;
    shipping?: Record<string, unknown>;
  };
  lines: Array<{ productName: string; qty: number }>;
}

describe.skipIf(!HAS_DB)("köparens och säljarens uppgifter (integration)", () => {
  let fx: SalesFixture;
  let orderId: string;
  let buyerEmail: string;
  const cookies = { seller: "", leader: "", association: "", internal: "" };

  async function get(path: string, cookie: string) {
    const res = await fx.request(path, { headers: { cookie } });
    const text = await res.text();
    return { status: res.status, text, body: JSON.parse(text) as unknown };
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "integritet", deliveryType: "BOTH" });
    // En order med hemleverans har allt som kan läcka: e-post, telefon, adress.
    orderId = await fx.seedPaidCardOrder({
      goodsOre: 39_900,
      shippingOre: 5_500,
      customerName: "Karin Köpare",
    });
    const order = await fx.getOrder(orderId);
    buyerEmail = order.customerEmail!;
    cookies.seller = (await fx.asUser(fx.ids.sellerUser)).cookie;
    cookies.leader = (await fx.asUser(fx.ids.leaderUser)).cookie;
    cookies.association = (await fx.asUser(fx.ids.associationUser)).cookie;
    cookies.internal = (await fx.asUser(fx.ids.internalUser)).cookie;
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
  });

  it("har köparens kontaktuppgifter på ordern, så testet mäter något", async () => {
    const order = await fx.getOrder(orderId);
    expect(order.customerEmail).toContain("@");
    expect(order.customerPhone).toBe("0700000000");
    expect(order.shippingAddressLine1).toBe("Testgatan 1");
    expect(order.shippingPostalCode).toBe("42934");
    expect(order.shippingCity).toBe("Kullavik");
  });

  for (const role of ["seller", "leader"] as const) {
    it(`ger ${role === "seller" ? "säljaren" : "lagledaren"} namn, varor och leveransläge men inte e-post, telefon eller adress`, async () => {
      const res = await get(`/v1/dashboard/seller/orders/${orderId}`, cookies[role]);
      expect(res.status).toBe(200);
      const body = res.body as OrderDetailBody;

      expect(body.order.customer).toEqual({ name: "Karin Köpare" });
      expect(body.order).not.toHaveProperty("shipping");
      expect(body.order.customer).not.toHaveProperty("email");
      expect(body.order.customer).not.toHaveProperty("phone");

      // Inte heller någon annanstans i svaret.
      expect(res.text).not.toContain(buyerEmail);
      expect(res.text).not.toContain("0700000000");
      expect(res.text).not.toContain("Testgatan");
      expect(res.text).not.toContain("42934");
      expect(res.text).not.toContain("Kullavik");

      // Det de behöver finns kvar.
      expect(body.order.status).toBe("PAID");
      expect(body.order.deliveryType).toBe("DIRECT");
      expect(body.lines).toHaveLength(1);
      expect(body.lines[0].qty).toBe(1);
    });
  }

  for (const role of ["association", "internal"] as const) {
    it(`låter ${role === "association" ? "föreningens admin" : "intern admin"} behålla köparens uppgifter`, async () => {
      const res = await get(`/v1/dashboard/seller/orders/${orderId}`, cookies[role]);
      expect(res.status).toBe(200);
      const body = res.body as OrderDetailBody;
      expect(body.order.customer).toEqual({
        name: "Karin Köpare",
        email: buyerEmail,
        phone: "0700000000",
      });
      expect(body.order.shipping).toEqual({
        line1: "Testgatan 1",
        line2: null,
        city: "Kullavik",
        postalCode: "42934",
      });
    });
  }

  it("ger inte lagledaren köparnas e-post i lagets orderlista", async () => {
    const res = await get(`/v1/dashboard/team/${fx.ids.team}`, cookies.leader);
    expect(res.status).toBe(200);
    const body = res.body as { orders: Array<Record<string, unknown>> };
    expect(body.orders).toHaveLength(1);
    expect(body.orders[0].customerName).toBe("Karin Köpare");
    expect(body.orders[0]).not.toHaveProperty("customerEmail");
    expect(res.text).not.toContain(buyerEmail);
  });

  it("låter föreningens admin se e-posten i samma lista", async () => {
    const res = await get(`/v1/dashboard/team/${fx.ids.team}`, cookies.association);
    expect(res.status).toBe(200);
    const body = res.body as { orders: Array<Record<string, unknown>> };
    expect(body.orders[0].customerEmail).toBe(buyerEmail);
  });

  it("ger inte säljaren köparens kontaktuppgifter i den egna översikten", async () => {
    const res = await get("/v1/dashboard/seller", cookies.seller);
    expect(res.status).toBe(200);
    expect(res.text).toContain("Karin Köpare");
    expect(res.text).not.toContain(buyerEmail);
    expect(res.text).not.toContain("0700000000");
    expect(res.text).not.toContain("Testgatan");
  });

  describe("säljarens namn utåt", () => {
    beforeAll(async () => {
      await fx.db
        .update(fx.schema.sellers)
        .set({ displayName: "Maja Lindqvist" })
        .where(fx.eq(fx.schema.sellers.id, fx.ids.seller));
    });

    it("visar förnamn och efternamnets initial i den publika butiken", async () => {
      const res = await fx.request(`/v1/shop/by-slug/${fx.shopSlug}`);
      expect(res.status).toBe(200);
      const text = await res.text();
      const body = JSON.parse(text) as { seller: { displayName: string } };
      expect(body.seller.displayName).toBe("Maja L.");
      expect(text).not.toContain("Lindqvist");
    });

    it("har ingen publik lista över butiker", async () => {
      const res = await fx.request("/v1/shop/sitemap-shops");
      expect(res.status).toBe(404);
    });

    it("visar hela namnet för säljaren själv och för lagledaren", async () => {
      const own = await get("/v1/dashboard/seller", cookies.seller);
      expect((own.body as { seller: { displayName: string } }).seller.displayName).toBe(
        "Maja Lindqvist"
      );
      const team = await get(`/v1/dashboard/team/${fx.ids.team}`, cookies.leader);
      const sellers = (team.body as { sellers: Array<{ displayName: string }> }).sellers;
      expect(sellers.map((s) => s.displayName)).toEqual(["Maja Lindqvist"]);
    });
  });
});
