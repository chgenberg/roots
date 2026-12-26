import { describe, expect, it } from "vitest";
import type { Context } from "hono";
import { LOCALES, TRANSLATED_LOCALES } from "@roots/contracts";
import { mailLocale, pageLocale } from "./mail-locale";
import {
  ABANDONED_REFUND_MESSAGE,
  DELETED_SELLER_NAME,
  EXTERNAL_REFUND_REASON,
  PUBLIC_REFUND_REASON,
  localizeStored,
} from "./stored-text";

describe("mailLocale", () => {
  it("mottagarens språk går först, sedan den som orsakade mejlet, sedan svenska", () => {
    expect(mailLocale("en", "sv")).toBe("en");
    expect(mailLocale("sv", "en")).toBe("sv");
    expect(mailLocale(null, "en")).toBe("en");
    expect(mailLocale(undefined, null)).toBe("sv");
    expect(mailLocale(null)).toBe("sv");
  });

  it("känner alla språk sajten finns på", () => {
    for (const locale of LOCALES) {
      expect(mailLocale(locale, "sv")).toBe(locale);
      expect(mailLocale(null, locale)).toBe(locale);
    }
  });

  it("ett okänt värde räknas som att språket saknas", () => {
    expect(mailLocale("de", "en")).toBe("en");
    expect(mailLocale("", "fr")).toBe("sv");
  });
});

describe("pageLocale", () => {
  const request = (headers: Record<string, string>) =>
    ({ req: { header: (name: string) => headers[name] } }) as unknown as Context;

  it("läser sidans språk ur kroppen eller huvudet", () => {
    expect(pageLocale(request({ "x-roots-locale": "sv" }), "en")).toBe("en");
    expect(pageLocale(request({ "x-roots-locale": "en" }))).toBe("en");
  });

  it("webbläsarens språk räknas inte", () => {
    expect(pageLocale(request({ "accept-language": "en-GB,en" }))).toBeNull();
  });
});

describe("localizeStored", () => {
  it("översätter bara texter som servern själv har sparat", () => {
    for (const text of [
      PUBLIC_REFUND_REASON,
      EXTERNAL_REFUND_REASON,
      ABANDONED_REFUND_MESSAGE,
      DELETED_SELLER_NAME,
    ]) {
      expect(localizeStored("sv", text)).toBe(text);
      for (const locale of ["en", ...TRANSLATED_LOCALES] as const) {
        expect(localizeStored(locale, text)).not.toBe(text);
      }
    }
    expect(localizeStored("en", "Kunden ångrade sig")).toBe("Kunden ångrade sig");
    expect(localizeStored("en", null)).toBeNull();
  });
});
