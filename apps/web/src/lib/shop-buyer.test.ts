/**
 * Körs med Nodes inbyggda testkörare från repots rot:
 *
 *   node node_modules/.pnpm/tsx@4.21.0/node_modules/tsx/dist/cli.mjs \
 *     --tsconfig apps/web/tsconfig.json --test apps/web/src/lib/shop-buyer.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSavedBuyer, type CheckoutBuyer } from "./checkout-buyer";
import { cartFromQuery, keepSoldItems } from "./use-cart";
import {
  fetchFailure,
  supportedClubLine,
  todayInSweden,
  upcomingDeliveryDay,
} from "./shop-ordering";

describe("köparens uppgifter mellan kassan och betalningen", () => {
  it("behåller leveranssätt, adress, telefon och meddelande", () => {
    const buyer: CheckoutBuyer = {
      name: "Bea Bakåt",
      email: "bea@example.com",
      phone: "070-111 22 33",
      note: "Ring på",
      deliveryType: "DIRECT",
      address: "Älggatan 3",
      postalCode: "123 45",
      city: "Å",
    };
    assert.deepEqual(parseSavedBuyer(JSON.stringify(buyer)), buyer);
  });

  it("läser den äldre posten med bara namn och e-post", () => {
    const saved = parseSavedBuyer('{"name":"Ann","email":"ann@example.com"}');
    assert.equal(saved.name, "Ann");
    assert.equal(saved.deliveryType, "BULK");
    assert.equal(saved.address, "");
  });

  it("börjar tomt när inget eller något trasigt är sparat", () => {
    for (const raw of [null, "", "{", "null", "[]", '{"name":5,"deliveryType":"X"}']) {
      const saved = parseSavedBuyer(raw);
      assert.equal(saved.name, "");
      assert.equal(saved.deliveryType, "BULK");
    }
  });
});

describe("korgen", () => {
  it("läser varorna ur kassans adress, högst 100 av varje", () => {
    const query = new URLSearchParams("item_a=2&item_b=500&item_c=0&item_d=x&cancelled=1");
    assert.deepEqual(cartFromQuery(query.entries()), { a: 2, b: 100 });
  });

  it("tar bort varor som inte längre säljs", () => {
    assert.deepEqual(keepSoldItems({ a: 1, borta: 3 }, ["a", "b"]), { a: 1 });
    assert.deepEqual(keepSoldItems({ a: 1 }, []), {});
  });
});

describe("besked till köparen", () => {
  it("säger bara att något saknas när servern sagt det", () => {
    assert.equal(fetchFailure(404), "not-found");
    assert.equal(fetchFailure(410), "closed");
    assert.equal(fetchFailure(401), "unauthorized");
    for (const status of [null, 400, 408, 429, 500, 502, 503, 504]) {
      assert.equal(fetchFailure(status), "temporary");
    }
  });

  it("skriver laget och föreningen", () => {
    assert.equal(supportedClubLine("P13", "Lingonvikens IF"), "P13, Lingonvikens IF");
    assert.equal(supportedClubLine(null, "Lingonvikens IF"), "Lingonvikens IF");
    assert.equal(supportedClubLine("Lingonvikens IF", "Lingonvikens IF"), "Lingonvikens IF");
    assert.equal(supportedClubLine(null, undefined), null);
  });

  it("lovar aldrig en leveransdag som har passerat", () => {
    assert.equal(upcomingDeliveryDay("2026-12-10", "sv", "2026-12-21"), null);
    assert.equal(upcomingDeliveryDay("2026-12-21", "sv", "2026-12-21"), "21 december");
    assert.equal(upcomingDeliveryDay("2027-01-15", "en", "2026-12-21"), "15 January");
    assert.equal(upcomingDeliveryDay(null, "sv", "2026-12-21"), null);
  });

  it("räknar dagen i svensk tid", () => {
    assert.equal(todayInSweden(new Date("2026-12-21T23:30:00Z")), "2026-12-22");
  });
});
