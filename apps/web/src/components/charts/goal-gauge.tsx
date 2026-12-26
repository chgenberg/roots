"use client";

import { CHART } from "./theme";
import { useLocale } from "@/i18n/locale-context";
import { formatPercent } from "@/lib/format";
import { charts } from "@/i18n/dictionaries/charts";
import { tFill } from "@/i18n/format";

interface GoalGaugeProps {
  currentOre: number;
  goalOre: number;
  format: (v: number) => string;
  size?: number;
  /** Egen text för målraden, med {amount}. */
  goalLabel?: string;
}

const R = 70;
const STROKE = 18;
// Semi-circle: π * r.
const SEMI = Math.PI * R;

export function GoalGauge({
  currentOre,
  goalOre,
  format,
  size = 220,
  goalLabel,
}: GoalGaugeProps) {
  const { locale } = useLocale();
  const t = charts[locale];
  const pct = goalOre > 0 ? Math.min(1, currentOre / goalOre) : 0;
  const pctLabel = goalOre > 0 ? Math.round((currentOre / goalOre) * 100) : 0;
  const dash = pct * SEMI;
  const reached = goalOre > 0 && currentOre >= goalOre;

  return (
    <div className="flex flex-col items-center">
      <svg
        width={size}
        height={size / 2 + 16}
        viewBox="0 0 200 116"
        role="img"
        aria-label={t.goalAria}
      >
        {/* track */}
        <path
          d={`M 30 100 A ${R} ${R} 0 0 1 170 100`}
          fill="none"
          stroke={CHART.track}
          strokeWidth={STROKE}
          strokeLinecap="round"
        />
        {/* progress */}
        <path
          d={`M 30 100 A ${R} ${R} 0 0 1 170 100`}
          fill="none"
          stroke={reached ? CHART.ink : CHART.primary}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${SEMI}`}
          className="transition-all duration-700"
        />
        <text
          x="100"
          y="86"
          textAnchor="middle"
          className="fill-foreground"
          style={{ fontSize: 26, fontWeight: 800 }}
        >
          {goalOre > 0 ? formatPercent(pctLabel, locale) : "–"}
        </text>
        <text
          x="100"
          y="104"
          textAnchor="middle"
          className="fill-muted-foreground"
          style={{ fontSize: 9 }}
        >
          {goalOre > 0 ? t.ofGoal : null}
        </text>
      </svg>
      <div className="mt-1 text-center">
        <p className="text-lg font-bold">{format(currentOre)}</p>
        <p className="text-xs text-muted-foreground">
          {goalOre > 0
            ? tFill(goalLabel ?? t.goal, { amount: format(goalOre) })
            : t.noGoal}
        </p>
      </div>
    </div>
  );
}
