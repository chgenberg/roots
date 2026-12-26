import { fillText, formatSek } from "@roots/contracts";
import { gradeLabels, milestoneRemaining, milestoneTexts } from "../i18n/texts/milestones";
import type { UiLocale } from "./ui-locale";

interface MilestoneDef {
  id: keyof typeof milestoneTexts;
  thresholdOre?: number;
  thresholdPackages?: number;
}

interface Milestone {
  id: string;
  label: string;
  description: string;
  thresholdOre?: number;
  thresholdPackages?: number;
}

export type SellerGrade = "starter" | "bronze" | "silver" | "gold" | "diamond";

interface GradeDef {
  grade: SellerGrade;
  thresholdOre: number;
}

const GRADE_TIERS: GradeDef[] = [
  { grade: "diamond", thresholdOre: 1500000 },
  { grade: "gold", thresholdOre: 700000 },
  { grade: "silver", thresholdOre: 300000 },
  { grade: "bronze", thresholdOre: 100000 },
  { grade: "starter", thresholdOre: 0 },
];

/** Threshold definitions (copy is locale-dependent). */
export const MILESTONE_DEFS: MilestoneDef[] = [
  { id: "first_sale", thresholdOre: 1 },
  { id: "5_packages", thresholdPackages: 5 },
  { id: "10_packages", thresholdPackages: 10 },
  { id: "5000_sek", thresholdOre: 500000 },
  { id: "halfway" },
  { id: "25_packages", thresholdPackages: 25 },
  { id: "10000_sek", thresholdOre: 1000000 },
  { id: "50_packages", thresholdPackages: 50 },
  { id: "goal_reached" },
];

/** @deprecated Prefer MILESTONE_DEFS + localizeMilestone — kept for callers that only need ids/thresholds. */
export const MILESTONES: Milestone[] = MILESTONE_DEFS.map((m) => localizeMilestone(m, "sv"));

function localizeMilestone(def: MilestoneDef, locale: UiLocale): Milestone {
  return { ...def, ...milestoneTexts[def.id][locale] };
}

function formatPackagesLeft(n: number, locale: UiLocale): string {
  const t = milestoneRemaining[locale];
  return fillText(n === 1 ? t.packagesOne : t.packages, { n });
}

function formatAmountLeft(ore: number, locale: UiLocale): string {
  return fillText(milestoneRemaining[locale].amount, { amount: formatSek(ore / 100, locale) });
}

export function getSellerGrade(
  totalSalesOre: number,
  locale: UiLocale = "sv"
): {
  grade: SellerGrade;
  label: string;
  thresholdOre: number;
  nextGrade: { grade: SellerGrade; label: string; remainingOre: number } | null;
} {
  let current = GRADE_TIERS[GRADE_TIERS.length - 1];
  let nextTier: GradeDef | null = null;

  for (let i = 0; i < GRADE_TIERS.length; i++) {
    if (totalSalesOre >= GRADE_TIERS[i].thresholdOre) {
      current = GRADE_TIERS[i];
      nextTier = i > 0 ? GRADE_TIERS[i - 1] : null;
      break;
    }
  }

  return {
    grade: current.grade,
    label: gradeLabels[current.grade][locale],
    thresholdOre: current.thresholdOre,
    nextGrade: nextTier
      ? {
          grade: nextTier.grade,
          label: gradeLabels[nextTier.grade][locale],
          remainingOre: nextTier.thresholdOre - totalSalesOre,
        }
      : null,
  };
}

interface MilestoneGoalContext {
  goalOre?: number;
  goalPackages?: number;
}

function isHalfwayAchieved(
  totalSalesOre: number,
  packageCount: number,
  ctx: MilestoneGoalContext
): boolean {
  if (ctx.goalPackages) return packageCount >= ctx.goalPackages / 2;
  if (ctx.goalOre) return totalSalesOre >= ctx.goalOre / 2;
  return false;
}

function isGoalReached(
  totalSalesOre: number,
  packageCount: number,
  ctx: MilestoneGoalContext
): boolean {
  if (ctx.goalPackages) return packageCount >= ctx.goalPackages;
  if (ctx.goalOre) return totalSalesOre >= ctx.goalOre;
  return false;
}

/**
 * `packageCount` är antal sålda paket, inte antal ordrar: en order kan
 * innehålla flera paket, eller bara lösa flaskor. Delmålen heter "5 paket
 * sålda" och ska räkna just det.
 */
export function getAchievedMilestones(
  totalSalesOre: number,
  packageCount: number,
  goalOre?: number,
  goalPackages?: number,
  locale: UiLocale = "sv"
): Milestone[] {
  const achieved: Milestone[] = [];
  const ctx: MilestoneGoalContext = { goalOre, goalPackages };
  const specialIds = new Set(["first_sale", "halfway", "goal_reached"]);

  for (const def of MILESTONE_DEFS) {
    const m = localizeMilestone(def, locale);
    if (m.id === "first_sale" && totalSalesOre >= 1) {
      achieved.push(m);
    } else if (
      m.id === "halfway" &&
      isHalfwayAchieved(totalSalesOre, packageCount, ctx)
    ) {
      achieved.push(m);
    } else if (
      m.id === "goal_reached" &&
      isGoalReached(totalSalesOre, packageCount, ctx)
    ) {
      achieved.push(m);
    } else if (
      !specialIds.has(m.id) &&
      m.thresholdOre &&
      totalSalesOre >= m.thresholdOre
    ) {
      achieved.push(m);
    } else if (
      !specialIds.has(m.id) &&
      m.thresholdPackages &&
      packageCount >= m.thresholdPackages
    ) {
      achieved.push(m);
    }
  }

  return achieved;
}

export function getNextMilestone(
  totalSalesOre: number,
  packageCount: number,
  goalOre?: number,
  goalPackages?: number,
  locale: UiLocale = "sv"
): { id: string; label: string; remaining: string } | null {
  const achieved = getAchievedMilestones(
    totalSalesOre,
    packageCount,
    goalOre,
    goalPackages,
    locale
  );
  const achievedIds = new Set(achieved.map((m) => m.id));
  const ctx: MilestoneGoalContext = { goalOre, goalPackages };

  for (const def of MILESTONE_DEFS) {
    if (achievedIds.has(def.id)) continue;
    const m = localizeMilestone(def, locale);

    if (m.id === "first_sale") {
      return {
        id: m.id,
        label: m.label,
        remaining: formatPackagesLeft(1, locale),
      };
    }

    if (m.id === "halfway") {
      if (ctx.goalPackages) {
        const target = Math.ceil(ctx.goalPackages / 2);
        const remaining = target - packageCount;
        if (remaining > 0) {
          return {
            id: m.id,
            label: m.label,
            remaining: formatPackagesLeft(remaining, locale),
          };
        }
      } else if (ctx.goalOre) {
        const remaining = Math.ceil(ctx.goalOre / 2) - totalSalesOre;
        if (remaining > 0) {
          return {
            id: m.id,
            label: m.label,
            remaining: formatAmountLeft(remaining, locale),
          };
        }
      }
      continue;
    }

    if (m.id === "goal_reached") {
      if (ctx.goalPackages) {
        const remaining = ctx.goalPackages - packageCount;
        if (remaining > 0) {
          return {
            id: m.id,
            label: m.label,
            remaining: formatPackagesLeft(remaining, locale),
          };
        }
      } else if (ctx.goalOre) {
        const remaining = ctx.goalOre - totalSalesOre;
        if (remaining > 0) {
          return {
            id: m.id,
            label: m.label,
            remaining: formatAmountLeft(remaining, locale),
          };
        }
      }
      continue;
    }

    if (m.thresholdOre) {
      const remaining = m.thresholdOre - totalSalesOre;
      if (remaining > 0) {
        return {
          id: m.id,
          label: m.label,
          remaining: formatAmountLeft(remaining, locale),
        };
      }
    }
    if (m.thresholdPackages) {
      const remaining = m.thresholdPackages - packageCount;
      if (remaining > 0) {
        return {
          id: m.id,
          label: m.label,
          remaining: formatPackagesLeft(remaining, locale),
        };
      }
    }
  }

  return null;
}
