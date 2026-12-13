import { describe, expect, it } from "vitest";
import { needsGuardianApproval } from "@roots/contracts";

describe("needsGuardianApproval", () => {
  it("frågar vårdnadshavaren för alla som inte fyllt 18 före i år", () => {
    expect(needsGuardianApproval(2015, 2027)).toBe(true);
    // Fyller 18 under 2027 och kan vara 17 i dag.
    expect(needsGuardianApproval(2009, 2027)).toBe(true);
    expect(needsGuardianApproval(2008, 2027)).toBe(false);
    expect(needsGuardianApproval(1990, 2027)).toBe(false);
  });
});
