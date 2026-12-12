import { eq, inArray } from "drizzle-orm";
import { db } from "@roots/db";
import { organizationPayoutDetails } from "@roots/db/schema";
import type { PayoutDetailsRow } from "./payout-details";

/** Läsning av bankuppgifter. Reglerna och formaten finns i payout-details.ts. */

type Reader = Pick<typeof db, "select">;

export async function loadPayoutDetails(
  orgId: string,
  executor: Reader = db
): Promise<PayoutDetailsRow | null> {
  const [row] = await executor
    .select()
    .from(organizationPayoutDetails)
    .where(eq(organizationPayoutDetails.orgId, orgId))
    .limit(1);
  return row ?? null;
}

export async function loadPayoutDetailsForOrgs(
  orgIds: string[],
  executor: Reader = db
): Promise<Map<string, PayoutDetailsRow>> {
  const unique = [...new Set(orgIds)];
  if (unique.length === 0) return new Map();
  const rows = await executor
    .select()
    .from(organizationPayoutDetails)
    .where(inArray(organizationPayoutDetails.orgId, unique));
  return new Map(rows.map((r) => [r.orgId, r]));
}
