/**
 * INTEGRATIONSTEST — föreningen igång på tio minuter.
 *
 * Föreningen lägger upp sina lag direkt efter registreringen, innan Roots
 * har granskat den. Kampanjen blir ett utkast och inbjudningarna väntar.
 * När Roots godkänner föreningen startar kampanjen, lagledarna mejlas och
 * föreningen får besked. Inget mejl går från vår domän före godkännandet.
 *
 * Mejl är stubbat; testet räknar vad som skulle ha skickats.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("snabbstart och godkännande (integration)", () => {
  let db: typeof import("@roots/db")["db"];
  let schema: typeof import("@roots/db/schema");
  let app: typeof import("../app")["app"];
  let drizzle: typeof import("drizzle-orm");
  let email: typeof import("../lib/email");

  const run = randomUUID().slice(0, 8);
  const clientIp = `198.18.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
  const leaderA = `e2e-qs-lag-a-${run}@roots-test.local`;
  const leaderC = `e2e-qs-lag-c-${run}@roots-test.local`;
  const ids = { org: "", admin: "", internal: "" };
  const cookies = { admin: "", internal: "" };
  const sent: Array<{ to: string; subject: string; html: string }> = [];
  let mailDown = false;
  const extraOrgs: string[] = [];
  const extraUsers: string[] = [];

  async function call(path: string, body: unknown, cookie: string) {
    const csrf = await app.request("/v1/csrf-token", { headers: { "x-forwarded-for": clientIp } });
    const { token } = (await csrf.json()) as { token: string };
    const res = await app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": token,
        "x-forwarded-for": clientIp,
        cookie,
      },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      body: (await res.json().catch(() => ({}))) as Record<string, unknown>,
    };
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

    const [org] = await db
      .insert(schema.organizations)
      .values({ name: `E2E Snabbstart ${run}`, type: "association", verified: false })
      .returning();
    ids.org = org.id;
    const users = await db
      .insert(schema.users)
      .values([
        {
          email: `e2e-qs-forening-${run}@roots-test.local`,
          passwordHash: "not-used-in-this-test",
          role: "ASSOCIATION_ADMIN",
          orgId: org.id,
          contactName: "Anna Testsson",
        },
        {
          email: `e2e-qs-intern-${run}@roots-test.local`,
          passwordHash: "not-used-in-this-test",
          role: "INTERNAL_ADMIN",
          orgId: null,
          contactName: "Testintern",
          mfaEnabledAt: new Date(),
        },
      ])
      .returning();
    ids.admin = users[0].id;
    ids.internal = users[1].id;
    for (const [key, userId, orgId] of [
      ["admin", ids.admin, org.id],
      ["internal", ids.internal, null],
    ] as const) {
      const sessionId = await createSession({
        userId,
        role: "SELLER",
        orgId,
        createdAt: Date.now(),
      });
      cookies[key] = `rootsSessionId=${sessionId}`;
    }

    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        if (mailDown) return { success: false, error: "mejlen ligger nere" };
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
    if (!HAS_DB || !db) return;
    const { eq } = drizzle;
    const orgIds = [ids.org, ...extraOrgs];
    await db.delete(schema.teamInvites).where(drizzle.inArray(schema.teamInvites.orgId, orgIds));
    await db.delete(schema.campaigns).where(drizzle.inArray(schema.campaigns.orgId, orgIds));
    await db
      .delete(schema.users)
      .where(drizzle.inArray(schema.users.id, [ids.admin, ids.internal, ...extraUsers]));
    await db.delete(schema.organizations).where(drizzle.inArray(schema.organizations.id, orgIds));
  });

  it("före godkännandet: utkast, inbjudningar väntar och inget mejl går", async () => {
    const res = await call(
      "/v1/association/quick-start",
      {
        teams: [
          { name: "P14 Blå", leaderEmail: leaderA },
          { name: "F12", leaderEmail: "" },
        ],
      },
      cookies.admin
    );
    expect(res.status).toBe(201);
    expect(res.body.awaitingApproval).toBe(true);
    expect((res.body.campaign as { status: string }).status).toBe("DRAFT");
    const invites = res.body.invites as Array<{
      teamName: string;
      emailSent: boolean;
      emailQueued: boolean;
      inviteUrl: string;
    }>;
    expect(invites.map((i) => i.teamName)).toEqual(["P14 Blå", "F12"]);
    expect(invites[0]).toMatchObject({ emailSent: false, emailQueued: true });
    expect(invites[1]).toMatchObject({ emailSent: false, emailQueued: false });
    expect(invites[0].inviteUrl).toMatch(/\/registrera\/lagansvarig\/[0-9a-f]{32}$/);
    expect(sent).toHaveLength(0);
  });

  it("avvisar samma lagledare på två lag och tomt formulär", async () => {
    const dup = await call(
      "/v1/association/quick-start",
      {
        teams: [
          { name: "P10", leaderEmail: leaderC },
          { name: "P11", leaderEmail: leaderC },
        ],
      },
      cookies.admin
    );
    expect(dup.status).toBe(400);
    const empty = await call("/v1/association/quick-start", { teams: [] }, cookies.admin);
    expect(empty.status).toBe(400);
  });

  it("en inbjudan kan inte skickas om före godkännandet", async () => {
    const [invite] = await db
      .select({ id: schema.teamInvites.id })
      .from(schema.teamInvites)
      .where(drizzle.eq(schema.teamInvites.invitedEmail, leaderA));
    const res = await call(`/v1/association/team-invites/${invite.id}/resend`, {}, cookies.admin);
    expect(res.status).toBe(409);
    expect(sent).toHaveLength(0);
  });

  it("ligger mejlen nere vid godkännandet säger svaret vad som inte gick iväg", async () => {
    const { createSession } = await import("../lib/session");
    const [org] = await db
      .insert(schema.organizations)
      .values({ name: `E2E Mejlfel ${run}`, type: "association", verified: false })
      .returning();
    extraOrgs.push(org.id);
    const [orgAdmin] = await db
      .insert(schema.users)
      .values({
        email: `e2e-qs-mejlfel-${run}@roots-test.local`,
        passwordHash: "not-used-in-this-test",
        role: "ASSOCIATION_ADMIN",
        orgId: org.id,
        contactName: "Mia Testsson",
      })
      .returning();
    extraUsers.push(orgAdmin.id);
    const cookie = `rootsSessionId=${await createSession({
      userId: orgAdmin.id,
      role: "SELLER",
      orgId: org.id,
      createdAt: Date.now(),
    })}`;
    const qs = await call(
      "/v1/association/quick-start",
      { teams: [{ name: "P15", leaderEmail: `e2e-qs-mejlfel-ledare-${run}@roots-test.local` }] },
      cookie
    );
    expect(qs.status).toBe(201);

    mailDown = true;
    try {
      const res = await call(`/v1/admin/organizations/${org.id}/approve`, {}, cookies.internal);
      expect(res.status).toBe(200);
      expect(res.body.onboarding).toMatchObject({
        campaignsActivated: 1,
        invitesSent: 0,
        invitesFailed: 1,
        adminsNotified: 0,
        adminsNotNotified: 1,
      });
    } finally {
      mailDown = false;
    }
  });

  it("godkännandet startar kampanjen, mejlar lagledaren och ger föreningen besked", async () => {
    const res = await call(`/v1/admin/organizations/${ids.org}/approve`, {}, cookies.internal);
    expect(res.status).toBe(200);
    expect(res.body.onboarding).toEqual({
      campaignsActivated: 1,
      invitesSent: 1,
      invitesFailed: 0,
      guardianRequestsSent: 0,
      adminsNotified: 1,
      adminsNotNotified: 0,
    });

    const campaigns = await db
      .select({ status: schema.campaigns.status })
      .from(schema.campaigns)
      .where(drizzle.eq(schema.campaigns.orgId, ids.org));
    expect(campaigns.map((c) => c.status)).toEqual(["ACTIVE"]);

    const [invite] = await db
      .select()
      .from(schema.teamInvites)
      .where(drizzle.eq(schema.teamInvites.invitedEmail, leaderA));
    expect(invite.emailSentAt).not.toBeNull();
    expect(invite.expiresAt.getTime()).toBeGreaterThan(Date.now() + 13 * 86_400_000);

    expect(sent.map((m) => m.to).sort()).toEqual(
      [leaderA, `e2e-qs-forening-${run}@roots-test.local`].sort()
    );
    const notice = sent.find((m) => m.to !== leaderA);
    expect(notice?.subject).toMatch(/godkänd/);
  });

  it("samma förening godkänd igen skickar ingenting en gång till", async () => {
    const res = await call(`/v1/admin/organizations/${ids.org}/approve`, {}, cookies.internal);
    expect(res.status).toBe(200);
    expect(res.body.onboarding).toEqual({
      campaignsActivated: 0,
      invitesSent: 0,
      invitesFailed: 0,
      guardianRequestsSent: 0,
      adminsNotified: 0,
      adminsNotNotified: 0,
    });
    expect(sent).toHaveLength(0);
  });

  it("efter godkännandet läggs nya lag i samma kampanj och mejlas direkt", async () => {
    const res = await call(
      "/v1/association/quick-start",
      { teams: [{ name: "Damlaget", leaderEmail: leaderC }] },
      cookies.admin
    );
    expect(res.status).toBe(201);
    expect(res.body.campaignCreated).toBe(false);
    expect(res.body.awaitingApproval).toBe(false);
    expect((res.body.invites as Array<{ emailSent: boolean }>)[0].emailSent).toBe(true);
    expect(sent.map((m) => m.to)).toEqual([leaderC]);
  });

  it("ett nytt försök ger inte samma lagledare en andra inbjudan", async () => {
    const res = await call(
      "/v1/association/quick-start",
      { teams: [{ name: "Damlaget", leaderEmail: leaderC }] },
      cookies.admin
    );
    expect(res.status).toBe(201);
    const [inv] = res.body.invites as Array<{ alreadyInvited: boolean; emailSent: boolean }>;
    expect(inv).toMatchObject({ alreadyInvited: true, emailSent: false });
    expect(sent).toHaveLength(0);
    const rows = await db
      .select({ id: schema.teamInvites.id })
      .from(schema.teamInvites)
      .where(drizzle.eq(schema.teamInvites.invitedEmail, leaderC));
    expect(rows).toHaveLength(1);
  });

  it("ogiltigt slutdatum ger 400, inte serverfel", async () => {
    const res = await call(
      "/v1/association/quick-start",
      { teams: [{ name: "P09" }], endDate: "2026-13-45" },
      cookies.admin
    );
    expect(res.status).toBe(400);
  });

  it("två samtidiga godkännanden av en ny förening ger ett besked, inte två", async () => {
    const { createSession } = await import("../lib/session");
    const [org2] = await db
      .insert(schema.organizations)
      .values({ name: `E2E Snabbstart B ${run}`, type: "association", verified: false })
      .returning();
    extraOrgs.push(org2.id);
    const [admin2] = await db
      .insert(schema.users)
      .values({
        email: `e2e-qs-forening-b-${run}@roots-test.local`,
        passwordHash: "not-used-in-this-test",
        role: "ASSOCIATION_ADMIN",
        orgId: org2.id,
        contactName: "Bo Testsson",
      })
      .returning();
    extraUsers.push(admin2.id);
    const cookie2 = `rootsSessionId=${await createSession({
      userId: admin2.id,
      role: "SELLER",
      orgId: org2.id,
      createdAt: Date.now(),
    })}`;
    const qs = await call(
      "/v1/association/quick-start",
      { teams: [{ name: "P15", leaderEmail: `e2e-qs-b-${run}@roots-test.local` }] },
      cookie2
    );
    expect(qs.status).toBe(201);
    expect(sent).toHaveLength(0);

    const [a, b] = await Promise.all([
      call(`/v1/admin/organizations/${org2.id}/approve`, {}, cookies.internal),
      call(`/v1/admin/organizations/${org2.id}/approve`, {}, cookies.internal),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const toLeader = sent.filter((m) => m.to === `e2e-qs-b-${run}@roots-test.local`);
    const toAdmin = sent.filter((m) => m.to === `e2e-qs-forening-b-${run}@roots-test.local`);
    expect(toLeader).toHaveLength(1);
    expect(toAdmin).toHaveLength(1);
  });

  it("namn från föreningen hamnar tvättade i mejlet", async () => {
    const res = await call(
      "/v1/association/quick-start",
      { teams: [{ name: '<a href="https://evil.example">Klicka</a>', leaderEmail: `x-${leaderC}` }] },
      cookies.admin
    );
    expect(res.status).toBe(201);
    expect(sent).toHaveLength(1);
    expect(sent[0].html).not.toContain('<a href="https://evil.example">');
    expect(sent[0].html).toContain("&lt;a href=&quot;https://evil.example&quot;&gt;");
  });
});
