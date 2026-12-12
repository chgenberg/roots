/**
 * Webben har ingen testkörare. Testet använder Nodes inbyggda och körs från
 * repots rot:
 *
 *   node node_modules/.pnpm/tsx@4.21.0/node_modules/tsx/dist/cli.mjs \
 *     --test apps/web/src/lib/proxy-to-backend.test.ts
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { NextRequest } from "next/server";
import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@roots/contracts";
import { clientAddressHeaders, proxyRequestToBackend } from "./proxy-to-backend";

const CLIENT = "203.0.113.7";
const FORGED = "198.51.100.99";
const CLOUDFLARE = "172.64.10.1";
const RAILWAY = "152.55.182.24";
const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";

describe("clientAddressHeaders", () => {
  it("skickar bara den framräknade adressen, inte kedjan", () => {
    const { headers, trace } = clientAddressHeaders(
      new Headers({
        "x-forwarded-for": `${FORGED}, ${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`,
        "cf-connecting-ip": CLIENT,
      }),
      {}
    );
    assert.deepEqual(headers, { "x-forwarded-for": CLIENT });
    assert.equal(trace.source, "cf-connecting-ip");
  });

  it("lägger till adressen och hemligheten när INTERNAL_PROXY_SECRET är satt", () => {
    const { headers } = clientAddressHeaders(
      new Headers({ "x-forwarded-for": `${FORGED}, ${CLIENT}, ${RAILWAY}` }),
      { INTERNAL_PROXY_SECRET: ` ${SECRET} ` }
    );
    assert.deepEqual(headers, {
      "x-forwarded-for": CLIENT,
      [PROXY_SECRET_HEADER]: SECRET,
      [PROXY_CLIENT_IP_HEADER]: CLIENT,
    });
  });

  it("skickar ingen adress när kedjan inte går att lita på", () => {
    assert.deepEqual(clientAddressHeaders(new Headers(), {}).headers, {});
    assert.deepEqual(
      clientAddressHeaders(new Headers({ "x-forwarded-for": RAILWAY }), {
        INTERNAL_PROXY_SECRET: SECRET,
      }).headers,
      { [PROXY_SECRET_HEADER]: SECRET }
    );
  });

  it("låter TRUSTED_PROXY_HOPS styra när den är satt", () => {
    const incoming = new Headers({
      "x-forwarded-for": `${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`,
      "cf-connecting-ip": CLIENT,
    });
    assert.equal(
      clientAddressHeaders(incoming, { TRUSTED_PROXY_HOPS: "1" }).headers["x-forwarded-for"],
      RAILWAY
    );
    assert.equal(
      clientAddressHeaders(incoming, { TRUSTED_PROXY_HOPS: "" }).headers["x-forwarded-for"],
      CLIENT
    );
  });

  it("räknar nät i TRUSTED_PROXY_CIDRS som proxyer", () => {
    const incoming = new Headers({ "x-forwarded-for": `${CLIENT}, ${FORGED}` });
    assert.equal(clientAddressHeaders(incoming, {}).headers["x-forwarded-for"], FORGED);
    assert.equal(
      clientAddressHeaders(incoming, { TRUSTED_PROXY_CIDRS: "198.51.100.0/24" }).headers[
        "x-forwarded-for"
      ],
      CLIENT
    );
  });
});

describe("proxyRequestToBackend", () => {
  const saved = { ...process.env };
  const infoLines: string[] = [];
  const warnLines: string[] = [];
  let sent: { url: string; headers: Headers } | null = null;

  beforeEach(() => {
    sent = null;
    process.env.API_BACKEND_URL = "http://api.test";
    mock.method(globalThis, "fetch", async (url: string | URL, init?: RequestInit) => {
      sent = { url: String(url), headers: new Headers(init?.headers) };
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    });
    mock.method(console, "info", (line: string) => infoLines.push(line));
    mock.method(console, "warn", (line: string) => warnLines.push(line));
  });

  afterEach(() => {
    mock.restoreAll();
    process.env = { ...saved };
  });

  function browserRequest(headers: Record<string, string>) {
    return new NextRequest("https://roots.nu/api/v1/auth/login?x=1", { headers });
  }

  it("släpper aldrig igenom det webbläsaren skriver i adress-headers", async () => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    await proxyRequestToBackend(
      browserRequest({
        "x-forwarded-for": `${FORGED}, ${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`,
        "cf-connecting-ip": CLIENT,
        "x-real-ip": FORGED,
        [PROXY_CLIENT_IP_HEADER]: FORGED,
        [PROXY_SECRET_HEADER]: "gissning",
        "x-roots-locale": "sv",
      }),
      "/v1/auth/login"
    );
    assert.ok(sent);
    assert.equal(sent.url, "http://api.test/v1/auth/login?x=1");
    assert.equal(sent.headers.get("x-forwarded-for"), CLIENT);
    assert.equal(sent.headers.get(PROXY_CLIENT_IP_HEADER), CLIENT);
    assert.equal(sent.headers.get(PROXY_SECRET_HEADER), SECRET);
    assert.equal(sent.headers.get("x-real-ip"), null);
    assert.equal(sent.headers.get("x-roots-locale"), "sv");
  });

  it("skickar varken hemlighet eller egen adress-header utan INTERNAL_PROXY_SECRET", async () => {
    delete process.env.INTERNAL_PROXY_SECRET;
    await proxyRequestToBackend(
      browserRequest({
        "x-forwarded-for": `${FORGED}, ${CLIENT}, ${RAILWAY}`,
        [PROXY_CLIENT_IP_HEADER]: FORGED,
        [PROXY_SECRET_HEADER]: "gissning",
      }),
      "/v1/auth/login"
    );
    assert.ok(sent);
    assert.equal(sent.headers.get("x-forwarded-for"), CLIENT);
    assert.equal(sent.headers.get(PROXY_CLIENT_IP_HEADER), null);
    assert.equal(sent.headers.get(PROXY_SECRET_HEADER), null);
  });

  it("varnar en gång i produktion när INTERNAL_PROXY_SECRET saknas", async () => {
    delete process.env.INTERNAL_PROXY_SECRET;
    Object.assign(process.env, { NODE_ENV: "production" });
    for (let i = 0; i < 3; i += 1) {
      await proxyRequestToBackend(
        browserRequest({ "x-forwarded-for": `${CLIENT}, ${RAILWAY}` }),
        "/v1/auth/login"
      );
    }
    assert.equal(warnLines.length, 1);
    assert.match(warnLines[0], /INTERNAL_PROXY_SECRET saknas/);
  });

  it("loggar kedjans form utan adresser, och bara en gång för alla anrop ovan", async () => {
    for (let i = 0; i < 3; i += 1) {
      await proxyRequestToBackend(
        browserRequest({ "x-forwarded-for": `${CLIENT}, ${RAILWAY}` }),
        "/v1/auth/login"
      );
    }
    assert.equal(infoLines.length, 1);
    const [line] = infoLines;
    assert.equal(
      line,
      '[proxy] klientadress, kedjans form: {"samples":1,"shapes":[{"shape":"4 poster [publik, publik, cloudflare, railway]; cf-connecting-ip finns (samma som post 2); vald: cf-connecting-ip","count":1}],"hemlighet":"satt"}'
    );
    for (const address of [CLIENT, FORGED, CLOUDFLARE, RAILWAY, SECRET]) {
      assert.ok(!line.includes(address));
    }
  });
});
