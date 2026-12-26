/** Språken på webben: ordböckerna, adresserna och formaten. Se README i scripts/i18n. */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { isPair, LOCALES, TRANSLATED_LOCALES } from "@roots/contracts";
import { formatDate, languageName } from "../lib/format";
import { getLocaleFromPathname, stripLocalePrefix, withLocale } from "./paths";

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(" ");

function strings(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => strings(value, `${path}.${key}`));
}

function pairs(node: unknown, path: string): [string, Record<string, unknown>][] {
  if (typeof node !== "object" || node === null || Array.isArray(node)) return [];
  if (isPair(node)) return [[path, node as Record<string, unknown>]];
  return Object.entries(node).flatMap(([key, value]) => pairs(value, `${path}.${key}`));
}

function dictionaries(): [string, Record<string, unknown>][] {
  const dir = join(__dirname, "dictionaries");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  return [...files.map((f) => join(dir, f)), join(__dirname, "../content/guides.ts")].flatMap(
    (path) =>
      Object.entries(require(path) as Record<string, unknown>).flatMap(([name, value]) =>
        pairs(value, name)
      )
  );
}

describe("ordböckerna", () => {
  const all = dictionaries();

  for (const locale of TRANSLATED_LOCALES) {
    it(`har samma nycklar och platshållare på ${locale} som på engelska`, () => {
      assert.ok(all.length > 80);
      const wrong: string[] = [];
      for (const [path, byLocale] of all) {
        const own = new Map(strings(byLocale[locale]));
        const swedish = new Map(strings(byLocale.sv));
        for (const [key, en] of strings(byLocale.en)) {
          const text = own.get(key);
          if (text === undefined || (text === "" && en !== "")) wrong.push(`${path}${key}: saknas`);
          else if (![en, swedish.get(key) ?? ""].map(placeholders).includes(placeholders(text))) {
            wrong.push(`${path}${key}: ${placeholders(en)} mot ${placeholders(text)}`);
          }
        }
      }
      assert.deepEqual(wrong, []);
    });
  }
});

describe("adresserna", () => {
  it("svenska saknar prefix, de andra har sitt", () => {
    assert.deepEqual(
      LOCALES.map((locale) => withLocale("/shop/maja-l?ref=1#kop", locale)),
      [
        "/shop/maja-l?ref=1#kop",
        "/en/shop/maja-l?ref=1#kop",
        "/da/shop/maja-l?ref=1#kop",
        "/no/shop/maja-l?ref=1#kop",
        "/fi/shop/maja-l?ref=1#kop",
      ]
    );
  });

  it("byter mellan språken utan att lägga prefix på prefix", () => {
    for (const from of LOCALES) {
      const path = withLocale("/portal/kundordrar", from);
      assert.equal(getLocaleFromPathname(path), from);
      assert.equal(stripLocalePrefix(path), "/portal/kundordrar");
      for (const to of LOCALES) {
        assert.equal(withLocale(path, to), withLocale("/portal/kundordrar", to));
      }
    }
  });

  it("tar inte ett ord som börjar likadant för ett språk", () => {
    assert.equal(getLocaleFromPathname("/nojd"), "sv");
    assert.equal(stripLocalePrefix("/finans"), "/finans");
    assert.equal(stripLocalePrefix("/no//example.com"), "/example.com");
  });
});

describe("formaten", () => {
  it("skriver ett datum på varje språk", () => {
    assert.deepEqual(
      LOCALES.map((locale) => formatDate("2026-12-24", locale)),
      ["2026-12-24", "24 Dec 2026", "24. dec. 2026", "24. des. 2026", "24.12.2026"]
    );
  });

  it("kallar språken vid deras vanliga namn", () => {
    assert.deepEqual(
      LOCALES.map((language) => languageName(language, "sv")),
      ["svenska", "engelska", "danska", "norska", "finska"]
    );
  });
});
