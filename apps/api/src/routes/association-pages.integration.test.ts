/**
 * INTEGRATIONSTEST — föreningens sidor: samma siffror överallt, och
 * inbjudningarna till lagledare.
 *
 * Översikt, mål, kalender, avräkning och statistik läser kampanjens läge,
 * målet och försäljningen från GET /v1/association/overview. Summorna där
 * ska vara de avräkningen ger. Inbjudningarna listas med läge, och före
 * Roots godkännande går de inte att skicka om.
 *
 * Mejl och Stripe är stubbade.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

interface Overview {
  today: string;
  marginPercent: number;
  organization: { approved: boolean; payoutDetailsMissing: boolean; orgNumberMissing: boolean };
  currentCampaignId: string | null;
  campaigns: Array<{
    id: string;
    status: string;
    phase: string;
    daysLeft: number;
    goal: { type: string; value: number; source: string; teamGoalsTotal: number };
    totals: { salesOre: number; clubShareOre: number; rootsShareOre: number; orderCount: number };
    teamCount: number;
  }>;
  teams: Array<{
    id: string;
    campaignId: string;
    memberCount: number;
    salesOre: number;
    clubShareOre: number;
    orderCount: number;
    goalValue: number;
  }>;
}

interface Invite {
  id: string;
  teamName: string;
  invitedEmail: string | null;
  status: string;
  inviteUrl: string | null;
  canResend: boolean;
}

function stockholmDay(offsetDays: number): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Stockholm",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + offsetDays)).toISOString().slice(0, 10);
}

describe.skipIf(!HAS_DB)("föreningens sidor: samma källa och inbjudningar (integration)", () => {
  let fx: SalesFixture;
  let other: SalesFixture;
  let internal: { cookie: string };
  let association: { cookie: string };
  let leader: { cookie: string };
  let seller: { cookie: string };
  let compute: typeof import("../lib/settlement/compute");
  const sent: Array<{ to: string; subject: string }> = [];

  async function overview(cookie = association.cookie) {
    const res = await fx.request("/v1/association/overview", { headers: { cookie } });
    return { status: res.status, body: (await res.json()) as Overview };
  }
  const current = (o: Overview) => o.campaigns.find((c) => c.id === o.currentCampaignId)!;

  async function invites(cookie = association.cookie) {
    const res = await fx.request("/v1/association/team-invites", { headers: { cookie } });
    const body = (await res.json().catch(() => ({}))) as { approved?: boolean; invites?: Invite[] };
    return { status: res.status, approved: body.approved, invites: body.invites ?? [] };
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "sidor" });
    other = await createSalesFixture({ label: "sidor-annan" });
    compute = await import("../lib/settlement/compute");
    const email = await import("../lib/email");
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string }) => {
        sent.push({ to: msg.to, subject: msg.subject });
        return { success: true, id: `test-${sent.length}` };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
    internal = await fx.asUser(fx.ids.internalUser);
    association = await fx.asUser(fx.ids.associationUser);
    leader = await fx.asUser(fx.ids.leaderUser);
    seller = await fx.asUser(fx.ids.sellerUser);
  });

  afterEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (!HAS_DB || !fx) return;
    for (const f of [fx, other]) {
      await f.db
        .delete(f.schema.teamInvites)
        .where(f.eq(f.schema.teamInvites.orgId, f.ids.org));
      await f.db.delete(f.schema.teamGoals).where(f.eq(f.schema.teamGoals.teamId, f.ids.team));
      await f.cleanup();
    }
  });

  describe("översikten", () => {
    const A = 39_900;
    const B = 69_800;
    const B_REFUND = 10_000;
    const C_SHIPPING = 5_500;
    const C = 29_900;

    it("bara föreningens admin och intern admin med förening når den", async () => {
      expect((await fx.request("/v1/association/overview")).status).toBe(401);
      expect((await overview(leader.cookie)).status).toBe(403);
      expect((await overview(seller.cookie)).status).toBe(403);
      // Intern admin har ingen förening att visa.
      expect((await overview(internal.cookie)).status).toBe(403);
    });

    it("försäljningen och föreningens andel är avräkningens belopp", async () => {
      await fx.seedPaidCardOrder({ goodsOre: A });
      const b = await fx.seedPaidCardOrder({ goodsOre: B });
      await fx.seedPaidCardOrder({ goodsOre: C, shippingOre: C_SHIPPING, status: "DELIVERED" });
      // Delåterbetald: räknas på det som står kvar.
      await fx.db
        .update(fx.schema.customerOrders)
        .set({ refundedOre: B_REFUND })
        .where(fx.eq(fx.schema.customerOrders.id, b));
      // En obetald order räknas inte.
      const unpaid = await fx.placeOrder({ items: [{ productId: fx.ids.productA, qty: 1 }] });
      expect(unpaid.status).toBe(200);
      // Den andra föreningens försäljning syns inte här.
      await other.seedPaidCardOrder({ goodsOre: 99_900 });

      const { status, body } = await overview();
      expect(status).toBe(200);
      const computed = await compute.computeTeamSettlement(fx.db, fx.ids.campaign, fx.ids.team);
      expect(computed.totalSalesOre).toBe(A + (B - B_REFUND) + C);

      expect(body.currentCampaignId).toBe(fx.ids.campaign);
      expect(body.marginPercent).toBe(35);
      expect(current(body).totals).toEqual({
        salesOre: computed.totalSalesOre,
        clubShareOre: computed.teamShareOre,
        rootsShareOre: computed.rootsShareOre,
        orderCount: 3,
        packageCount: 3,
      });
      expect(body.teams).toHaveLength(1);
      expect(body.teams[0]).toMatchObject({
        id: fx.ids.team,
        campaignId: fx.ids.campaign,
        memberCount: 1,
        salesOre: computed.totalSalesOre,
        clubShareOre: computed.teamShareOre,
        orderCount: 3,
      });
      // Andelen avrundas per order, inte på summan.
      expect(computed.teamShareOre).toBe(
        Math.round(A * 0.35) + Math.round((B - B_REFUND) * 0.35) + Math.round(C * 0.35)
      );
    });

    it("målet är ett och samma: kampanjens mål, annars lagens mål ihop", async () => {
      expect(current((await overview()).body).goal).toEqual({
        type: "AMOUNT",
        value: 0,
        source: "NONE",
        teamGoalsTotal: 0,
      });

      const goal = await fx.json(
        "/v1/dashboard/association/team-goals",
        "PATCH",
        { teamId: fx.ids.team, campaignId: fx.ids.campaign, goalValue: 18_000, goalType: "AMOUNT" },
        association.cookie
      );
      expect(goal.status).toBe(200);
      let body = (await overview()).body;
      expect(current(body).goal).toEqual({
        type: "AMOUNT",
        value: 18_000,
        source: "TEAMS",
        teamGoalsTotal: 18_000,
      });
      expect(body.teams[0]!.goalValue).toBe(18_000);

      await fx.db
        .update(fx.schema.campaigns)
        .set({ goalValue: 50_000 })
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
      body = (await overview()).body;
      expect(current(body).goal).toEqual({
        type: "AMOUNT",
        value: 50_000,
        source: "CAMPAIGN",
        teamGoalsTotal: 18_000,
      });

      // Byter kampanjen måltyp står lagets mål kvar i kronor, utanför det fördelade.
      const setType = (goalType: "AMOUNT" | "PACKAGES") =>
        fx.db
          .update(fx.schema.campaigns)
          .set({ goalType })
          .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
      await setType("PACKAGES");
      body = (await overview()).body;
      expect(current(body).goal).toMatchObject({ type: "PACKAGES", teamGoalsTotal: 0 });
      expect(body.teams[0]).toMatchObject({ goalType: "AMOUNT", goalValue: 18_000 });
      await setType("AMOUNT");
    });

    it("räknar samma säljare som laget: pausade men inte stängda konton", async () => {
      const { sellers, users } = fx.schema;
      const setAccount = async (
        status: "ACTIVE" | "INACTIVE",
        account: { scheduledDeletionAt?: Date | null; deletedAt?: Date | null }
      ) => {
        await fx.db.update(sellers).set({ status }).where(fx.eq(sellers.id, fx.ids.seller));
        await fx.db.update(users).set(account).where(fx.eq(users.id, fx.ids.sellerUser));
      };
      const counts = async () => {
        const { body } = await overview();
        const read = async (path: string, cookie: string) =>
          (await fx.request(path, { headers: { cookie } })).json();
        const list = (await read("/v1/dashboard/association", association.cookie)) as {
          teams: Array<{ memberCount: number }>;
        };
        const team = (await read(`/v1/dashboard/team/${fx.ids.team}`, leader.cookie)) as {
          sellers: Array<{ accountClosed: boolean }>;
        };
        return {
          overview: body.teams[0]!.memberCount,
          list: list.teams[0]!.memberCount,
          team: team.sellers.filter((s) => !s.accountClosed).length,
          salesOre: body.teams[0]!.salesOre,
        };
      };

      const before = await counts();
      expect(before).toMatchObject({ overview: 1, list: 1, team: 1 });
      expect(before.salesOre).toBeGreaterThan(0);
      try {
        await setAccount("INACTIVE", { scheduledDeletionAt: null });
        expect(await counts()).toEqual(before);

        // Så sparas ett nej från vårdnadshavaren.
        const closed = { overview: 0, list: 0, team: 0, salesOre: before.salesOre };
        await fx.db
          .update(users)
          .set({ guardianEmail: `e2e-vh-${fx.run}@roots-test.local`, guardianConsentAt: null })
          .where(fx.eq(users.id, fx.ids.sellerUser));
        await setAccount("INACTIVE", { scheduledDeletionAt: new Date() });
        expect(await counts()).toEqual(closed);

        await setAccount("ACTIVE", { scheduledDeletionAt: null, deletedAt: new Date() });
        expect(await counts()).toEqual(closed);
      } finally {
        await setAccount("ACTIVE", { scheduledDeletionAt: null, deletedAt: null });
        await fx.db
          .update(users)
          .set({ guardianEmail: null })
          .where(fx.eq(users.id, fx.ids.sellerUser));
      }
    });

    it("läget följer både status och datum: slutdatum passerat är inte avslutad", async () => {
      let body = (await overview()).body;
      expect(current(body)).toMatchObject({ status: "ACTIVE", phase: "ONGOING" });
      expect(current(body).daysLeft).toBeGreaterThanOrEqual(6);

      await fx.db
        .update(fx.schema.campaigns)
        .set({ endDate: stockholmDay(-2) })
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
      body = (await overview()).body;
      expect(current(body)).toMatchObject({ status: "ACTIVE", phase: "PAST_END", daysLeft: -2 });

      const end = await fx.json(
        `/v1/association/campaigns/${fx.ids.campaign}/end`,
        "POST",
        {},
        association.cookie
      );
      expect(end.status).toBe(200);
      body = (await overview()).body;
      expect(current(body)).toMatchObject({ status: "ENDED", phase: "ENDED" });

      const before = current(body).totals;
      const settle = await fx.json(
        `/v1/settlement/generate/${fx.ids.campaign}`,
        "POST",
        {},
        association.cookie
      );
      expect(settle.status).toBe(200);
      body = (await overview()).body;
      expect(current(body)).toMatchObject({ status: "SETTLED", phase: "SETTLED" });
      // Det översikten visade före avräkningen är det som står på utbetalningen.
      const payout = await fx.getPayout();
      expect(payout.totalSalesOre).toBe(before.salesOre);
      expect(payout.teamShareOre).toBe(before.clubShareOre);
    });

    it("en ny kampanj som säljer går före den avräknade", async () => {
      const [next] = await fx.db
        .insert(fx.schema.campaigns)
        .values({
          orgId: fx.ids.org,
          name: `E2E Nästa kampanj ${fx.run}`,
          slug: `e2e-nasta-${fx.run}`,
          status: "ACTIVE",
          startDate: stockholmDay(1),
          endDate: stockholmDay(15),
          marginPercent: 35,
        })
        .returning();
      try {
        const body = (await overview()).body;
        expect(body.currentCampaignId).toBe(next.id);
        expect(current(body)).toMatchObject({
          phase: "UPCOMING",
          daysLeft: 15,
          totals: { salesOre: 0, clubShareOre: 0, rootsShareOre: 0, orderCount: 0 },
          teamCount: 0,
        });
        // Den avräknade kampanjens siffror står kvar på sin kampanj.
        const settled = body.campaigns.find((c) => c.id === fx.ids.campaign)!;
        expect(settled.totals.orderCount).toBe(3);
      } finally {
        await fx.db.delete(fx.schema.campaigns).where(fx.eq(fx.schema.campaigns.id, next.id));
      }
    });
  });

  describe("inbjudningar till lagledare", () => {
    const withEmail = () => `e2e-inv-${fx.run}-a@roots-test.local`;
    const second = () => `e2e-inv-${fx.run}-b@roots-test.local`;
    const byTeam = (list: Invite[], name: string) => list.find((i) => i.teamName === name)!;

    beforeAll(async () => {
      // Föreningen börjar som nyregistrerad, med en kampanj som väntar.
      await fx.db
        .update(fx.schema.organizations)
        .set({ verified: false })
        .where(fx.eq(fx.schema.organizations.id, fx.ids.org));
      await fx.db
        .update(fx.schema.campaigns)
        .set({ status: "DRAFT", endDate: stockholmDay(14) })
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
    });

    it("före godkännandet väntar inbjudningarna, och går inte att skicka om", async () => {
      const created = await fx.json(
        "/v1/association/quick-start",
        "POST",
        {
          teams: [
            { name: "P14 Blå", leaderEmail: withEmail() },
            { name: "F12", leaderEmail: second() },
            { name: "Klass 7B", leaderEmail: "" },
          ],
        },
        association.cookie
      );
      expect(created.status).toBe(201);
      expect(sent).toHaveLength(0);

      const list = await invites();
      expect(list.status).toBe(200);
      expect(list.approved).toBe(false);
      expect(list.invites).toHaveLength(3);
      expect(byTeam(list.invites, "P14 Blå")).toMatchObject({
        invitedEmail: withEmail(),
        status: "WAITING_APPROVAL",
        canResend: false,
      });
      expect(byTeam(list.invites, "P14 Blå").inviteUrl).toMatch(
        /\/registrera\/lagansvarig\/[0-9a-f]{32}$/
      );
      expect(byTeam(list.invites, "Klass 7B")).toMatchObject({
        invitedEmail: null,
        status: "LINK_ONLY",
        canResend: false,
      });

      const resend = await fx.json(
        `/v1/association/team-invites/${byTeam(list.invites, "P14 Blå").id}/resend`,
        "POST",
        {},
        association.cookie
      );
      expect(resend.status).toBe(409);
      expect(sent).toHaveLength(0);

      const phase = current((await overview()).body);
      expect(phase).toMatchObject({ status: "DRAFT", phase: "WAITING_APPROVAL" });
    });

    it("bara föreningens egen admin ser listan", async () => {
      expect((await fx.request("/v1/association/team-invites")).status).toBe(401);
      expect((await invites(leader.cookie)).status).toBe(403);
      expect((await invites(seller.cookie)).status).toBe(403);
      const stranger = await other.asUser(other.ids.associationUser);
      const theirs = await invites(stranger.cookie);
      expect(theirs.status).toBe(200);
      expect(theirs.invites).toHaveLength(0);
    });

    it("efter godkännandet är de skickade och går att skicka igen", async () => {
      const approve = await fx.json(
        `/v1/admin/organizations/${fx.ids.org}/approve`,
        "POST",
        {},
        internal.cookie
      );
      expect(approve.status).toBe(200);
      sent.length = 0;

      const list = await invites();
      expect(list.approved).toBe(true);
      expect(byTeam(list.invites, "P14 Blå")).toMatchObject({ status: "SENT", canResend: true });
      expect(byTeam(list.invites, "F12")).toMatchObject({ status: "SENT", canResend: true });
      expect(byTeam(list.invites, "Klass 7B")).toMatchObject({ status: "LINK_ONLY", canResend: false });

      const resend = await fx.json(
        `/v1/association/team-invites/${byTeam(list.invites, "P14 Blå").id}/resend`,
        "POST",
        {},
        association.cookie
      );
      expect(resend.status).toBe(200);
      expect(sent.map((m) => m.to)).toEqual([withEmail()]);
    });

    it("visar ett mejl som inte gick iväg, en använd och en utgången inbjudan", async () => {
      const list = (await invites()).invites;
      const { teamInvites } = fx.schema;
      await fx.db
        .update(teamInvites)
        .set({ emailSentAt: null })
        .where(fx.eq(teamInvites.id, byTeam(list, "P14 Blå").id));
      await fx.db
        .update(teamInvites)
        .set({ usedAt: new Date(), usedByTeamId: fx.ids.team })
        .where(fx.eq(teamInvites.id, byTeam(list, "F12").id));
      await fx.db
        .update(teamInvites)
        .set({ expiresAt: new Date(Date.now() - 60_000) })
        .where(fx.eq(teamInvites.id, byTeam(list, "Klass 7B").id));

      const after = (await invites()).invites;
      expect(byTeam(after, "P14 Blå")).toMatchObject({ status: "NOT_SENT", canResend: true });
      expect(byTeam(after, "F12")).toMatchObject({ status: "USED", canResend: false, inviteUrl: null });
      expect(byTeam(after, "Klass 7B")).toMatchObject({
        status: "EXPIRED",
        canResend: false,
        inviteUrl: null,
      });
    });
  });
});
