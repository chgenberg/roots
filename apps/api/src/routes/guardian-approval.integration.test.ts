/**
 * INTEGRATIONSTEST — barnens säljarkonton (beslut 13 dec 2026). En säljare
 * under 18 år syns inte och tar inte emot beställningar förrän
 * vårdnadshavaren har godkänt via länken i sitt mejl. Nekar vårdnadshavaren
 * stängs kontot. En förening som Roots inte har godkänt får inte få oss att
 * mejla; frågan till vårdnadshavaren går då vid godkännandet.
 *
 * Mejl är stubbat; testet läser vad som skulle ha skickats.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("vårdnadshavarens godkännande (integration)", () => {
  let fx: SalesFixture;
  let email: typeof import("../lib/email");
  let redis: typeof import("../lib/redis")["redis"];
  let hashGuardianToken: typeof import("../lib/guardian-approval")["hashGuardianToken"];
  const sent: Array<{ to: string; subject: string; html: string }> = [];
  const createdUsers: string[] = [];
  const unapproved = { org: "", campaign: "", team: "", leader: "", inviteToken: "" };
  const password = "ett-tillrackligt-langt-losenord-1";
  const year = new Date().getFullYear();
  let seq = 0;

  const addr = (label: string) => `e2e-ga-${label}-${fx.run}@roots-test.local`;

  async function register(opts: {
    inviteToken?: string;
    label: string;
    birthYear: number;
    displayName?: string;
    guardianName?: string;
    guardianEmail?: string;
    ownEmail?: string;
  }) {
    seq += 1;
    const res = await fx.json("/v1/auth/register/seller", "POST", {
      inviteToken: opts.inviteToken ?? `e2e-invite-${fx.run}`.slice(0, 32),
      email: opts.ownEmail ?? addr(opts.label),
      password,
      displayName: opts.displayName ?? `Maja${seq} Lindqvist`,
      birthYear: opts.birthYear,
      guardianName: opts.guardianName,
      guardianEmail: opts.guardianEmail,
    });
    const userId = (res.body.user as { userId?: string } | undefined)?.userId;
    if (userId) createdUsers.push(userId);
    return { ...res, userId: userId ?? "", shopSlug: res.body.shopSlug as string };
  }

  function tokenFrom(to: string): string {
    const mail = [...sent].reverse().find((m) => m.to === to && m.html.includes("/godkann/"));
    const match = mail?.html.match(/\/godkann\/([A-Za-z0-9_-]+)/);
    if (!match) throw new Error(`inget godkännandemejl till ${to}`);
    return match[1]!;
  }

  async function waitForMailTo(to: string) {
    await vi.waitFor(() => expect(sent.some((m) => m.to === to)).toBe(true), {
      timeout: 3000,
    });
  }

  async function userRow(id: string) {
    const [row] = await fx.db
      .select()
      .from(fx.schema.users)
      .where(fx.eq(fx.schema.users.id, id))
      .limit(1);
    return row!;
  }

  async function approvals(userId: string) {
    return fx.db
      .select()
      .from(fx.schema.guardianApprovals)
      .where(fx.eq(fx.schema.guardianApprovals.userId, userId));
  }

  const decide = (token: string, decision: string) =>
    fx.json(`/v1/auth/guardian-approval/${token}`, "POST", { decision });

  async function view(token: string) {
    const res = await fx.request(`/v1/auth/guardian-approval/${token}`);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  async function getJson(path: string, cookie?: string) {
    const res = await fx.request(path, { headers: cookie ? { cookie } : {} });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  }

  beforeAll(async () => {
    const { createSalesFixture } = await import("./__fixtures__/sales-fixture");
    fx = await createSalesFixture({ label: "guardian" });
    email = await import("../lib/email");
    redis = (await import("../lib/redis")).redis;
    ({ hashGuardianToken } = await import("../lib/guardian-approval"));

    // En förening som Roots ännu inte har godkänt, med ett lag och en länk.
    const [org] = await fx.db
      .insert(fx.schema.organizations)
      .values({ name: `E2E Ej godkänd ${fx.run}`, type: "association", verified: false })
      .returning();
    unapproved.org = org!.id;
    const [leader] = await fx.db
      .insert(fx.schema.users)
      .values({
        email: `e2e-ga-ledare-${fx.run}@roots-test.local`,
        passwordHash: "not-used-in-this-test",
        role: "TEAM_LEADER",
        orgId: org!.id,
        contactName: "Ej Godkänd Ledare",
      })
      .returning();
    unapproved.leader = leader!.id;
    const today = new Date().toISOString().slice(0, 10);
    const [campaign] = await fx.db
      .insert(fx.schema.campaigns)
      .values({
        orgId: org!.id,
        name: `E2E Ej godkänd kampanj ${fx.run}`,
        slug: `e2e-ga-kampanj-${fx.run}`,
        status: "DRAFT",
        startDate: today,
        endDate: today,
        deliveryType: "BULK",
        marginPercent: 35,
      })
      .returning();
    unapproved.campaign = campaign!.id;
    unapproved.inviteToken = `e2e-ga-ej-${fx.run}`.slice(0, 32);
    const [team] = await fx.db
      .insert(fx.schema.teams)
      .values({
        orgId: org!.id,
        campaignId: campaign!.id,
        leaderId: leader!.id,
        name: `E2E Ej godkänt lag ${fx.run}`,
        inviteToken: unapproved.inviteToken,
      })
      .returning();
    unapproved.team = team!.id;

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
    const { sellers, users, teams, campaigns, organizations } = fx.schema;
    for (const id of createdUsers) {
      await redis.del(`rl:guardian-approval-resend:${id}`);
    }
    if (createdUsers.length > 0) {
      await fx.db.delete(sellers).where(inArray(sellers.userId, createdUsers));
      await fx.db.delete(users).where(inArray(users.id, createdUsers));
    }
    await fx.db.delete(teams).where(eq(teams.id, unapproved.team));
    await fx.db.delete(campaigns).where(eq(campaigns.id, unapproved.campaign));
    await fx.db.delete(users).where(eq(users.id, unapproved.leader));
    await fx.db.delete(organizations).where(eq(organizations.id, unapproved.org));
    await fx.cleanup();
  });

  it("under 18: kontot väntar, vårdnadshavaren får länken och butiken visar inget om barnet", async () => {
    const guardianEmail = addr("vh-a");
    const reg = await register({
      label: "barn-a",
      birthYear: year - 13,
      displayName: "Maja Lindqvist",
      guardianName: "Anna Lindqvist",
      guardianEmail,
    });
    expect(reg.status).toBe(200);
    expect(reg.body.guardianApproval).toBe("PENDING");

    const user = await userRow(reg.userId);
    expect(user.guardianName).toBe("Anna Lindqvist");
    expect(user.guardianEmail).toBe(guardianEmail);
    expect(user.guardianConsentAt).toBeNull();
    expect(user.guardianConsentIp).toBeNull();
    expect(user.guardianConsentVersion).toBeNull();

    await waitForMailTo(guardianEmail);
    await waitForMailTo(addr("barn-a"));
    const mail = sent.find((m) => m.to === guardianEmail)!;
    expect(mail.html).toContain("Godkänn eller neka");
    expect(mail.html).toContain("35 %");
    expect(mail.html).toContain("Roots Schampoo");
    expect(mail.html).toContain("Maja L.");
    expect(mail.html).not.toMatch(/swish|kontant/i);
    const token = tokenFrom(guardianEmail);
    const rows = await approvals(reg.userId);
    expect(rows).toHaveLength(1);
    // Länken sparas aldrig, bara dess hash.
    expect(rows[0]!.tokenHash).toBe(hashGuardianToken(token));
    expect(rows[0]!.sentAt).not.toBeNull();
    const validMs = rows[0]!.expiresAt!.getTime() - rows[0]!.sentAt!.getTime();
    expect(validMs).toBe(14 * 24 * 60 * 60 * 1000);

    const shop = await getJson(`/v1/shop/by-slug/${reg.shopSlug}`);
    expect(shop.status).toBe(200);
    expect(shop.body).toEqual({
      guardianApprovalPending: true,
      acceptsOrders: false,
      reason: "GUARDIAN_APPROVAL_PENDING",
      teamName: expect.stringContaining("E2E Lag"),
      associationName: expect.stringContaining("E2E Förening"),
    });
    expect(JSON.stringify(shop.body)).not.toMatch(/Maja|Lindqvist/);

    const order = await fx.json("/v1/checkout/create", "POST", {
      sellerSlug: reg.shopSlug,
      customerName: "Testkund",
      customerEmail: `e2e-ga-kund-${fx.run}@roots-test.local`,
      deliveryType: "BULK",
      items: [{ productId: fx.ids.productA, qty: 1 }],
      acceptTerms: true,
    });
    expect(order.status).toBe(403);
    expect(typeof order.body.error).toBe("string");

    const { cookie } = await fx.asUser(reg.userId);
    const mine = await getJson("/v1/dashboard/seller/guardian-approval", cookie);
    expect(mine.status).toBe(200);
    expect(mine.body).toMatchObject({
      status: "PENDING",
      guardianName: "Anna Lindqvist",
      guardianEmailMasked: `e***@roots-test.local`,
      waitingForOrgApproval: false,
    });
    expect(mine.body.lastSentAt).toEqual(expect.any(String));

    const { cookie: leader } = await fx.asUser(fx.ids.leaderUser);
    const team = await getJson(`/v1/dashboard/team/${fx.ids.team}`, leader);
    expect(team.status).toBe(200);
    const list = team.body.sellers as Array<{ shopSlug: string; guardianApproval: string }>;
    expect(list.find((s) => s.shopSlug === reg.shopSlug)?.guardianApproval).toBe("PENDING");
    expect(list.find((s) => s.shopSlug === fx.shopSlug)?.guardianApproval).toBe("NOT_REQUIRED");
    expect(JSON.stringify(team.body)).not.toContain(guardianEmail);

    const page = await view(token);
    expect(page.status).toBe(200);
    expect(page.body).toMatchObject({
      status: "PENDING",
      sellerName: "Maja Lindqvist",
      birthYear: year - 13,
      teamName: expect.stringContaining("E2E Lag"),
      associationName: expect.stringContaining("E2E Förening"),
      guardianName: "Anna Lindqvist",
    });
    expect(page.body.expiresAt).toEqual(expect.any(String));

    // Godkänn: butiken öppnar och svaret går inte att ändra.
    const approved = await decide(token, "APPROVE");
    expect(approved).toEqual({ status: 200, body: { status: "APPROVED" } });
    const after = await userRow(reg.userId);
    expect(after.guardianConsentAt).not.toBeNull();
    expect(after.guardianConsentVersion).toBe("2026-12-13");
    expect(after.guardianConsentIp).toEqual(expect.any(String));

    expect((await view(token)).body.status).toBe("APPROVED");
    expect(await decide(token, "DECLINE")).toEqual({
      status: 409,
      body: { error: "alreadyDecided", status: "APPROVED" },
    });

    const open = await getJson(`/v1/shop/by-slug/${reg.shopSlug}`);
    expect(open.status).toBe(200);
    expect((open.body.seller as { displayName: string }).displayName).toBe("Maja L.");
    expect(open.body.guardianApprovalPending).toBeUndefined();

    expect((await getJson("/v1/dashboard/seller/guardian-approval", cookie)).body.status).toBe(
      "APPROVED"
    );
    const teamAfter = await getJson(`/v1/dashboard/team/${fx.ids.team}`, leader);
    expect(
      (teamAfter.body.sellers as Array<{ shopSlug: string; guardianApproval: string }>).find(
        (s) => s.shopSlug === reg.shopSlug
      )?.guardianApproval
    ).toBe("APPROVED");

    const audit = await fx.db
      .select({ action: fx.schema.auditLogs.action })
      .from(fx.schema.auditLogs)
      .where(fx.eq(fx.schema.auditLogs.entityId, reg.userId));
    expect(audit.map((a) => a.action)).toContain("guardian.approved");
  });

  it("nekar vårdnadshavaren stängs butiken, sessionerna och kontot, och raderingen rensar allt", async () => {
    const guardianEmail = addr("vh-b");
    const reg = await register({
      label: "barn-b",
      birthYear: year - 12,
      guardianName: "Bo Berg",
      guardianEmail,
    });
    expect(reg.status).toBe(200);
    await waitForMailTo(guardianEmail);
    const token = tokenFrom(guardianEmail);

    const { cookie } = await fx.asUser(reg.userId);
    expect((await getJson("/v1/dashboard/seller/guardian-approval", cookie)).status).toBe(200);
    // Tvåfaktor ska också bort vid raderingen.
    await fx.db
      .update(fx.schema.users)
      .set({ mfaEnabledAt: new Date(), mfaBackupCodes: "[]" })
      .where(fx.eq(fx.schema.users.id, reg.userId));

    expect(await decide(token, "DECLINE")).toEqual({ status: 200, body: { status: "DECLINED" } });

    const [seller] = await fx.db
      .select({ status: fx.schema.sellers.status })
      .from(fx.schema.sellers)
      .where(fx.eq(fx.schema.sellers.userId, reg.userId));
    expect(seller!.status).toBe("INACTIVE");
    const user = await userRow(reg.userId);
    expect(user.scheduledDeletionAt!.getTime()).toBeLessThanOrEqual(Date.now());
    expect(user.guardianConsentAt).toBeNull();
    expect((await getJson("/v1/dashboard/seller/guardian-approval", cookie)).status).toBe(401);
    expect((await getJson(`/v1/shop/by-slug/${reg.shopSlug}`)).status).toBe(404);
    // Laget får inget mer om barnet.
    const { cookie: leaderCookie } = await fx.asUser(fx.ids.leaderUser);
    const teamView = await getJson(`/v1/dashboard/team/${fx.ids.team}`, leaderCookie);
    expect(teamView.status).toBe(200);
    expect(JSON.stringify(teamView.body)).not.toContain(reg.shopSlug);
    expect(await decide(token, "APPROVE")).toEqual({
      status: 409,
      body: { error: "alreadyDecided", status: "DECLINED" },
    });

    // Barnet kan inte ångra vårdnadshavarens nej, och kommer inte in igen
    // medan rensningsjobbet ännu inte har kört.
    const { cookie: again } = await fx.asUser(reg.userId);
    const cancel = await fx.json("/v1/auth/cancel-deletion", "POST", {}, again);
    expect(cancel.status).toBe(409);
    const relogin = await fx.json("/v1/auth/login", "POST", { email: addr("barn-b"), password });
    expect(relogin.status).toBe(401);

    const { purgeDueDeletions } = await import("../lib/deletion-purge");
    await purgeDueDeletions();
    const purged = await userRow(reg.userId);
    expect(purged.deletedAt).not.toBeNull();
    expect(purged.guardianName).toBeNull();
    expect(purged.guardianEmail).toBeNull();
    expect(purged.guardianConsentIp).toBeNull();
    expect(purged.guardianConsentVersion).toBeNull();
    expect(purged.mfaEnabledAt).toBeNull();
    expect(purged.mfaBackupCodes).toBeNull();
    expect(await approvals(reg.userId)).toHaveLength(0);
    expect((await view(token)).status).toBe(404);
    // Namnet försvinner också ur säljarraden som lagets lista och butiken läser.
    const [anonymized] = await fx.db
      .select()
      .from(fx.schema.sellers)
      .where(fx.eq(fx.schema.sellers.userId, reg.userId));
    expect(anonymized).toMatchObject({
      displayName: "Borttagen säljare",
      publicAlias: null,
      personalMessage: null,
      status: "INACTIVE",
    });
    expect(anonymized!.shopSlug).toMatch(/^borttagen-/);
    expect(JSON.stringify(anonymized)).not.toContain("Lindqvist");
    const teamAfterPurge = await getJson(`/v1/dashboard/team/${fx.ids.team}`, leaderCookie);
    expect(JSON.stringify(teamAfterPurge.body)).not.toContain("Borttagen säljare");
  });

  it("en ersatt eller utgången länk går inte att använda, en okänd ger 404", async () => {
    const guardianEmail = addr("vh-c");
    const reg = await register({
      label: "barn-c",
      birthYear: year - 15,
      guardianName: "Cecilia Ek",
      guardianEmail,
    });
    await waitForMailTo(guardianEmail);
    const first = tokenFrom(guardianEmail);
    sent.length = 0;

    const { cookie } = await fx.asUser(reg.userId);
    const resend = await fx.json("/v1/dashboard/seller/guardian-approval/resend", "POST", {}, cookie);
    expect(resend).toEqual({ status: 200, body: { ok: true, sent: true } });
    const second = tokenFrom(guardianEmail);
    expect(second).not.toBe(first);

    const old = await view(first);
    expect(old.body.status).toBe("SUPERSEDED");
    // En gammal länk kan ligga hos fel mottagare: bara läget, inget om barnet.
    expect(old.body).toMatchObject({ sellerName: "", birthYear: null, teamName: null, guardianName: "" });
    expect(await decide(first, "APPROVE")).toEqual({ status: 410, body: { error: "superseded" } });

    await fx.db
      .update(fx.schema.guardianApprovals)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(fx.eq(fx.schema.guardianApprovals.tokenHash, hashGuardianToken(second)));
    expect((await view(second)).body.status).toBe("EXPIRED");
    expect(await decide(second, "APPROVE")).toEqual({ status: 410, body: { error: "expired" } });
    // Säljarens egen sida säger att länken gått ut, tills en ny har skickats.
    const mine = async () =>
      (await getJson("/v1/dashboard/seller/guardian-approval", cookie)).body.linkExpired;
    expect(await mine()).toBe(true);
    expect((await userRow(reg.userId)).guardianConsentAt).toBeNull();

    expect(await view("x".repeat(43))).toEqual({ status: 404, body: { error: "notFound" } });
    expect(await decide("x".repeat(43), "APPROVE")).toEqual({
      status: 404,
      body: { error: "notFound" },
    });
    expect((await decide(second, "MAYBE")).status).toBe(400);

    // En rad vars mejl aldrig gick finns inte för den som har länken.
    const unsentToken = `unsent-${fx.run}-${"y".repeat(30)}`;
    await fx.db.insert(fx.schema.guardianApprovals).values({
      userId: reg.userId,
      guardianName: "Cecilia Ek",
      guardianEmail,
      tokenHash: hashGuardianToken(unsentToken),
    });
    expect((await view(unsentToken)).status).toBe(404);
    expect((await decide(unsentToken, "APPROVE")).status).toBe(404);
  });

  it("en äldre länk visar vårdnadshavarens svar, inte att det finns en nyare", async () => {
    const guardianEmail = addr("vh-g");
    const reg = await register({
      label: "barn-g",
      birthYear: year - 11,
      displayName: "Gustav Holm",
      guardianName: "Greta Holm",
      guardianEmail,
    });
    await waitForMailTo(guardianEmail);
    const first = tokenFrom(guardianEmail);
    sent.length = 0;
    const { cookie } = await fx.asUser(reg.userId);
    await fx.json("/v1/dashboard/seller/guardian-approval/resend", "POST", {}, cookie);
    const second = tokenFrom(guardianEmail);

    expect((await decide(second, "APPROVE")).status).toBe(200);
    const old = await view(first);
    expect(old.body).toMatchObject({ status: "APPROVED", sellerName: "Gustav", birthYear: null });
  });

  it("skicka igen rättar namn och adress, har ett tak och gäller bara den som väntar", async () => {
    const reg = await register({
      label: "barn-d",
      birthYear: year - 14,
      guardianName: "Dora Felstavad",
      guardianEmail: addr("vh-fel"),
    });
    await waitForMailTo(addr("vh-fel"));
    const { cookie } = await fx.asUser(reg.userId);
    const resend = (body: Record<string, unknown>) =>
      fx.json("/v1/dashboard/seller/guardian-approval/resend", "POST", body, cookie);

    const bad = await resend({ guardianEmail: "inte-en-adress" });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("enterGuardianEmail");
    expect((await resend({ guardianName: "D" })).body.code).toBe("enterGuardianName");

    const fixed = await resend({ guardianName: "Dora Rättad", guardianEmail: addr("vh-ratt") });
    expect(fixed).toEqual({ status: 200, body: { ok: true, sent: true } });
    await waitForMailTo(addr("vh-ratt"));
    const user = await userRow(reg.userId);
    expect(user.guardianName).toBe("Dora Rättad");
    expect(user.guardianEmail).toBe(addr("vh-ratt"));
    const rows = await approvals(reg.userId);
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.supersededAt === null)).toHaveLength(1);

    expect((await resend({})).status).toBe(200);
    expect((await resend({})).status).toBe(200);
    expect((await resend({ guardianEmail: addr("vh-ratt") })).status).toBe(200);
    expect(await resend({})).toEqual({ status: 429, body: { error: "tooManyRequests" } });
    // Slut på omskick för i dag, men en felskriven adress går ändå att rätta.
    expect((await resend({ guardianEmail: addr("vh-ratt2") })).status).toBe(200);
    expect((await userRow(reg.userId)).guardianEmail).toBe(addr("vh-ratt2"));
    expect((await resend({ guardianEmail: addr("vh-ratt3") })).status).toBe(200);
    expect(await resend({ guardianEmail: addr("vh-ratt4") })).toEqual({
      status: 429,
      body: { error: "tooManyAddressChanges" },
    });
    expect((await userRow(reg.userId)).guardianEmail).toBe(addr("vh-ratt3"));

    // Den som inte väntar på någon vårdnadshavare har inget att skicka.
    const { cookie: adult } = await fx.asUser(fx.ids.sellerUser);
    expect(
      await fx.json("/v1/dashboard/seller/guardian-approval/resend", "POST", {}, adult)
    ).toEqual({ status: 409, body: { error: "notPending" } });
    expect((await getJson("/v1/dashboard/seller/guardian-approval", adult)).body).toEqual({
      status: "NOT_REQUIRED",
      guardianName: null,
      guardianEmailMasked: null,
      lastSentAt: null,
      linkExpired: false,
      waitingForOrgApproval: false,
    });
  });

  it("en förening som inte är godkänd får inte mejla; godkännandet skickar frågan en gång", async () => {
    const guardianEmail = addr("vh-e");
    const child = await register({
      inviteToken: unapproved.inviteToken,
      label: "barn-e",
      birthYear: year - 11,
      guardianName: "Eva Ström",
      guardianEmail,
    });
    expect(child.status).toBe(200);
    expect(child.body.guardianApproval).toBe("PENDING");
    const adult = await register({
      inviteToken: unapproved.inviteToken,
      label: "vuxen-e",
      birthYear: year - 30,
    });
    expect(adult.status).toBe(200);

    await new Promise((r) => setTimeout(r, 500));
    expect(sent).toHaveLength(0);
    const [row] = await approvals(child.userId);
    expect(row!.sentAt).toBeNull();

    const { cookie } = await fx.asUser(child.userId);
    expect((await getJson("/v1/dashboard/seller/guardian-approval", cookie)).body).toMatchObject({
      status: "PENDING",
      lastSentAt: null,
      waitingForOrgApproval: true,
    });
    // Skicka igen går inte heller ut medan föreningen väntar.
    expect(
      await fx.json("/v1/dashboard/seller/guardian-approval/resend", "POST", {}, cookie)
    ).toEqual({ status: 200, body: { ok: true, sent: false } });
    expect(sent).toHaveLength(0);

    await fx.db
      .update(fx.schema.organizations)
      .set({ verified: true, verifiedAt: new Date() })
      .where(fx.eq(fx.schema.organizations.id, unapproved.org));
    const { onOrgApproved } = await import("../lib/org-onboarding");
    const effects = await onOrgApproved(unapproved.org, { notifyAssociation: false });
    expect(effects.guardianRequestsSent).toBe(1);
    expect(sent.filter((m) => m.to === guardianEmail)).toHaveLength(1);
    const token = tokenFrom(guardianEmail);
    expect((await view(token)).body.status).toBe("PENDING");

    const again = await onOrgApproved(unapproved.org, { notifyAssociation: false });
    expect(again.guardianRequestsSent).toBe(0);
    expect(sent.filter((m) => m.to === guardianEmail)).toHaveLength(1);
  });

  it("vuxen säljare registreras som förut, och barnets adress får vara vårdnadshavarens", async () => {
    const adult = await register({ label: "vuxen-f", birthYear: year - 25, displayName: "Fia Holm" });
    expect(adult.status).toBe(200);
    expect(adult.body.guardianApproval).toBe("NOT_REQUIRED");
    await waitForMailTo(addr("vuxen-f"));
    expect(sent.some((m) => m.html.includes("/godkann/"))).toBe(false);
    expect(await approvals(adult.userId)).toHaveLength(0);
    const shop = await getJson(`/v1/shop/by-slug/${adult.shopSlug}`);
    expect((shop.body.seller as { displayName: string }).displayName).toBe("Fia H.");

    const shared = addr("familj-g");
    const child = await register({
      label: "barn-g",
      ownEmail: shared,
      birthYear: year - 8,
      guardianName: "Gun Familj",
      guardianEmail: shared,
    });
    expect(child.status).toBe(200);
    expect(child.body.guardianApproval).toBe("PENDING");

    const missing = await register({ label: "barn-h", birthYear: year - 10 });
    expect(missing.status).toBe(400);
    expect(missing.body.code).toBe("enterGuardianName");
    expect(missing.body.requiresGuardianConsent).toBe(true);
  });

  it("lagledaren kan inte längre lägga till eller importera säljare med lösenord", async () => {
    const { cookie } = await fx.asUser(fx.ids.leaderUser);
    const add = await fx.json(
      `/v1/dashboard/team/${fx.ids.team}/sellers`,
      "POST",
      { displayName: "Ny Säljare", email: addr("tillagd"), password },
      cookie
    );
    expect(add).toEqual({ status: 410, body: { error: "sellersJoinViaInviteLink" } });
    const imported = await fx.json(
      `/v1/dashboard/team/${fx.ids.team}/sellers/import`,
      "POST",
      { rows: [{ displayName: "Ny Säljare", email: addr("importerad") }] },
      cookie
    );
    expect(imported).toEqual({ status: 410, body: { error: "sellersJoinViaInviteLink" } });
    const { cookie: internal } = await fx.asUser(fx.ids.internalUser);
    expect(
      (await fx.json(`/v1/dashboard/team/${fx.ids.team}/sellers`, "POST", {}, internal)).status
    ).toBe(410);
    const created = await fx.db
      .select({ id: fx.schema.users.id })
      .from(fx.schema.users)
      .where(fx.inArray(fx.schema.users.email, [addr("tillagd"), addr("importerad")]));
    expect(created).toHaveLength(0);
  });
});
