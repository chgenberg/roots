/**
 * INTEGRATIONSTEST — "Idag" för intern admin.
 *
 * Varje grupp får en rad som är äldst av allt i databasen (år 2000), så att
 * den hamnar först bland de visade raderna även om andra testfiler har data
 * i samma databas samtidigt. Antalen jämförs därför bara som "minst".
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

interface Item {
  id: string;
  title: string;
  detail: string | null;
  code: string | null;
  amountOre: number | null;
  ageHours: number;
  href: string | null;
}
interface Group {
  key: string;
  count: number;
  oldestAgeHours: number | null;
  href: string | null;
  items: Item[];
}
interface Today {
  demo: boolean;
  total: number;
  groups: Group[];
}

describe.skipIf(!HAS_DB)("Idag för intern admin (integration)", () => {
  let fx: SalesFixture;
  let internal: { cookie: string };
  let association: { cookie: string };
  let demo: { cookie: string };

  const LONG_AGO = new Date("2000-01-01T10:00:00.000Z");
  const ids = {
    pendingOrg: "",
    webLead: "",
    queued: "",
    mismatch: "",
    stale: "",
    unpaid: "",
    unpaidFresh: "",
    refundOrder: "",
    refund: "",
    payout: "",
    contact: "",
    thread: "",
    signup: "",
    demoUser: "",
  };

  async function today(cookie: string): Promise<Today> {
    const res = await fx.request("/v1/admin/today", { headers: { cookie } });
    expect(res.status).toBe(200);
    return (await res.json()) as Today;
  }
  const group = (body: Today, key: string) => {
    const g = body.groups.find((x) => x.key === key);
    if (!g) throw new Error(`gruppen ${key} saknas`);
    return g;
  };

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "idag" });
    const { db, schema, eq, run } = fx;
    internal = await fx.asUser(fx.ids.internalUser);
    association = await fx.asUser(fx.ids.associationUser);

    const [demoUser] = await db
      .insert(schema.users)
      .values({
        email: `e2e-idag-${run}@demo.se`,
        passwordHash: "not-used-in-this-test",
        role: "INTERNAL_ADMIN",
        contactName: "Demoadmin",
        mfaEnabledAt: new Date(),
      })
      .returning();
    ids.demoUser = demoUser.id;
    demo = await fx.asUser(demoUser.id);

    const [pendingOrg] = await db
      .insert(schema.organizations)
      .values({ name: `E2E Ogranskad ${run}`, type: "association", createdAt: LONG_AGO })
      .returning();
    ids.pendingOrg = pendingOrg.id;

    const [webLead] = await db
      .insert(schema.organizations)
      .values({
        name: `E2E Webblead ${run}`,
        crmStatus: "LEAD",
        leadSource: "WEB",
        createdAt: LONG_AGO,
      })
      .returning();
    ids.webLead = webLead.id;

    // Betald hemleverans: varuvärdet är beloppet utan frakt.
    ids.queued = await fx.seedPaidCardOrder({
      goodsOre: 39_900,
      shippingOre: 5_500,
      paidAt: LONG_AGO,
    });

    ids.mismatch = await fx.seedPaidCardOrder({ goodsOre: 29_900, paidAt: new Date() });
    await db
      .update(schema.customerOrders)
      .set({ reconcileStatus: "AMOUNT_MISMATCH", reconciledAt: LONG_AGO })
      .where(eq(schema.customerOrders.id, ids.mismatch));

    ids.stale = await fx.seedPaidCardOrder({ goodsOre: 39_900, paidAt: LONG_AGO });
    await db
      .update(schema.customerOrders)
      .set({ sentToWarehouseAt: LONG_AGO, reconcileStatus: "OK" })
      .where(eq(schema.customerOrders.id, ids.stale));

    ids.unpaid = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
    ids.unpaidFresh = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
    await db
      .update(schema.customerOrders)
      .set({ status: "PENDING", paidAt: null, createdAt: LONG_AGO })
      .where(eq(schema.customerOrders.id, ids.unpaid));
    await db
      .update(schema.customerOrders)
      .set({ status: "PENDING", paidAt: null })
      .where(eq(schema.customerOrders.id, ids.unpaidFresh));

    ids.refundOrder = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
    await db
      .update(schema.customerOrders)
      .set({ sentToWarehouseAt: new Date() })
      .where(eq(schema.customerOrders.id, ids.refundOrder));
    const [refund] = await db
      .insert(schema.customerOrderRefunds)
      .values({
        orderId: ids.refundOrder,
        requestId: `e2e-idag-${run}`.padEnd(16, "x"),
        amountOre: 10_000,
        reason: "Test",
        status: "PENDING",
        attempts: 1,
        lastAttemptAt: LONG_AGO,
        createdAt: LONG_AGO,
      })
      .returning();
    ids.refund = refund.id;

    const [payout] = await db
      .insert(schema.payouts)
      .values({
        campaignId: fx.ids.campaign,
        orgId: fx.ids.org,
        teamId: fx.ids.team,
        totalSalesOre: 39_900,
        rootsShareOre: 25_935,
        teamShareOre: 13_965,
        status: "INVOICED",
        reviewRequiredAt: LONG_AGO,
        createdAt: LONG_AGO,
      })
      .returning();
    ids.payout = payout.id;

    // Aktiv kampanj vars sista dag passerat.
    await db
      .update(schema.campaigns)
      .set({ startDate: "1999-12-01", endDate: "2000-01-01" })
      .where(eq(schema.campaigns.id, fx.ids.campaign));

    const [contact] = await db
      .insert(schema.contactMessages)
      .values({
        name: "E2E Avsändare",
        email: `e2e-kontakt-${run}@roots-test.local`,
        subject: `E2E Fråga ${run}`,
        message: "Hej",
        createdAt: LONG_AGO,
      })
      .returning();
    ids.contact = contact.id;

    const [thread] = await db
      .insert(schema.reviewerThreads)
      .values({
        userId: fx.ids.associationUser,
        title: `E2E Feedback ${run}`,
        status: "submitted",
        updatedAt: LONG_AGO,
      })
      .returning();
    ids.thread = thread.id;

    const [signup] = await db
      .insert(schema.waitlistSignups)
      .values({
        email: `e2e-intresse-${run}@roots-test.local`,
        name: "E2E Intresserad",
        source: "intresseanmalan",
        phone: "+46701234567",
        customerType: "forening",
        createdAt: new Date(Date.now() - 13 * 86_400_000),
      })
      .returning();
    ids.signup = signup.id;
  });

  afterAll(async () => {
    if (!fx) return;
    const { db, schema, eq, inArray } = fx;
    await db
      .delete(schema.customerOrderRefunds)
      .where(eq(schema.customerOrderRefunds.id, ids.refund));
    await db.delete(schema.contactMessages).where(eq(schema.contactMessages.id, ids.contact));
    await db.delete(schema.reviewerThreads).where(eq(schema.reviewerThreads.id, ids.thread));
    await db.delete(schema.waitlistSignups).where(eq(schema.waitlistSignups.id, ids.signup));
    await db
      .delete(schema.organizations)
      .where(inArray(schema.organizations.id, [ids.pendingOrg, ids.webLead]));
    await db.delete(schema.users).where(eq(schema.users.id, ids.demoUser));
    await fx.cleanup();
  });

  it("är stängd för andra än intern admin", async () => {
    const anonymous = await fx.request("/v1/admin/today");
    expect(anonymous.status).toBe(401);
    const forening = await fx.request("/v1/admin/today", {
      headers: { cookie: association.cookie },
    });
    expect(forening.status).toBe(403);
  });

  it("samlar det som väntar, äldst först, med länk dit det löses", async () => {
    const body = await today(internal.cookie);
    expect(body.demo).toBe(false);

    const first = (key: string) => {
      const g = group(body, key);
      expect(g.count).toBeGreaterThanOrEqual(1);
      return g.items[0]!;
    };

    // Raden godkänner inte själv: den leder till föreningens kort i granskningen.
    expect(first("orgReview")).toMatchObject({
      id: ids.pendingOrg,
      href: `/portal/granskning#org-${ids.pendingOrg}`,
    });
    expect(group(body, "orgReview").href).toBe("/portal/granskning");
    expect(first("interestLeads")).toMatchObject({
      id: ids.webLead,
      href: `/portal/pipeline?lead=${ids.webLead}`,
    });

    const queued = first("warehouseQueue");
    expect(queued).toMatchObject({ id: ids.queued, href: "/portal/kundordrar" });
    // Varuvärdet, utan frakt.
    expect(queued.amountOre).toBe(39_900);
    expect(group(body, "warehouseQueue").oldestAgeHours).toBeGreaterThan(24 * 365);

    expect(first("reconcileIssues")).toMatchObject({ id: ids.mismatch, code: "AMOUNT_MISMATCH" });
    expect(first("warehouseStale")).toMatchObject({ id: ids.stale });
    expect(first("unpaidCheckStripe")).toMatchObject({ id: ids.unpaid });
    expect(group(body, "unpaidCheckStripe").items.map((i) => i.id)).not.toContain(
      ids.unpaidFresh
    );
    expect(first("stuckRefunds")).toMatchObject({ id: ids.refund, amountOre: 10_000 });

    expect(first("payoutsPending")).toMatchObject({
      id: ids.payout,
      code: "INVOICED",
      amountOre: 13_965,
      href: "/portal/utbetalningar",
    });
    // Det som återstår att reglera, inte hela utbetalningen.
    expect(first("payoutsFlagged").id).toBe(ids.payout);
    expect(["OVERPAID", "UNDERPAID", "BALANCED"]).toContain(first("payoutsFlagged").code);
    expect(first("campaignsOverdue")).toMatchObject({
      id: fx.ids.campaign,
      code: "2000-01-01",
      href: "/portal/utbetalningar",
    });
    expect(first("contactMessages")).toMatchObject({ id: ids.contact, href: "/portal/feedback" });
    expect(first("feedback")).toMatchObject({ id: ids.thread, href: "/portal/feedback" });

    const signup = group(body, "interestIncomplete").items.find((i) => i.id === ids.signup);
    expect(signup).toMatchObject({ href: "tel:+46701234567", code: "forening" });

    expect(body.total).toBeGreaterThanOrEqual(13);
  });

  it("en kvitterad utbetalning och en hanterad fråga försvinner ur listan", async () => {
    const { db, schema, eq } = fx;
    await db
      .update(schema.payouts)
      .set({ reviewResolvedAt: new Date(), reviewNote: "Reglerat" })
      .where(eq(schema.payouts.id, ids.payout));
    await db
      .update(schema.contactMessages)
      .set({ handledAt: new Date() })
      .where(eq(schema.contactMessages.id, ids.contact));

    const body = await today(internal.cookie);
    expect(group(body, "payoutsFlagged").items.map((i) => i.id)).not.toContain(ids.payout);
    expect(group(body, "contactMessages").items.map((i) => i.id)).not.toContain(ids.contact);
    // Fortfarande inte betald.
    expect(group(body, "payoutsPending").items[0]?.id).toBe(ids.payout);
  });

  it("demokontot får antal men inga namn", async () => {
    const body = await today(demo.cookie);
    expect(body.demo).toBe(true);
    expect(group(body, "orgReview").count).toBeGreaterThanOrEqual(1);
    for (const g of body.groups) expect(g.items).toEqual([]);
    expect(JSON.stringify(body)).not.toContain(fx.run);
  });
});
