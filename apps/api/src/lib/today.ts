/**
 * "Idag" för intern admin: det som väntar på en människa, samlat på ett
 * ställe. Urvalet görs i routes/today.ts; här finns gränserna och formen på
 * svaret, utan databas, så att de kan testas för sig.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Så många rader visas per grupp. Antalet räknas ändå på allt. */
export const TODAY_ITEM_LIMIT = 5;

/**
 * Stripes betalsida stänger efter två timmar (`expires_at` i
 * payments/stripe.ts). En order som fortfarande är obetald då har antingen
 * övergetts eller betalats utan att vi fått besked.
 */
export const UNPAID_CHECK_AFTER_MS = 2 * HOUR;

/** Hos lagret så här länge utan att markeras som skickad. */
export const WAREHOUSE_STALE_MS = 3 * DAY;

/**
 * Ett återbetalningsförsök kan vara på väg hos Stripe i några minuter (se
 * IN_FLIGHT_WINDOW_MS i routes/refunds.ts). Ligger det kvar längre än så
 * här har det fastnat.
 */
export const REFUND_STUCK_MS = 10 * MINUTE;

/**
 * Anmälningar som stannade efter steg 1 blir aldrig en lead och har ingen
 * egen vy, så de visas bara så här länge.
 */
export const INTEREST_INCOMPLETE_WINDOW_MS = 14 * DAY;

/** Grupperna i den ordning de visas: det mest brådskande först. */
export const TODAY_GROUP_KEYS = [
  "stuckRefunds",
  "reconcileIssues",
  "unpaidCheckStripe",
  "payoutsFlagged",
  "warehouseStale",
  "warehouseQueue",
  "orgReview",
  "payoutsPending",
  "campaignsOverdue",
  "contactMessages",
  "feedback",
  "interestLeads",
  "interestIncomplete",
] as const;

export type TodayGroupKey = (typeof TODAY_GROUP_KEYS)[number];

export interface TodayItem {
  id: string;
  /** Namnet på det som väntar: förening, kampanj, ämnesrad. */
  title: string;
  /** Kort sammanhang: kampanj, avsändare, ordernummer. */
  detail: string | null;
  /** Statuskod som webben översätter (avstämning, utbetalning, kundtyp). */
  code: string | null;
  amountOre: number | null;
  /** Sedan när det väntar. */
  at: string;
  ageHours: number;
  /** Var det löses. */
  href: string | null;
}

export interface TodayGroup {
  key: TodayGroupKey;
  count: number;
  oldestAt: string | null;
  oldestAgeHours: number | null;
  href: string | null;
  items: TodayItem[];
}

export interface TodayResponse {
  generatedAt: string;
  /** Demokonton får bara antal, inga namn eller adresser. */
  demo: boolean;
  total: number;
  groups: TodayGroup[];
}

/** En rad ur databasen. `total` är hela gruppens antal (count over()). */
export interface TodayRow {
  id: string;
  title: string;
  detail?: string | null;
  code?: string | null;
  amountOre?: number | null;
  at: Date;
  href?: string | null;
  total: number;
}

/** Hela timmar sedan `at`, aldrig negativt (klockorna kan skilja lite). */
export function ageHours(at: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - at.getTime()) / HOUR));
}

/**
 * Bygger en grupp av raderna, som ska vara sorterade äldst först och högst
 * TODAY_ITEM_LIMIT till antalet. Demokonton får antal och ålder men inga rader.
 */
export function buildTodayGroup(
  key: TodayGroupKey,
  href: string | null,
  rows: TodayRow[],
  opts: { now: Date; demo: boolean }
): TodayGroup {
  const count = rows.length > 0 ? Math.max(Number(rows[0]!.total) || 0, rows.length) : 0;
  let oldest: Date | null = null;
  for (const row of rows) {
    if (!oldest || row.at.getTime() < oldest.getTime()) oldest = row.at;
  }
  return {
    key,
    count,
    oldestAt: oldest ? oldest.toISOString() : null,
    oldestAgeHours: oldest ? ageHours(oldest, opts.now) : null,
    href,
    items: opts.demo
      ? []
      : rows.slice(0, TODAY_ITEM_LIMIT).map((row) => ({
          id: row.id,
          title: row.title,
          detail: row.detail ?? null,
          code: row.code ?? null,
          amountOre: row.amountOre ?? null,
          at: row.at.toISOString(),
          ageHours: ageHours(row.at, opts.now),
          href: row.href === undefined ? href : row.href,
        })),
  };
}

/** Grupperna i visningsordning, med summan av allt som väntar. */
export function buildTodayResponse(
  groups: TodayGroup[],
  opts: { now: Date; demo: boolean }
): TodayResponse {
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const ordered = TODAY_GROUP_KEYS.map((key) => byKey.get(key)).filter(
    (g): g is TodayGroup => !!g
  );
  return {
    generatedAt: opts.now.toISOString(),
    demo: opts.demo,
    total: ordered.reduce((sum, g) => sum + g.count, 0),
    groups: ordered,
  };
}

/**
 * Midnatt i UTC dagen efter ett kampanjdatum (YYYY-MM-DD). Kampanjens sista
 * dag räknas i svensk tid, så tidpunkten kan ligga en eller två timmar fel,
 * vilket inte spelar någon roll för en ålder i dagar.
 */
export function dayAfter(dateIso: string): Date {
  const [y, m, d] = dateIso.split("-").map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + 1));
}
