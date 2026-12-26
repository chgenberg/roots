/**
 * Alla texter på sajten, i mejlen och i API:t, hittade i koden.
 *
 * En ordbok är en `const xSource = { sv, en }` med `export type XTexts` och
 * `export const x` bredvid. Den behöver inte anmälas någonstans: lägg filen i
 * någon av mapparna i APPS så kommer den med i nästa `ut`.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  isPair,
  TECHNICAL_KEYS,
  TRANSLATED_LOCALES,
  type TranslatedLocale,
} from "../../packages/contracts/src/index";

export const ROOT = resolve(__dirname, "../..");

type App = {
  name: string;
  /** Mappen där språkfilerna ligger: `<i18n>/da/shop.ts`. */
  i18n: string;
  /** Mappar eller filer där ordböckerna ligger. */
  sources: string[];
};

export const APPS: App[] = [
  {
    name: "webb",
    i18n: "apps/web/src/i18n",
    sources: [
      "apps/web/src/i18n/dictionaries",
      "apps/web/src/content/guides.ts",
      "apps/web/src/content/clubs.ts",
    ],
  },
  { name: "api", i18n: "apps/api/src/i18n", sources: ["apps/api/src/i18n/texts"] },
];

export type Dictionary = {
  app: App;
  /** Filen utan ändelse: `shop`. Språkfilen heter likadant. */
  file: string;
  sourcePath: string;
  exports: { name: string; type: string; value: unknown }[];
};

export type Leaf = {
  /** `webb/shop#shop.footer.terms` */
  key: string;
  sv: string;
  en: string;
};

export function loadDictionaries(): Dictionary[] {
  const result: Dictionary[] = [];
  for (const app of APPS) {
    const files = app.sources.flatMap((source) => {
      const path = join(ROOT, source);
      if (!existsSync(path)) return [];
      return source.endsWith(".ts")
        ? [path]
        : readdirSync(path)
            .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
            .sort()
            .map((f) => join(path, f));
    });
    for (const path of files) {
      const code = readFileSync(path, "utf8");
      const found = [...code.matchAll(/export type (\w+)Texts =\s*Texts<\s*typeof (\w+)Source\s*>/g)];
      if (found.length === 0) continue;
      const module = require(path) as Record<string, unknown>;
      result.push({
        app,
        file: path.replace(/^.*\//, "").replace(/\.ts$/, ""),
        sourcePath: path,
        exports: found.map(([, type, name]) => {
          if (!(name in module)) throw new Error(`${path}: ${name} exporteras inte`);
          return { name, type: `${type}Texts`, value: module[name] };
        }),
      });
    }
  }
  return result;
}

const technical = new Set<string>(TECHNICAL_KEYS);
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

/** Text som är likadan på alla språk: siffror, mått, skiljetecken. */
export function isNeutral(sv: string, en: string): boolean {
  return sv === en && !/\p{L}{2}/u.test(sv.replace(/\bml\b|\{\w+\}|https?:\S+|\S+@\S+|XXXXXX-XXXX|XXX/g, ""));
}

/** Gå igenom förlagans form. Tekniska fält och tal hoppas över. */
export function walkText(
  node: unknown,
  sv: unknown,
  path: string,
  visit: (path: string, sv: string, en: string) => void
): void {
  if (typeof node === "string") return visit(path, String(sv), node);
  if (Array.isArray(node)) {
    node.forEach((item, i) => walkText(item, (sv as unknown[])?.[i], `${path}.${i}`, visit));
    return;
  }
  if (!isObject(node)) return;
  for (const [key, value] of Object.entries(node)) {
    if (technical.has(key)) continue;
    walkText(value, (sv as Record<string, unknown>)?.[key], `${path}.${key}`, visit);
  }
}

export function walkPairs(
  node: unknown,
  path: string,
  visit: (path: string, pair: { sv: unknown; en: unknown }) => void
): void {
  if (!isObject(node) || Array.isArray(node)) return;
  if (isPair(node)) return visit(path, node);
  for (const [key, value] of Object.entries(node)) walkPairs(value, `${path}.${key}`, visit);
}

export function leavesOf(dictionary: Dictionary): Leaf[] {
  const leaves: Leaf[] = [];
  for (const { name, value } of dictionary.exports) {
    walkPairs(value, `${dictionary.app.name}/${dictionary.file}#${name}`, (path, pair) =>
      walkText(pair.en, pair.sv, path, (key, sv, en) => leaves.push({ key, sv, en }))
    );
  }
  return leaves;
}

/** Samma svenska och engelska på flera ställen översätts en gång. */
export function uniqueLeaves(leaves: Leaf[]): { first: Leaf[]; keyFor: Map<string, string> } {
  const seen = new Map<string, string>();
  const first: Leaf[] = [];
  const keyFor = new Map<string, string>();
  for (const leaf of leaves) {
    const id = `${leaf.sv}\u0000${leaf.en}`;
    const known = seen.get(id);
    if (known) {
      keyFor.set(leaf.key, known);
      continue;
    }
    seen.set(id, leaf.key);
    keyFor.set(leaf.key, leaf.key);
    if (!isNeutral(leaf.sv, leaf.en)) first.push(leaf);
  }
  return { first, keyFor };
}

/** Texterna som ligger i språkfilerna nu, per nyckel. Tomt om filen saknas. */
export function currentTexts(
  dictionaries: Dictionary[],
  locale: TranslatedLocale
): Map<string, string> {
  const texts = new Map<string, string>();
  for (const dictionary of dictionaries) {
    const path = join(ROOT, dictionary.app.i18n, locale, `${dictionary.file}.ts`);
    if (!existsSync(path)) continue;
    const module = require(path) as Record<string, unknown>;
    for (const { name } of dictionary.exports) {
      const collect = (node: unknown, key: string): void => {
        if (typeof node === "string") texts.set(key, node);
        else if (isObject(node))
          for (const [k, v] of Object.entries(node)) collect(v, `${key}.${k}`);
      };
      collect(module[name], `${dictionary.app.name}/${dictionary.file}#${name}`);
    }
  }
  return texts;
}

export function parseLocale(value: string | undefined): TranslatedLocale {
  if ((TRANSLATED_LOCALES as readonly string[]).includes(value ?? "")) {
    return value as TranslatedLocale;
  }
  throw new Error(`Ange språk: ${TRANSLATED_LOCALES.join(", ")}`);
}

export const fromRoot = (path: string) => relative(ROOT, path);
/** Text som ännu inte är översatt börjar så här i språkfilen. */
export const untranslated = (locale: TranslatedLocale, en: string) => `[${locale}] ${en}`;
