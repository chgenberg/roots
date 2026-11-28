import { describe, expect, it } from "vitest";
import {
  TODAY_GROUP_KEYS,
  TODAY_ITEM_LIMIT,
  ageHours,
  buildTodayGroup,
  buildTodayResponse,
  dayAfter,
  type TodayRow,
} from "./today";

const now = new Date("2026-11-29T09:00:00.000Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

const row = (over: Partial<TodayRow> = {}): TodayRow => ({
  id: "11111111-1111-4111-8111-111111111111",
  title: "IFK Testby",
  at: hoursAgo(5),
  total: 1,
  ...over,
});

describe("Idag: ålder", () => {
  it("räknar hela timmar och blir aldrig negativ", () => {
    expect(ageHours(hoursAgo(5.9), now)).toBe(5);
    expect(ageHours(hoursAgo(0.2), now)).toBe(0);
    expect(ageHours(new Date(now.getTime() + 60_000), now)).toBe(0);
  });

  it("kampanjen räknas som slut dagen efter sista dagen", () => {
    expect(dayAfter("2026-11-27").toISOString()).toBe("2026-11-28T00:00:00.000Z");
    expect(dayAfter("2026-12-31").toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});

describe("Idag: grupper", () => {
  it("en tom grupp har antal noll och ingen ålder", () => {
    const group = buildTodayGroup("orgReview", "/portal/granskning", [], { now, demo: false });
    expect(group).toEqual({
      key: "orgReview",
      count: 0,
      oldestAt: null,
      oldestAgeHours: null,
      href: "/portal/granskning",
      items: [],
    });
  });

  it("antalet kommer från hela urvalet, inte bara raderna som visas", () => {
    const rows = Array.from({ length: TODAY_ITEM_LIMIT }, (_, i) =>
      row({ id: `id-${i}`, at: hoursAgo(50 - i), total: 23 })
    );
    const group = buildTodayGroup("warehouseQueue", "/portal/kundordrar", rows, {
      now,
      demo: false,
    });
    expect(group.count).toBe(23);
    expect(group.items).toHaveLength(TODAY_ITEM_LIMIT);
    expect(group.oldestAgeHours).toBe(50);
    expect(group.oldestAt).toBe(hoursAgo(50).toISOString());
  });

  it("raderna länkar till gruppens sida om de inte har en egen länk", () => {
    const group = buildTodayGroup(
      "interestIncomplete",
      null,
      [row({ href: "tel:+46701234567" }), row({ id: "b", href: null })],
      { now, demo: false }
    );
    expect(group.items.map((i) => i.href)).toEqual(["tel:+46701234567", null]);

    const linked = buildTodayGroup("feedback", "/portal/feedback", [row()], {
      now,
      demo: false,
    });
    expect(linked.items[0]!.href).toBe("/portal/feedback");
  });

  it("demokonton får antal och ålder men inga namn", () => {
    const group = buildTodayGroup(
      "contactMessages",
      "/portal/feedback",
      [row({ title: "Hjälp med kampanjen", detail: "Anna Andersson", total: 2 }), row({ id: "b" })],
      { now, demo: true }
    );
    expect(group.count).toBe(2);
    expect(group.oldestAgeHours).toBe(5);
    expect(group.items).toEqual([]);
    expect(JSON.stringify(group)).not.toContain("Anna");
  });

  it("raden bär belopp och statuskod när de finns", () => {
    const group = buildTodayGroup(
      "reconcileIssues",
      "/portal/kundordrar",
      [row({ amountOre: 39_900, code: "AMOUNT_MISMATCH", detail: "Kampanj · #ABCD1234" })],
      { now, demo: false }
    );
    expect(group.items[0]).toMatchObject({
      title: "IFK Testby",
      detail: "Kampanj · #ABCD1234",
      code: "AMOUNT_MISMATCH",
      amountOre: 39_900,
      ageHours: 5,
    });
  });
});

describe("Idag: hela svaret", () => {
  it("visar grupperna i bestämd ordning och summerar allt som väntar", () => {
    const groups = [
      buildTodayGroup("feedback", "/portal/feedback", [row({ total: 2 })], { now, demo: false }),
      buildTodayGroup("stuckRefunds", "/portal/kundordrar", [], { now, demo: false }),
      buildTodayGroup("orgReview", "/portal/granskning", [row({ total: 3 })], {
        now,
        demo: false,
      }),
    ];
    const res = buildTodayResponse(groups, { now, demo: false });
    expect(res.groups.map((g) => g.key)).toEqual(["stuckRefunds", "orgReview", "feedback"]);
    expect(res.total).toBe(5);
    expect(res.generatedAt).toBe(now.toISOString());
  });

  it("allt klart ger summan noll", () => {
    const groups = TODAY_GROUP_KEYS.map((key) =>
      buildTodayGroup(key, null, [], { now, demo: false })
    );
    const res = buildTodayResponse(groups, { now, demo: false });
    expect(res.total).toBe(0);
    expect(res.groups).toHaveLength(TODAY_GROUP_KEYS.length);
  });
});
