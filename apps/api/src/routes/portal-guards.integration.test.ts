/**
 * INTEGRATIONSTEST — demokontots spärrar och portalens säljflöden.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);
process.env.ROOTS_ENABLE_DEMO_ACCOUNTS = "true";

describe.skipIf(!HAS_DB)("portalens spärrar och säljflöden (integration)", () => {
  let fx: SalesFixture;
  let internal: { cookie: string };
  let demo: { cookie: string };
  let demoRep: { cookie: string };
  let rep: { cookie: string };
  const ids = {
    rootsOrg: "",
    demoUser: "",
    demoRep: "",
    demoClub: "",
    rep: "",
    invited: "",
    clubAdmin: "",
    lead: "",
    publicLink: "",
    senderA: "",
    senderB: "",
  };
  let madePublicLink = false;

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "sparr" });
    const { db, schema, eq, run } = fx;
    const user = async (email: string, role: "INTERNAL_ADMIN" | "SALES_REP" | "CLUB_MEMBER" | "CLUB_ADMIN", extra = {}) => {
      const [row] = await db
        .insert(schema.users)
        .values({ email, passwordHash: "not-used-in-this-test", role, contactName: email, mfaEnabledAt: new Date(), ...extra })
        .returning();
      return row.id;
    };
    // Som i seed.ts: Roots egna demokonton hör till en intern organisation,
    // demoklubbens konto till sin klubb.
    const [rootsOrg] = await db
      .insert(schema.organizations)
      .values({ name: `E2E Roots ${run}`, type: "internal" })
      .returning();
    ids.rootsOrg = rootsOrg.id;
    ids.demoUser = await user(`e2e-sparr-${run}@demo.se`, "INTERNAL_ADMIN", { orgId: ids.rootsOrg });
    ids.demoRep = await user(`e2e-sparr-salj-${run}@demo.se`, "SALES_REP", { orgId: ids.rootsOrg });
    ids.demoClub = await user(`e2e-sparr-klubb-${run}@demo.se`, "CLUB_ADMIN", { orgId: fx.ids.org });
    ids.rep = await user(`e2e-sparr-rep-${run}@roots-test.local`, "SALES_REP");
    ids.invited = await user(`e2e-sparr-inv-${run}@roots-test.local`, "CLUB_MEMBER", {
      orgId: fx.ids.org,
      passwordHash: `invite-pending-${run}`,
    });
    ids.clubAdmin = await user(`e2e-sparr-klubb-${run}@roots-test.local`, "CLUB_ADMIN", { orgId: fx.ids.org });
    internal = await fx.asUser(fx.ids.internalUser);
    demo = await fx.asUser(ids.demoUser);
    demoRep = await fx.asUser(ids.demoRep);
    rep = await fx.asUser(ids.rep);

    const [lead] = await db
      .insert(schema.organizations)
      .values({ name: `E2E Ägarlead ${run}`, type: "club", crmStatus: "LEAD", leadSource: "WEB" })
      .returning();
    ids.lead = lead.id;

    const [existing] = await db
      .select({ id: schema.calculatorLinks.id })
      .from(schema.calculatorLinks)
      .where(eq(schema.calculatorLinks.token, "webbplats-publik"));
    if (existing) ids.publicLink = existing.id;
    else {
      const [link] = await db
        .insert(schema.calculatorLinks)
        .values({ token: "webbplats-publik", createdByUserId: ids.rep, associationName: "Publik", presets: {} as never })
        .returning();
      ids.publicLink = link.id;
      madePublicLink = true;
    }

    const senders = await db
      .insert(schema.outreachSenders)
      .values(
        ["A", "B"].map((n) => ({
          name: `Testare ${n}`,
          email: `e2e-${n.toLowerCase()}-${run}@roots.nu`,
          subjectTemplate: "Hej",
          bodyTemplate: "Ett mejl till er förening.",
        }))
      )
      .returning();
    ids.senderA = senders[0]!.id;
    ids.senderB = senders[1]!.id;
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    const { db, schema, eq, inArray } = fx;
    await db.delete(schema.outreachLeads).where(inArray(schema.outreachLeads.senderId, [ids.senderA, ids.senderB]));
    await db.delete(schema.outreachSenders).where(inArray(schema.outreachSenders.id, [ids.senderA, ids.senderB]));
    if (madePublicLink) await db.delete(schema.calculatorLinks).where(eq(schema.calculatorLinks.id, ids.publicLink));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, ids.lead));
    await db
      .delete(schema.users)
      .where(
        inArray(schema.users.id, [ids.demoUser, ids.demoRep, ids.demoClub, ids.rep, ids.invited, ids.clubAdmin])
      );
    await db.delete(schema.organizations).where(eq(schema.organizations.id, ids.rootsOrg));
    await fx.cleanup();
  });

  const call = (cookie: string, path: string, method = "GET", body?: unknown) =>
    fx.request(path, {
      method,
      headers: { cookie, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  it("demokontot har inte åtkomst till interna sidor", async () => {
    const team = fx.ids.team;
    for (const path of [
      "/v1/admin/audit-log",
      "/v1/admin/feedback",
      "/v1/admin/contact-messages",
      "/v1/portal/members",
      "/v1/portal/sellers",
      "/v1/admin/orchestrator",
      `/v1/outreach/senders/${ids.senderA}/leads`,
      `/v1/outreach/senders/${ids.senderA}/export`,
      `/v1/portal/calculators/${ids.publicLink}/leads`,
      `/v1/portal/leads/${ids.lead}/owner`,
      `/v1/dashboard/team/${team}`,
      `/v1/dashboard/team/${team}/stats`,
      `/v1/chat/team/${team}/threads`,
      "/v1/admin/audit-log/actions",
      `/v1/sharing/invite-template/${team}`,
      `/v1/association/campaigns/${fx.ids.campaign}`,
    ]) {
      expect([path, (await call(demo.cookie, path)).status]).toEqual([path, 403]);
    }
    const link = await call(demo.cookie, `/v1/dashboard/team/${team}/invite-token`);
    expect(((await link.json()) as { inviteToken: string | null }).inviteToken).toBeNull();
    const senders = (await (await call(demo.cookie, "/v1/outreach/senders")).json()) as {
      senders: Array<{ email: string }>;
    };
    expect(senders.senders.every((s) => s.email === "")).toBe(true);
  });

  it("riktig admin läser dem som förut", async () => {
    for (const path of [
      "/v1/admin/audit-log",
      "/v1/admin/contact-messages",
      "/v1/portal/members",
      `/v1/dashboard/team/${fx.ids.team}`,
      `/v1/sharing/invite-template/${fx.ids.team}`,
    ]) {
      expect([path, (await call(internal.cookie, path)).status]).toEqual([path, 200]);
    }
  });

  it("medlemslistan följer rollen för demokonton", async () => {
    expect((await call(demo.cookie, "/v1/portal/members")).status).toBe(403);
    expect((await call(demoRep.cookie, "/v1/portal/members")).status).toBe(403);
    const club = await call((await fx.asUser(ids.demoClub)).cookie, "/v1/portal/members");
    expect(club.status).toBe(200);
    const { members } = (await club.json()) as { members: Array<{ id: string }> };
    expect(members.map((m) => m.id)).toContain(ids.demoClub);
  });

  it("notiserna till demokontot innehåller inga kontaktuppgifter", async () => {
    const { db, schema, run } = fx;
    const email = `kalkyl-${run}@roots-test.local`;
    const [link] = await db
      .insert(schema.calculatorLinks)
      .values({ token: `kalkyl-${run}`.slice(0, 32), createdByUserId: ids.demoRep, associationName: `IK ${run}`, presets: {} as never })
      .returning();
    try {
      await db
        .insert(schema.calculatorLeads)
        .values({ calculatorLinkId: link.id, email, contactName: "Test Kontakt", inputsSnapshot: {} as never });
      const text = await (await call(demoRep.cookie, "/v1/notifications")).text();
      expect(text).toContain(`IK ${run}`);
      expect(text).not.toContain(email);
      expect(text).not.toContain("Test Kontakt");
    } finally {
      await db.delete(schema.calculatorLeads).where(fx.eq(schema.calculatorLeads.calculatorLinkId, link.id));
      await db.delete(schema.calculatorLinks).where(fx.eq(schema.calculatorLinks.id, link.id));
    }
  });

  it("notiserna till admin är skrivna på vanligt språk", async () => {
    const { db, schema, eq } = fx;
    const entityId = fx.ids.team;
    await db.insert(schema.auditLogs).values({ action: "association.team_invite.claimed", entityType: "team", entityId });
    try {
      const res = await call(internal.cookie, "/v1/notifications");
      const text = await res.text();
      expect(text).toContain("En lagledare har anslutit sig");
      expect(text).not.toContain("association.team_invite.claimed");
      expect(text).not.toContain(entityId);
    } finally {
      await db.delete(schema.auditLogs).where(eq(schema.auditLogs.entityId, entityId));
    }
  });

  it("en inbjuden utan lösenord visas som väntande", async () => {
    const res = await call((await fx.asUser(ids.clubAdmin)).cookie, "/v1/portal/members");
    const { members } = (await res.json()) as { members: Array<{ id: string; pending: boolean }> };
    expect(members.find((m) => m.id === ids.invited)?.pending).toBe(true);
    expect(members.find((m) => m.id === ids.clubAdmin)?.pending).toBe(false);
  });

  it("klubbarnas summor gäller alla, inte bara raderna som visas", async () => {
    const res = await call(internal.cookie, "/v1/portal/clubs?q=" + encodeURIComponent(fx.run));
    const body = (await res.json()) as {
      clubs: Array<{ name: string; approval: string | null }>;
      matching: number;
      totals: { clubs: number; customers: number; leads: number };
    };
    expect(body.matching).toBe(2);
    expect(body.totals.clubs).toBeGreaterThanOrEqual(body.matching);
    expect(body.clubs.find((c) => c.name.startsWith("E2E Förening"))?.approval).toBe("APPROVED");
  });

  it("säljchef eller admin ger ett webblead till en säljare", async () => {
    const path = `/v1/portal/leads/${ids.lead}/owner`;
    expect((await call(rep.cookie, path, "PATCH", { userId: ids.rep })).status).toBe(403);
    expect((await call(internal.cookie, path, "PATCH", { userId: ids.demoUser })).status).toBe(400);
    expect((await call(internal.cookie, path, "PATCH", { userId: ids.rep })).status).toBe(200);
    expect((await call(rep.cookie, `/v1/portal/pipeline/deals/lead/${ids.lead}`)).status).toBe(200);
  });

  it("webbplatsens öppna kalkylator går inte att radera", async () => {
    const res = await call(internal.cookie, `/v1/portal/calculators/${ids.publicLink}`, "DELETE");
    expect(res.status).toBe(409);
  });

  it("ett nej före utskicket gäller adressen hos alla avsändare", async () => {
    const { db, schema, eq, run } = fx;
    const email = `nej-${run}@roots-test.local`;
    const rows = await db
      .insert(schema.outreachLeads)
      .values([ids.senderA, ids.senderB].map((senderId, i) => ({ senderId, orgName: "IK Nej", email, token: `t${i}${run}`.slice(0, 32) })))
      .returning();
    const res = await call(internal.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "PATCH", { status: "declined" });
    expect(res.status).toBe(200);
    const after = await db.select().from(schema.outreachLeads).where(eq(schema.outreachLeads.email, email));
    expect(after.map((r) => r.status)).toEqual(["declined", "declined"]);
    expect((await call(internal.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "DELETE")).status).toBe(409);
    const approve = await call(internal.cookie, "/v1/outreach/leads/approve", "POST", { ids: [rows[1]!.id] });
    expect(((await approve.json()) as { approved: number }).approved).toBe(0);

    // Ett felklick går att ångra, och då hos alla avsändare.
    const undo = await call(internal.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "PATCH", { status: "draft" });
    expect(undo.status).toBe(200);
    const undone = await db.select().from(schema.outreachLeads).where(eq(schema.outreachLeads.email, email));
    expect(undone.map((r) => r.status)).toEqual(["draft", "draft"]);

    // Ett mejl som inte gick fram före nejet kommer tillbaka som misslyckat.
    await db.update(schema.outreachLeads).set({ status: "failed", lastError: "studs" }).where(eq(schema.outreachLeads.id, rows[1]!.id));
    await call(internal.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "PATCH", { status: "declined" });
    const again = await call(internal.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "PATCH", { status: "draft" });
    expect(again.status).toBe(200);
    const restored = await db.select().from(schema.outreachLeads).where(eq(schema.outreachLeads.email, email));
    expect(Object.fromEntries(restored.map((r) => [r.id, r.status]))).toEqual({
      [rows[0]!.id]: "draft",
      [rows[1]!.id]: "failed",
    });

    // En säljare ångrar inte ett nej som också gäller en kollegas mejl.
    await db.update(schema.outreachSenders).set({ userId: ids.rep }).where(eq(schema.outreachSenders.id, ids.senderA));
    await call(internal.cookie, `/v1/outreach/leads/${rows[1]!.id}`, "PATCH", { status: "declined" });
    expect((await call(rep.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "PATCH", { status: "draft" })).status).toBe(409);

    // Ett nej på ett skickat mejl går inte att ångra via ett annat mejl.
    await db.update(schema.outreachLeads).set({ sentAt: new Date() }).where(eq(schema.outreachLeads.id, rows[1]!.id));
    expect((await call(internal.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "PATCH", { status: "draft" })).status).toBe(409);
    await db.update(schema.outreachLeads).set({ status: "replied" }).where(eq(schema.outreachLeads.id, rows[1]!.id));
    expect((await call(internal.cookie, `/v1/outreach/leads/${rows[0]!.id}`, "PATCH", { status: "draft" })).status).toBe(409);
    const kept = await db.select().from(schema.outreachLeads).where(eq(schema.outreachLeads.email, email));
    expect(kept.map((r) => r.status).sort()).toEqual(["declined", "replied"]);
  });
});
