/**
 * Skriv texterna som ska översättas till JSON-paket.
 *
 *   scripts/i18n/kor.sh ut <mapp>                 alla texter
 *   scripts/i18n/kor.sh ut <mapp> --saknas da     bara det som inte är översatt till danska
 *
 * Paketen är { nyckel: { sv, en } }, högst cirka 45 000 tecken svenska var.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { currentTexts, leavesOf, loadDictionaries, parseLocale, uniqueLeaves, type Leaf } from "./kallor";

const MAX_CHARS = 45_000;

const [target, flag, value] = process.argv.slice(2);
if (!target) throw new Error("Ange mappen paketen ska skrivas till.");
const dir = resolve(target);
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) if (/^paket-\d+\.json$/.test(f)) rmSync(join(dir, f));

const dictionaries = loadDictionaries();
let { first } = uniqueLeaves(dictionaries.flatMap(leavesOf));
if (flag === "--saknas") {
  const locale = parseLocale(value);
  const have = currentTexts(dictionaries, locale);
  first = first.filter(({ key }) => {
    const text = have.get(key);
    return !text || text.startsWith(`[${locale}] `);
  });
}

// Lika stora delar i kodens ordning, så att texter från samma sida följs åt.
const total = first.reduce((sum, leaf) => sum + leaf.sv.length, 0);
const count = Math.max(1, Math.ceil(total / (MAX_CHARS * 0.95)));
const size = total / count;
const packages: Leaf[][] = Array.from({ length: count }, () => []);
let done = 0;
for (const leaf of first) {
  packages[Math.min(count - 1, Math.floor(done / size))].push(leaf);
  done += leaf.sv.length;
}

packages.forEach((leaves, i) => {
  const name = `paket-${String(i + 1).padStart(2, "0")}.json`;
  const json = Object.fromEntries(leaves.map(({ key, sv, en }) => [key, { sv, en }]));
  writeFileSync(join(dir, name), `${JSON.stringify(json, null, 2)}\n`);
  const chars = leaves.reduce((sum, leaf) => sum + leaf.sv.length, 0);
  const areas = [...new Set(leaves.map((leaf) => leaf.key.split("#")[0]))];
  console.log(`${name}  ${leaves.length} texter  ${chars} tecken  ${areas.join(", ")}`);
});
console.log(`Totalt ${first.length} texter, ${total} tecken svenska.`);
