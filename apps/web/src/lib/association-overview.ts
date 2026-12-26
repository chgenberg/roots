import { apiFetch } from "@/lib/api";
import { localeTag, type Locale } from "@/i18n/config";
import { withCurrency } from "@/lib/format";

/**
 * Föreningens sidor läser kampanjens läge, målet och försäljningen härifrån
 * (GET /v1/association/overview), så att översikten, målen, kalendern,
 * avräkningen och statistiken visar samma sak för samma kampanj.
 */

export type CampaignPhase =
  | "WAITING_APPROVAL"
  | "DRAFT"
  | "UPCOMING"
  | "ONGOING"
  | "PAST_END"
  | "ENDED"
  | "SETTLED";

export interface OverviewGoal {
  type: "AMOUNT" | "PACKAGES";
  /** Kronor för AMOUNT, antal för PACKAGES. Noll när inget mål är satt. */
  value: number;
  source: "CAMPAIGN" | "TEAMS" | "NONE";
  teamGoalsTotal: number;
}

export interface OverviewCampaign {
  id: string;
  name: string;
  status: "DRAFT" | "ACTIVE" | "ENDED" | "SETTLED";
  phase: CampaignPhase;
  startDate: string;
  endDate: string;
  /** Dagar till slutdatum. Noll är sista dagen, negativt när det passerat. */
  daysLeft: number;
  deliveryDate: string | null;
  deliveryType: "BULK" | "DIRECT" | "BOTH";
  /** Falskt: butikerna stänger av sig själva efter slutdatumet. */
  allowSalesOutsidePeriod: boolean;
  /** Samlade beställningar som går att markera som skickade till klubben. */
  shippableOrderCount: number;
  /** Samlade beställningar som Roots ännu inte lämnat till lagret. */
  waitingAtRootsCount: number;
  goal: OverviewGoal;
  /** Det avräkningen skulle ge just nu. */
  totals: {
    salesOre: number;
    clubShareOre: number;
    rootsShareOre: number;
    orderCount: number;
    packageCount: number;
  };
  teamCount: number;
  /** Lag med en öppen inbjudan där lagledaren ännu inte skapat sitt konto. */
  pendingTeamCount?: number;
}

export interface OverviewTeam {
  id: string;
  name: string;
  campaignId: string;
  memberCount: number;
  salesOre: number;
  clubShareOre: number;
  orderCount: number;
  packageCount: number;
  goalType: "AMOUNT" | "PACKAGES" | null;
  goalValue: number;
}

export type ReviewState =
  | { status: "APPROVED" }
  | { status: "PENDING" }
  | { status: "REJECTED"; reason: string; rejectedAt: string };

export interface AssociationOverview {
  today: string;
  marginPercent: number;
  organization: {
    id: string;
    name: string;
    approved: boolean;
    review: ReviewState;
    orgNumberMissing: boolean;
    payoutDetailsMissing: boolean;
    /** Leveransadressen för samlad leverans saknas eller är ofullständig. */
    deliveryAddressMissing?: boolean;
  };
  currentCampaignId: string | null;
  campaigns: OverviewCampaign[];
  teams: OverviewTeam[];
}

export async function fetchAssociationOverview(): Promise<AssociationOverview | null> {
  const { ok, data } = await apiFetch<AssociationOverview>("/v1/association/overview");
  return ok && data && Array.isArray(data.campaigns) ? data : null;
}

/** Kampanjen som föreningens sidor handlar om just nu. */
export function currentCampaign(overview: AssociationOverview | null): OverviewCampaign | null {
  if (!overview?.currentCampaignId) return null;
  return overview.campaigns.find((c) => c.id === overview.currentCampaignId) ?? null;
}

/** Lagen i en kampanj, det som sålt mest först. */
export function teamsInCampaign(
  overview: AssociationOverview | null,
  campaignId: string | null | undefined
): OverviewTeam[] {
  if (!overview || !campaignId) return [];
  return overview.teams
    .filter((t) => t.campaignId === campaignId)
    .sort((a, b) => b.salesOre - a.salesOre || a.name.localeCompare(b.name, "sv"));
}

/** Hur långt mot målet, i hela procent och högst 100. Null utan mål. */
export function goalProgress(
  goal: { type: "AMOUNT" | "PACKAGES" | null; value: number },
  current: { salesOre: number; packageCount: number }
): number | null {
  if (!goal.type || goal.value <= 0) return null;
  const done =
    goal.type === "PACKAGES" ? (current.packageCount ?? 0) / goal.value : current.salesOre / (goal.value * 100);
  return Math.max(0, Math.min(100, Math.round(done * 100)));
}

/**
 * Lagets mål i sin egen enhet. Den kan skilja sig från kampanjens när
 * föreningen bytt måltyp efteråt. Utan lagmål gäller kampanjens enhet.
 */
export function teamGoal(
  team: Pick<OverviewTeam, "goalType" | "goalValue">,
  campaignGoalType: OverviewGoal["type"] | undefined
): { type: OverviewGoal["type"]; value: number } {
  const own = team.goalValue > 0 ? team.goalType : null;
  return { type: own ?? campaignGoalType ?? "AMOUNT", value: team.goalValue };
}

/**
 * Försäljningen som redan pågår (eller väntar på att starta) när föreningen
 * vill lägga upp en ny, annars null. Visar helst den som sidorna handlar om.
 */
export function runningCampaign(overview: AssociationOverview | null): OverviewCampaign | null {
  const open = (c: OverviewCampaign) => c.status === "ACTIVE" || c.status === "DRAFT";
  const current = currentCampaign(overview);
  if (current && open(current)) return current;
  return overview?.campaigns.find(open) ?? null;
}

/** Utbetalningsraderna slås ihop med det som skiljer sig mot försäljningen. */
export function payoutDifference(row: {
  stillOwedOre?: number;
  paidTooMuchOre?: number;
}): { kind: "owed" | "overpaid"; ore: number } | null {
  if (row.stillOwedOre) return { kind: "owed", ore: row.stillOwedOre };
  if (row.paidTooMuchOre) return { kind: "overpaid", ore: row.paidTooMuchOre };
  return null;
}

/** Öre med två decimaler: "1 234,50 kr" / "SEK 1,234.50". För belopp som ska betalas eller bokföras. */
export function formatKrExact(ore: number, locale: Locale = "sv"): string {
  const amount = (ore / 100).toLocaleString(localeTag(locale), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withCurrency(amount, locale);
}
