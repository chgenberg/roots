/**
 * INTEGRATIONSTEST — flera rättelser efter en betald utbetalning.
 *
 * En order kan betalas sent, mellanskillnaden regleras, och sedan
 * återbetalas en annan order (eller tvärtom). Riktning och belopp ska utgå
 * från det som senast reglerades, på Utbetalningar, på Idag, i
 * återbetalningens besked och i avräkningsnotan.
 *
 * Här provas också att två personer som markerar samma utbetalning får veta
 * det, och att en utbetalning på noll kronor aldrig ger ett mejl om pengar.
 *
 * Stripe är stubbat och mejlen fångas i minnet.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const share = (goodsOre: number) => Math.round(goodsOre * 0.35);
const kr = (ore: number) => (ore / 100).toFixed(2).replace(".", ",");

interface Review {
  needsReview: boolean;
  settledBaselineOre: number;
  outstandingOre: number;
  outstandingUnderpaidOre: number;
}
interface Listed {
  id: string;
  status: string;
  review: Review | null;
}

describe.skipIf(!HAS_DB)("rättelser efter utbetalning (integration)", () => {
  let fx: SalesFixture;
  let internal: { cookie: string };
  let association: { cookie: string };
  let markOrderPaid: (orderId: string) => Promise<unknown>;
  const sent: Array<{ to: string; subject: string; html: string }> = [];
  const savedAlert = process.env.ALERT_EMAIL;
  const ALERT_TO = "larm@roots-test.local";
  const first = { id: "" };
  const second = { id: "" };

  const markPaid = (id: string, paymentReference: string, expectedTeamShareOre?: number) =>
    fx.json(
      `/v1/payouts/${id}/status`,
      "PATCH",
      { status: "PAID", paymentReference, expectedTeamShareOre },
      internal.cookie
    );
  async function refund(orderId: string, goodsOre: number) {
    const order = await fx.getOrder(orderId);
    const res = await fx.json(
      `/v1/admin/orders/${orderId}/refund`,
      "POST",
      {
        requestId: `test-${randomUUID()}`,
        reason: "Rättelse i test",
        goodsOre,
        shippingOre: 0,
        expectedRefundedOre: order.refundedOre,
      },
      internal.cookie
    );
    expect(res.status).toBe(200);
    return res.body.payout as Record<string, unknown>;
  }
  async function listed(id: string): Promise<Listed> {
    const res = await fx.request("/v1/payouts", { headers: { cookie: internal.cookie } });
    expect(res.status).toBe(200);
    const row = ((await res.json()) as { payouts: Listed[] }).payouts.find((p) => p.id === id);
    if (!row) throw new Error("utbetalningen saknas i listan");
    return row;
  }
  const resolve = (id: string) =>
    fx.json(`/v1/payouts/${id}/review/resolve`, "POST", { note: "Reglerat" }, internal.cookie);
  async function todayGroup(key: string) {
    const res = await fx.request("/v1/admin/today", { headers: { cookie: internal.cookie } });
    const body = (await res.json()) as {
      groups: Array<{
        key: string;
        count: number;
        items: Array<{ id: string; code: string | null; amountOre: number | null }>;
      }>;
    };
    return body.groups.find((g) => g.key === key)!;
  }
  async function statement() {
    const { buildSettlementStatement } = await import("../lib/settlement/statement");
    return (await buildSettlementStatement(fx.ids.campaign))!;
  }
  /** En kortorder som väntar på betalning när kampanjen avräknas. */
  async function seedPending(goodsOre: number) {
    const id = await fx.seedPaidCardOrder({ goodsOre });
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ status: "PENDING", paidAt: null })
      .where(fx.eq(fx.schema.customerOrders.id, id));
    return id;
  }

  beforeAll(async () => {
    process.env.ALERT_EMAIL = ALERT_TO;
    fx = await createSalesFixture({ label: "rattelse" });
    const email = await import("../lib/email");
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        sent.push(msg);
        return { success: true, id: "test" };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
    const payment = await import("../lib/payments/order-payment");
    markOrderPaid = async (orderId) => {
      const order = await fx.getOrder(orderId);
      return payment.markOrderPaidFromStripe({
        order,
        snapshot: {
          sessionId: order.stripeCheckoutSessionId!,
          orderId,
          site: null,
          paid: true,
          expired: false,
          amountTotalOre: order.totalOre,
          currency: "SEK",
          selectedPaymentMethod: "card",
          locale: "sv",
          paymentIntentId: null,
          paidAt: null,
          amountRefundedOre: null,
        },
        source: "confirm_polling",
        header: payment.noRequestHeaders,
      });
    };
    internal = await fx.asUser(fx.ids.internalUser);
    association = await fx.asUser(fx.ids.associationUser);
    await fx.db.insert(fx.schema.organizationPayoutDetails).values({
      orgId: fx.ids.org,
      method: "BANKGIRO",
      accountNumber: "50501055",
      accountHolder: "E2E Förening",
    });
  });

  beforeEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (savedAlert === undefined) delete process.env.ALERT_EMAIL;
    else process.env.ALERT_EMAIL = savedAlert;
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
  });

  it("säger till den som markerar som nummer två, med den sparade referensen", async () => {
    first.id = await fx.seedPaidCardOrder({ goodsOre: 159_600 });
    second.id = await seedPending(39_900);
    await fx.endCampaign();
    const generated = await fx.json(
      `/v1/settlement/generate/${fx.ids.campaign}`,
      "POST",
      {},
      association.cookie
    );
    expect(generated.status).toBe(200);
    const payout = await fx.getPayout();
    expect(payout.teamShareOre).toBe(share(159_600));

    // Två personer trycker samtidigt: en markerar, den andra får veta det.
    const answers = await Promise.all([
      markPaid(payout.id, "Rut 1", payout.teamShareOre),
      markPaid(payout.id, "Ragnar 2", payout.teamShareOre),
    ]);
    expect(answers.map((a) => a.status)).toEqual([200, 200]);
    const saved = (await fx.getPayout()).paymentReference;
    const late = answers.filter((a) => a.body.alreadyPaid === true);
    expect(late).toHaveLength(1);
    expect(late[0]!.body).toMatchObject({ paymentReference: saved, status: "PAID" });
    expect(late[0]!.body.paidAt).toBeTruthy();

    // Och den som kommer långt senare.
    const again = await markPaid(payout.id, "Tredje", payout.teamShareOre);
    expect(again.body).toMatchObject({ alreadyPaid: true, paymentReference: saved });
    expect((await fx.getPayout()).paymentReference).toBe(saved);

    // Ett mejl, och det säger vilket lag det gäller.
    const admin = `e2e-forening-${fx.run}@roots-test.local`;
    await vi.waitFor(() => expect(sent.filter((m) => m.to === admin)).toHaveLength(1));
    expect(sent.find((m) => m.to === admin)!.subject).toContain(`E2E Lag ${fx.run}`);
  });

  it("räknar från det som redan reglerats: sen betalning, reglerad, sedan återbetalning", async () => {
    const payout = await fx.getPayout();
    await markOrderPaid(second.id);
    expect((await listed(payout.id)).review).toMatchObject({
      needsReview: true,
      outstandingUnderpaidOre: share(39_900),
      outstandingOre: 0,
    });
    expect((await todayGroup("payoutsFlagged")).items.find((i) => i.id === payout.id)).toMatchObject({
      code: "UNDERPAID",
      amountOre: share(39_900),
    });
    expect((await statement()).teams[0]!.payout).toMatchObject({
      differsFromStatement: true,
      differenceReason: "late_payment",
      differenceSettledAt: null,
    });

    expect((await resolve(payout.id)).status).toBe(200);
    // Reglerat: notan säger när, och inte längre att Roots ska betala.
    const settled = await statement();
    expect(settled.teams[0]!.payout).toMatchObject({
      differsFromStatement: true,
      differenceReason: null,
    });
    expect(settled.teams[0]!.payout!.differenceSettledAt).toBeTruthy();
    const { statementToCsv } = await import("../lib/settlement/statement");
    const csv = statementToCsv(settled, "sv");
    expect(csv).toMatch(/Mellanskillnaden reglerades \d{4}-\d{2}-\d{2}/);
    expect(csv).not.toMatch(/Roots betalar ut mellanskillnaden/);

    // 200 kr tillbaka på en annan order: nu har föreningen fått 70 kr för mycket.
    expect(await refund(first.id, 20_000)).toMatchObject({
      kind: "flagged",
      overpaidOre: 0,
      addedOre: 7_000,
      outstandingOre: 7_000,
      outstandingUnderpaidOre: 0,
    });
    expect((await listed(payout.id)).review).toMatchObject({
      needsReview: true,
      settledBaselineOre: share(159_600) + share(39_900),
      outstandingOre: 7_000,
      outstandingUnderpaidOre: 0,
    });
    expect((await todayGroup("payoutsFlagged")).items.find((i) => i.id === payout.id)).toMatchObject({
      code: "OVERPAID",
      amountOre: 7_000,
    });
    expect((await statement()).teams[0]!.payout!.differenceReason).toBe("refund");
  });

  it("och åt andra hållet: reglerad återbetalning, sedan sen betalning", async () => {
    const payout = await fx.getPayout();
    expect((await resolve(payout.id)).status).toBe(200);
    // Mer återbetalt, så att det rätta beloppet ligger under det utbetalda.
    await refund(first.id, 100_000);
    expect((await resolve(payout.id)).status).toBe(200);
    sent.length = 0;

    const late = await seedPending(29_900);
    await markOrderPaid(late);
    expect((await listed(payout.id)).review).toMatchObject({
      needsReview: true,
      outstandingOre: 0,
      outstandingUnderpaidOre: share(29_900),
    });
    // Larmet säger samma belopp som sidan.
    await vi.waitFor(() => expect(sent.some((m) => m.to === ALERT_TO)).toBe(true));
    expect(sent.find((m) => m.to === ALERT_TO)!.html).toContain(
      `Sammanlagt har föreningen ${kr(share(29_900))} kr kvar att få`
    );
    // Beloppen på utbetalningen har aldrig ändrats.
    expect((await fx.getPayout()).teamShareOre).toBe(share(159_600));
    expect((await fx.getPayout()).status).toBe("PAID");
  });

  it("en utbetalning på noll kronor väntar inte på någon och ger inget mejl", async () => {
    const payout = await fx.getPayout();
    await fx.db
      .update(fx.schema.payouts)
      .set({
        status: "PENDING",
        teamShareOre: 0,
        totalSalesOre: 0,
        rootsShareOre: 0,
        paidAt: null,
        paymentReference: null,
        reviewRequiredAt: null,
        reviewResolvedAt: null,
        reviewResolvedTeamShareOre: null,
        createdAt: new Date("2000-01-01T10:00:00Z"),
      })
      .where(fx.eq(fx.schema.payouts.id, payout.id));

    expect((await todayGroup("payoutsPending")).items.map((i) => i.id)).not.toContain(payout.id);
    expect((await statement()).payout.status).toBe("NOTHING_DUE");
    // Den syns ändå i listan, så att ingen undrar vart laget tog vägen.
    expect((await listed(payout.id)).status).toBe("PENDING");

    expect((await markPaid(payout.id, "0 kr", 0)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 300));
    // Köparens bekräftelse från testet före kan komma sent, så bara föreningens mejl räknas.
    const admin = `e2e-forening-${fx.run}@roots-test.local`;
    expect(sent.filter((m) => m.to === admin)).toHaveLength(0);
  });

  it("en gammal obetald utbetalning syns även när många nyare är betalda", async () => {
    const payout = await fx.getPayout();
    const old = new Date("2000-01-01T10:00:00Z");
    await fx.db
      .update(fx.schema.payouts)
      .set({ status: "PENDING", teamShareOre: 13_965, paidAt: null, createdAt: old })
      .where(fx.eq(fx.schema.payouts.id, payout.id));
    const extraTeams = await fx.db
      .insert(fx.schema.teams)
      .values(
        Array.from({ length: 201 }, (_, i) => ({
          orgId: fx.ids.org,
          campaignId: fx.ids.campaign,
          leaderId: fx.ids.leaderUser,
          name: `E2E Extra ${i}`,
          inviteToken: `x${i}-${fx.run}`.slice(0, 32),
        }))
      )
      .returning({ id: fx.schema.teams.id });
    const teamIds = extraTeams.map((t) => t.id);
    try {
      await fx.db.insert(fx.schema.payouts).values(
        teamIds.map((teamId) => ({
          campaignId: fx.ids.campaign,
          orgId: fx.ids.org,
          teamId,
          totalSalesOre: 39_900,
          rootsShareOre: 25_935,
          teamShareOre: 13_965,
          status: "PAID" as const,
          paidAt: new Date(),
        }))
      );
      const res = await fx.request("/v1/payouts", { headers: { cookie: internal.cookie } });
      const body = (await res.json()) as { payouts: Listed[]; paidTotal: number };
      expect(body.payouts.map((p) => p.id)).toContain(payout.id);
      expect(body.paidTotal).toBeGreaterThanOrEqual(201);
      expect(body.payouts.filter((p) => p.status === "PAID").length).toBeLessThan(body.paidTotal);

      const bank = await fx.request("/v1/payouts/bank-details", {
        headers: { cookie: internal.cookie },
      });
      const orgs = ((await bank.json()) as { organizations: Array<{ orgId: string }> }).organizations;
      expect(orgs.map((o) => o.orgId)).toContain(fx.ids.org);
    } finally {
      await fx.db
        .delete(fx.schema.payouts)
        .where(fx.inArray(fx.schema.payouts.teamId, teamIds));
      await fx.db.delete(fx.schema.teams).where(fx.inArray(fx.schema.teams.id, teamIds));
    }
  });
});
