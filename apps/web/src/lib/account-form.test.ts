/**
 * Formulärens kontroller, vägen tillbaka efter inloggning och språket på
 * API-anropen. Körs från repots rot, se role-routing.test.ts.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { associationErrors, matchesConfirmWord, sellerErrors } from "./account-form";
import { stripLocalePrefix, withLocale } from "../i18n/paths";
import { safeInternalPath } from "./safe-next";
import { loginAfterSignOut } from "./signed-out";

describe("felen pekar ut fältet", () => {
  it("föreningen: alla tomma fält, i formulärets ordning", () => {
    const errors = associationErrors({ orgName: "", contactName: "  ", email: "a@b", password: "kort" });
    assert.deepEqual(errors, {
      orgName: "orgName",
      contactName: "name",
      email: "email",
      password: "password",
    });
    assert.equal(Object.keys(errors)[0], "orgName");
    assert.deepEqual(
      associationErrors({
        orgName: "Björkens IF",
        contactName: "Bo Ek",
        email: "bo@example.se",
        password: "tolv-tecken-1",
      }),
      {}
    );
  });

  it("säljaren: vårdnadshavaren krävs bara under 18", () => {
    const base = {
      displayName: "Maja Ek",
      email: "maja@example.se",
      password: "tolv-tecken-1",
      guardianName: "",
      guardianEmail: "",
    };
    assert.deepEqual(sellerErrors({ ...base, birthYear: "1990" }, 2026), {});
    assert.deepEqual(sellerErrors({ ...base, birthYear: "2013" }, 2026), {
      guardianName: "guardianName",
      guardianEmail: "guardianEmail",
    });
    assert.deepEqual(sellerErrors({ ...base, birthYear: "20" }, 2026), { birthYear: "birthYear" });
  });

  it("bekräftelseordet godtas med små bokstäver", () => {
    assert.equal(matchesConfirmWord("Radera ", "RADERA"), true);
    assert.equal(matchesConfirmWord("Raderas", "RADERA"), false);
  });
});

describe("vägen efter inloggning", () => {
  const origin = "https://roots.nu";
  it("behåller sökväg, fråga och ankare på den egna sajten", () => {
    assert.equal(safeInternalPath("/portal/order?id=1#rad", origin), "/portal/order?id=1#rad");
    assert.equal(safeInternalPath("/en/lag", origin), "/en/lag");
  });
  it("nekar allt som lämnar sajten", () => {
    for (const raw of [
      null,
      "",
      "lag",
      "https://example.com",
      "//example.com",
      "/\\example.com",
      "/\t/example.com",
      "/\n/example.com",
      "/.//example.com",
      "/%2F%2Fexample.com",
      "/%5cexample.com",
      "javascript:alert(1)",
    ]) {
      assert.equal(safeInternalPath(raw, origin), null, JSON.stringify(raw));
    }
  });
  it("språkbytet gör aldrig en sökväg till en annan sajt", () => {
    for (const raw of [
      "/en//example.com",
      "/en/\\example.com",
      "/sv//example.com/login",
      "/en///example.com",
      "/en/%2Fexample.com",
      "/en/%5cexample.com",
    ]) {
      for (const locale of ["sv", "en"] as const) {
        const wanted = safeInternalPath(raw, origin);
        const next = wanted && safeInternalPath(withLocale(wanted, locale), origin);
        assert.ok(
          next === null || new URL(next, origin).origin === origin,
          `${JSON.stringify(raw)} ${locale} → ${next}`
        );
        assert.ok(!/^\/[/\\]/.test(next ?? "/"), `${raw} ${locale} → ${next}`);
      }
      assert.ok(!/^\/[/\\]/.test(stripLocalePrefix(raw)), raw);
    }
    assert.equal(withLocale("/en/lag?x=1#y", "sv"), "/lag?x=1#y");
    assert.equal(withLocale("/lag", "en"), "/en/lag");
    assert.equal(stripLocalePrefix("/en"), "/");
  });
  it("slut på sessionen leder till inloggningen och tillbaka, bara från inloggade sidor", () => {
    assert.equal(
      loginAfterSignOut({ pathname: "/installningar", search: "?a=1", hash: "#utbetalning" }),
      "/login?next=%2Finstallningar%3Fa%3D1%23utbetalning&utloggad=1"
    );
    assert.equal(
      loginAfterSignOut({ pathname: "/en/lag", search: "", hash: "" }),
      "/en/login?next=%2Fen%2Flag&utloggad=1"
    );
    for (const pathname of ["/", "/shop/maja", "/foreningsliv", "/login"]) {
      assert.equal(loginAfterSignOut({ pathname, search: "", hash: "" }), null, pathname);
    }
  });
});

describe("språket på API-anrop", () => {
  it("det webbläsaren skickar når API:t, och språkkakan rörs inte", async () => {
    const { middleware } = await import("../middleware");
    const localeSent = async (header?: string) => {
      const res = await middleware(
        new NextRequest("https://roots.nu/api/v1/auth/register/association", {
          method: "POST",
          headers: { "accept-language": "en-GB", ...(header ? { "x-roots-locale": header } : {}) },
        })
      );
      assert.equal(res.headers.get("set-cookie"), null);
      return res.headers.get("x-middleware-request-x-roots-locale");
    };
    assert.equal(await localeSent("en"), "en");
    assert.equal(await localeSent("sv"), "sv");
    assert.equal(await localeSent(), "sv");
  });
});
