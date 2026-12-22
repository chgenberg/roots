import assert from "node:assert/strict";
import { test } from "node:test";
import { formatKrExact, parseGoalKr, rowAmountOre, stockholmDay } from "./team-view";
import { customerOrdersCsv } from "./orders-csv";
import { milestoneRemaining } from "../i18n/milestones";

test("målet tas bara emot som hela kronor", () => {
  assert.equal(parseGoalKr("1500"), 1500);
  assert.equal(parseGoalKr("1 500"), 1500);
  for (const input of ["1500,50", "1500.50", "", "-5", "1e3"]) {
    assert.equal(parseGoalKr(input), null, input);
  }
});

test("raden visar varorna efter återbetalning, med ören när de finns", () => {
  assert.equal(rowAmountOre({ totalOre: 199_500, goodsOre: 166_167 }), 166_167);
  assert.equal(rowAmountOre({ totalOre: 39_900 }), 39_900);
  assert.equal(formatKrExact(33_333), "333,33 kr");
  assert.equal(formatKrExact(39_900), "399 kr");
});

test("dagen räknas i svensk tid", () => {
  assert.equal(stockholmDay("2026-11-30T23:30:00.000Z"), "2026-12-01");
});

test("CSV-filen har BOM, svensk status och dag, och inga körbara namn", () => {
  const csv = customerOrdersCsv([
    {
      id: "a",
      createdAt: "2026-11-30T23:30:00.000Z",
      customerName: "=HYPERLINK(1)",
      status: "PAID",
      totalOre: 79_800,
      goodsOre: 39_900,
      refundedOre: 39_900,
    },
  ]);
  const [header, row] = csv.split("\n");
  assert.equal(header, "\uFEFFOrder-ID;Datum;Kund;Status;Belopp (kr);Återbetalt (kr)");
  assert.equal(row, "a;2026-12-01;'=HYPERLINK(1);Betald;399;399");
});

test("engelska säger 1 package", () => {
  assert.equal(milestoneRemaining("1 paket kvar", "en"), "1 package left");
  assert.equal(milestoneRemaining("4 paket kvar", "en"), "4 packages left");
});
