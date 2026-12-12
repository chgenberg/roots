/**
 * INTEGRATIONSTEST — lagledaren och säljaren får veta när försäljningen inte
 * är öppen.
 *
 * Före Roots godkännande, efter avslut och när föreningens andel är
 * utbetald ska /lag och /min-shop säga samma sak som butiken. Svaret bygger
 * på butikens egna spärrar.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSalesFixture, type SalesFixture } from "./__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);

interface SalesStatusBody {
  salesStatus: { state: string | null; startDate: string | null; payoutPaid: boolean };
}

describe.skipIf(!HAS_DB)("försäljningens läge hos lag och säljare (integration)", () => {
  let fx: SalesFixture;
  let sellerCookie = "";
  let leaderCookie = "";

  async function both(): Promise<SalesStatusBody["salesStatus"][]> {
    const seller = await fx.request("/v1/dashboard/seller", { headers: { cookie: sellerCookie } });
    const team = await fx.request(`/v1/dashboard/team/${fx.ids.team}`, {
      headers: { cookie: leaderCookie },
    });
    expect(seller.status).toBe(200);
    expect(team.status).toBe(200);
    return [
      ((await seller.json()) as SalesStatusBody).salesStatus,
      ((await team.json()) as SalesStatusBody).salesStatus,
    ];
  }

  async function setOrgVerified(verified: boolean) {
    await fx.db
      .update(fx.schema.organizations)
      .set({ verified })
      .where(fx.eq(fx.schema.organizations.id, fx.ids.org));
  }

  async function setCampaign(values: Partial<typeof fx.schema.campaigns.$inferInsert>) {
    await fx.db
      .update(fx.schema.campaigns)
      .set(values)
      .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "saljlage" });
    sellerCookie = (await fx.asUser(fx.ids.sellerUser)).cookie;
    leaderCookie = (await fx.asUser(fx.ids.leaderUser)).cookie;
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
  });

  it("är öppen när föreningen är godkänd och kampanjen pågår", async () => {
    for (const status of await both()) {
      expect(status).toEqual({ state: "OPEN", startDate: null, payoutPaid: false });
    }
  });

  it("väntar på godkännande innan Roots godkänt föreningen, även för ett utkast", async () => {
    await setOrgVerified(false);
    for (const status of await both()) expect(status.state).toBe("AWAITING_APPROVAL");

    await setCampaign({ status: "DRAFT" });
    for (const status of await both()) expect(status.state).toBe("AWAITING_APPROVAL");

    await setOrgVerified(true);
    for (const status of await both()) expect(status.state).toBe("NOT_STARTED");
    await setCampaign({ status: "ACTIVE" });
  });

  it("säger när försäljningen startar om säljperioden inte börjat", async () => {
    await setCampaign({
      allowSalesOutsidePeriod: false,
      startDate: "2099-01-10",
      endDate: "2099-02-10",
    });
    for (const status of await both()) {
      expect(status).toMatchObject({ state: "NOT_STARTED", startDate: "2099-01-10" });
    }
  });

  it("är avslutad när säljperioden är slut och butiken inte tar emot fler", async () => {
    await setCampaign({ startDate: "2020-01-10", endDate: "2020-02-10" });
    for (const status of await both()) expect(status.state).toBe("ENDED");
    await setCampaign({ allowSalesOutsidePeriod: true });
    for (const status of await both()) expect(status.state).toBe("OPEN");
  });

  it("är avslutad efter avslut, och säger när föreningens andel är utbetald", async () => {
    await fx.endCampaign();
    for (const status of await both()) {
      expect(status).toEqual({ state: "ENDED", startDate: null, payoutPaid: false });
    }

    const [payout] = await fx.db
      .insert(fx.schema.payouts)
      .values({
        campaignId: fx.ids.campaign,
        orgId: fx.ids.org,
        teamId: fx.ids.team,
        status: "INVOICED",
      })
      .returning();
    for (const status of await both()) expect(status.payoutPaid).toBe(false);

    await fx.db
      .update(fx.schema.payouts)
      .set({ status: "PAID", paidAt: new Date() })
      .where(fx.eq(fx.schema.payouts.id, payout.id));
    for (const status of await both()) {
      expect(status).toEqual({ state: "ENDED", startDate: null, payoutPaid: true });
    }
  });
});
