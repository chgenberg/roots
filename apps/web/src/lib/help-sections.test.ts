/**
 * Körs från repots rot, se shop-robots.test.ts för kommandot.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pages } from "../i18n/dictionaries/pages";
import { helpSectionsFor } from "./help-sections";

const sections = pages.hjalp.sv.sections.map((s) => ({ id: s.id, roles: [] as string[] }));
const ids = (role: string) => helpSectionsFor(sections, role).map((s) => s.id);
const open = ["seller", "team-leader", "association", "general"];

describe("hjälpsidans avsnitt", () => {
  it("visar bara de öppna avsnitten för utloggade och säljare", () => {
    assert.deepEqual(ids("PUBLIC"), open);
    assert.deepEqual(ids("SELLER"), open);
  });

  it("visar personalens avsnitt bara för rätt roll", () => {
    assert.ok(ids("SALES_REP").includes("sales"));
    assert.ok(!ids("SALES_REP").includes("internal"));
    assert.ok(ids("INTERNAL_ADMIN").includes("internal"));
    assert.ok(ids("CLUB_ADMIN").includes("club"));
  });

  it("lägger det egna avsnittet först", () => {
    const own = helpSectionsFor(
      [{ id: "general", roles: [] }, { id: "sales", roles: ["SALES_REP"] }],
      "SALES_REP"
    );
    assert.equal(own[0]?.id, "sales");
  });

  it("lovar ingenting om EU-lagring eller svar inom ett dygn", () => {
    for (const locale of ["sv", "en"] as const) {
      const text = JSON.stringify(pages.hjalp[locale]);
      assert.doesNotMatch(text, /inom EU|within the EU|24 timmar|24 hours|ASM|abonnemang|subscription|Sentry|seed-demo/);
    }
  });
});
