import { describe, expect, it } from "vitest";
import { orderConfirmationEmail, payoutPaidEmail } from "./templates";

describe("payoutPaidEmail", () => {
  const base = {
    adminName: "Kassören",
    orgName: "IK Test",
    campaignName: "Vårkampanj",
    amountOre: 55_825,
    paidAt: new Date("2026-12-12T10:00:00Z"),
    payoutsUrl: "https://roots.nu/forening/avrakning",
  };

  it("visar beloppet med ören, i ämnesraden och i mejlet", () => {
    const mail = payoutPaidEmail(base);
    expect(mail.subject).toContain("558,25 kr");
    expect(mail.html).toContain("558,25 kr");
    expect(mail.html).not.toContain(">558 kr");
  });

  it("visar hela kronor med två decimaler", () => {
    expect(payoutPaidEmail({ ...base, amountOre: 120_000 }).html).toContain("1 200,00 kr");
  });

  it("säger att pengarna gått till kontot under Inställningar", () => {
    const sv = payoutPaidEmail(base).html;
    expect(sv).toContain("det konto ni angav under Inställningar");
    expect(sv).not.toContain("vid registreringen");
    const en = payoutPaidEmail({ ...base, locale: "en" }).html;
    expect(en).toContain("558.25 SEK");
    expect(en).toContain("under\n        Settings");
  });
});

describe("orderConfirmationEmail", () => {
  const base = {
    customerName: "Kim",
    orderId: "0b5c6f9e-1111-2222-3333-444455556666",
    totalOre: 39_900,
    shopSlug: "anna",
    items: [{ name: "Roots Premiumpaket", qty: 1, unitPriceOre: 39_900 }],
    viewToken: "token",
  };

  it("visar moms och summa exkl. moms med två decimaler", () => {
    const html = orderConfirmationEmail(base).html;
    // 399 kr inklusive 25 % moms: 79,80 kr moms, 319,20 kr exkl. moms.
    expect(html).toContain("319,20 kr");
    expect(html).toContain("79,80 kr");
    expect(html).toContain("Totalt betalt");
  });

  it("säger vem kunden köpte av, laget och att leveransen är samlad via laget", () => {
    const html = orderConfirmationEmail({
      ...base,
      deliveryType: "BULK",
      sellerName: "Anna K.",
      teamName: "P12 Vikingarna",
      deliveryDate: "2027-01-15",
    }).html;
    expect(html).toContain("Anna K.");
    expect(html).toContain("P12 Vikingarna");
    expect(html).toContain("Samlad leverans via laget");
    expect(html).toContain("15 januari 2027");
  });

  it("visar adressen vid hemleverans, och inget leveransdatum till laget", () => {
    const html = orderConfirmationEmail({
      ...base,
      totalOre: 39_900 + 4_900,
      shippingOre: 4_900,
      deliveryType: "DIRECT",
      shippingAddress: { line1: "Testgatan 1", line2: null, postalCode: "429 34", city: "Kullavik" },
      deliveryDate: "2027-01-15",
    }).html;
    expect(html).toContain("Hemleverans till Testgatan 1, 429 34 Kullavik");
    expect(html).toContain("Frakt, hemleverans");
    expect(html).not.toContain("15 januari 2027");
  });

  it("tvättar text som användare skrivit in", () => {
    const html = orderConfirmationEmail({
      ...base,
      customerName: "<b>Kim</b>",
      deliveryType: "DIRECT",
      sellerName: "<script>x</script>",
      teamName: 'Lag "<img src=x>"',
      shippingAddress: { line1: "<a href='x'>Gatan</a>", line2: null, postalCode: "1", city: "Ort" },
    }).html;
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<a href='x'>");
    expect(html).not.toContain("<b>Kim</b>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("finns på engelska med samma uppgifter", () => {
    const html = orderConfirmationEmail({
      ...base,
      locale: "en",
      deliveryType: "BULK",
      sellerName: "Anna K.",
      teamName: "P12",
      deliveryDate: "2027-01-15",
    }).html;
    expect(html).toContain("319.20 SEK");
    expect(html).toContain("Group delivery via the team");
    expect(html).toContain("15 January 2027");
    expect(html).toContain("Total paid");
  });
});
