"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { LocaleLink } from "@/components/locale-link";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { OnboardingBanner, type OnboardingStatus } from "@/components/onboarding-banner";
import { MiniTrendCard } from "@/components/charts/mini-trend-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OrderDetailDialog } from "@/components/order-detail-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Users,
  TrendingUp,
  Trophy,
  ArrowRight,
  Loader2,
  Plus,
  Calendar,
  Pencil,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { apiFetch, rootsFetch } from "@/lib/api";
import type { AssociationDashboard as AssociationDashboardData, CustomerOrder } from "@/types/fundraising";
import { getBrowserApiBase } from "@/lib/api-base";
import { formatKr, formatPercent, pluralSv } from "@/lib/format";
import { formatKrExact } from "@/lib/team-view";
import {
  currentCampaign,
  fetchAssociationOverview,
  goalProgress,
  runningCampaign,
  teamGoal,
  teamsInCampaign,
  type AssociationOverview,
} from "@/lib/association-overview";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { orderStatusColor, orderStatusLabel } from "@/lib/order-status";
import { ForestHero, forestHeroActionClassName } from "@/components/forest-hero";
import { AssociationCampaignEditDialog } from "@/components/association-campaign-edit-dialog";
import { LOCKED_MARGIN_PERCENT } from "@roots/contracts";

const API_URL = getBrowserApiBase();

// Helper for the campaign-form date defaults: today + 60 days as a sane
// initial end date so the user doesn't have to type both ends manually.
function isoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function AssociationDashboardInner() {
  const { locale, href } = useLocale();
  const t = fundraisingPages.associationDashboard[locale];
  const c = fundraisingPages.common[locale];
  const o = associationFinance.overview[locale];
  const phases = associationFinance.phases[locale];
  const dateLocale = appCommon[locale].dateLocale;
  const router = useRouter();
  const params = useSearchParams();
  const [data, setData] = useState<AssociationDashboardData | null>(null);
  // Kampanjens läge, målet och försäljningen: samma källa som mål,
  // kalender, avräkning och statistik läser.
  const [overview, setOverview] = useState<AssociationOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sprint E9: ASSOCIATION_ADMIN can now start new campaigns from the
  // dashboard. Form state is local to the modal so a half-typed campaign
  // never leaks into the page's main render.
  // MASTERPLAN_01 KC3.1: ?openCampaign=1 triggar auto-open så att
  // kom-igång-checklistan kan länka rakt in i campaign-create-flödet.
  const [campaignDialogOpen, setCampaignDialogOpen] = useState(
    () => params.get("openCampaign") === "1"
  );
  // ?editCampaign=1 kommer från checklistans "Hantera kampanj" och öppnar
  // ändringen av kampanjen som finns, när översikten har laddats.
  const [editRequested, setEditRequested] = useState(
    () => params.get("editCampaign") === "1"
  );
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);

  // När user kommer från checklist:en med ?openCampaign=1 vill vi rensa
  // query-strängen efter att dialogen har triggats — så att en
  // F5/refresh inte spammar dialogen igen och URL-baren blir städad.
  useEffect(() => {
    if (params.get("openCampaign") === "1" || params.get("editCampaign") === "1") {
      const next = new URLSearchParams(params.toString());
      next.delete("openCampaign");
      next.delete("editCampaign");
      const qs = next.toString();
      router.replace(href(`/forening${qs ? `?${qs}` : ""}`));
    }
    // intentionally only run on first mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [submitting, setSubmitting] = useState(false);
  const [newName, setNewName] = useState("");
  const [newGoalValue, setNewGoalValue] = useState("50000");
  const [newStartDate, setNewStartDate] = useState(isoDate(0));
  // 2-veckors säljperiod som standard (kan justeras).
  const [newEndDate, setNewEndDate] = useState(isoDate(14));
  const [newDeliveryDate, setNewDeliveryDate] = useState("");
  const [newDeliveryType, setNewDeliveryType] = useState<
    "BULK" | "DIRECT" | "BOTH"
  >("BULK");
  const [newAllowOutside, setNewAllowOutside] = useState(true);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);

  const { toast } = useToast();
  const [onboarding, setOnboarding] = useState<OnboardingStatus | null>(null);
  // Hemleverans erbjuds bara när Roots har satt en fraktavgift; annars
  // skulle kassan avvisa varje köp i kampanjen.
  const [homeDeliveryAvailable, setHomeDeliveryAvailable] = useState(false);

  const [ending, setEnding] = useState(false);

  async function endCampaign(campaignId: string, name: string) {
    const s = fundraisingPages.settlement[locale];
    if (!window.confirm(tFill(s.confirmEnd, { name }))) return;
    setEnding(true);
    try {
      const res = await apiFetch<{ error?: string }>(
        `/v1/association/campaigns/${campaignId}/end`,
        { method: "POST", body: {} }
      );
      if (!res.ok) {
        toast(res.data?.error || s.endFailed, "error");
        return;
      }
      toast(s.endedToast, "success");
      await load(true);
    } catch {
      toast(c.networkError, "error");
    } finally {
      setEnding(false);
    }
  }

  async function load(silent = false) {
    try {
      const [res, nextOverview] = await Promise.all([
        rootsFetch(`${API_URL}/v1/dashboard/association`),
        fetchAssociationOverview(),
        apiFetch<OnboardingStatus>("/v1/association/onboarding-status").then(
          ({ ok, data: status }) => {
            if (ok && status) setOnboarding(status);
          }
        ),
        apiFetch<{ homeDeliveryAvailable?: boolean }>("/v1/association/org").then(
          ({ ok, data: org }) => {
            if (ok) setHomeDeliveryAvailable(Boolean(org?.homeDeliveryAvailable));
          }
        ),
      ]);
      if (res.ok && nextOverview) {
        setData(await res.json());
        setOverview(nextOverview);
      } else if (!silent) {
        setError(t.loadFailed);
      }
    } catch {
      if (!silent) setError(t.networkFailed);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // Live-uppdatering var 30:e sekund.
    const id = setInterval(() => load(true), 30000);
    return () => clearInterval(id);
     
  }, []);

  useEffect(() => {
    if (!editRequested || !overview) return;
    setEditRequested(false);
    const current = currentCampaign(overview);
    if (current && (current.status === "DRAFT" || current.status === "ACTIVE")) {
      setEditingCampaignId(current.id);
    } else {
      setCampaignDialogOpen(true);
    }
  }, [editRequested, overview]);

  async function handleCreateCampaign() {
    const trimmed = newName.trim();
    if (trimmed.length < 3) {
      toast(t.campaignNameMin, "error");
      return;
    }
    const goalValue = Number.parseInt(newGoalValue, 10);
    if (!Number.isFinite(goalValue) || goalValue < 0) {
      toast(t.goalPositive, "error");
      return;
    }
    if (newEndDate < newStartDate) {
      toast(t.endAfterStart, "error");
      return;
    }
    if (newStartDate < isoDate(0)) {
      toast(o.datesPast, "error");
      return;
    }
    const running = runningCampaign(overview);
    if (running && !window.confirm(tFill(o.confirmSecondCampaign, { name: running.name }))) {
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        id?: string;
        name?: string;
        awaitingApproval?: boolean;
        error?: string;
      }>("/v1/association/campaigns", {
        method: "POST",
        body: {
          name: trimmed,
          goalType: "AMOUNT",
          goalValue,
          startDate: newStartDate,
          endDate: newEndDate,
          deliveryDate: newDeliveryDate || undefined,
          allowSalesOutsidePeriod: newAllowOutside,
          deliveryType: homeDeliveryAvailable ? newDeliveryType : "BULK",
          marginPercent: LOCKED_MARGIN_PERCENT,
        },
      });
      if (res.ok && res.data?.id) {
        toast(
          tFill(res.data.awaitingApproval ? t.campaignDraftCreated : t.campaignActive, {
            name: res.data.name ?? "",
          }),
          "success"
        );
        setCampaignDialogOpen(false);
        setNewName("");
        await load();
      } else {
        toast(res.data?.error || t.campaignCreateFailed, "error");
      }
    } catch {
      toast(c.networkError, "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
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

  // En kampanj som lagts upp före godkännandet är ett utkast tills Roots
  // godkänner föreningen; den visas som föreningens kampanj ändå.
  const activeCampaign = currentCampaign(overview);
  const teams = teamsInCampaign(overview, activeCampaign?.id);
  const totalSales = activeCampaign?.totals.salesOre ?? 0;
  const totalOrders = activeCampaign?.totals.orderCount ?? 0;
  // Samma belopp som avräkningen ger, inte en egen uträkning på summan.
  const clubShareOre = activeCampaign?.totals.clubShareOre ?? 0;
  const sellerCount = teams.reduce((sum, team) => sum + team.memberCount, 0);
  // Lag som lagts upp men vars lagledare inte skapat sitt konto än.
  const pendingTeams = activeCampaign?.pendingTeamCount ?? 0;
  const canEditCampaign =
    activeCampaign?.status === "DRAFT" || activeCampaign?.status === "ACTIVE";
  const deliveryMissing =
    Boolean(overview?.organization.deliveryAddressMissing) &&
    canEditCampaign &&
    activeCampaign?.deliveryType !== "DIRECT";
  const goal = activeCampaign?.goal ?? null;
  const progress = goal
    ? goalProgress(goal, {
        salesOre: totalSales,
        packageCount: activeCampaign?.totals.packageCount ?? 0,
      })
    : null;
  const formatGoal = (type: "AMOUNT" | "PACKAGES", value: number) =>
    type === "PACKAGES" ? `${value.toLocaleString(dateLocale)} ${c.packages}` : formatKr(value * 100, locale);

  const daysLeft = activeCampaign?.daysLeft ?? null;
  const phase = activeCampaign?.phase ?? null;
  // Ett och samma läge på alla sidor: "slutdatum passerat" är inte "avslutad".
  const timeLeft = !activeCampaign || !phase
    ? null
    : phase === "ONGOING"
      ? daysLeft === 0
        ? t.lastDay
        : daysLeft === 1
          ? t.oneDayLeft
          : tFill(t.daysLeft, { n: daysLeft ?? 0 })
      : phase === "UPCOMING"
        ? tFill(o.startsOn, {
            date: new Date(`${activeCampaign.startDate}T12:00:00`).toLocaleDateString(
              dateLocale,
              { day: "numeric", month: "long" }
            ),
          })
        : phases[phase];

  const nextStep = !activeCampaign
    ? "campaign"
    : teams.length + pendingTeams === 0
      ? "teams"
      : "settlement";
  const needsClosing = phase === "PAST_END" || phase === "ENDED";

  return (
    <div className="page-enter space-y-6">
      {/* MASTERPLAN_01 KC3.1: persistent onboarding-nudge. Gömmer sig
          själv när alla steg är klara — vi behöver inte tracking-flag. */}
      <OnboardingBanner status={onboarding} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="[overflow-wrap:anywhere] text-2xl font-bold">{onboarding?.orgName || t.title}</h1>
          <p className="text-sm text-muted-foreground">
            {activeCampaign
              ? tFill(t.campaignLabel, { name: activeCampaign.name })
              : t.noActiveCampaign}
            {timeLeft ? (
              <span className="ml-2 inline-flex items-center rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-800">
                {timeLeft}
              </span>
            ) : null}
          </p>
        </div>
        {activeCampaign ? (
          <div className="flex flex-wrap gap-2">
            {canEditCampaign ? (
              <Button variant="outline" onClick={() => setEditingCampaignId(activeCampaign.id)}>
                <Pencil className="mr-2 h-4 w-4" />
                {o.editCampaign}
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setCampaignDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              {t.newCampaign}
            </Button>
          </div>
        ) : null}
      </div>

      {deliveryMissing ? (
        <Card className="border-warning-edge bg-warning-surface/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p className="font-semibold text-warning-strong">{o.deliveryMissingTitle}</p>
              <p className="mt-1 text-pretty text-sm text-muted-foreground">
                {o.deliveryMissingBody}
              </p>
            </div>
            <Button size="sm" asChild>
              <LocaleLink href="/installningar#leverans">
                {o.deliveryMissingCta}
                <ArrowRight className="ml-2 h-4 w-4" />
              </LocaleLink>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {needsClosing ? (
        <Card className="border-warning-edge bg-warning-surface/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p className="font-semibold text-warning-strong">
                {phase === "PAST_END" ? o.pastEndTitle : o.endedTitle}
              </p>
              <p className="mt-1 text-pretty text-sm text-muted-foreground">
                {phase !== "PAST_END"
                  ? o.endedBody
                  : activeCampaign?.allowSalesOutsidePeriod === false
                    ? o.pastEndClosedBody
                    : o.pastEndOpenBody}
              </p>
            </div>
            {phase === "PAST_END" && activeCampaign ? (
              <Button
                size="sm"
                disabled={ending}
                onClick={() => void endCampaign(activeCampaign.id, activeCampaign.name)}
              >
                {ending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {fundraisingPages.settlement[locale].endCampaign}
              </Button>
            ) : (
              <Button size="sm" asChild>
                <LocaleLink href="/forening/avrakning">
                  {o.toSettlement}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </LocaleLink>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : null}

      <ForestHero
        label={t.clubShare}
        value={formatKrExact(clubShareOre, locale)}
        hint={tFill(o.clubShareHint, { pct: LOCKED_MARGIN_PERCENT })}
      >
        {nextStep === "campaign" && teams.length === 0 ? (
          <LocaleLink
            href="/forening/kom-igang"
            className={forestHeroActionClassName()}
          >
            {t.nextQuickStart}
            <ArrowRight className="h-4 w-4" />
          </LocaleLink>
        ) : nextStep === "campaign" ? (
          <button
            type="button"
            onClick={() => setCampaignDialogOpen(true)}
            className={forestHeroActionClassName()}
          >
            {t.nextStartCampaign}
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : nextStep === "teams" ? (
          <LocaleLink
            href="/forening/lag"
            className={forestHeroActionClassName()}
          >
            {t.nextInviteTeams}
            <ArrowRight className="h-4 w-4" />
          </LocaleLink>
        ) : (
          <LocaleLink
            href="/forening/avrakning"
            className={forestHeroActionClassName()}
          >
            {t.nextSettlement}
            <ArrowRight className="h-4 w-4" />
          </LocaleLink>
        )}
      </ForestHero>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
            <p className="mt-1 text-xl font-bold sm:text-2xl">{totalOrders}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{c.teams}</p>
            <p className="mt-1 text-xl font-bold sm:text-2xl">{teams.length + pendingTeams}</p>
            {pendingTeams > 0 ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {tFill(o.teamsWaiting, { n: pendingTeams })}
              </p>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{c.sellers}</p>
            <p className="mt-1 text-xl font-bold sm:text-2xl">{sellerCount}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{c.recentOrders}</CardTitle>
        </CardHeader>
        <CardContent>
          {(data?.orders || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{c.noOrdersYet}</p>
          ) : (
            <div className="space-y-2">
              {(data?.orders || []).slice(0, 10).map((order: CustomerOrder) => (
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
                  <p className="text-sm font-semibold">
                    {formatKrExact(order.totalOre, locale)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Försäljningstrend. Summan står redan i rutan "Total försäljning". */}
      <MiniTrendCard
        path="/v1/dashboard/association/stats"
        href="/forening/statistik"
        hideTotal
      />

      {/* Framsteg mot målet: samma mål som på Mål och Statistik. */}
      {goal && goal.value > 0 && progress !== null && (
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium">{o.goalTitle}</p>
              <span className="text-sm font-bold">{formatPercent(progress, locale)}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-brand-100">
              <div
                className="club-meter h-full rounded-full transition-all duration-700"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {tFill(o.goalOf, { pct: progress, goal: formatGoal(goal.type, goal.value) })}
              {goal.source === "TEAMS" ? `. ${o.goalFromTeams}` : ""}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Lagens framsteg mot sina mål, det som sålt mest först */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{o.teamProgressTitle}</CardTitle>
          <Trophy className="h-4 w-4 text-brand-500" />
        </CardHeader>
        <CardContent>
          {teams.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {pendingTeams > 0
                ? tFill(associationFinance.teamsPending[locale].body, { n: pendingTeams })
                : t.noTeamsRegistered}
            </p>
          ) : (
            <div className="space-y-3">
              {teams.map((team, i) => {
                const ownGoal = teamGoal(team, goal?.type);
                const teamProgress = goalProgress(ownGoal, team);
                return (
                  <div key={team.id} className="rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-brand-500 w-5 text-center shrink-0">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{team.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {pluralSv(team.memberCount, c.sellerSingular, c.sellerPlural)} ·{" "}
                          {pluralSv(team.orderCount, c.orderSingular, c.orderPlural)}
                        </p>
                      </div>
                      <p className="text-sm font-semibold">
                        {formatKrExact(team.salesOre, locale)}
                      </p>
                    </div>
                    <div className="mt-2 pl-8">
                      <div className="h-2 overflow-hidden rounded-full bg-brand-100">
                        <div
                          className="club-meter h-full rounded-full transition-all duration-500"
                          style={{ width: `${teamProgress ?? 0}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {teamProgress === null
                          ? o.teamNoGoal
                          : tFill(o.teamGoalOf, {
                              pct: teamProgress,
                              goal: formatGoal(ownGoal.type, ownGoal.value),
                            })}
                      </p>
                    </div>
                  </div>
                );
              })}
              <LocaleLink
                href="/forening/mal"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800"
              >
                {o.setGoals}
                <ArrowRight className="h-3.5 w-3.5" />
              </LocaleLink>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick actions */}
      <div className="grid gap-3 sm:grid-cols-2">
        <LocaleLink href="/forening/lag">
          <Card className="cursor-pointer transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-5">
              <Users className="h-5 w-5 text-brand-600" />
              <div className="flex-1">
                <p className="font-medium text-sm">{t.manageTeams}</p>
                <p className="text-xs text-muted-foreground">
                  {t.manageTeamsHint}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </LocaleLink>
        <LocaleLink href="/forening/avrakning">
          <Card className="cursor-pointer transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-5">
              <TrendingUp className="h-5 w-5 text-brand-600" />
              <div className="flex-1">
                <p className="font-medium text-sm">{t.settlement}</p>
                <p className="text-xs text-muted-foreground">
                  {t.settlementHint}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </LocaleLink>
      </div>

      <AssociationCampaignEditDialog
        campaignId={editingCampaignId}
        onOpenChange={(open) => {
          if (!open) setEditingCampaignId(null);
        }}
        onSaved={() => void load(true)}
      />

      <OrderDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        orderId={detailOrderId}
        onStatusChange={() => void load(true)}
      />

      <Dialog open={campaignDialogOpen} onOpenChange={setCampaignDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.dialogTitle}</DialogTitle>
            <DialogDescription>{overview && !overview.organization.approved ? o.dialogDescWaiting : t.dialogDesc}</DialogDescription>
          </DialogHeader>
          {/* Scout fix 2026-05-26 (UX dialog-overflow): wrappa form-fält
              i px-6 pb-2 så inputs inte glider in i dialog-kanten. */}
          <div className="space-y-4 px-6 py-2">
            <div>
              <Label htmlFor="campaignName">{t.campaignName}</Label>
              <Input
                id="campaignName"
                placeholder={t.campaignNamePlaceholder}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={255}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="goalValue">
                  {t.goalKr}
                </Label>
                <Input
                  id="goalValue"
                  type="number"
                  min={0}
                  step={1000}
                  value={newGoalValue}
                  onChange={(e) => setNewGoalValue(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="margin">{t.marginPct}</Label>
                <p
                  id="margin"
                  className="flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 text-sm"
                >
                  {formatPercent(LOCKED_MARGIN_PERCENT, locale)}
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="startDate">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    {t.startDate}
                  </span>
                </Label>
                <Input
                  id="startDate"
                  type="date"
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="endDate">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    {t.endDate}
                  </span>
                </Label>
                <Input
                  id="endDate"
                  type="date"
                  value={newEndDate}
                  onChange={(e) => setNewEndDate(e.target.value)}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.endDateHint}
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="deliveryDate">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    {t.deliveryToClub}
                  </span>
                </Label>
                <Input
                  id="deliveryDate"
                  type="date"
                  value={newDeliveryDate}
                  onChange={(e) => setNewDeliveryDate(e.target.value)}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.deliveryDateHint}
                </p>
              </div>
              <div>
                <Label htmlFor="deliveryType">{t.deliveryType}</Label>
                <select
                  id="deliveryType"
                  value={newDeliveryType}
                  onChange={(e) =>
                    setNewDeliveryType(
                      e.target.value as "BULK" | "DIRECT" | "BOTH"
                    )
                  }
                  className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                >
                  <option value="BULK">{t.deliveryBulkOption}</option>
                  {homeDeliveryAvailable ? (
                    <>
                      <option value="DIRECT">{t.deliveryDirectOption}</option>
                      <option value="BOTH">{t.deliveryBothOption}</option>
                    </>
                  ) : null}
                </select>
                {!homeDeliveryAvailable ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.homeDeliverySoon}
                  </p>
                ) : null}
              </div>
            </div>
            <label className="flex items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                checked={newAllowOutside}
                onChange={(e) => setNewAllowOutside(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border"
              />
              <span>
                <span className="font-medium">
                  {t.allowOutside}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t.allowOutsideHint}
                </span>
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCampaignDialogOpen(false)}
              disabled={submitting}
            >
              {c.cancel}
            </Button>
            <Button onClick={handleCreateCampaign} disabled={submitting}>
              {submitting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {t.startCampaign}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * useSearchParams kräver Suspense-boundary i Next 15 app router.
 * Vi wrappar därför inner-komponenten med en tunn loading-fallback
 * som matchar tonen i resten av portalen.
 */
export default function AssociationDashboard() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[300px] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <AssociationDashboardInner />
    </Suspense>
  );
}
