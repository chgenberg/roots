import { describe, expect, it } from "vitest";
import { isValidEmail, nameProblem, normalizeEmail, normalizeName } from "@roots/contracts";
import { accountIdentityError, optionalFieldsError, optionalText } from "./account-input";

describe("e-post och namn vid registrering", () => {
  it("godtar vanliga adresser, även med mellanslag runt och svensk domän", () => {
    for (const email of ["kim@gmail.com", " Kim.Aspen+lag@mail.example.se ", "info@åre-if.se"]) {
      expect(isValidEmail(email), email).toBe(true);
    }
    expect(normalizeEmail(" Kim@Gmail.com ")).toBe("kim@gmail.com");
  });

  it("nekar adresser som inte går att logga in med eller mejla till", () => {
    for (const email of [
      "",
      "bo utan snabel",
      "sam.asp gmail.com",
      "dani.salgen(snabel-a)natt.example.com",
      "kim.aspen@gmail",
      "kim@@gmail.com",
      "kim@gmail.com,bo@gmail.com",
      "åsa@example.se",
      "kim@gmail..com",
      `${"a".repeat(250)}@x.se`,
      null,
      { toString: () => "a@b.se" },
    ]) {
      expect(isValidEmail(email), String(email)).toBe(false);
    }
  });

  it("kräver minst två tecken i namnet och räknar inte mellanslag", () => {
    expect(nameProblem("     ")).toBe("missing");
    expect(nameProblem(" A ")).toBe("missing");
    expect(nameProblem("Bo")).toBeNull();
    expect(nameProblem("x".repeat(121))).toBe("tooLong");
    expect(normalizeName("  Åsa   Ek\n")).toBe("Åsa Ek");
    expect(normalizeName("\u200BÅsa\u202E Ek\uFEFF")).toBe("Åsa Ek");
    expect(nameProblem("\u200B\u200C\u200D\u2060")).toBe("missing");
    expect(nameProblem("\u3164\u115F\u1160\uFFA0\u2800")).toBe("missing");
    expect(nameProblem("F13 Röd & Blå")).toBeNull();
  });

  it("säger vilket fält som är fel, på användarens språk", () => {
    const names = [{ field: "orgName", value: " ", missingKey: "enterClubName" as const }];
    expect(accountIdentityError("sv", names, "a@b.se")).toEqual({
      field: "orgName",
      error: "Skriv föreningens namn, minst två tecken.",
    });
    expect(accountIdentityError("en", [], "fel")).toEqual({
      field: "email",
      error: "Check the email address.",
    });
    expect(accountIdentityError("sv", [], "a@b.se")).toBeNull();
    expect(optionalFieldsError("sv", { city: "x".repeat(101) })).toEqual({
      field: "city",
      error: "Texten är för lång. Högst 100 tecken.",
    });
    expect(optionalFieldsError("sv", { city: "Ort", phone: null })).toBeNull();
    expect(optionalText("  ")).toBeNull();
    expect(optionalText(12)).toBeNull();
  });
});
