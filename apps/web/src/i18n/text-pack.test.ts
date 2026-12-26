/**
 * Språkpaketen till webbläsaren. En ordbok som en klientkomponent läser men
 * som saknas i paketet visas på engelska i webbläsaren, trots att servern
 * ritat den på danska. Därför följs importerna här.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { localize, TRANSLATED_LOCALES } from "@roots/contracts";
import * as da from "./da";
import { textAreaFor } from "./text-area";
import { textPack } from "./text-pack";

const src = resolve(__dirname, "..");
const read = (area: "publik" | "inloggad") => {
  const window: { __rootsTexts?: Record<string, Record<string, unknown>> } = {};
  new Function("window", textPack("da", area).body)(window);
  return window.__rootsTexts?.da ?? {};
};

type Module = { client: boolean; imports: { path: string; names: string[] }[] };

function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? join(src, spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(from), spec)
      : null;
  if (!base) return null;
  const hit = [".ts", ".tsx", "/index.ts", "/index.tsx", ""].find(
    (end) => existsSync(base + end) && statSync(base + end).isFile()
  );
  return hit === undefined ? null : base + hit;
}

const modules = new Map<string, Module>();
for (const file of readdirSync(src, { recursive: true }) as string[]) {
  const path = join(src, file);
  if (!/\.tsx?$/.test(file) || file.includes(".test.")) continue;
  const code = readFileSync(path, "utf8");
  const imports = [
    ...code.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\s)([^;]*?)from\s+"([^"]+)"/g),
    ...[...code.matchAll(/import\(\s*"([^"]+)"\s*\)/g)].map((m) => [m[0], "", m[1]]),
  ].flatMap(([, what, spec]) => {
    const names = what
      .replace(/[{}\n]/g, " ")
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length > 0 && names.every((n) => n.startsWith("type "))) return [];
    const target = resolveImport(path, spec);
    return target ? [{ path: target, names: names.map((n) => n.split(" as ")[0].trim()) }] : [];
  });
  modules.set(path, { client: /^\s*(\/\*[\s\S]*?\*\/\s*)?"use client"/.test(code), imports });
}

/** Ordböckerna som en sida läser i webbläsaren: namnet → filen som läser den. */
function readInBrowser(page: string): Map<string, string> {
  const found = new Map<string, string>();
  const seen = new Set<string>();
  const walk = (path: string, inherited: boolean) => {
    const module = modules.get(path);
    if (!module) return;
    const client = inherited || module.client;
    if (seen.has(`${path}${client}`)) return;
    seen.add(`${path}${client}`);
    for (const { path: target, names } of module.imports) {
      if (/\/i18n\/dictionaries\/|\/content\/(guides|clubs)\.ts$/.test(target)) {
        if (client) for (const name of names) found.set(name, relative(src, path));
      } else if (!/\/i18n\/(da|no|fi|text-pack|translation)/.test(target)) {
        walk(target, client);
      }
    }
  };
  walk(page, false);
  return found;
}

describe("språkpaketen", () => {
  it("har varje ordbok som sidorna läser i webbläsaren", () => {
    const publik = read("publik");
    const signedIn = { ...publik, ...read("inloggad") };
    const dictionaries = new Set(Object.keys(da));
    const missing = new Set<string>();
    for (const page of modules.keys()) {
      if (!/\/app\/.*(page|layout|error|not-found|loading)\.tsx$/.test(page)) continue;
      const folder = `/${relative(join(src, "app"), dirname(page))}`;
      const route = folder.replace(/\/\([^/]+\)/g, "") || "/";
      // Alla sidor i de två grupperna är inloggade; layouten ligger ett steg upp.
      const signedInGroup = /^\/\((?:fundraising|portal)\)/.test(folder);
      const pack = signedInGroup || textAreaFor(route) === "inloggad" ? signedIn : publik;
      for (const [name, reader] of readInBrowser(page)) {
        if (dictionaries.has(name) && !(name in pack)) missing.add(`${name}: ${reader} (${route})`);
      }
    }
    assert.deepEqual([...missing].sort(), []);
  });

  it("räknar varje sida i de inloggade grupperna som inloggad", () => {
    for (const page of modules.keys()) {
      const match = /\/app\/\((?:fundraising|portal)\)(\/.+)\/page\.tsx$/.exec(page);
      if (match) assert.equal(textAreaFor(match[1]), "inloggad", match[1]);
    }
  });

  it("skickar inte de inloggades texter till besökare", () => {
    assert.ok(!("portalPages" in read("publik")));
    assert.ok("portalPages" in read("inloggad"));
    assert.ok(!("shop" in read("inloggad")));
  });

  it("får en ny adress när texten ändras och är olika per språk", () => {
    const versions = TRANSLATED_LOCALES.map((locale) => textPack(locale, "publik").version);
    assert.equal(new Set(versions).size, TRANSLATED_LOCALES.length);
  });

  it("låter inte engelskan fastna när paketet kommer fram senare", () => {
    let texts: Record<string, unknown> | undefined = { publik: { hej: "Hej" } };
    const book = localize(
      { portal: { salj: { sv: "Sälj", en: "Sell" } } },
      () => texts
    );
    assert.equal(book.portal.salj.da, "Sell");
    texts = { portal: { salj: "Sælg" } };
    assert.equal(book.portal.salj.da, "Sælg");
  });
});
