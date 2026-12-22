/**
 * INTEGRATIONSTEST — föreningens egna val: vem som kan bjudas in, ta bort en
 * inbjudan, byta lagnamn, datum på kampanjen, paketmål, leveransmarkering och
 * skillnader på utbetalningar. Mejl är stubbat.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

interface Overview {
  currentCampaignId: string;
  campaigns: Array<{
    id: string;
    deliveryDate: string | null;
    allowSalesOutsidePeriod: boolean;
    shippableOrderCount: number;
    waitingAtRootsCount: number;
    totals: { orderCount: number; packageCount: number };
  }>;
  teams: Array<{ id: string; name: string; orderCount: number; packageCount: number }>;
}

function day(offset: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm" }).format(
    new Date()
  );
  return new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

describe.skipIf(!HAS_DB)("föreningens val (integration)", () => {
  let fx: SalesFixture;
  let cookie: string;
  const leader = () => `e2e-lagledare-${fx.run}@roots-test.local`;
  const fresh = (n: string) => `e2e-club-${fx.run}-${n}@roots-test.local`;

  const invite = (teamName: string, invitedEmail?: string) =>
    fx.json(
      "/v1/association/team-invites",
      "POST",
      { campaignId: fx.ids.campaign, teamName, invitedEmail },
      cookie
    );
  const overview = async () =>
    (await (
      await fx.request("/v1/association/overview", { headers: { cookie } })
    ).json()) as Overview;
  const inviteRows = () =>
    fx.db
      .select()
      .from(fx.schema.teamInvites)
      .where(fx.eq(fx.schema.teamInvites.orgId, fx.ids.org));

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "klubbval" });
    const email = await import("../lib/email");
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async () => ({ success: true, id: "test" }),
    } as unknown as ReturnType<typeof email.getEmailSender>);
    cookie = (await fx.asUser(fx.ids.associationUser)).cookie;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (!HAS_DB || !fx) return;
    await fx.db
      .delete(fx.schema.teamInvites)
      .where(fx.eq(fx.schema.teamInvites.orgId, fx.ids.org));
    const extra = await fx.db
      .select({ id: fx.schema.campaigns.id })
      .from(fx.schema.campaigns)
      .where(fx.eq(fx.schema.campaigns.orgId, fx.ids.org));
    await fx.cleanup().catch(async () => {
      for (const c of extra) {
        await fx.db.delete(fx.schema.campaigns).where(fx.eq(fx.schema.campaigns.id, c.id));
      }
    });
  });

  it("en adress med konto kan inte bjudas in, varken för sig eller i snabbstarten", async () => {
    const single = await invite("P11", leader());
    expect(single.status).toBe(409);
    expect(single.body.error).toContain("har redan ett konto");
    const quick = await fx.json(
      "/v1/association/quick-start",
      "POST",
      { teams: [{ name: "P11", leaderEmail: leader() }] },
      cookie
    );
    expect(quick.status).toBe(409);
    expect(await inviteRows()).toHaveLength(0);
  });

  it("två lag i samma kampanj kan inte heta likadant", async () => {
    const res = await invite(`e2e lag ${fx.run}`);
    expect(res.status).toBe(409);
  });

  it("två samtidiga snabbstarter ger en inbjudan", async () => {
    const send = () =>
      fx.json(
        "/v1/association/quick-start",
        "POST",
        { teams: [{ name: "F12", leaderEmail: fresh("samtidig") }] },
        cookie
      );
    const results = await Promise.all([send(), send()]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(await inviteRows()).toHaveLength(1);
  });

  it("en oanvänd inbjudan tas bort och länken slutar gälla", async () => {
    const [row] = await inviteRows();
    const res = await fx.request(`/v1/association/team-invites/${row!.id}`, {
      method: "DELETE",
      headers: { cookie },
    });
    expect(res.status).toBe(200);
    expect(await inviteRows()).toHaveLength(0);
    expect((await fx.request(`/v1/association/team-invites/${row!.token}`)).status).toBe(404);
  });

  it("laget kan byta namn", async () => {
    const res = await fx.json(
      `/v1/association/teams/${fx.ids.team}`,
      "PATCH",
      { name: "P14 Vit" },
      cookie
    );
    expect(res.status).toBe(200);
    expect((await overview()).teams[0]!.name).toBe("P14 Vit");
    const other = (await fx.asUser(fx.ids.leaderUser)).cookie;
    const denied = await fx.json(
      `/v1/association/teams/${fx.ids.team}`,
      "PATCH",
      { name: "Annat" },
      other
    );
    expect(denied.status).toBe(403);
  });

  it("paketen räknas, och bara det Roots lämnat till lagret går att markera", async () => {
    await fx.seedPaidCardOrder({ goodsOre: 3 * 39_900, qty: 3 });
    const second = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
    let body = await overview();
    expect(body.teams[0]).toMatchObject({ orderCount: 2, packageCount: 4 });
    expect(body.campaigns[0]).toMatchObject({
      totals: { packageCount: 4 },
      shippableOrderCount: 0,
      waitingAtRootsCount: 2,
    });

    await fx.db
      .update(fx.schema.customerOrders)
      .set({ sentToWarehouseAt: new Date() })
      .where(fx.eq(fx.schema.customerOrders.id, second));
    body = await overview();
    expect(body.campaigns[0]).toMatchObject({ shippableOrderCount: 1, waitingAtRootsCount: 1 });
  });

  it("leveransdatumet kan sättas, ändras och tas bort, men inte före start", async () => {
    const patch = (deliveryDate: string) =>
      fx.json(
        `/v1/association/campaigns/${fx.ids.campaign}`,
        "PATCH",
        { deliveryDate },
        cookie
      );
    expect((await patch(day(20))).status).toBe(200);
    expect((await overview()).campaigns[0]!.deliveryDate).toBe(day(20));
    expect((await patch(day(-30))).status).toBe(400);
    expect((await patch("2027-13-40")).status).toBe(400);
    expect((await patch("")).status).toBe(200);
    expect((await overview()).campaigns[0]!.deliveryDate).toBeNull();
  });

  it("en ny kampanj kan inte ligga bakåt i tiden, och tränger inte undan den som säljer", async () => {
    const create = (startDate: string, endDate: string) =>
      fx.json(
        "/v1/association/campaigns",
        "POST",
        { name: `E2E Ny ${fx.run}`, startDate, endDate },
        cookie
      );
    expect((await create("2025-01-01", "2025-01-10")).status).toBe(400);
    const created = await create(day(0), day(60));
    expect(created.status).toBe(201);
    try {
      expect((await overview()).currentCampaignId).toBe(fx.ids.campaign);
    } finally {
      await fx.db
        .delete(fx.schema.campaigns)
        .where(fx.eq(fx.schema.campaigns.id, created.body.id as string));
    }
  });

  it("föreningen får veta vad en utbetalning skiljer sig med", async () => {
    await fx.endCampaign();
    const settled = await fx.json(
      `/v1/settlement/generate/${fx.ids.campaign}`,
      "POST",
      {},
      cookie
    );
    expect(settled.status).toBe(200);
    const payout = await fx.getPayout();
    await fx.db
      .update(fx.schema.payouts)
      .set({ status: "PAID", teamShareOre: payout!.teamShareOre - 1_000, reviewRequiredAt: new Date() })
      .where(fx.eq(fx.schema.payouts.id, payout!.id));
    const res = await fx.request(`/v1/settlement/by-campaign/${fx.ids.campaign}`, {
      headers: { cookie },
    });
    const body = (await res.json()) as {
      payouts: Array<{ stillOwedOre: number; paidTooMuchOre: number }>;
    };
    expect(body.payouts[0]).toMatchObject({ stillOwedOre: 1_000, paidTooMuchOre: 0 });
  });
});
