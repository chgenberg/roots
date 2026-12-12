/**
 * INTEGRATIONSTEST — intern admin avslutar en kampanj och startar avräkningen.
 *
 * Glömmer föreningen att avsluta kampanjen blir det ingen utbetalning. Intern
 * admin kan göra båda stegen i föreningens ställe, genom samma kod som
 * föreningens väg. Två föreningar med samma försäljning går här varsin väg,
 * och utfallet ska vara detsamma. Demokontot får inte göra något av stegen,
 * och ingenting markeras någonsin som betalt.
 *
 * Stripe är stubbat. Inga riktiga betalningar rörs.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

const share = (goodsOre: number) => Math.round(goodsOre * 0.35);

describe.skipIf(!HAS_DB)("intern admin avslutar kampanj och startar avräkning (integration)", () => {
  // Föreningens väg och adminens väg, med samma ordrar.
  let own: SalesFixture;
  let viaAdmin: SalesFixture;
  // En kampanj som fortfarande pågår.
  let ongoing: SalesFixture;
  let internal: { cookie: string };
  let demoInternal: { cookie: string };
  let demoUserId = "";

  const ORDERS = [39_900, 69_800, 29_900];
  const SALES = ORDERS.reduce((sum, ore) => sum + ore, 0);
  const SHARE = ORDERS.reduce((sum, ore) => sum + share(ore), 0);

  const post = (fx: SalesFixture, path: string, cookie: string) => fx.json(path, "POST", {}, cookie);

  async function campaignStatus(fx: SalesFixture) {
    const [row] = await fx.db
      .select({ status: fx.schema.campaigns.status })
      .from(fx.schema.campaigns)
      .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
    return row?.status;
  }

  async function payoutRows(fx: SalesFixture) {
    return fx.db
      .select()
      .from(fx.schema.payouts)
      .where(fx.eq(fx.schema.payouts.campaignId, fx.ids.campaign));
  }

  /** Audit-loggen skrivs utan att svaret väntar på den. */
  async function statusChanges(fx: SalesFixture, expected: number) {
    for (let i = 0; i < 40; i += 1) {
      const rows = await fx.db
        .select()
        .from(fx.schema.auditLogs)
        .where(fx.eq(fx.schema.auditLogs.entityId, fx.ids.campaign));
      const hits = rows
        .filter((r) => r.action === "campaign.status.changed")
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      if (hits.length >= expected) return hits;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return [];
  }

  /** Kampanjens datum räknas i svensk tid, så testet gör det också. */
  async function setEndDate(fx: SalesFixture, daysFromToday: number) {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Stockholm",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const [y, m, d] = today.split("-").map(Number);
    const date = new Date(Date.UTC(y!, m! - 1, d! + daysFromToday)).toISOString().slice(0, 10);
    await fx.db
      .update(fx.schema.campaigns)
      .set({ endDate: date })
      .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
  }

  beforeAll(async () => {
    own = await createSalesFixture({ label: "avslut-egen" });
    viaAdmin = await createSalesFixture({ label: "avslut-admin" });
    ongoing = await createSalesFixture({ label: "avslut-pagar" });
    for (const fx of [own, viaAdmin]) {
      for (const goodsOre of ORDERS) await fx.seedPaidCardOrder({ goodsOre });
      // Slutdatumet passerade för tre dagar sedan.
      await setEndDate(fx, -3);
    }
    await ongoing.seedPaidCardOrder({ goodsOre: ORDERS[0]! });

    const [demo] = await own.db
      .insert(own.schema.users)
      .values({
        email: `e2e-avslut-${own.run}@demo.se`,
        passwordHash: "not-used-in-this-test",
        role: "INTERNAL_ADMIN",
        orgId: null,
        contactName: "Demoadmin",
        mfaEnabledAt: new Date(),
      })
      .returning();
    demoUserId = demo.id;
    internal = await own.asUser(own.ids.internalUser);
    demoInternal = await own.asUser(demoUserId);
  });

  afterAll(async () => {
    if (!HAS_DB || !own) return;
    for (const fx of [own, viaAdmin, ongoing]) {
      await fx.db
        .delete(fx.schema.auditLogs)
        .where(fx.eq(fx.schema.auditLogs.entityId, fx.ids.campaign));
    }
    await own.db.delete(own.schema.users).where(own.eq(own.schema.users.id, demoUserId));
    await own.cleanup();
    await viaAdmin.cleanup();
    await ongoing.cleanup();
  });

  it("listan för intern admin visar kampanjer som passerat slutdatum, med vad avräkningen skulle ge", async () => {
    const res = await own.request("/v1/settlement/admin/campaigns", {
      headers: { cookie: internal.cookie },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      campaigns: Array<{
        id: string;
        status: string;
        orgName: string;
        totalSalesOre: number;
        teamShareOre: number;
        orderCount: number;
        payoutDetails: { state: string };
      }>;
    };
    const row = body.campaigns.find((c) => c.id === viaAdmin.ids.campaign);
    expect(row).toMatchObject({
      status: "ACTIVE",
      totalSalesOre: SALES,
      teamShareOre: SHARE,
      orderCount: ORDERS.length,
      payoutDetails: { state: "MISSING" },
    });
    expect(row!.orgName).toContain("E2E Förening");
    // En kampanj som pågår hör inte hemma i listan.
    expect(body.campaigns.map((c) => c.id)).not.toContain(ongoing.ids.campaign);

    // Bara intern admin.
    for (const userId of [
      own.ids.associationUser,
      own.ids.leaderUser,
      own.ids.sellerUser,
    ]) {
      const { cookie } = await own.asUser(userId);
      const denied = await own.request("/v1/settlement/admin/campaigns", { headers: { cookie } });
      expect(denied.status).toBe(403);
    }
  });

  it("demokontot kan varken avsluta kampanjen eller starta avräkningen", async () => {
    const end = await post(
      viaAdmin,
      `/v1/settlement/admin/campaigns/${viaAdmin.ids.campaign}/end`,
      demoInternal.cookie
    );
    expect(end.status).toBe(403);
    expect(await campaignStatus(viaAdmin)).toBe("ACTIVE");

    await viaAdmin.endCampaign();
    const generate = await post(
      viaAdmin,
      `/v1/settlement/generate/${viaAdmin.ids.campaign}`,
      demoInternal.cookie
    );
    expect(generate.status).toBe(403);
    expect(await campaignStatus(viaAdmin)).toBe("ENDED");
    expect(await payoutRows(viaAdmin)).toHaveLength(0);

    // Tillbaka till utgångsläget inför nästa test.
    await viaAdmin.db
      .update(viaAdmin.schema.campaigns)
      .set({ status: "ACTIVE" })
      .where(viaAdmin.eq(viaAdmin.schema.campaigns.id, viaAdmin.ids.campaign));
  });

  it("andra roller, och en annan förenings admin, kan inte avsluta kampanjen", async () => {
    const path = `/v1/settlement/admin/campaigns/${viaAdmin.ids.campaign}/end`;
    expect((await post(viaAdmin, path, "")).status).toBe(403);
    for (const userId of [
      viaAdmin.ids.associationUser,
      viaAdmin.ids.leaderUser,
      viaAdmin.ids.sellerUser,
    ]) {
      const { cookie } = await viaAdmin.asUser(userId);
      expect((await post(viaAdmin, path, cookie)).status).toBe(403);
    }
    // Föreningens egen väg gäller bara den egna föreningens kampanjer.
    const stranger = await own.asUser(own.ids.associationUser);
    const foreign = await post(
      viaAdmin,
      `/v1/association/campaigns/${viaAdmin.ids.campaign}/end`,
      stranger.cookie
    );
    expect(foreign.status).toBe(403);
    const foreignSettle = await post(
      viaAdmin,
      `/v1/settlement/generate/${viaAdmin.ids.campaign}`,
      stranger.cookie
    );
    expect(foreignSettle.status).toBe(403);
    expect(await campaignStatus(viaAdmin)).toBe("ACTIVE");
  });

  it("intern admin avslutar inte en kampanj som fortfarande pågår, men föreningen kan", async () => {
    const res = await post(
      ongoing,
      `/v1/settlement/admin/campaigns/${ongoing.ids.campaign}/end`,
      internal.cookie
    );
    expect(res.status).toBe(409);
    expect(String(res.body.error)).toMatch(/slutdatum/);
    expect(await campaignStatus(ongoing)).toBe("ACTIVE");

    // Sista dagen räknas som pågående.
    await setEndDate(ongoing, 0);
    expect(
      (
        await post(
          ongoing,
          `/v1/settlement/admin/campaigns/${ongoing.ids.campaign}/end`,
          internal.cookie
        )
      ).status
    ).toBe(409);

    const association = await ongoing.asUser(ongoing.ids.associationUser);
    const byClub = await post(
      ongoing,
      `/v1/association/campaigns/${ongoing.ids.campaign}/end`,
      association.cookie
    );
    expect(byClub.status).toBe(200);
    expect(await campaignStatus(ongoing)).toBe("ENDED");
  });

  it("adminens väg ger samma utfall som föreningens väg", async () => {
    // Föreningens väg.
    const association = await own.asUser(own.ids.associationUser);
    const ownEnd = await post(
      own,
      `/v1/association/campaigns/${own.ids.campaign}/end`,
      association.cookie
    );
    expect(ownEnd.status).toBe(200);
    expect(ownEnd.body).toMatchObject({ ok: true, status: "ENDED" });
    const ownSettle = await post(
      own,
      `/v1/settlement/generate/${own.ids.campaign}`,
      association.cookie
    );
    expect(ownSettle.status).toBe(200);

    // Adminens väg.
    const adminEnd = await post(
      viaAdmin,
      `/v1/settlement/admin/campaigns/${viaAdmin.ids.campaign}/end`,
      internal.cookie
    );
    expect(adminEnd.status).toBe(200);
    expect(adminEnd.body).toMatchObject({ ok: true, status: "ENDED" });
    expect(await campaignStatus(viaAdmin)).toBe("ENDED");
    // Avräkningen startas för sig. Ingenting händer av sig självt.
    expect(await payoutRows(viaAdmin)).toHaveLength(0);

    const again = await post(
      viaAdmin,
      `/v1/settlement/admin/campaigns/${viaAdmin.ids.campaign}/end`,
      internal.cookie
    );
    expect(again.body).toMatchObject({ ok: true, alreadyEnded: true });

    const adminSettle = await post(
      viaAdmin,
      `/v1/settlement/generate/${viaAdmin.ids.campaign}`,
      internal.cookie
    );
    expect(adminSettle.status).toBe(200);

    expect(await campaignStatus(own)).toBe("SETTLED");
    expect(await campaignStatus(viaAdmin)).toBe("SETTLED");

    const [ownPayout] = await payoutRows(own);
    const [adminPayout] = await payoutRows(viaAdmin);
    expect(await payoutRows(own)).toHaveLength(1);
    expect(await payoutRows(viaAdmin)).toHaveLength(1);
    const amounts = (p: typeof ownPayout) => ({
      totalSalesOre: p.totalSalesOre,
      teamShareOre: p.teamShareOre,
      rootsShareOre: p.rootsShareOre,
      status: p.status,
      paidAt: p.paidAt,
      paymentReference: p.paymentReference,
    });
    expect(amounts(adminPayout)).toEqual(amounts(ownPayout));
    expect(amounts(adminPayout)).toEqual({
      totalSalesOre: SALES,
      teamShareOre: SHARE,
      rootsShareOre: SALES - SHARE,
      // Väntande: bara en människa markerar en utbetalning som betald.
      status: "PENDING",
      paidAt: null,
      paymentReference: null,
    });
    expect(adminPayout.orgId).toBe(viaAdmin.ids.org);

    const strip = (settlements: unknown) =>
      (settlements as Array<Record<string, unknown>>).map(
        ({ totalSalesOre, teamShareOre, rootsShareOre }) => ({
          totalSalesOre,
          teamShareOre,
          rootsShareOre,
        })
      );
    expect(strip(adminSettle.body.settlements)).toEqual(strip(ownSettle.body.settlements));

    // En andra körning ändrar ingenting.
    const rerun = await post(
      viaAdmin,
      `/v1/settlement/generate/${viaAdmin.ids.campaign}`,
      internal.cookie
    );
    expect(rerun.status).toBe(400);
    expect(await payoutRows(viaAdmin)).toHaveLength(1);
  });

  it("båda vägarna lämnar samma spår i audit-loggen, med vem som gjorde det", async () => {
    const ownLog = await statusChanges(own, 2);
    const adminLog = await statusChanges(viaAdmin, 2);
    expect(ownLog.map((r) => (r.meta as { to: string }).to)).toEqual(["ENDED", "SETTLED"]);
    expect(adminLog.map((r) => (r.meta as { to: string }).to)).toEqual(["ENDED", "SETTLED"]);

    for (const row of ownLog) {
      expect(row.userId).toBe(own.ids.associationUser);
      expect(row.meta).toMatchObject({ actorRole: "ASSOCIATION_ADMIN", orgId: own.ids.org });
    }
    for (const row of adminLog) {
      expect(row.userId).toBe(own.ids.internalUser);
      expect(row.meta).toMatchObject({ actorRole: "INTERNAL_ADMIN", orgId: viaAdmin.ids.org });
    }
    expect(adminLog[1]!.meta).toMatchObject({
      from: "ENDED",
      totalSalesOre: SALES,
      totalTeamShareOre: SHARE,
      checksumOk: true,
    });
  });

  it("efter avräkningen ligger kampanjen inte kvar i adminens lista", async () => {
    const res = await own.request("/v1/settlement/admin/campaigns", {
      headers: { cookie: internal.cookie },
    });
    const body = (await res.json()) as { campaigns: Array<{ id: string; status: string }> };
    const listed = body.campaigns.map((c) => c.id);
    expect(listed).not.toContain(own.ids.campaign);
    expect(listed).not.toContain(viaAdmin.ids.campaign);
    // Den som föreningen avslutade men inte avräknade väntar på avräkning.
    expect(body.campaigns.find((c) => c.id === ongoing.ids.campaign)).toMatchObject({
      status: "ENDED",
    });
  });
});
