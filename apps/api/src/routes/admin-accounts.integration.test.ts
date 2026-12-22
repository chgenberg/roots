/**
 * INTEGRATIONSTEST — personliga adminkonton.
 *
 * Det första kontot skapas med skriptet, kollegor bjuds in från portalen.
 * Ingen av dem får ett lösenord av oss: de väljer det via en engångslänk och
 * når ingenting i portalen förrän tvåfaktor är påslagen. Demokontot kan
 * varken bjuda in eller se listan, och det sista aktiva adminkontot går inte
 * att stänga av.
 *
 * Mejl är stubbat; testet läser länken ur det som skulle ha skickats.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import * as OTPAuth from "otpauth";

const HAS_DB = Boolean(process.env.DATABASE_URL);

const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, outputLen: 32, parallelism: 1 };
const PASSWORD = "Ett-langt-testlosen-1";
const HOUR_MS = 60 * 60 * 1000;

type Json = Record<string, any>;

describe.skipIf(!HAS_DB)("personliga adminkonton (integration)", () => {
  let db: typeof import("@roots/db")["db"];
  let schema: typeof import("@roots/db/schema");
  let app: typeof import("../app")["app"];
  let drizzle: typeof import("drizzle-orm");
  let email: typeof import("../lib/email");
  let session: typeof import("../lib/session");
  let accounts: typeof import("../lib/admin-accounts");
  let tokens: typeof import("../lib/password-reset-tokens");
  let command: typeof import("../scripts/create-admin-command");

  const run = randomUUID().slice(0, 8);
  // Egen publik adress per anrop (198.18.0.0/15 är reserverat för mätningar),
  // så att spärrarna per adress inte delas mellan anrop eller testfiler.
  const ip = () =>
    `198.${18 + Math.floor(Math.random() * 2)}.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;
  const addr = (label: string, domain = "roots-test.local") => `e2e-adm-${label}-${run}@${domain}`;

  const emails = {
    owner: addr("agare"),
    colleague: addr("kollega"),
    association: addr("forening"),
    demo: addr("demo", "demo.se"),
    script: addr("skript"),
    scriptRelink: addr("skript-lank"),
    invited: addr("inbjuden"),
    manual: addr("manuell"),
  };
  const ids = { owner: "", colleague: "", association: "", demo: "" };
  const cookies = { owner: "", colleague: "", association: "", demo: "" };
  const sent: Array<{ to: string; subject: string; html: string }> = [];
  let mailMode: "sent" | "mocked" = "sent";

  async function call(
    method: "GET" | "POST",
    path: string,
    opts: { body?: unknown; cookie?: string; ip?: string } = {}
  ): Promise<{ status: number; body: Json; cookie: string | null }> {
    const headers: Record<string, string> = { "x-forwarded-for": opts.ip ?? ip() };
    if (opts.cookie) headers.cookie = opts.cookie;
    if (method === "POST") {
      const csrf = await app.request("/v1/csrf-token");
      headers["x-csrf-token"] = ((await csrf.json()) as { token: string }).token;
      headers["content-type"] = "application/json";
    }
    const res = await app.request(path, {
      method,
      headers,
      ...(method === "POST" ? { body: JSON.stringify(opts.body ?? {}) } : {}),
    });
    const setCookie = res.headers.get("set-cookie");
    return {
      status: res.status,
      body: (await res.json().catch(() => ({}))) as Json,
      cookie: setCookie?.match(/rootsSessionId=[^;]+/)?.[0] ?? null,
    };
  }

  async function userByEmail(address: string) {
    const [row] = await db
      .select()
      .from(schema.users)
      .where(drizzle.eq(schema.users.email, address))
      .limit(1);
    return row;
  }

  async function auditActions(entityId: string): Promise<string[]> {
    const rows = await db
      .select({ action: schema.auditLogs.action })
      .from(schema.auditLogs)
      .where(drizzle.eq(schema.auditLogs.entityId, entityId));
    return rows.map((r) => r.action);
  }

  const tokenOf = (link: string) => new URL(link).searchParams.get("token") ?? "";
  const linkIn = (text: string) =>
    text.match(/https?:\/\/[^\s"<]+\/aterstall-losenord\?token=[^\s"<]+/)?.[0] ?? "";

  function redeem(token: string, newPassword = PASSWORD) {
    return call("POST", "/v1/auth/reset-password", { body: { token, newPassword } });
  }

  function totp(secret: string): string {
    return new OTPAuth.TOTP({
      issuer: "Roots",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secret),
    }).generate();
  }

  async function sessionFor(userId: string): Promise<string> {
    const id = await session.createSession({
      userId,
      // getSession läser om roll och orgId från databasen.
      role: "SELLER",
      orgId: null,
      createdAt: Date.now(),
    });
    return `rootsSessionId=${id}`;
  }

  /** Stänger av eller slår på ett konto direkt i databasen, förbi API:t. */
  async function setDisabled(userId: string, disabled: boolean) {
    await db
      .update(schema.users)
      .set({ deletedAt: disabled ? new Date() : null })
      .where(drizzle.eq(schema.users.id, userId));
    session.invalidateUserAuthSync(userId);
  }

  // Tvåfaktor är frivilligt som standard. De flesta testerna här gäller
  // läget där MFA_REQUIRED_ROLES slår på kravet; standardläget har ett eget
  // block sist i filen.
  const ORIGINAL_MFA_ROLES = process.env.MFA_REQUIRED_ROLES;

  beforeAll(async () => {
    process.env.MFA_REQUIRED_ROLES = "INTERNAL_ADMIN,SALES_ADMIN";
    ({ db } = await import("@roots/db"));
    schema = await import("@roots/db/schema");
    ({ app } = await import("../app"));
    drizzle = await import("drizzle-orm");
    email = await import("../lib/email");
    session = await import("../lib/session");
    accounts = await import("../lib/admin-accounts");
    tokens = await import("../lib/password-reset-tokens");
    command = await import("../scripts/create-admin-command");
    const { connectRedis } = await import("../lib/redis");
    await connectRedis().catch(() => {});

    const passwordHash = await hash(PASSWORD, ARGON2_OPTIONS);
    const created = await db
      .insert(schema.users)
      .values([
        {
          email: emails.owner,
          passwordHash,
          role: "INTERNAL_ADMIN",
          contactName: "Anna <Admin>",
          mfaEnabledAt: new Date(),
        },
        {
          email: emails.colleague,
          passwordHash,
          role: "INTERNAL_ADMIN",
          contactName: "Kalle Kollega",
          mfaEnabledAt: new Date(),
        },
        {
          email: emails.association,
          passwordHash,
          role: "ASSOCIATION_ADMIN",
          contactName: "Fia Förening",
        },
        {
          // Demoadress med tvåfaktor satt: det är demomärkningen som ska
          // stoppa kontot, inte att tvåfaktor saknas.
          email: emails.demo,
          passwordHash,
          role: "INTERNAL_ADMIN",
          contactName: "Demo Admin",
          mfaEnabledAt: new Date(),
        },
      ])
      .returning();
    ids.owner = created[0].id;
    ids.colleague = created[1].id;
    ids.association = created[2].id;
    ids.demo = created[3].id;
    cookies.owner = await sessionFor(ids.owner);
    cookies.colleague = await sessionFor(ids.colleague);
    cookies.association = await sessionFor(ids.association);
    cookies.demo = await sessionFor(ids.demo);

    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        sent.push({ to: msg.to, subject: msg.subject, html: msg.html });
        return mailMode === "sent"
          ? { success: true, id: `test-${sent.length}` }
          : { success: true, mocked: true };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
  });

  afterEach(() => {
    sent.length = 0;
    mailMode = "sent";
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (ORIGINAL_MFA_ROLES === undefined) delete process.env.MFA_REQUIRED_ROLES;
    else process.env.MFA_REQUIRED_ROLES = ORIGINAL_MFA_ROLES;
    if (!HAS_DB || !db) return;
    const mine = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(drizzle.like(schema.users.email, `e2e-adm-%-${run}@%`));
    const userIds = mine.map((u) => u.id);
    if (userIds.length === 0) return;
    await db
      .delete(schema.auditLogs)
      .where(
        drizzle.or(
          drizzle.inArray(schema.auditLogs.userId, userIds),
          drizzle.inArray(schema.auditLogs.entityId, userIds)
        )
      );
    await db.delete(schema.users).where(drizzle.inArray(schema.users.id, userIds));
  });

  // ── Skriptet för det första kontot ─────────────────────────────────────

  describe("skriptet för det första kontot", () => {
    let firstLink = "";

    it("ändrar ingenting utan --apply", async () => {
      const result = await command.runCreateAdminCommand([
        "--email",
        emails.script,
        "--name",
        "Stina Skript",
      ]);
      expect(result.exitCode).toBe(0);
      expect(result.lines.join("\n")).toMatch(/Torrkörning/);
      expect(result.lines.join("\n")).not.toMatch(/token=/);
      expect(await userByEmail(emails.script)).toBeUndefined();
    });

    it("skapar en intern admin utan lösenord och skriver ut en engångslänk", async () => {
      const result = await command.runCreateAdminCommand([
        "--email",
        `  ${emails.script.toUpperCase()} `,
        "--name",
        "Stina   Skript",
        "--apply",
      ]);
      expect(result.exitCode).toBe(0);

      const user = await userByEmail(emails.script);
      expect(user).toMatchObject({
        role: "INTERNAL_ADMIN",
        contactName: "Stina Skript",
        orgId: null,
        mfaEnabledAt: null,
        mfaSecret: null,
        deletedAt: null,
      });
      // Platshållare, inte en hash: inget lösenord kan stämma mot den.
      expect(user.passwordHash).toMatch(/^invite-pending-\d+-/);

      const output = result.lines.join("\n");
      firstLink = linkIn(output);
      expect(firstLink).not.toBe("");
      expect(output).not.toContain(user.passwordHash);
      expect(output).not.toMatch(/\$argon2/);

      // Länken gäller en timme.
      const expires = Number(tokenOf(firstLink).split(".")[1]) * 1000;
      expect(expires).toBeGreaterThan(Date.now() + 0.9 * HOUR_MS);
      expect(expires).toBeLessThan(Date.now() + 1.1 * HOUR_MS);

      expect(await auditActions(user.id)).toContain("admin.account.created_by_script");

      const login = await call("POST", "/v1/auth/login", {
        body: { email: emails.script, password: PASSWORD },
      });
      expect(login.status).toBe(401);
      expect(login.cookie).toBeNull();
    });

    it("vägrar skriva över ett konto som redan finns", async () => {
      const before = await userByEmail(emails.script);
      const again = await command.runCreateAdminCommand([
        "--email",
        emails.script,
        "--name",
        "Någon Annan",
        "--apply",
      ]);
      expect(again.exitCode).toBe(1);
      expect(again.lines.join("\n")).not.toMatch(/token=/);
      expect(await userByEmail(emails.script)).toEqual(before);

      // Gäller alla konton, inte bara adminkonton.
      const other = await command.runCreateAdminCommand([
        "--email",
        emails.association,
        "--name",
        "Fia Förening",
        "--apply",
      ]);
      expect(other.exitCode).toBe(1);
      expect((await userByEmail(emails.association)).role).toBe("ASSOCIATION_ADMIN");
    });

    it("vägrar demoadresser, och en databas på annan maskin utan API:ts hemlighet", async () => {
      const demo = await command.runCreateAdminCommand([
        "--email",
        addr("skript-demo", "demo-if.se"),
        "--name",
        "Demo Person",
        "--apply",
      ]);
      expect(demo.exitCode).toBe(1);
      expect(await userByEmail(addr("skript-demo", "demo-if.se"))).toBeUndefined();

      const remote = await command.runCreateAdminCommand(
        ["--email", addr("skript-fjarr"), "--name", "Fjärr Person", "--apply"],
        { DATABASE_URL: "postgres://user:hemligt@db.example.com:5432/roots" }
      );
      expect(remote.exitCode).toBe(2);
      expect(remote.lines.join("\n")).not.toContain("hemligt");
      expect(await userByEmail(addr("skript-fjarr"))).toBeUndefined();
    });

    it("länken sätter lösenordet med Argon2id och fungerar bara en gång", async () => {
      const ok = await redeem(tokenOf(firstLink));
      expect(ok.status).toBe(200);

      const user = await userByEmail(emails.script);
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      expect(await verify(user.passwordHash, PASSWORD)).toBe(true);

      const second = await redeem(tokenOf(firstLink), "Ett-helt-annat-losen-2");
      expect(second.status).toBe(400);
      expect(await verify((await userByEmail(emails.script)).passwordHash, PASSWORD)).toBe(true);
    });

    it("--ny-lank ger en ny länk till ett konto som inte valt lösenord, och den gamla slutar gälla", async () => {
      const created = await command.runCreateAdminCommand([
        "--email",
        emails.scriptRelink,
        "--name",
        "Lena Länk",
        "--apply",
      ]);
      const oldLink = linkIn(created.lines.join("\n"));

      const relinked = await command.runCreateAdminCommand([
        "--email",
        emails.scriptRelink,
        "--ny-lank",
        "--apply",
      ]);
      expect(relinked.exitCode).toBe(0);
      const newLink = linkIn(relinked.lines.join("\n"));
      expect(newLink).not.toBe("");
      expect(newLink).not.toBe(oldLink);

      expect((await redeem(tokenOf(oldLink))).status).toBe(400);
      expect((await redeem(tokenOf(newLink))).status).toBe(200);

      // Ett konto med lösenord får aldrig en ny länk av skriptet.
      const before = await userByEmail(emails.scriptRelink);
      const active = await command.runCreateAdminCommand([
        "--email",
        emails.scriptRelink,
        "--ny-lank",
        "--apply",
      ]);
      expect(active.exitCode).toBe(1);
      expect(await userByEmail(emails.scriptRelink)).toEqual(before);
    });
  });

  // ── Tvåfaktor vid första inloggningen ──────────────────────────────────

  describe("ny admin utan tvåfaktor", () => {
    let cookie = "";

    it("loggar in men når inga adminvägar", async () => {
      const login = await call("POST", "/v1/auth/login", {
        body: { email: emails.script, password: PASSWORD },
      });
      expect(login.status).toBe(200);
      expect(login.body.mfaEnrollmentRequired).toBe(true);
      cookie = login.cookie ?? "";
      expect(cookie).not.toBe("");

      for (const path of [
        "/v1/admin/today",
        "/v1/admin/accounts",
        "/v1/admin/audit-log",
        "/v1/admin/settings/shipping",
        "/v1/admin/warehouse/orders",
        "/v1/payouts",
        "/v1/portal/dashboard",
        "/trpc/campaigns.list",
        "/trpc/auth.me,campaigns.list",
      ]) {
        const res = await call("GET", path, { cookie });
        expect(res.status, path).toBe(403);
        expect(res.body.mfaEnrollmentRequired, path).toBe(true);
      }

      const invite = await call("POST", "/v1/admin/accounts/invite", {
        cookie,
        body: { email: addr("ska-inte-finnas"), name: "Ska Inte Finnas" },
      });
      expect(invite.status).toBe(403);
      expect(await userByEmail(addr("ska-inte-finnas"))).toBeUndefined();

      // Det enda som är öppet är det som behövs för att komma vidare.
      const me = await call("GET", "/v1/auth/me", { cookie });
      expect(me.body.user).toMatchObject({
        email: emails.script,
        role: "INTERNAL_ADMIN",
        mfaEnrollmentRequired: true,
      });
      const mfa = await call("GET", "/v1/auth/mfa", { cookie });
      expect(mfa.body).toMatchObject({ enabled: false, required: true });
    });

    it("kommer in först när tvåfaktor är påslagen, och får återställningskoder", async () => {
      const setup = await call("POST", "/v1/auth/mfa/setup", {
        cookie,
        body: { password: PASSWORD },
      });
      expect(setup.status).toBe(200);
      expect(typeof setup.body.secret).toBe("string");

      // Skannad men inte bekräftad: fortfarande stängt.
      expect((await call("GET", "/v1/admin/accounts", { cookie })).status).toBe(403);

      const enable = await call("POST", "/v1/auth/mfa/enable", {
        cookie,
        body: { code: totp(setup.body.secret) },
      });
      expect(enable.status).toBe(200);
      expect(enable.body.backupCodes).toHaveLength(8);

      const list = await call("GET", "/v1/admin/accounts", { cookie });
      expect(list.status).toBe(200);
      const self = (list.body.accounts as Json[]).find((a) => a.email === emails.script);
      expect(self).toMatchObject({ status: "active", mfaEnabled: true, isSelf: true });
      expect((await call("GET", "/v1/admin/settings/shipping", { cookie })).status).toBe(200);
      expect((await call("GET", "/v1/auth/me", { cookie })).body.user.mfaEnrollmentRequired).toBe(false);

      // Nästa inloggning kräver koden: lösenordet ensamt ger ingen session.
      const next = await call("POST", "/v1/auth/login", {
        body: { email: emails.script, password: PASSWORD },
      });
      expect(next.body.mfaRequired).toBe(true);
      expect(next.cookie).toBeNull();
    });
  });

  // ── Bjud in en kollega från portalen ───────────────────────────────────

  describe("inbjudan från portalen", () => {
    let invitedId = "";
    let inviteLink = "";

    it("släpper bara in en intern admin med tvåfaktor som inte är demokonto", async () => {
      const body = { email: addr("nekad"), name: "Nekad Person" };

      expect((await call("GET", "/v1/admin/accounts")).status).toBe(401);
      expect((await call("POST", "/v1/admin/accounts/invite", { body })).status).toBe(401);

      for (const cookie of [cookies.association, cookies.demo]) {
        expect((await call("GET", "/v1/admin/accounts", { cookie })).status).toBe(403);
        expect((await call("POST", "/v1/admin/accounts/invite", { cookie, body })).status).toBe(403);
        expect(
          (await call("POST", `/v1/admin/accounts/${ids.colleague}/disable`, { cookie })).status
        ).toBe(403);
        expect(
          (await call("POST", `/v1/admin/accounts/${ids.colleague}/invite`, { cookie })).status
        ).toBe(403);
      }

      expect(await userByEmail(addr("nekad"))).toBeUndefined();
      expect((await userByEmail(emails.colleague)).deletedAt).toBeNull();
      expect(sent).toHaveLength(0);
    });

    it("skapar kontot utan lösenord och mejlar en länk som gäller i 48 timmar", async () => {
      const res = await call("POST", "/v1/admin/accounts/invite", {
        cookie: cookies.owner,
        body: { email: ` ${emails.invited.toUpperCase()} `, name: "Ines <i>Inbjuden</i>" },
      });
      expect(res.status).toBe(201);
      expect(res.body.emailSent).toBe(true);
      // Länken lämnar bara huset i mejlet när mejlet gick iväg.
      expect(res.body.inviteUrl).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toMatch(/invite-pending|passwordHash/);
      expect(res.body.account).toMatchObject({
        email: emails.invited,
        status: "invited",
        mfaEnabled: false,
        isDemo: false,
        isSelf: false,
      });
      invitedId = res.body.account.id;

      const user = await userByEmail(emails.invited);
      expect(user).toMatchObject({ role: "INTERNAL_ADMIN", orgId: null, mfaEnabledAt: null });
      expect(user.passwordHash).toMatch(/^invite-pending-\d+-/);

      expect(sent).toHaveLength(1);
      expect(sent[0].to).toBe(emails.invited);
      expect(sent[0].subject).toBe("Du är inbjuden som admin hos Roots");
      // Namn som användare skrivit in tvättas i mejlet.
      expect(sent[0].html).toContain("Anna &lt;Admin&gt;");
      expect(sent[0].html).not.toContain("<Admin>");
      inviteLink = linkIn(sent[0].html);
      expect(inviteLink).not.toBe("");

      const expires = Number(tokenOf(inviteLink).split(".")[1]) * 1000;
      expect(expires).toBeGreaterThan(Date.now() + 47.9 * HOUR_MS);
      expect(expires).toBeLessThan(Date.now() + 48.1 * HOUR_MS);
      expect(new Date(res.body.account.inviteExpiresAt).getTime()).toBeGreaterThan(
        Date.now() + 47.9 * HOUR_MS
      );

      await vi.waitFor(async () => {
        const [audit] = await db
          .select()
          .from(schema.auditLogs)
          .where(drizzle.eq(schema.auditLogs.entityId, invitedId));
        expect(audit).toMatchObject({ action: "admin.account.invited", userId: ids.owner });
        expect(audit.meta).toMatchObject({ email: emails.invited, emailSent: true });
      });

      const list = await call("GET", "/v1/admin/accounts", { cookie: cookies.owner });
      const row = (list.body.accounts as Json[]).find((a) => a.id === invitedId);
      expect(row).toMatchObject({ status: "invited", mfaEnabled: false });
      expect(JSON.stringify(list.body)).not.toMatch(/invite-pending|\$argon2/);
    });

    it("skriver inte över befintliga konton och tar inte emot vilka adresser som helst", async () => {
      const invite = (body: unknown) =>
        call("POST", "/v1/admin/accounts/invite", { cookie: cookies.owner, body });

      const before = await userByEmail(emails.invited);
      expect((await invite({ email: emails.invited, name: "Igen" })).status).toBe(409);
      expect(await userByEmail(emails.invited)).toEqual(before);

      expect((await invite({ email: emails.association, name: "Fia" })).status).toBe(409);
      expect((await userByEmail(emails.association)).role).toBe("ASSOCIATION_ADMIN");

      expect((await invite({ email: addr("ny", "demo.se"), name: "Demo" })).status).toBe(400);
      expect((await invite({ email: "inte-en-adress", name: "Namn" })).status).toBe(400);
      expect((await invite({ email: addr("utan-namn"), name: "  " })).status).toBe(400);
      expect(await userByEmail(addr("ny", "demo.se"))).toBeUndefined();
      expect(await userByEmail(addr("utan-namn"))).toBeUndefined();
      expect(sent).toHaveLength(0);
    });

    it("avvisar fel token", async () => {
      const token = tokenOf(inviteLink);
      const [userId, expires, signature] = token.split(".");
      const flipped = signature.slice(0, -1) + (signature.endsWith("0") ? "1" : "0");

      expect((await redeem(`${userId}.${expires}.${flipped}`)).status).toBe(400);
      // Samma signatur med längre giltighet.
      expect((await redeem(`${userId}.${Number(expires) + 3600}.${signature}`)).status).toBe(400);
      // En annan användares id med den här signaturen.
      expect((await redeem(`${ids.owner}.${expires}.${signature}`)).status).toBe(400);
      expect((await redeem("inte-en-token")).status).toBe(400);
      expect((await redeem("")).status).toBe(400);

      expect((await userByEmail(emails.invited)).passwordHash).toMatch(/^invite-pending-/);
      expect(await verify((await userByEmail(emails.owner)).passwordHash, PASSWORD)).toBe(true);
    });

    it("länken slutar gälla efter 48 timmar", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + 48 * HOUR_MS + 60_000);
      const late = await redeem(tokenOf(inviteLink));
      vi.useRealTimers();

      expect(late.status).toBe(400);
      expect((await userByEmail(emails.invited)).passwordHash).toMatch(/^invite-pending-/);

      // En korrekt signerad men utgången länk avvisas också.
      const user = await userByEmail(emails.invited);
      const expired = tokens.issuePasswordResetToken(user.id, user.passwordHash, -60);
      expect((await redeem(expired)).status).toBe(400);
    });

    it("ny inbjudan gör den gamla länken ogiltig", async () => {
      const res = await call("POST", `/v1/admin/accounts/${invitedId}/invite`, {
        cookie: cookies.owner,
      });
      expect(res.status).toBe(200);
      expect(res.body.account.status).toBe("invited");
      expect(sent).toHaveLength(1);
      const newLink = linkIn(sent[0].html);
      expect(newLink).not.toBe(inviteLink);

      expect((await redeem(tokenOf(inviteLink))).status).toBe(400);
      expect((await userByEmail(emails.invited)).passwordHash).toMatch(/^invite-pending-/);
      inviteLink = newLink;

      await vi.waitFor(async () => {
        expect(await auditActions(invitedId)).toContain("admin.account.invite_resent");
      });
    });

    it("länken löses in en gång, sedan gäller lösenordet och tvåfaktorkravet", async () => {
      const first = await redeem(tokenOf(inviteLink));
      expect(first.status).toBe(200);
      const user = await userByEmail(emails.invited);
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);

      const again = await redeem(tokenOf(inviteLink), "Nagon-annans-losen-3");
      expect(again.status).toBe(400);
      expect(await verify((await userByEmail(emails.invited)).passwordHash, PASSWORD)).toBe(true);

      const login = await call("POST", "/v1/auth/login", {
        body: { email: emails.invited, password: PASSWORD },
      });
      expect(login.status).toBe(200);
      expect(login.body.mfaEnrollmentRequired).toBe(true);
      expect((await call("GET", "/v1/admin/accounts", { cookie: login.cookie ?? "" })).status).toBe(403);

      const list = await call("GET", "/v1/admin/accounts", { cookie: cookies.owner });
      const row = (list.body.accounts as Json[]).find((a) => a.id === invitedId);
      expect(row).toMatchObject({ status: "active", mfaEnabled: false, inviteExpiresAt: null });

      // Ett aktivt konto får ingen ny inbjudan.
      const resend = await call("POST", `/v1/admin/accounts/${invitedId}/invite`, {
        cookie: cookies.owner,
      });
      expect(resend.status).toBe(409);
      expect(await verify((await userByEmail(emails.invited)).passwordHash, PASSWORD)).toBe(true);
    });

    it("ger länken till den som bjöd in när mejlet inte gick iväg", async () => {
      mailMode = "mocked";
      const res = await call("POST", "/v1/admin/accounts/invite", {
        cookie: cookies.owner,
        body: { email: emails.manual, name: "Mona Manuell" },
      });
      expect(res.status).toBe(201);
      expect(res.body.emailSent).toBe(false);
      const manualLink = res.body.inviteUrl as string;
      expect(linkIn(manualLink)).toBe(manualLink);

      // En ny inbjudan lämnar aldrig ut länken, bara den första: annars kunde
      // den som bjuder in ta över ett konto som redan har använts.
      mailMode = "mocked";
      const resend = await call("POST", `/v1/admin/accounts/${res.body.account.id}/invite`, {
        cookie: cookies.owner,
      });
      expect(resend.status).toBe(200);
      expect(resend.body.emailSent).toBe(false);
      expect(JSON.stringify(resend.body)).not.toMatch(/token=|inviteUrl/);
      expect((await redeem(tokenOf(manualLink))).status).toBe(400);
    });

    it("två samtidiga inlösen av samma länk ger ett lösenord, inte två", async () => {
      const invite = await accounts.createInternalAdminInvite({
        email: addr("samtidig"),
        name: "Sam Tidig",
        ttlSeconds: 600,
      });
      const token = tokenOf(invite.inviteUrl);
      const results = await Promise.all([
        redeem(token, "Forsta-losenordet-11"),
        redeem(token, "Andra-losenordet-222"),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
      const winner = results[0].status === 200 ? "Forsta-losenordet-11" : "Andra-losenordet-222";
      expect(await verify((await userByEmail(addr("samtidig"))).passwordHash, winner)).toBe(true);
    });
  });

  // ── Stänga av ──────────────────────────────────────────────────────────

  describe("stänga av ett adminkonto", () => {
    const disable = (targetId: string, cookie = cookies.owner) =>
      call("POST", `/v1/admin/accounts/${targetId}/disable`, { cookie });

    it("går inte på sitt eget konto, på demokontot eller på något som inte är ett adminkonto", async () => {
      expect((await disable(ids.owner)).status).toBe(400);
      expect((await disable(ids.demo)).status).toBe(403);
      expect((await disable(ids.association)).status).toBe(404);
      expect((await disable(randomUUID())).status).toBe(404);
      expect((await disable("inte-ett-id")).status).toBe(404);

      for (const address of [emails.owner, emails.demo, emails.association]) {
        expect((await userByEmail(address)).deletedAt).toBeNull();
      }
    });

    it("stänger kontot direkt: sessionen dör och varken inloggning eller ny länk fungerar", async () => {
      expect((await call("GET", "/v1/admin/accounts", { cookie: cookies.colleague })).status).toBe(200);

      const res = await disable(ids.colleague);
      expect(res.status).toBe(200);
      expect(res.body.account).toMatchObject({ id: ids.colleague, status: "disabled" });

      expect((await call("GET", "/v1/admin/accounts", { cookie: cookies.colleague })).status).toBe(401);
      expect((await call("GET", "/v1/auth/me", { cookie: cookies.colleague })).body.user).toBeNull();

      const login = await call("POST", "/v1/auth/login", {
        body: { email: emails.colleague, password: PASSWORD },
      });
      expect(login.status).toBe(401);

      const forgot = await call("POST", "/v1/auth/forgot-password", {
        body: { email: emails.colleague },
      });
      expect(forgot.status).toBe(200);
      const user = await userByEmail(emails.colleague);
      const selfServed = tokens.issuePasswordResetToken(user.id, user.passwordHash);
      expect((await redeem(selfServed)).status).toBe(400);
      expect(sent.filter((m) => m.to === emails.colleague)).toHaveLength(0);

      // Uppgifterna ligger kvar: avstängt är inte raderat.
      expect(user).toMatchObject({ email: emails.colleague, contactName: "Kalle Kollega" });
      await vi.waitFor(async () => {
        const [audit] = await db
          .select()
          .from(schema.auditLogs)
          .where(drizzle.eq(schema.auditLogs.entityId, ids.colleague));
        expect(audit).toMatchObject({ action: "admin.account.disabled", userId: ids.owner });
      });

      // En gång till ändrar ingenting och ger inget fel.
      expect((await disable(ids.colleague)).status).toBe(200);
    });

    it("den som stänger av måste själv vara ett aktivt adminkonto när ändringen görs", async () => {
      // Kollegan är avstängd men anropet hann förbi kontrollen av sessionen.
      const target = await userByEmail(emails.script);
      expect(target.deletedAt).toBeNull();
      for (const actorId of [ids.colleague, ids.association, ids.demo, randomUUID()]) {
        await expect(
          accounts.disableInternalAdmin({ actorId, targetId: target.id })
        ).rejects.toMatchObject({ code: "actor_not_active" });
      }
      expect((await userByEmail(emails.script)).deletedAt).toBeNull();
    });

    it("ett avstängt konto slås på igen som inbjudet, med nytt lösenord och ny tvåfaktor", async () => {
      // Har personen själv begärt radering slås kontot inte på igen.
      await db
        .update(schema.users)
        .set({ scheduledDeletionAt: new Date(Date.now() + 24 * HOUR_MS) })
        .where(drizzle.eq(schema.users.id, ids.colleague));
      const refused = await call("POST", `/v1/admin/accounts/${ids.colleague}/invite`, {
        cookie: cookies.owner,
      });
      expect(refused.status).toBe(409);
      expect((await userByEmail(emails.colleague)).deletedAt).not.toBeNull();
      expect(sent).toHaveLength(0);
      await db
        .update(schema.users)
        .set({ scheduledDeletionAt: null })
        .where(drizzle.eq(schema.users.id, ids.colleague));

      // En session som blivit kvar från tiden före avstängningen.
      const staleCookie = await sessionFor(ids.colleague);

      const res = await call("POST", `/v1/admin/accounts/${ids.colleague}/invite`, {
        cookie: cookies.owner,
      });
      expect(res.status).toBe(200);
      expect(res.body.account).toMatchObject({ status: "invited", mfaEnabled: false });
      expect(res.body.inviteUrl).toBeUndefined();
      expect((await call("GET", "/v1/auth/me", { cookie: staleCookie })).body.user).toBeNull();

      const user = await userByEmail(emails.colleague);
      expect(user).toMatchObject({ deletedAt: null, mfaEnabledAt: null, mfaSecret: null });
      expect(user.passwordHash).toMatch(/^invite-pending-/);
      expect(sent.map((m) => m.to)).toEqual([emails.colleague]);

      // Det gamla lösenordet och den gamla sessionen kommer inte tillbaka.
      const login = await call("POST", "/v1/auth/login", {
        body: { email: emails.colleague, password: PASSWORD },
      });
      expect(login.status).toBe(401);
      expect((await call("GET", "/v1/admin/accounts", { cookie: cookies.colleague })).status).not.toBe(200);

      await vi.waitFor(async () => {
        expect(await auditActions(ids.colleague)).toContain("admin.account.reenabled");
      });
    });

    it("det sista aktiva adminkontot går inte att stänga av", async () => {
      // Kollegan får tillbaka lösenord och tvåfaktor direkt i databasen.
      await db
        .update(schema.users)
        .set({ passwordHash: await hash(PASSWORD, ARGON2_OPTIONS), mfaEnabledAt: new Date() })
        .where(drizzle.eq(schema.users.id, ids.colleague));

      // Bara ägaren och kollegan ska kunna sköta portalen under testet. Andra
      // testfilers adminkonton har ingen riktig hash och räknas därför inte.
      const able = await db
        .select({ id: schema.users.id, email: schema.users.email })
        .from(schema.users)
        .where(
          drizzle.and(
            drizzle.eq(schema.users.role, "INTERNAL_ADMIN"),
            drizzle.isNull(schema.users.deletedAt),
            drizzle.isNotNull(schema.users.mfaEnabledAt),
            drizzle.like(schema.users.passwordHash, "$argon2%")
          )
        );
      for (const account of able) {
        if (account.id === ids.owner || account.id === ids.colleague) continue;
        if (session.isDemoEmail(account.email)) continue;
        if (!account.email.includes(`-${run}@`)) {
          throw new Error(
            "Testdatabasen har ett aktivt adminkonto som inte hör till testet. Regeln om sista kontot går inte att pröva."
          );
        }
        await setDisabled(account.id, true);
      }

      // Två admins stänger av varandra i samma ögonblick: bara en lyckas.
      const race = await Promise.allSettled([
        accounts.disableInternalAdmin({ actorId: ids.owner, targetId: ids.colleague }),
        accounts.disableInternalAdmin({ actorId: ids.colleague, targetId: ids.owner }),
      ]);
      expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const refused = race.find((r) => r.status === "rejected") as PromiseRejectedResult;
      expect(refused.reason).toBeInstanceOf(accounts.AdminAccountError);
      expect(refused.reason.code).toBe("last_admin");

      const owner = await userByEmail(emails.owner);
      const colleague = await userByEmail(emails.colleague);
      expect([owner.deletedAt, colleague.deletedAt].filter((d) => d === null)).toHaveLength(1);

      // Nu finns ett enda aktivt konto. Det går inte att stänga av, vem som än frågar.
      const last = owner.deletedAt ? colleague : owner;
      const other = owner.deletedAt ? owner : colleague;
      await expect(
        accounts.disableInternalAdmin({ actorId: other.id, targetId: last.id })
      ).rejects.toMatchObject({ code: "last_admin" });
      await expect(
        accounts.disableInternalAdmin({ actorId: last.id, targetId: last.id })
      ).rejects.toMatchObject({ code: "cannot_disable_self" });
      session.invalidateUserAuthSync(last.id);
      const viaApi = await disable(last.id, await sessionFor(last.id));
      expect(viaApi.status).toBe(400);
      expect((await userByEmail(last.email)).deletedAt).toBeNull();

      // Ett konto som väntar på sin egen radering räknas inte heller.
      await db
        .update(schema.users)
        .set({ deletedAt: null, scheduledDeletionAt: new Date(Date.now() + 86_400_000) })
        .where(drizzle.eq(schema.users.id, last.id));
      await db
        .update(schema.users)
        .set({ deletedAt: null })
        .where(drizzle.eq(schema.users.id, other.id));
      await expect(
        accounts.disableInternalAdmin({ actorId: last.id, targetId: other.id })
      ).rejects.toMatchObject({ code: "last_admin" });
      await db
        .update(schema.users)
        .set({ scheduledDeletionAt: null })
        .where(drizzle.eq(schema.users.id, last.id));

      // Ett inbjudet konto eller ett utan tvåfaktor räknas inte som aktivt.
      await db
        .update(schema.users)
        .set({ deletedAt: null, mfaEnabledAt: null })
        .where(drizzle.eq(schema.users.id, other.id));
      await expect(
        accounts.disableInternalAdmin({ actorId: other.id, targetId: last.id })
      ).rejects.toMatchObject({ code: "last_admin" });
      expect((await userByEmail(last.email)).deletedAt).toBeNull();
    });
  });

  // ── Stänga demokontona ─────────────────────────────────────────────────

  describe("demokontonas lösenord", () => {
    it("går inte att byta via Glömt lösenord, vare sig med mejl eller med en giltig länk", async () => {
      const before = await userByEmail(emails.demo);
      const forgot = await call("POST", "/v1/auth/forgot-password", {
        body: { email: emails.demo },
      });
      expect(forgot.status).toBe(200);

      const token = tokens.issuePasswordResetToken(before.id, before.passwordHash);
      expect((await redeem(token, "Ett-kapat-demolosen-9")).status).toBe(400);
      expect((await userByEmail(emails.demo)).passwordHash).toBe(before.passwordHash);

      // Jämförelse: ett vanligt konto får sitt mejl. Utskicket väntas inte in av svaret.
      await call("POST", "/v1/auth/forgot-password", { body: { email: emails.association } });
      await vi.waitFor(() => {
        expect(sent.map((m) => m.to)).toContain(emails.association);
      });
      expect(sent.map((m) => m.to)).not.toContain(emails.demo);
    });
  });

  describe("demokonton när de är avstängda i produktion", () => {
    it("flaggan avgör bara i produktion, och kräver eget lösenord", () => {
      const on = session.demoAccountsEnabled;
      expect(on({ NODE_ENV: "development" })).toBe(true);
      expect(on({ NODE_ENV: "test", ROOTS_ENABLE_DEMO_ACCOUNTS: "false" })).toBe(true);
      expect(on({ NODE_ENV: "production" })).toBe(false);
      expect(on({ NODE_ENV: "production", ROOTS_ENABLE_DEMO_ACCOUNTS: "false" })).toBe(false);
      expect(on({ NODE_ENV: "production", ROOTS_ENABLE_DEMO_ACCOUNTS: "true" })).toBe(false);
      expect(
        on({ NODE_ENV: "production", ROOTS_ENABLE_DEMO_ACCOUNTS: "true", ROOTS_DEMO_PASSWORD: "kort" })
      ).toBe(false);
      expect(
        on({
          NODE_ENV: "production",
          ROOTS_ENABLE_DEMO_ACCOUNTS: "true",
          ROOTS_DEMO_PASSWORD: "ett-langt-demolosen",
        })
      ).toBe(true);
    });

    it("seedade demokonton kan inte logga in och deras sessioner slutar gälla", async () => {
      const association = await userByEmail(emails.association);
      const realCookie = await sessionFor(association.id);
      const memoryDemo = `rootsSessionId=${await session.createSession({
        userId: randomUUID(),
        role: "CLUB_ADMIN",
        orgId: null,
        createdAt: Date.now(),
        demoProfile: { email: "klubb@demo.se", name: "Anna", orgName: "Demo" },
      })}`;

      // Påslagna (som i dag): demokontot loggar in och sessionen gäller.
      const login = await call("POST", "/v1/auth/login", {
        body: { email: emails.demo, password: PASSWORD },
      });
      expect(login.status).toBe(200);
      const demoCookie = login.cookie ?? "";
      expect((await call("GET", "/v1/auth/me", { cookie: demoCookie })).body.user?.email).toBe(emails.demo);
      expect((await call("GET", "/v1/auth/me", { cookie: memoryDemo })).body.user?.email).toBe("klubb@demo.se");

      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("ROOTS_ENABLE_DEMO_ACCOUNTS", "false");

      expect((await call("GET", "/v1/auth/me", { cookie: demoCookie })).body.user).toBeNull();
      expect((await call("GET", "/v1/auth/me", { cookie: memoryDemo })).body.user).toBeNull();
      expect((await call("GET", "/v1/admin/today", { cookie: demoCookie })).status).toBe(401);
      const blocked = await call("POST", "/v1/auth/login", {
        body: { email: emails.demo, password: PASSWORD },
      });
      expect(blocked.status).toBe(401);
      expect(blocked.cookie).toBeNull();

      // Vanliga konton påverkas inte.
      expect((await call("GET", "/v1/auth/me", { cookie: realCookie })).body.user?.email).toBe(
        emails.association
      );

      vi.unstubAllEnvs();
      expect((await call("GET", "/v1/auth/me", { cookie: demoCookie })).body.user?.email).toBe(emails.demo);
    });
  });

  describe("lösenordet ur seed-skriptet", () => {
    it("loggar in lokalt men aldrig i produktion, inte heller med mellanslag runt", async () => {
      const PUBLISHED = "Demo1234!";
      const before = await userByEmail(emails.demo);
      const own = await userByEmail(emails.association);
      await db
        .update(schema.users)
        .set({ passwordHash: await hash(PUBLISHED) })
        .where(drizzle.eq(schema.users.id, before.id));
      const login = (email: string, pw: string) =>
        call("POST", "/v1/auth/login", { body: { email, password: pw } });

      try {
        expect((await login(emails.demo, PUBLISHED)).status).toBe(200);

        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("ROOTS_ENABLE_DEMO_ACCOUNTS", "true");
        vi.stubEnv("ROOTS_DEMO_PASSWORD", "ett-langt-demolosen");
        for (const pw of [PUBLISHED, ` ${PUBLISHED} `]) {
          const refused = await login(emails.demo, pw);
          expect(refused.status).toBe(401);
          expect(refused.cookie).toBeNull();
        }
        // Ett eget lösenord fungerar som vanligt.
        expect((await login(own.email, PASSWORD)).status).toBe(200);
        vi.unstubAllEnvs();
      } finally {
        await db
          .update(schema.users)
          .set({ passwordHash: before.passwordHash })
          .where(drizzle.eq(schema.users.id, before.id));
      }
    });
  });

  // ── Standardläget: tvåfaktor är frivilligt ─────────────────────────────

  describe("utan MFA_REQUIRED_ROLES (standard)", () => {
    beforeAll(() => {
      delete process.env.MFA_REQUIRED_ROLES;
    });
    afterAll(() => {
      process.env.MFA_REQUIRED_ROLES = "INTERNAL_ADMIN,SALES_ADMIN";
    });

    it("en admin med bara e-post och lösenord når adminvägarna och kan bjuda in", async () => {
      const address = addr("utan-tvafaktor");
      await db.insert(schema.users).values({
        email: address,
        passwordHash: await hash(PASSWORD, ARGON2_OPTIONS),
        role: "INTERNAL_ADMIN",
        contactName: "Utan Tvåfaktor",
      });

      const login = await call("POST", "/v1/auth/login", { body: { email: address, password: PASSWORD } });
      expect(login.status).toBe(200);
      expect(login.body.mfaRequired).toBeFalsy();
      expect(login.body.mfaEnrollmentRequired).toBe(false);
      const cookie = login.cookie ?? "";
      expect(cookie).not.toBe("");

      for (const path of ["/v1/admin/today", "/v1/admin/accounts", "/v1/admin/settings/shipping", "/v1/payouts"]) {
        expect((await call("GET", path, { cookie })).status, path).toBe(200);
      }
      expect((await call("GET", "/v1/auth/mfa", { cookie })).body).toMatchObject({
        enabled: false,
        required: false,
      });

      const invite = await call("POST", "/v1/admin/accounts/invite", {
        cookie,
        body: { email: addr("inbjuden-utan"), name: "Ida Inbjuden" },
      });
      expect(invite.status).toBe(201);
    });

    it("demokontot kommer fortfarande inte åt pengaytorna", async () => {
      const res = await call("POST", "/v1/admin/accounts/invite", {
        cookie: cookies.demo,
        body: { email: addr("fran-demo"), name: "Fran Demo" },
      });
      expect(res.status).toBe(403);
    });
  });
});
