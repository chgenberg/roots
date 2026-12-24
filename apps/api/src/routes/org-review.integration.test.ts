/**
 * INTEGRATIONSTEST — granskningen av föreningar: avvisa, dubbletter och
 * föreningens väg tillbaka.
 *
 * Intern admin kan avvisa en förening med en kort motivering som mejlas
 * till föreningens admin. Den avvisade föreningen lämnar kön, ser skälet,
 * och kommer tillbaka i kön när den sparat sina uppgifter på nytt.
 * Granskaren varnas när namnet eller organisationsnumret redan finns.
 * Godkännandet går som förut genom onOrgApproved.
 *
 * Mejl är stubbat; testet läser vad som skulle ha skickats.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("granskning: avvisa, dubbletter och ny granskning (integration)", () => {
  let db: typeof import("@roots/db")["db"];
  let schema: typeof import("@roots/db/schema");
  let app: typeof import("../app")["app"];
  let drizzle: typeof import("drizzle-orm");
  let email: typeof import("../lib/email");

  const run = randomUUID().slice(0, 8);
  const clientIp = `198.18.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
  const orgName = `E2E Granskning IF ${run}`;
  const adminEmail = `e2e-gr-forening-${run}@roots-test.local`;
  // Tio siffror med rätt kontrollsiffra, unikt per körning.
  const orgNumber = (() => {
    const body = `80${run.replace(/[^0-9]/g, "").padEnd(7, "3").slice(0, 7)}`;
    for (let d = 0; d <= 9; d += 1) {
      const digits = `${body}${d}`;
      let sum = 0;
      for (let i = 0; i < digits.length; i += 1) {
        let n = Number(digits[digits.length - 1 - i]);
        if (i % 2 === 1) {
          n *= 2;
          if (n > 9) n -= 9;
        }
        sum += n;
      }
      if (sum % 10 === 0) return `${digits.slice(0, 6)}-${digits.slice(6)}`;
    }
    throw new Error("ingen kontrollsiffra");
  })();

  const ids = {
    org: "",
    twinByName: "",
    twinByNumber: "",
    lead: "",
    admin: "",
    internal: "",
    demo: "",
    leader: "",
    walkIntern: "",
  };
  const cookies = { admin: "", internal: "", demo: "", leader: "", walkIntern: "" };
  const ALERT = "larm@roots-test.local";
  const savedAlert = process.env.ALERT_EMAIL;
  const sent: Array<{ to: string; subject: string; html: string }> = [];

  async function call(method: string, path: string, body: unknown, cookie: string) {
    const headers: Record<string, string> = { "x-forwarded-for": clientIp, cookie };
    if (method !== "GET") {
      const csrf = await app.request("/v1/csrf-token", { headers: { "x-forwarded-for": clientIp } });
      headers["x-csrf-token"] = ((await csrf.json()) as { token: string }).token;
      headers["content-type"] = "application/json";
    }
    const res = await app.request(path, {
      method,
      headers,
      ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
    });
    return {
      status: res.status,
      body: (await res.json().catch(() => ({}))) as Record<string, unknown>,
    };
  }

  type PendingOrg = {
    id: string;
    orgNumber: string | null;
    orgNumberValid: boolean | null;
    duplicates: Array<{ id: string; match: string[]; state: string }>;
  };
  async function pending(cookie = cookies.internal): Promise<PendingOrg[]> {
    const res = await call("GET", "/v1/admin/organizations/pending", null, cookie);
    expect(res.status).toBe(200);
    return res.body.organizations as PendingOrg[];
  }
  const reject = (reason: unknown, cookie = cookies.internal, orgId = ids.org) =>
    call("POST", `/v1/admin/organizations/${orgId}/reject`, { reason }, cookie);

  async function rejectionRow() {
    const [row] = await db
      .select()
      .from(schema.organizationReviewRejections)
      .where(drizzle.eq(schema.organizationReviewRejections.orgId, ids.org));
    return row ?? null;
  }

  beforeAll(async () => {
    ({ db } = await import("@roots/db"));
    schema = await import("@roots/db/schema");
    ({ app } = await import("../app"));
    drizzle = await import("drizzle-orm");
    email = await import("../lib/email");
    const { createSession } = await import("../lib/session");
    const { connectRedis } = await import("../lib/redis");
    await connectRedis().catch(() => {});

    const orgs = await db
      .insert(schema.organizations)
      .values([
        { name: orgName, type: "association", verified: false, orgNumber },
        // Samma namn, skrivet annorlunda, redan godkänd.
        { name: `  ${orgName.toUpperCase()} `, type: "association", verified: true },
        // Samma organisationsnummer utan bindestreck, väntar på granskning.
        {
          name: `E2E Annan förening ${run}`,
          type: "association",
          verified: false,
          orgNumber: orgNumber.replace("-", ""),
        },
        // En lead i pipelinen med ett annat namn och utan nummer.
        { name: `E2E Lead ${run}`, type: "association", verified: false, crmStatus: "LEAD" },
      ])
      .returning();
    [ids.org, ids.twinByName, ids.twinByNumber, ids.lead] = orgs.map((o) => o.id);

    const users = await db
      .insert(schema.users)
      .values([
        {
          email: adminEmail,
          passwordHash: "not-used-in-this-test",
          role: "ASSOCIATION_ADMIN",
          orgId: ids.org,
          contactName: "Anna Testsson",
        },
        {
          email: `e2e-gr-intern-${run}@roots-test.local`,
          passwordHash: "not-used-in-this-test",
          role: "INTERNAL_ADMIN",
          orgId: null,
          contactName: "Testintern",
          mfaEnabledAt: new Date(),
        },
        {
          email: `e2e-gr-${run}@demo.se`,
          passwordHash: "not-used-in-this-test",
          role: "INTERNAL_ADMIN",
          orgId: null,
          contactName: "Demoadmin",
          mfaEnabledAt: new Date(),
        },
        {
          email: `e2e-gr-lagledare-${run}@roots-test.local`,
          passwordHash: "not-used-in-this-test",
          role: "TEAM_LEADER",
          orgId: ids.org,
          contactName: "Testlagledare",
        },
        {
          // Rollgenomgångens interna testkonto: skrivskyddat som demokontot.
          email: `walk.intern.${run}@roots.nu`,
          passwordHash: "not-used-in-this-test",
          role: "INTERNAL_ADMIN",
          orgId: null,
          contactName: "Genomgång",
          mfaEnabledAt: new Date(),
        },
      ])
      .returning();
    [ids.admin, ids.internal, ids.demo, ids.leader, ids.walkIntern] = users.map((u) => u.id);
    for (const key of ["admin", "internal", "demo", "leader", "walkIntern"] as const) {
      const sessionId = await createSession({
        userId: ids[key],
        role: "SELLER",
        orgId: null,
        createdAt: Date.now(),
      });
      cookies[key] = `rootsSessionId=${sessionId}`;
    }

    // En kampanj som väntar på godkännandet, för att se att det släpper den.
    await db.insert(schema.campaigns).values({
      orgId: ids.org,
      name: `E2E Granskningskampanj ${run}`,
      slug: `e2e-granskning-${run}`,
      status: "DRAFT",
      startDate: "2026-12-01",
      endDate: "2027-12-31",
      marginPercent: 35,
    });

    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        sent.push({ to: msg.to, subject: msg.subject, html: msg.html });
        return { success: true, id: `test-${sent.length}` };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
  });

  afterEach(() => {
    sent.length = 0;
    if (savedAlert === undefined) delete process.env.ALERT_EMAIL;
    else process.env.ALERT_EMAIL = savedAlert;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (!HAS_DB || !db) return;
    const orgIds = [ids.org, ids.twinByName, ids.twinByNumber, ids.lead];
    await db.delete(schema.auditLogs).where(drizzle.inArray(schema.auditLogs.entityId, orgIds));
    await db.delete(schema.campaigns).where(drizzle.inArray(schema.campaigns.orgId, orgIds));
    await db
      .delete(schema.organizationPayoutDetails)
      .where(drizzle.inArray(schema.organizationPayoutDetails.orgId, orgIds));
    await db
      .delete(schema.users)
      .where(
        drizzle.inArray(schema.users.id, [ids.admin, ids.internal, ids.demo, ids.leader, ids.walkIntern])
      );
    await db.delete(schema.organizations).where(drizzle.inArray(schema.organizations.id, orgIds));
  });

  const approve = (approved: boolean, cookie = cookies.internal) =>
    call("POST", `/v1/admin/organizations/${ids.org}/approve`, { approved }, cookie);

  async function orgRow() {
    const [row] = await db
      .select()
      .from(schema.organizations)
      .where(drizzle.eq(schema.organizations.id, ids.org));
    return row!;
  }

  it("granskaren ser organisationsnumret och varnas när namn eller nummer redan finns", async () => {
    const list = await pending();
    const org = list.find((o) => o.id === ids.org)!;
    expect(org).toBeTruthy();
    expect(org.orgNumber).toBe(orgNumber);
    expect(org.orgNumberValid).toBe(true);

    const byId = new Map(org.duplicates.map((d) => [d.id, d]));
    expect(byId.get(ids.twinByName)).toMatchObject({ match: ["NAME"], state: "APPROVED" });
    expect(byId.get(ids.twinByNumber)).toMatchObject({ match: ["ORG_NUMBER"], state: "PENDING" });
    expect(byId.has(ids.lead)).toBe(false);
    expect(byId.has(ids.org)).toBe(false);

    // Varningen gäller åt båda håll.
    const twin = list.find((o) => o.id === ids.twinByNumber)!;
    expect(twin.duplicates.map((d) => d.id)).toContain(ids.org);
    // Leads granskas inte här.
    expect(list.map((o) => o.id)).not.toContain(ids.lead);
  });

  it("ett nummer med fel kontrollsiffra pekas ut", async () => {
    await db
      .update(schema.organizations)
      .set({ orgNumber: "802003-1237" })
      .where(drizzle.eq(schema.organizations.id, ids.twinByNumber));
    const twin = (await pending()).find((o) => o.id === ids.twinByNumber)!;
    expect(twin.orgNumberValid).toBe(false);
    await db
      .update(schema.organizations)
      .set({ orgNumber: orgNumber.replace("-", "") })
      .where(drizzle.eq(schema.organizations.id, ids.twinByNumber));
  });

  it("bara intern admin med eget konto kan avvisa, och en motivering krävs", async () => {
    const reason = "Organisationsnumret går inte att hitta.";
    expect((await reject(reason, "")).status).toBe(401);
    expect((await reject(reason, cookies.admin)).status).toBe(403);
    expect((await reject(reason, cookies.leader)).status).toBe(403);
    const demo = await reject(reason, cookies.demo);
    expect(demo.status).toBe(403);
    expect(String(demo.body.error)).toMatch(/Demokontot/);

    expect((await reject("")).status).toBe(400);
    expect((await reject("nej")).status).toBe(400);
    expect((await reject("x".repeat(501))).status).toBe(400);
    expect((await reject(undefined)).status).toBe(400);

    expect(await rejectionRow()).toBeNull();
    expect(sent).toHaveLength(0);
    expect((await pending()).map((o) => o.id)).toContain(ids.org);
  });

  it("demokontot och rollgenomgångens testkonto kan varken godkänna eller återkalla", async () => {
    for (const cookie of [cookies.demo, cookies.walkIntern]) {
      for (const approved of [true, false]) {
        const res = await approve(approved, cookie);
        expect(res.status).toBe(403);
        expect(String(res.body.error)).toMatch(/Demokontot/);
      }
      // Läsningen är öppen, som för demokontot.
      expect((await call("GET", "/v1/admin/organizations/pending", null, cookie)).status).toBe(200);
    }
    const org = await orgRow();
    expect(org.verified).toBe(false);
    expect(org.verifiedAt).toBeNull();
    expect(sent).toHaveLength(0);
  });

  it("avvisningen mejlar motiveringen tvättad till föreningens admin och tar föreningen ur kön", async () => {
    const reason =
      'Numret stämmer inte med <b>Skatteverket</b>.\n<a href="https://evil.example">Klicka här</a> & "ring oss"';
    const res = await reject(reason);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, adminsNotified: 1 });

    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(adminEmail);
    expect(sent[0]!.subject).toBe(`Vi kunde inte godkänna ${orgName} ännu`);
    const html = sent[0]!.html;
    expect(html).toContain("Hej Anna!");
    expect(html).toContain(
      "Numret stämmer inte med &lt;b&gt;Skatteverket&lt;/b&gt;.<br>&lt;a href=&quot;https://evil.example&quot;&gt;Klicka här&lt;/a&gt; &amp; &quot;ring oss&quot;"
    );
    expect(html).not.toContain("<b>Skatteverket</b>");
    expect(html).not.toContain('href="https://evil.example"');
    expect(html).toContain("/installningar");
    expect(html).toContain("hej@roots.nu");

    expect(await rejectionRow()).toMatchObject({ reason, rejectedByUserId: ids.internal });
    expect((await pending()).map((o) => o.id)).not.toContain(ids.org);

    // Föreningen är fortfarande inte godkänd och kan inte sälja.
    const [org] = await db
      .select({ verified: schema.organizations.verified })
      .from(schema.organizations)
      .where(drizzle.eq(schema.organizations.id, ids.org));
    expect(org.verified).toBe(false);
    const [campaign] = await db
      .select({ status: schema.campaigns.status })
      .from(schema.campaigns)
      .where(drizzle.eq(schema.campaigns.orgId, ids.org));
    expect(campaign.status).toBe("DRAFT");
  });

  it("ett andra klick skickar inget nytt mejl", async () => {
    const again = await reject("Samma sak en gång till.");
    expect(again.status).toBe(409);
    expect(sent).toHaveLength(0);
    expect((await rejectionRow())!.reason).toContain("Skatteverket");
  });

  it("den avvisade föreningen syns under Avvisade med skälet, och dubbletten kallas avvisad", async () => {
    const res = await call("GET", "/v1/admin/organizations/pending", null, cookies.internal);
    expect(res.status).toBe(200);
    const rejected = res.body.rejected as Array<{
      id: string;
      rejection: { reason: string; rejectedAt: string } | null;
      contacts: Array<{ email: string }>;
    }>;
    const mine = rejected.find((o) => o.id === ids.org)!;
    expect(mine).toBeTruthy();
    expect(mine.rejection?.reason).toContain("Skatteverket");
    expect(mine.contacts.map((c) => c.email)).toContain(adminEmail);
    expect((res.body.organizations as Array<{ id: string }>).map((o) => o.id)).not.toContain(ids.org);

    const twin = (await pending()).find((o) => o.id === ids.twinByNumber)!;
    expect(twin.duplicates.find((d) => d.id === ids.org)).toMatchObject({
      match: ["ORG_NUMBER"],
      state: "REJECTED",
    });
  });

  it("föreningen ser att den är avvisad och varför", async () => {
    const status = await call("GET", "/v1/association/onboarding-status", null, cookies.admin);
    expect(status.status).toBe(200);
    expect(status.body.review).toMatchObject({ status: "REJECTED" });
    expect(String((status.body.review as { reason: string }).reason)).toContain("Skatteverket");
    const approval = (status.body.steps as Array<{ id: string; completed: boolean; description: string }>).find(
      (s) => s.id === "approval"
    )!;
    expect(approval.completed).toBe(false);
    expect(approval.description).toMatch(/kunde inte godkänna/);

    const org = await call("GET", "/v1/association/org", null, cookies.admin);
    expect(org.body.review).toMatchObject({ status: "REJECTED" });
    // Lagledaren ser inte granskningens skäl.
    expect((await call("GET", "/v1/association/org", null, cookies.leader)).status).toBe(403);
  });

  it("en sparning utan ändring lägger inte tillbaka en avvisad förening i kön", async () => {
    process.env.ALERT_EMAIL = ALERT;
    for (const body of [{}, { orgNumber }, { orgNumber: orgNumber.replace("-", "") }]) {
      const res = await call("PATCH", "/v1/association/org", body, cookies.admin);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(String(res.body.error)).toMatch(/Inget har ändrats/);
    }
    expect(await rejectionRow()).not.toBeNull();
    expect((await pending()).map((o) => o.id)).not.toContain(ids.org);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toHaveLength(0);
  });

  it("när föreningen rättar sina uppgifter kommer den tillbaka i kön och Roots får besked", async () => {
    process.env.ALERT_EMAIL = ALERT;
    const res = await call(
      "PATCH",
      "/v1/association/org",
      { orgNumber, municipality: "Kungsbacka" },
      cookies.admin
    );
    expect(res.status).toBe(200);
    expect(res.body.backInReview).toBe(true);
    expect(await rejectionRow()).toBeNull();
    expect((await pending()).map((o) => o.id)).toContain(ids.org);

    const status = await call("GET", "/v1/association/onboarding-status", null, cookies.admin);
    expect(status.body.review).toMatchObject({ status: "PENDING" });
    // Föreningen mejlas inte; Roots får ett kort besked med namnet tvättat.
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.to).toBe(ALERT);
    expect(sent[0]!.subject).toContain(orgName);
    expect(sent[0]!.html).toContain("/portal/granskning");
    expect(sent.some((m) => m.to === adminEmail)).toBe(false);
  });

  it("en avvisad förening som bara rättar bankuppgifterna kommer också tillbaka i kön", async () => {
    expect((await reject("Kontohavaren stämmer inte med föreningen.")).status).toBe(200);
    sent.length = 0;
    process.env.ALERT_EMAIL = ALERT;
    const details = { method: "BANKGIRO", number: "5050-1055", accountHolder: "E2E Granskning IF" };

    const res = await call("PUT", "/v1/association/payout-details", details, cookies.admin);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, backInReview: true, locked: false });
    expect(await rejectionRow()).toBeNull();
    expect((await pending()).map((o) => o.id)).toContain(ids.org);
    await vi.waitFor(() => expect(sent.map((m) => m.to)).toEqual([ALERT]));

    // Samma uppgifter en gång till efter en ny avvisning räknas inte som rättade.
    expect((await reject("Fortfarande fel kontohavare.")).status).toBe(200);
    sent.length = 0;
    const same = await call("PUT", "/v1/association/payout-details", details, cookies.admin);
    expect(same.status).toBe(400);
    expect(await rejectionRow()).not.toBeNull();
    const fixed = await call(
      "PUT",
      "/v1/association/payout-details",
      { ...details, accountHolder: "Granskning IF" },
      cookies.admin
    );
    expect(fixed.status).toBe(200);
    expect(fixed.body.backInReview).toBe(true);
    await vi.waitFor(() => expect(sent.map((m) => m.to)).toEqual([ALERT]));
  });

  it("mejlfel stoppar aldrig föreningens sparning", async () => {
    expect((await reject("En gång till för mejlfelets skull.")).status).toBe(200);
    process.env.ALERT_EMAIL = ALERT;
    vi.spyOn(email, "getEmailSender").mockReturnValueOnce({
      sendEmail: async () => {
        throw new Error("mejlleverantören svarar inte");
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
    const res = await call(
      "PATCH",
      "/v1/association/org",
      { municipality: "Kullavik" },
      cookies.admin
    );
    expect(res.status).toBe(200);
    expect(res.body.backInReview).toBe(true);
    expect(await rejectionRow()).toBeNull();
  });

  it("en avvisad förening kan godkännas, och godkännandet går genom onOrgApproved", async () => {
    expect((await reject("Vi behöver se stadgarna först.")).status).toBe(200);
    sent.length = 0;

    const res = await call("POST", `/v1/admin/organizations/${ids.org}/approve`, {}, cookies.internal);
    expect(res.status).toBe(200);
    expect(res.body.onboarding).toEqual({
      campaignsActivated: 1,
      invitesSent: 0,
      invitesFailed: 0,
      guardianRequestsSent: 0,
      adminsNotified: 1,
      adminsNotNotified: 0,
    });
    expect(await rejectionRow()).toBeNull();
    expect(sent.map((m) => m.to)).toEqual([adminEmail]);
    expect(sent[0]!.subject).toContain("är godkänd");

    const [campaign] = await db
      .select({ status: schema.campaigns.status })
      .from(schema.campaigns)
      .where(drizzle.eq(schema.campaigns.orgId, ids.org));
    expect(campaign.status).toBe("ACTIVE");
    const org = await call("GET", "/v1/association/org", null, cookies.admin);
    expect(org.body.review).toMatchObject({ status: "APPROVED" });
    expect(org.body.orgNumberLocked).toBe(true);
  });

  it("en godkänd förening och en lead kan inte avvisas", async () => {
    const approved = await reject("Det här ska inte gå.");
    expect(approved.status).toBe(409);
    const lead = await reject("Det här ska inte heller gå.", cookies.internal, ids.lead);
    expect(lead.status).toBe(409);
    expect((await reject("Finns inte alls.", cookies.internal, randomUUID())).status).toBe(404);
    expect(sent).toHaveLength(0);
    const [org] = await db
      .select({ verified: schema.organizations.verified })
      .from(schema.organizations)
      .where(drizzle.eq(schema.organizations.id, ids.org));
    expect(org.verified).toBe(true);
  });

  it("ett återkallat godkännande låser inte upp organisationsnummer och bankuppgifter", async () => {
    const before = await orgRow();
    expect(before.verifiedAt).not.toBeNull();

    const revoked = await approve(false);
    expect(revoked.status).toBe(200);
    const after = await orgRow();
    expect(after.verified).toBe(false);
    // Tidpunkten står kvar och visar att föreningen har varit godkänd.
    expect(after.verifiedAt?.getTime()).toBe(before.verifiedAt?.getTime());

    const org = await call("GET", "/v1/association/org", null, cookies.admin);
    expect(org.body.orgNumberLocked).toBe(true);
    const otherNumber = await call(
      "PATCH",
      "/v1/association/org",
      { orgNumber: "802003-1237" },
      cookies.admin
    );
    expect(otherNumber.status).toBe(409);
    // Samma nummer i ett annat skrivsätt går fortfarande bra.
    const sameNumber = await call(
      "PATCH",
      "/v1/association/org",
      { orgNumber: orgNumber.replace("-", ""), sportType: "Fotboll" },
      cookies.admin
    );
    expect(sameNumber.status).toBe(200);

    const bank = await call("GET", "/v1/association/payout-details", null, cookies.admin);
    expect(bank.body).toMatchObject({ approved: false, locked: true });
    const change = await call(
      "PUT",
      "/v1/association/payout-details",
      { method: "PLUSGIRO", number: "4158-2", accountHolder: "Någon annan" },
      cookies.admin
    );
    expect(change.status).toBe(409);
    expect((await orgRow()).orgNumber).toBe(orgNumber);
  });

  it("låset gäller också en förening vars godkännande bara syns i audit-loggen", async () => {
    // Som en förening som godkändes före flödet och återkallades innan
    // tidpunkten började sparas.
    await db
      .update(schema.organizations)
      .set({ verifiedAt: null, verifiedByUserId: null })
      .where(drizzle.eq(schema.organizations.id, ids.org));
    const org = await call("GET", "/v1/association/org", null, cookies.admin);
    expect(org.body.orgNumberLocked).toBe(true);
    const bank = await call("GET", "/v1/association/payout-details", null, cookies.admin);
    expect(bank.body.locked).toBe(true);
  });

  it("en godkänd förening utan nummer får veta att ett första nummer låses", async () => {
    const stored = (await orgRow()).orgNumber;
    const setNumber = (value: string | null) =>
      db
        .update(schema.organizations)
        .set({ orgNumber: value })
        .where(drizzle.eq(schema.organizations.id, ids.org));

    await setNumber(null);
    const without = await call("GET", "/v1/association/org", null, cookies.admin);
    expect(without.body).toMatchObject({ orgNumberLocked: false, orgNumberLocksOnSave: true });

    await setNumber(stored);
    const withNumber = await call("GET", "/v1/association/org", null, cookies.admin);
    expect(withNumber.body).toMatchObject({ orgNumberLocked: true, orgNumberLocksOnSave: false });
  });

  it("avvisningen står i audit-loggen med vem och varför", async () => {
    // Fem avvisningar i testet ovan, alla av samma interna admin.
    const expected = 5;
    let rows: Array<{ userId: string | null; meta: unknown }> = [];
    for (let i = 0; i < 40 && rows.length < expected; i += 1) {
      rows = (
        await db
          .select()
          .from(schema.auditLogs)
          .where(drizzle.eq(schema.auditLogs.entityId, ids.org))
      ).filter((r) => r.action === "admin.organization.rejected");
      if (rows.length < expected) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(rows).toHaveLength(expected);
    for (const row of rows) {
      expect(row.userId).toBe(ids.internal);
      expect(row.meta).toMatchObject({ orgName, adminsNotified: 1 });
    }
  });
});
