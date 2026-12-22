/**
 * Körs från repots rot, som role-routing.test.ts:
 *   node node_modules/.pnpm/tsx@4.21.0/node_modules/tsx/dist/cli.mjs \
 *     --tsconfig apps/web/tsconfig.json --test apps/web/src/lib/warehouse-selection.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inBatches, oldestForBatch } from "./warehouse-selection";

describe("urvalet till lagret", () => {
  const order = (n: number) => ({
    id: `o${n}`,
    paidAt: new Date(Date.UTC(2026, 11, 1) + n * 60_000).toISOString(),
    createdAt: "2026-11-01T00:00:00.000Z",
  });

  it("tar högst hundra, de äldst betalda först", () => {
    const orders = Array.from({ length: 250 }, (_, i) => order(249 - i));
    const ids = oldestForBatch(orders);
    assert.equal(ids.length, 100);
    assert.equal(ids[0], "o0");
    assert.equal(ids[99], "o99");
  });

  it("räknar från när ordern lades när betaltiden saknas", () => {
    assert.deepEqual(oldestForBatch([order(1), { ...order(2), paidAt: null }]), ["o2", "o1"]);
  });

  it("delar upp i omgångar utan att tappa någon", () => {
    const batches = inBatches(Array.from({ length: 205 }, (_, i) => i));
    assert.deepEqual(batches.map((b) => b.length), [100, 100, 5]);
    assert.deepEqual(batches.flat().length, 205);
    assert.deepEqual(inBatches([]), []);
  });
});
