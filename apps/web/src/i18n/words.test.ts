/** Ord som koden själv sätter ihop eller jämför: genitiv, antal och bekräftelseordet. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatPercent, formatSek, LOCALES } from "@roots/contracts";
import { defaultCampaignName } from "../../../api/src/i18n/texts/demo-data";
import { errors } from "../../../api/src/i18n/texts/errors";
import { countOf } from "../lib/format";
import { associationFinance } from "./dictionaries/association-finance";
import { clubGenitive } from "./dictionaries/demo";
import { fundraisingPages } from "./dictionaries/fundraising-pages";
import { portalPages } from "./dictionaries/portal-pages";
import { translationsFor } from "./translation-source";

describe("genitiv", () => {
  const cases = {
    "Kullaviks IF": ["Kullaviks IF:s", "Kullaviks IF's", "Kullaviks IF's", "Kullaviks IFs", "Kullaviks IF:n"],
    "Umeå Ridklubb": ["Umeå Ridklubbs", "Umeå Ridklubb's", "Umeå Ridklubbs", "Umeå Ridklubbs", "Umeå Ridklubbin"],
    Tallmora: ["Tallmoras", "Tallmora's", "Tallmoras", "Tallmoras", "Tallmoran"],
    Roots: ["Roots", "Roots'", "Roots'", "Roots'", "Rootsin"],
    "7B": ["7B:s", "7B's", "7B's", "7Bs", "7B:n"],
    P14: ["P14:s", "P14's", "P14's", "P14s", "P14:n"],
  };
  for (const [club, expected] of Object.entries(cases)) {
    it(club, () => assert.deepEqual(LOCALES.map((l) => clubGenitive(club, l)), expected));
  }
});

describe("antal paket", () => {
  it("har singular och plural på alla språk", () => {
    const shown = LOCALES.map((l) => {
      const { packageSingular, packagePlural } = fundraisingPages.common[l];
      return [1, 2].map((n) => countOf(n, packageSingular, packagePlural, l)).join(", ");
    });
    assert.deepEqual(shown, [
      "1 paket, 2 paket",
      "1 pack, 2 packs",
      "1 pakke, 2 pakker",
      "1 pakke, 2 pakker",
      "1 paketti, 2 pakettia",
    ]);
  });
});

describe("ordet som bekräftar att kontot raderas", () => {
  for (const locale of LOCALES) {
    it(`är samma i formuläret och i API:t på ${locale}`, () => {
      const t = portalPages.installningar[locale];
      const word = t.delConfirmWord;
      assert.equal(word, word.toUpperCase());
      assert.equal(errors.deleteWord[locale], word);
      for (const text of [t.delConfirmLabel, t.delConfirmMismatch, errors.confirmDeleteWord[locale]]) {
        assert.ok(text.includes(word), text);
      }
    });
  }
});

describe("belopp och procent", () => {
  it("procenten hålls ihop, beloppet får brytas före valutan", () => {
    for (const l of ["da", "no", "fi"] as const) {
      assert.equal(formatSek(399, l), "399 SEK");
      assert.equal(formatPercent(35, l), "35\u00a0%");
      assert.doesNotMatch(JSON.stringify(translationsFor(l)), /[\d}] %/);
    }
  });
});

describe("kampanjens standardnamn", () => {
  it("är samma i snabbstarten och i API:t", () => {
    for (const l of LOCALES) {
      const { defaultName, spring, autumn } = associationFinance.quickStartPurpose[l];
      assert.equal(defaultName.replace("{season}", spring), defaultCampaignName[l].spring);
      assert.equal(defaultName.replace("{season}", autumn), defaultCampaignName[l].autumn);
    }
  });
});
