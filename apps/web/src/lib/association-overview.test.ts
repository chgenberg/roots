import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  goalProgress,
  payoutDifference,
  runningCampaign,
  teamGoal,
  type AssociationOverview,
} from "./association-overview";

const overview = (
  currentCampaignId: string,
  ...campaigns: Array<{ id: string; status: string }>
) => ({ currentCampaignId, campaigns }) as unknown as AssociationOverview;

describe("goalProgress", () => {
  it("räknar paketmål i sålda paket", () => {
    assert.equal(
      goalProgress({ type: "PACKAGES", value: 9 }, { salesOre: 0, packageCount: 9 }),
      100
    );
    assert.equal(
      goalProgress({ type: "AMOUNT", value: 1000 }, { salesOre: 50_000, packageCount: 9 }),
      50
    );
  });
});

describe("teamGoal", () => {
  it("behåller lagets enhet när kampanjen bytt måltyp", () => {
    const goal = teamGoal({ goalType: "AMOUNT", goalValue: 1500 }, "PACKAGES");
    assert.deepEqual(goal, { type: "AMOUNT", value: 1500 });
    assert.equal(goalProgress(goal, { salesOre: 150_000, packageCount: 4 }), 100);
  });

  it("följer kampanjens enhet när laget saknar mål", () => {
    assert.equal(teamGoal({ goalType: null, goalValue: 0 }, "PACKAGES").type, "PACKAGES");
    assert.equal(teamGoal({ goalType: "AMOUNT", goalValue: 0 }, "PACKAGES").type, "PACKAGES");
    assert.equal(teamGoal({ goalType: null, goalValue: 0 }, undefined).type, "AMOUNT");
  });
});

describe("runningCampaign", () => {
  it("hittar en pågående eller väntande kampanj", () => {
    assert.equal(runningCampaign(overview("a", { id: "a", status: "ACTIVE" }))?.id, "a");
    assert.equal(
      runningCampaign(
        overview("a", { id: "a", status: "ENDED" }, { id: "b", status: "DRAFT" })
      )?.id,
      "b"
    );
    assert.equal(runningCampaign(overview("a", { id: "a", status: "SETTLED" })), null);
    assert.equal(runningCampaign(null), null);
  });
});

describe("payoutDifference", () => {
  it("säger åt vilket håll utbetalningen skiljer sig", () => {
    assert.deepEqual(payoutDifference({ stillOwedOre: 13_930 }), { kind: "owed", ore: 13_930 });
    assert.deepEqual(payoutDifference({ paidTooMuchOre: 13_965 }), {
      kind: "overpaid",
      ore: 13_965,
    });
    assert.equal(payoutDifference({ stillOwedOre: 0, paidTooMuchOre: 0 }), null);
  });
});
