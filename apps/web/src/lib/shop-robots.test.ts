/**
 * Säljarnas butiker: robots.txt släpper in robotarna (delningskortet och
 * sökmotorernas `noindex` kräver att sidan hämtas), medan headern
 * X-Robots-Tag håller butikerna borta från sökresultaten. Kassa,
 * bekräftelse och ordersida är fortfarande stängda i robots.txt.
 *
 * Webben har ingen testkörare. Testet använder Nodes inbyggda och körs från
 * repots rot:
 *
 *   node node_modules/.pnpm/tsx@4.21.0/node_modules/tsx/dist/cli.mjs \
 *     --test apps/web/src/lib/shop-robots.test.ts
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import nextConfig from "../../next.config";
import robots from "../app/robots";

/**
 * Googles tolkning av robots.txt: mönstret matchar från början av sökvägen,
 * `*` står för vad som helst, `$` binder till slutet, och den längsta
 * matchande regeln vinner (allow vid lika längd).
 */
function patternToRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

function crawlable(path: string, allow: string[], disallow: string[]): boolean {
  const longest = (patterns: string[]) =>
    Math.max(-1, ...patterns.filter((p) => patternToRegExp(p).test(path)).map((p) => p.length));
  return longest(allow) >= longest(disallow);
}

/** Next:s `source` med `:path*` på slutet, som det används i next.config. */
function sourceMatches(source: string, path: string): boolean {
  const body = source
    .replace(/\/:path\*$/, "")
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${body}(?:/.*)?$`).test(path);
}

const asList = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

describe("robots.txt för butikerna", () => {
  let allow: string[] = [];
  let disallow: string[] = [];

  before(() => {
    process.env.PREVIEW_GATE_DISABLED = "true";
    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules.find((r) => r.userAgent === "*") : rules;
    assert.ok(rule, "regeln för alla robotar saknas");
    allow = asList(rule.allow);
    disallow = asList(rule.disallow);
  });

  it("släpper in robotarna till butiken, på båda språken", () => {
    for (const path of ["/shop/maja-l-1a2b3c", "/en/shop/maja-l-1a2b3c"]) {
      assert.equal(crawlable(path, allow, disallow), true, path);
    }
  });

  it("stänger kassa, bekräftelse och ordersida", () => {
    for (const path of [
      "/shop/maja-l-1a2b3c/kassa",
      "/en/shop/maja-l-1a2b3c/kassa",
      "/shop/maja-l-1a2b3c/bekraftelse",
      "/en/shop/maja-l-1a2b3c/bekraftelse",
      "/shop/maja-l-1a2b3c/order/9f1c",
      "/en/shop/maja-l-1a2b3c/order/9f1c",
    ]) {
      assert.equal(crawlable(path, allow, disallow), false, path);
    }
  });

  it("håller inloggade ytor stängda", () => {
    for (const path of ["/portal/", "/forening/", "/lag/", "/min-shop/", "/login"]) {
      assert.equal(crawlable(path, allow, disallow), false, path);
    }
  });

  it("stänger vårdnadshavarens godkännande, på båda språken", () => {
    for (const path of ["/godkann/abc123", "/en/godkann/abc123"]) {
      assert.equal(crawlable(path, allow, disallow), false, path);
    }
  });

  it("stänger hela sajten medan förhandsgrinden är på", () => {
    process.env.PREVIEW_GATE_DISABLED = "false";
    try {
      const rules = robots().rules;
      const rule = Array.isArray(rules) ? rules[0] : rules;
      assert.deepEqual(asList(rule.disallow), ["/"]);
    } finally {
      process.env.PREVIEW_GATE_DISABLED = "true";
    }
  });
});

describe("X-Robots-Tag på butikerna", () => {
  async function robotsTagFor(path: string): Promise<string | null> {
    const entries = (await nextConfig.headers?.()) ?? [];
    const values = entries
      .filter((entry) => sourceMatches(entry.source, path) || entry.source === "/(.*)")
      .flatMap((entry) => entry.headers)
      .filter((h) => h.key.toLowerCase() === "x-robots-tag")
      .map((h) => h.value);
    return values.length > 0 ? values.join(", ") : null;
  }

  it("säger noindex, nofollow för butiken och allt under den, på båda språken", async () => {
    for (const path of [
      "/shop/maja-l-1a2b3c",
      "/shop/maja-l-1a2b3c/kassa",
      "/shop/maja-l-1a2b3c/order/9f1c",
      "/en/shop/maja-l-1a2b3c",
      "/en/shop/maja-l-1a2b3c/bekraftelse",
    ]) {
      assert.equal(await robotsTagFor(path), "noindex, nofollow", path);
    }
  });

  it("säger noindex, nofollow för vårdnadshavarens godkännande", async () => {
    for (const path of ["/godkann/abc123", "/en/godkann/abc123"]) {
      assert.equal(await robotsTagFor(path), "noindex, nofollow", path);
    }
  });

  it("rör inte de publika sidorna", async () => {
    for (const path of ["/", "/produkter", "/en/produkter", "/shopping", "/sa-fungerar-det"]) {
      assert.equal(await robotsTagFor(path), null, path);
    }
  });
});
