import { describe, expect, it } from "vitest";
import { LOCALES } from "@roots/contracts";
import { emails } from "../../i18n/texts/emails";
import {
  associationApprovedEmail,
  guardianApprovalRequestEmail,
  orderConfirmationEmail,
  payoutPaidEmail,
  welcomeEmail,
} from "./templates";

describe("welcomeEmail", () => {
  it("lovar inte en öppen butik medan vårdnadshavaren inte har svarat", () => {
    const waiting = welcomeEmail("Maja", "SELLER", "sv", { awaitingGuardian: true }).html;
    expect(waiting).toContain("Din butik öppnar när din vårdnadshavare har godkänt.");
    expect(waiting).not.toContain("Du hittar din personliga butik");
    expect(waiting).toContain(">Min shop</a>");
    const open = welcomeEmail("Maja", "SELLER").html;
    expect(open).toContain("Du hittar din personliga butik");
    expect(open).not.toContain("vårdnadshavare");
    const en = welcomeEmail("Maja", "SELLER", "en", { awaitingGuardian: true }).html;
    expect(en).toContain("Your shop opens once your guardian has approved.");
    expect(en).toContain("/en/min-shop");
  });

  it("bryter långa ord så att mejlet ryms på en telefon", () => {
    expect(welcomeEmail("Maja", "SELLER").html).toContain("overflow-wrap:anywhere");
  });
});

describe("associationApprovedEmail", () => {
  const base = {
    contactName: "Anna Testsson",
    orgName: "IK Test",
    dashboardUrl: "https://roots.nu/en/forening",
    invitesSent: 2,
    campaignActivated: true,
    teamCount: 0,
    unsentInvites: 1,
  };

  it("är på svenska när inget språk anges", () => {
    const mail = associationApprovedEmail(base);
    expect(mail.subject).toBe("IK Test är godkänd – nu kan ni sälja Roots");
    expect(mail.html).toContain("Vi har skickat inbjudan till 2 lagledare");
  });

  it("finns på engelska i alla lägen", () => {
    const mail = associationApprovedEmail({ ...base, locale: "en" });
    expect(mail.subject).toBe("IK Test is approved – you can now sell Roots");
    expect(mail.html).toContain('lang="en"');
    expect(mail.html).toContain("We have sent an invitation to 2 team leaders");
    expect(mail.html).toContain('href="https://roots.nu/en/forening"');
    for (const over of [
      { invitesSent: 1, unsentInvites: 0 },
      { invitesSent: 0, unsentInvites: 2, campaignActivated: false },
      { invitesSent: 0, unsentInvites: 0, teamCount: 1 },
      { invitesSent: 0, unsentInvites: 0, contactName: null },
    ]) {
      const { html } = associationApprovedEmail({ ...base, ...over, locale: "en" });
      // Foten har bolagets adress, som aldrig översätts.
      expect(html.split("Ourroots AB")[0]).not.toMatch(/[åäöÅÄÖ]|\bHej\b|\blag\b/);
    }
  });
});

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

  it("säger vilket lag det gäller, i ämnesraden och i mejlet", () => {
    for (const locale of ["sv", "en"] as const) {
      const mail = payoutPaidEmail({ ...base, teamName: "P14 <Blå>", locale });
      expect(mail.subject).toContain("P14 <Blå>, Vårkampanj");
      expect(mail.html).toContain("P14 &lt;Blå&gt;");
    }
    expect(payoutPaidEmail(base).subject).toMatch(/— Vårkampanj$/);
  });

  it("visar hela kronor med två decimaler", () => {
    expect(payoutPaidEmail({ ...base, amountOre: 120_000 }).html).toContain("1 200,00 kr");
  });

  it("säger att pengarna gått till kontot under Inställningar", () => {
    const sv = payoutPaidEmail(base).html;
    expect(sv).toContain("det konto ni angav under Inställningar");
    expect(sv).not.toContain("vid registreringen");
    const en = payoutPaidEmail({ ...base, locale: "en" }).html;
    expect(en).toContain("SEK 558.25");
    expect(en).toContain("under Settings");
  });

  it("delar inte rubrikerna mitt i ord på en telefon", () => {
    const params = { ...base, teamName: "P12 Vikingarna", paymentReference: "RT-1234" };
    for (const locale of LOCALES) {
      const { html } = payoutPaidEmail({ ...params, locale });
      const t = emails.payoutPaid[locale];
      for (const label of [t.team, t.amount, t.date, t.reference]) {
        expect(html).toContain(`>${label}</td>`);
        const cell = html.slice(0, html.indexOf(`>${label}</td>`)).split("<td").at(-1);
        expect(cell).toContain("word-break:normal;overflow-wrap:normal");
      }
    }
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
      associationName: "IK Test",
      deliveryDate: "2027-01-15",
    }).html;
    expect(html).toContain("Anna K.");
    expect(html).toContain("Du stöttar");
    expect(html).toContain("P12 Vikingarna, IK Test");
    expect(html).toContain("Samlad leverans via laget. Säljaren lämnar din beställning till dig.");
    expect(html).toContain("15 januari 2027");
  });

  it("delar inte rubrikerna mitt i ord på en telefon", () => {
    for (const locale of LOCALES) {
      const { html } = orderConfirmationEmail({
        ...base,
        deliveryType: "BULK",
        sellerName: "Anna K.",
        teamName: "P12 Vikingarna",
        associationName: "IK Test",
        locale,
      });
      const t = emails.orderConfirmation[locale];
      for (const label of [t.seller, t.supports, t.delivery]) {
        expect(html).toContain(`>${label}</td>`);
        const cell = html.slice(0, html.indexOf(`>${label}</td>`)).split("<td").at(-1);
        expect(cell).toContain("word-break:normal;overflow-wrap:normal");
      }
      for (const label of [t.product, t.qty, t.sum]) {
        expect(html).toContain(`>${label}</th>`);
        const cell = html.slice(0, html.indexOf(`>${label}</th>`)).split("<th").at(-1);
        expect(cell).toContain("word-break:normal;overflow-wrap:normal");
      }
    }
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
    expect(html).toContain("SEK 319.20");
    expect(html).toContain("Group delivery via the team");
    expect(html).toContain("15 January 2027");
    expect(html).toContain("Total paid");
  });
});

describe("guardianApprovalRequestEmail", () => {
  const base = {
    guardianName: "Anna",
    sellerName: "Maja Lindqvist",
    teamName: "P13 Blå",
    associationName: "IK Test",
    approveUrl: "https://roots.nu/godkann/abc",
    expiresAt: new Date("2026-12-27T10:00:00Z"),
  };

  it("säger vem, vilket lag, föreningens andel, vad som sparas och vad som syns", () => {
    const mail = guardianApprovalRequestEmail(base);
    expect(mail.subject).toBe("Godkänn att Maja Lindqvist säljer för P13 Blå");
    expect(mail.html).toContain("Hej Anna!");
    expect(mail.html).toContain("P13 Blå (IK Test)");
    expect(mail.html).toContain("35 % av försäljningen");
    expect(mail.html).toContain("namn, födelseår och e-postadress");
    expect(mail.html).toContain("(Maja L.)");
    expect(mail.html).toContain('href="https://roots.nu/godkann/abc"');
    expect(mail.html).toContain("Godkänn eller neka");
    // 10:00 UTC är 11:00 i Stockholm i december.
    expect(mail.html).toContain("Länken gäller till 27 december kl. 11:00");
    expect(mail.html).toContain("Lagledaren och föreningen ser hela namnet");
    expect(mail.html).toContain("hej@roots.nu");
    expect(mail.html).toContain("Roots Schampoo");
    expect(mail.html).not.toMatch(/swish|kontant/i);
  });

  it("tvättar text som användare skrivit in", () => {
    const mail = guardianApprovalRequestEmail({
      ...base,
      sellerName: '<a href="x">Maja</a>',
      teamName: "<b>Lag</b>",
    });
    expect(mail.html).not.toContain('<a href="x">');
    expect(mail.html).not.toContain("<b>Lag</b>");
    expect(mail.html).toContain("&lt;b&gt;Lag&lt;/b&gt;");
  });

  it("finns på engelska", () => {
    const mail = guardianApprovalRequestEmail({ ...base, locale: "en" });
    expect(mail.html).toContain("Approve or decline");
    expect(mail.html).toContain("35% of the sales");
    expect(mail.html).toContain('lang="en"');
  });
});

describe("guardianApprovalRequestEmail, ämnesraden", () => {
  it("är en rad och kort även när namnet är långt", () => {
    const mail = guardianApprovalRequestEmail({
      guardianName: "Anna",
      sellerName: "Maja\nKlicka här www.example.com " + "x".repeat(200),
      teamName: "P13",
      associationName: "IK Test",
      approveUrl: "https://roots.nu/godkann/abc",
      expiresAt: new Date("2026-12-27T10:00:00Z"),
    });
    expect(mail.subject).not.toContain("\n");
    expect(mail.subject.length).toBeLessThan(80);
  });
});
