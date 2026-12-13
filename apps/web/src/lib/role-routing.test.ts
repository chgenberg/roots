/**
 * Varje roll hamnar på sin egen startsida: förenings-, lag- och
 * säljarsidorna släpper bara in sin egen roll, och den som redan är
 * inloggad och öppnar /login skickas vidare.
 *
 * Webben har ingen testkörare. Testet använder Nodes inbyggda och körs från
 * repots rot:
 *
 *   node node_modules/.pnpm/tsx@4.21.0/node_modules/tsx/dist/cli.mjs \
 *     --tsconfig apps/web/tsconfig.json --test apps/web/src/lib/role-routing.test.ts
 *
 * (`--tsconfig` behövs för webbens `@/`-sökvägar.)
 */
import assert from "node:assert/strict";
import { afterEach, before, describe, it, mock } from "node:test";
import { NextRequest } from "next/server";

let middleware: typeof import("../middleware")["middleware"];

before(async () => {
  process.env.PREVIEW_GATE_DISABLED = "true";
  process.env.API_BACKEND_URL = "http://api.test";
  ({ middleware } = await import("../middleware"));
});

afterEach(() => {
  mock.restoreAll();
});

/** API:ts svar på auth.me för den inloggade, eller ett felsvar. */
function signedInAs(role: string | null, status = 200) {
  mock.method(globalThis, "fetch", async () =>
    new Response(
      JSON.stringify({ result: { data: { json: { role, email: "test@roots-test.local" } } } }),
      { status, headers: { "content-type": "application/json" } }
    )
  );
}

async function visit(path: string, withSession = true) {
  const req = new NextRequest(`https://roots.nu${path}`, {
    headers: withSession ? { cookie: "rootsSessionId=abc" } : {},
  });
  const res = await middleware(req);
  const location = res.headers.get("location");
  return {
    status: res.status,
    location: location ? new URL(location).pathname : null,
  };
}

describe("rollernas sidor", () => {
  const cases: Array<[role: string, path: string, home: string]> = [
    ["INTERNAL_ADMIN", "/forening", "/portal"],
    ["INTERNAL_ADMIN", "/forening/avrakning", "/portal"],
    ["INTERNAL_ADMIN", "/lag", "/portal"],
    ["INTERNAL_ADMIN", "/min-shop", "/portal"],
    ["ASSOCIATION_ADMIN", "/lag", "/forening"],
    ["ASSOCIATION_ADMIN", "/min-shop", "/forening"],
    ["TEAM_LEADER", "/min-shop", "/lag"],
    ["TEAM_LEADER", "/forening", "/lag"],
    ["SELLER", "/lag", "/min-shop"],
    ["SELLER", "/forening", "/min-shop"],
  ];

  for (const [role, path, home] of cases) {
    it(`${role} på ${path} skickas till ${home}`, async () => {
      signedInAs(role);
      const res = await visit(path);
      assert.equal(res.status, 307);
      assert.equal(res.location, home);
    });
  }

  it("behåller språket när rollen skickas vidare", async () => {
    signedInAs("INTERNAL_ADMIN");
    assert.equal((await visit("/en/lag")).location, "/en/portal");
  });

  it("släpper in varje roll på sin egen sida", async () => {
    for (const [role, path] of [
      ["ASSOCIATION_ADMIN", "/forening/avrakning"],
      ["TEAM_LEADER", "/lag"],
      ["SELLER", "/min-shop"],
    ] as const) {
      signedInAs(role);
      const res = await visit(path);
      assert.equal(res.location, null, `${role} ${path}`);
      mock.restoreAll();
    }
  });

  it("skickar den som inte är inloggad till inloggningen", async () => {
    const res = await visit("/lag", false);
    assert.equal(res.location, "/login");
  });
});

describe("vårdnadshavarens godkännande", () => {
  it("nås utan inloggning och utan förhandslösenordet", async () => {
    process.env.PREVIEW_GATE_DISABLED = "false";
    process.env.SITE_PREVIEW_PASSWORD = "test-losenord";
    try {
      const rewriteFor = async (path: string) => {
        const res = await middleware(new NextRequest(`https://roots.nu${path}`));
        assert.equal(res.headers.get("location"), null, path);
        return res.headers.get("x-middleware-rewrite") ?? "";
      };
      for (const path of ["/godkann/abc123", "/en/godkann/abc123"]) {
        assert.doesNotMatch(await rewriteFor(path), /preview-gate/, path);
      }
      // Kontroll: en vanlig sida hamnar fortfarande bakom grinden.
      assert.match(await rewriteFor("/produkter"), /preview-gate/);
    } finally {
      process.env.PREVIEW_GATE_DISABLED = "true";
      delete process.env.SITE_PREVIEW_PASSWORD;
    }
  });
});

describe("/login för den som redan är inloggad", () => {
  for (const [role, home] of [
    ["INTERNAL_ADMIN", "/portal"],
    ["ASSOCIATION_ADMIN", "/forening"],
    ["TEAM_LEADER", "/lag"],
    ["SELLER", "/min-shop"],
  ] as const) {
    it(`${role} skickas till ${home}`, async () => {
      signedInAs(role);
      const res = await visit("/login");
      assert.equal(res.location, home);
    });
  }

  it("visar inloggningen utan session, med utgången session och när API:t inte svarar", async () => {
    assert.equal((await visit("/login", false)).location, null);

    signedInAs(null, 401);
    assert.equal((await visit("/login")).location, null);
    mock.restoreAll();

    mock.method(globalThis, "fetch", async () => {
      throw new Error("nätverksfel");
    });
    assert.equal((await visit("/login")).location, null);
  });
});
