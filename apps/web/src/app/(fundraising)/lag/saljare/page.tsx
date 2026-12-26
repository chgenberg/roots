"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { absoluteLocaleUrl } from "@/i18n/paths";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  ExternalLink,
  Loader2,
  Trophy,
  Copy,
  CheckCircle2,
  Target,
  X,
  Pause,
  Play,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { GradeBadge, GradeProgress } from "@/components/seller-grade";
import { TeamInviteCard } from "@/components/team-invite-card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { parseGoalKr } from "@/lib/team-view";
import type { TeamDashboard, Seller } from "@/types/fundraising";
import { getBrowserApiBase } from "@/lib/api-base";
import { apiFetch, rootsFetch } from "@/lib/api";
import { formatKr, countOf } from "@/lib/format";
import { getPublicSiteUrl } from "@/lib/site-url";
import { localeTag } from "@/i18n/config";

const API_URL = getBrowserApiBase();

const PODIUM_ICONS = ["🥇", "🥈", "🥉"];

/** Butiken är stängd tills vårdnadshavaren har godkänt via mejl. */
function guardianPending(seller: Seller): boolean {
  return seller.guardianApproval === "PENDING";
}

function GuardianPendingBadge({ label }: { label: string }) {
  return (
    <Badge
      variant="outline"
      className="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100"
    >
      {label}
    </Badge>
  );
}

export default function TeamSellersPage() {
  const { locale } = useLocale();
  const t = fundraisingPages.teamSellers[locale];
  const c = fundraisingPages.common[locale];
  const dateLocale = localeTag(locale);

  const [data, setData] = useState<TeamDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedShop, setCopiedShop] = useState<string | null>(null);
  const { toast } = useToast();

  // Sprint E10: inline goal-edit per seller. Only one row can be in
  // edit-mode at a time (`editingGoalId`); `editGoalValue` is the draft
  // value, `savingGoalId` flips while the PATCH is in flight.
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editGoalValue, setEditGoalValue] = useState<string>("");
  const [savingGoalId, setSavingGoalId] = useState<string | null>(null);
  // Sprint E12: pause/activate state.
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  // Att pausa stänger butiken, så det frågar vi om först.
  const [pauseTarget, setPauseTarget] = useState<Seller | null>(null);

  async function toggleStatus(seller: Seller) {
    const next = seller.status === "INACTIVE" ? "ACTIVE" : "INACTIVE";
    setStatusBusyId(seller.id);
    try {
      const res = await apiFetch<{ id?: string; status?: string; error?: string }>(
        `/v1/dashboard/sellers/${seller.id}`,
        {
          method: "PATCH",
          body: { status: next },
        }
      );
      if (res.ok && res.data?.id) {
        toast(
          next === "INACTIVE"
            ? tFill(t.paused, { name: seller.displayName })
            : tFill(t.activated, { name: seller.displayName }),
          "success"
        );
        setData((prev) =>
          prev
            ? {
                ...prev,
                sellers: prev.sellers.map((s) =>
                  s.id === seller.id ? { ...s, status: next } : s
                ),
              }
            : prev
        );
      } else {
        toast(res.data?.error || t.statusFailed, "error");
      }
    } catch {
      toast(c.networkError, "error");
    } finally {
      setStatusBusyId(null);
    }
  }

  function startEditGoal(seller: Seller) {
    setEditingGoalId(seller.id);
    setEditGoalValue(seller.individualGoal ? String(seller.individualGoal) : "");
  }

  function cancelEditGoal() {
    setEditingGoalId(null);
    setEditGoalValue("");
  }

  async function saveGoal(sellerId: string) {
    const parsed = parseGoalKr(editGoalValue);
    if (parsed === null) {
      toast(t.goalWholeKronor, "error");
      return;
    }
    if (parsed > 10_000_000) {
      toast(t.goalTooHigh, "error");
      return;
    }
    setSavingGoalId(sellerId);
    try {
      const res = await apiFetch<{
        id?: string;
        individualGoal?: number;
        error?: string;
      }>(`/v1/dashboard/sellers/${sellerId}`, {
        method: "PATCH",
        body: { individualGoal: parsed },
      });
      if (res.ok && res.data?.id) {
        toast(t.goalUpdated, "success");
        setData((prev) =>
          prev
            ? {
                ...prev,
                sellers: prev.sellers.map((s) =>
                  s.id === sellerId
                    ? { ...s, individualGoal: res.data!.individualGoal ?? parsed }
                    : s
                ),
              }
            : prev
        );
        cancelEditGoal();
      } else {
        toast(res.data?.error || t.goalUpdateFailed, "error");
      }
    } catch {
      toast(c.networkError, "error");
    } finally {
      setSavingGoalId(null);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const myTeamRes = await rootsFetch(`${API_URL}/v1/dashboard/my-team`);
      if (!myTeamRes.ok) {
        setError(t.loadFailed);
        return;
      }
      const { teamId } = await myTeamRes.json();

      const teamRes = await rootsFetch(`${API_URL}/v1/dashboard/team/${teamId}`);
      if (teamRes.ok) {
        setData(await teamRes.json());
      } else {
        setError(t.loadFailed);
      }
    } catch {
      setError(c.networkError);
    } finally {
      setLoading(false);
    }
  }

  async function copyShopLink(slug: string) {
    try {
      await navigator.clipboard.writeText(
        absoluteLocaleUrl(getPublicSiteUrl(), `/shop/${slug}`, locale)
      );
      setCopiedShop(slug);
      setTimeout(() => setCopiedShop(null), 2000);
    } catch {
      toast(c.copyLinkFailed, "error");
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

  if (!data) {
    return (
      <div className="flex flex-col items-center gap-3 py-20">
        <Users className="h-10 w-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{c.noTeamFound}</p>
      </div>
    );
  }

  // Raderade konton och de vårdnadshavaren nekat går inte att öppna igen.
  const sellers: Seller[] = (data.sellers || []).filter((s) => !s.accountClosed);
  // Sprint E12: paused sellers must not appear in the topplistan/ranking
  // but are still listed below in a dedicated Paused sellers section
  // so the team leader can see and reactivate them.
  const activeSellers = sellers.filter((s) => s.status !== "INACTIVE");
  const pausedSellers = sellers.filter((s) => s.status === "INACTIVE");
  const sortedSellers = [...activeSellers].sort(
    (a, b) => b.totalSalesOre - a.totalSalesOre
  );

  const topThree = sortedSellers.filter((s) => s.totalSalesOre > 0).slice(0, 3);
  const inviteUrl = data.team?.inviteToken
    ? absoluteLocaleUrl(
        getPublicSiteUrl(),
        `/registrera/saljare/${data.team.inviteToken}`,
        locale
      )
    : null;

  return (
    <div className="page-enter space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-muted-foreground">
            {tFill(t.sellersInTeam, { sellers: countOf(sellers.length, c.sellerSingular, c.sellerPlural, locale), team: data.team?.name ?? "" })}
          </p>
        </div>
      </div>

      {/* Säljarna skapar sina konton själva via lagets länk eller QR-kod.
          Under 18 år godkänner en vårdnadshavare via mejl. */}
      {inviteUrl && data.salesStatus?.state !== "ENDED" && (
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

      {/* Podium for top 3 */}
      {topThree.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Trophy className="h-4 w-4 text-brand-500" />
              {t.leaderboard}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-center gap-4 pb-4 pt-2">
              {topThree.map((seller, i) => {
                const isFirst = i === 0;
                return (
                  <div
                    key={seller.id}
                    className={`flex flex-col items-center gap-2 ${
                      isFirst ? "order-2" : i === 1 ? "order-1" : "order-3"
                    }`}
                  >
                    <div
                      className={`flex items-center justify-center rounded-full bg-brand-50 ${
                        isFirst ? "h-16 w-16 text-3xl" : "h-12 w-12 text-2xl"
                      }`}
                    >
                      {PODIUM_ICONS[i]}
                    </div>
                    <div className="text-center">
                      <p
                        className={`font-semibold ${
                          isFirst ? "text-sm" : "text-xs"
                        }`}
                      >
                        {seller.displayName}
                      </p>
                      <p className="text-xs font-bold text-brand-700">
                        {formatKr(seller.totalSalesOre, locale)}
                      </p>
                      <GradeBadge grade={seller.grade} size="sm" />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Full ranking list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.allSellers}</CardTitle>
        </CardHeader>
        <CardContent>
          {sortedSellers.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              {pausedSellers.length > 0 ? t.allPaused : t.empty}
            </p>
          ) : (
            <div className="space-y-3">
              {sortedSellers.map((seller, i) => (
                <div
                  key={seller.id}
                  className="rounded-lg border p-4 space-y-2"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-6 text-center shrink-0 text-sm font-bold ${
                        i < 3 && seller.totalSalesOre > 0
                          ? "text-brand-700"
                          : "text-muted-foreground"
                      }`}
                    >
                      {i < 3 && seller.totalSalesOre > 0 ? PODIUM_ICONS[i] : i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 break-words text-sm font-medium">
                          {seller.displayName}
                        </p>
                        <GradeBadge grade={seller.grade} size="sm" />
                        {guardianPending(seller) && (
                          <GuardianPendingBadge label={t.guardianPending} />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {countOf(seller.orderCount, c.orderSingular, c.orderPlural, locale)}
                      </p>
                    </div>
                    <p className="text-sm font-semibold shrink-0">
                      {formatKr(seller.totalSalesOre, locale)}
                    </p>
                  </div>

                  <GradeProgress grade={seller.grade} className="ml-9" />

                  {/* Goal section — Sprint E10 added inline edit. The
                      progress bar shows up only when a goal is set; the
                      {t.setGoal}-link appears otherwise so the leader can
                      give a brand-new seller a target. */}
                  <div className="ml-9">
                    {editingGoalId === seller.id ? (
                      <form
                        className="flex items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void saveGoal(seller.id);
                        }}
                      >
                        <Input
                          type="text"
                          inputMode="numeric"
                          aria-label={t.setGoal}
                          onFocus={(e) => e.currentTarget.select()}
                          value={editGoalValue}
                          onChange={(e) => setEditGoalValue(e.target.value)}
                          className="h-8 max-w-[120px] text-xs"
                          autoFocus
                        />
                        <span className="text-xs text-muted-foreground">
                          {c.kr}
                        </span>
                        <Button
                          type="submit"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={savingGoalId === seller.id}
                        >
                          {savingGoalId === seller.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (c.save)}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0"
                          aria-label={c.cancel}
                          onClick={cancelEditGoal}
                          disabled={savingGoalId === seller.id}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </form>
                    ) : seller.individualGoal != null &&
                      seller.individualGoal > 0 ? (
                      <div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-brand-100 mt-1">
                          <div
                            className="club-meter h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (seller.totalSalesOre /
                                    (seller.individualGoal * 100)) *
                                    100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="mt-0.5 flex items-center justify-between">
                          <p className="text-xs text-muted-foreground">
                            {tFill(t.goalProgressLabel, {
                              current: (seller.totalSalesOre / 100).toLocaleString(
                                dateLocale
                              ),
                              goal: seller.individualGoal.toLocaleString(
                                dateLocale
                              ),
                            })}
                          </p>
                          <button
                            type="button"
                            onClick={() => startEditGoal(seller)}
                            className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-800"
                          >
                            <Target className="h-3 w-3" />
                            {t.edit}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEditGoal(seller)}
                        className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-800"
                      >
                        <Target className="h-3 w-3" />
                        {t.setGoal}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 ml-9">
                    {guardianPending(seller) ? (
                      <p className="self-center text-xs text-muted-foreground">
                        {t.guardianPendingHint}
                      </p>
                    ) : null}
                    {seller.shopSlug && !guardianPending(seller) && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => copyShopLink(seller.shopSlug)}
                        >
                          {copiedShop === seller.shopSlug ? (
                            <CheckCircle2 className="h-3 w-3 mr-1 text-success" />
                          ) : (
                            <Copy className="h-3 w-3 mr-1" />
                          )}
                          {t.copyShopLink}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          asChild
                        >
                          <a
                            href={absoluteLocaleUrl(
                              getPublicSiteUrl(),
                              `/shop/${seller.shopSlug}`,
                              locale
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            {t.openShop}
                          </a>
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setPauseTarget(seller)}
                      disabled={statusBusyId === seller.id}
                    >
                      {statusBusyId === seller.id ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <Pause className="h-3 w-3 mr-1" />
                      )}
                      {t.pause}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Paused sellers (hidden from ranking) */}
      {pausedSellers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Pause className="h-4 w-4 text-muted-foreground" />
              {tFill(t.pausedSectionCount, { count: pausedSellers.length })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {pausedSellers.map((seller) => (
                <div
                  key={seller.id}
                  className="rounded-lg border border-dashed p-4 space-y-2 opacity-70"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 break-words text-sm font-medium">
                          {seller.displayName}
                        </p>
                        {guardianPending(seller) && (
                          <GuardianPendingBadge label={t.guardianPending} />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t.pausedHint}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => void toggleStatus(seller)}
                      disabled={statusBusyId === seller.id}
                    >
                      {statusBusyId === seller.id ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3 mr-1" />
                      )}
                      {t.activate}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={pauseTarget !== null} onOpenChange={(open) => !open && setPauseTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {tFill(t.pauseTitle, { name: pauseTarget?.displayName ?? "" })}
            </DialogTitle>
            <DialogDescription className="pt-2 leading-relaxed">{t.pauseBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPauseTarget(null)}>
              {c.cancel}
            </Button>
            <Button
              onClick={() => {
                if (pauseTarget) void toggleStatus(pauseTarget);
                setPauseTarget(null);
              }}
            >
              {t.pauseConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
