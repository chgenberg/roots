/**
 * INTEGRATIONSTEST — reserven som stämmer av obetalda kortordrar mot Stripe.
 *
 * En köpare som stänger fliken efter betalningen kommer aldrig till
 * kvittosidan. Utan webhook blir ordern då liggande som obetald fast kortet
 * är draget. Jobbet frågar Stripe och låter svaret gå samma väg som
 * kvittosidan och webhooken: betalningen räknas en gång, beloppet
 * kontrolleras, bekräftelsen går en gång.
 *
 * Stripe är en låtsasklient och mejlen fångas i minnet. Inga riktiga
 * betalningar eller utskick.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { and, eq } from "drizzle-orm";
import {
  createSalesFixture,
  type SalesFixture,
} from "../../routes/__fixtures__/sales-fixture";
import type { StripeSessionSnapshot } from "./stripe";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const ALERT_TO = "larm@roots-test.local";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const share = (goodsOre: number) => Math.round(goodsOre * 0.35);

describe.skipIf(!HAS_DB)("avstämning av obetalda ordrar mot Stripe (integration)", () => {
  let fx: SalesFixture;
  let job: typeof import("./reconcile-unpaid");
  let stripe: typeof import("./stripe");
  let email: typeof import("../email");
  let redis: typeof import("../redis")["redis"];
  let tokens: typeof import("../order-view-tokens");

  const previousAlertEmail = process.env.ALERT_EMAIL;
  const sent: Array<{ to: string; subject: string; html: string; at: number }> = [];
  /** Mottagare vars nästa mejl Resend säger nej till (för många mejl i följd). */
  const rejectNext = new Set<string>();
  /** Vad låtsas-Stripe svarar per session. Okänd session = öppen och obetald. */
  const sessions = new Map<string, Partial<StripeSessionSnapshot> | Error>();
  const lookups: string[] = [];
  let seq = 0;

  const fakeStripe = async (sessionId: string): Promise<StripeSessionSnapshot> => {
    lookups.push(sessionId);
    const answer = sessions.get(sessionId);
    if (answer instanceof Error) throw answer;
    return {
      sessionId,
      orderId: null,
      site: null,
      paid: false,
      expired: false,
      amountTotalOre: null,
      currency: "SEK",
      selectedPaymentMethod: "card",
      locale: "sv",
      paymentIntentId: null,
      paidAt: null,
      amountRefundedOre: null,
      ...answer,
    };
  };

  // Omgången håller sig till fixturens kampanj: andra testfiler kan ha
  // väntande ordrar i samma databas.
  const run = (campaignId: string = fx.ids.campaign) =>
    job.runPaymentReconcile({
      getSession: fakeStripe,
      within: eq(fx.schema.customerOrders.campaignId, campaignId),
    });

  /** En kortorder som väntar på betalning, som kassan lämnar den. */
  async function seedPending(order: {
    goodsOre: number;
    ageMs: number;
    shippingOre?: number;
  }) {
    seq += 1;
    const sessionId = `cs_test_recon_${fx.run}_${seq}`;
    const customerEmail = `e2e-recon-${fx.run}-${seq}@roots-test.local`;
    const shippingOre = order.shippingOre ?? 0;
    const [row] = await fx.db
      .insert(fx.schema.customerOrders)
      .values({
        orgId: fx.ids.org,
        campaignId: fx.ids.campaign,
        teamId: fx.ids.team,
        sellerId: fx.ids.seller,
        customerName: `Hemlig Köpare ${seq}`,
        customerEmail,
        deliveryType: "BULK",
        paymentMethod: "STRIPE",
        stripeCheckoutSessionId: sessionId,
        status: "PENDING",
        totalOre: order.goodsOre + shippingOre,
        shippingOre,
        marginPercentAtSale: 35,
        termsAcceptedAt: new Date(),
        createdAt: new Date(Date.now() - order.ageMs),
      })
      .returning();
    await fx.db.insert(fx.schema.customerOrderLines).values({
      orderId: row.id,
      productId: fx.ids.productA,
      qty: 1,
      unitPriceOre: order.goodsOre,
    });
    return { id: row.id, sessionId, customerEmail, totalOre: row.totalOre };
  }

  const paid = (totalOre: number): Partial<StripeSessionSnapshot> => ({
    paid: true,
    amountTotalOre: totalOre,
    currency: "SEK",
  });

  async function audits(orderId: string, action: string) {
    const rows = await fx.db
      .select()
      .from(fx.schema.auditLogs)
      .where(fx.eq(fx.schema.auditLogs.entityId, orderId));
    return rows.filter((r) => r.action === action);
  }

  /** Granskningslogg och bekräftelsemejl skrivs utan att vägen väntar på dem. */
  async function waitFor(check: () => Promise<boolean>, label: string) {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`väntade förgäves på: ${label}`);
  }

  /** Låter det som skrivs i bakgrunden hinna klart, så att "inget mer hände" går att påstå. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

  const alerts = () => sent.filter((m) => m.to === ALERT_TO);
  const mailsTo = (address: string) => sent.filter((m) => m.to === address);

  beforeAll(async () => {
    process.env.ALERT_EMAIL = ALERT_TO;
    fx = await createSalesFixture({ label: "recon" });
    job = await import("./reconcile-unpaid");
    stripe = await import("./stripe");
    email = await import("../email");
    tokens = await import("../order-view-tokens");
    ({ redis } = await import("../redis"));
  });

  beforeEach(async () => {
    sent.length = 0;
    lookups.length = 0;
    sessions.clear();
    rejectNext.clear();
    await redis.del(
      "alert:sent:payment-reconcile-failed",
      "lock:payment-reconcile",
      "payment-reconcile:failed-runs"
    );
    vi.spyOn(email, "getEmailSender").mockReturnValue({
      sendEmail: async (msg: { to: string; subject: string; html: string }) => {
        if (rejectNext.delete(msg.to)) {
          return { success: false, error: "Too many requests" };
        }
        sent.push({ to: msg.to, subject: msg.subject, html: msg.html, at: Date.now() });
        return { success: true, id: `test-${sent.length}` };
      },
    } as unknown as ReturnType<typeof email.getEmailSender>);
  });

  afterEach(async () => {
    await settle();
    vi.restoreAllMocks();
    // Ordrar som ett test lämnat väntande ska inte följa med in i nästa.
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ status: "CANCELLED" })
      .where(
        and(
          eq(fx.schema.customerOrders.campaignId, fx.ids.campaign),
          eq(fx.schema.customerOrders.status, "PENDING")
        )
      );
  });

  afterAll(async () => {
    if (previousAlertEmail === undefined) delete process.env.ALERT_EMAIL;
    else process.env.ALERT_EMAIL = previousAlertEmail;
    if (!HAS_DB || !fx) return;
    await fx.cleanup();
  });

  it("gör ingenting i stubbläge, där Stripe svarar betald på allt", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    // Ingen låtsasklient skickas in och ingen Stripe-nyckel finns.
    const result = await job.runPaymentReconcile();
    expect(result.skipped).toBe("stripe-not-configured");
    expect(result.ok).toBe(true);
    expect((await fx.getOrder(order.id)).status).toBe("PENDING");
    expect(sent).toHaveLength(0);
  });

  it("markerar en order som är betald hos Stripe som betald, en gång, och larmar en gång", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(order.sessionId, paid(order.totalOre));

    const first = await run();
    expect(first.ok).toBe(true);
    expect(first.repaired).toEqual([order.id]);

    const row = await fx.getOrder(order.id);
    expect(row.status).toBe("PAID");
    expect(row.paidAt).toBeInstanceOf(Date);
    expect(row.selectedPaymentMethod).toBe("card");

    // Bekräftelsen till köparen går en gång.
    await waitFor(
      async () => mailsTo(order.customerEmail).length === 1,
      "bekräftelsemejlet"
    );
    await waitFor(
      async () => (await audits(order.id, "order.paid")).length === 1,
      "granskningsloggen"
    );
    const [audit] = await audits(order.id, "order.paid");
    expect(audit.meta).toMatchObject({
      source: "reconcile_job",
      stripeSessionId: order.sessionId,
      totalOre: order.totalOre,
    });

    // Ett larm för ordern, med order-id och belopp men utan köparens uppgifter.
    expect(alerts()).toHaveLength(1);
    const alert = alerts()[0];
    expect(alert.subject).toMatch(/lagats/);
    expect(alert.html).toContain(order.id);
    expect(alert.html).toContain("399 kr");
    expect(alert.html).not.toContain("Hemlig Köpare");
    expect(alert.html).not.toContain(order.customerEmail);

    // Nästa körning frågar inte om ordern igen och larmar inte igen.
    lookups.length = 0;
    const second = await run();
    expect(second.repaired).toEqual([]);
    expect(lookups).not.toContain(order.sessionId);
    await settle();
    expect(alerts()).toHaveLength(1);
    expect(mailsTo(order.customerEmail)).toHaveLength(1);
    expect(await audits(order.id, "order.paid")).toHaveLength(1);
    expect((await fx.getOrder(order.id)).status).toBe("PAID");
  });

  it("räknar betalningen en gång när jobbet och kvittosidan kör samtidigt", async () => {
    // Två grupper, så att båda hinner först var sin gång. Den som ska komma
    // sist får svar från Stripe först när den andra har bokfört betalningen.
    const jobFirst = await Promise.all(
      [39_900, 29_900, 69_800].map((goodsOre) =>
        seedPending({ goodsOre, ageMs: 60 * MINUTE })
      )
    );
    const receiptFirst = await Promise.all(
      [39_900, 29_900, 19_900].map((goodsOre) =>
        seedPending({ goodsOre, ageMs: 30 * MINUTE })
      )
    );
    const orders = [...jobFirst, ...receiptFirst];
    for (const order of orders) sessions.set(order.sessionId, paid(order.totalOre));

    const lastFor = (last: typeof orders) => async (sessionId: string) => {
      const order = last.find((o) => o.sessionId === sessionId);
      if (order) {
        await waitFor(
          async () => (await fx.getOrder(order.id)).status === "PAID",
          "att den andra vägen bokför betalningen"
        );
      }
      return fakeStripe(sessionId);
    };
    // Kvittosidan frågar samma låtsas-Stripe som jobbet.
    vi.spyOn(stripe, "getCheckoutSession").mockImplementation(lastFor(jobFirst));

    const [result, ...confirmed] = await Promise.all([
      job.runPaymentReconcile({
        getSession: lastFor(receiptFirst),
        within: eq(fx.schema.customerOrders.campaignId, fx.ids.campaign),
      }),
      ...orders.map((order) => fx.pay(order.id, tokens.issueOrderViewToken(order.id))),
    ]);
    expect(result.ok).toBe(true);
    // Jobbet lagade dem det hann först till, och bara dem.
    expect([...result.repaired].sort()).toEqual(jobFirst.map((o) => o.id).sort());
    // Kvittosidan svarar betald oavsett vem som hann först.
    expect(confirmed).toEqual(orders.map(() => "PAID"));

    for (const order of orders) {
      expect((await fx.getOrder(order.id)).status).toBe("PAID");
      await waitFor(
        async () => (await audits(order.id, "order.paid")).length >= 1,
        "granskningsloggen"
      );
      await waitFor(
        async () => mailsTo(order.customerEmail).length >= 1,
        "bekräftelsemejlet"
      );
    }
    await settle();
    for (const order of orders) {
      const paidAudits = await audits(order.id, "order.paid");
      expect(paidAudits).toHaveLength(1);
      expect(paidAudits[0].meta).toMatchObject({
        source: jobFirst.includes(order) ? "reconcile_job" : "confirm_polling",
      });
      expect(mailsTo(order.customerEmail)).toHaveLength(1);
    }
    // Ett samlat larm för omgången, med de ordrar jobbet lagade och inga
    // av dem kvittosidan tog.
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0].subject).toMatch(/3 betalda ordrar/);
    for (const order of jobFirst) expect(alerts()[0].html).toContain(order.id);
    for (const order of receiptFirst) expect(alerts()[0].html).not.toContain(order.id);
    // Pausen på 4 s ovan lämnar för lite marginal mot standardgränsen 5 s
    // när hela sviten kör parallellt.
  }, 15_000);

  it("lämnar en order vars betalsida är öppen och obetald", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    // Inget svar inlagt: sessionen är öppen och obetald.
    const first = await run();
    expect(first.ok).toBe(true);
    expect(first.open).toBe(1);
    expect(lookups).toContain(order.sessionId);
    expect((await fx.getOrder(order.id)).status).toBe("PENDING");

    // Köparen kan fortfarande betala. Ordern frågas inte om varje körning.
    lookups.length = 0;
    await run();
    expect(lookups).not.toContain(order.sessionId);
    expect((await fx.getOrder(order.id)).status).toBe("PENDING");
    await settle();
    expect(sent).toHaveLength(0);
  });

  const sessionMissing = () =>
    new Stripe.errors.StripeInvalidRequestError({
      type: "invalid_request_error",
      code: "resource_missing",
      message: "No such checkout.session",
    });

  it("låter ordrar som är för nya vara", async () => {
    const fresh = await seedPending({ goodsOre: 39_900, ageMs: 5 * MINUTE });
    sessions.set(fresh.sessionId, paid(fresh.totalOre));

    const result = await run();
    expect(result.checked).toBe(0);
    expect(lookups).toEqual([]);
    expect((await fx.getOrder(fresh.id)).status).toBe("PENDING");
  });

  it("frågar också om ordrar äldre än sju dagar, och stänger dem bara på Stripes svar", async () => {
    const expired = await seedPending({ goodsOre: 39_900, ageMs: 24 * DAY });
    const unknown = await seedPending({ goodsOre: 39_900, ageMs: 23 * DAY });
    const paidLate = await seedPending({ goodsOre: 39_900, ageMs: 22 * DAY });
    const noAnswer = await seedPending({ goodsOre: 39_900, ageMs: 21 * DAY });
    const live = await seedPending({ goodsOre: 39_900, ageMs: 20 * DAY });
    // En skarp session som testnyckeln inte kan se: "finns inte" säger inget.
    const liveSession = `cs_live_recon_${fx.run}`;
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ stripeCheckoutSessionId: liveSession })
      .where(eq(fx.schema.customerOrders.id, live.id));
    sessions.set(expired.sessionId, { paid: false, expired: true });
    sessions.set(unknown.sessionId, sessionMissing());
    sessions.set(paidLate.sessionId, paid(paidLate.totalOre));
    sessions.set(noAnswer.sessionId, new Error("Stripe svarar inte"));
    sessions.set(liveSession, sessionMissing());

    const result = await run();
    expect(result.checked).toBe(5);
    expect(result.expired).toBe(1);
    expect(result.closedUnknown).toEqual([unknown.id]);
    expect(result.repaired).toEqual([paidLate.id]);
    expect((await fx.getOrder(expired.id)).status).toBe("FAILED");
    expect((await fx.getOrder(unknown.id)).status).toBe("FAILED");
    expect((await fx.getOrder(paidLate.id)).status).toBe("PAID");
    expect((await fx.getOrder(noAnswer.id)).status).toBe("PENDING");
    expect((await fx.getOrder(live.id)).status).toBe("PENDING");
    await waitFor(
      async () => (await audits(unknown.id, "order.failed")).length === 1,
      "granskningsloggen"
    );
    expect((await audits(unknown.id, "order.failed"))[0].meta).toMatchObject({
      reason: "stripe_session_unknown",
      source: "reconcile_job",
    });
    // Köparen vars betalning hittades får sin bekräftelse. De andra inget.
    expect(mailsTo(paidLate.customerEmail)).toHaveLength(1);
    expect(mailsTo(expired.customerEmail)).toHaveLength(0);
    expect(mailsTo(unknown.customerEmail)).toHaveLength(0);

    // Lagade ordrar ska inte följa med in i testerna som räknar försäljning.
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ status: "CANCELLED" })
      .where(eq(fx.schema.customerOrders.id, paidLate.id));
  });

  it("tar de gamla några i taget", async () => {
    for (let i = 0; i < 12; i += 1) {
      const order = await seedPending({ goodsOre: 39_900, ageMs: (30 + i) * DAY });
      sessions.set(order.sessionId, { paid: false, expired: true });
    }
    expect((await run()).expired).toBe(job.RECONCILE_OLD_BATCH_SIZE);
    expect((await run()).expired).toBe(12 - job.RECONCILE_OLD_BATCH_SIZE);
  });

  it("stänger en order vars betalsida gått ut, som checkout.session.expired", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 3 * 60 * MINUTE });
    sessions.set(order.sessionId, { paid: false, expired: true });

    const result = await run();
    expect(result.ok).toBe(true);
    expect(result.expired).toBe(1);
    expect(result.repaired).toEqual([]);

    const row = await fx.getOrder(order.id);
    expect(row.status).toBe("FAILED");
    expect(row.paidAt).toBeNull();
    await waitFor(
      async () => (await audits(order.id, "order.failed")).length === 1,
      "granskningsloggen"
    );
    expect((await audits(order.id, "order.failed"))[0].meta).toMatchObject({
      reason: "stripe_expired",
      source: "reconcile_job",
    });
    await settle();
    // Ett övergivet köp är inget fel: varken larm eller mejl till köparen.
    expect(sent).toHaveLength(0);

    lookups.length = 0;
    await run();
    expect(lookups).not.toContain(order.sessionId);
  });

  it("larmar och markerar inte betald när beloppet inte stämmer", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(order.sessionId, paid(order.totalOre - 10_000));

    const result = await run();
    expect(result.mismatched).toEqual([order.id]);
    expect(result.repaired).toEqual([]);

    const row = await fx.getOrder(order.id);
    expect(row.status).not.toBe("PAID");
    expect(row.status).toBe("FAILED");
    expect(row.paidAt).toBeNull();

    await waitFor(async () => alerts().length === 1, "larmet");
    const alert = alerts()[0];
    expect(alert.subject).toMatch(/stämmer inte/);
    expect(alert.html).toContain(order.id);
    expect(alert.html).toContain("399 kr");
    expect(alert.html).toContain("299 kr");
    expect(alert.html).not.toContain("Hemlig Köpare");
    expect(alert.html).not.toContain(order.customerEmail);

    // Ordern frågas inte om igen, och ingen bekräftelse går till köparen.
    lookups.length = 0;
    await run();
    expect(lookups).not.toContain(order.sessionId);
    await settle();
    expect(alerts()).toHaveLength(1);
    expect(mailsTo(order.customerEmail)).toHaveLength(0);
    expect(await audits(order.id, "order.paid")).toHaveLength(0);
  });

  it("larmar en gång och slutar fråga när Stripe tagit betalt i fel valuta", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(order.sessionId, { ...paid(order.totalOre), currency: "EUR" });

    const result = await run();
    expect(result.mismatched).toEqual([order.id]);
    expect((await fx.getOrder(order.id)).status).not.toBe("PAID");
    await waitFor(async () => alerts().length === 1, "larmet");

    lookups.length = 0;
    await run();
    expect(lookups).not.toContain(order.sessionId);
    await settle();
    expect(alerts()).toHaveLength(1);
    expect(mailsTo(order.customerEmail)).toHaveLength(0);
  });

  it("slutar fråga om en session som Stripe inte känner till, utan att larma", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(order.sessionId, sessionMissing());

    const result = await run();
    expect(result.ok).toBe(true);
    expect(result.unknownSession).toBe(1);
    expect((await fx.getOrder(order.id)).status).toBe("PENDING");
    // Frågas om igen efter tolv timmar, inte efter en vecka.
    const ttl = await redis.ttl(`payment-reconcile:wait:${order.id}`);
    expect(ttl).toBeGreaterThan(11 * 60 * 60);
    expect(ttl).toBeLessThanOrEqual(12 * 60 * 60);

    lookups.length = 0;
    await run();
    expect(lookups).not.toContain(order.sessionId);
    await settle();
    expect(sent).toHaveLength(0);
  });

  it("larmar först när två omgångar i rad misslyckats, en gång, och igen först efter att det fungerat", async () => {
    const a = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    const b = await seedPending({ goodsOre: 29_900, ageMs: 40 * MINUTE });
    sessions.set(a.sessionId, new Error("connect ETIMEDOUT"));
    sessions.set(b.sessionId, new Error("connect ETIMEDOUT"));
    const clearWaits = () =>
      redis.del(`payment-reconcile:wait:${a.id}`, `payment-reconcile:wait:${b.id}`);
    const jobAlerts = () => alerts().filter((m) => /fungerar inte/.test(m.subject));

    // En misslyckad omgång larmar inte: nästa omgång kan klara det.
    const first = await run();
    expect(first.ok).toBe(false);
    expect(first.errors).toBe(2);
    expect(first.failure).toMatch(/ETIMEDOUT/);
    expect(first.failedRuns).toBe(1);
    expect(jobAlerts()).toHaveLength(0);
    expect((await fx.getOrder(a.id)).status).toBe("PENDING");

    // Två i rad gör det.
    await clearWaits();
    const second = await run();
    expect(second.ok).toBe(false);
    expect(second.failedRuns).toBe(2);
    expect(jobAlerts()).toHaveLength(1);
    expect(jobAlerts()[0].html).toMatch(/två omgångar i rad/);
    expect(jobAlerts()[0].html).not.toContain("Hemlig Köpare");

    // Fortfarande nere: samma larm skickas inte en gång till.
    await clearWaits();
    expect((await run()).ok).toBe(false);
    // En omgång utan något att fråga om släpper inte larmet.
    expect((await run()).ok).toBe(true);
    expect(jobAlerts()).toHaveLength(1);

    // Stripe svarar igen. Ordern lagas, och larmet om jobbet släpps.
    await clearWaits();
    sessions.set(a.sessionId, paid(a.totalOre));
    sessions.delete(b.sessionId);
    const up = await run();
    expect(up.ok).toBe(true);
    expect(up.repaired).toEqual([a.id]);
    expect(jobAlerts()).toHaveLength(1);

    // Nästa avbrott räknas från början: en omgång larmar inte, två gör det.
    await clearWaits();
    sessions.set(b.sessionId, new Error("connect ETIMEDOUT"));
    expect((await run()).failedRuns).toBe(1);
    expect(jobAlerts()).toHaveLength(1);
    await clearWaits();
    expect((await run()).failedRuns).toBe(2);
    expect(jobAlerts()).toHaveLength(2);
  });

  it("larmar inte när en enda order fallerar en gång", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(order.sessionId, new Error("connect ECONNRESET"));
    const result = await run();
    expect(result.ok).toBe(false);
    expect(result.failedRuns).toBe(1);

    // Nästa omgång får svar, och räkningen börjar om.
    await redis.del(`payment-reconcile:wait:${order.id}`);
    sessions.delete(order.sessionId);
    expect((await run()).ok).toBe(true);
    await redis.del(`payment-reconcile:wait:${order.id}`);
    sessions.set(order.sessionId, new Error("connect ECONNRESET"));
    expect((await run()).failedRuns).toBe(1);
    await settle();
    expect(sent).toHaveLength(0);
  });

  it("betalar inte en order som Stripe redan betalat tillbaka på, utan larmar", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(order.sessionId, { ...paid(order.totalOre), amountRefundedOre: 39_900 });

    const result = await run();
    expect(result.ok).toBe(true);
    expect(result.refundedInStripe).toEqual([order.id]);
    expect(result.repaired).toEqual([]);
    const row = await fx.getOrder(order.id);
    expect(row.status).toBe("PENDING");
    expect(row.paidAt).toBeNull();

    expect(alerts()).toHaveLength(1);
    expect(alerts()[0].subject).toMatch(/Kritiskt.*återbetald/);
    expect(alerts()[0].html).toContain(order.id);
    expect(alerts()[0].html).toContain("399 kr");
    expect(alerts()[0].html).not.toContain("Hemlig Köpare");
    expect(mailsTo(order.customerEmail)).toHaveLength(0);
    await waitFor(
      async () => (await audits(order.id, "order.paid_refunded_in_stripe")).length === 1,
      "granskningsloggen"
    );

    // Stripes svar ändras inte: ordern frågas inte om och larmar inte igen.
    lookups.length = 0;
    await run();
    expect(lookups).not.toContain(order.sessionId);
    await settle();
    expect(alerts()).toHaveLength(1);
    expect(await audits(order.id, "order.paid")).toHaveLength(0);
  });

  it("sätter betaltiden till när kunden betalade, inte när ordern lagades", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 3 * 60 * MINUTE });
    const paidAt = new Date(Date.now() - 2 * 60 * MINUTE - 51 * 1000);
    paidAt.setMilliseconds(0);
    sessions.set(order.sessionId, { ...paid(order.totalOre), paidAt });

    expect((await run()).repaired).toEqual([order.id]);
    expect((await fx.getOrder(order.id)).paidAt?.getTime()).toBe(paidAt.getTime());
  });

  it("skickar bekräftelser och larm ett i taget, med paus emellan, och ett larm för omgången", async () => {
    const orders = await Promise.all(
      [39_900, 29_900, 19_900].map((goodsOre, i) =>
        seedPending({ goodsOre, ageMs: (30 + i) * MINUTE })
      )
    );
    for (const order of orders) sessions.set(order.sessionId, paid(order.totalOre));

    const result = await run();
    expect(result.repaired).toHaveLength(3);
    expect(result.confirmationsSent).toBe(3);
    // Allt är skickat när omgången är klar: inget går i bakgrunden.
    for (const order of orders) expect(mailsTo(order.customerEmail)).toHaveLength(1);
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0].html).toMatch(/fått sin bekräftelse/);
    for (const order of orders) expect(alerts()[0].html).toContain(order.id);

    // Fyra mejl i följd, med minst en halv sekunds mellanrum.
    expect(sent).toHaveLength(4);
    for (let i = 1; i < sent.length; i += 1) {
      expect(sent[i].at - sent[i - 1].at).toBeGreaterThanOrEqual(450);
    }
  });

  it("tar om en bekräftelse som Resend sa nej till, nästa omgång", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    // Betald för tio minuter sedan, så att omtaget inte väntar på kvittosidan.
    sessions.set(order.sessionId, {
      ...paid(order.totalOre),
      paidAt: new Date(Date.now() - 10 * MINUTE),
    });
    rejectNext.add(order.customerEmail);

    const first = await run();
    expect(first.repaired).toEqual([order.id]);
    expect(first.confirmationsFailed).toBe(1);
    expect(mailsTo(order.customerEmail)).toHaveLength(0);
    expect((await fx.getOrder(order.id)).confirmationEmailSentAt).toBeNull();
    // Larmet säger att bekräftelsen inte gick iväg.
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0].html).toMatch(/gick inte iväg/);

    const second = await run();
    expect(second.confirmationsSent).toBe(1);
    expect(mailsTo(order.customerEmail)).toHaveLength(1);
    expect((await fx.getOrder(order.id)).confirmationEmailSentAt).toBeInstanceOf(Date);

    // Och aldrig två gånger.
    await run();
    expect(mailsTo(order.customerEmail)).toHaveLength(1);
    expect(alerts()).toHaveLength(1);
  });

  it("tar om bekräftelser för ordrar betalda de senaste sju dagarna, även skickade", async () => {
    async function seedPaid(
      paidAgoMs: number,
      confirmed: boolean,
      extra: { status?: "PAID" | "SHIPPED"; locale?: string } = {}
    ) {
      seq += 1;
      const customerEmail = `e2e-recon-${fx.run}-${seq}@roots-test.local`;
      const [row] = await fx.db
        .insert(fx.schema.customerOrders)
        .values({
          orgId: fx.ids.org,
          campaignId: fx.ids.campaign,
          teamId: fx.ids.team,
          sellerId: fx.ids.seller,
          customerName: `Hemlig Köpare ${seq}`,
          customerEmail,
          deliveryType: "BULK",
          paymentMethod: "STRIPE",
          stripeCheckoutSessionId: `cs_test_recon_${fx.run}_${seq}`,
          status: "PAID",
          ...extra,
          totalOre: 39_900,
          marginPercentAtSale: 35,
          termsAcceptedAt: new Date(),
          paidAt: new Date(Date.now() - paidAgoMs),
          confirmationEmailSentAt: confirmed ? new Date() : null,
          createdAt: new Date(Date.now() - paidAgoMs - MINUTE),
        })
        .returning();
      await fx.db.insert(fx.schema.customerOrderLines).values({
        orderId: row.id,
        productId: fx.ids.productA,
        qty: 1,
        unitPriceOre: 39_900,
      });
      return { id: row.id, customerEmail };
    }
    const recent = await seedPaid(60 * MINUTE, false);
    const late = await seedPaid(6 * DAY, false, { status: "SHIPPED", locale: "en" });
    const broken = await seedPaid(3 * DAY, false);
    rejectNext.add(broken.customerEmail);
    const old = await seedPaid(7 * DAY + 60 * MINUTE, false);
    const done = await seedPaid(60 * MINUTE, true);
    const justNow = await seedPaid(30 * 1000, false);

    const result = await run();
    expect(result.confirmationsSent).toBe(2);
    expect(result.confirmationsFailed).toBe(1);
    // På köparens språk, även när ordern hunnit skickas.
    expect(mailsTo(late.customerEmail)[0].subject).toMatch(/Order confirmation/);
    expect(mailsTo(recent.customerEmail)).toHaveLength(1);
    expect(mailsTo(recent.customerEmail)[0].subject).toMatch(/Orderbekräftelse/);
    // Äldre än sju dagar mejlas aldrig, och redan bekräftade inte igen.
    expect(mailsTo(old.customerEmail)).toHaveLength(0);
    expect(mailsTo(done.customerEmail)).toHaveLength(0);
    // Den nyss betalda lämnas åt kvittosidan.
    expect(mailsTo(justNow.customerEmail)).toHaveLength(0);
    // Ingen order lagades, så inget larm.
    expect(alerts()).toHaveLength(0);

    // Efter första dygnet försöks en bekräftelse en gång i timmen.
    await run();
    expect(mailsTo(recent.customerEmail)).toHaveLength(1);
    expect(mailsTo(broken.customerEmail)).toHaveLength(0);
    await redis.del(`payment-reconcile:wait:mail:${broken.id}`);
    await run();
    expect(mailsTo(broken.customerEmail)).toHaveLength(1);

    // De här ska inte följa med in i testerna som räknar lagets försäljning.
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ status: "CANCELLED" })
      .where(
        fx.inArray(fx.schema.customerOrders.id, [
          recent.id,
          late.id,
          broken.id,
          old.id,
          done.id,
          justNow.id,
        ])
      );
  });

  it("kör inte två omgångar samtidigt", async () => {
    const order = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(order.sessionId, paid(order.totalOre));
    await redis.set("lock:payment-reconcile", "annan-instans", "EX", 60);

    const result = await run();
    expect(result.skipped).toBe("already-running");
    expect(lookups).toEqual([]);
    expect((await fx.getOrder(order.id)).status).toBe("PENDING");
    // Den andra instansens lås ligger kvar.
    expect(await redis.get("lock:payment-reconcile")).toBe("annan-instans");
  });

  it("har en manuell startpunkt som kräver cron-token", async () => {
    const previousToken = process.env.INTERNAL_CRON_TOKEN;
    const call = (authorization?: string) =>
      fx.app.request("/v1/internal/cron/payment-reconcile", {
        method: "POST",
        headers: {
          "x-forwarded-for": `198.18.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`,
          ...(authorization ? { authorization } : {}),
        },
      });
    try {
      delete process.env.INTERNAL_CRON_TOKEN;
      expect((await call("Bearer whatever")).status).toBe(503);

      process.env.INTERNAL_CRON_TOKEN = "cron-test-token-0123456789abcdef";
      expect((await call()).status).toBe(401);
      expect((await call("Bearer fel-token")).status).toBe(401);

      const ok = await call("Bearer cron-test-token-0123456789abcdef");
      expect(ok.status).toBe(200);
      // Utan Stripe-nyckel finns inget att stämma av mot.
      expect(await ok.json()).toMatchObject({ ok: true, skipped: "stripe-not-configured" });
    } finally {
      if (previousToken === undefined) delete process.env.INTERNAL_CRON_TOKEN;
      else process.env.INTERNAL_CRON_TOKEN = previousToken;
    }
  });

  // De sista testerna lämnar en utbetalning för laget och ligger därför sist.

  it("lägger upp en väntande utbetalning när kampanjen avräknats utan att laget hade sålt något", async () => {
    // Avräkningen skapar ingen utbetalning för ett lag utan försäljning, och
    // den går inte att köra om. Här nollställs lagets tidigare ordrar så att
    // läget blir just det.
    await fx.db
      .update(fx.schema.customerOrders)
      .set({ status: "CANCELLED" })
      .where(eq(fx.schema.customerOrders.campaignId, fx.ids.campaign));
    await fx.db
      .update(fx.schema.campaigns)
      .set({ status: "SETTLED" })
      .where(eq(fx.schema.campaigns.id, fx.ids.campaign));
    expect(await fx.getPayout()).toBeUndefined();

    const late = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(late.sessionId, paid(late.totalOre));
    const result = await run();
    expect(result.repaired).toEqual([late.id]);

    const payout = await fx.getPayout();
    expect(payout).toMatchObject({
      status: "PENDING",
      teamId: fx.ids.team,
      orgId: fx.ids.org,
      totalSalesOre: 39_900,
      teamShareOre: share(39_900),
      rootsShareOre: 39_900 - share(39_900),
    });
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0].html).toMatch(/upplagd/);
    expect(alerts()[0].html).toContain("139,65 kr");
  });

  it("räknar om lagets väntande utbetalning när betalningen kom efter avräkningen", async () => {
    const payoutBefore = await fx.getPayout();
    expect(payoutBefore.status).toBe("PENDING");

    const late = await seedPending({ goodsOre: 29_900, shippingOre: 5500, ageMs: 30 * MINUTE });
    sessions.set(late.sessionId, paid(late.totalOre));
    const result = await run();
    expect(result.repaired).toEqual([late.id]);

    // Föreningen får 35 % på varorna i den sena ordern, inte på frakten.
    const payoutAfter = await fx.getPayout();
    expect(payoutAfter.status).toBe("PENDING");
    expect(payoutAfter.totalSalesOre).toBe(payoutBefore.totalSalesOre + 29_900);
    expect(payoutAfter.teamShareOre).toBe(payoutBefore.teamShareOre + share(29_900));
    expect(payoutAfter.rootsShareOre).toBe(
      payoutAfter.totalSalesOre - payoutAfter.teamShareOre
    );

    expect(alerts()).toHaveLength(1);
    expect(alerts()[0].html).toMatch(/omräknad/);
    await waitFor(
      async () => (await audits(late.id, "order.paid")).length === 1,
      "granskningsloggen"
    );
    expect((await audits(late.id, "order.paid"))[0].meta).toMatchObject({
      payout: { kind: "recalculated", payoutId: payoutAfter.id },
    });
  });

  it("rör inte en betald utbetalning, utan larmar om vad föreningen har kvar att få", async () => {
    const payoutBefore = await fx.getPayout();
    await fx.db
      .update(fx.schema.payouts)
      .set({ status: "PAID", paidAt: new Date() })
      .where(fx.eq(fx.schema.payouts.id, payoutBefore.id));

    const late = await seedPending({ goodsOre: 39_900, ageMs: 30 * MINUTE });
    sessions.set(late.sessionId, paid(late.totalOre));
    const result = await run();
    expect(result.repaired).toEqual([late.id]);
    expect((await fx.getOrder(late.id)).status).toBe("PAID");

    const payoutAfter = await fx.getPayout();
    expect(payoutAfter.status).toBe("PAID");
    expect(payoutAfter.totalSalesOre).toBe(payoutBefore.totalSalesOre);
    expect(payoutAfter.teamShareOre).toBe(payoutBefore.teamShareOre);
    expect(payoutAfter.rootsShareOre).toBe(payoutBefore.rootsShareOre);
    // Men den är flaggad, så att det syns på Utbetalningar och Idag.
    expect(payoutAfter.reviewRequiredAt).toBeInstanceOf(Date);

    // Utbetalningslistan visar vad föreningen har kvar att få.
    const internal = await fx.asUser(fx.ids.internalUser);
    const list = await fx.request("/v1/payouts", { headers: { cookie: internal.cookie } });
    expect(list.status).toBe(200);
    const listed = ((await list.json()) as {
      payouts: Array<{ id: string; review: Record<string, unknown> | null }>;
    }).payouts.find((p) => p.id === payoutAfter.id);
    expect(listed?.review).toMatchObject({
      needsReview: true,
      overpaidOre: 0,
      underpaidOre: share(39_900),
      outstandingUnderpaidOre: share(39_900),
      correctTeamShareOre: payoutBefore.teamShareOre + share(39_900),
    });

    // Notan säger att skillnaden beror på en sen betalning.
    const { buildSettlementStatement, statementToCsv } = await import(
      "../settlement/statement"
    );
    const statement = await buildSettlementStatement(fx.ids.campaign);
    expect(statement?.teams[0]?.payout).toMatchObject({
      differsFromStatement: true,
      differenceReason: "late_payment",
    });
    const csv = statementToCsv(statement!, "sv");
    expect(csv).toMatch(/betalades efter utbetalningen/);
    expect(csv).not.toMatch(/återbetalats efter utbetalningen/);

    // Ett larm för ordern, och det säger vad som återstår att reglera.
    await settle();
    expect(alerts()).toHaveLength(1);
    const alert = alerts()[0];
    expect(alert.subject).toMatch(/Kritiskt/);
    expect(alert.html).toContain(late.id);
    expect(alert.html).toMatch(/betalats ut/);
    // 35 % av 399 kr.
    expect(alert.html).toContain("139,65 kr");
    expect(alert.html).not.toContain("Hemlig Köpare");
  });

  it("larmar också när kvittosidan tar emot en betalning efter en betald utbetalning", async () => {
    const late = await seedPending({ goodsOre: 29_900, ageMs: 2 * MINUTE });
    sessions.set(late.sessionId, paid(late.totalOre));
    vi.spyOn(stripe, "getCheckoutSession").mockImplementation(fakeStripe);
    const payoutBefore = await fx.getPayout();

    expect(await fx.pay(late.id, tokens.issueOrderViewToken(late.id))).toBe("PAID");

    const payoutAfter = await fx.getPayout();
    expect(payoutAfter.teamShareOre).toBe(payoutBefore.teamShareOre);
    await waitFor(async () => alerts().length === 1, "larmet");
    expect(alerts()[0].subject).toMatch(/utbetalningen/);
    expect(alerts()[0].html).toContain(late.id);
    // Orderns andel är 35 % av 299 kr. Sammanlagt saknas också de 35 % av
    // 399 kr som kom efter utbetalningen i förra testet.
    expect(alerts()[0].html).toContain("104,65 kr");
    expect(alerts()[0].html).toContain("244,30 kr");
  });

  it("låter en kampanj som inte är avräknad vara: ingen utbetalning skapas", async () => {
    const other = await createSalesFixture({ label: "recon2" });
    try {
      const [row] = await other.db
        .insert(other.schema.customerOrders)
        .values({
          orgId: other.ids.org,
          campaignId: other.ids.campaign,
          teamId: other.ids.team,
          sellerId: other.ids.seller,
          customerName: "Hemlig Köpare",
          customerEmail: `e2e-recon2-${other.run}@roots-test.local`,
          paymentMethod: "STRIPE",
          stripeCheckoutSessionId: `cs_test_recon2_${other.run}`,
          status: "PENDING",
          totalOre: 39_900,
          marginPercentAtSale: 35,
          createdAt: new Date(Date.now() - 30 * MINUTE),
        })
        .returning();
      sessions.set(`cs_test_recon2_${other.run}`, paid(39_900));

      const result = await run(other.ids.campaign);
      expect(result.repaired).toEqual([row.id]);
      expect((await other.getOrder(row.id)).status).toBe("PAID");
      // Kampanjen pågår. Avräkningen tar med ordern när den körs.
      expect(await other.getPayout()).toBeUndefined();
      expect(alerts()).toHaveLength(1);
      expect(alerts()[0].html).not.toMatch(/avräknad/);
    } finally {
      await other.cleanup();
    }
  });
});
