/**
 * INTEGRATIONSTEST — föreningens bankuppgifter och låset efter godkännandet.
 *
 * Föreningens admin lägger in vart andelen ska betalas. Före godkännandet
 * kan uppgifterna rättas; när föreningen är godkänd och uppgifterna är
 * sparade är de låsta, liksom organisationsnumret. Bara intern admin med
 * eget konto kan ändra dem sedan, med skäl och spår i audit-loggen utan
 * numret i klartext. Andra roller, och demokontot, får aldrig se numren.
 *
 * Mejl är stubbat. Inga riktiga konton rörs.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

const BANKGIRO = "5050-1055";
const BANKGIRO_DIGITS = "50501055";
const PLUSGIRO_DIGITS = "41582";
const ACCOUNT_DIGITS = "9876543210";
const ORG_NUMBER = "559355-7126";
const OTHER_ORG_NUMBER = "802003-1236";

describe.skipIf(!HAS_DB)("bankuppgifter: validering, lås och behörighet (integration)", () => {
  let fx: SalesFixture;
  let internal: { cookie: string };
  let demoInternal: { cookie: string };
  let association: { cookie: string };
  let leader: { cookie: string };
  let seller: { cookie: string };
  let demoUserId = "";

  const get = async (path: string, cookie: string) => {
    const res = await fx.request(path, { headers: cookie ? { cookie } : {} });
    return {
      status: res.status,
      text: await res.clone().text(),
      body: (await res.json().catch(() => ({}))) as Record<string, unknown>,
    };
  };
  const save = (body: unknown, cookie = association.cookie) =>
    fx.json("/v1/association/payout-details", "PUT", body, cookie);
  const adminSave = (body: unknown, cookie = internal.cookie) =>
    fx.json(`/v1/admin/organizations/${fx.ids.org}/payout-details`, "PUT", body, cookie);

  async function storedDetails() {
    const [row] = await fx.db
      .select()
      .from(fx.schema.organizationPayoutDetails)
      .where(fx.eq(fx.schema.organizationPayoutDetails.orgId, fx.ids.org));
    return row ?? null;
  }

  /** Audit-loggen skrivs utan att svaret väntar på den. */
  async function auditRows(action: string, atLeast = 1) {
    for (let i = 0; i < 40; i += 1) {
      const rows = await fx.db
        .select()
        .from(fx.schema.auditLogs)
        .where(fx.eq(fx.schema.auditLogs.entityId, fx.ids.org));
      const hits = rows.filter((r) => r.action === action);
      if (hits.length >= atLeast) return hits;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return [];
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "bank" });
    const email = await import("../lib/email");
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async () => ({ success: true, id: "test" }),
    } as unknown as ReturnType<typeof email.getEmailSender>);

    // Föreningen börjar som nyregistrerad: inte godkänd, utan organisationsnummer.
    await fx.db
      .update(fx.schema.organizations)
      .set({ verified: false, orgNumber: null })
      .where(fx.eq(fx.schema.organizations.id, fx.ids.org));

    // Det seedade demokontot känns igen på adressen (lib/session.ts).
    const [demo] = await fx.db
      .insert(fx.schema.users)
      .values({
        email: `e2e-bank-${fx.run}@demo.se`,
        passwordHash: "not-used-in-this-test",
        role: "INTERNAL_ADMIN",
        orgId: null,
        contactName: "Demoadmin",
        mfaEnabledAt: new Date(),
      })
      .returning();
    demoUserId = demo.id;

    internal = await fx.asUser(fx.ids.internalUser);
    demoInternal = await fx.asUser(demoUserId);
    association = await fx.asUser(fx.ids.associationUser);
    leader = await fx.asUser(fx.ids.leaderUser);
    seller = await fx.asUser(fx.ids.sellerUser);
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (!HAS_DB || !fx) return;
    await fx.db
      .delete(fx.schema.auditLogs)
      .where(fx.eq(fx.schema.auditLogs.entityId, fx.ids.org));
    await fx.db.delete(fx.schema.users).where(fx.eq(fx.schema.users.id, demoUserId));
    await fx.cleanup();
  });

  it("bara föreningens admin når föreningens bankuppgifter", async () => {
    const body = { method: "BANKGIRO", number: BANKGIRO, accountHolder: "E2E Förening" };
    expect((await get("/v1/association/payout-details", "")).status).toBe(401);
    expect((await save(body, "")).status).toBe(401);
    for (const cookie of [leader.cookie, seller.cookie, internal.cookie]) {
      expect((await get("/v1/association/payout-details", cookie)).status).toBe(403);
      expect((await save(body, cookie)).status).toBe(403);
    }
    expect(await storedDetails()).toBeNull();

    const empty = await get("/v1/association/payout-details", association.cookie);
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ payoutDetails: null, approved: false, locked: false });
  });

  it("avvisar nummer som inte stämmer, med ett begripligt besked", async () => {
    const cases: Array<[Record<string, unknown>, RegExp]> = [
      [{ method: "BANKGIRO", number: "5050-1056", accountHolder: "E2E" }, /Bankgironumret/],
      [{ method: "BANKGIRO", number: "12345", accountHolder: "E2E" }, /Bankgironumret/],
      [{ method: "PLUSGIRO", number: "41583", accountHolder: "E2E" }, /Plusgironumret/],
      [
        { method: "BANK_ACCOUNT", clearingNumber: "123", number: "1234567", accountHolder: "E2E" },
        /Clearingnumret/,
      ],
      [
        { method: "BANK_ACCOUNT", clearingNumber: "5001", number: "12", accountHolder: "E2E" },
        /Kontonumret/,
      ],
      [{ method: "BANKGIRO", number: BANKGIRO, accountHolder: "" }, /kontohavare/],
      [{ method: "IBAN", number: BANKGIRO, accountHolder: "E2E" }, /bankgiro, plusgiro eller bankkonto/],
    ];
    for (const [body, message] of cases) {
      const res = await save(body);
      expect(res.status).toBe(400);
      expect(String(res.body.error)).toMatch(message);
    }
    expect(await storedDetails()).toBeNull();
  });

  it("före godkännandet kan föreningen spara och rätta sina uppgifter", async () => {
    const first = await save({ method: "PLUSGIRO", number: "4158-2", accountHolder: "E2E Förening" });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ok: true, locked: false, approved: false });
    expect(first.body.payoutDetails).toMatchObject({
      method: "PLUSGIRO",
      accountNumber: PLUSGIRO_DIGITS,
      formatted: "4158-2",
    });

    const corrected = await save({
      method: "BANKGIRO",
      number: BANKGIRO,
      accountHolder: "E2E  Förening\n",
    });
    expect(corrected.status).toBe(200);
    expect(await storedDetails()).toMatchObject({
      method: "BANKGIRO",
      accountNumber: BANKGIRO_DIGITS,
      clearingNumber: null,
      accountHolder: "E2E Förening",
    });

    const view = await get("/v1/association/payout-details", association.cookie);
    expect(view.body).toMatchObject({ locked: false });
    expect(view.body.payoutDetails).toMatchObject({ formatted: BANKGIRO });
  });

  it("före godkännandet kan föreningen också byta organisationsnummer", async () => {
    const first = await fx.json(
      "/v1/association/org",
      "PATCH",
      { orgNumber: OTHER_ORG_NUMBER },
      association.cookie
    );
    expect(first.status).toBe(200);
    const second = await fx.json(
      "/v1/association/org",
      "PATCH",
      { orgNumber: ORG_NUMBER },
      association.cookie
    );
    expect(second.status).toBe(200);
    expect(second.body.orgNumberLocked).toBe(false);
  });

  it("när föreningen är godkänd är bankuppgifter och organisationsnummer låsta", async () => {
    const approve = await fx.json(
      `/v1/admin/organizations/${fx.ids.org}/approve`,
      "POST",
      {},
      internal.cookie
    );
    expect(approve.status).toBe(200);

    const view = await get("/v1/association/payout-details", association.cookie);
    expect(view.body).toMatchObject({ approved: true, locked: true });
    // Föreningen ser fortfarande sina uppgifter.
    expect(view.body.payoutDetails).toMatchObject({ formatted: BANKGIRO });

    const change = await save({
      method: "BANK_ACCOUNT",
      clearingNumber: "5001",
      number: ACCOUNT_DIGITS,
      accountHolder: "Någon annan",
    });
    expect(change.status).toBe(409);
    expect(String(change.body.error)).toMatch(/låsta/);
    expect(String(change.body.error)).toMatch(/hej@roots\.nu/);
    expect(await storedDetails()).toMatchObject({
      method: "BANKGIRO",
      accountNumber: BANKGIRO_DIGITS,
      accountHolder: "E2E Förening",
    });

    const org = await get("/v1/association/org", association.cookie);
    expect(org.body.orgNumberLocked).toBe(true);
    const orgChange = await fx.json(
      "/v1/association/org",
      "PATCH",
      { orgNumber: OTHER_ORG_NUMBER, municipality: "Kungsbacka" },
      association.cookie
    );
    expect(orgChange.status).toBe(409);
    expect(String(orgChange.body.error)).toMatch(/låst/);
    const [stored] = await fx.db
      .select()
      .from(fx.schema.organizations)
      .where(fx.eq(fx.schema.organizations.id, fx.ids.org));
    expect(stored.orgNumber).toBe(ORG_NUMBER);
    // Hela ändringen stoppades, inte bara numret.
    expect(stored.municipality).toBeNull();

    // Samma nummer i ett annat skrivsätt är ingen ändring: övriga fält sparas.
    const sameNumber = await fx.json(
      "/v1/association/org",
      "PATCH",
      { orgNumber: ORG_NUMBER.replace("-", ""), municipality: "Kungsbacka" },
      association.cookie
    );
    expect(sameNumber.status).toBe(200);
    const [after] = await fx.db
      .select()
      .from(fx.schema.organizations)
      .where(fx.eq(fx.schema.organizations.id, fx.ids.org));
    expect(after.orgNumber).toBe(ORG_NUMBER);
    expect(after.municipality).toBe("Kungsbacka");
  });

  it("andra roller ser aldrig numren, och föreningens övriga svar innehåller dem inte", async () => {
    for (const cookie of [leader.cookie, seller.cookie, association.cookie]) {
      expect((await get(`/v1/admin/organizations/${fx.ids.org}/finance`, cookie)).status).toBe(403);
      expect((await get("/v1/payouts/bank-details", cookie)).status).toBe(403);
    }
    // Sidor som fler läser bär aldrig bankuppgifterna.
    for (const path of [
      "/v1/association/org",
      "/v1/association/overview",
      "/v1/association/onboarding-status",
      "/v1/dashboard/association",
      "/v1/payouts/mine",
    ]) {
      const res = await get(path, association.cookie);
      expect(res.status).toBe(200);
      expect(res.text).not.toContain(BANKGIRO_DIGITS);
      expect(res.text).not.toContain(BANKGIRO);
    }
    const lead = await get(`/v1/dashboard/team/${fx.ids.team}`, leader.cookie);
    expect(lead.text).not.toContain(BANKGIRO_DIGITS);
  });

  it("intern admin ser uppgifterna, vid granskningen och på utbetalningen", async () => {
    const finance = await get(`/v1/admin/organizations/${fx.ids.org}/finance`, internal.cookie);
    expect(finance.status).toBe(200);
    expect(finance.body).toMatchObject({
      redacted: false,
      orgNumberLocked: true,
      payoutDetailsLocked: true,
    });
    expect(finance.body.payoutDetails).toMatchObject({
      method: "BANKGIRO",
      formatted: BANKGIRO,
      accountHolder: "E2E Förening",
    });
    // Sparades två gånger före godkännandet, alldeles nyss.
    expect(finance.body.payoutDetailsStatus).toMatchObject({ state: "CHANGED" });

    await fx.db.insert(fx.schema.payouts).values({
      campaignId: fx.ids.campaign,
      orgId: fx.ids.org,
      teamId: fx.ids.team,
      totalSalesOre: 39_900,
      teamShareOre: 13_965,
      rootsShareOre: 25_935,
      status: "PENDING",
    });
    const list = await get("/v1/payouts/bank-details", internal.cookie);
    expect(list.status).toBe(200);
    const mine = (
      list.body.organizations as Array<{
        orgId: string;
        status: { state: string };
        details: { formatted: string } | null;
      }>
    ).find((o) => o.orgId === fx.ids.org);
    expect(mine).toMatchObject({ status: { state: "CHANGED" }, details: { formatted: BANKGIRO } });
    // Själva utbetalningslistan bär inga bankuppgifter.
    const payouts = await get("/v1/payouts", internal.cookie);
    expect(payouts.text).not.toContain(BANKGIRO_DIGITS);
  });

  it("demokontot får bara veta om uppgifter finns, och kan inte ändra något", async () => {
    const finance = await get(`/v1/admin/organizations/${fx.ids.org}/finance`, demoInternal.cookie);
    expect(finance.status).toBe(200);
    expect(finance.body).toMatchObject({ redacted: true, payoutDetails: null });
    expect(finance.body.payoutDetailsStatus).toMatchObject({ state: "CHANGED" });
    expect(finance.text).not.toContain(BANKGIRO_DIGITS);

    const list = await get("/v1/payouts/bank-details", demoInternal.cookie);
    expect(list.body.redacted).toBe(true);
    expect(list.text).not.toContain(BANKGIRO_DIGITS);
    const pending = await get("/v1/admin/organizations/pending", demoInternal.cookie);
    expect(pending.text).not.toContain(BANKGIRO_DIGITS);

    const change = await adminSave(
      {
        method: "BANK_ACCOUNT",
        clearingNumber: "5001",
        number: ACCOUNT_DIGITS,
        accountHolder: "Någon annan",
        reason: "Föreningen har bytt bank",
      },
      demoInternal.cookie
    );
    expect(change.status).toBe(403);
    const orgNumber = await fx.json(
      `/v1/admin/organizations/${fx.ids.org}/org-number`,
      "PATCH",
      { orgNumber: OTHER_ORG_NUMBER, reason: "Fel nummer vid registreringen" },
      demoInternal.cookie
    );
    expect(orgNumber.status).toBe(403);

    expect(await storedDetails()).toMatchObject({ accountNumber: BANKGIRO_DIGITS });
    const [stored] = await fx.db
      .select()
      .from(fx.schema.organizations)
      .where(fx.eq(fx.schema.organizations.id, fx.ids.org));
    expect(stored.orgNumber).toBe(ORG_NUMBER);
  });

  it("intern admin ändrar låsta bankuppgifter, med skäl och samma validering", async () => {
    const body = {
      method: "BANK_ACCOUNT",
      clearingNumber: "8327-9",
      number: ACCOUNT_DIGITS,
      accountHolder: "E2E Förening",
    };
    expect((await adminSave(body)).status).toBe(400);
    expect((await adminSave({ ...body, reason: "ok" })).status).toBe(400);
    const invalid = await adminSave({ ...body, clearingNumber: "12", reason: "Föreningen har bytt bank" });
    expect(invalid.status).toBe(400);
    expect(await storedDetails()).toMatchObject({ accountNumber: BANKGIRO_DIGITS });

    const res = await adminSave({ ...body, reason: "Föreningen har bytt bank, bekräftat per telefon" });
    expect(res.status).toBe(200);
    expect(res.body.payoutDetails).toMatchObject({
      method: "BANK_ACCOUNT",
      formatted: `8327-9 ${ACCOUNT_DIGITS}`,
    });
    expect(res.body.payoutDetailsStatus).toMatchObject({ state: "CHANGED" });
    expect(await storedDetails()).toMatchObject({
      method: "BANK_ACCOUNT",
      accountNumber: ACCOUNT_DIGITS,
      clearingNumber: "83279",
      updatedByUserId: fx.ids.internalUser,
    });

    // Föreningen ser de nya uppgifterna men kan fortfarande inte ändra dem.
    const view = await get("/v1/association/payout-details", association.cookie);
    expect(view.body).toMatchObject({ locked: true });
    expect(view.body.payoutDetails).toMatchObject({ accountNumber: ACCOUNT_DIGITS });
  });

  it("intern admin ändrar ett låst organisationsnummer, med skäl och kontrollsiffra", async () => {
    const patch = (body: unknown) =>
      fx.json(`/v1/admin/organizations/${fx.ids.org}/org-number`, "PATCH", body, internal.cookie);
    expect((await patch({ orgNumber: OTHER_ORG_NUMBER })).status).toBe(400);
    const wrong = await patch({ orgNumber: "802003-1237", reason: "Fel nummer vid registreringen" });
    expect(wrong.status).toBe(400);
    expect(String(wrong.body.error)).toMatch(/Organisationsnumret/);

    const res = await patch({
      orgNumber: OTHER_ORG_NUMBER.replace("-", ""),
      reason: "Fel nummer vid registreringen",
    });
    expect(res.status).toBe(200);
    expect(res.body.orgNumber).toBe(OTHER_ORG_NUMBER);
    const [stored] = await fx.db
      .select()
      .from(fx.schema.organizations)
      .where(fx.eq(fx.schema.organizations.id, fx.ids.org));
    expect(stored.orgNumber).toBe(OTHER_ORG_NUMBER);
  });

  it("audit-loggen visar varje ändring utan numret i klartext", async () => {
    const saved = await auditRows("association.payout_details.saved", 2);
    expect(saved).toHaveLength(2);
    const adminChange = await auditRows("admin.organization.payout_details.changed");
    expect(adminChange).toHaveLength(1);
    expect(adminChange[0]!.userId).toBe(fx.ids.internalUser);
    expect(adminChange[0]!.meta).toMatchObject({
      method: "BANK_ACCOUNT",
      numberMasked: "••••••3210",
      previous: { method: "BANKGIRO", numberMasked: "••••1055" },
      reason: "Föreningen har bytt bank, bekräftat per telefon",
      wasLocked: true,
    });
    const orgChange = await auditRows("admin.organization.org_number.changed");
    expect(orgChange).toHaveLength(1);
    expect(orgChange[0]!.meta).toMatchObject({
      numberMasked: "••••••1236",
      previousNumberMasked: "••••••7126",
      wasLocked: true,
    });

    const all = await fx.db
      .select()
      .from(fx.schema.auditLogs)
      .where(fx.eq(fx.schema.auditLogs.entityId, fx.ids.org));
    const text = JSON.stringify(all.map((r) => r.meta));
    for (const secret of [
      BANKGIRO_DIGITS,
      BANKGIRO,
      PLUSGIRO_DIGITS,
      ACCOUNT_DIGITS,
      "83279",
      ORG_NUMBER,
      ORG_NUMBER.replace("-", ""),
      OTHER_ORG_NUMBER,
      OTHER_ORG_NUMBER.replace("-", ""),
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("en godkänd förening utan bankuppgifter kan lägga in dem en gång", async () => {
    await fx.db
      .delete(fx.schema.organizationPayoutDetails)
      .where(fx.eq(fx.schema.organizationPayoutDetails.orgId, fx.ids.org));
    const empty = await get("/v1/association/payout-details", association.cookie);
    expect(empty.body).toMatchObject({ payoutDetails: null, approved: true, locked: false });

    const first = await save({ method: "BANKGIRO", number: BANKGIRO, accountHolder: "E2E Förening" });
    expect(first.status).toBe(200);
    expect(first.body.locked).toBe(true);
    const second = await save({ method: "PLUSGIRO", number: "4158-2", accountHolder: "E2E Förening" });
    expect(second.status).toBe(409);
    expect(await storedDetails()).toMatchObject({ method: "BANKGIRO", accountNumber: BANKGIRO_DIGITS });

    // Nyinlagda uppgifter flaggas för den som ska betala.
    const finance = await get(`/v1/admin/organizations/${fx.ids.org}/finance`, internal.cookie);
    expect(finance.body.payoutDetailsStatus).toMatchObject({ state: "NEW" });
  });

  it("två samtidiga försök att lägga in uppgifter ger en sparad uppsättning", async () => {
    await fx.db
      .delete(fx.schema.organizationPayoutDetails)
      .where(fx.eq(fx.schema.organizationPayoutDetails.orgId, fx.ids.org));
    const results = await Promise.all([
      save({ method: "BANKGIRO", number: BANKGIRO, accountHolder: "E2E Förening" }),
      save({ method: "PLUSGIRO", number: "4158-2", accountHolder: "E2E Förening" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = results.find((r) => r.status === 200)!;
    expect(await storedDetails()).toMatchObject({
      method: (winner.body.payoutDetails as { method: string }).method,
    });
  });

  it("saknade uppgifter syns för den som ska betala och i föreningens checklista", async () => {
    await fx.db
      .delete(fx.schema.organizationPayoutDetails)
      .where(fx.eq(fx.schema.organizationPayoutDetails.orgId, fx.ids.org));
    const list = await get("/v1/payouts/bank-details", internal.cookie);
    const mine = (
      list.body.organizations as Array<{ orgId: string; status: { state: string }; details: unknown }>
    ).find((o) => o.orgId === fx.ids.org);
    expect(mine).toMatchObject({ status: { state: "MISSING" }, details: null });

    const steps = async () =>
      (
        (await get("/v1/association/onboarding-status", association.cookie)).body.steps as Array<{
          id: string;
          completed: boolean;
        }>
      ).find((s) => s.id === "payout_details");
    expect(await steps()).toMatchObject({ completed: false });
    const overview = await get("/v1/association/overview", association.cookie);
    expect((overview.body.organization as { payoutDetailsMissing: boolean }).payoutDetailsMissing).toBe(
      true
    );

    await save({ method: "BANKGIRO", number: BANKGIRO, accountHolder: "E2E Förening" });
    expect(await steps()).toMatchObject({ completed: true });
  });
});
