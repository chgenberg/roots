/**
 * INTEGRATIONSTEST — spärrar per klientadress.
 *
 * Varje besökare ska ha sin egen spärräknare, och den som anropar API:t
 * direkt, utan webbens hemlighet, ska inte kunna välja vilken adress
 * räknaren förs på. Ett helt lag ska kunna registrera sig från samma adress
 * via inbjudningslänken, medan registrering utan inbjudan har kvar sitt låga
 * tak. Mejl är stubbat.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@roots/contracts";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("klientadress och spärrar (integration)", () => {
  let db: typeof import("@roots/db")["db"];
  let schema: typeof import("@roots/db/schema");
  let app: typeof import("../app")["app"];
  let drizzle: typeof import("drizzle-orm");
  let email: typeof import("../lib/email");
  let redis: typeof import("../lib/redis")["redis"];

  const run = randomUUID().slice(0, 8);
  const SECRET = `test-proxy-secret-${randomUUID()}${randomUUID()}`;
  const RAILWAY = "152.55.182.24";
  const savedEnv = { ...process.env };
  const sent: Array<{ to: string; subject: string; html: string }> = [];
  let failAlertEmail = false;
  const ids = { org: "", campaign: "", team: "", leader: "" };
  const inviteToken = `e2e-ip-invite-${run}`;

  // 198.18.0.0/15 är reserverat för mätningar: publikt i kedjans ögon men
  // aldrig en riktig besökare. Slumpas per körning så att räknare från en
  // tidigare körning inte följer med.
  const usedAddresses: string[] = [];
  function freshAddress(): string {
    const address = `198.${18 + Math.floor(Math.random() * 2)}.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
    usedAddresses.push(address);
    return address;
  }

  /** Så ser ett anrop ut när webben har räknat ut adressen och bifogar hemligheten. */
  function viaWeb(address: string): Record<string, string> {
    return {
      [PROXY_SECRET_HEADER]: SECRET,
      [PROXY_CLIENT_IP_HEADER]: address,
      "x-forwarded-for": RAILWAY,
    };
  }

  /** Så ser ett anrop ut direkt mot API:t: plattformen lägger anroparens adress sist. */
  function direct(address: string, extra: Record<string, string> = {}): Record<string, string> {
    return { "x-forwarded-for": address, ...extra };
  }

  async function post(path: string, headers: Record<string, string>, body: unknown) {
    const res = await app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      body: (await res.json().catch(() => ({}))) as Record<string, unknown>,
    };
  }

  /** Spärren på /cancel-deletion: 10 försök per 10 minuter och adress. */
  const CANCEL_LIMIT = 10;
  async function cancelDeletion(headers: Record<string, string>): Promise<number> {
    return (await post("/v1/auth/cancel-deletion", headers, { token: "ogiltig" })).status;
  }
  const cancelCounter = (address: string) => redis.get(`rl:cancel-deletion:${address}`);

  beforeAll(async () => {
    ({ db } = await import("@roots/db"));
    schema = await import("@roots/db/schema");
    ({ app } = await import("../app"));
    drizzle = await import("drizzle-orm");
    email = await import("../lib/email");
    const redisModule = await import("../lib/redis");
    redis = redisModule.redis;
    await redisModule.connectRedis().catch(() => {});

    const [org] = await db
      .insert(schema.organizations)
      .values({ name: `E2E Adress ${run}`, type: "association", verified: true })
      .returning();
    ids.org = org.id;
    const [leader] = await db
      .insert(schema.users)
      .values({
        email: `e2e-ip-lagledare-${run}@roots-test.local`,
        passwordHash: "not-used-in-this-test",
        role: "TEAM_LEADER",
        orgId: org.id,
        contactName: "Testlagledare",
      })
      .returning();
    ids.leader = leader.id;
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const [campaign] = await db
      .insert(schema.campaigns)
      .values({
        orgId: org.id,
        name: `E2E Adress ${run}`,
        slug: `e2e-adress-${run}`,
        status: "ACTIVE",
        startDate: iso(new Date(today.getTime() - 7 * 86_400_000)),
        endDate: iso(new Date(today.getTime() + 7 * 86_400_000)),
        deliveryType: "BULK",
        marginPercent: 35,
      })
      .returning();
    ids.campaign = campaign.id;
    const [team] = await db
      .insert(schema.teams)
      .values({
        orgId: org.id,
        campaignId: campaign.id,
        leaderId: leader.id,
        name: `E2E Lag ${run}`,
        inviteToken,
      })
      .returning();
    ids.team = team.id;

    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        if (failAlertEmail && msg.to === process.env.ALERT_EMAIL) {
          throw new Error("mejlleverantören svarar inte");
        }
        sent.push({ to: msg.to, subject: msg.subject, html: msg.html });
        return { success: true, id: `test-${sent.length}` };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
  });

  afterEach(() => {
    process.env = { ...savedEnv };
    sent.length = 0;
    failAlertEmail = false;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (!HAS_DB || !db) return;
    const { eq, like, inArray } = drizzle;
    for (const address of usedAddresses) {
      const keys = await redis.keys(`rl:*${address}*`);
      if (keys.length) await redis.del(...keys);
    }
    await redis.del(`rl:register-invite-team:${ids.team}`, `rl:register-invite-team-day:${ids.team}`);

    await db.delete(schema.sellers).where(eq(schema.sellers.teamId, ids.team));
    await db.delete(schema.teams).where(eq(schema.teams.id, ids.team));
    await db.delete(schema.campaigns).where(eq(schema.campaigns.id, ids.campaign));
    const registered = await db
      .select({ id: schema.users.id, orgId: schema.users.orgId })
      .from(schema.users)
      .where(like(schema.users.email, `e2e-ip-%-${run}@roots-test.local`));
    const orgIds = [...new Set([ids.org, ...registered.map((u) => u.orgId).filter((id): id is string => !!id)])];
    if (registered.length) {
      await db.delete(schema.users).where(inArray(schema.users.id, registered.map((u) => u.id)));
    }
    await db.delete(schema.organizations).where(inArray(schema.organizations.id, orgIds));
  });

  it("två klientadresser via webben får var sin spärräknare", async () => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    const anna = freshAddress();
    const bo = freshAddress();

    for (let i = 0; i < CANCEL_LIMIT; i += 1) {
      expect(await cancelDeletion(viaWeb(anna))).toBe(400);
    }
    expect(await cancelDeletion(viaWeb(anna))).toBe(429);
    expect(await cancelDeletion(viaWeb(bo))).toBe(400);

    expect(await cancelCounter(anna)).toBe(String(CANCEL_LIMIT + 1));
    expect(await cancelCounter(bo)).toBe("1");
    expect(await cancelCounter(RAILWAY)).toBeNull();
  });

  it("en direktanropare utan hemligheten kan inte välja adress", async () => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    const attacker = freshAddress();
    const other = freshAddress();

    for (let i = 0; i < CANCEL_LIMIT; i += 1) {
      expect(await cancelDeletion(direct(attacker))).toBe(400);
    }
    expect(await cancelDeletion(direct(attacker))).toBe(429);

    const attempts: Array<Record<string, string>> = [
      direct(attacker, { [PROXY_CLIENT_IP_HEADER]: other }),
      direct(attacker, { [PROXY_CLIENT_IP_HEADER]: other, [PROXY_SECRET_HEADER]: "gissning" }),
      direct(attacker, { [PROXY_CLIENT_IP_HEADER]: other, [PROXY_SECRET_HEADER]: SECRET.slice(0, -1) }),
      direct(attacker, { "cf-connecting-ip": other }),
      direct(attacker, { "x-real-ip": other }),
      { "x-forwarded-for": `${other}, ${attacker}` },
      { "x-forwarded-for": `${other}, 172.64.10.1, ${attacker}`, "cf-connecting-ip": other },
    ];
    for (const headers of attempts) {
      expect(await cancelDeletion(headers), JSON.stringify(Object.keys(headers))).toBe(429);
    }

    // Räknaren står kvar på angriparens adress, och den andra adressen har
    // inte fått några försök skrivna på sig.
    expect(await cancelCounter(attacker)).toBe(String(CANCEL_LIMIT + 1 + attempts.length));
    expect(await cancelCounter(other)).toBeNull();
  });

  it("en anropare på plattformens nät utan hemligheten räknas på sin egen adress", async () => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    // Plattformens nät är också andra tjänsters utgående adresser. Den som
    // anropar därifrån ska inte kunna skriva en annan klient till vänster.
    const platformCaller = `152.55.${176 + Math.floor(Math.random() * 16)}.${1 + Math.floor(Math.random() * 254)}`;
    usedAddresses.push(platformCaller);
    const other = freshAddress();

    expect(await cancelDeletion({ "x-forwarded-for": `${other}, ${platformCaller}` })).toBe(400);
    expect(
      await cancelDeletion({
        "x-forwarded-for": `${other}, ${platformCaller}`,
        [PROXY_CLIENT_IP_HEADER]: other,
        [PROXY_SECRET_HEADER]: "gissning",
      })
    ).toBe(400);
    expect(await cancelCounter(platformCaller)).toBe("2");
    expect(await cancelCounter(other)).toBeNull();

    // Webben med rätt hemlighet räknas fortfarande på besökarens adress.
    expect(await cancelDeletion(viaWeb(other))).toBe(400);
    expect(await cancelCounter(other)).toBe("1");
  });

  it("utan hemlighet på någon sida räknas adressen ur kedjan, en räknare per adress", async () => {
    delete process.env.INTERNAL_PROXY_SECRET;
    const anna = freshAddress();
    const bo = freshAddress();

    for (let i = 0; i < CANCEL_LIMIT; i += 1) {
      expect(await cancelDeletion({ "x-forwarded-for": anna })).toBe(400);
    }
    expect(await cancelDeletion({ "x-forwarded-for": anna })).toBe(429);
    expect(await cancelDeletion({ "x-forwarded-for": bo })).toBe(400);
    // Headern med adress gäller aldrig när API:t saknar hemlighet.
    expect(
      await cancelDeletion({
        "x-forwarded-for": anna,
        [PROXY_CLIENT_IP_HEADER]: bo,
        [PROXY_SECRET_HEADER]: SECRET,
      })
    ).toBe(429);
    expect(await cancelCounter(bo)).toBe("1");
  });

  it("IPv6-adresser i samma /64-nät delar räknare", async () => {
    const net = `2001:db8:${Math.floor(Math.random() * 0xffff).toString(16)}`;
    usedAddresses.push(net);
    for (let i = 0; i < CANCEL_LIMIT; i += 1) {
      expect(await cancelDeletion(direct(`${net}:1::${(i + 1).toString(16)}`))).toBe(400);
    }
    expect(await cancelDeletion(direct(`${net}:1:ffff::9`))).toBe(429);
    expect(await cancelDeletion(direct(`${net}:2::1`))).toBe(400);
    expect(await redis.get(`rl:cancel-deletion:${net}:1::/64`)).toBe(String(CANCEL_LIMIT + 1));
  });

  it(
    "ett helt lag på samma adress kommer igenom via inbjudningslänken, men inte registrering utan inbjudan",
    async () => {
      process.env.INTERNAL_PROXY_SECRET = SECRET;
      const clubhouse = freshAddress();
      const birthYear = new Date().getFullYear() - 30;

      const TEAM_SIZE = 40;
      for (let i = 0; i < TEAM_SIZE; i += 1) {
        const res = await post("/v1/auth/register/seller", viaWeb(clubhouse), {
          inviteToken,
          email: `e2e-ip-spelare${i}-${run}@roots-test.local`,
          password: `Lösenord-${run}-${i}`,
          displayName: `Spelare ${i}`,
          birthYear,
        });
        expect(res.status, `spelare ${i}: ${JSON.stringify(res.body)}`).toBe(200);
      }
      const { eq } = drizzle;
      const members = await db
        .select({ id: schema.sellers.id })
        .from(schema.sellers)
        .where(eq(schema.sellers.teamId, ids.team));
      expect(members.length).toBe(TEAM_SIZE);
      expect(await redis.get(`rl:register-invite:${clubhouse}`)).toBe(String(TEAM_SIZE));
      expect(await redis.get(`rl:register-invite-team:${ids.team}`)).toBe(String(TEAM_SIZE));
      expect(await redis.get(`rl:register-invite-team-day:${ids.team}`)).toBe(String(TEAM_SIZE));

      // Lagets registreringar har inte ätit av taket för registrering utan
      // inbjudan, och det taket är fortfarande fem i timmen per adress.
      expect(await redis.get(`rl:register:${clubhouse}`)).toBeNull();
      for (let i = 0; i < 5; i += 1) {
        const res = await post("/v1/auth/register/association", viaWeb(clubhouse), {});
        expect(res.status).toBe(400);
      }
      const sixth = await post("/v1/auth/register/association", viaWeb(clubhouse), {});
      expect(sixth.status).toBe(429);

      // En annan adress drabbas inte.
      const elsewhere = await post("/v1/auth/register/association", viaWeb(freshAddress()), {});
      expect(elsewhere.status).toBe(400);
    },
    120_000
  );

  it("ett försök utan giltig inbjudan skapar inget konto", async () => {
    const res = await post("/v1/auth/register/seller", direct(freshAddress()), {
      inviteToken: `finns-inte-${run}`,
      email: `e2e-ip-utan-${run}@roots-test.local`,
      password: `Lösenord-${run}`,
      displayName: "Utan inbjudan",
      birthYear: new Date().getFullYear() - 30,
    });
    expect(res.status).toBe(404);
    const { eq } = drizzle;
    const rows = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, `e2e-ip-utan-${run}@roots-test.local`));
    expect(rows.length).toBe(0);
    expect(sent.length).toBe(0);
  });

  it("Roots får besked när en förening registrerar sig", async () => {
    process.env.ALERT_EMAIL = "larm@roots-test.local";
    const orgName = `E2E <b>Ny</b> & "förening" ${run}`;
    const res = await post("/v1/auth/register/association", direct(freshAddress()), {
      orgName,
      email: `e2e-ip-forening-${run}@roots-test.local`,
      password: `Lösenord-${run}`,
      contactName: "Anna Testsson",
    });
    expect(res.status).toBe(200);

    await vi.waitFor(() => {
      expect(sent.some((m) => m.to === "larm@roots-test.local")).toBe(true);
    });
    const notice = sent.find((m) => m.to === "larm@roots-test.local")!;
    expect(notice.subject).toContain("Ny förening väntar på granskning");
    expect(notice.html).toContain(`E2E &lt;b&gt;Ny&lt;/b&gt; &amp; &quot;förening&quot; ${run}`);
    expect(notice.html).not.toContain("<b>Ny</b>");
    expect(notice.html).toContain("/portal/granskning");
    // Välkomstmejlet till föreningen går som förut.
    expect(sent.some((m) => m.to === `e2e-ip-forening-${run}@roots-test.local`)).toBe(true);
  });

  it("registreringen går igenom även när beskedet inte kan skickas eller saknar mottagare", async () => {
    process.env.ALERT_EMAIL = "larm@roots-test.local";
    failAlertEmail = true;
    const failing = await post("/v1/auth/register/association", direct(freshAddress()), {
      orgName: `E2E Mejlfel ${run}`,
      email: `e2e-ip-mejlfel-${run}@roots-test.local`,
      password: `Lösenord-${run}`,
      contactName: "Bo Testsson",
    });
    expect(failing.status).toBe(200);

    delete process.env.ALERT_EMAIL;
    const noRecipient = await post("/v1/auth/register/association", direct(freshAddress()), {
      orgName: `E2E Utan larmadress ${run}`,
      email: `e2e-ip-utanlarm-${run}@roots-test.local`,
      password: `Lösenord-${run}`,
      contactName: "Cia Testsson",
    });
    expect(noRecipient.status).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent.some((m) => m.to === "larm@roots-test.local")).toBe(false);
  });
});
