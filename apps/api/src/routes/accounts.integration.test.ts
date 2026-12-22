/**
 * INTEGRATIONSTEST — konton: registreringens fält, spärren vid inloggning,
 * lösenord med mellanslag, sista administratören, kontaktmejlet och att
 * tRPC-ytan bara är auth.me. Mejl är stubbat.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("konton (integration)", () => {
  let fx: SalesFixture;
  let app: typeof import("../app")["app"];
  let redis: typeof import("../lib/redis")["redis"];
  let argonHash: typeof import("@node-rs/argon2")["hash"];
  let issueResetToken: typeof import("../lib/password-reset-tokens")["issuePasswordResetToken"];
  const sent: Array<{ to: string; subject: string; html: string; replyTo?: string }> = [];
  const PASSWORD = "ett-tillrackligt-langt-losenord-1";
  let octet = 0;

  const addr = (label: string) => `e2e-konto-${label}-${fx.run}@roots-test.local`;
  const net = `198.${18 + Math.floor(Math.random() * 2)}.${Math.floor(Math.random() * 250)}`;
  const freshIp = () => `${net}.${(octet += 1)}`;

  async function post(path: string, body: unknown, ip: string, cookie?: string) {
    const res = await app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, any> };
  }
  const login = (email: string, password: string, ip: string) =>
    post("/v1/auth/login", { email, password }, ip);

  async function createUser(label: string, password: string, extra: Record<string, unknown> = {}) {
    const [user] = await fx.db
      .insert(fx.schema.users)
      .values({
        email: addr(label),
        passwordHash: await argonHash(password),
        role: "TEAM_LEADER",
        orgId: fx.ids.org,
        contactName: "Kontotest",
        ...extra,
      })
      .returning();
    return user!;
  }

  const association = (over: Record<string, unknown>) => ({
    orgName: `E2E Konto ${fx.run}`,
    contactName: "Karin Kassör",
    email: addr("forening"),
    password: PASSWORD,
    ...over,
  });
  const seller = (over: Record<string, unknown>) => ({
    inviteToken: `e2e-invite-${fx.run}`.slice(0, 32),
    displayName: "Bo Ek",
    email: addr("saljare"),
    password: PASSWORD,
    birthYear: 1990,
    ...over,
  });
  const usersWith = (email: string) =>
    fx.db.select().from(fx.schema.users).where(fx.eq(fx.schema.users.email, email));

  beforeAll(async () => {
    const { createSalesFixture } = await import("./__fixtures__/sales-fixture");
    fx = await createSalesFixture({ label: "konto" });
    ({ app } = await import("../app"));
    ({ redis } = await import("../lib/redis"));
    ({ hash: argonHash } = await import("@node-rs/argon2"));
    ({ issuePasswordResetToken: issueResetToken } = await import("../lib/password-reset-tokens"));
    const email = await import("../lib/email");
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      async sendEmail(message) {
        sent.push(message);
        return { success: true, id: "test" };
      },
    });
  }, 60_000);

  beforeEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    if (!fx) return;
    const { like } = await import("drizzle-orm");
    const mine = await fx.db
      .select({ id: fx.schema.users.id, orgId: fx.schema.users.orgId })
      .from(fx.schema.users)
      .where(like(fx.schema.users.email, `e2e-konto-%-${fx.run}@roots-test.local`));
    for (const u of mine) {
      await fx.db.delete(fx.schema.sellers).where(fx.eq(fx.schema.sellers.userId, u.id));
      await fx.db.delete(fx.schema.users).where(fx.eq(fx.schema.users.id, u.id));
      if (u.orgId && u.orgId !== fx.ids.org) {
        await fx.db
          .delete(fx.schema.organizations)
          .where(fx.eq(fx.schema.organizations.id, u.orgId))
          .catch(() => {});
      }
    }
    await fx.db
      .delete(fx.schema.contactMessages)
      .where(fx.eq(fx.schema.contactMessages.email, addr("kontakt")));
    vi.restoreAllMocks();
    await fx.cleanup();
  });

  it("förening och säljare får veta vilket fält som är fel, och inget konto skapas", async () => {
    const cases: Array<[string, Record<string, unknown>, string]> = [
      ["association", association({ email: "kim.aspen@gmail" }), "email"],
      ["association", association({ contactName: "   " }), "contactName"],
      ["association", association({ orgName: "x".repeat(300) }), "orgName"],
      ["association", association({ city: "x".repeat(200) }), "city"],
      ["association", association({ password: "kort" }), "password"],
      ["seller", seller({ email: "bo utan snabel" }), "email"],
      ["seller", seller({ displayName: "   " }), "displayName"],
      ["seller", seller({ birthYear: "" }), "birthYear"],
      ["seller", seller({ birthYear: new Date().getFullYear() - 12, guardianName: "Vera Ek", guardianEmail: "vera" }), "guardianEmail"],
    ];
    for (const [kind, body, field] of cases) {
      const res = await post(`/v1/auth/register/${kind}`, body, freshIp());
      expect(res.status, field).toBe(400);
      expect(res.body.field).toBe(field);
      expect(res.body.error).toEqual(expect.any(String));
    }
    expect(await usersWith("bo utan snabel")).toHaveLength(0);
    expect(await usersWith(addr("saljare"))).toHaveLength(0);
  });

  it("namn och e-post sparas utan mellanslag i kanterna", async () => {
    const email = addr("trimmad");
    const res = await post(
      "/v1/auth/register/seller",
      seller({ email: `  ${email.toUpperCase()} `, displayName: "  Bo   Ek " }),
      freshIp()
    );
    expect(res.status).toBe(200);
    expect((await usersWith(email))[0]?.contactName).toBe("Bo Ek");
  });

  it("samma registrering två gånger samtidigt ger ett konto och ett begripligt besked", async () => {
    for (const [kind, make] of [
      ["association", association],
      ["seller", seller],
    ] as const) {
      const email = addr(`dubbel-${kind}`);
      const results = await Promise.all(
        [1, 2, 3].map(() => post(`/v1/auth/register/${kind}`, make({ email }), freshIp()))
      );
      expect(results.map((r) => r.status).sort(), kind).toEqual([200, 409, 409]);
      expect(results.find((r) => r.status === 409)?.body.field).toBe("email");
      expect(await usersWith(email)).toHaveLength(1);
    }
  });

  it("rätt lösenord många gånger i rad spärrar inte", async () => {
    const user = await createUser("ratt", PASSWORD);
    const ip = freshIp();
    for (let i = 0; i < 8; i += 1) {
      expect((await login(user.email, PASSWORD, ip)).status, `försök ${i + 1}`).toBe(200);
    }
  });

  it("fem fel spärrar med väntetid; nytt lösenord via mejlet öppnar direkt", async () => {
    const user = await createUser("fel", PASSWORD);
    const ip = freshIp();
    for (let i = 0; i < 5; i += 1) {
      expect((await login(user.email, "fel-losenord-123", ip)).status).toBe(401);
    }
    const blocked = await login(user.email, PASSWORD, ip);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/om ungefär 1[45] min/);

    const newPassword = "ett-helt-nytt-losenord-2";
    const reset = await post(
      "/v1/auth/reset-password",
      { token: issueResetToken(user.id, user.passwordHash), newPassword },
      ip
    );
    expect(reset.status).toBe(200);
    expect((await login(user.email, newPassword, ip)).status).toBe(200);

    const reused = await post(
      "/v1/auth/reset-password",
      { token: issueResetToken(user.id, user.passwordHash), newPassword },
      ip
    );
    expect(reused).toMatchObject({ status: 400, body: { code: "linkInvalid" } });
  });

  it("kontot har ett tak för misslyckade försök oavsett adress, och lyckade räknas inte dit", async () => {
    const user = await createUser("tak", PASSWORD);
    const key = `rl:login-account:${user.email}`;
    await login(user.email, "fel-losenord-123", freshIp());
    expect(await redis.get(key)).toBe("1");
    expect((await login(user.email, PASSWORD, freshIp())).status).toBe(200);
    expect(await redis.get(key)).toBe("1");
    expect(await redis.ttl(key)).toBeGreaterThan(0);

    await redis.set(key, "49", "KEEPTTL");
    expect((await login(user.email, "fel-losenord-123", freshIp())).status).toBe(401);
    expect((await login(user.email, PASSWORD, freshIp())).status).toBe(429);
    // Ett stoppat försök prövar inget lösenord och räknas inte.
    expect(await redis.get(key)).toBe("50");
  });

  it("någon annans försök stänger inte ute ägaren från sin vanliga adress", async () => {
    const user = await createUser("kand", PASSWORD);
    const home = freshIp();
    expect((await login(user.email, PASSWORD, home)).status).toBe(200);
    await redis.set(`rl:login-account:${user.email}`, "50", "EX", 600);
    expect((await login(user.email, PASSWORD, freshIp())).status).toBe(429);
    expect((await login(user.email, PASSWORD, home)).status).toBe(200);
  });

  it("ett lösenord med mellanslag i kanten går att byta med", async () => {
    const spaced = `${PASSWORD} `;
    const user = await createUser("mellanslag", spaced);
    const { cookie } = await fx.asUser(user.id);
    const wrong = await post(
      "/v1/auth/change-password",
      { currentPassword: "fel-losenord-123", newPassword: "ett-helt-nytt-losenord-3" },
      freshIp(),
      cookie
    );
    expect(wrong.status).toBe(401);
    const res = await post(
      "/v1/auth/change-password",
      { currentPassword: spaced, newPassword: "ett-helt-nytt-losenord-3" },
      freshIp(),
      cookie
    );
    expect(res.status).toBe(200);
  });

  it("den sista administratören kan inte radera sitt konto", async () => {
    const { scheduleAdminDeletion } = await import("../lib/admin-accounts");
    const { and, isNull, like, ne } = await import("drizzle-orm");
    const u = fx.schema.users;
    const first = await createUser("admin-a", PASSWORD, { role: "INTERNAL_ADMIN", orgId: null });
    const second = await createUser("admin-b", PASSWORD, { role: "INTERNAL_ADMIN", orgId: null });
    const others = await fx.db
      .select({ id: u.id, email: u.email })
      .from(u)
      .where(
        and(
          fx.eq(u.role, "INTERNAL_ADMIN"),
          isNull(u.deletedAt),
          like(u.passwordHash, "$argon2%"),
          ne(u.id, first.id),
          ne(u.id, second.id)
        )
      );
    const { isDemoEmail } = await import("../lib/session");
    // Andra aktiva adminkonton i databasen gör att regeln inte går att pröva här.
    if (others.some((o) => !isDemoEmail(o.email))) return;

    const remove = async (userId: string) => {
      const { cookie } = await fx.asUser(userId);
      return post(
        "/v1/auth/delete-account",
        { password: PASSWORD, confirm: "radera" },
        freshIp(),
        cookie
      );
    };
    // Två admins i samma ögonblick: bara en får igenom det.
    const race = await Promise.allSettled(
      [first, second].map((a) =>
        scheduleAdminDeletion({ userId: a.id, now: new Date(), scheduledAt: new Date(Date.now() + 1e9) })
      )
    );
    expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const last = race[0]!.status === "rejected" ? first : second;
    const refused = await remove(last.id);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toContain("sista administratören");
    expect((await usersWith(last.email))[0]?.scheduledDeletionAt).toBeNull();
  });

  it("kontaktmejlets ämne är som det skrevs och svaret går till avsändaren", async () => {
    const res = await post(
      "/v1/contact",
      {
        name: "Kim <b>",
        email: addr("kontakt"),
        subject: 'Fråga & "leverans"\nBcc: x@roots-test.local',
        message: "Hej <script>",
      },
      freshIp()
    );
    expect(res.status).toBe(200);
    expect(sent[0]).toMatchObject({
      subject: 'Kontaktformulär: Fråga & "leverans" Bcc: x@roots-test.local',
      replyTo: addr("kontakt"),
    });
    expect(sent[0]!.html).toContain("Kim &lt;b&gt;");
    expect(sent[0]!.html).not.toContain("<script>");
  });

  it("tRPC svarar bara på auth.me", async () => {
    const { cookie } = await fx.asUser(fx.ids.sellerUser);
    const get = (path: string) => app.request(path, { headers: { cookie } });
    expect((await get("/trpc/auth.me")).status).toBe(200);
    for (const path of ["sellers.listByTeam", "sellers.getBySlug", "teams.create", "campaigns.list", "ai.chat", "auth.logout"]) {
      expect((await get(`/trpc/${path}`)).status, path).toBe(404);
    }
  });
});
