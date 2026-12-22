/**
 * Körs från repots rot, som role-routing.test.ts:
 *   node node_modules/.pnpm/tsx@4.21.0/node_modules/tsx/dist/cli.mjs \
 *     --tsconfig apps/web/tsconfig.json --test apps/web/src/lib/payout-review.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nothingToPay, outstandingDirection } from "./payout-review";

describe("det som återstår att reglera", () => {
  it("följer det som hänt sedan senaste kvitteringen, inte det ursprungliga beloppet", () => {
    // Utbetalt 558,60, reglerat upp till 698,25, sedan 200 kr återbetalt.
    const afterRefund = { underpaidOre: 6_965, outstandingOre: 7_000, outstandingUnderpaidOre: 0 };
    assert.deepEqual(outstandingDirection(afterRefund), { direction: "over", amountOre: 7_000 });
    // Reglerad återbetalning, sedan en sen betalning.
    const afterPayment = { overpaidOre: 35_000, outstandingOre: 0, outstandingUnderpaidOre: 10_465 };
    assert.deepEqual(outstandingDirection(afterPayment), { direction: "under", amountOre: 10_465 });
  });

  it("säger att inget återstår när ändringarna tar ut varandra", () => {
    assert.equal(
      outstandingDirection({ outstandingOre: 0, outstandingUnderpaidOre: 0 }).direction,
      "balanced"
    );
  });

  it("bara en väntande utbetalning på noll kronor är inget att betala", () => {
    assert.equal(nothingToPay({ status: "PENDING", teamShareOre: 0 }), true);
    assert.equal(nothingToPay({ status: "PENDING", teamShareOre: 1 }), false);
    assert.equal(nothingToPay({ status: "PAID", teamShareOre: 0 }), false);
  });
});
