/**
 * INTEGRATIONSTEST — språket i mejlen.
 *
 * Kontots språk sparas vid registreringen och följer sidan man loggar in på.
 * Mejl som någon annan än mottagaren utlöser går på mottagarens språk, inte
 * på språket hos den som klickar. Mejl är stubbat.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("mejlens språk (integration)", () => {
  let db: typeof import("@roots/db")["db"];
  let schema: typeof import("@roots/db/schema");
  let app: typeof import("../app")["app"];
  let drizzle: typeof import("drizzle-orm");
  let internalCookie = "";

  const run = randomUUID().slice(0, 8);
  const PASSWORD = "ett-tillrackligt-langt-losenord-1";
  const net = `198.${18 + Math.floor(Math.random() * 2)}.${Math.floor(Math.random() * 250)}`;
  let octet = 0;
  const sent: Array<{ to: string; subject: string; html: string }> = [];
  const addr = (label: string) => `e2e-sprak-${label}-${run}@roots-test.local`;

  async function post(path: string, body: unknown, opts: { cookie?: string; page?: string } = {}) {
    const res = await app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": `${net}.${(octet += 1)}`,
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
        ...(opts.page ? { "x-roots-locale": opts.page } : {}),
      },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      body: (await res.json().catch(() => ({}))) as Record<string, unknown>,
      cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "",
    };
  }
  const login = (label: string, page?: string) =>
    post("/v1/auth/login", { email: addr(label), password: PASSWORD }, { page });
  const account = async (label: string) => {
    const [user] = await db
      .select()
      .from(schema.users)
      .where(drizzle.eq(schema.users.email, addr(label)));
    return user!;
  };
  const register = (label: string, page?: string) =>
    post(
      "/v1/auth/register/association",
      {
        orgName: `E2E Språk ${label} ${run}`,
        contactName: "Karin Kassör",
        email: addr(label),
        password: PASSWORD,
      },
      { page }
    );

  beforeAll(async () => {
    ({ db } = await import("@roots/db"));
    schema = await import("@roots/db/schema");
    ({ app } = await import("../app"));
    drizzle = await import("drizzle-orm");
    const { createSession } = await import("../lib/session");
    const { connectRedis } = await import("../lib/redis");
    await connectRedis().catch(() => {});
    const [internal] = await db
      .insert(schema.users)
      .values({
        email: addr("intern"),
        passwordHash: "not-used-in-this-test",
        role: "INTERNAL_ADMIN",
        orgId: null,
        contactName: "Testintern",
        mfaEnabledAt: new Date(),
      })
      .returning();
    const sessionId = await createSession({
      userId: internal!.id,
      role: "INTERNAL_ADMIN",
      orgId: null,
      createdAt: Date.now(),
    });
    internalCookie = `rootsSessionId=${sessionId}`;
    const email = await import("../lib/email");
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        sent.push({ to: msg.to, subject: msg.subject, html: msg.html });
        return { success: true, id: `test-${sent.length}` };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
  });

  beforeEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (!HAS_DB || !db) return;
    const mine = await db
      .select({ id: schema.users.id, orgId: schema.users.orgId })
      .from(schema.users)
      .where(drizzle.like(schema.users.email, `e2e-sprak-%-${run}@roots-test.local`));
    const orgIds = mine.map((u) => u.orgId).filter((id): id is string => !!id);
    if (orgIds.length > 0) {
      await db.delete(schema.teamInvites).where(drizzle.inArray(schema.teamInvites.orgId, orgIds));
      await db.delete(schema.campaigns).where(drizzle.inArray(schema.campaigns.orgId, orgIds));
    }
    await db.delete(schema.users).where(drizzle.inArray(schema.users.id, mine.map((u) => u.id)));
    if (orgIds.length > 0) {
      await db.delete(schema.organizations).where(drizzle.inArray(schema.organizations.id, orgIds));
    }
  });

  it("registreringen sparar sidans språk, och bara det", async () => {
    expect((await register("en", "en")).status).toBe(200);
    expect((await account("en")).locale).toBe("en");
    expect((await register("sv", "sv")).status).toBe(200);
    expect((await account("sv")).locale).toBe("sv");
    expect((await register("okand")).status).toBe(200);
    expect((await account("okand")).locale).toBeNull();
  });

  it("godkännandet mejlar föreningen och lagledaren på föreningens språk", async () => {
    for (const label of ["en", "sv"]) {
      const { cookie } = await login(label, label);
      const started = await post(
        "/v1/association/quick-start",
        { teams: [{ name: "P14", leaderEmail: addr(`ledare-${label}`) }] },
        { cookie, page: label }
      );
      expect(started.status).toBe(201);
    }
    sent.length = 0;

    // Den som godkänner sitter på det andra språket. Det ska inte synas.
    for (const [label, page] of [
      ["en", "sv"],
      ["sv", "en"],
    ] as const) {
      const { orgId } = await account(label);
      const res = await post(
        `/v1/admin/organizations/${orgId}/approve`,
        {},
        { cookie: internalCookie, page }
      );
      expect(res.status).toBe(200);
    }

    const mail = (label: string) => sent.find((m) => m.to === addr(label))!;
    expect(mail("en").subject).toContain("is approved");
    expect(mail("en").html).toMatch(/href="[^"]+\/en\/forening"/);
    expect(mail("sv").subject).toContain("är godkänd");
    expect(mail("sv").html).not.toContain("/en/forening");
    expect(mail("ledare-en").html).toContain('lang="en"');
    expect(mail("ledare-en").html).toContain("/en/registrera/lagansvarig/");
    expect(mail("ledare-sv").html).toContain('lang="sv"');
    expect(mail("ledare-sv").html).not.toContain("/en/registrera");
  });

  it("kampanjens standardnamn visas på engelska men sparas aldrig över", async () => {
    await register("namn", "en");
    const { cookie } = await login("namn", "en");
    const { orgId } = await account("namn");
    const stored = async () => {
      const [row] = await db
        .select()
        .from(schema.campaigns)
        .where(drizzle.eq(schema.campaigns.orgId, orgId!));
      return row!;
    };
    const [first] = await db
      .select({ id: schema.campaigns.id })
      .from(schema.campaigns)
      .where(drizzle.eq(schema.campaigns.orgId, orgId!));
    if (!first) {
      const quick = await post(
        "/v1/association/quick-start",
        { teams: [{ name: "U14", leaderEmail: addr("namn-ledare") }] },
        { cookie, page: "en" }
      );
      expect(quick.status).toBeLessThan(300);
    }
    const swedish = "Roots-försäljning hösten 2026";
    const { id } = await stored();
    await db
      .update(schema.campaigns)
      .set({ name: swedish })
      .where(drizzle.eq(schema.campaigns.id, id));

    const call = async (method: "GET" | "PATCH", body?: unknown) => {
      const res = await app.request(`/v1/association/campaigns/${id}`, {
        method,
        headers: { "content-type": "application/json", cookie, "x-roots-locale": "en" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: res.status, body: (await res.json()) as { campaign: { name: string } } };
    };
    const shown = (await call("GET")).body.campaign.name;
    expect(shown).toBe("Roots sale autumn 2026");
    expect((await call("PATCH", { name: shown, goalType: "PACKAGES", goalValue: 77 })).status).toBe(200);
    expect(await stored()).toMatchObject({ name: swedish, goalValue: 77 });
    expect((await call("PATCH", { name: "Cup trip 2027" })).status).toBe(200);
    expect((await stored()).name).toBe("Cup trip 2027");
  });

  it("inloggningen uppdaterar språket, och utan uppgift om sidan står det kvar", async () => {
    expect((await login("okand", "en")).status).toBe(200);
    await vi.waitFor(async () => expect((await account("okand")).locale).toBe("en"));
    expect((await login("okand")).status).toBe(200);
    expect((await account("okand")).locale).toBe("en");
    expect((await login("okand", "sv")).status).toBe(200);
    await vi.waitFor(async () => expect((await account("okand")).locale).toBe("sv"));
  });

  it("går språket inte att spara loggar man in ändå", async () => {
    const update = db.update.bind(db);
    const spy = vi.spyOn(db, "update").mockImplementation(((table: Parameters<typeof update>[0]) => {
      if (table !== schema.users) return update(table);
      return {
        set: (values: Record<string, unknown>) => {
          if ("locale" in values) throw new Error("databasen svarar inte");
          return update(schema.users).set(values);
        },
      };
    }) as unknown as typeof db.update);
    try {
      const res = await login("okand", "en");
      expect(res.status).toBe(200);
      expect(res.cookie).toMatch(/^rootsSessionId=/);
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
    expect((await account("okand")).locale).toBe("sv");
  });

  it("glömt lösenord går på kontots språk även från den andra sidan", async () => {
    await post("/v1/auth/forgot-password", { email: addr("en") }, { page: "sv" });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.html).toContain('lang="en"');
    expect(sent[0]!.html).toContain("/en/aterstall-losenord?token=");
  });

  it("kontaktformulärets mejl till Roots är på svenska även från den engelska sidan", async () => {
    const res = await post(
      "/v1/contact",
      { name: "Ann", email: addr("kontakt"), subject: "Question", message: "Hello" },
      { page: "en" }
    );
    expect(res.status).toBe(200);
    expect(sent[0]!.subject).toBe("Kontaktformulär: Question");
    expect(sent[0]!.html).toContain("Nytt meddelande via kontaktformuläret");
    await db
      .delete(schema.contactMessages)
      .where(drizzle.eq(schema.contactMessages.email, addr("kontakt")));
  });
});
