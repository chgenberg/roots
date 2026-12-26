import type { ShopStorefrontCopy } from "@/i18n/dictionaries/shop";
import { tFill } from "@/i18n/format";
import { localeTag, type Locale } from "@/i18n/config";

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
 * Vad ett misslyckat anrop betyder för köparen. `status` är null när svaret
 * aldrig kom fram. Allt utom ett tydligt besked räknas som tillfälligt, så
 * att ett avbrott aldrig ser ut som att butiken eller köpet saknas.
 */
export type FetchFailure = "unauthorized" | "not-found" | "closed" | "temporary";

export function fetchFailure(status: number | null): FetchFailure {
  if (status === 401) return "unauthorized";
  if (status === 404) return "not-found";
  if (status === 410) return "closed";
  return "temporary";
}

/** "P13, Lingonvikens IF": laget och föreningen köparen stöttar. */
export function supportedClubLine(
  teamName: string | null | undefined,
  associationName: string | null | undefined
): string | null {
  const names = [teamName, associationName].filter((n): n is string => !!n);
  return [...new Set(names)].join(", ") || null;
}

/** Dagens datum i Sverige som ÅÅÅÅ-MM-DD. */
export function todayInSweden(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(now);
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
  locale: Locale
): string | null {
  const m = isoDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate) : null;
  if (!m) return null;
  const day = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return day.toLocaleDateString(localeTag(locale), {
    day: "numeric",
    month: "long",
  });
}

/** Leveransdagen i text, bara om den är i dag eller senare. */
export function upcomingDeliveryDay(
  isoDate: string | null | undefined,
  locale: Locale,
  today: string = todayInSweden()
): string | null {
  return isoDate && isoDate.slice(0, 10) >= today ? formatDayMonth(isoDate, locale) : null;
}

export function closedReasonText(
  t: ShopStorefrontCopy,
  locale: Locale,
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
