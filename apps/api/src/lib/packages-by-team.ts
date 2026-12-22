import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@roots/db";
import { customerOrderLines, customerOrders } from "@roots/db/schema";
import { countsInSettlement } from "./settlement/compute";

/**
 * Sålda paket per kampanj och lag, det som paketmål räknas mot. Samma ordrar
 * som avräkningen. Föreningens översikt och lagets statistik delar uträkningen.
 */
export async function packagesByTeam(
  campaignIds: string[]
): Promise<Array<{ campaignId: string; teamId: string; c: number }>> {
  if (campaignIds.length === 0) return [];
  return db
    .select({
      campaignId: customerOrders.campaignId,
      teamId: customerOrders.teamId,
      c: sql<number>`COALESCE(SUM(${customerOrderLines.qty}), 0)::int`,
    })
    .from(customerOrderLines)
    .innerJoin(customerOrders, eq(customerOrderLines.orderId, customerOrders.id))
    .where(and(inArray(customerOrders.campaignId, campaignIds), countsInSettlement))
    .groupBy(customerOrders.campaignId, customerOrders.teamId);
}
