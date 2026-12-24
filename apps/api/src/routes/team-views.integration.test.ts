/**
 * INTEGRATIONSTEST — det lagledaren och säljaren ser: listor, notiser, chatt,
 * statistik och lagets mål.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

interface Item {
  type: string;
  title: string;
  body: string;
}

describe.skipIf(!HAS_DB)("lagets och säljarens vyer (integration)", () => {
  let fx: SalesFixture;
  let seller = "";
  let leader = "";
  let association = "";

  async function get<T>(path: string, cookie: string): Promise<T> {
    const res = await fx.request(path, { headers: { cookie } });
    expect(res.status).toBe(200);
    return (await res.json()) as T;
  }
  const bell = async (cookie: string) =>
    (await get<{ items: Item[] }>("/v1/notifications", cookie)).items;

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "lagvyer" });
    seller = (await fx.asUser(fx.ids.sellerUser)).cookie;
    leader = (await fx.asUser(fx.ids.leaderUser)).cookie;
    association = (await fx.asUser(fx.ids.associationUser)).cookie;
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.db
      .delete(fx.schema.teamMessages)
      .where(fx.eq(fx.schema.teamMessages.teamId, fx.ids.team));
    await fx.db
      .delete(fx.schema.teamGoals)
      .where(fx.eq(fx.schema.teamGoals.teamId, fx.ids.team));
    await fx.cleanup();
  });

  it("visar inte obetalda, nekade eller avbrutna kortköp som beställningar", async () => {
    await fx.seedPaidCardOrder({ goodsOre: 39_900, customerName: "Betalar Berit" });
    const shipped = await fx.seedPaidCardOrder({
      goodsOre: 39_900,
      status: "SHIPPED",
      customerName: "Skickad Sara",
    });
    for (const status of ["PENDING", "FAILED", "CANCELLED"] as const) {
      const id = await fx.seedPaidCardOrder({ goodsOre: 39_900, customerName: `Ej ${status}` });
      await fx.db
        .update(fx.schema.customerOrders)
        .set({ status, paidAt: null })
        .where(fx.eq(fx.schema.customerOrders.id, id));
    }
    expect(shipped).toBeTruthy();

    for (const [path, cookie] of [
      ["/v1/dashboard/seller", seller],
      [`/v1/dashboard/team/${fx.ids.team}`, leader],
      ["/v1/dashboard/association", association],
    ] as const) {
      const body = await get<{ orders: Array<{ customerName: string }> }>(path, cookie);
      expect(body.orders.map((o) => o.customerName).sort()).toEqual([
        "Betalar Berit",
        "Skickad Sara",
      ]);
    }

    for (const cookie of [seller, leader, association]) {
      const items = await bell(cookie);
      expect(items.filter((i) => `${i.title} ${i.body}`.includes("Ej "))).toEqual([]);
      expect(items.find((i) => i.body.includes("Skickad Sara"))?.title).toBe("Order skickad");
      expect(items.find((i) => i.body.includes("Betalar Berit"))?.type).toBe("ORDER_PAID");
    }
  });

  it("räknar dagen i svensk tid", async () => {
    // 23:30 UTC är 00:30 eller 01:30 nästa dag i Sverige.
    const late = new Date();
    late.setUTCDate(late.getUTCDate() - 3);
    late.setUTCHours(23, 30, 0, 0);
    const id = await fx.seedPaidCardOrder({ goodsOre: 10_000 });
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ createdAt: late })
      .where(fx.eq(fx.schema.customerOrders.id, id));

    const next = new Date(late.getTime() + 86_400_000).toISOString().slice(0, 10);
    const stats = await get<{ daily: Array<{ day: string; salesOre: number }> }>(
      "/v1/dashboard/seller/stats",
      seller
    );
    expect(stats.daily.find((d) => d.day === next)?.salesOre).toBe(10_000);
  });

  it("visar lagets andel avrundad per order, samma öre som avräkningen", async () => {
    const own = await createSalesFixture({ label: "lagoren" });
    try {
      // 35 % av 199,50 är 69,825. Per order 69,83, på summan 139,65.
      await own.seedPaidCardOrder({ goodsOre: 19950 });
      await own.seedPaidCardOrder({ goodsOre: 19950 });
      const { cookie } = await own.asUser(own.ids.leaderUser);
      const res = await own.request(`/v1/dashboard/team/${own.ids.team}`, { headers: { cookie } });
      const { stats } = (await res.json()) as { stats: Record<string, number> };
      expect(stats).toMatchObject({ totalSalesOre: 39900, teamEarningsOre: 13966 });

      const { computeTeamSettlement } = await import("../lib/settlement/compute");
      const settled = await computeTeamSettlement(own.db, own.ids.campaign, own.ids.team);
      expect(settled.teamShareOre).toBe(stats.teamEarningsOre);
    } finally {
      await own.cleanup();
    }
  });

  it("räknar lagets eget mål före föreningens", async () => {
    await fx.db
      .update(fx.schema.campaigns)
      .set({ goalType: "AMOUNT", goalValue: 100_000 })
      .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
    const path = `/v1/dashboard/team/${fx.ids.team}/stats`;
    const without = await get<{ goalOre: number; goalSource: string }>(path, leader);
    expect(without).toMatchObject({ goalOre: 10_000_000, goalSource: "campaign" });

    await fx.db.insert(fx.schema.teamGoals).values({
      teamId: fx.ids.team,
      campaignId: fx.ids.campaign,
      goalType: "AMOUNT",
      goalValue: 600,
    });
    const own = await get<{ goalOre: number; goalSource: string }>(path, leader);
    expect(own).toMatchObject({ goalOre: 60_000, goalSource: "team" });
    const team = await get<{ milestones: { achieved: Array<{ id: string }> } }>(
      `/v1/dashboard/team/${fx.ids.team}`,
      leader
    );
    expect(team.milestones.achieved.map((m) => m.id)).toContain("goal_reached");
  });

  it("visar lagets mål i lagets egen enhet", async () => {
    type Stats = {
      goalOre: number;
      goalSource: string;
      packageGoal: { goal: number; current: number } | null;
    };
    const path = `/v1/dashboard/team/${fx.ids.team}/stats`;
    const setCampaignType = (goalType: "AMOUNT" | "PACKAGES") =>
      fx.db
        .update(fx.schema.campaigns)
        .set({ goalType })
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));

    await setCampaignType("PACKAGES");
    expect(await get<Stats>(path, leader)).toMatchObject({
      goalOre: 60_000,
      goalSource: "team",
      packageGoal: null,
    });

    await setCampaignType("AMOUNT");
    await fx.db
      .update(fx.schema.teamGoals)
      .set({ goalType: "PACKAGES", goalValue: 12 })
      .where(fx.eq(fx.schema.teamGoals.teamId, fx.ids.team));
    const stats = await get<Stats>(path, leader);
    const overview = await get<{ teams: Array<{ id: string; packageCount: number }> }>(
      "/v1/association/overview",
      association
    );
    const current = overview.teams.find((t) => t.id === fx.ids.team)!.packageCount;
    expect(current).toBeGreaterThan(0);
    expect(stats).toMatchObject({
      goalOre: 0,
      goalSource: "team",
      packageGoal: { goal: 12, current },
    });
  });

  it("visar de 100 senaste meddelandena, även dem till hela laget", async () => {
    const start = Date.now() - 200_000;
    await fx.db.insert(fx.schema.teamMessages).values(
      Array.from({ length: 105 }, (_, i) => ({
        orgId: fx.ids.org,
        teamId: fx.ids.team,
        senderUserId: fx.ids.leaderUser,
        recipientSellerId: i === 104 ? null : fx.ids.seller,
        body: `nr ${i + 1}`,
        createdAt: new Date(start + i * 1000),
      }))
    );

    for (const [path, cookie] of [
      ["/v1/chat/seller", seller],
      [`/v1/chat/team/${fx.ids.team}/seller/${fx.ids.seller}`, leader],
    ] as const) {
      const { messages } = await get<{
        messages: Array<{ body: string; isBroadcast: boolean }>;
      }>(path, cookie);
      expect(messages).toHaveLength(100);
      expect(messages[0].body).toBe("nr 6");
      expect(messages.at(-1)).toMatchObject({ body: "nr 105", isBroadcast: true });
    }
  });

  it("säger till i klockan om olästa meddelanden, åt båda håll", async () => {
    const chat = async (cookie: string) =>
      (await bell(cookie)).filter((i) => i.type === "CHAT_MESSAGE");

    // Raden räknar bland de 100 senaste, varav ett gick till hela laget.
    expect((await chat(seller)).map((i) => i.title).sort()).toEqual([
      "99 nya meddelanden från lagledaren",
      "Meddelande till hela laget",
    ]);
    // Lagledarens egna meddelanden ger inte lagledaren någon notis.
    expect(await chat(leader)).toEqual([]);

    await fx.json("/v1/chat/seller", "POST", { body: "Hej coach" }, seller);
    expect(await chat(leader)).toMatchObject([
      { title: "Nytt meddelande från Testsäljare", body: "Hej coach" },
    ]);

    await fx.json(
      `/v1/chat/team/${fx.ids.team}/read`,
      "POST",
      { sellerId: fx.ids.seller },
      leader
    );
    expect(await chat(leader)).toEqual([]);
  });

  it("markerar ett raderat konto så att det inte räknas hos laget", async () => {
    await fx.db
      .update(fx.schema.users)
      .set({ deletedAt: new Date() })
      .where(fx.eq(fx.schema.users.id, fx.ids.sellerUser));
    const team = await get<{ sellers: Array<{ accountClosed: boolean }> }>(
      `/v1/dashboard/team/${fx.ids.team}`,
      leader
    );
    expect(team.sellers).toMatchObject([{ accountClosed: true }]);
    const { threads } = await get<{ threads: unknown[] }>(
      `/v1/chat/team/${fx.ids.team}/threads`,
      leader
    );
    expect(threads).toEqual([]);
  });
});
