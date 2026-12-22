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
  const today = "2026-12-10";
  const c = (
    id: string,
    status: "DRAFT" | "ACTIVE" | "ENDED" | "SETTLED",
    endDate: string,
    extra: { startDate?: string; teamCount?: number; pendingTeamCount?: number } = {}
  ) => ({ id, status, startDate: "2026-12-01", endDate, ...extra });

  it("den som säljer går före utkast, avslutad och avräknad", () => {
    const list = [
      c("a", "SETTLED", "2026-06-01"),
      c("b", "ENDED", "2026-11-01"),
      c("c", "ACTIVE", "2026-12-14"),
      c("d", "DRAFT", "2027-03-01"),
    ];
    expect(pickCurrentCampaign(list, today)?.id).toBe("c");
    expect(pickCurrentCampaign(list.filter((x) => x.id !== "c"), today)?.id).toBe("d");
    expect(pickCurrentCampaign(list.slice(0, 2), today)?.id).toBe("b");
    expect(pickCurrentCampaign([], today)).toBeNull();
  });

  it("bland flera i samma läge väljs den med senast slutdatum", () => {
    expect(
      pickCurrentCampaign(
        [c("old", "SETTLED", "2026-05-01"), c("new", "SETTLED", "2026-11-01")],
        today
      )?.id
    ).toBe("new");
  });

  it("en ny tom kampanj tränger inte undan den som har lag", () => {
    const running = c("running", "ACTIVE", "2026-12-14", { teamCount: 3 });
    const empty = c("empty", "ACTIVE", "2027-03-01");
    expect(pickCurrentCampaign([empty, running], today)?.id).toBe("running");
    // Även när säljperioden för den med lag är slut: den ska avslutas.
    expect(
      pickCurrentCampaign([empty, { ...running, endDate: "2026-12-05" }], today)?.id
    ).toBe("running");
  });

  it("den som säljer nu går före en som startar senare", () => {
    const running = c("running", "ACTIVE", "2026-12-14", { teamCount: 3 });
    const later = c("later", "ACTIVE", "2027-03-01", {
      startDate: "2027-02-01",
      teamCount: 1,
    });
    expect(pickCurrentCampaign([later, running], today)?.id).toBe("running");
  });

  it("färdiga lag går före bara inbjudningar", () => {
    const teams = c("teams", "ACTIVE", "2026-12-14", { teamCount: 2 });
    const invites = c("invites", "ACTIVE", "2027-03-01", { pendingTeamCount: 2 });
    expect(pickCurrentCampaign([invites, teams], today)?.id).toBe("teams");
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
