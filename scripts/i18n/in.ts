/**
 * Läs in översatta paket och skriv språkfilerna.
 *
 *   scripts/i18n/kor.sh in da <fil eller mapp> [fler …]
 *
 * Filerna är { nyckel: "översatt text" }. Det som redan är översatt och inte
 * finns i filerna behålls. Det som saknas helt skrivs på engelska med "[da] "
 * framför, så att allt går att bygga; `kontroll` listar det.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
  APPS,
  currentTexts,
  fromRoot,
  isNeutral,
  leavesOf,
  loadDictionaries,
  parseLocale,
  ROOT,
  uniqueLeaves,
  untranslated,
} from "./kallor";
import { isPair, TECHNICAL_KEYS } from "../../packages/contracts/src/index";
import { writeSubtitles } from "./undertexter";

const [localeArg, ...inputs] = process.argv.slice(2);
const locale = parseLocale(localeArg);

const given = new Map<string, string>();
for (const input of inputs) {
  const path = resolve(input);
  const files = statSync(path).isDirectory()
    ? readdirSync(path).filter((f) => f.endsWith(".json")).sort().map((f) => join(path, f))
    : [path];
  for (const file of files) {
    const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    for (const [key, text] of Object.entries(json)) {
      if (typeof text !== "string") throw new Error(`${basename(file)}: ${key} är inte en text`);
      given.set(key, text);
    }
  }
}

const dictionaries = loadDictionaries();
const leaves = dictionaries.flatMap(leavesOf);
const { keyFor } = uniqueLeaves(leaves);
const byKey = new Map(leaves.map((leaf) => [leaf.key, leaf]));
const current = currentTexts(dictionaries, locale);

const unknown = [...given.keys()].filter((key) => !byKey.has(key));
if (unknown.length > 0) {
  console.error(`${unknown.length} okända nycklar, till exempel:\n  ${unknown.slice(0, 10).join("\n  ")}`);
  process.exit(1);
}

/** "35 %" ska inte brytas mellan siffran och tecknet, så mellanslaget är hårt. */
const keepTogether = (text: string) => text.replace(/([\d}]) %/g, "$1\u00a0%");

let missing = 0;
function textFor(key: string): string {
  const leaf = byKey.get(key);
  if (!leaf) throw new Error(`Okänd nyckel: ${key}`);
  // En text som finns på flera ställen lämnas in på det första, men får
  // skrivas för sig på de andra om den behöver låta annorlunda där.
  const first = keyFor.get(key) ?? key;
  const old = current.get(key);
  const mark = untranslated(locale, "");
  const kept = old && !old.startsWith(mark) ? old : undefined;
  const text = given.get(key) ?? given.get(first) ?? kept;
  if (text !== undefined) return keepTogether(text);
  if (isNeutral(leaf.sv, leaf.en)) return leaf.en;
  missing += 1;
  return untranslated(locale, leaf.en);
}

const technical = new Set<string>(TECHNICAL_KEYS);
const property = (key: string) => (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key));

/** Språkfilens värde i förlagans form, eller null när fältet inte är text. */
function print(node: unknown, path: string, indent: string): string | null {
  if (typeof node === "string") return JSON.stringify(textFor(path));
  if (node === null) return "null";
  if (typeof node !== "object") return null;
  const deeper = `${indent}  `;
  if (Array.isArray(node)) {
    const items = node.map((item, i) => print(item, `${path}.${i}`, deeper));
    if (items.some((item) => item === null)) return null;
    return items.length === 0 ? "[]" : `[\n${items.map((item) => `${deeper}${item},`).join("\n")}\n${indent}]`;
  }
  const rows = Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => {
    if (technical.has(key)) return [];
    const printed = print(value, `${path}.${key}`, deeper);
    return printed === null ? [] : [`${deeper}${property(key)}: ${printed},`];
  });
  return rows.length === 0 ? "{}" : `{\n${rows.join("\n")}\n${indent}}`;
}

function printDictionary(node: unknown, path: string, indent: string): string {
  if (isPair(node)) return print(node.en, path, indent) ?? "{}";
  const deeper = `${indent}  `;
  const rows = Object.entries(node as Record<string, unknown>).map(
    ([key, value]) => `${deeper}${property(key)}: ${printDictionary(value, `${path}.${key}`, deeper)},`
  );
  return `{\n${rows.join("\n")}\n${indent}}`;
}

for (const app of APPS) {
  const own = dictionaries.filter((d) => d.app === app);
  if (own.length === 0) continue;
  const dir = join(ROOT, app.i18n, locale);
  mkdirSync(dir, { recursive: true });
  for (const { file, sourcePath, exports } of own) {
    let from = relative(dir, sourcePath).replace(/\.ts$/, "");
    if (!from.startsWith(".")) from = `./${from}`;
    const types = exports.map((e) => e.type).sort().join(", ");
    const body = exports
      .map((e) => `export const ${e.name}: ${e.type} = ${printDictionary(e.value, `${app.name}/${file}#${e.name}`, "")};\n`)
      .join("\n");
    writeFileSync(join(dir, `${file}.ts`), `import type { ${types} } from "${from}";\n\n${body}`);
  }
  const index = own
    .map(({ file, exports }) => `export { ${exports.map((e) => e.name).join(", ")} } from "./${file}";`)
    .join("\n");
  writeFileSync(join(dir, "index.ts"), `${index}\n`);
  console.log(`${fromRoot(dir)}: ${own.length} filer`);
}
writeSubtitles(locale, textFor);
console.log(`${given.size} texter inlästa, ${missing} saknas ännu.`);
