import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { REVENUE_ORDER_STATUSES } from "@roots/contracts";
import { db } from "@roots/db";
import { customerOrders, customerOrderLines, products } from "@roots/db/schema";
import { goodsSumSql } from "./order-money";

/**
 * Kortförsäljningen: det plattformens egna siffror räknas på.
 *
 * Översikt, statistik och intäkter för intern admin och säljchef räknade
 * tidigare den gamla grossisttabellen `orders`, som inte längre fylls på.
 * Försäljningen sker i `customer_orders`, där köparen betalar med kort i
 * säljarens butik.
 *
 * Underlaget är detsamma som föreningarnas egna siffror och avräkningen:
 * betald enligt REVENUE_ORDER_STATUSES, och varuvärdet utan frakt och utan
 * återbetalt (`goodsOreSql`). Utanför står:
 *
 *   - obetalda, avbrutna och helt återbetalda ordrar;
 *   - äldre ordrar som registrerats för hand (de pengarna gick aldrig genom
 *     plattformen);
 *   - ordrar som inte räknas i statistiken (`counts_toward_stats`).
 */
export const cardSaleScope = and(
  inArray(customerOrders.status, REVENUE_ORDER_STATUSES),
  eq(customerOrders.isManual, false),
  eq(customerOrders.countsTowardStats, true)
);

/** När försäljningen skedde: betalningen. Tidsstämplarna i databasen är UTC. */
const saleMoment = sql`COALESCE(${customerOrders.paidAt}, ${customerOrders.createdAt})`;
/** Månaden i svensk tid, så att en order strax efter midnatt hamnar rätt. */
const saleMonth = sql<string>`to_char((${saleMoment} AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Stockholm', 'YYYY-MM')`;

// Datum skickas som text: drivrutinen tar inte emot Date i ett rått
// sql-uttryck.
const soldSince = (since: Date) => sql`${saleMoment} >= ${since.toISOString()}::timestamp`;
const soldBefore = (until: Date) => sql`${saleMoment} < ${until.toISOString()}::timestamp`;

export interface CardSalesPeriod {
  /** Från och med. Utelämnad = sedan start. */
  since?: Date | null;
  /** Fram till, men inte med. Utelämnad = till nu. */
  until?: Date | null;
}

/**
 * `within` snävar in underlaget ytterligare (en kampanj, en förening).
 * Portalens siffror anger inget: de gäller hela plattformen.
 */
export async function cardSalesAggregate(period: CardSalesPeriod = {}, within?: SQL) {
  const [row] = await db
    .select({
      orderCount: sql<number>`count(*)`,
      revenueOre: goodsSumSql,
      sellers: sql<number>`count(distinct ${customerOrders.sellerId})`,
    })
    .from(customerOrders)
    .where(
      and(
        cardSaleScope,
        within,
        period.since ? soldSince(period.since) : undefined,
        period.until ? soldBefore(period.until) : undefined
      )
    );
  return {
    /** Betalda ordrar. */
    orderCount: Number(row?.orderCount || 0),
    /** Varuvärde utan frakt och utan återbetalt. */
    revenueOre: Number(row?.revenueOre || 0),
    /** Säljare med minst en betald order. */
    sellers: Number(row?.sellers || 0),
  };
}

/**
 * Försäljningen per förening, med samma underlag som summorna ovan, och när
 * föreningens senaste betalda order kom.
 */
export async function cardSalesByOrg(orgIds: string[]) {
  if (orgIds.length === 0) return new Map<string, { revenueOre: number; lastSaleAt: Date | null }>();
  const rows = await db
    .select({
      orgId: customerOrders.orgId,
      revenueOre: goodsSumSql,
      // Samma tolkning som kolumnen själv: tidsstämpeln är UTC.
      lastSaleAt: sql<Date | null>`max(${saleMoment})`.mapWith(customerOrders.paidAt),
    })
    .from(customerOrders)
    .where(and(cardSaleScope, inArray(customerOrders.orgId, orgIds)))
    .groupBy(customerOrders.orgId);
  return new Map(
    rows.map((r) => [
      String(r.orgId),
      { revenueOre: Number(r.revenueOre || 0), lastSaleAt: r.lastSaleAt ?? null },
    ])
  );
}

/** De senaste månaderna med försäljning, nyast först. */
export async function cardSalesByMonth(months: number, within?: SQL) {
  const rows = await db
    .select({
      month: saleMonth,
      orderCount: sql<number>`count(*)`,
      revenueOre: goodsSumSql,
    })
    .from(customerOrders)
    .where(and(cardSaleScope, within))
    .groupBy(saleMonth)
    .orderBy(desc(saleMonth))
    .limit(months);
  return rows.map((r) => ({
    month: String(r.month),
    orderCount: Number(r.orderCount),
    revenueOre: Number(r.revenueOre),
  }));
}

/**
 * Mest sålda produkter sedan `since`, efter radernas pris gånger antal.
 *
 * En delåterbetalning går inte att knyta till en viss rad, så listan visar
 * det sålda före delåterbetalningar. Helt återbetalda ordrar är redan
 * utanför underlaget.
 */
export async function cardSalesTopProducts(since: Date, limit: number, within?: SQL) {
  const lineRevenue = sql<number>`coalesce(sum(${customerOrderLines.qty} * ${customerOrderLines.unitPriceOre}), 0)`;
  const rows = await db
    .select({
      productId: products.id,
      name: products.name,
      slug: products.slug,
      soldUnits: sql<number>`coalesce(sum(${customerOrderLines.qty}), 0)`,
      revenueOre: lineRevenue,
    })
    .from(customerOrderLines)
    .innerJoin(customerOrders, eq(customerOrderLines.orderId, customerOrders.id))
    .innerJoin(products, eq(customerOrderLines.productId, products.id))
    .where(and(cardSaleScope, within, soldSince(since)))
    .groupBy(products.id, products.name, products.slug)
    .orderBy(desc(lineRevenue))
    .limit(limit);
  return rows.map((r) => ({
    productId: String(r.productId),
    name: String(r.name),
    slug: String(r.slug),
    soldUnits: Number(r.soldUnits),
    revenueOre: Number(r.revenueOre),
  }));
}
