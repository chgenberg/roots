import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, type SQL } from "drizzle-orm";
import { REVENUE_ORDER_STATUSES, isLocale } from "@roots/contracts";
import { db } from "@roots/db";
import { customerOrders } from "@roots/db/schema";
import { redis } from "../redis";
import { acquireLock, releaseLock } from "../redis-lock";
import { childLogger } from "../logger";
import { pauseBetweenSends } from "../team-invite-email";
import {
  getCheckoutSession,
  isStripeConfigured,
  isStripeSessionMissingError,
  STRIPE_BACKGROUND_READ_OPTIONS,
  type StripeSessionSnapshot,
} from "./stripe";
import {
  applyStripeSessionToPendingOrder,
  markOrderFailedFromStripe,
  noRequestHeaders,
  sendOrderConfirmationIfNeeded,
} from "./order-payment";
import {
  alertOrdersRepaired,
  alertReconcileJobFailed,
  clearReconcileJobFailed,
  type RepairedOrder,
} from "./payment-alerts";

/**
 * Reserven när varken kvittosidan eller webhooken når fram.
 *
 * En order blir betald hos oss när köparen kommer tillbaka till kvittosidan
 * eller när Stripes webhook kommer. Stänger köparen fliken efter betalningen
 * och webhooken saknas eller faller, står kortet draget medan ordern ligger
 * som obetald: inget mejl, inget paket, inga pengar till föreningen.
 *
 * Jobbet frågar Stripe om de ordrar som väntat en stund och låter svaret gå
 * samma väg som kvittosidans kontroll (`applyStripeSessionToPendingOrder`).
 * Stripe är facit: betald blir betald, en stängd betalsida stänger ordern,
 * en öppen lämnas till nästa körning. Ordrar äldre än sju dagar tas några i
 * taget, och de stängs också när Stripe svarar att sessionen inte finns.
 *
 * Jobbet skickar också köparens bekräftelse för de ordrar det lagar, och tar
 * om bekräftelser som inte gick iväg för ordrar betalda de senaste sju dagarna.
 * Resend tar emot ungefär två mejl i sekunden, så mejlen i en omgång går ett
 * i taget med paus emellan.
 */

const log = childLogger("payment-reconcile");

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Namnet på jobbet i schemaläggaren, hjärtslaget och cron-adressen. */
export const PAYMENT_RECONCILE_JOB = "payment-reconcile";
export const PAYMENT_RECONCILE_INTERVAL_MS = 5 * MINUTE_MS;

/**
 * Yngre ordrar lämnas i fred: köparen står troligen på betalsidan eller är
 * på väg till kvittot, och då gör kvittosidan jobbet själv.
 */
export const RECONCILE_MIN_AGE_MS = 10 * MINUTE_MS;

/**
 * Betalsidan stänger efter två timmar, så Stripe har ett slutligt svar långt
 * innan dess. Så här länge väntar en order även när Stripe inte känner till
 * sessionen, eftersom det kan bero på ett tillfälligt fel hos oss. Äldre
 * ordrar stängs på det svaret.
 */
export const RECONCILE_MAX_AGE_MS = 7 * DAY_MS;

/** Så många ordrar frågar en körning Stripe om. */
export const RECONCILE_BATCH_SIZE = 40;
/** Och så många av de äldre, efter de nya. */
export const RECONCILE_OLD_BATCH_SIZE = 10;
/** Så många väntande ordrar läses in för urvalet. */
const CANDIDATE_LIMIT = 200;
/**
 * En körning ska vara klar i god tid före nästa, och jobben i
 * schemaläggaren körs efter varandra. Det som inte hinns med tas nästa gång.
 */
const RUN_BUDGET_MS = 45_000;

const LOCK_KEY = "lock:payment-reconcile";
const LOCK_TTL_S = 10 * 60;

/**
 * Märken i Redis för ordrar som nyss kontrollerats, så att samma ordrar inte
 * tar hela omgången varje körning. Går märket inte att läsa kontrolleras
 * ordern ändå.
 */
const WAIT_PREFIX = "payment-reconcile:wait:";
/** Betalsidan är öppen: köparen kan fortfarande betala. */
const WAIT_OPEN_S = 15 * 60;
/** Stripe svarade inte för just den här ordern. */
const WAIT_ERROR_S = 15 * 60;
/** Stripes svar ändras inte av att fråga igen. */
const WAIT_FINAL_S = 365 * 24 * 60 * 60;
/**
 * Stripe känner inte till sessionen. Det brukar betyda en session från en
 * annan miljö, men det kan också vara en nyckel som byttes fel. Ordern frågas
 * om igen efter en halv dag, så att ett sådant fel inte tystar den i en vecka.
 */
const WAIT_UNKNOWN_S = 12 * 60 * 60;

/**
 * Bekräftelser som inte gick iväg tas om för ordrar betalda så här nyligen.
 * Aldrig äldre: första omgången i en ny miljö ska inte mejla gamla köpare.
 */
export const CONFIRMATION_RETRY_WINDOW_MS = 7 * DAY_MS;
/**
 * Yngre betalningar lämnas åt kvittosidan och webhooken, som skickar
 * bekräftelsen själva i samma ögonblick.
 */
const CONFIRMATION_RETRY_MIN_AGE_MS = 2 * MINUTE_MS;
const CONFIRMATION_RETRY_BATCH = 20;
const CONFIRMATION_CANDIDATE_LIMIT = 200;
/**
 * Första dygnet försöks varje omgång. Därefter en gång i timmen, så att en
 * adress som aldrig går att mejla inte tar platsen för nya köpare.
 */
const CONFIRMATION_FREQUENT_MS = DAY_MS;
const WAIT_CONFIRMATION_S = 60 * 60;

/**
 * Larmet om att jobbet inte fungerar går först när så här många omgångar i
 * rad har misslyckats. En enstaka omgång kan falla på en order eller ett
 * kort avbrott hos Stripe, och nästa omgång tar om den.
 */
export const RECONCILE_FAILED_RUNS_BEFORE_ALERT = 2;
const FAILED_RUNS_KEY = "payment-reconcile:failed-runs";
/** Räknaren nollas om jobbet inte körts på länge. */
const FAILED_RUNS_TTL_S = 2 * 60 * 60;

export interface ReconcileRunResult {
  /** Falskt när körningen inte kunde göra sitt jobb. */
  ok: boolean;
  skipped?: "stripe-not-configured" | "already-running";
  /** Väntande ordrar när körningen började, högst så många som läses in. */
  pending: number;
  /** Ordrar som Stripe tillfrågades om. */
  checked: number;
  /** Betalda hos Stripe, obetalda hos oss: nu markerade som betalda. */
  repaired: string[];
  /** Betalsidan stängd utan betalning: ordern stängd. */
  expired: number;
  /** Betalsidan öppen: lämnad till nästa körning. */
  open: number;
  /** Stripes belopp eller valuta stämmer inte med ordern. */
  mismatched: string[];
  /** Någon annan (kvittosidan, webhooken) hann före. */
  alreadyHandled: number;
  /** Stripe känner inte till sessionen. */
  unknownSession: number;
  /** Äldre ordrar som stängts för att Stripe inte känner till sessionen. */
  closedUnknown: string[];
  /** Betald hos Stripe men redan återbetald där: inte markerad, larmad. */
  refundedInStripe: string[];
  /** Bekräftelser som gick iväg i omgången (lagade ordrar och omtag). */
  confirmationsSent: number;
  /** Bekräftelser som inte gick iväg och tas om nästa omgång. */
  confirmationsFailed: number;
  errors: number;
  failure?: string;
  /** Misslyckade omgångar i rad, den här medräknad. Bara när `ok` är falskt. */
  failedRuns?: number;
}

export interface ReconcileOptions {
  now?: Date;
  /** Frågar Stripe om en session. Byts ut i tester. */
  getSession?: (sessionId: string) => Promise<StripeSessionSnapshot>;
  /**
   * Snävar in vilka ordrar omgången tar. Tester som delar databas med andra
   * håller sig till sin egen kampanj; i drift anges inget.
   */
  within?: SQL;
}

function emptyResult(): ReconcileRunResult {
  return {
    ok: true,
    pending: 0,
    checked: 0,
    repaired: [],
    expired: 0,
    open: 0,
    mismatched: [],
    alreadyHandled: 0,
    unknownSession: 0,
    closedUnknown: [],
    refundedInStripe: [],
    confirmationsSent: 0,
    confirmationsFailed: 0,
    errors: 0,
  };
}

/**
 * Håller takten mot Resend: gick ett mejl nyss väntar nästa en stund.
 */
function mailPacer() {
  let mailed = false;
  return {
    /** Före ett mejl, eller ett steg som kan skicka ett. */
    async before(): Promise<void> {
      if (mailed) await pauseBetweenSends();
      mailed = false;
    },
    /** Efter ett mejl, eller ett steg som kan ha skickat ett. */
    after(): void {
      mailed = true;
    },
  };
}

async function recentlyChecked(orderIds: string[]): Promise<Set<string>> {
  if (orderIds.length === 0) return new Set();
  try {
    const marks = await redis.mget(orderIds.map((id) => `${WAIT_PREFIX}${id}`));
    return new Set(orderIds.filter((_, i) => marks[i] !== null));
  } catch (err) {
    log.warn({ err }, "kunde inte läsa väntemärken; kontrollerar alla");
    return new Set();
  }
}

async function waitBeforeNextCheck(orderId: string, seconds: number): Promise<void> {
  try {
    await redis.set(`${WAIT_PREFIX}${orderId}`, "1", "EX", seconds);
  } catch {
    /* utan märket kontrolleras ordern igen nästa körning */
  }
}

/**
 * Stripes testnyckel hittar aldrig en skarp betalning. Då säger "finns inte"
 * ingenting om ordern, och den får inte stängas på det svaret.
 */
function keyCanSeeSession(sessionId: string): boolean {
  if (!sessionId.startsWith("cs_live_")) return true;
  return /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "");
}

function describeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.slice(0, 200);
}

/**
 * En omgång: läser väntande kortordrar, frågar Stripe och tillämpar svaret.
 * Kastar bara om ordrarna inte går att läsa ur databasen.
 */
export async function reconcileUnpaidOrders(
  options: ReconcileOptions = {}
): Promise<ReconcileRunResult> {
  const result = emptyResult();
  const getSession =
    options.getSession ??
    ((sessionId: string) => getCheckoutSession(sessionId, STRIPE_BACKGROUND_READ_OPTIONS));
  // I stubbläge svarar Stripe-lagret "betald" på allt. Det finns inget facit
  // att stämma av mot, och jobbet får inte betala ordrar på egen hand.
  if (!options.getSession && !isStripeConfigured()) {
    return { ...result, skipped: "stripe-not-configured" };
  }

  const now = options.now ?? new Date();
  const startedAt = Date.now();
  const oldBefore = new Date(now.getTime() - RECONCILE_MAX_AGE_MS);
  const loadWaiting = (age: SQL | undefined) =>
    db
      .select()
      .from(customerOrders)
      .where(
        and(
          eq(customerOrders.status, "PENDING"),
          eq(customerOrders.paymentMethod, "STRIPE"),
          isNotNull(customerOrders.stripeCheckoutSessionId),
          age,
          options.within
        )
      )
      .orderBy(asc(customerOrders.createdAt))
      .limit(CANDIDATE_LIMIT);
  const waiting = await loadWaiting(
    and(
      lt(customerOrders.createdAt, new Date(now.getTime() - RECONCILE_MIN_AGE_MS)),
      gte(customerOrders.createdAt, oldBefore)
    )
  );
  const old = await loadWaiting(lt(customerOrders.createdAt, oldBefore));
  result.pending = waiting.length + old.length;

  const skip = await recentlyChecked([...waiting, ...old].map((o) => o.id));
  // De nya först: där kan en köpare vänta på sin bekräftelse.
  const batch = [
    ...waiting.filter((o) => !skip.has(o.id)).slice(0, RECONCILE_BATCH_SIZE),
    ...old.filter((o) => !skip.has(o.id)).slice(0, RECONCILE_OLD_BATCH_SIZE),
  ];
  let firstError: string | null = null;
  const pacer = mailPacer();
  const repaired: RepairedOrder[] = [];
  const unknownSessions: string[] = [];

  for (const order of batch) {
    if (Date.now() - startedAt > RUN_BUDGET_MS) break;
    const sessionId = order.stripeCheckoutSessionId;
    if (!sessionId) continue;
    result.checked += 1;

    let snapshot: StripeSessionSnapshot;
    try {
      snapshot = await getSession(sessionId);
    } catch (err) {
      if (isStripeSessionMissingError(err)) {
        result.unknownSession += 1;
        if (order.createdAt < oldBefore && keyCanSeeSession(sessionId)) {
          try {
            const closed = await markOrderFailedFromStripe({
              order,
              snapshot: { sessionId },
              source: "reconcile_job",
              reason: "stripe_session_unknown",
              header: noRequestHeaders,
            });
            if (closed === "failed") result.closedUnknown.push(order.id);
          } catch (closeErr) {
            result.errors += 1;
            firstError ??= describeError(closeErr);
            log.error({ err: closeErr, orderId: order.id }, "kunde inte stänga ordern");
            await waitBeforeNextCheck(order.id, WAIT_ERROR_S);
          }
          continue;
        }
        unknownSessions.push(order.id);
        await waitBeforeNextCheck(order.id, WAIT_UNKNOWN_S);
        continue;
      }
      result.errors += 1;
      firstError ??= describeError(err);
      log.warn({ err, orderId: order.id }, "kunde inte fråga Stripe om ordern");
      await waitBeforeNextCheck(order.id, WAIT_ERROR_S);
      continue;
    }

    try {
      // En betald session kan ge ett larm (fel belopp, redan återbetald,
      // stängd order). Det mejlet väntas in, och nästa får vänta på sin tur.
      if (snapshot.paid) await pacer.before();
      const applied = await applyStripeSessionToPendingOrder({
        order,
        snapshot,
        source: "reconcile_job",
        header: noRequestHeaders,
      });
      if (snapshot.paid && applied.outcome !== "paid") pacer.after();
      switch (applied.outcome) {
        case "paid": {
          result.repaired.push(order.id);
          log.warn(
            { orderId: order.id, totalOre: order.totalOre },
            "order betald hos Stripe men obetald hos oss — markerad som betald"
          );
          await pacer.before();
          const confirmation = await sendOrderConfirmationIfNeeded(
            order.id,
            snapshot.locale
          ).catch(() => "failed" as const);
          pacer.after();
          if (confirmation === "sent") result.confirmationsSent += 1;
          if (confirmation === "failed") result.confirmationsFailed += 1;
          repaired.push({
            orderId: order.id,
            totalOre: order.totalOre,
            payout: applied.payout,
            confirmationFailed: confirmation === "failed",
          });
          break;
        }
        case "mismatch":
          result.mismatched.push(order.id);
          // Fel valuta lämnar ordern väntande. Den ska inte frågas om igen.
          await waitBeforeNextCheck(order.id, WAIT_FINAL_S);
          break;
        case "refunded":
          result.refundedInStripe.push(order.id);
          // Ordern ligger kvar som obetald på Idag tills en människa avgjort
          // den. Stripes svar ändras inte av att fråga igen.
          await waitBeforeNextCheck(order.id, WAIT_FINAL_S);
          break;
        case "expired":
          result.expired += 1;
          break;
        case "already":
          result.alreadyHandled += 1;
          break;
        case "open":
          result.open += 1;
          await waitBeforeNextCheck(order.id, WAIT_OPEN_S);
          break;
      }
    } catch (err) {
      result.errors += 1;
      firstError ??= describeError(err);
      log.error({ err, orderId: order.id }, "kunde inte tillämpa Stripes svar på ordern");
      await waitBeforeNextCheck(order.id, WAIT_ERROR_S);
    }
  }

  if (unknownSessions.length > 0) {
    log.warn(
      { count: unknownSessions.length, orderIds: unknownSessions },
      `Stripe känner inte till ${unknownSessions.length} orders sessioner — ordrarna lämnas obetalda och frågas om igen om tolv timmar`
    );
  }

  if (result.closedUnknown.length > 0) {
    log.warn(
      { count: result.closedUnknown.length, orderIds: result.closedUnknown },
      "stängde gamla obetalda ordrar vars sessioner Stripe inte känner till"
    );
  }

  // Ett fel här får inte hindra larmet om ordrarna som lagades ovan.
  try {
    await retryMissingConfirmations({
      now,
      startedAt,
      within: options.within,
      exclude: repaired.map((o) => o.orderId),
      pacer,
      result,
    });
  } catch (err) {
    log.error({ err }, "kunde inte ta om bekräftelser som inte gått iväg");
  }

  if (repaired.length > 0) {
    await pacer.before();
    // Ett larm som inte gick iväg (oftast för många mejl i följd) försöks en
    // gång till. Ordrarna är betalda nu och kommer inte tillbaka i nästa omgång.
    if ((await alertOrdersRepaired(repaired)) === "failed") {
      await pauseBetweenSends();
      await alertOrdersRepaired(repaired);
    }
  }

  // Ett enstaka fel får nästa körning rätta till. Gick ingen order att
  // kontrollera fungerar inte reserven alls.
  if (result.checked > 0 && result.errors === result.checked) {
    result.ok = false;
    result.failure = firstError ?? "okänt fel";
  }
  return result;
}

/**
 * Betalda kortordrar från de senaste sju dagarna vars bekräftelse aldrig gick
 * iväg (Resend sa nej, processen startades om mitt i). En bekräftelse som
 * misslyckas tar bort sin markering, så den hittas här nästa omgång.
 */
async function retryMissingConfirmations(input: {
  now: Date;
  startedAt: number;
  within?: SQL;
  exclude: string[];
  pacer: ReturnType<typeof mailPacer>;
  result: ReconcileRunResult;
}): Promise<void> {
  const { now, result } = input;
  const missing = await db
    .select({
      id: customerOrders.id,
      paidAt: customerOrders.paidAt,
      locale: customerOrders.locale,
    })
    .from(customerOrders)
    .where(
      and(
        inArray(customerOrders.status, REVENUE_ORDER_STATUSES),
        eq(customerOrders.paymentMethod, "STRIPE"),
        isNull(customerOrders.confirmationEmailSentAt),
        // Bekräftelsen visar hela beloppet, så en återbetald order hoppas över.
        eq(customerOrders.refundedOre, 0),
        gte(customerOrders.paidAt, new Date(now.getTime() - CONFIRMATION_RETRY_WINDOW_MS)),
        lt(customerOrders.paidAt, new Date(now.getTime() - CONFIRMATION_RETRY_MIN_AGE_MS)),
        input.within
      )
    )
    .orderBy(asc(customerOrders.paidAt))
    .limit(CONFIRMATION_CANDIDATE_LIMIT);

  const mailMark = (orderId: string) => `mail:${orderId}`;
  const resting = await recentlyChecked(missing.map((o) => mailMark(o.id)));
  const batch = missing
    .filter((o) => !input.exclude.includes(o.id) && !resting.has(mailMark(o.id)))
    .slice(0, CONFIRMATION_RETRY_BATCH);

  for (const order of batch) {
    if (Date.now() - input.startedAt > RUN_BUDGET_MS) break;
    await input.pacer.before();
    const outcome = await sendOrderConfirmationIfNeeded(
      order.id,
      isLocale(order.locale) ? order.locale : "sv"
    ).catch(() => "failed" as const);
    input.pacer.after();
    if (
      outcome === "failed" &&
      order.paidAt &&
      now.getTime() - order.paidAt.getTime() > CONFIRMATION_FREQUENT_MS
    ) {
      await waitBeforeNextCheck(mailMark(order.id), WAIT_CONFIRMATION_S);
    }
    if (outcome === "sent") {
      result.confirmationsSent += 1;
      log.info({ orderId: order.id }, "bekräftelse som inte gått iväg är skickad");
    }
    if (outcome === "failed") result.confirmationsFailed += 1;
  }
}

async function noteFailedRun(): Promise<number> {
  try {
    const count = await redis.incr(FAILED_RUNS_KEY);
    await redis.expire(FAILED_RUNS_KEY, FAILED_RUNS_TTL_S);
    return count;
  } catch (err) {
    // Ett dubblerat larm är ett mindre problem än ett uteblivet.
    log.warn({ err }, "kunde inte räkna misslyckade omgångar; larmar direkt");
    return RECONCILE_FAILED_RUNS_BEFORE_ALERT;
  }
}

async function clearFailedRuns(): Promise<void> {
  try {
    await redis.del(FAILED_RUNS_KEY);
  } catch {
    /* räknaren löper ut av sig själv */
  }
}

async function onFailedRun(reason: string, pending: number): Promise<number> {
  const failedRuns = await noteFailedRun();
  if (failedRuns >= RECONCILE_FAILED_RUNS_BEFORE_ALERT) {
    await alertReconcileJobFailed({ reason, pending });
  } else {
    log.warn({ reason, pending, failedRuns }, "avstämningen misslyckades; larmar om nästa omgång också gör det");
  }
  return failedRuns;
}

/**
 * Det schemaläggaren och cron-adressen kör: en omgång åt gången i hela
 * klustret, med larm när omgången inte gick att köra.
 */
export async function runPaymentReconcile(
  options: ReconcileOptions = {}
): Promise<ReconcileRunResult> {
  // Betalningen räknas ändå bara en gång om två omgångar möts. Låset finns
  // för att inte fråga Stripe om samma ordrar två gånger, så utan Redis
  // körs omgången hellre olåst än inte alls.
  const lock = await acquireLock(LOCK_KEY, LOCK_TTL_S);
  if (lock.status === "busy") {
    return { ...emptyResult(), skipped: "already-running" };
  }

  try {
    const result = await reconcileUnpaidOrders(options);
    if (result.ok) {
      // Larmet släpps först när Stripe faktiskt har svarat. En omgång utan
      // ordrar att fråga om säger ingenting om att felet är borta.
      if (result.checked > result.errors) {
        await clearFailedRuns();
        await clearReconcileJobFailed();
      }
    } else {
      result.failedRuns = await onFailedRun(result.failure ?? "okänt fel", result.pending);
    }
    return result;
  } catch (err) {
    log.error({ err }, "avstämningen av obetalda ordrar föll");
    await onFailedRun(describeError(err), 0);
    throw err;
  } finally {
    if (lock.status === "acquired") await releaseLock(LOCK_KEY, lock.token);
  }
}
