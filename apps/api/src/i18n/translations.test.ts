import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES, isPair } from "@roots/contracts";
import { fromSwedish } from "./translations";

const dir = join(__dirname, "texts");
const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
const modules = await Promise.all(
  files.map(async (file) => [file, (await import(join(dir, file))) as Record<string, unknown>] as const)
);

type Leaf = { path: string; byLocale: Record<string, unknown> };

function pairs(node: unknown, path: string): Leaf[] {
  if (typeof node !== "object" || node === null || Array.isArray(node)) return [];
  if (isPair(node)) return [{ path, byLocale: node as Record<string, unknown> }];
  return Object.entries(node).flatMap(([key, value]) => pairs(value, `${path}.${key}`));
}

function strings(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => strings(value, `${path}.${key}`));
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(" ");

const all = modules.flatMap(([file, module]) =>
  Object.entries(module).flatMap(([name, value]) => pairs(value, `${file}#${name}`))
);

describe("ordböckerna i API:t", () => {
  it("hittar texterna", () => {
    expect(all.length).toBeGreaterThan(400);
  });

  it.each(LOCALES)("har samma nycklar och platshållare på %s som på engelska", (locale) => {
    const wrong: string[] = [];
    for (const { path, byLocale } of all) {
      const english = strings(byLocale.en);
      const own = new Map(strings(byLocale[locale]));
      const swedish = new Map(strings(byLocale.sv));
      for (const [key, en] of english) {
        const text = own.get(key);
        if (text === undefined || (text === "" && en !== "")) wrong.push(`${path}${key}: saknas`);
        else if (
          placeholders(text) !== placeholders(en) &&
          placeholders(text) !== placeholders(swedish.get(key) ?? "")
        ) {
          wrong.push(`${path}${key}: ${placeholders(en)} mot ${placeholders(text)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("fromSwedish", () => {
  const swedish = { paused: "Mejl är pausade" };
  const danish = { paused: "Mails er sat på pause" };

  it("byter bara texter som finns i ordboken", () => {
    expect(fromSwedish(danish, swedish, "Mejl är pausade")).toBe("Mails er sat på pause");
    expect(fromSwedish(danish, swedish, "Något någon skrivit")).toBe("Något någon skrivit");
    expect(fromSwedish(danish, swedish, null)).toBeNull();
  });
});
