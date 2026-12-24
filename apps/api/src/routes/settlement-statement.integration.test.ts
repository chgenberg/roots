/**
 * INTEGRATIONSTEST — avräkningsnotan.
 *
 * Notan är föreningens underlag till bokföringen. Summorna ska vara exakt
 * de avräkningen ger: en delåterbetald order räknas på det som står kvar,
 * en helt återbetald räknas som noll, frakt ingår aldrig, och andelen
 * avrundas per order. Notan får inte innehålla köparuppgifter.
 *
 * Stripe är stubbat. Inga riktiga betalningar rörs.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

const share = (goodsOre: number) => Math.round(goodsOre * 0.35);

interface Statement {
  preliminary: boolean;
  organization: { name: string; orgNumber: string | null };
  campaign: {
    name: string;
    status: string;
    startDate: string;
    endDate: string;
    endedOn: string | null;
    periodEnd: string;
  };
  orders: Array<{
    orderNumber: string;
    date: string;
    teamName: string;
    goodsOre: number;
    refundedOre: number;
    netOre: number;
    shareOre: number;
    fullyRefunded: boolean;
  }>;
  teams: Array<{
    teamId: string;
    orderCount: number;
    totalSalesOre: number;
    teamShareOre: number;
    rootsShareOre: number;
    payout: {
      status: string;
      teamShareOre: number;
      paymentReference: string | null;
      differsFromStatement: boolean;
      differenceReason: "refund" | "late_payment" | null;
    } | null;
  }>;
  totals: {
    orderCount: number;
    goodsOre: number;
    refundedOre: number;
    totalSalesOre: number;
    teamShareOre: number;
    rootsShareOre: number;
  };
  payout: { status: string; paidOre: number; pendingOre: number };
}

describe.skipIf(!HAS_DB)("avräkningsnotan stämmer med avräkningen (integration)", () => {
  let fx: SalesFixture;
  let other: SalesFixture;
  let internal: { cookie: string };
  let association: { cookie: string };
  let leader: { cookie: string };
  let outsider: { cookie: string };
  let compute: typeof import("../lib/settlement/compute");

  // Varuvärden valda så att 35 % inte blir jämnt och avrundningen per order syns.
  const A = 39_900; // rörs aldrig
  const B = 69_800; // 100 kr återbetalt före avräkningen
  const B_REFUND = 10_000;
  const C = 29_900; // 299 kr varor + 55 kr frakt
  const C_SHIPPING = 5_500;
  const D = 19_900; // helt återbetald före avräkningen
  const E = 49_900; // 200 kr återbetalt efter att utbetalningen är gjord
  const E_REFUND = 20_000;
  const ids = { a: "", b: "", c: "", d: "", e: "" };

  const NET_AT_SETTLEMENT = A + (B - B_REFUND) + C + E;
  const SHARE_AT_SETTLEMENT = share(A) + share(B - B_REFUND) + share(C) + share(E);

  async function refund(orderId: string, body: Record<string, unknown>) {
    const expectedRefundedOre = (await fx.getOrder(orderId))?.refundedOre ?? 0;
    return fx.json(
      `/v1/admin/orders/${orderId}/refund`,
      "POST",
      { requestId: `test-${randomUUID()}`, reason: "Kunden ångrade sig", expectedRefundedOre, ...body },
      internal.cookie
    );
  }

  async function statement(cookie: string, campaignId = fx.ids.campaign) {
    const res = await fx.request(`/v1/settlement/statement/${campaignId}`, {
      headers: cookie ? { cookie } : {},
    });
    const text = await res.text();
    const parsed = (() => {
      try {
        return JSON.parse(text) as { statement?: Statement; error?: string };
      } catch {
        return {};
      }
    })();
    return { status: res.status, text, statement: parsed.statement as Statement };
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "nota" });
    other = await createSalesFixture({ label: "nota-annan" });
    compute = await import("../lib/settlement/compute");
    internal = await fx.asUser(fx.ids.internalUser);
    association = await fx.asUser(fx.ids.associationUser);
    leader = await fx.asUser(fx.ids.leaderUser);
    outsider = await other.asUser(other.ids.associationUser);

    await fx.db
      .update(fx.schema.organizations)
      .set({ orgNumber: "802003-1236" })
      .where(fx.eq(fx.schema.organizations.id, fx.ids.org));

    ids.a = await fx.seedPaidCardOrder({ goodsOre: A, customerName: "Hemlig Köpare" });
    ids.b = await fx.seedPaidCardOrder({ goodsOre: B, qty: 2 });
    ids.c = await fx.seedPaidCardOrder({ goodsOre: C, shippingOre: C_SHIPPING, status: "SHIPPED" });
    ids.d = await fx.seedPaidCardOrder({ goodsOre: D });
    ids.e = await fx.seedPaidCardOrder({ goodsOre: E, status: "DELIVERED" });

    expect((await refund(ids.b, { goodsOre: B_REFUND, shippingOre: 0 })).status).toBe(200);
    expect((await refund(ids.d, { full: true })).status).toBe(200);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
    await other.cleanup();
  });

  it("finns först när kampanjen är avslutad, och bara för föreningen och Roots", async () => {
    // Kampanjen pågår: inget underlag än.
    expect((await statement(association.cookie)).status).toBe(409);

    await fx.endCampaign();
    expect((await statement("")).status).toBe(403);
    expect((await statement(leader.cookie)).status).toBe(403);
    expect((await statement(outsider.cookie)).status).toBe(403);
    expect((await statement(association.cookie, randomUUID())).status).toBe(404);
    expect((await statement(association.cookie)).status).toBe(200);
    expect((await statement(internal.cookie)).status).toBe(200);
  });

  it("är preliminär före avräkningen och visar samma summor som avräkningen sedan ger", async () => {
    const before = (await statement(association.cookie)).statement;
    expect(before.preliminary).toBe(true);
    expect(before.payout.status).toBe("NONE");
    expect(before.totals.totalSalesOre).toBe(NET_AT_SETTLEMENT);
    expect(before.totals.teamShareOre).toBe(SHARE_AT_SETTLEMENT);

    const generated = await fx.json(
      `/v1/settlement/generate/${fx.ids.campaign}`,
      "POST",
      {},
      association.cookie
    );
    expect(generated.status).toBe(200);
    const payout = await fx.getPayout();
    expect(payout.totalSalesOre).toBe(NET_AT_SETTLEMENT);
    expect(payout.teamShareOre).toBe(SHARE_AT_SETTLEMENT);

    const after = (await statement(association.cookie)).statement;
    expect(after.preliminary).toBe(false);
    expect(after.campaign.status).toBe("SETTLED");
    expect(after.organization.orgNumber).toBe("802003-1236");
    // Notans summor är utbetalningens belopp, öre för öre.
    expect(after.totals).toMatchObject({
      totalSalesOre: payout.totalSalesOre,
      teamShareOre: payout.teamShareOre,
      rootsShareOre: payout.rootsShareOre,
      orderCount: 4,
    });
    expect(after.teams).toHaveLength(1);
    expect(after.teams[0]).toMatchObject({
      teamId: fx.ids.team,
      orderCount: 4,
      totalSalesOre: payout.totalSalesOre,
      teamShareOre: payout.teamShareOre,
      payout: { status: "PENDING", teamShareOre: payout.teamShareOre, differsFromStatement: false },
    });
    expect(after.payout).toMatchObject({ status: "PENDING", paidOre: 0, pendingOre: payout.teamShareOre });

    // Och samma som beräkningen avräkningen själv använder.
    const computed = await compute.computeTeamSettlement(fx.db, fx.ids.campaign, fx.ids.team);
    expect(after.totals.totalSalesOre).toBe(computed.totalSalesOre);
    expect(after.totals.teamShareOre).toBe(computed.teamShareOre);
    const [grouped] = await compute.computeSettlementByTeam(fx.db, [fx.ids.campaign]);
    expect(grouped).toMatchObject({
      totalSalesOre: computed.totalSalesOre,
      teamShareOre: computed.teamShareOre,
      orderCount: 4,
    });
  });

  it("listar varje order med varuvärde, återbetalt och andel, och raderna summerar till summan", async () => {
    const s = (await statement(association.cookie)).statement;
    const row = (orderId: string) =>
      s.orders.find((o) => o.orderNumber === orderId.slice(0, 8).toUpperCase())!;

    expect(s.orders).toHaveLength(5);
    expect(row(ids.a)).toMatchObject({ goodsOre: A, refundedOre: 0, netOre: A, shareOre: share(A) });
    // Delåterbetald: andelen räknas på det som står kvar.
    expect(row(ids.b)).toMatchObject({
      goodsOre: B,
      refundedOre: B_REFUND,
      netOre: B - B_REFUND,
      shareOre: share(B - B_REFUND),
      fullyRefunded: false,
    });
    // Frakten ingår inte i varuvärdet.
    expect(row(ids.c)).toMatchObject({ goodsOre: C, refundedOre: 0, netOre: C, shareOre: share(C) });
    // Helt återbetald: står med, men räknas som noll.
    expect(row(ids.d)).toMatchObject({
      goodsOre: D,
      refundedOre: D,
      netOre: 0,
      shareOre: 0,
      fullyRefunded: true,
    });
    for (const o of s.orders) {
      expect(o.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(o.teamName).toContain("E2E Lag");
      expect(o.goodsOre - o.refundedOre).toBe(o.netOre);
    }

    const sum = (pick: (o: Statement["orders"][number]) => number) =>
      s.orders.reduce((total, o) => total + pick(o), 0);
    expect(sum((o) => o.netOre)).toBe(s.totals.totalSalesOre);
    expect(sum((o) => o.shareOre)).toBe(s.totals.teamShareOre);
    expect(sum((o) => o.goodsOre)).toBe(s.totals.goodsOre);
    expect(sum((o) => o.refundedOre)).toBe(s.totals.refundedOre);
    expect(s.totals.goodsOre - s.totals.refundedOre).toBe(s.totals.totalSalesOre);
    expect(s.totals.teamShareOre + s.totals.rootsShareOre).toBe(s.totals.totalSalesOre);
  });

  it("innehåller inga köparuppgifter och inga bankuppgifter", async () => {
    await fx.db.insert(fx.schema.organizationPayoutDetails).values({
      orgId: fx.ids.org,
      method: "BANKGIRO",
      accountNumber: "50501055",
      accountHolder: "E2E Förening",
    });
    const buyers = await fx.db
      .select({
        name: fx.schema.customerOrders.customerName,
        email: fx.schema.customerOrders.customerEmail,
      })
      .from(fx.schema.customerOrders)
      .where(fx.eq(fx.schema.customerOrders.campaignId, fx.ids.campaign));
    expect(buyers.length).toBeGreaterThanOrEqual(5);

    const json = (await statement(association.cookie)).text;
    const csvRes = await fx.request(`/v1/settlement/statement/${fx.ids.campaign}?format=csv`, {
      headers: { cookie: association.cookie },
    });
    const csv = await csvRes.text();
    for (const text of [json, csv]) {
      expect(text).not.toContain("Hemlig Köpare");
      for (const buyer of buyers) {
        expect(text).not.toContain(buyer.email);
        expect(text).not.toContain(buyer.name);
      }
      expect(text).not.toContain("50501055");
      expect(text).not.toContain("Testgatan");
      expect(text).not.toContain("0700000000");
    }
  });

  it("går att ladda ner som CSV och Excel med samma summor", async () => {
    const s = (await statement(association.cookie)).statement;
    const kr = (ore: number) => (ore / 100).toFixed(2).replace(".", ",");

    const csvRes = await fx.request(`/v1/settlement/statement/${fx.ids.campaign}?format=csv`, {
      headers: { cookie: association.cookie },
    });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    expect(csvRes.headers.get("content-disposition")).toMatch(
      /attachment; filename="Roots_avrakningsnota_.+\.csv"/
    );
    expect(csvRes.headers.get("cache-control")).toBe("no-store");
    // Byte order mark först, så att Excel läser å, ä och ö rätt.
    const csv = Buffer.from(await csvRes.arrayBuffer()).toString("utf8");
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("Avräkningsnota");
    expect(lines).toContain("Organisationsnummer;802003-1236");
    expect(lines).toContain(
      `Summa;;;${kr(s.totals.goodsOre)};${kr(s.totals.refundedOre)};${kr(s.totals.totalSalesOre)};;${kr(s.totals.teamShareOre)};`
    );
    const orderLine = lines.find((l) => l.startsWith(`${ids.b.slice(0, 8).toUpperCase()};`))!;
    expect(orderLine).toContain(
      `;${kr(B)};${kr(B_REFUND)};${kr(B - B_REFUND)};35;${kr(share(B - B_REFUND))};Delvis återbetald`
    );

    const xlsxRes = await fx.request(`/v1/settlement/statement/${fx.ids.campaign}?format=xlsx`, {
      headers: { cookie: internal.cookie },
    });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers.get("content-type")).toContain("spreadsheetml");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await xlsxRes.arrayBuffer()) as ArrayBuffer);
    const sheet = workbook.getWorksheet("Avräkningsnota")!;
    let sumRow: ExcelJS.Row | null = null;
    sheet.eachRow((row) => {
      if (row.getCell(1).value === "Summa") sumRow = row;
    });
    expect(sumRow).not.toBeNull();
    expect(sumRow!.getCell(6).value).toBe(s.totals.totalSalesOre / 100);
    expect(sumRow!.getCell(8).value).toBe(s.totals.teamShareOre / 100);
    const perTeam = workbook.getWorksheet("Per lag")!;
    expect(perTeam.getRow(2).getCell(4).value).toBe(s.totals.teamShareOre / 100);

    const english = await fx.request(
      `/v1/settlement/statement/${fx.ids.campaign}?format=csv&locale=en`,
      { headers: { cookie: association.cookie } }
    );
    expect(await english.text()).toMatch(/^Settlement statement\r\n/);
  });

  it("skriver standardnamnet på engelska i den engelska notan, och rör inte det sparade", async () => {
    const { db, schema, eq } = fx;
    const own = eq(schema.campaigns.id, fx.ids.campaign);
    const name = async () =>
      (await db.select({ name: schema.campaigns.name }).from(schema.campaigns).where(own))[0]!.name;
    const before = await name();
    const swedish = "Roots-försäljning hösten 2026";
    await db.update(schema.campaigns).set({ name: swedish }).where(own);
    try {
      const csv = async (locale: string) =>
        (
          await fx.request(`/v1/settlement/statement/${fx.ids.campaign}?format=csv`, {
            headers: { cookie: association.cookie, "x-roots-locale": locale },
          })
        ).text();
      const english = await csv("en");
      expect(english).toContain("Roots sale autumn 2026");
      expect(english).not.toContain(swedish);
      expect(await csv("sv")).toContain(swedish);
      expect(await name()).toBe(swedish);
    } finally {
      await db.update(schema.campaigns).set({ name: before }).where(own);
    }
  });

  it("visar utbetalningens status, och säger till när en order återbetalats efter utbetalningen", async () => {
    const payout = await fx.getPayout();
    const paid = await fx.json(
      `/v1/payouts/${payout.id}/status`,
      "PATCH",
      { status: "PAID", paymentReference: "SEB 2026-12-12", expectedTeamShareOre: payout.teamShareOre },
      internal.cookie
    );
    expect(paid.status).toBe(200);

    const settled = (await statement(association.cookie)).statement;
    expect(settled.payout).toMatchObject({
      status: "PAID",
      paidOre: SHARE_AT_SETTLEMENT,
      pendingOre: 0,
    });
    expect(settled.teams[0]!.payout).toMatchObject({
      status: "PAID",
      paymentReference: "SEB 2026-12-12",
      differsFromStatement: false,
    });

    // En order återbetalas delvis efter att pengarna är utbetalda.
    expect((await refund(ids.e, { goodsOre: E_REFUND, shippingOre: 0 })).status).toBe(200);
    const locked = await fx.getPayout();
    expect(locked.teamShareOre).toBe(SHARE_AT_SETTLEMENT);

    const after = (await statement(association.cookie)).statement;
    const expectedShare = SHARE_AT_SETTLEMENT - share(E) + share(E - E_REFUND);
    // Underlaget följer ordrarna; utbetalningen står kvar som den betalades.
    expect(after.totals.totalSalesOre).toBe(NET_AT_SETTLEMENT - E_REFUND);
    expect(after.totals.teamShareOre).toBe(expectedShare);
    expect(after.teams[0]!.payout).toMatchObject({
      status: "PAID",
      teamShareOre: SHARE_AT_SETTLEMENT,
      differsFromStatement: true,
      differenceReason: "refund",
    });
    const computed = await compute.computeTeamSettlement(fx.db, fx.ids.campaign, fx.ids.team);
    expect(after.totals.teamShareOre).toBe(computed.teamShareOre);

    const csvRes = await fx.request(`/v1/settlement/statement/${fx.ids.campaign}?format=csv`, {
      headers: { cookie: association.cookie },
    });
    const csv = await csvRes.text();
    expect(csv).toContain("återbetalats efter utbetalningen");
    expect(csv).not.toContain("betalades efter utbetalningen");
  });

  it("visar perioden till dagen kampanjen avslutades, när den avslutades i förtid", async () => {
    // Den andra föreningens kampanj pågår en vecka till och avslutas i dag.
    const { endCampaignForSettlement } = await import("../lib/settlement/close");
    const result = await endCampaignForSettlement(
      other.ids.campaign,
      { userId: other.ids.associationUser, role: "ASSOCIATION_ADMIN", orgId: other.ids.org },
      {}
    );
    expect(result.kind).toBe("ended");
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Stockholm",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    await vi.waitFor(async () => {
      const s = (await statement(outsider.cookie, other.ids.campaign)).statement;
      expect(s.campaign.endedOn).toBe(today);
    });
    const s = (await statement(outsider.cookie, other.ids.campaign)).statement;
    expect(s.campaign.endDate > today).toBe(true);
    expect(s.campaign.periodEnd).toBe(today);

    const csvRes = await fx.request(
      `/v1/settlement/statement/${other.ids.campaign}?format=csv`,
      { headers: { cookie: outsider.cookie } }
    );
    const csv = await csvRes.text();
    expect(csv).toContain(`Period;${s.campaign.startDate} – ${today}`);
    expect(csv).not.toContain(s.campaign.endDate);

    // En kampanj som satts till avslutad utan att det loggats visar det planerade datumet.
    const planned = (await statement(association.cookie)).statement;
    expect(planned.campaign.endedOn).toBeNull();
    expect(planned.campaign.periodEnd).toBe(planned.campaign.endDate);
  });

  it("säger att det inte finns något att betala ut när en kampanj avräknats utan försäljning", async () => {
    // Den andra föreningens kampanj avslutades ovan och har inga ordrar.
    const before = (await statement(outsider.cookie, other.ids.campaign)).statement;
    expect(before.payout.status).toBe("NONE");

    const generated = await other.json(
      `/v1/settlement/generate/${other.ids.campaign}`,
      "POST",
      {},
      outsider.cookie
    );
    expect(generated.status).toBe(200);

    const after = (await statement(outsider.cookie, other.ids.campaign)).statement;
    expect(after.campaign.status).toBe("SETTLED");
    expect(after.payout.status).toBe("NOTHING_DUE");
  });
});
