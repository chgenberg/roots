import type { ShopStorefrontCopy } from "@/i18n/dictionaries/shop";
import { tFill } from "@/i18n/format";

/** Skälet API:t ger när en shop inte tar emot beställningar (`closedReason`). */
export type ShopClosedReason =
  | "NO_CAMPAIGN"
  | "CAMPAIGN_NOT_STARTED"
  | "CAMPAIGN_ENDED"
  | "ORG_NOT_APPROVED"
  | "BEFORE_SALES_PERIOD"
  | "AFTER_SALES_PERIOD"
  | "NO_DELIVERY"
  // Kommer som `reason` (inte `closedReason`) i det avskalade svar butiken
  // ger tills vårdnadshavaren har godkänt säljaren.
  | "GUARDIAN_APPROVAL_PENDING";

/**
 * Butikens svar medan säljaren väntar på vårdnadshavarens godkännande.
 * Inga säljaruppgifter, inga produkter: bara lag och förening.
 */
export interface GuardianPendingShop {
  guardianApprovalPending: true;
  acceptsOrders: false;
  reason: "GUARDIAN_APPROVAL_PENDING";
  teamName: string | null;
  associationName: string | null;
}

export function isGuardianPendingShop(data: unknown): data is GuardianPendingShop {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { guardianApprovalPending?: unknown }).guardianApprovalPending === true
  );
}

/**
 * Föreningens del av ett belopp, för texten "Cirka 140 kr går till …".
 * Procenten kommer från API:t. Bara för visning: avräkningen räknar själv.
 */
export function clubShareOre(goodsOre: number, percent: number): number {
  return Math.round((goodsOre * percent) / 100);
}

/** "2026-12-15" → "15 december" / "15 December". */
export function formatDayMonth(
  isoDate: string | null | undefined,
  locale: "sv" | "en"
): string | null {
  const m = isoDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate) : null;
  if (!m) return null;
  const day = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return day.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", {
    day: "numeric",
    month: "long",
  });
}

export function closedReasonText(
  t: ShopStorefrontCopy,
  locale: "sv" | "en",
  reason: ShopClosedReason | null | undefined,
  campaign: { status?: string; startDate?: string; endDate?: string } | null
): string {
  switch (reason) {
    case "NO_CAMPAIGN":
      return t.closedNoCampaign;
    case "CAMPAIGN_NOT_STARTED":
      return t.campaignNotStarted;
    case "CAMPAIGN_ENDED":
      return t.campaignEnded;
    case "ORG_NOT_APPROVED":
      return t.closedOrgNotApproved;
    case "BEFORE_SALES_PERIOD": {
      const date = formatDayMonth(campaign?.startDate, locale);
      return date ? tFill(t.closedBeforePeriod, { date }) : t.campaignNotStarted;
    }
    case "AFTER_SALES_PERIOD": {
      const date = formatDayMonth(campaign?.endDate, locale);
      return date ? tFill(t.closedAfterPeriod, { date }) : t.campaignEnded;
    }
    case "NO_DELIVERY":
      return t.closedNoDelivery;
    case "GUARDIAN_APPROVAL_PENDING":
      return t.closedGuardianPending;
    default:
      return campaign?.status === "ENDED" || campaign?.status === "SETTLED"
        ? t.campaignEnded
        : t.campaignNotStarted;
  }
}
