"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { milestoneLabel, milestoneRemaining } from "@/i18n/milestones";
import { absoluteLocaleUrl } from "@/i18n/paths";
import { LocaleLink } from "@/components/locale-link";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MiniTrendCard } from "@/components/charts/mini-trend-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Copy,
  CheckCircle2,
  Loader2,
  Trophy,
  Award,
  Star,
  ArrowRight,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { GradeBadge } from "@/components/seller-grade";
import { OrderDetailDialog } from "@/components/order-detail-dialog";
import type { TeamDashboard as TeamDashboardData, Seller, Milestone, CustomerOrder } from "@/types/fundraising";
import { getBrowserApiBase } from "@/lib/api-base";
import { rootsFetch } from "@/lib/api";
import { formatKr, formatKrValue, countOf } from "@/lib/format";
import { formatKrExact } from "@/lib/team-view";
import { orderStatusColor, orderStatusLabel } from "@/lib/order-status";
import { getPublicSiteUrl } from "@/lib/site-url";
import { ForestHero, forestHeroActionClassName } from "@/components/forest-hero";
import { NotStartedCard, shareInvite, TeamInviteCard } from "@/components/team-invite-card";
import { OrderAmount } from "@/components/order-amount";
import { SalesStatusNotice, salesOpen } from "@/components/sales-status-notice";
import { LOCKED_MARGIN_PERCENT } from "@roots/contracts";
import { localeTag } from "@/i18n/config";

const PODIUM_ICONS = ["🥇", "🥈", "🥉"];

const API_URL = getBrowserApiBase();

export default function TeamDashboard() {
  const { locale, href } = useLocale();
  const t = fundraisingPages.teamDashboard[locale];
  const c = fundraisingPages.common[locale];
  const dateLocale = localeTag(locale);

  const [data, setData] = useState<TeamDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noTeam, setNoTeam] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async (silent = false) => {
    try {
      const myTeamRes = await rootsFetch(`${API_URL}/v1/dashboard/my-team`);
      if (myTeamRes.status === 404) {
        // Kontot har inget lag. Det är inget fel: laget skapas av föreningen.
        setNoTeam(true);
        return;
      }
      if (!myTeamRes.ok) {
        if (!silent) setError(t.loadFailed);
        return;
      }
      setNoTeam(false);
      const { teamId } = await myTeamRes.json();

      const teamRes = await rootsFetch(`${API_URL}/v1/dashboard/team/${teamId}`);
      if (teamRes.ok) {
        setData(await teamRes.json());
      } else if (!silent) {
        setError(t.loadFailed);
      }
    } catch {
      if (!silent) setError(c.networkError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Live-uppdatering var 20:e sekund så topplista och ordrar uppdateras
    // i realtid medan säljarna jobbar. Utan lag finns inget att uppdatera.
    if (noTeam) return;
    const id = setInterval(() => load(true), 20000);
    return () => clearInterval(id);
  }, [load, noTeam]);

  async function shareInviteLink() {
    if (!data?.team?.inviteToken) return;
    const url = absoluteLocaleUrl(
      getPublicSiteUrl(),
      `/registrera/saljare/${data.team.inviteToken}`,
      locale
    );
    const campaign = data.campaign?.name || data.team.name || "";
    await shareInvite(
      tFill(t.inviteMessage, { campaign, url }),
      () => {
        toast(t.linkCopied, "success");
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => toast(c.copyLinkFailed, "error")
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
      </div>
    );
  }

  if (noTeam) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center">
        <h1 className="text-xl font-semibold tracking-tight">{t.noTeamTitle}</h1>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
          {t.noTeamBody}
        </p>
        <Button asChild variant="outline" className="mt-2">
          <LocaleLink href="/kontakt">{t.noTeamContact}</LocaleLink>
        </Button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {c.retry}
        </Button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center gap-3 py-20">
        <p className="text-sm text-muted-foreground">
          {c.contactAdmin}
        </p>
      </div>
    );
  }

  // Raderade och nekade konton räknas inte; pausade står utanför rankingen.
  const sellers = (data?.sellers || []).filter((s) => !s.accountClosed);
  const waitingGuardian = sellers.filter((s) => s.guardianApproval === "PENDING").length;
  const ended = data.salesStatus?.state === "ENDED";
  const totalSales = data?.stats?.totalSalesOre || 0;
  const teamEarnings = data?.stats?.teamEarningsOre || 0;
  const marginPercent = LOCKED_MARGIN_PERCENT;
  const orders = data?.orders || [];
  const milestones = data?.milestones;
  const inviteUrl = data.team?.inviteToken
    ? absoluteLocaleUrl(
        getPublicSiteUrl(),
        `/registrera/saljare/${data.team.inviteToken}`,
        locale
      )
    : null;
  const sortedSellers = sellers
    .filter((s) => s.status !== "INACTIVE")
    .sort((a: Seller, b: Seller) => b.totalSalesOre - a.totalSalesOre);

  return (
    <div className="page-enter space-y-6">
      <div>
        <h1 className="[overflow-wrap:anywhere] text-2xl font-bold">
          {data?.team?.name || t.titleFallback}
        </h1>
        <p className="text-sm text-muted-foreground">
          {data?.campaign?.name || ""}
        </p>
      </div>

      <SalesStatusNotice status={data.salesStatus} audience="team" />

      <ForestHero
        label={t.teamEarnings}
        value={formatKrExact(teamEarnings, locale)}
        hint={tFill(t.teamEarningsHint, {
          pct: marginPercent,
          gross: formatKrExact(totalSales, locale),
        })}
      >
        {sellers.length === 0 && data.team?.inviteToken && !ended ? (
          <button
            type="button"
            onClick={() => void shareInviteLink()}
            className={forestHeroActionClassName()}
          >
            {copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {t.nextInvite}
          </button>
        ) : (
          <LocaleLink href="/lag/saljare" className={forestHeroActionClassName()}>
            {t.nextSellers}
            <ArrowRight className="h-4 w-4" />
          </LocaleLink>
        )}
      </ForestHero>

      {inviteUrl && !ended && (
        <TeamInviteCard
          teamId={data.team.id}
          inviteUrl={inviteUrl}
          campaignName={data.campaign?.name || data.team?.name || ""}
          collapsed={sellers.length > 0}
          onRotated={(inviteToken) =>
            setData((prev) =>
              prev ? { ...prev, team: { ...prev.team, inviteToken } } : prev
            )
          }
        />
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Card>
          <CardContent className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{c.totalSales}</p>
            <p className="mt-1 text-xl font-bold sm:text-2xl">
              {formatKrExact(totalSales, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{c.orders}</p>
            <p className="mt-1 text-xl font-bold sm:text-2xl">
              {data?.stats?.totalOrders ?? orders.length}
            </p>
          </CardContent>
        </Card>
        <Card className="col-span-2 lg:col-span-1">
          <CardContent className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{c.sellers}</p>
            <p className="mt-1 text-xl font-bold sm:text-2xl">{sellers.length}</p>
          </CardContent>
        </Card>
      </div>

      {waitingGuardian > 0 && (
        <LocaleLink
          href="/lag/saljare"
          className="block rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100"
        >
          {tFill(t.waitingGuardian, { n: waitingGuardian })}
        </LocaleLink>
      )}

      {/* Påminnelserna ber säljarna dela butiken, vilket bara är rätt när den
          tar emot beställningar. */}
      {salesOpen(data.salesStatus) && <NotStartedCard sellers={sellers} />}

      {/* Seller leaderboard */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{t.sellerRanking}</CardTitle>
          <Trophy className="h-4 w-4 text-brand-500" />
        </CardHeader>
        <CardContent>
          {sortedSellers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t.noSellersYet}
            </p>
          ) : (
            <div className="space-y-3">
              {sortedSellers.map((seller: Seller, i: number) => {
                const medal = i < 3 && seller.totalSalesOre > 0;
                return (
                <div
                  key={seller.id}
                  className="flex items-center gap-3 rounded-lg border p-3"
                >
                  <span
                    className={`w-6 text-center shrink-0 text-sm font-bold ${
                      medal ? "text-brand-700" : "text-muted-foreground"
                    }`}
                  >
                    {medal ? PODIUM_ICONS[i] : i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="min-w-0 break-words text-sm font-medium">
                        {seller.displayName}
                      </p>
                      <GradeBadge grade={seller.grade} size="sm" />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {countOf(seller.orderCount, c.orderSingular, c.orderPlural, locale)}
                    </p>
                  </div>
                  <p className="text-sm font-semibold shrink-0">
                    {formatKr(seller.totalSalesOre, locale)}
                  </p>
                </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Försäljningstrend */}
      {data.team?.id && (
        <MiniTrendCard
          path={`/v1/dashboard/team/${data.team.id}/stats`}
          href="/lag/statistik"
        />
      )}

      {/* Milestones */}
      {milestones && (milestones.achieved?.length > 0 || milestones.next) && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Award className="h-4 w-4 text-brand-500" />
              {c.milestones}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {milestones.next && (
              <div className="rounded-lg bg-brand-50 p-3 flex items-center gap-3">
                <Star className="h-5 w-5 text-brand-500 shrink-0" />
                <div>
                  <p className="text-sm font-medium">{tFill(c.nextMilestone, { label: milestoneLabel(milestones.next.id ?? milestones.next.label, locale) })}</p>
                  <p className="text-xs text-muted-foreground">{milestoneRemaining(milestones.next.remaining, locale)}</p>
                </div>
              </div>
            )}
            {milestones.achieved?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {milestones.achieved.map((m: Milestone) => (
                  <Badge
                    key={m.id}
                    className="bg-brand-100 text-brand-700 text-xs py-1"
                  >
                    <Award className="h-3 w-3 mr-1" />
                    {milestoneLabel(m.id, locale, m.label)}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Recent orders */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{c.recentOrders}</CardTitle>
        </CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {c.noOrdersYet}
            </p>
          ) : (
            <div className="space-y-2">
              {orders.slice(0, 10).map((order: CustomerOrder) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => {
                    setDetailOrderId(order.id);
                    setDetailOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border p-3 text-left transition-colors hover:bg-brand-50/60"
                  aria-label={tFill(c.viewOrderDetails, { name: order.customerName })}
                >
                  <div>
                    <p className="text-sm font-medium">{order.customerName}</p>
                    <div className="flex gap-2 mt-0.5">
                      <Badge
                        variant="secondary"
                        className={`text-xs ${orderStatusColor(order.status)}`}
                      >
                        {orderStatusLabel(order.status, locale)}
                      </Badge>
                      {order.deliveryType === "DIRECT" && (
                        <Badge variant="secondary" className="text-xs">
                          {c.directDelivery}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <OrderAmount order={order} />
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <OrderDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        orderId={detailOrderId}
        // Avbokning tar summan ur lagets försäljning, så KPI:erna på den
        // här sidan blir fel om vi bara byter status på raden.
        onStatusChange={() => void load(true)}
      />
    </div>
  );
}
