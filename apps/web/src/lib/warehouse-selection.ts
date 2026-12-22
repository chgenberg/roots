/** Servern tar högst så här många ordrar per anrop (ett Stripe-anrop per order). */
export const MAX_ORDERS_PER_BATCH = 100;

/** De äldst betalda ordrarna, högst så många som får gå i en sändning. */
export function oldestForBatch<T extends { id: string; paidAt: string | null; createdAt: string }>(
  orders: T[],
  max: number = MAX_ORDERS_PER_BATCH
): string[] {
  const paid = (o: T) => Date.parse(o.paidAt ?? o.createdAt);
  return [...orders]
    .sort((a, b) => paid(a) - paid(b))
    .slice(0, max)
    .map((o) => o.id);
}

/** Delar upp en lista i omgångar, i samma ordning. */
export function inBatches<T>(items: T[], size: number = MAX_ORDERS_PER_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
