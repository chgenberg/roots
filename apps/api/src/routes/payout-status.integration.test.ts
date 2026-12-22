/**
 * INTEGRATIONSTEST — att markera en utbetalning som betald.
 *
 * En utbetalning får bara markeras som betald när föreningen har
 * bankuppgifter: annars finns det inget konto pengarna kan ha gått till.
 * Demokontot (utan tvåfaktor) ser bara hur många kampanjer som väntar, inte
 * föreningarnas namn eller belopp.
 *
 * Stripe är stubbat och mejlen fångas i minnet.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

describe.skipIf(!HAS_DB)("utbetalning markeras betald (integration)", () => {
  let fx: SalesFixture;
  let internal: { cookie: string };
  let association: { cookie: string };
  let demoInternal: { cookie: string };
  let demoUserId = "";
  let email: typeof import("../lib/email");
  const sent: Array<{ to: string; subject: string; html: string }> = [];

  async function markPaid(payout: { id: string; teamShareOre: number }) {
    return fx.json(
      `/v1/payouts/${payout.id}/status`,
      "PATCH",
      { status: "PAID", paymentReference: "BG 2026-12-12", expectedTeamShareOre: payout.teamShareOre },
      internal.cookie
    );
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "payout-paid" });
    email = await import("../lib/email");
    internal = await fx.asUser(fx.ids.internalUser);
    association = await fx.asUser(fx.ids.associationUser);

    // Det seedade demokontot känns igen på adressen (lib/session.ts).
    const [demo] = await fx.db
      .insert(fx.schema.users)
      .values({
        email: `e2e-payout-${fx.run}@demo.se`,
        passwordHash: "not-used-in-this-test",
        role: "INTERNAL_ADMIN",
        orgId: null,
        contactName: "Demoadmin",
        mfaEnabledAt: new Date(),
      })
      .returning();
    demoUserId = demo.id;
    demoInternal = await fx.asUser(demoUserId);

    // 35 % av 1 595 kr blir 558,25 kr: ören syns i mejlet.
    await fx.seedPaidCardOrder({ goodsOre: 159_500 });
    await fx.endCampaign();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.db.delete(fx.schema.users).where(fx.eq(fx.schema.users.id, demoUserId));
    await fx.cleanup();
  });

  it("demokontot ser hur många kampanjer som väntar, men inga föreningar eller belopp", async () => {
    const res = await fx.request("/v1/settlement/admin/campaigns", {
      headers: { cookie: demoInternal.cookie },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    const body = JSON.parse(text) as { redacted: boolean; count: number; campaigns: unknown[] };
    expect(body.redacted).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(1);
    expect(body.campaigns).toEqual([]);
    expect(text).not.toContain(fx.run);
    expect(text).not.toContain("teamShareOre");

    // Intern admin med eget konto ser kampanjen med namn och belopp.
    const full = await fx.request("/v1/settlement/admin/campaigns", {
      headers: { cookie: internal.cookie },
    });
    const listed = (await full.json()) as {
      redacted: boolean;
      campaigns: Array<{ id: string; orgName: string; teamShareOre: number }>;
    };
    expect(listed.redacted).toBe(false);
    expect(listed.campaigns.find((c) => c.id === fx.ids.campaign)).toMatchObject({
      teamShareOre: 55_825,
    });
  });

  it("vägrar markera en utbetalning betald när föreningen saknar bankuppgifter", async () => {
    const generated = await fx.json(
      `/v1/settlement/generate/${fx.ids.campaign}`,
      "POST",
      {},
      association.cookie
    );
    expect(generated.status).toBe(200);
    const payout = await fx.getPayout();
    expect(payout.teamShareOre).toBe(55_825);

    const refused = await markPaid(payout);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("missing_bank_details");
    expect(String(refused.body.error)).toMatch(/bankuppgifter/);
    const after = await fx.getPayout();
    expect(after.status).toBe("PENDING");
    expect(after.paidAt).toBeNull();
  });

  it("markerar betald när bankuppgifterna finns, och mejlar beloppet med ören", async () => {
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        sent.push(msg);
        return { success: true, id: "test" };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
    await fx.db.insert(fx.schema.organizationPayoutDetails).values({
      orgId: fx.ids.org,
      method: "BANKGIRO",
      accountNumber: "50501055",
      accountHolder: "E2E Förening",
    });

    const payout = await fx.getPayout();
    const paid = await markPaid(payout);
    expect(paid.status).toBe(200);
    expect((await fx.getPayout()).status).toBe("PAID");

    const referenceFor = async (cookie: string) => {
      const res = await fx.request("/v1/payouts", { headers: { cookie } });
      const { payouts } = (await res.json()) as {
        payouts: Array<{ id: string; paymentReference: string | null }>;
      };
      return payouts.find((p) => p.id === payout.id)?.paymentReference;
    };
    expect(await referenceFor(internal.cookie)).toBe("BG 2026-12-12");
    expect(await referenceFor(demoInternal.cookie)).toBeNull();

    const admin = `e2e-forening-${fx.run}@roots-test.local`;
    await vi.waitFor(() => expect(sent.some((m) => m.to === admin)).toBe(true));
    const mail = sent.find((m) => m.to === admin)!;
    expect(mail.subject).toContain("558,25 kr");
    expect(mail.html).toContain("558,25 kr");
    expect(mail.html).toContain("under Inställningar");
    expect(mail.html).not.toContain("50501055");
  });
});
