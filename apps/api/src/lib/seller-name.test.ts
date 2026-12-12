import { describe, expect, it } from "vitest";
import { publicSellerName } from "@roots/contracts";
import { shopSlug } from "./slug";
import { getAchievedMilestones, getNextMilestone } from "./milestones";

describe("publicSellerName", () => {
  it("ger förnamn och efternamnets initial", () => {
    expect(publicSellerName("Maja Lindqvist")).toBe("Maja L.");
    expect(publicSellerName("  maja   lindqvist ")).toBe("maja L.");
    expect(publicSellerName("Åsa Öberg")).toBe("Åsa Ö.");
  });

  it("tar initialen från sista namnet när det finns mellannamn", () => {
    expect(publicSellerName("Maja Anna Lindqvist")).toBe("Maja L.");
    expect(publicSellerName("Karl von Essen")).toBe("Karl E.");
  });

  it("lämnar ett ensamt förnamn orört", () => {
    expect(publicSellerName("Maja")).toBe("Maja");
  });

  it("ger samma svar på sitt eget resultat", () => {
    expect(publicSellerName(publicSellerName("Maja Lindqvist"))).toBe("Maja L.");
  });

  it("tål tomt och saknat namn", () => {
    expect(publicSellerName("")).toBe("");
    expect(publicSellerName(null)).toBe("");
    expect(publicSellerName(undefined)).toBe("");
  });

  it("hoppar över en avslutning utan bokstäver", () => {
    expect(publicSellerName("Maja 2")).toBe("Maja");
  });

  it("delar ett ensamt ord på punkt och understreck", () => {
    expect(publicSellerName("Maja.Lindqvist")).toBe("Maja L.");
    expect(publicSellerName("maja_lindqvist")).toBe("maja L.");
    expect(publicSellerName("Maja.Anna.Lindqvist")).toBe("Maja L.");
    expect(publicSellerName("Maja.")).toBe("Maja");
  });

  it("visar aldrig en e-postadress eller dess domän", () => {
    expect(publicSellerName("maja.lindqvist@skolan.se")).toBe("maja L.");
    expect(publicSellerName("maja_lindqvist99@gmail.com")).toBe("maja L.");
    expect(publicSellerName("maja@gmail.com")).toBe("maja");
    expect(publicSellerName("maja@gmail.com")).not.toContain("gmail");
  });

  it("ger samma svar på sitt eget resultat även för ovanliga namn", () => {
    for (const name of ["Maja.Lindqvist", "maja.lindqvist@skolan.se", "Maja.L."]) {
      const once = publicSellerName(name);
      expect(publicSellerName(once)).toBe(once);
    }
  });

  it("rör inte ett namn i flera ord som innehåller punkt", () => {
    expect(publicSellerName("Anna-Karin E. Svensson")).toBe("Anna-Karin S.");
    expect(publicSellerName("Maja L.")).toBe("Maja L.");
  });
});

describe("shopSlug", () => {
  it("bygger adressen på förnamn och initial, inte på efternamnet", () => {
    const slug = shopSlug("Maja Lindqvist");
    expect(slug).toMatch(/^maja-l-[0-9a-f]{6}$/);
    expect(slug).not.toContain("lindqvist");
  });

  it("klarar å, ä och ö", () => {
    expect(shopSlug("Åsa Söderström")).toMatch(/^asa-s-[0-9a-f]{6}$/);
  });

  it("lägger inte efternamn eller e-postdomän i adressen", () => {
    expect(shopSlug("Maja.Lindqvist")).toMatch(/^maja-l-[0-9a-f]{6}$/);
    expect(shopSlug("maja.lindqvist@gmail.com")).toMatch(/^maja-l-[0-9a-f]{6}$/);
  });
});

describe("delmål räknar paket", () => {
  const ids = (list: Array<{ id: string }>) => list.map((m) => m.id);

  it("ger första försäljningen på försäljning, även utan paket", () => {
    expect(ids(getAchievedMilestones(19_900, 0))).toEqual(["first_sale"]);
    expect(ids(getAchievedMilestones(0, 0))).toEqual([]);
  });

  it("ger '5 paket sålda' först vid fem paket", () => {
    expect(ids(getAchievedMilestones(159_600, 4))).not.toContain("5_packages");
    expect(ids(getAchievedMilestones(199_500, 5))).toContain("5_packages");
  });

  it("säger hur många paket som är kvar", () => {
    expect(getNextMilestone(79_800, 2)).toMatchObject({
      id: "5_packages",
      remaining: "3 paket kvar",
    });
  });
});
