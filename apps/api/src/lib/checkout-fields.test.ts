import { describe, expect, it } from "vitest";
import {
  isDeliverableAddress,
  isMissingHouseNumber,
  isSwedishPostalCode,
  isTownName,
  tooLongCheckoutField,
} from "@roots/contracts";

describe("köparens uppgifter i kassan", () => {
  it("godtar orter på en bokstav men inte siffror eller tecken", () => {
    for (const ok of ["Å", "Ås", "Kullavik"]) expect(isTownName(ok)).toBe(true);
    for (const bad of ["", " ", "123", "..", null]) expect(isTownName(bad)).toBe(false);
  });

  it("godtar bara postnummer som finns i Sverige", () => {
    for (const ok of ["11122", "429 34", " 984 99 ", "10000"]) {
      expect(isSwedishPostalCode(ok)).toBe(true);
    }
    for (const bad of ["00000", "99999", "98500", "1234", "123456", "abcde", undefined]) {
      expect(isSwedishPostalCode(bad)).toBe(false);
    }
  });

  it("kräver bokstäver i adressen och frågar om husnummer saknas", () => {
    expect(isDeliverableAddress("Storgatan 1")).toBe(true);
    expect(isDeliverableAddress("Norrgården")).toBe(true);
    for (const bad of ["..", "12", "A", "", null]) expect(isDeliverableAddress(bad)).toBe(false);
    expect(isMissingHouseNumber("Norrgården")).toBe(true);
    expect(isMissingHouseNumber("Storgatan 1")).toBe(false);
    expect(isMissingHouseNumber("..")).toBe(false);
  });

  it("pekar ut fältet som är för långt", () => {
    expect(tooLongCheckoutField({ customerName: "a".repeat(255), customerPhone: null })).toBeNull();
    expect(tooLongCheckoutField({ customerName: "a".repeat(256) })).toBe("customerName");
    expect(tooLongCheckoutField({ customerPhone: "0".repeat(51) })).toBe("customerPhone");
    expect(tooLongCheckoutField({ shippingCity: "o".repeat(101) })).toBe("shippingCity");
  });
});
