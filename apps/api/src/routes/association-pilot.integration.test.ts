/**
 * INTEGRATIONSTEST — det föreningen behöver inför provtestet: leveransadress
 * för samlad leverans (och att den hamnar i plocklistan), att kampanjen från
 * snabbstarten går att ändra, och att inbjudningar som köats före
 * godkännandet skickas även om de hunnit gå ut.
 *
 * Mejl är stubbat; testet läser vad som skulle ha skickats.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("föreningens pilotflöde (integration)", () => {
  let fx: SalesFixture;
  let email: typeof import("../lib/email");
  let redis: typeof import("../lib/redis")["redis"];
  const cookies = { association: "", leader: "", internal: "", demo: "", secondAdmin: "", fresh: "" };
  const extra = { demo: "", secondAdmin: "", freshOrg: "", freshAdmin: "" };
  const sent: Array<{ to: string; subject: string; html: string }> = [];

  const stockholmDay = (offsetDays = 0) => {
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(
      new Date()
    );
    const [y, m, d] = today.split("-").map(Number);
    return new Date(Date.UTC(y!, m! - 1, d! + offsetDays)).toISOString().slice(0, 10);
  };

  beforeAll(async () => {
    const { createSalesFixture } = await import("./__fixtures__/sales-fixture");
    fx = await createSalesFixture({ label: "pilot" });
    email = await import("../lib/email");
    redis = (await import("../lib/redis")).redis;

    const [demo, secondAdmin] = await fx.db
      .insert(fx.schema.users)
      .values([
        {
          email: `e2e-pilot-${fx.run}@demo.se`,
          passwordHash: "not-used-in-this-test",
          role: "INTERNAL_ADMIN",
          orgId: null,
          contactName: "Demoadmin",
          mfaEnabledAt: new Date(),
        },
        {
          email: `e2e-pilot-admin2-${fx.run}@roots-test.local`,
          passwordHash: "not-used-in-this-test",
          role: "ASSOCIATION_ADMIN",
          orgId: fx.ids.org,
          contactName: "Andra Admin",
          // Yngre än föreningens första admin. Ett dygn fram, eftersom
          // databasens egen tid och en tid härifrån kan skilja en tidszon.
          createdAt: new Date(Date.now() + 2 * 86_400_000),
        },
      ])
      .returning();
    extra.demo = demo!.id;
    extra.secondAdmin = secondAdmin!.id;

    // En nyregistrerad förening utan kampanj, för snabbstarten och godkännandet.
    const [org] = await fx.db
      .insert(fx.schema.organizations)
      .values({ name: `E2E Pilot Ny ${fx.run}`, type: "association", verified: false })
      .returning();
    extra.freshOrg = org!.id;
    const [freshAdmin] = await fx.db
      .insert(fx.schema.users)
      .values({
        email: `e2e-pilot-ny-${fx.run}@roots-test.local`,
        passwordHash: "not-used-in-this-test",
        role: "ASSOCIATION_ADMIN",
        orgId: org!.id,
        contactName: "Nora Ny",
      })
      .returning();
    extra.freshAdmin = freshAdmin!.id;

    cookies.association = (await fx.asUser(fx.ids.associationUser)).cookie;
    cookies.leader = (await fx.asUser(fx.ids.leaderUser)).cookie;
    cookies.internal = (await fx.asUser(fx.ids.internalUser)).cookie;
    cookies.demo = (await fx.asUser(extra.demo)).cookie;
    cookies.secondAdmin = (await fx.asUser(extra.secondAdmin)).cookie;
    cookies.fresh = (await fx.asUser(extra.freshAdmin)).cookie;

    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        sent.push({ to: msg.to, subject: msg.subject, html: msg.html });
        return { success: true, id: `test-${sent.length}` };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
  });

  afterEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (!HAS_DB || !fx) return;
    const { inArray, eq } = fx;
    const { teamInvites, campaigns, users, organizations, auditLogs } = fx.schema;
    const orgIds = [fx.ids.org, extra.freshOrg];
    const invites = await fx.db
      .select({ id: teamInvites.id })
      .from(teamInvites)
      .where(inArray(teamInvites.orgId, orgIds));
    for (const invite of invites) {
      await redis.del(
        `rl:team-invite-resend:${invite.id}`,
        `rl:team-invite-resend-minute:${invite.id}`
      );
    }
    await fx.db.delete(teamInvites).where(inArray(teamInvites.orgId, orgIds));
    await fx.db.delete(campaigns).where(eq(campaigns.orgId, extra.freshOrg));
    await fx.db
      .delete(users)
      .where(inArray(users.id, [extra.demo, extra.secondAdmin, extra.freshAdmin]));
    await fx.db.delete(auditLogs).where(inArray(auditLogs.entityId, orgIds));
    await fx.cleanup();
    await fx.db.delete(organizations).where(eq(organizations.id, extra.freshOrg));
  });

  const getJson = async (path: string, cookie: string) => {
    const res = await fx.request(path, { headers: { cookie } });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  };

  async function userRow(userId: string) {
    const [row] = await fx.db
      .select()
      .from(fx.schema.users)
      .where(fx.eq(fx.schema.users.id, userId));
    return row!;
  }

  describe("leveransadress för samlad leverans", () => {
    const address = {
      street: "Klubbvägen 3",
      postalCode: "429 34",
      city: "Kullavik",
      recipient: "Kansliet",
    };

    it("saknas från början, och syns som ett steg i checklistan och på översikten", async () => {
      const res = await getJson("/v1/association/delivery-address", cookies.association);
      expect(res.status).toBe(200);
      expect(res.body.deliveryAddress).toMatchObject({ street: null, complete: false });

      const status = await getJson("/v1/association/onboarding-status", cookies.association);
      const step = (status.body.steps as Array<{ id: string; completed: boolean; ctaHref: string }>).find(
        (s) => s.id === "delivery_address"
      );
      expect(step).toMatchObject({ completed: false, ctaHref: "/installningar#leverans" });

      const overview = await getJson("/v1/association/overview", cookies.association);
      expect(overview.body.organization).toMatchObject({ deliveryAddressMissing: true });
    });

    it("bara föreningens admin når den, och en ofullständig adress sparas inte", async () => {
      expect((await getJson("/v1/association/delivery-address", cookies.leader)).status).toBe(403);
      expect(
        (await fx.json("/v1/association/delivery-address", "PUT", address, cookies.leader)).status
      ).toBe(403);
      for (const bad of [
        { ...address, postalCode: "123" },
        { ...address, street: "" },
        { ...address, city: " " },
        {},
      ]) {
        const res = await fx.json("/v1/association/delivery-address", "PUT", bad, cookies.association);
        expect(res.status, JSON.stringify(bad)).toBe(400);
        expect(String(res.body.error)).toMatch(/gatuadress/);
      }
    });

    it("föreningen sparar adressen, och checklistan och översikten bockar av den", async () => {
      const res = await fx.json(
        "/v1/association/delivery-address",
        "PUT",
        { ...address, street: "  Klubbvägen\n3 " },
        cookies.association
      );
      expect(res.status).toBe(200);
      expect(res.body.deliveryAddress).toMatchObject({
        street: "Klubbvägen 3",
        postalCode: "42934",
        city: "Kullavik",
        recipient: "Kansliet",
        complete: true,
      });
      // Adressen ligger på föreningens första admin, där registreringen sparar den.
      expect(await userRow(fx.ids.associationUser)).toMatchObject({
        addressLine1: "Klubbvägen 3",
        addressLine2: "Kansliet",
        postalCode: "42934",
        city: "Kullavik",
      });

      const status = await getJson("/v1/association/onboarding-status", cookies.association);
      const step = (status.body.steps as Array<{ id: string; completed: boolean }>).find(
        (s) => s.id === "delivery_address"
      );
      expect(step?.completed).toBe(true);
      const overview = await getJson("/v1/association/overview", cookies.association);
      expect(overview.body.organization).toMatchObject({ deliveryAddressMissing: false });
    });

    it("en andra admin ändrar samma adress, inte sin egen rad", async () => {
      const res = await fx.json(
        "/v1/association/delivery-address",
        "PUT",
        { ...address, street: "Klubbvägen 5" },
        cookies.secondAdmin
      );
      expect(res.status).toBe(200);
      expect((await userRow(fx.ids.associationUser)).addressLine1).toBe("Klubbvägen 5");
      expect((await userRow(extra.secondAdmin)).addressLine1).toBeNull();
      const read = await getJson("/v1/association/delivery-address", cookies.secondAdmin);
      expect(read.body.deliveryAddress).toMatchObject({ street: "Klubbvägen 5" });
    });

    it("intern admin fyller i eller rättar adressen; demokontot ser och ändrar den inte", async () => {
      const path = `/v1/admin/organizations/${fx.ids.org}/delivery-address`;
      const read = await getJson(path, cookies.internal);
      expect(read.status).toBe(200);
      expect(read.body).toMatchObject({ complete: true, hasAdmin: true, redacted: false });
      expect(read.body.deliveryAddress).toMatchObject({ street: "Klubbvägen 5" });

      expect((await getJson(path, cookies.association)).status).toBe(403);
      const demoRead = await getJson(path, cookies.demo);
      expect(demoRead.body).toMatchObject({ deliveryAddress: null, complete: true, redacted: true });
      expect((await fx.json(path, "PUT", address, cookies.demo)).status).toBe(403);

      expect((await fx.json(path, "PUT", { ...address, postalCode: "x" }, cookies.internal)).status).toBe(
        400
      );
      const saved = await fx.json(path, "PUT", address, cookies.internal);
      expect(saved.status).toBe(200);
      const seen = await getJson("/v1/association/delivery-address", cookies.association);
      expect(seen.body.deliveryAddress).toMatchObject({ street: "Klubbvägen 3", recipient: "Kansliet" });

      // Granskningslistan visar adressen för den nya föreningen som saknar den.
      const pending = await getJson("/v1/admin/organizations/pending", cookies.internal);
      const fresh = (pending.body.organizations as Array<{ id: string; deliveryAddressComplete: boolean }>).find(
        (o) => o.id === extra.freshOrg
      );
      expect(fresh?.deliveryAddressComplete).toBe(false);
    });

    it("plocklistan och lagervyn använder föreningens adress och butikens produktnamn", async () => {
      // Produktraden har kvar ett äldre namn; kunden såg butikens namn.
      await fx.db
        .update(fx.schema.products)
        .set({ name: "Roots Komplett paket" })
        .where(fx.eq(fx.schema.products.id, fx.ids.productA));
      const orderId = await fx.seedPaidCardOrder({ goodsOre: 39_900, qty: 1 });

      const { loadBulkRecipients, loadWarehouseOrders } = await import("../lib/warehouse/orders");
      const { buildPicklist } = await import("../lib/warehouse/picklist");
      const orders = await loadWarehouseOrders(fx.eq(fx.schema.customerOrders.id, orderId));
      const picklist = buildPicklist(1, orders, await loadBulkRecipients(orders));
      expect(picklist.rows).toHaveLength(1);
      const row = picklist.rows[0]!;
      expect(row).toMatchObject({
        Leverans: "Samlad till föreningen",
        Adress: "Klubbvägen 3",
        Postnummer: "42934",
        Ort: "Kullavik",
        Produkt: "Roots Premiumpaket",
        Anmärkning: "",
      });
      expect(String(row.Mottagare)).toContain("c/o Kansliet");
      expect(picklist.totals[0]).toMatchObject({ productName: "Roots Premiumpaket", qty: 1 });

      const list = await getJson(
        `/v1/admin/warehouse/orders?view=queue&campaignId=${fx.ids.campaign}`,
        cookies.internal
      );
      expect(list.status).toBe(200);
      type Listed = { id: string; addressMissing: boolean; lines: Array<{ productName: string }> };
      const listed = (list.body.orders as Listed[]).find((o) => o.id === orderId);
      expect(listed?.lines.map((l) => l.productName)).toEqual(["Roots Premiumpaket"]);
      expect(listed?.addressMissing).toBe(false);

      // Utan föreningens adress pekar lagervyn ut ordern.
      await fx.db
        .update(fx.schema.users)
        .set({ addressLine1: null })
        .where(fx.eq(fx.schema.users.id, fx.ids.associationUser));
      const without = await getJson(
        `/v1/admin/warehouse/orders?view=queue&campaignId=${fx.ids.campaign}`,
        cookies.internal
      );
      expect((without.body.orders as Listed[]).find((o) => o.id === orderId)?.addressMissing).toBe(true);
      await fx.db
        .update(fx.schema.users)
        .set({ addressLine1: "Klubbvägen 3" })
        .where(fx.eq(fx.schema.users.id, fx.ids.associationUser));
    });

    it("lagledarens egen hela adress går före föreningens", async () => {
      await fx.db
        .update(fx.schema.users)
        .set({ addressLine1: "Lagvägen 1", postalCode: "11122", city: "Stockholm" })
        .where(fx.eq(fx.schema.users.id, fx.ids.leaderUser));
      const { loadBulkRecipients } = await import("../lib/warehouse/orders");
      const recipients = await loadBulkRecipients([{ teamId: fx.ids.team, orgId: fx.ids.org }]);
      expect(recipients.get(fx.ids.team)).toMatchObject({
        addressLine1: "Lagvägen 1",
        city: "Stockholm",
        contactName: "Testlagledare",
      });

      // Bara en gatuadress räcker inte: då gäller föreningens.
      await fx.db
        .update(fx.schema.users)
        .set({ postalCode: null, city: null })
        .where(fx.eq(fx.schema.users.id, fx.ids.leaderUser));
      const fallback = await loadBulkRecipients([{ teamId: fx.ids.team, orgId: fx.ids.org }]);
      expect(fallback.get(fx.ids.team)).toMatchObject({
        addressLine1: "Klubbvägen 3",
        recipient: "Kansliet",
      });
    });
  });

  describe("avvisad förening som rättar leveransadressen", () => {
    it("kommer tillbaka i granskningen och Roots får besked", async () => {
      const { organizationReviewRejections } = fx.schema;
      await fx.db
        .insert(organizationReviewRejections)
        .values({ orgId: extra.freshOrg, reason: "Leveransadressen saknas." })
        .onConflictDoNothing();
      vi.stubEnv("ALERT_EMAIL", "larm@roots-test.local");
      try {
        const res = await fx.json(
          "/v1/association/delivery-address",
          "PUT",
          { street: "Ängsvägen 1", postalCode: "42934", city: "Kullavik", recipient: "Nora Ny" },
          cookies.fresh
        );
        expect(res.status).toBe(200);
        expect(res.body.backInReview).toBe(true);
        const left = await fx.db
          .select()
          .from(organizationReviewRejections)
          .where(fx.eq(organizationReviewRejections.orgId, extra.freshOrg));
        expect(left).toHaveLength(0);
        await vi.waitFor(() =>
          expect(sent.some((m) => m.to === "larm@roots-test.local")).toBe(true)
        );

        // Samma adress en gång till lägger inte tillbaka något och mejlar inte.
        sent.length = 0;
        const again = await fx.json(
          "/v1/association/delivery-address",
          "PUT",
          { street: "Ängsvägen 1", postalCode: "42934", city: "Kullavik", recipient: "Nora Ny" },
          cookies.fresh
        );
        expect(again.body.backInReview).toBe(false);
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe("ändra kampanjen", () => {
    const path = () => `/v1/association/campaigns/${fx.ids.campaign}`;

    it("föreningen ändrar ändamål, slutdatum, mål och leveranssätt", async () => {
      const read = await getJson(path(), cookies.association);
      expect(read.status).toBe(200);
      expect(read.body.campaign).toMatchObject({ id: fx.ids.campaign, editable: true });

      const endDate = stockholmDay(20);
      const res = await fx.json(
        path(),
        "PATCH",
        { name: "  Cupresan till\nGothia Cup ", endDate, goalType: "PACKAGES", goalValue: 200 },
        cookies.association
      );
      expect(res.status).toBe(200);
      expect((res.body.changed as string[]).sort()).toEqual(["endDate", "goalType", "goalValue", "name"]);
      const [row] = await fx.db
        .select()
        .from(fx.schema.campaigns)
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
      expect(row).toMatchObject({
        name: "Cupresan till Gothia Cup",
        endDate,
        goalType: "PACKAGES",
        goalValue: 200,
        status: "ACTIVE",
      });

      // Samma värden igen ändrar ingenting.
      const again = await fx.json(path(), "PATCH", { name: "Cupresan till Gothia Cup" }, cookies.association);
      expect(again.status).toBe(200);
      expect(again.body.changed).toEqual([]);
    });

    it("avvisar slutdatum bakåt i tiden, ogiltiga mål och för korta namn", async () => {
      for (const [body, message] of [
        [{ endDate: stockholmDay(-1) }, /före i dag/],
        [{ endDate: "2026-02-31" }, /Slutdatum/],
        [{ goalValue: -5 }, /Målet/],
        [{ goalValue: 1.5 }, /Målet/],
        [{ goalType: "KRONOR", goalValue: 10 }, /Målet/],
        [{ name: "ab" }, /Kampanjnamn/],
        [{ deliveryType: "PIGEON" }, /format/i],
      ] as const) {
        const res = await fx.json(path(), "PATCH", body, cookies.association);
        expect(res.status, JSON.stringify(body)).toBe(400);
        expect(String(res.body.error)).toMatch(message);
      }
    });

    it("hemleverans går bara att välja när Roots har satt fraktavgiften", async () => {
      const read = await getJson(path(), cookies.association);
      const res = await fx.json(path(), "PATCH", { deliveryType: "DIRECT" }, cookies.association);
      if (read.body.homeDeliveryAvailable) {
        expect(res.status).toBe(200);
        await fx.json(path(), "PATCH", { deliveryType: "BULK" }, cookies.association);
      } else {
        expect(res.status).toBe(400);
        expect(String(res.body.error)).toMatch(/fraktavgiften/);
      }
      expect((await fx.json(path(), "PATCH", { deliveryType: "BULK" }, cookies.association)).status).toBe(
        200
      );
    });

    it("bara föreningens egen admin, inte lagledaren eller demokontot", async () => {
      expect((await getJson(path(), cookies.leader)).status).toBe(403);
      expect((await fx.json(path(), "PATCH", { name: "Lagledarens namn" }, cookies.leader)).status).toBe(403);
      expect((await fx.json(path(), "PATCH", { name: "Andra föreningen" }, cookies.fresh)).status).toBe(403);
      expect((await fx.json(path(), "PATCH", { name: "Demonamn" }, cookies.demo)).status).toBe(403);
    });

    it("en avslutad eller avräknad kampanj ändras inte", async () => {
      for (const status of ["ENDED", "SETTLED"] as const) {
        await fx.db
          .update(fx.schema.campaigns)
          .set({ status })
          .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
        const read = await getJson(path(), cookies.association);
        expect(read.body.campaign).toMatchObject({ editable: false });
        const res = await fx.json(path(), "PATCH", { name: "Efteråt" }, cookies.association);
        expect(res.status).toBe(409);

        // De äldre tRPC-vägarna når inte heller en avslutad kampanj: ändring
        // eller start hade öppnat kassan igen efter avräkningen.
        const update = await fx.json(
          "/trpc/campaigns.update",
          "POST",
          { json: { id: fx.ids.campaign, deliveryType: "DIRECT" } },
          cookies.association
        );
        expect(update.status, `update ${status}`).not.toBe(200);
        const activate = await fx.json(
          "/trpc/campaigns.activate",
          "POST",
          { json: { id: fx.ids.campaign } },
          cookies.association
        );
        expect(activate.status, `activate ${status}`).not.toBe(200);
        const [row] = await fx.db
          .select({ status: fx.schema.campaigns.status, deliveryType: fx.schema.campaigns.deliveryType })
          .from(fx.schema.campaigns)
          .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
        expect(row).toMatchObject({ status });
        expect(row?.deliveryType).not.toBe("DIRECT");
      }
      // Kontroll av själva anropet: ett utkast går fortfarande att ändra den vägen.
      await fx.db
        .update(fx.schema.campaigns)
        .set({ status: "DRAFT" })
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
      const draft = await fx.json(
        "/trpc/campaigns.update",
        "POST",
        { json: { id: fx.ids.campaign, goalValue: 210 } },
        cookies.association
      );
      expect(draft.status).toBe(200);
      await fx.db
        .update(fx.schema.campaigns)
        .set({ status: "ACTIVE" })
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
    });

    it("checklistans Hantera kampanj öppnar ändringen", async () => {
      const status = await getJson("/v1/association/onboarding-status", cookies.association);
      const step = (status.body.steps as Array<{ id: string; ctaHref: string; description: string }>).find(
        (s) => s.id === "campaign"
      );
      expect(step?.ctaHref).toBe("/forening?editCampaign=1");
      const texts = JSON.stringify(status.body.steps);
      expect(texts).not.toMatch(/invite-länk|stängt en order/);
    });
  });

  describe("snabbstart, godkännande och inbjudningar som hunnit gå ut", () => {
    const leaderA = () => `e2e-pilot-a-${fx.run}@roots-test.local`;
    const leaderB = () => `e2e-pilot-b-${fx.run}@roots-test.local`;
    const leaderC = () => `e2e-pilot-c-${fx.run}@roots-test.local`;

    it("snabbstarten frågar efter ändamålet och använder det som kampanjens namn", async () => {
      const tooShort = await fx.json(
        "/v1/association/quick-start",
        "POST",
        { teams: [{ name: "P14", leaderEmail: leaderA() }], campaignName: "ab" },
        cookies.fresh
      );
      expect(tooShort.status).toBe(400);

      const res = await fx.json(
        "/v1/association/quick-start",
        "POST",
        {
          teams: [
            { name: "P14", leaderEmail: leaderA() },
            { name: "F12", leaderEmail: leaderB() },
            { name: "Klass 7B", leaderEmail: "" },
          ],
          campaignName: "Nya matchställ\ttill P14",
        },
        cookies.fresh
      );
      expect(res.status).toBe(201);
      expect(res.body.campaign).toMatchObject({ name: "Nya matchställ till P14", status: "DRAFT" });
      expect(sent).toHaveLength(0);

      // Lagen väntar på sina lagledare och räknas på översikten.
      const overview = await getJson("/v1/association/overview", cookies.fresh);
      const campaigns = overview.body.campaigns as Array<{ teamCount: number; pendingTeamCount: number }>;
      expect(campaigns[0]).toMatchObject({ teamCount: 0, pendingTeamCount: 3 });
    });

    it("godkännandet förlänger och skickar köade inbjudningar som hunnit gå ut, men inte dubbletter", async () => {
      const { teamInvites, campaigns } = fx.schema;
      const [campaign] = await fx.db
        .select({ id: campaigns.id })
        .from(campaigns)
        .where(fx.eq(campaigns.orgId, extra.freshOrg));
      const past = new Date(Date.now() - 2 * 86_400_000);
      // P14:s inbjudan gick ut medan föreningen väntade på granskningen.
      await fx.db
        .update(teamInvites)
        .set({ expiresAt: past })
        .where(fx.eq(teamInvites.invitedEmail, leaderA()));
      // C har en gammal utgången och en ny öppen inbjudan: bara den nya ska gå.
      const [oldC, newC] = await fx.db
        .insert(teamInvites)
        .values([
          {
            orgId: extra.freshOrg,
            campaignId: campaign!.id,
            teamName: "Gammalt lag",
            invitedEmail: leaderC(),
            token: randomUUID().replace(/-/g, ""),
            expiresAt: past,
          },
          {
            orgId: extra.freshOrg,
            campaignId: campaign!.id,
            teamName: "Nytt lag",
            invitedEmail: leaderC(),
            token: randomUUID().replace(/-/g, ""),
            expiresAt: new Date(Date.now() + 3 * 86_400_000),
          },
        ])
        .returning();

      const approve = await fx.json(
        `/v1/admin/organizations/${extra.freshOrg}/approve`,
        "POST",
        {},
        cookies.internal
      );
      expect(approve.status).toBe(200);
      expect(approve.body.onboarding).toMatchObject({ invitesSent: 3, adminsNotified: 1 });

      const toLeaders = sent.filter((m) => m.to !== `e2e-pilot-ny-${fx.run}@roots-test.local`);
      expect(toLeaders.map((m) => m.to).sort()).toEqual([leaderA(), leaderB(), leaderC()].sort());

      const rows = await fx.db
        .select()
        .from(teamInvites)
        .where(fx.eq(teamInvites.orgId, extra.freshOrg));
      const byId = new Map(rows.map((r) => [r.id, r]));
      const a = rows.find((r) => r.invitedEmail === leaderA())!;
      expect(a.emailSentAt).not.toBeNull();
      expect(a.expiresAt.getTime()).toBeGreaterThan(Date.now() + 13 * 86_400_000);
      expect(byId.get(oldC!.id)).toMatchObject({ emailSentAt: null });
      expect(byId.get(oldC!.id)!.expiresAt.getTime()).toBe(past.getTime());
      expect(byId.get(newC!.id)!.emailSentAt).not.toBeNull();

      // Godkännandemejlet säger vad som gäller: inbjudningar skickade, och
      // länken till laget utan e-post delar föreningen själv.
      const notice = sent.find((m) => m.to === `e2e-pilot-ny-${fx.run}@roots-test.local`)!;
      expect(notice.html).toContain("Vi har skickat inbjudan till 3 lagledare");
      expect(notice.html).toContain("Lag utan e-postadress");
      expect(notice.html).not.toContain("Nästa steg är att lägga upp lagen");
    });

    it("Skicka igen går högst en gång i minuten per inbjudan", async () => {
      const list = await getJson("/v1/association/team-invites", cookies.fresh);
      const invite = (list.body.invites as Array<{ id: string; invitedEmail: string | null; canResend: boolean }>).find(
        (i) => i.invitedEmail === leaderB()
      )!;
      expect(invite.canResend).toBe(true);
      const first = await fx.json(
        `/v1/association/team-invites/${invite.id}/resend`,
        "POST",
        {},
        cookies.fresh
      );
      expect(first.status).toBe(200);
      const second = await fx.json(
        `/v1/association/team-invites/${invite.id}/resend`,
        "POST",
        {},
        cookies.fresh
      );
      expect(second.status).toBe(429);
      expect(String(second.body.error)).toMatch(/en minut/);
      expect(sent.map((m) => m.to)).toEqual([leaderB()]);
    });
  });
});
