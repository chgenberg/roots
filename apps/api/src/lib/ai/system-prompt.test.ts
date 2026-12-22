import { describe, expect, it } from "vitest";
import { BUNDLE_SLUGS } from "@roots/contracts";
import { buildSystemPrompt, publicChatSystemPrompt } from "./system-prompt";

const all = [
  publicChatSystemPrompt("sv"),
  publicChatSystemPrompt("en"),
  buildSystemPrompt("CLUB_ADMIN", undefined, "sv"),
  buildSystemPrompt("CLUB_ADMIN", undefined, "en"),
];

describe("agentens instruktioner", () => {
  it("känner till de tre paketen med pris och innehåll", () => {
    expect(BUNDLE_SLUGS).toHaveLength(3);
    for (const prompt of all) {
      for (const price of ["299", "399", "499"]) expect(prompt).toContain(price);
      expect(prompt).not.toMatch(/Underhåll|Extra Fukt|Balanserad Rutin|Maintenance|Extra Moisture|Balanced Routine/);
    }
    expect(publicChatSystemPrompt("sv")).toContain(
      "Roots Exclusivepaket, 499 kr: 2 schampo, 1 balsam, 1 body wash."
    );
    expect(publicChatSystemPrompt("en")).toContain(
      "Roots Basic pack, SEK 299: 1 shampoo, 1 conditioner."
    );
  });

  it("får säga att föreningen behåller 35 %", () => {
    expect(publicChatSystemPrompt("sv")).toContain("behåller 35 %");
    expect(publicChatSystemPrompt("en")).toContain("keeps 35%");
    for (const prompt of all) expect(prompt).not.toMatch(/utbetalningsprocent|payout percentages/);
  });

  it("lovar inte klubben att den kan beställa", () => {
    for (const prompt of all) {
      expect(prompt).not.toMatch(/återkommande beställningar|recurring orders/i);
    }
  });
});
