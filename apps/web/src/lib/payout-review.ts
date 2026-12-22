/**
 * Vad som återstår att reglera på en flaggad utbetalning.
 *
 * Flera rättelser kan komma efter varandra: en sen betalning som reglerats,
 * och sedan en återbetalning. Riktningen avgörs därför av det som hänt sedan
 * senaste kvitteringen, inte av skillnaden mot det ursprungliga beloppet.
 */
export interface PayoutOutstanding {
  /** Föreningen har fått så här mycket för mycket. */
  outstandingOre?: number;
  overpaidOre?: number;
  /** Föreningen har så här mycket kvar att få. */
  outstandingUnderpaidOre?: number;
}

export function outstandingDirection(review: PayoutOutstanding): {
  direction: "over" | "under" | "balanced";
  amountOre: number;
} {
  const over = review.outstandingOre ?? review.overpaidOre ?? 0;
  if (over > 0) return { direction: "over", amountOre: over };
  const under = review.outstandingUnderpaidOre ?? 0;
  if (under > 0) return { direction: "under", amountOre: under };
  return { direction: "balanced", amountOre: 0 };
}

/** En väntande utbetalning på noll kronor: allt är återbetalt och inget ska föras över. */
export function nothingToPay(payout: { status: string; teamShareOre: number }): boolean {
  return payout.status === "PENDING" && payout.teamShareOre === 0;
}
