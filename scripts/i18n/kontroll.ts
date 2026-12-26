/**
 * Jämför översättningarna med förlagan.
 *
 *   scripts/i18n/kor.sh kontroll da                språkfilerna i koden
 *   scripts/i18n/kor.sh kontroll da <fil …>        lösa paket, innan de läses in
 *   … --paket <fil>                                 säg till om en nyckel ur paketet saknas
 *
 * Fel ger felkod 1. "Samma som" är bara en lista att titta på.
 */
import { readFileSync } from "node:fs";
import { currentTexts, isNeutral, leavesOf, loadDictionaries, parseLocale, uniqueLeaves } from "./kallor";

const [localeArg, ...args] = process.argv.slice(2);
const at = args.indexOf("--paket");
const packFile = at === -1 ? null : args.splice(at, 2)[1];
if (packFile === undefined) throw new Error("--paket behöver en fil");
const files = args;
const locale = parseLocale(localeArg);

const dictionaries = loadDictionaries();
const leaves = dictionaries.flatMap(leavesOf);
const byKey = new Map(leaves.map((leaf) => [leaf.key, leaf]));

const texts = files.length === 0 ? currentTexts(dictionaries, locale) : new Map<string, string>();
for (const file of files) {
  const json = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  for (const [key, text] of Object.entries(json)) texts.set(key, typeof text === "string" ? text : "");
}

/** {namn} ska stå lika många gånger, men får byta plats. */
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(" ");
/** Taggar, markdown, länkhakar, radbrytningar och adresser. */
const marks = (s: string) =>
  (s.match(/<\/?[a-z][^>]*>|\*\*|`|\]\([^)]*\)|\[|\n|https?:\/\/[^\s)"]+|[\w.]+@roots\.nu/gi) ?? []).sort().join(" ");

const FORBIDDEN: [RegExp, string][] = [
  [/roots\s+shampoo|roots\s+sjampo|roots\s+hoitoshampoo/i, "produkten heter Roots Schampoo"],
  [/roots\.(se|dk|no|fi)\b/i, "domänen är roots.nu"],
  [/\bswish|mobile\s?pay|\bvipps\b/i, "bara kort i kassan"],
  [/\bkontanter?\b|\bkontant|käteis/i, "kontanter nämns inte"],
  [/newwave|new wave/i, "får inte nämnas"],
  [/\b(AI-assistent|assistenten|assistentti)\b/i, "heter agenten"],
];

type Problem = { key: string; what: string; text?: string };
const errors: Problem[] = [];
const same: Problem[] = [];

const inPack = packFile ? Object.keys(JSON.parse(readFileSync(packFile, "utf8")) as object) : [];
const expected =
  files.length === 0 ? leaves.map((leaf) => leaf.key) : [...new Set([...inPack, ...texts.keys()])];
for (const key of expected) {
  const leaf = byKey.get(key);
  const text = texts.get(key);
  if (!leaf) {
    errors.push({ key, what: "okänd nyckel" });
    continue;
  }
  if (text === undefined) {
    errors.push({ key, what: "saknas" });
    continue;
  }
  if (text.trim() === "" && leaf.en.trim() !== "") {
    errors.push({ key, what: "tom" });
    continue;
  }
  if (text.startsWith(`[${locale}] `)) {
    errors.push({ key, what: "inte översatt" });
    continue;
  }
  // Förlagorna får skilja sig åt sinsemellan. Översättningen ska följa en av dem.
  for (const [what, of] of [["platshållare", placeholders], ["märken", marks]] as const) {
    if (of(text) !== of(leaf.en) && of(text) !== of(leaf.sv)) {
      errors.push({ key, what: `${what} skiljer: ${JSON.stringify(of(leaf.en))} mot ${JSON.stringify(of(text))}`, text });
    }
  }
  if (/\.fileName$|#ui\.file[A-Z]\w*$/.test(key) && !/^[A-Za-z0-9-]+$/.test(text)) {
    errors.push({ key, what: "filnamn: bara a–z, siffror och bindestreck", text });
  }
  for (const [pattern, why] of FORBIDDEN) {
    if (pattern.test(text) && !pattern.test(leaf.sv)) errors.push({ key, what: `förbjudet ord (${why})`, text });
  }
  if (leaf.sv.length > 3 && !isNeutral(leaf.sv, leaf.en)) {
    if (text === leaf.sv) same.push({ key, what: "samma som svenskan", text });
    else if (text === leaf.en) same.push({ key, what: "samma som engelskan", text });
  }
}

const { first } = uniqueLeaves(leaves);
const groups = new Map<string, number>();
for (const { what } of errors) {
  const kind = what.split(":")[0];
  groups.set(kind, (groups.get(kind) ?? 0) + 1);
}
for (const { key, what, text } of errors.filter((e) => e.what !== "inte översatt").slice(0, 200)) {
  console.log(`FEL  ${key}\n     ${what}${text ? `\n     ${JSON.stringify(text)}` : ""}`);
}
for (const { key, what, text } of same) console.log(`?    ${key}: ${what}: ${JSON.stringify(text)}`);
console.log(
  `\n${expected.length} texter (${first.length} olika). Fel: ${
    errors.length === 0 ? "inga" : [...groups].map(([k, n]) => `${n} ${k}`).join(", ")
  }. ${same.length} likadana som förlagan.`
);
process.exit(errors.length === 0 ? 0 : 1);
