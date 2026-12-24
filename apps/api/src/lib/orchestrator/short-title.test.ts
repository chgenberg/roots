import { describe, expect, it } from "vitest";
import { shortTitle } from "./short-title";

describe("shortTitle", () => {
  it("lämnar korta texter i fred", () => {
    expect(shortTitle("  Ring   föreningen ")).toBe("Ring föreningen");
  });

  it("kortar mellan två ord och ryms i 80 tecken", () => {
    const title = shortTitle(
      "När en ny förening registrerar sig, lägg ett kort så att jag kan ringa och välkomna dem"
    );
    expect(title).toBe("När en ny förening registrerar sig, lägg ett kort så att jag kan ringa och…");
    expect(title.length).toBeLessThanOrEqual(80);
  });

  it("kortar ett enda långt ord", () => {
    expect(shortTitle("a".repeat(200))).toHaveLength(80);
  });
});
