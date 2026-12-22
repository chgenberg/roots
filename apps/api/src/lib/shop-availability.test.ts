import { describe, expect, it } from "vitest";
import type { ShippingSettings } from "@roots/contracts";
import {
  isWithinSalesPeriod,
  shopOrderAvailability,
  upcomingDeliveryDate,
  type CampaignSalesFields,
} from "./shop-availability";

const FEE_SET: ShippingSettings = { homeDeliveryFeeOre: 5500, freeShippingThresholdOre: null };
const FEE_UNSET: ShippingSettings = { homeDeliveryFeeOre: null, freeShippingThresholdOre: null };

const OPEN: CampaignSalesFields = {
  status: "ACTIVE",
  startDate: "2026-11-01",
  endDate: "2026-12-15",
  allowSalesOutsidePeriod: false,
  deliveryType: "BULK",
};

function check(
  campaign: Partial<CampaignSalesFields> | null,
  opts: { orgApproved?: boolean; shipping?: ShippingSettings; today?: string } = {}
) {
  return shopOrderAvailability({
    campaign: campaign ? { ...OPEN, ...campaign } : null,
    orgApproved: opts.orgApproved ?? true,
    shipping: opts.shipping ?? FEE_SET,
    today: opts.today ?? "2026-11-29",
  });
}

describe("leveransdagen köparen får se", () => {
  it("visas till och med dagen själv, aldrig efteråt", () => {
    expect(upcomingDeliveryDate("2026-12-22", "2026-12-21")).toBe("2026-12-22");
    expect(upcomingDeliveryDate("2026-12-21", "2026-12-21")).toBe("2026-12-21");
    expect(upcomingDeliveryDate("2026-12-10", "2026-12-21")).toBeNull();
    expect(upcomingDeliveryDate(null, "2026-12-21")).toBeNull();
  });
});

describe("shoppens köpspärrar (samma som kassan)", () => {
  it("tar emot beställningar när allt är på plats", () => {
    expect(check({})).toEqual({ acceptsOrders: true, reason: null });
  });

  it("stänger utan kampanj", () => {
    expect(check(null)).toEqual({ acceptsOrders: false, reason: "NO_CAMPAIGN" });
  });

  it("stänger kampanjer som inte är aktiva", () => {
    expect(check({ status: "DRAFT" }).reason).toBe("CAMPAIGN_NOT_STARTED");
    expect(check({ status: "ENDED" }).reason).toBe("CAMPAIGN_ENDED");
    expect(check({ status: "SETTLED" }).reason).toBe("CAMPAIGN_ENDED");
  });

  it("stänger för en förening som inte är godkänd", () => {
    expect(check({}, { orgApproved: false })).toEqual({
      acceptsOrders: false,
      reason: "ORG_NOT_APPROVED",
    });
  });

  it("stänger utanför säljperioden när föreningen spärrat det", () => {
    expect(check({}, { today: "2026-10-31" }).reason).toBe("BEFORE_SALES_PERIOD");
    expect(check({}, { today: "2026-12-16" }).reason).toBe("AFTER_SALES_PERIOD");
  });

  it("räknar periodens första och sista dag som öppna", () => {
    expect(check({}, { today: "2026-11-01" }).acceptsOrders).toBe(true);
    expect(check({}, { today: "2026-12-15" }).acceptsOrders).toBe(true);
  });

  it("håller öppet utanför perioden när kampanjen tillåter det", () => {
    expect(
      check({ allowSalesOutsidePeriod: true }, { today: "2027-01-10" }).acceptsOrders
    ).toBe(true);
  });

  it("stänger en kampanj med bara hemleverans när frakten inte är satt", () => {
    expect(check({ deliveryType: "DIRECT" }, { shipping: FEE_UNSET })).toEqual({
      acceptsOrders: false,
      reason: "NO_DELIVERY",
    });
    expect(check({ deliveryType: "DIRECT" }, { shipping: FEE_SET }).acceptsOrders).toBe(true);
  });

  it("håller öppet med samleverans även när frakten inte är satt", () => {
    expect(check({ deliveryType: "BULK" }, { shipping: FEE_UNSET }).acceptsOrders).toBe(true);
    expect(check({ deliveryType: "BOTH" }, { shipping: FEE_UNSET }).acceptsOrders).toBe(true);
  });

  it("stänger för en säljare som väntar på vårdnadshavaren, oavsett resten", () => {
    expect(
      shopOrderAvailability({
        campaign: OPEN,
        orgApproved: true,
        shipping: FEE_SET,
        today: "2026-11-29",
        guardianApprovalPending: true,
      })
    ).toEqual({ acceptsOrders: false, reason: "GUARDIAN_APPROVAL_PENDING" });
  });

  it("visar första spärren i kassans ordning", () => {
    expect(check({ status: "ENDED" }, { orgApproved: false }).reason).toBe("CAMPAIGN_ENDED");
    expect(check({}, { orgApproved: false, today: "2027-01-01" }).reason).toBe(
      "ORG_NOT_APPROVED"
    );
  });
});

describe("isWithinSalesPeriod", () => {
  it("jämför datumsträngar inklusive start och slut", () => {
    const period = { startDate: "2026-11-01", endDate: "2026-11-30" };
    expect(isWithinSalesPeriod(period, "2026-10-31")).toBe(false);
    expect(isWithinSalesPeriod(period, "2026-11-01")).toBe(true);
    expect(isWithinSalesPeriod(period, "2026-11-30")).toBe(true);
    expect(isWithinSalesPeriod(period, "2026-12-01")).toBe(false);
  });
});
