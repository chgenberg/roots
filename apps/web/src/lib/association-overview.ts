import { apiFetch } from "@/lib/api";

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
  goal: OverviewGoal;
  /** Det avräkningen skulle ge just nu. */
  totals: {
    salesOre: number;
    clubShareOre: number;
    rootsShareOre: number;
    orderCount: number;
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
  current: { salesOre: number; orderCount: number }
): number | null {
  if (!goal.type || goal.value <= 0) return null;
  const done =
    goal.type === "PACKAGES" ? current.orderCount / goal.value : current.salesOre / (goal.value * 100);
  return Math.max(0, Math.min(100, Math.round(done * 100)));
}

/** Öre med två decimaler: "1 234,50 kr" / "SEK 1,234.50". För belopp som ska betalas eller bokföras. */
export function formatKrExact(ore: number, locale: "sv" | "en" = "sv"): string {
  const amount = (ore / 100).toLocaleString(locale === "en" ? "en-GB" : "sv-SE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return locale === "en" ? `SEK ${amount}` : `${amount} kr`;
}
