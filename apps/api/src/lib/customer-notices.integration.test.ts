/**
 * INTEGRATIONSTEST — mejlen till köparen vid återbetalning och när varan
 * skickats, till barnet när butiken öppnat, och till kontots ägare när
 * lösenordet bytts.
 *
 * Mejlen fångas i minnet. Stripe är stubbat. Inga riktiga utskick.
 */

import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSalesFixture, type SalesFixture } from "../routes/__fixtures__/sales-fixture";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

describe.skipIf(!HAS_DB)("besked till köpare, barn och kontoägare (integration)", () => {
  let fx: SalesFixture;
  let notices: typeof import("./customer-notices");
  let email: typeof import("./email");
  let redis: typeof import("./redis")["redis"];
  let internal: { cookie: string };
  type Mail = { to: string; subject: string; html: string; idempotencyKey?: string };
  const sent: Mail[] = [];
  /** Mejl som Resend sagt nej till. */
  const refused: Mail[] = [];
  /** Adresser som Resend säger nej till. */
  const rejected = new Set<string>();
  const extraUsers: string[] = [];
  const previousPause = process.env.FEATURE_EMAIL_DISABLED;

  const mailsTo = (to: string) => sent.filter((m) => m.to === to);
  const ago = (ms: number) => new Date(Date.now() - ms);

  // Omgången håller sig till fixturens rader: andra testfiler kan ha ordrar i
  // samma databas.
  const run = () =>
    notices.runCustomerNotices({
      within: {
        orders: fx.eq(fx.schema.customerOrders.campaignId, fx.ids.campaign),
        users: fx.eq(fx.schema.users.orgId, fx.ids.org),
      },
    });

  const refund = (orderId: string, body: Record<string, unknown>) =>
    fx.json(
      `/v1/admin/orders/${orderId}/refund`,
      "POST",
      { requestId: randomUUID(), reason: "Hemlig intern anteckning", expectedRefundedOre: 0, ...body },
      internal.cookie
    );

  const mark = (orderId: string, status: string) =>
    fx.json(`/v1/dashboard/orders/${orderId}/fulfillment`, "PATCH", { status }, internal.cookie);

  async function setOrder(
    orderId: string,
    values: Partial<typeof fx.schema.customerOrders.$inferInsert>
  ) {
    await fx.db
      .update(fx.schema.customerOrders)
      .set(values)
      .where(fx.eq(fx.schema.customerOrders.id, orderId));
  }

  async function setCampaign(values: Partial<typeof fx.schema.campaigns.$inferInsert>) {
    await fx.db
      .update(fx.schema.campaigns)
      .set(values)
      .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
  }

  /** En skickad order vars ångertid har gått ut. */
  async function shippedOrder(goodsOre = 39_900) {
    const id = await fx.seedPaidCardOrder({ goodsOre });
    await mark(id, "SHIPPED");
    await setOrder(id, { shippedAt: ago(11 * MINUTE) });
    return fx.getOrder(id);
  }

  /** Ett barn vars vårdnadshavare har godkänt, med butik i fixturens lag. */
  async function approvedChild(label: string) {
    const [user] = await fx.db
      .insert(fx.schema.users)
      .values({
        email: `e2e-barn-${label}-${fx.run}@roots-test.local`,
        passwordHash: "not-used-in-this-test",
        role: "SELLER",
        orgId: fx.ids.org,
        contactName: "Maja Lindqvist",
        birthYear: new Date().getFullYear() - 13,
        guardianName: "Anna Lindqvist",
        guardianEmail: `e2e-vh-${label}-${fx.run}@roots-test.local`,
        guardianConsentAt: new Date(),
      })
      .returning();
    extraUsers.push(user!.id);
    await fx.db.insert(fx.schema.sellers).values({
      userId: user!.id,
      teamId: fx.ids.team,
      campaignId: fx.ids.campaign,
      shopSlug: `e2e-barn-${label}-${fx.run}`,
      displayName: "Maja Lindqvist",
      status: "ACTIVE",
    });
    const [approval] = await fx.db
      .insert(fx.schema.guardianApprovals)
      .values({
        userId: user!.id,
        guardianName: "Anna Lindqvist",
        guardianEmail: user!.guardianEmail!,
        tokenHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
        sentAt: ago(DAY),
        decidedAt: new Date(),
        decision: "APPROVED",
      })
      .returning();
    return { user: user!, approvalId: approval!.id };
  }

  beforeAll(async () => {
    fx = await createSalesFixture({ label: "besked" });
    notices = await import("./customer-notices");
    email = await import("./email");
    ({ redis } = await import("./redis"));
    internal = await fx.asUser(fx.ids.internalUser);
  });

  beforeEach(() => {
    sent.length = 0;
    refused.length = 0;
    rejected.clear();
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: Mail) => {
        if (rejected.has(msg.to)) {
          refused.push(msg);
          return { success: false, error: "Invalid recipient" };
        }
        sent.push(msg);
        return { success: true, id: `test-${sent.length}` };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (previousPause === undefined) delete process.env.FEATURE_EMAIL_DISABLED;
    else process.env.FEATURE_EMAIL_DISABLED = previousPause;
  });

  afterAll(async () => {
    if (!HAS_DB || !fx) return;
    if (extraUsers.length > 0) {
      const { sellers, users } = fx.schema;
      await fx.db.delete(sellers).where(fx.inArray(sellers.userId, extraUsers));
      await fx.db.delete(users).where(fx.inArray(users.id, extraUsers));
    }
    await fx.cleanup();
  });

  describe("återbetalning", () => {
    it("köparen får ett mejl per återbetalning, utan den interna anteckningen", async () => {
      const id = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
      const { customerEmail } = await fx.getOrder(id);
      expect((await refund(id, { goodsOre: 10_000, shippingOre: 0 })).status).toBe(200);
      expect((await run()).refunds).toBe(1);

      const [part] = mailsTo(customerEmail);
      expect(part.subject).toMatch(/^Din återbetalning — /);
      expect(part.html).toContain("100 kr");
      expect(part.html).toContain("399 kr");
      expect(part.html).toContain("Resten av beställningen gäller som vanligt.");
      expect(part.html).not.toContain("Hemlig intern anteckning");
      expect(part.html).not.toContain("skickas inte");

      expect((await refund(id, { full: true, expectedRefundedOre: 10_000 })).status).toBe(200);
      expect((await run()).refunds).toBe(1);
      const rest = mailsTo(customerEmail)[1];
      expect(rest.html).toContain("299 kr");
      expect(rest.html).toContain("Nu är hela din beställning på 399 kr återbetald.");
      expect(rest.html).toContain("Beställningen är avslutad och skickas inte.");

      expect((await run()).refunds).toBe(0);
      expect(mailsTo(customerEmail)).toHaveLength(2);
    });

    it("lovar inte att varan uteblir när den redan lämnats till lagret", async () => {
      const id = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
      await setOrder(id, { sentToWarehouseAt: new Date() });
      expect((await refund(id, { full: true })).status).toBe(200);
      await run();
      const [mail] = mailsTo((await fx.getOrder(id)).customerEmail);
      expect(mail.html).toContain("hela beloppet");
      expect(mail.html).not.toContain("skickas inte");
    });

    it("skriver på köparens språk", async () => {
      const id = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
      await setOrder(id, { locale: "en" });
      await refund(id, { full: true });
      await run();
      const [mail] = mailsTo((await fx.getOrder(id)).customerEmail);
      expect(mail.subject).toMatch(/^Your refund — /);
      expect(mail.html).toContain("/en/shop/");
    });
  });

  describe("skickad vara", () => {
    it("väntar tio minuter, så att en felmarkering hinner ångras", async () => {
      const id = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
      const { customerEmail } = await fx.getOrder(id);
      expect((await mark(id, "SHIPPED")).status).toBe(200);
      expect((await run()).shipped).toBe(0);

      expect((await mark(id, "PAID")).status).toBe(200);
      await setOrder(id, { shippedAt: ago(11 * MINUTE) });
      expect((await run()).shipped).toBe(0);
      expect(mailsTo(customerEmail)).toHaveLength(0);

      await mark(id, "SHIPPED");
      await setOrder(id, { shippedAt: ago(11 * MINUTE) });
      expect((await run()).shipped).toBe(1);
      const [mail] = mailsTo(customerEmail);
      expect(mail.subject).toMatch(/^Din beställning är skickad — /);
      expect(mail.html).toContain(`skickad till E2E Lag ${fx.run}`);
      expect(mail.html).toMatch(/\/order\/[0-9a-f-]{36}\?t=/);
    });

    it("går en gång, även om ordern ångras och markeras på nytt", async () => {
      const order = await shippedOrder();
      expect((await run()).shipped).toBe(1);
      await mark(order.id, "PAID");
      await mark(order.id, "SHIPPED");
      await setOrder(order.id, { shippedAt: ago(11 * MINUTE) });
      expect((await run()).shipped).toBe(0);
      expect(mailsTo(order.customerEmail)).toHaveLength(1);
    });

    it("två omgångar samtidigt ger ändå bara ett mejl", async () => {
      const order = await shippedOrder();
      await Promise.all([
        notices.sendShippedNotice(order.id),
        notices.sendShippedNotice(order.id),
        run(),
      ]);
      expect(mailsTo(order.customerEmail)).toHaveLength(1);
    });

    it("skickas inte för en levererad, återbetald eller gammal order", async () => {
      const delivered = await shippedOrder();
      await mark(delivered.id, "DELIVERED");
      const refunded = await shippedOrder();
      await refund(refunded.id, { full: true });
      const old = await shippedOrder();
      await setOrder(old.id, { shippedAt: ago(8 * DAY) });
      expect((await run()).shipped).toBe(0);
      expect(mailsTo(delivered.customerEmail)).toHaveLength(0);
      expect(mailsTo(old.customerEmail)).toHaveLength(0);
      expect(mailsTo(refunded.customerEmail).map((m) => m.subject)).toEqual([
        expect.stringMatching(/^Din återbetalning/),
      ]);
    });

    it("visar adressen vid hemleverans", async () => {
      const id = await fx.seedPaidCardOrder({ goodsOre: 39_900, shippingOre: 4_900 });
      await mark(id, "SHIPPED");
      await setOrder(id, { shippedAt: ago(11 * MINUTE) });
      await run();
      const [mail] = mailsTo((await fx.getOrder(id)).customerEmail);
      expect(mail.html).toContain("på väg hem till dig: Testgatan 1, 42934 Kullavik");
      expect(mail.html).not.toContain("E2E Lag");
    });

    it("försöker igen senare när mejlet inte gick iväg, utan att stoppa de andra", async () => {
      const broken = await shippedOrder();
      const fine = await shippedOrder();
      rejected.add(broken.customerEmail);
      expect(await run()).toMatchObject({ shipped: 1, failed: 1 });
      expect(mailsTo(fine.customerEmail)).toHaveLength(1);
      expect((await fx.getOrder(broken.id)).shippedEmailSentAt).toBeNull();

      // Vilar en stund, så att adressen inte tar plats i varje omgång.
      rejected.clear();
      expect(await run()).toMatchObject({ shipped: 0, failed: 0 });
      await redis.del(`customer-notices:wait:${broken.id}`);
      expect((await run()).shipped).toBe(1);
      expect(mailsTo(broken.customerEmail)).toHaveLength(1);
      // Omtaget är exakt samma mejl med samma nyckel, så att Resend kan
      // stoppa det om det första ändå gick fram.
      expect(refused).toHaveLength(1);
      expect(mailsTo(broken.customerEmail)[0]).toEqual(refused[0]);
      expect(refused[0].idempotencyKey).toBe(`order-shipped-${broken.id}`);
    });

    it("portalen säger bara att köparen mejlas när det stämmer", async () => {
      const id = await fx.seedPaidCardOrder({ goodsOre: 39_900 });
      expect((await mark(id, "SHIPPED")).body.buyerWillBeMailed).toBe(true);
      await setOrder(id, { shippedAt: ago(11 * MINUTE) });
      await run();
      expect((await mark(id, "PAID")).body.buyerWillBeMailed).toBe(false);
      expect((await mark(id, "SHIPPED")).body.buyerWillBeMailed).toBe(false);
    });

    it("skickar inget och glömmer inget medan mejlen är pausade", async () => {
      const order = await shippedOrder();
      process.env.FEATURE_EMAIL_DISABLED = "true";
      expect((await run()).skipped).toBe("email-paused");
      expect(await notices.sendShippedNotice(order.id)).toBe("skipped");
      delete process.env.FEATURE_EMAIL_DISABLED;
      expect((await run()).shipped).toBe(1);
      expect(mailsTo(order.customerEmail)).toHaveLength(1);
    });
  });

  describe("barnets butik", () => {
    const iso = (ms: number) => new Date(Date.now() + ms).toISOString().slice(0, 10);

    it("barnet får länken när butiken är öppen, en gång", async () => {
      const { user } = await approvedChild("oppen");
      expect((await run()).shops).toBe(1);
      const [mail] = mailsTo(user.email);
      expect(mail.subject).toBe("Din butik är öppen");
      expect(mail.html).toContain("Hej Maja!");
      expect(mail.html).toContain(`/shop/e2e-barn-oppen-${fx.run}`);
      expect(mail.html).not.toContain("Lindqvist");
      expect((await run()).shops).toBe(0);
    });

    it("säger vilken dag butiken öppnar när försäljningen inte har börjat", async () => {
      const before = await fx.db
        .select()
        .from(fx.schema.campaigns)
        .where(fx.eq(fx.schema.campaigns.id, fx.ids.campaign));
      await setCampaign({
        startDate: iso(5 * DAY),
        endDate: iso(20 * DAY),
        allowSalesOutsidePeriod: false,
      });
      try {
        const { user } = await approvedChild("snart");
        expect((await run()).shops).toBe(1);
        expect(mailsTo(user.email)[0].subject).toMatch(/^Din butik öppnar \d+ \S+ \d{4}$/);
      } finally {
        const { startDate, endDate, allowSalesOutsidePeriod } = before[0]!;
        await setCampaign({ startDate, endDate, allowSalesOutsidePeriod });
      }
    });

    it("väntar tills försäljningen har startat, och hoppar över ett konto som ska raderas", async () => {
      await setCampaign({ status: "DRAFT" });
      const { user } = await approvedChild("vantar");
      const leaving = await approvedChild("raderas");
      await fx.db
        .update(fx.schema.users)
        .set({ scheduledDeletionAt: new Date(Date.now() + DAY) })
        .where(fx.eq(fx.schema.users.id, leaving.user.id));
      expect((await run()).shops).toBe(0);
      await setCampaign({ status: "ACTIVE" });
      expect((await run()).shops).toBe(1);
      expect(mailsTo(user.email)).toHaveLength(1);
      expect(mailsTo(leaving.user.email)).toHaveLength(0);
    });
  });

  describe("bytt lösenord", () => {
    const first = "ett-tillrackligt-langt-losenord-1";
    const second = "ett-tillrackligt-langt-losenord-2";

    async function account(label: string, passwordHash: string) {
      const [user] = await fx.db
        .insert(fx.schema.users)
        .values({
          email: `e2e-losen-${label}-${fx.run}@roots-test.local`,
          passwordHash,
          role: "TEAM_LEADER",
          orgId: fx.ids.org,
          contactName: "Karin Ledare",
        })
        .returning();
      extraUsers.push(user!.id);
      return user!;
    }

    async function reset(user: { id: string; passwordHash: string }) {
      const { issuePasswordResetToken } = await import("./password-reset-tokens");
      return fx.json("/v1/auth/reset-password", "POST", {
        token: issuePasswordResetToken(user.id, user.passwordHash),
        newPassword: second,
      });
    }

    it("ägaren får veta det, från inställningarna och via glömt lösenord", async () => {
      const user = await account("byter", await hash(first));
      const { cookie } = await fx.asUser(user.id);
      const wrong = await fx.json(
        "/v1/auth/change-password",
        "POST",
        { currentPassword: "fel-losenord-helt-enkelt", newPassword: second },
        cookie
      );
      expect(wrong.status).toBe(401);
      expect(mailsTo(user.email)).toHaveLength(0);

      const res = await fx.json(
        "/v1/auth/change-password",
        "POST",
        { currentPassword: first, newPassword: second },
        cookie
      );
      expect(res.status).toBe(200);
      const [mail] = mailsTo(user.email);
      expect(mail.subject).toBe("Ditt lösenord hos Roots är bytt");
      expect(mail.html).toContain("Hej Karin!");
      expect(mail.html).toContain("/glomt-losenord");
      expect(mail.html).not.toContain(second);

      const forgot = await account("glomt", await hash(first));
      expect((await reset(forgot)).status).toBe(200);
      expect(mailsTo(forgot.email)).toHaveLength(1);
    });

    it("den som väljer sitt första lösenord via en inbjudan får inget mejl", async () => {
      const user = await account("inbjuden", `invite-pending-${randomUUID()}`);
      expect((await reset(user)).status).toBe(200);
      expect(mailsTo(user.email)).toHaveLength(0);
    });

    it("bytet går igenom även när mejlet inte gör det", async () => {
      const user = await account("utan-mejl", await hash(first));
      rejected.add(user.email);
      expect((await reset(user)).status).toBe(200);
    });
  });
});
