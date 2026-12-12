import { describe, expect, it } from "vitest";
import {
  campaignPhase,
  daysBetween,
  pickCurrentCampaign,
  resolveCampaignGoal,
} from "./association-overview";

describe("campaignPhase", () => {
  const period = { startDate: "2026-12-01", endDate: "2026-12-14" };

  it("en aktiv kampanj följer datumen", () => {
    expect(campaignPhase({ status: "ACTIVE", ...period }, "2026-11-30", true)).toBe("UPCOMING");
    expect(campaignPhase({ status: "ACTIVE", ...period }, "2026-12-01", true)).toBe("ONGOING");
    expect(campaignPhase({ status: "ACTIVE", ...period }, "2026-12-14", true)).toBe("ONGOING");
  });

  it("slutdatum passerat är inte samma sak som avslutad", () => {
    expect(campaignPhase({ status: "ACTIVE", ...period }, "2026-12-15", true)).toBe("PAST_END");
    expect(campaignPhase({ status: "ENDED", ...period }, "2026-12-10", true)).toBe("ENDED");
    expect(campaignPhase({ status: "SETTLED", ...period }, "2026-12-20", true)).toBe("SETTLED");
  });

  it("ett utkast väntar på godkännandet tills föreningen är godkänd", () => {
    expect(campaignPhase({ status: "DRAFT", ...period }, "2026-12-05", false)).toBe(
      "WAITING_APPROVAL"
    );
    expect(campaignPhase({ status: "DRAFT", ...period }, "2026-12-05", true)).toBe("DRAFT");
  });
});

describe("daysBetween", () => {
  it("räknar hela dagar, även över månadsskifte och bakåt", () => {
    expect(daysBetween("2026-12-12", "2026-12-12")).toBe(0);
    expect(daysBetween("2026-12-12", "2026-12-14")).toBe(2);
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-12-12", "2026-12-10")).toBe(-2);
  });
});

describe("pickCurrentCampaign", () => {
  it("den som säljer går före utkast, avslutad och avräknad", () => {
    const list = [
      { id: "a", status: "SETTLED" as const, endDate: "2026-06-01" },
      { id: "b", status: "ENDED" as const, endDate: "2026-11-01" },
      { id: "c", status: "ACTIVE" as const, endDate: "2026-12-14" },
      { id: "d", status: "DRAFT" as const, endDate: "2027-03-01" },
    ];
    expect(pickCurrentCampaign(list)?.id).toBe("c");
    expect(pickCurrentCampaign(list.filter((c) => c.id !== "c"))?.id).toBe("d");
    expect(pickCurrentCampaign(list.slice(0, 2))?.id).toBe("b");
    expect(pickCurrentCampaign([])).toBeNull();
  });

  it("bland flera i samma läge väljs den med senast slutdatum", () => {
    expect(
      pickCurrentCampaign([
        { id: "old", status: "SETTLED" as const, endDate: "2026-05-01" },
        { id: "new", status: "SETTLED" as const, endDate: "2026-11-01" },
      ])?.id
    ).toBe("new");
  });
});

describe("resolveCampaignGoal", () => {
  const teams = [
    { goalType: "AMOUNT" as const, goalValue: 10_000 },
    { goalType: "AMOUNT" as const, goalValue: 8_000 },
    { goalType: "PACKAGES" as const, goalValue: 50 },
  ];

  it("kampanjens mål gäller när det är satt, och lagens summa visas bredvid", () => {
    expect(resolveCampaignGoal({ goalType: "AMOUNT", goalValue: 50_000 }, teams)).toEqual({
      type: "AMOUNT",
      value: 50_000,
      source: "CAMPAIGN",
      teamGoalsTotal: 18_000,
    });
  });

  it("utan kampanjmål gäller summan av lagens mål av samma slag", () => {
    expect(resolveCampaignGoal({ goalType: "AMOUNT", goalValue: 0 }, teams)).toEqual({
      type: "AMOUNT",
      value: 18_000,
      source: "TEAMS",
      teamGoalsTotal: 18_000,
    });
  });

  it("inget mål alls", () => {
    expect(resolveCampaignGoal({ goalType: "AMOUNT", goalValue: 0 }, [])).toEqual({
      type: "AMOUNT",
      value: 0,
      source: "NONE",
      teamGoalsTotal: 0,
    });
  });
});
