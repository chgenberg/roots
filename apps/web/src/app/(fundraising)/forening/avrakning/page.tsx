"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";
import { LocaleLink } from "@/components/locale-link";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CreditCard,
  TrendingUp,
  Loader2,
  AlertTriangle,
  ArrowRight,
  FileText,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { pluralSv } from "@/lib/format";
import {
  currentCampaign,
  fetchAssociationOverview,
  formatKrExact,
  payoutDifference,
  teamsInCampaign,
  type AssociationOverview,
  type CampaignPhase,
} from "@/lib/association-overview";
import { LOCKED_MARGIN_PERCENT } from "@roots/contracts";

type PayoutRow = {
  id: string;
  campaignId: string;
  campaignName: string | null;
  teamId: string;
  totalSalesOre: number;
  teamShareOre: number;
  rootsShareOre?: number;
  status: "PENDING" | "INVOICED" | "PAID";
  fortnoxInvoiceId: string | null;
  paidAt?: string | null;
  paymentReference?: string | null;
  stillOwedOre?: number;
  paidTooMuchOre?: number;
};

/** Lägger till vad varje utbetalning skiljer sig med, per kampanj. */
async function withDifferences(rows: PayoutRow[]): Promise<PayoutRow[]> {
  const ids = [...new Set(rows.map((p) => p.campaignId))];
  const found = await Promise.all(
    ids.map((id) =>
      apiFetch<{ payouts?: PayoutRow[] }>(`/v1/settlement/by-campaign/${id}`)
        .then((res) => (res.ok ? (res.data.payouts ?? []) : []))
        .catch(() => [])
    )
  );
  const byId = new Map(found.flat().map((p) => [p.id, p]));
  return rows.map((p) => ({
    ...p,
    stillOwedOre: byId.get(p.id)?.stillOwedOre ?? 0,
    paidTooMuchOre: byId.get(p.id)?.paidTooMuchOre ?? 0,
  }));
}

function payoutVariant(status: string): "success" | "warning" | "secondary" {
  if (status === "PAID") return "success";
  return status === "INVOICED" ? "warning" : "secondary";
}

const endedEarly = (camp: { phase: CampaignPhase; endDate: string }) =>
  (camp.phase === "ENDED" || camp.phase === "SETTLED") &&
  camp.endDate > new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });

function phaseVariant(phase: CampaignPhase): "default" | "secondary" | "success" | "warning" {
  switch (phase) {
    case "SETTLED":
      return "success";
    case "ENDED":
    case "PAST_END":
      return "warning";
    case "ONGOING":
      return "default";
    default:
      return "secondary";
  }
}

export default function SettlementPage() {
  const { locale } = useLocale();
  const t = fundraisingPages.settlement[locale];
  const c = fundraisingPages.common[locale];
  const x = associationFinance.settlement[locale];
  const phases = associationFinance.phases[locale];
  const payoutLabels = fundraisingPages.payoutStatus[locale] as Record<string, string>;

  const { toast } = useToast();
  // Kampanjernas läge och summor kommer från samma källa som översikten,
  // och summorna är de avräkningen ger.
  const [overview, setOverview] = useState<AssociationOverview | null>(null);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  // Skilt från en tom lista: utbetalningarna kan finnas fast de inte gick att hämta.
  const [payoutsFailed, setPayoutsFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [next, payRes] = await Promise.all([
        fetchAssociationOverview(),
        apiFetch<{ payouts?: PayoutRow[] }>("/v1/payouts/mine").catch(() => null),
      ]);
      if (next) {
        setOverview(next);
        setError(null);
      } else {
        setError(t.loadFailed);
      }
      setPayoutsFailed(!payRes?.ok);
      if (payRes?.ok) setPayouts(await withDifferences(payRes.data.payouts ?? []));
    } catch {
      setError(c.networkError);
    } finally {
      setLoading(false);
    }
  }, [c.networkError, t.loadFailed]);

  useEffect(() => {
    void load();
  }, [load]);

  async function endCampaign(campaignId: string, name: string) {
    if (!window.confirm(tFill(t.confirmEnd, { name }))) return;
    setActingId(campaignId);
    try {
      const res = await apiFetch<{ error?: string; status?: string }>(
        `/v1/association/campaigns/${campaignId}/end`,
        { method: "POST", body: {} }
      );
      if (!res.ok) {
        toast(res.data?.error || t.endFailed, "error");
        return;
      }
      toast(t.endedToast, "success");
      await load();
    } finally {
      setActingId(null);
    }
  }

  async function generateSettlement(campaignId: string) {
    if (!window.confirm(t.confirmGenerate)) return;
    setActingId(campaignId);
    try {
      const res = await apiFetch<{
        error?: string;
        settlements?: Array<{ unverifiedManualOre?: number; unverifiedManualCount?: number }>;
      }>(`/v1/settlement/generate/${campaignId}`, { method: "POST", body: {} });
      if (!res.ok) {
        toast(res.data?.error || t.generateFailed, "error");
        return;
      }
      // Obekräftade manuella ordrar räknas inte in i utbetalningen. Säg det
      // här, annars ser avräkningen bara lägre ut än vad lagen räknat med.
      const unverified = (res.data?.settlements ?? []).reduce(
        (acc, s) => ({
          ore: acc.ore + (s.unverifiedManualOre ?? 0),
          count: acc.count + (s.unverifiedManualCount ?? 0),
        }),
        { ore: 0, count: 0 }
      );
      if (unverified.count > 0) {
        toast(
          tFill(t.generateOkUnverified, {
            count: unverified.count,
            amount: formatKrExact(unverified.ore, locale),
          }),
          "success"
        );
      } else {
        toast(t.generateOk, "success");
      }
      await load();
    } finally {
      setActingId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20">
        <p className="text-sm text-destructive">{error ?? t.loadFailed}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {c.retry}
        </Button>
      </div>
    );
  }

  // Utkast har inget att avräkna än.
  const campaigns = overview.campaigns.filter((camp) => camp.status !== "DRAFT");
  const campaign = currentCampaign(overview);
  const shown = campaign && campaign.status !== "DRAFT" ? campaign : null;
  const teams = teamsInCampaign(overview, shown?.id);
  const teamName = new Map(overview.teams.map((team) => [team.id, team.name]));
  const { orgNumberMissing, payoutDetailsMissing } = overview.organization;

  return (
    <div className="page-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <p className="text-sm text-muted-foreground">{t.subtitle}</p>
      </div>

      {orgNumberMissing && (
        <Card className="border-warning-edge bg-warning-surface/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning-strong" />
              <div>
                <p className="font-semibold text-warning-strong">{t.missingOrgTitle}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t.missingOrgBody}</p>
              </div>
            </div>
            <Button size="sm" asChild>
              <LocaleLink href="/installningar">
                {t.fillNow}
                <ArrowRight className="ml-2 h-4 w-4" />
              </LocaleLink>
            </Button>
          </CardContent>
        </Card>
      )}

      {payoutDetailsMissing && (
        <Card className="border-warning-edge bg-warning-surface/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning-strong" />
              <div>
                <p className="font-semibold text-warning-strong">{x.bankMissingTitle}</p>
                <p className="mt-1 text-pretty text-sm text-muted-foreground">
                  {x.bankMissingBody}
                </p>
              </div>
            </div>
            <Button size="sm" asChild>
              <LocaleLink href="/installningar#utbetalning">
                {x.bankCta}
                <ArrowRight className="ml-2 h-4 w-4" />
              </LocaleLink>
            </Button>
          </CardContent>
        </Card>
      )}

      {shown && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {tFill(x.forCampaign, { name: shown.name })}
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <div className="mb-1 flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-brand-500" />
                  <p className="text-sm text-muted-foreground">{c.totalSales}</p>
                </div>
                <p className="text-2xl font-bold">{formatKrExact(shown.totals.salesOre, locale)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-sm text-muted-foreground">{t.clubEarned}</p>
                <p className="text-2xl font-bold text-success">
                  {formatKrExact(shown.totals.clubShareOre, locale)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {tFill(c.percentMargin, { n: LOCKED_MARGIN_PERCENT })}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-sm text-muted-foreground">{t.rootsShare}</p>
                <p className="text-2xl font-bold">
                  {formatKrExact(shown.totals.rootsShareOre, locale)}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.campaigns}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {campaigns.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t.noCampaignYet}{" "}
              <LocaleLink href="/forening" className="underline underline-offset-4">
                {t.startFirstCampaign}
              </LocaleLink>
              .
            </p>
          ) : (
            campaigns.map((camp) => {
              const busy = actingId === camp.id;
              return (
                <div
                  key={camp.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{camp.name}</p>
                      <Badge variant={phaseVariant(camp.phase)}>{phases[camp.phase]}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {/* Avslutad i förtid: det planerade slutdatumet gäller inte längre. */}
                      {!endedEarly(camp) && (
                        <>
                          {tFill(t.endDateLabel, {
                            date:
                              locale === "en"
                                ? new Date(`${camp.endDate}T12:00:00`).toLocaleDateString("en-GB", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : camp.endDate,
                          })}{" "}
                          ·{" "}
                        </>
                      )}
                      {tFill(x.campaignSums, {
                        sales: formatKrExact(camp.totals.salesOre, locale),
                        share: formatKrExact(camp.totals.clubShareOre, locale),
                      })}
                    </p>
                    {camp.phase === "PAST_END" && (
                      <p className="mt-1 text-pretty text-xs text-warning-strong">
                        {camp.allowSalesOutsidePeriod === false ? x.pastEndHint : x.pastEndOpenHint}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {camp.status === "ACTIVE" && (
                      <Button
                        type="button"
                        size="sm"
                        variant={camp.phase === "PAST_END" ? "default" : "outline"}
                        disabled={busy}
                        onClick={() => void endCampaign(camp.id, camp.name)}
                      >
                        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {t.endCampaign}
                      </Button>
                    )}
                    {camp.status === "ENDED" && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => void generateSettlement(camp.id)}
                      >
                        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {t.generateSettlement}
                      </Button>
                    )}
                    {(camp.status === "ENDED" || camp.status === "SETTLED") && (
                      <Button type="button" size="sm" variant="outline" asChild>
                        <LocaleLink href={`/forening/avrakning/nota/${camp.id}`}>
                          <FileText className="mr-2 h-4 w-4" />
                          {camp.status === "SETTLED" ? x.statement : x.statementPreliminary}
                        </LocaleLink>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CreditCard className="h-4 w-4" />
            {t.payouts}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {payoutsFailed ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-destructive" role="alert">
                {x.payoutsFailed}
              </p>
              <Button size="sm" variant="outline" onClick={() => void load()}>
                {c.retry}
              </Button>
            </div>
          ) : payouts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
              {t.payoutsEmpty}
            </p>
          ) : (
            <div className="space-y-3">
              {payouts.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {[p.campaignName || c.campaignFallback, teamName.get(p.teamId)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {tFill(t.yourShare, { amount: formatKrExact(p.teamShareOre, locale) })}
                      {p.paymentReference ? ` · ${tFill(t.ref, { ref: p.paymentReference })}` : ""}
                    </p>
                    {(() => {
                      const diff = payoutDifference(p);
                      return diff ? (
                        <p className="mt-1 text-pretty text-xs font-medium text-warning-strong">
                          {tFill(diff.kind === "owed" ? x.stillOwed : x.paidTooMuch, {
                            amount: formatKrExact(diff.ore, locale),
                          })}
                        </p>
                      ) : null;
                    })()}
                  </div>
                  <Badge variant={payoutVariant(p.status)}>
                    {payoutLabels[p.status] ?? p.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {shown && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{x.perTeam}</CardTitle>
          </CardHeader>
          <CardContent>
            {teams.length === 0 ? (
              <p className="text-sm text-muted-foreground">{c.noTeamsYet}</p>
            ) : (
              <div className="space-y-3">
                {teams.map((team) => (
                  <div
                    key={team.id}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium [overflow-wrap:anywhere]">{team.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {pluralSv(team.orderCount, c.orderSingular, c.orderPlural)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold">{formatKrExact(team.salesOre, locale)}</p>
                      <p className="text-xs text-success">
                        +{formatKrExact(team.clubShareOre, locale)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
