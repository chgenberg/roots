"use client";

import { Card, CardContent } from "@/components/ui/card";
import { useState, useEffect, useCallback } from "react";
import { TrendingUp, Wallet, CalendarDays } from "lucide-react";
import { portalFetch } from "@/lib/portal-api";
import { incomeResponseSchema } from "@roots/contracts";
import { LoadError } from "@/components/load-error";
import { usePortalUser } from "@/lib/portal-context";
import { useLocale } from "@/i18n/locale-context";
import { withCurrency } from "@/lib/format";
import { portalPages, portalShared } from "@/i18n/dictionaries/portal-pages";
import { tFill } from "@/i18n/format";
import { localeTag } from "@/i18n/config";

interface MonthRow {
  month: string;
  revenue: number;
  orders: number;
}

function formatMonthKey(
  key: string,
  months: readonly string[]
): string {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m) return key;
  const year = m[1];
  const monthIdx = parseInt(m[2], 10) - 1;
  return `${months[monthIdx] ?? key} ${year}`;
}

export default function IntakterPage() {
  const { locale } = useLocale();
  const t = portalPages.intakter[locale];
  const shared = portalShared[locale];
  const monthNames = shared.months;
  // Intern admin och säljchef ser kortförsäljningen i hela plattformen:
  // det köparna betalat, inte vad Roots har kvar efter föreningarnas andel.
  // Klubbroller ser klubbens egna äldre beställningar.
  const user = usePortalUser();
  const isPlatform =
    user.role === "INTERNAL_ADMIN" || user.role === "SALES_ADMIN";

  const [months, setMonths] = useState<MonthRow[]>([]);
  const [totalEarnedOre, setTotalEarnedOre] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    portalFetch("/income", { schema: incomeResponseSchema })
      .then((data) => {
        setMonths(
          (data.months ?? []).map((m) => ({
            month: formatMonthKey(m.month, monthNames),
            revenue: Math.round(m.revenueOre / 100),
            orders: m.orderCount,
          }))
        );
        setTotalEarnedOre(data.totalEarnedOre ?? 0);
      })
      .catch(() => {
        setError(t.loadError);
      })
      .finally(() => setLoading(false));
  }, [monthNames, t.loadError]);

  useEffect(() => {
    load();
  }, [load]);

  const totalEarned =
    totalEarnedOre !== null
      ? Math.round(totalEarnedOre / 100)
      : months.reduce((sum, m) => sum + m.revenue, 0);

  const now = new Date();
  const currentKey = `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  const thisMonth = months.find((m) => m.month === currentKey);
  const thisMonthRevenue = thisMonth?.revenue ?? 0;

  const header = (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
      <p className="mt-1 text-pretty text-sm text-muted-foreground">
        {isPlatform ? t.subtitlePlatform : t.subtitle}
      </p>
    </div>
  );

  if (error) {
    return (
      <div className="page-enter space-y-6">
        {header}
        <LoadError message={error} onRetry={load} inline />
      </div>
    );
  }

  return (
    <div className="page-enter space-y-6">
      {header}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <Wallet className="h-5 w-5 text-brand-400" />
              <div>
                <p className="text-2xl font-bold">
                  {withCurrency(totalEarned.toLocaleString(localeTag(locale)), locale)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isPlatform ? t.totalSold : t.totalEarned}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <TrendingUp className="h-5 w-5 text-brand-400" />
              <div>
                <p className="text-2xl font-bold">
                  {thisMonth
                    ? withCurrency(thisMonthRevenue.toLocaleString(localeTag(locale)), locale)
                    : "—"}
                </p>
                <p className="text-xs text-muted-foreground">{t.thisMonth}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <h2 className="font-semibold">{t.monthOverview}</h2>
          {loading ? (
            <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
              {t.loadingMonths}
            </p>
          ) : months.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
              {isPlatform ? t.emptyPlatform : t.empty}
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {months.map((m) => (
                <div
                  key={m.month}
                  className="flex items-center justify-between rounded-xl border border-border/50 p-4 transition-colors hover:bg-brand-50/50"
                >
                  <div className="flex items-center gap-4">
                    <CalendarDays className="h-5 w-5 shrink-0 text-brand-400" />
                    <div>
                      <p className="font-medium">{m.month}</p>
                      <p className="text-xs text-muted-foreground">
                        {tFill(
                          isPlatform
                            ? m.orders === 1
                              ? t.paidOrdersCountOne
                              : t.paidOrdersCount
                            : m.orders === 1
                              ? t.ordersCountOne
                              : t.ordersCount,
                          { count: m.orders }
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-semibold">
                        {withCurrency(m.revenue.toLocaleString(localeTag(locale)), locale)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
