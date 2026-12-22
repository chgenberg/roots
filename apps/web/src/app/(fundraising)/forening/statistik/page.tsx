"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { StatsDashboard } from "@/components/charts/stats-dashboard";
import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import {
  currentCampaign,
  fetchAssociationOverview,
  type AssociationOverview,
} from "@/lib/association-overview";

export default function ForeningStatistikPage() {
  const { locale } = useLocale();
  const t = fundraisingPages.stats[locale];
  const c = fundraisingPages.common[locale];
  // Målet hämtas från samma källa som översikten och målsidan. Sidan väntar
  // på det, så att mätaren aldrig hinner visa ett annat mål först.
  const [overview, setOverview] = useState<AssociationOverview | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetchAssociationOverview()
      .then((next) => {
        if (!cancelled) setOverview(next);
      })
      .catch(() => {
        if (!cancelled) setOverview(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (overview === undefined) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
      </div>
    );
  }

  const campaign = currentCampaign(overview);
  const goal = campaign && campaign.goal.value > 0 ? campaign.goal : null;
  const goalOverride =
    goal?.type === "AMOUNT"
      ? { goalOre: goal.value * 100, currentOre: campaign!.totals.salesOre }
      : {
          goalOre: 0,
          currentOre: 0,
          ...(goal
            ? { packages: { goal: goal.value, current: campaign!.totals.packageCount ?? 0 } }
            : {}),
        };

  return (
    <StatsDashboard
      path="/v1/dashboard/association/stats"
      title={c.statistics}
      subtitle={t.associationSubtitle}
      breakdownTitle={t.associationBreakdown}
      breakdownUnit="orders"
      // Går översikten inte att hämta visas statistikens eget mål som förut.
      goalOverride={overview ? goalOverride : undefined}
    />
  );
}
