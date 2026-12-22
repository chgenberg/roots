import { test } from "node:test";
import assert from "node:assert/strict";
import { openQuoteTotalOre } from "./pipeline/open-value";
import { barHeight, formatDecimal } from "./statistik/format";

test("pipelinevärdet räknar utkast och skickade, aldrig nekade", () => {
  assert.equal(
    openQuoteTotalOre({
      DRAFT: { totalOre: 100 },
      SENT: { totalOre: 200 },
      ACCEPTED: { totalOre: 400 },
      REJECTED: { totalOre: 800 },
    }),
    300
  );
  assert.equal(openQuoteTotalOre({}), 0);
});

test("decimaltal följer språket", () => {
  assert.equal(formatDecimal(35.4, "sv"), "35,4");
  assert.equal(formatDecimal(35.4, "en"), "35.4");
});

test("stapelhöjd", () => {
  assert.equal(barHeight(50, 200), 25);
  assert.equal(barHeight(0, 0), 0);
});
