/**
 * Föreningens sidor (översikt, mål, kalender, avräkning, statistik) visade
 * tidigare olika lägen och olika mål för samma kampanj, eftersom varje sida
 * valde kampanj, räknade fram läget och läste målet på sitt eget sätt.
 * Reglerna finns här, utan databas, och serveras av
 * GET /v1/association/overview som alla sidorna läser.
 */

export type CampaignStatus = "DRAFT" | "ACTIVE" | "ENDED" | "SETTLED";

/**
 * Var kampanjen står, med status och datum sammanvägda:
 *
 *   WAITING_APPROVAL  utkast som startar när Roots godkänt föreningen
 *   DRAFT             utkast i en godkänd förening
 *   UPCOMING          aktiv, men säljperioden har inte börjat
 *   ONGOING           aktiv och inom säljperioden
 *   PAST_END          aktiv fast slutdatumet passerat: ska avslutas
 *   ENDED             avslutad, väntar på avräkning
 *   SETTLED           avräknad
 */
export type CampaignPhase =
  | "WAITING_APPROVAL"
  | "DRAFT"
  | "UPCOMING"
  | "ONGOING"
  | "PAST_END"
  | "ENDED"
  | "SETTLED";

export function campaignPhase(
  campaign: { status: CampaignStatus; startDate: string; endDate: string },
  today: string,
  orgApproved: boolean
): CampaignPhase {
  switch (campaign.status) {
    case "DRAFT":
      return orgApproved ? "DRAFT" : "WAITING_APPROVAL";
    case "ENDED":
      return "ENDED";
    case "SETTLED":
      return "SETTLED";
    case "ACTIVE":
      if (today < campaign.startDate) return "UPCOMING";
      return today > campaign.endDate ? "PAST_END" : "ONGOING";
  }
}

/** Hela dagar från `today` till `date` (ÅÅÅÅ-MM-DD). Negativt när datumet passerat. */
export function daysBetween(today: string, date: string): number {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((toUtc(date) - toUtc(today)) / 86_400_000);
}

const STATUS_ORDER: Record<CampaignStatus, number> = {
  ACTIVE: 0,
  DRAFT: 1,
  ENDED: 2,
  SETTLED: 3,
};

export interface CampaignCandidate {
  id: string;
  status: CampaignStatus;
  startDate: string;
  endDate: string;
  teamCount?: number;
  /** Öppna lagledarinbjudningar: lag som är på väg. */
  pendingTeamCount?: number;
}

/**
 * Kampanjen som föreningens sidor handlar om: den som säljer nu, annars
 * utkastet som väntar, annars den senast avslutade. Bland flera i samma
 * läge går en kampanj med lag före en tom, en inom säljperioden före en
 * utanför och en med färdiga lag före en med bara inbjudningar. Därefter
 * senast slutdatum.
 */
export function pickCurrentCampaign<T extends CampaignCandidate>(
  list: T[],
  today: string
): T | null {
  if (list.length === 0) return null;
  const empty = (c: T) => ((c.teamCount ?? 0) + (c.pendingTeamCount ?? 0) > 0 ? 0 : 1);
  const outside = (c: T) => (c.startDate <= today && today <= c.endDate ? 0 : 1);
  const noTeams = (c: T) => ((c.teamCount ?? 0) > 0 ? 0 : 1);
  return [...list].sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      empty(a) - empty(b) ||
      outside(a) - outside(b) ||
      noTeams(a) - noTeams(b) ||
      b.endDate.localeCompare(a.endDate) ||
      a.id.localeCompare(b.id)
  )[0]!;
}

export type GoalType = "AMOUNT" | "PACKAGES";

export interface CampaignGoal {
  type: GoalType;
  /** Kronor för AMOUNT, antal för PACKAGES. Noll när inget mål är satt. */
  value: number;
  /** Var målet kommer ifrån: kampanjens eget mål, lagens mål ihop, eller inget. */
  source: "CAMPAIGN" | "TEAMS" | "NONE";
  /** Summan av lagens mål, oavsett vilket som gäller. */
  teamGoalsTotal: number;
}

/**
 * Föreningens mål för en kampanj. Kampanjens eget mål gäller när det är
 * satt. Annars gäller summan av lagens mål, så att en förening som bara
 * satt mål per lag ändå ser ett gemensamt mål, och samma på alla sidor.
 */
export function resolveCampaignGoal(
  campaign: { goalType: GoalType; goalValue: number },
  teamGoals: Array<{ goalType: GoalType; goalValue: number }>
): CampaignGoal {
  const teamGoalsTotal = teamGoals
    .filter((g) => g.goalType === campaign.goalType)
    .reduce((sum, g) => sum + Math.max(0, g.goalValue), 0);
  if (campaign.goalValue > 0) {
    return { type: campaign.goalType, value: campaign.goalValue, source: "CAMPAIGN", teamGoalsTotal };
  }
  if (teamGoalsTotal > 0) {
    return { type: campaign.goalType, value: teamGoalsTotal, source: "TEAMS", teamGoalsTotal };
  }
  return { type: campaign.goalType, value: 0, source: "NONE", teamGoalsTotal: 0 };
}
