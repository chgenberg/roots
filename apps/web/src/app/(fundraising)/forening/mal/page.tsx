"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Target, Loader2, Check, X, Pencil } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import { formatKr, withCurrency } from "@/lib/format";
import {
  currentCampaign,
  fetchAssociationOverview,
  goalProgress,
  teamGoal,
  teamsInCampaign,
  type AssociationOverview,
  type OverviewTeam,
} from "@/lib/association-overview";
import { parseGoalKr } from "@/lib/team-view";
import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { appCommon } from "@/i18n/dictionaries/app-common";

type Team = OverviewTeam;

export default function GoalsPage() {
  const { locale } = useLocale();
  const t = fundraisingPages.goals[locale];
  const s = fundraisingPages.teamSellers[locale];
  const c = fundraisingPages.common[locale];
  const o = associationFinance.overview[locale];
  const dateLocale = appCommon[locale].dateLocale;
  // Samma kampanj, mål och försäljning som översikten och statistiken visar.
  const [data, setData] = useState<AssociationOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [savingTeamId, setSavingTeamId] = useState<string | null>(null);
  const { toast } = useToast();

  async function load() {
    setLoading(true);
    try {
      const next = await fetchAssociationOverview();
      if (next) {
        setData(next);
        setError(null);
      } else {
        setError(t.loadFailed);
      }
    } catch {
      setError(c.networkError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = currentCampaign(data);
  // Mål går att ändra så länge kampanjen inte är avslutad.
  const campaign = shown && (shown.status === "ACTIVE" || shown.status === "DRAFT") ? shown : null;
  const teams = teamsInCampaign(data, shown?.id).sort((a, b) =>
    a.name.localeCompare(b.name, "sv")
  );

  function startEdit(team: Team) {
    setEditingTeamId(team.id);
    // Ett mål i en annan enhet än kampanjens fylls inte i: det som sparas får
    // kampanjens enhet, och 1 500 kr ska inte bli 1 500 paket.
    const sameUnit = teamGoal(team, campaign?.goal.type).type === campaign?.goal.type;
    setEditValue(sameUnit && team.goalValue > 0 ? String(team.goalValue) : "");
  }

  function cancelEdit() {
    setEditingTeamId(null);
    setEditValue("");
  }

  async function saveGoal(teamId: string) {
    if (!campaign) {
      toast(t.noActiveCampaign, "error");
      return;
    }
    const parsed = parseGoalKr(editValue);
    if (parsed === null) {
      toast(
        campaign.goal.type === "PACKAGES" ? t.goalWholePackages : s.goalWholeKronor,
        "error"
      );
      return;
    }
    if (parsed > 10_000_000) {
      toast(s.goalTooHigh, "error");
      return;
    }
    setSavingTeamId(teamId);
    try {
      const { ok, data } = await apiFetch<{ error?: string }>(
        "/v1/dashboard/association/team-goals",
        {
          method: "PATCH",
          body: {
            teamId,
            campaignId: campaign.id,
            goalValue: parsed,
            goalType: campaign.goal.type,
          },
        }
      );
      if (!ok) {
        toast(data?.error || t.saveFailed, "error");
        return;
      }
      toast(t.saved, "success");
      setEditingTeamId(null);
      setEditValue("");
      await load();
    } catch {
      toast(c.networkError, "error");
    } finally {
      setSavingTeamId(null);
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
        <Button variant="outline" onClick={() => void load()}>
          {c.retry}
        </Button>
      </div>
    );
  }

  const goal = shown?.goal ?? null;
  const isPackageGoal = goal?.type === "PACKAGES";
  const goalUnit = isPackageGoal ? c.packages : c.kr;
  const withUnit = (amount: string) =>
    isPackageGoal ? `${amount} ${c.packages}` : withCurrency(amount, locale);
  const totalDistributed = goal?.teamGoalsTotal ?? 0;
  // Föreningens mål är kampanjens mål, eller lagens mål ihop när kampanjen
  // inte har något eget. Samma tal som på översikten och i statistiken.
  const campaignGoal = goal?.value ?? 0;
  const remaining = Math.max(0, campaignGoal - totalDistributed);
  const overshoot = Math.max(0, totalDistributed - campaignGoal);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <p className="text-sm text-muted-foreground">{t.subtitle}</p>
      </div>

      {!campaign && (
        <Card className="border-warning-edge bg-warning-surface">
          <CardContent className="p-4">
            <p className="text-sm font-medium text-warning-strong">
              {t.noActiveCampaign}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.noActiveCampaignBody}
            </p>
          </CardContent>
        </Card>
      )}

      {shown && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Target className="h-4 w-4" />
              {shown.name}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <p className="text-sm text-muted-foreground">{t.totalGoal}</p>
                <p className="text-xl font-bold">
                  {campaignGoal > 0
                    ? withUnit(campaignGoal.toLocaleString(dateLocale))
                    : "–"}
                </p>
                {goal?.source === "TEAMS" && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{o.goalFromTeams}</p>
                )}
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t.distributed}</p>
                <p className="text-xl font-bold">
                  {withUnit(totalDistributed.toLocaleString(dateLocale))}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  {overshoot > 0 ? t.overGoal : t.remaining}
                </p>
                <p
                  className={`text-xl font-bold ${overshoot > 0 ? "text-warning-strong" : ""}`}
                >
                  {withUnit(
                    (overshoot > 0 ? overshoot : remaining).toLocaleString(dateLocale)
                  )}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t.teamCount}</p>
                <p className="text-xl font-bold">{teams.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {teams.map((team: Team) => {
          const ownGoal = teamGoal(team, goal?.type);
          const inPackages = ownGoal.type === "PACKAGES";
          const progress = goalProgress(ownGoal, team) ?? 0;

          const isEditing = editingTeamId === team.id;
          const isSaving = savingTeamId === team.id;

          return (
            <Card key={team.id}>
              <CardContent className="p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{team.name}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm text-muted-foreground">
                      {inPackages
                        ? `${team.packageCount || 0} ${c.packages}`
                        : formatKr(team.salesOre, locale)}
                      {!isEditing &&
                        ownGoal.value > 0 &&
                        ` / ${inPackages ? `${ownGoal.value.toLocaleString(dateLocale)} ${c.packages}` : withCurrency(ownGoal.value.toLocaleString(dateLocale), locale)}`}
                    </p>
                    {!campaign ? null : isEditing ? (
                      <form
                        className="flex items-center gap-1"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!isSaving) void saveGoal(team.id);
                        }}
                      >
                        <Input
                          type="text"
                          inputMode="numeric"
                          aria-label={t.editGoal}
                          onFocus={(e) => e.currentTarget.select()}
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="h-7 w-28 text-sm"
                          autoFocus
                        />
                        <span className="text-xs text-muted-foreground">
                          {goalUnit}
                        </span>
                        <Button
                          type="submit"
                          size="sm"
                          variant="ghost"
                          disabled={isSaving}
                          aria-label={t.saveAria}
                          className="h-7 w-7 p-0"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={cancelEdit}
                          disabled={isSaving}
                          aria-label={t.cancelAria}
                          className="h-7 w-7 p-0"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </form>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => startEdit(team)}
                        aria-label={t.editGoal}
                        className="h-7 w-7 p-0"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-brand-100">
                  <div
                    className="club-meter h-full rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </CardContent>
            </Card>
          );
        })}
        {teams.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              {t.empty}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
