import { describe, expect, it } from "vitest";
import { LOCALES, LOCALE_INFO, localePath, resolveCanonicalSiteUrl, type Locale } from "@roots/contracts";
import * as templates from "./templates";

const when = new Date("2026-12-27T10:00:00Z");
const order = {
  customerName: "Anna Andersson",
  orderId: "abcdef12-0000-4000-8000-000000000000",
  shopSlug: "maja-l",
  viewToken: "token",
  totalOre: 159_600,
  sellerName: "Maja L.",
  teamName: "P13",
};
const address = { line1: "Gatan 1", line2: null, postalCode: "123 45", city: "Umeå" };

function mails(locale: Locale) {
  return {
    welcome: templates.welcomeEmail("Maja", "SELLER", locale, { awaitingGuardian: true }),
    confirmation: templates.orderConfirmationEmail({
      ...order,
      items: [{ name: "Roots Premiumpaket", qty: 4, unitPriceOre: 39_900 }],
      deliveryType: "BULK",
      deliveryDate: "2027-01-15",
      locale,
    }),
    shipped: templates.orderShippedEmail({
      ...order,
      deliveryType: "DIRECT",
      shippingAddress: address,
      locale,
    }),
    shippedToTeam: templates.orderShippedEmail({
      ...order,
      deliveryType: "BULK",
      deliveryDate: "2027-01-15",
      locale,
    }),
    refunded: templates.orderRefundedEmail({
      ...order,
      amountOre: 10_050,
      refundedOre: 10_050,
      willNotShip: false,
      locale,
    }),
    invite: templates.teamLeaderInviteEmail({
      inviterName: "Karin",
      orgName: "IK Test",
      campaignName: "Cupen",
      teamName: "P13",
      inviteUrl: "https://roots.nu/x",
      expiresAt: when,
      locale,
    }),
    claimed: templates.teamLeaderClaimedEmail({
      adminName: "Karin",
      leaderName: "Mikael",
      leaderEmail: "mikael@example.com",
      teamName: "P13",
      campaignName: "Cupen",
      teamUrl: "https://roots.nu/x",
      locale,
    }),
    payout: templates.payoutPaidEmail({
      adminName: "Karin",
      orgName: "IK Test",
      campaignName: "Cupen",
      teamName: "P13",
      amountOre: 55_825,
      paidAt: when,
      paymentReference: "OCR 1",
      payoutsUrl: "https://roots.nu/x",
      locale,
    }),
    deletionRequest: templates.deletionRequestEmail({
      name: "Karin",
      scheduledDeletionAt: when,
      cancelUrl: "https://roots.nu/x",
      locale,
    }),
    deletionCancelled: templates.deletionCancelledEmail({ name: "Karin", locale }),
    member: templates.memberInviteEmail({
      name: "Karin",
      orgName: "IK Test",
      inviteUrl: "https://roots.nu/x",
      expiresInDays: 7,
      locale,
    }),
    guardian: templates.guardianApprovalRequestEmail({
      guardianName: "Anna",
      sellerName: "Maja Lindqvist",
      teamName: "P13",
      associationName: "IK Test",
      approveUrl: "https://roots.nu/x",
      expiresAt: when,
      locale,
    }),
    reset: templates.passwordResetEmail({
      name: "Karin",
      resetUrl: "https://roots.nu/x",
      expiresInMinutes: 60,
      locale,
    }),
    milestone: templates.milestoneEmail({
      teamName: "P13",
      milestoneLabel: "100",
      totalSales: "1 000",
      locale,
    }),
    approved: templates.associationApprovedEmail({
      contactName: "Karin Ek",
      orgName: "IK Test",
      dashboardUrl: "https://roots.nu/x",
      invitesSent: 2,
      unsentInvites: 1,
      campaignActivated: true,
      locale,
    }),
    rejected: templates.associationRejectedEmail({
      contactName: "Karin Ek",
      orgName: "IK Test",
      reason: "Org.nr",
      settingsUrl: "https://roots.nu/x",
      locale,
    }),
    adminInvite: templates.adminInviteEmail({
      name: "Karin Ek",
      inviterName: "Rut",
      inviteUrl: "https://roots.nu/x",
      expiresAt: when,
      locale,
    }),
    shopOpen: templates.sellerShopOpenEmail({
      sellerName: "Maja Lindqvist",
      teamName: "P13",
      shopSlug: "maja-l",
      opensOn: "2027-01-15",
      locale,
    }),
    passwordChanged: templates.passwordChangedEmail({ name: "Karin", changedAt: when, locale }),
  };
}

describe.each(LOCALES)("mejlen på %s", (locale) => {
  const all = Object.entries(mails(locale));

  it("har rätt språk i sidhuvudet och inga tomma platshållare", () => {
    for (const [name, { subject, html }] of all) {
      expect(html, name).toContain(`<html lang="${LOCALE_INFO[locale].htmlLang}">`);
      expect(subject, name).not.toMatch(/\{\w+\}|undefined|\bnull\b/);
      expect(html.replace(/style="[^"]*"/g, ""), name).not.toMatch(/\{\w+\}|undefined|>null/);
    }
  });

  it("länkar till sidorna på samma språk", () => {
    const { confirmation, welcome, passwordChanged, shopOpen } = mails(locale);
    const site = resolveCanonicalSiteUrl();
    expect(confirmation.html).toContain(
      `${site}${localePath(`/shop/maja-l/order/${order.orderId}`, locale)}?t=token`
    );
    expect(confirmation.html).toContain(`${site}${localePath("/villkor", locale)}"`);
    expect(welcome.html).toContain(`${site}${localePath("/login", locale)}"`);
    expect(passwordChanged.html).toContain(`${site}${localePath("/glomt-losenord", locale)}"`);
    expect(shopOpen.html).toContain(`${site}${localePath("/shop/maja-l", locale)}"`);
  });

  it("skriver belopp i svenska kronor på språkets sätt", () => {
    const expected: Record<Locale, string> = {
      sv: "558,25 kr",
      en: "SEK 558.25",
      da: "558,25 SEK",
      no: "558,25 SEK",
      fi: "558,25 SEK",
    };
    const { subject, html } = mails(locale).payout;
    expect(subject).toContain(expected[locale]);
    expect(html).toContain(expected[locale]);
  });
});
