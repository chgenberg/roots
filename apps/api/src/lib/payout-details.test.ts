import { describe, expect, it } from "vitest";
import {
  formatPayoutNumber,
  isValidOrgNumber,
  luhnValid,
  maskNumber,
  parsePayoutDetails,
  payoutDetailsAuditMeta,
  payoutDetailsStatus,
  sameNumber,
} from "./payout-details";

/** Lägger till rätt kontrollsiffra, så att testnumren inte behöver vara riktiga. */
function withCheckDigit(body: string): string {
  for (let d = 0; d <= 9; d += 1) {
    if (luhnValid(`${body}${d}`)) return `${body}${d}`;
  }
  throw new Error("ingen kontrollsiffra hittades");
}

describe("kontrollsiffra enligt modulus 10", () => {
  it("godkänner kända nummer och avvisar ett med fel sista siffra", () => {
    // Skatteverkets bankgiro är offentligt och används som exempel i Bankgirots egna texter.
    expect(luhnValid("50501055")).toBe(true);
    expect(luhnValid("50501056")).toBe(false);
    expect(luhnValid("")).toBe(false);
    expect(luhnValid("12a4")).toBe(false);
  });

  it("organisationsnummer: tio siffror med rätt kontrollsiffra", () => {
    expect(isValidOrgNumber("559355-7126")).toBe(true);
    expect(isValidOrgNumber("5593557126")).toBe(true);
    expect(isValidOrgNumber("559355-7127")).toBe(false);
    expect(isValidOrgNumber("55935-7126")).toBe(false);
    expect(isValidOrgNumber(null)).toBe(false);
  });
});

describe("parsePayoutDetails", () => {
  const holder = "Kullaviks IF";

  it("bankgiro: 7 eller 8 siffror med rätt kontrollsiffra, skrivet hur som helst", () => {
    const eight = parsePayoutDetails({ method: "BANKGIRO", number: "5050-1055", accountHolder: holder });
    expect(eight).toEqual({
      ok: true,
      value: {
        method: "BANKGIRO",
        accountNumber: "50501055",
        clearingNumber: null,
        accountHolder: holder,
      },
    });
    const seven = withCheckDigit("123456");
    expect(
      parsePayoutDetails({ method: "BANKGIRO", number: ` ${seven.slice(0, 3)} - ${seven.slice(3)} `, accountHolder: holder })
    ).toMatchObject({ ok: true, value: { accountNumber: seven } });
  });

  it("bankgiro: fel kontrollsiffra, fel längd och bokstäver avvisas", () => {
    for (const number of ["5050-1056", "505010", "505010555", "5050-105X", ""]) {
      expect(parsePayoutDetails({ method: "BANKGIRO", number, accountHolder: holder })).toEqual({
        ok: false,
        error: "payoutBankgiroInvalid",
      });
    }
  });

  it("plusgiro: 2 till 8 siffror med rätt kontrollsiffra", () => {
    for (const body of ["1", "4158", "1234567"]) {
      const number = withCheckDigit(body);
      expect(
        parsePayoutDetails({ method: "PLUSGIRO", number, accountHolder: holder })
      ).toMatchObject({ ok: true, value: { method: "PLUSGIRO", accountNumber: number } });
    }
    const wrong = withCheckDigit("4158").replace(/.$/, (d) => String((Number(d) + 1) % 10));
    for (const number of [wrong, "7", withCheckDigit("12345678")]) {
      expect(parsePayoutDetails({ method: "PLUSGIRO", number, accountHolder: holder })).toEqual({
        ok: false,
        error: "payoutPlusgiroInvalid",
      });
    }
  });

  it("bankkonto: clearingnummer 4 siffror, eller 5 i 8-serien", () => {
    expect(
      parsePayoutDetails({
        method: "BANK_ACCOUNT",
        clearingNumber: "5001",
        number: "12 345 67",
        accountHolder: holder,
      })
    ).toEqual({
      ok: true,
      value: {
        method: "BANK_ACCOUNT",
        accountNumber: "1234567",
        clearingNumber: "5001",
        accountHolder: holder,
      },
    });
    expect(
      parsePayoutDetails({
        method: "BANK_ACCOUNT",
        clearingNumber: "8327-9",
        number: "1234567890",
        accountHolder: holder,
      })
    ).toMatchObject({ ok: true, value: { clearingNumber: "83279" } });

    for (const clearingNumber of ["500", "50011", "0500", "abcd", ""]) {
      expect(
        parsePayoutDetails({
          method: "BANK_ACCOUNT",
          clearingNumber,
          number: "1234567",
          accountHolder: holder,
        })
      ).toEqual({ ok: false, error: "payoutClearingInvalid" });
    }
    for (const number of ["1234", "1234567890123", "12345a7"]) {
      expect(
        parsePayoutDetails({
          method: "BANK_ACCOUNT",
          clearingNumber: "5001",
          number,
          accountHolder: holder,
        })
      ).toEqual({ ok: false, error: "payoutAccountInvalid" });
    }
  });

  it("kräver sätt och kontohavare, och tar bort styrtecken ur namnet", () => {
    expect(parsePayoutDetails({ method: "SWIFT", number: "1", accountHolder: holder })).toEqual({
      ok: false,
      error: "payoutMethodInvalid",
    });
    expect(parsePayoutDetails(null)).toEqual({ ok: false, error: "payoutMethodInvalid" });
    expect(parsePayoutDetails({ method: "BANKGIRO", number: "5050-1055", accountHolder: " " })).toEqual({
      ok: false,
      error: "payoutHolderRequired",
    });
    expect(
      parsePayoutDetails({ method: "BANKGIRO", number: "5050-1055", accountHolder: "Kullaviks\n  IF\t" })
    ).toMatchObject({ ok: true, value: { accountHolder: "Kullaviks IF" } });
  });
});

describe("visning och maskning", () => {
  it("skriver numren som de står på en betalning", () => {
    expect(formatPayoutNumber({ method: "BANKGIRO", accountNumber: "50501055", clearingNumber: null })).toBe(
      "5050-1055"
    );
    expect(formatPayoutNumber({ method: "BANKGIRO", accountNumber: "1234566", clearingNumber: null })).toBe(
      "123-4566"
    );
    expect(formatPayoutNumber({ method: "PLUSGIRO", accountNumber: "41582", clearingNumber: null })).toBe(
      "4158-2"
    );
    expect(
      formatPayoutNumber({ method: "BANK_ACCOUNT", accountNumber: "1234567890", clearingNumber: "83279" })
    ).toBe("8327-9 1234567890");
  });

  it("audit-loggen får aldrig hela numret", () => {
    expect(maskNumber("50501055")).toBe("••••1055");
    expect(maskNumber("5050-1055")).toBe("••••1055");
    // Ett kort plusgiro: minst hälften döljs.
    expect(maskNumber("412")).toBe("••2");
    expect(maskNumber("41")).toBe("•1");
    expect(maskNumber("")).toBe("");
    const meta = payoutDetailsAuditMeta({ method: "BANK_ACCOUNT", accountNumber: "1234567890" });
    expect(meta).toEqual({ method: "BANK_ACCOUNT", numberMasked: "••••••7890" });
    expect(JSON.stringify(meta)).not.toContain("1234567890");
  });

  it("samma nummer i olika skrivsätt är samma nummer", () => {
    expect(sameNumber("559355-7126", "5593557126")).toBe(true);
    expect(sameNumber("559355-7126", "559355-7127")).toBe(false);
  });
});

describe("payoutDetailsStatus", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

  it("saknas, nya, ändrade och orörda", () => {
    expect(payoutDetailsStatus(null, now)).toEqual({ state: "MISSING", updatedAt: null });
    expect(payoutDetailsStatus({ createdAt: daysAgo(3), updatedAt: daysAgo(3) }, now).state).toBe("NEW");
    expect(payoutDetailsStatus({ createdAt: daysAgo(90), updatedAt: daysAgo(13) }, now).state).toBe(
      "CHANGED"
    );
    expect(payoutDetailsStatus({ createdAt: daysAgo(90), updatedAt: daysAgo(15) }, now).state).toBe("OK");
    expect(payoutDetailsStatus({ createdAt: daysAgo(40), updatedAt: daysAgo(40) }, now).state).toBe("OK");
  });
});
