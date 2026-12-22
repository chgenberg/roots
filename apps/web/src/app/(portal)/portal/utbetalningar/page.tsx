"use client";

/**
 * INTERNAL_ADMIN — utbetalningskö.
 * GET  /v1/payouts
 * GET  /v1/payouts/bank-details               vart pengarna ska
 * PATCH /v1/payouts/:id/status { status: "PAID", paymentReference }
 * GET  /v1/settlement/admin/campaigns         kampanjer som väntar på avslut eller avräkning
 * POST /v1/settlement/admin/campaigns/:id/end
 * POST /v1/settlement/generate/:campaignId
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import { nothingToPay, outstandingDirection } from "@/lib/payout-review";
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  ShieldAlert,
  Banknote,
  CalendarX,
  FileText,
  Landmark,
  AlertTriangle,
} from "lucide-react";
import { LocaleLink } from "@/components/locale-link";
import { OrgFinanceDialog } from "@/components/org-finance-dialog";
import type { PayoutDetails } from "@/components/association-payout-details-card";
import { formatKrExact } from "@/lib/association-overview";
import { useLocale } from "@/i18n/locale-context";
import { portalPages, portalShared } from "@/i18n/dictionaries/portal-pages";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";

type BankStatus = { state: "MISSING" | "NEW" | "CHANGED" | "OK"; updatedAt: string | null };

/** Föreningens bankuppgifter för utbetalningen. `details` är null för demokontot. */
type OrgBank = { orgId: string; status: BankStatus; details: PayoutDetails | null };

/** En kampanj där föreningen inte avslutat eller inte startat avräkningen. */
type WaitingCampaign = {
  id: string;
  name: string;
  status: "ACTIVE" | "ENDED";
  endDate: string;
  orgId: string;
  orgName: string;
  totalSalesOre: number;
  teamShareOre: number;
  orderCount: number;
  payoutDetails: BankStatus;
};

type Payout = {
  id: string;
  campaignId: string;
  campaignName: string | null;
  orgId: string;
  orgName: string | null;
  teamId: string;
  teamName?: string | null;
  totalSalesOre: number;
  teamShareOre: number;
  rootsShareOre: number;
  status: "PENDING" | "INVOICED" | "PAID";
  fortnoxInvoiceId: string | null;
  paidAt: string | null;
  paymentReference: string | null;
  /** Satt när en order återbetalats efter att utbetalningen låsts. */
  reviewRequiredAt: string | null;
  reviewResolvedAt: string | null;
  reviewNote: string | null;
  /** Vad som hade varit rätt belopp i dag. Bara på flaggade utbetalningar. */
  review: {
    /** Flaggan väntar på att någon reglerar och kvitterar. */
    needsReview: boolean;
    correctTeamShareOre: number;
    correctTotalSalesOre: number;
    /** Det utbetalda beloppet med det som redan reglerats inräknat. */
    settledBaselineOre?: number;
    /** Det som tillkommit sedan senaste kvitteringen: för mycket utbetalt, eller kvar att få. */
    outstandingOre: number;
    outstandingUnderpaidOre?: number;
    /** Det som redan kvitterats. */
    settledOre: number;
  } | null;
  createdAt: string;
};

export default function UtbetalningarPage() {
  const { locale } = useLocale();
  const t = portalPages.utbetalningar[locale];
  const a = associationFinance.payoutsAdmin[locale];
  const methods = associationFinance.payoutMethods[locale];
  const shared = portalShared[locale];
  const payoutLabels = shared.payoutStatus;
  const { toast } = useToast();
  const [payouts, setPayouts] = useState<Payout[]>([]);
  /** Alla utbetalda, även de som inte ryms i listan. */
  const [paidTotal, setPaidTotal] = useState(0);
  const [bank, setBank] = useState<Record<string, OrgBank>>({});
  const [bankRedacted, setBankRedacted] = useState(false);
  // Gick bankuppgifterna inte att hämta får det inte se ut som att de saknas.
  const [bankFailed, setBankFailed] = useState(false);
  const [campaigns, setCampaigns] = useState<WaitingCampaign[]>([]);
  /** Demokontot får bara antalet kampanjer som väntar. */
  const [campaignsRedactedCount, setCampaignsRedactedCount] = useState(0);
  const [campaignsFailed, setCampaignsFailed] = useState(false);
  const [editingOrg, setEditingOrg] = useState<{ id: string; name: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  /** Sådant som måste läsas innan någon trycker igen. Ligger kvar tills nästa försök. */
  const [warning, setWarning] = useState<string | null>(null);
  const warningRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (warning) warningRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [warning]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, bankRes, campaignRes] = await Promise.all([
        apiFetch<{ payouts?: Payout[]; paidTotal?: number; error?: string }>("/v1/payouts"),
        apiFetch<{ organizations?: OrgBank[]; redacted?: boolean }>("/v1/payouts/bank-details"),
        apiFetch<{ campaigns?: WaitingCampaign[]; redacted?: boolean; count?: number }>(
          "/v1/settlement/admin/campaigns"
        ),
      ]);
      setBankFailed(!bankRes.ok);
      if (bankRes.ok) {
        setBank(Object.fromEntries((bankRes.data.organizations ?? []).map((o) => [o.orgId, o])));
        setBankRedacted(Boolean(bankRes.data.redacted));
      }
      setCampaignsFailed(!campaignRes.ok);
      if (campaignRes.ok) {
        setCampaigns(campaignRes.data.campaigns ?? []);
        setCampaignsRedactedCount(
          campaignRes.data.redacted ? (campaignRes.data.count ?? 0) : 0
        );
      }
      if (!res.ok) {
        setError(
          res.status === 403
            ? shared.permissionDenied
            : res.data?.error || t.loadError
        );
        setPayouts([]);
        return;
      }
      setPayouts(res.data.payouts ?? []);
      setPaidTotal(res.data.paidTotal ?? 0);
    } catch {
      setError(shared.networkServer);
    } finally {
      setLoading(false);
    }
  }, [shared.networkServer, shared.permissionDenied, t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Inget svar betyder inte att inget hände: säg det, och visa läget som det är nu. */
  async function noAnswer() {
    setWarning(t.noAnswer);
    await load();
  }

  async function resolveReview(id: string, expectedCorrectTeamShareOre?: number) {
    const note = (reviewNotes[id] || "").trim();
    if (note.length < 3) return;
    setActingId(id);
    setWarning(null);
    try {
      const res = await apiFetch<{ error?: string; ok?: boolean }>(
        `/v1/payouts/${id}/review/resolve`,
        // Beloppet som stod på skärmen följer med. Har en ny återbetalning
        // kommit sedan dess gäller kvitteringen inte den.
        { method: "POST", body: { note, expectedCorrectTeamShareOre, locale } }
      );
      if (!res.ok) {
        // Proxyn gav upp: servern kan ändå ha hunnit spara.
        if (res.status === 502 || res.status === 504) return await noAnswer();
        toast(res.data?.error || t.reviewResolveFail, "error");
        if (res.status === 409) await load();
        return;
      }
      setReviewNotes((prev) => ({ ...prev, [id]: "" }));
      toast(t.reviewResolveOk, "success");
      await load();
    } catch {
      await noAnswer();
    } finally {
      setActingId(null);
    }
  }

  async function markPaid(payout: Payout) {
    const { id, teamShareOre: expectedTeamShareOre } = payout;
    const paymentReference = (refs[id] || "").trim();
    if (!paymentReference) {
      toast(t.refRequired, "error");
      return;
    }
    setActingId(id);
    setWarning(null);
    try {
      const res = await apiFetch<{
        error?: string;
        ok?: boolean;
        alreadyPaid?: boolean;
        paidAt?: string | null;
        paymentReference?: string | null;
      }>(
        `/v1/payouts/${id}/status`,
        {
          method: "PATCH",
          // Beloppet som stod på skärmen följer med. Har en återbetalning
          // räknat om utbetalningen sedan dess säger servern ifrån.
          body: { status: "PAID", paymentReference, expectedTeamShareOre },
        }
      );
      if (res.status === 409) {
        toast(res.data?.error || t.amountChanged, "error");
        await load();
        return;
      }
      if (!res.ok) {
        // Proxyn gav upp: servern kan ändå ha hunnit spara.
        if (res.status === 502 || res.status === 504) return await noAnswer();
        toast(res.data?.error || t.markFail, "error");
        return;
      }
      if (res.data?.alreadyPaid) {
        setWarning(
          tFill(t.alreadyPaid, {
            club: payout.orgName || t.unknownClub,
            team: payout.teamName || payout.campaignName || t.campaign,
            amount: formatKrExact(payout.teamShareOre, locale),
            date: res.data.paidAt ? moment(res.data.paidAt) : "–",
            reference: res.data.paymentReference || "–",
          })
        );
        await load();
        return;
      }
      toast(t.markOk, "success");
      await load();
    } catch {
      await noAnswer();
    } finally {
      setActingId(null);
    }
  }

  /** Avslutar en kampanj i föreningens ställe. Avräkningen startas för sig. */
  async function endCampaign(campaign: WaitingCampaign) {
    if (!window.confirm(tFill(a.confirmEnd, { campaign: campaign.name, club: campaign.orgName }))) {
      return;
    }
    setActingId(campaign.id);
    setWarning(null);
    try {
      const res = await apiFetch<{ error?: string }>(
        `/v1/settlement/admin/campaigns/${campaign.id}/end`,
        { method: "POST", body: { locale } }
      );
      if (!res.ok) {
        // Proxyn gav upp: servern kan ändå ha hunnit spara.
        if (res.status === 502 || res.status === 504) return await noAnswer();
        toast(res.data?.error || a.endFail, "error");
        return;
      }
      toast(a.endOk, "success");
      await load();
    } catch {
      await noAnswer();
    } finally {
      setActingId(null);
    }
  }

  /** Startar avräkningen. Utbetalningen skapas som väntande; ingenting betalas. */
  async function startSettlement(campaign: WaitingCampaign) {
    if (
      !window.confirm(tFill(a.confirmSettle, { campaign: campaign.name, club: campaign.orgName }))
    ) {
      return;
    }
    setActingId(campaign.id);
    setWarning(null);
    try {
      const res = await apiFetch<{ error?: string }>(
        `/v1/settlement/generate/${campaign.id}`,
        { method: "POST", body: { locale } }
      );
      if (!res.ok) {
        // Proxyn gav upp: servern kan ändå ha hunnit spara.
        if (res.status === 502 || res.status === 504) return await noAnswer();
        toast(res.data?.error || a.settleFail, "error");
        return;
      }
      toast(a.settleOk, "success");
      await load();
    } catch {
      await noAnswer();
    } finally {
      setActingId(null);
    }
  }

  /** Frågan före "Markera utbetald" säger allt som ska stämma med banken. */
  function confirmPaidText(p: Payout): string {
    const details = bank[p.orgId]?.details;
    return [
      t.confirmPaid,
      "",
      `${t.confirmClub}: ${p.orgName || t.unknownClub}`,
      p.teamName ? `${t.confirmTeam}: ${p.teamName}` : null,
      `${t.campaign}: ${p.campaignName || "–"}`,
      `${t.confirmAmount}: ${formatKrExact(p.teamShareOre, locale)}`,
      details ? `${methods[details.method]}: ${details.formatted}` : null,
      `${t.paymentRef}: ${(refs[p.id] || "").trim()}`,
      "",
      t.confirmFinal,
    ]
      .filter((line) => line !== null)
      .join("\n");
  }

  const open = payouts.filter((p) => p.status !== "PAID" && !nothingToPay(p));
  const nothingDue = payouts.filter(nothingToPay);
  const paid = payouts.filter((p) => p.status === "PAID");
  const moment = (iso: string) =>
    new Date(iso).toLocaleString(locale === "en" ? "en-GB" : "sv-SE", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          {shared.refresh}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {warning && (
        <div
          ref={warningRef}
          role="alert"
          className="flex scroll-mt-24 items-start gap-2 rounded-lg border border-warning-edge bg-warning-surface/40 p-4 text-sm text-warning-strong"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="text-pretty">{warning}</p>
        </div>
      )}

      {loading && !payouts.length ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          {t.loading}
        </div>
      ) : null}

      {campaignsFailed && !loading ? (
        <p className="text-sm text-destructive" role="alert">
          {a.campaignsLoadFail}
        </p>
      ) : null}

      {campaignsRedactedCount > 0 && (
        <p className="text-pretty text-sm text-muted-foreground">
          {tFill(t.campaignsRedacted, { count: campaignsRedactedCount })}
        </p>
      )}

      {campaigns.length > 0 && (
        <section id="kampanjer" className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {tFill(a.campaignsTitle, { count: campaigns.length })}
            </h2>
            <p className="mt-1 text-pretty text-sm text-muted-foreground">{a.campaignsHint}</p>
          </div>
          {campaigns.map((campaign) => {
            const busy = actingId === campaign.id;
            return (
              <Card key={campaign.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50">
                      <CalendarX className="h-5 w-5 text-brand-700" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{campaign.orgName || t.unknownClub}</p>
                        <Badge variant="warning">
                          {campaign.status === "ACTIVE" ? a.statusACTIVE : a.statusENDED}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {campaign.name} · {tFill(a.endDate, { date: day(campaign.endDate) })}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {tFill(a.liveSums, {
                          sales: formatKrExact(campaign.totalSalesOre, locale),
                          share: formatKrExact(campaign.teamShareOre, locale),
                        })}
                      </p>
                      {campaign.payoutDetails.state === "MISSING" && (
                        <p className="mt-1 flex items-start gap-1.5 text-pretty text-xs text-warning-strong">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          {a.bankHiddenMissing}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {campaign.status === "ENDED" && (
                      <Button type="button" size="sm" variant="outline" asChild>
                        <LocaleLink href={`/portal/utbetalningar/nota/${campaign.id}`}>
                          <FileText className="mr-2 h-4 w-4" />
                          {a.statement}
                        </LocaleLink>
                      </Button>
                    )}
                    {campaign.status === "ACTIVE" ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => void endCampaign(campaign)}
                      >
                        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {a.endCampaign}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => void startSettlement(campaign)}
                      >
                        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {a.startSettlement}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}

      {!loading && !error && payouts.length === 0 && campaigns.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <CheckCircle2 className="h-8 w-8 text-brand-500" />
            <div>
              <p className="font-medium">{t.emptyTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t.emptyBody}</p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {open.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {tFill(t.toPay, { count: open.length })}
          </h2>
          {open.map((p) => {
            const busy = actingId === p.id;
            // Utan bankuppgifter finns inget konto att ha betalat till. Servern
            // säger samma sak; här syns det innan någon trycker.
            const bankBlock = bankFailed
              ? t.markPaidBankUnknown
              : !bankRedacted && (bank[p.orgId]?.status.state ?? "MISSING") === "MISSING"
                ? t.markPaidNoBank
                : null;
            return (
              <Card key={p.id}>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50">
                        <Banknote className="h-5 w-5 text-brand-700" />
                      </div>
                      <div>
                        <p className="font-semibold">
                          {p.orgName || t.unknownClub}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {[p.campaignName || t.campaign, p.teamName].filter(Boolean).join(" · ")}
                        </p>
                        {/* Beloppet med ören: det är det som ska föras över. */}
                        <p className="mt-1 text-sm text-muted-foreground">
                          {a.amountToPay}{" "}
                          <strong className="text-base text-foreground tabular-nums">
                            {formatKrExact(p.teamShareOre, locale)}
                          </strong>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {tFill(t.soldTotal, {
                            sales: formatKrExact(p.totalSalesOre, locale),
                            roots: formatKrExact(p.rootsShareOre, locale),
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" size="sm" variant="outline" asChild>
                        <LocaleLink href={`/portal/utbetalningar/nota/${p.campaignId}`}>
                          <FileText className="mr-2 h-4 w-4" />
                          {a.statement}
                        </LocaleLink>
                      </Button>
                      <Badge variant="secondary">
                        {payoutLabels[p.status]}
                      </Badge>
                    </div>
                  </div>

                  <BankBox
                    bank={bank[p.orgId] ?? null}
                    redacted={bankRedacted}
                    failed={bankFailed}
                    onEdit={() => setEditingOrg({ id: p.orgId, name: p.orgName || t.unknownClub })}
                  />

                  <ReviewNotice
                    payout={p}
                    busy={busy}
                    note={reviewNotes[p.id] || ""}
                    onNote={(value) =>
                      setReviewNotes((prev) => ({ ...prev, [p.id]: value }))
                    }
                    onResolve={() => void resolveReview(p.id, p.review?.correctTeamShareOre)}
                  />

                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[220px] flex-1">
                      <Label htmlFor={`ref-${p.id}`}>{t.paymentRef}</Label>
                      <Input
                        id={`ref-${p.id}`}
                        value={refs[p.id] || ""}
                        onChange={(e) =>
                          setRefs((prev) => ({
                            ...prev,
                            [p.id]: e.target.value,
                          }))
                        }
                        placeholder={t.paymentRefPlaceholder}
                      />
                    </div>
                    <Button
                      type="button"
                      disabled={busy || !!bankBlock || !(refs[p.id] || "").trim()}
                      aria-describedby={bankBlock ? `bank-block-${p.id}` : undefined}
                      onClick={() => {
                        if (!window.confirm(confirmPaidText(p))) return;
                        void markPaid(p);
                      }}
                    >
                      {busy ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                      )}
                      {t.markPaid}
                    </Button>
                  </div>
                  {bankBlock && (
                    <p
                      id={`bank-block-${p.id}`}
                      className="flex items-start gap-2 text-pretty text-sm text-muted-foreground"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      {bankBlock}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {nothingDue.length > 0 && (
        <div className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {tFill(t.nothingToPay, { count: nothingDue.length })}
            </h2>
            <p className="mt-1 text-pretty text-sm text-muted-foreground">{t.nothingToPayHint}</p>
          </div>
          {nothingDue.map((p) => (
            <Card key={p.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">{p.orgName || t.unknownClub}</p>
                  <p className="text-sm text-muted-foreground">
                    {[p.campaignName || t.campaign, p.teamName].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button type="button" size="sm" variant="ghost" asChild>
                  <LocaleLink href={`/portal/utbetalningar/nota/${p.campaignId}`}>
                    <FileText className="mr-2 h-4 w-4" />
                    {a.statement}
                  </LocaleLink>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {paid.length > 0 && (
        <div className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {tFill(t.paidSection, { count: Math.max(paidTotal, paid.length) })}
            </h2>
            {paidTotal > paid.length && (
              <p className="mt-1 text-sm text-muted-foreground">
                {tFill(t.paidShown, { shown: paid.length, total: paidTotal })}
              </p>
            )}
          </div>
          {paid.map((p) => {
            const needsReview = p.review?.needsReview === true;
            return (
              <Card key={p.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{p.orgName}</p>
                      <p className="text-sm text-muted-foreground">
                        {[p.campaignName, p.teamName].filter(Boolean).join(" · ")} ·{" "}
                        {formatKrExact(p.teamShareOre, locale)}
                        {p.paymentReference ? ` · ${p.paymentReference}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" size="sm" variant="ghost" asChild>
                        <LocaleLink href={`/portal/utbetalningar/nota/${p.campaignId}`}>
                          <FileText className="mr-2 h-4 w-4" />
                          {a.statement}
                        </LocaleLink>
                      </Button>
                      {needsReview && (
                        <Badge variant="destructive">{t.reviewBadge}</Badge>
                      )}
                      <Badge variant="success">{t.paidBadge}</Badge>
                    </div>
                  </div>
                  <ReviewNotice
                    payout={p}
                    busy={actingId === p.id}
                    note={reviewNotes[p.id] || ""}
                    onNote={(value) =>
                      setReviewNotes((prev) => ({ ...prev, [p.id]: value }))
                    }
                    onResolve={() => void resolveReview(p.id, p.review?.correctTeamShareOre)}
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <OrgFinanceDialog
        orgId={editingOrg?.id ?? null}
        orgName={editingOrg?.name ?? ""}
        onOpenChange={(isOpen) => {
          if (!isOpen) setEditingOrg(null);
        }}
        onSaved={() => void load()}
      />
    </div>
  );
}

/**
 * Vart utbetalningen ska: föreningens bankuppgifter, med en varning när de
 * saknas eller har lagts in eller ändrats de senaste 14 dagarna. Ett nytt
 * eller ändrat konto strax före en utbetalning är skäl att ringa föreningen.
 */
function BankBox({
  bank,
  redacted,
  failed,
  onEdit,
}: {
  bank: OrgBank | null;
  redacted: boolean;
  /** Hämtningen misslyckades: läget är okänt, inte "saknas". */
  failed: boolean;
  onEdit: () => void;
}) {
  const { locale } = useLocale();
  const a = associationFinance.payoutsAdmin[locale];
  const t = portalPages.utbetalningar[locale];
  const methods = associationFinance.payoutMethods[locale];
  const state = bank?.status.state ?? "MISSING";
  const date = bank?.status.updatedAt
    ? new Date(bank.status.updatedAt).toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE")
    : "";
  const warning = failed
    ? t.bankLoadFailed
    : state === "MISSING"
      ? a.bankMissing
      : state === "NEW"
        ? tFill(a.bankNew, { date })
        : state === "CHANGED"
          ? tFill(a.bankChanged, { date })
          : null;

  return (
    <div className="space-y-2 rounded-lg border border-border px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Landmark className="h-3.5 w-3.5" />
          {a.payTo}
        </p>
        {!redacted && !failed && (
          <button
            type="button"
            className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
            onClick={onEdit}
          >
            {a.edit}
          </button>
        )}
      </div>
      {bank?.details ? (
        <div>
          <p className="text-sm">
            {methods[bank.details.method]}{" "}
            <span className="font-mono text-base font-semibold tabular-nums">
              {bank.details.formatted}
            </span>
          </p>
          <p className="text-xs text-muted-foreground">
            {tFill(a.holder, { name: bank.details.accountHolder })}
          </p>
        </div>
      ) : redacted && state !== "MISSING" ? (
        <p className="text-pretty text-sm text-muted-foreground">{a.bankHidden}</p>
      ) : null}
      {warning && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-md border border-warning-edge bg-warning-surface/40 px-3 py-2 text-pretty text-sm text-warning-strong"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {warning}
        </p>
      )}
    </div>
  );
}

/**
 * Flaggan på en utbetalning som är fakturerad eller betald, där en order
 * sedan återbetalats. Beloppen på utbetalningen ändras aldrig; här står vad
 * som skiljer, och en människa kvitterar när det är reglerat med föreningen.
 */
function ReviewNotice({
  payout,
  busy,
  note,
  onNote,
  onResolve,
}: {
  payout: Payout;
  busy: boolean;
  note: string;
  onNote: (value: string) => void;
  onResolve: () => void;
}) {
  const { locale } = useLocale();
  const t = portalPages.utbetalningar[locale];
  if (!payout.reviewRequiredAt || !payout.review) return null;
  // En sen betalning gör att föreningen har pengar kvar att få; en
  // återbetalning att den fått för mycket. Det som redan är hanterat är
  // borträknat, så det är det senaste som avgör.
  const { direction, amountOre } = outstandingDirection(payout.review);
  const [title, body, numbers] =
    direction === "under"
      ? [t.reviewLateTitle, t.reviewLateBody, t.reviewLateNumbers]
      : direction === "over"
        ? [t.reviewTitle, t.reviewBody, t.reviewNumbers]
        : [t.reviewBalancedTitle, t.reviewBalancedBody, t.reviewBalancedNumbers];
  const baselineOre = payout.review.settledBaselineOre ?? payout.teamShareOre;

  if (!payout.review.needsReview && payout.reviewResolvedAt) {
    return (
      <p className="text-pretty text-xs text-muted-foreground">
        {tFill(t.reviewResolved, {
          date: new Date(payout.reviewResolvedAt).toLocaleDateString(
            locale === "en" ? "en-GB" : "sv-SE"
          ),
          note: payout.reviewNote || "",
        })}
      </p>
    );
  }

  return (
    <div
      role="alert"
      className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"
    >
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
        <div className="space-y-1">
          <p className="font-semibold">{title}</p>
          <p className="text-pretty text-muted-foreground">{body}</p>
          {/* Med ören: det är de beloppen som ska regleras. */}
          <p className="text-pretty">
            {tFill(t.reviewPaid, { paid: formatKrExact(payout.teamShareOre, locale) })}{" "}
            {payout.review.settledOre > 0
              ? `${tFill(t.reviewSettled, { baseline: formatKrExact(baselineOre, locale) })} `
              : null}
            {tFill(numbers, {
              correct: formatKrExact(payout.review.correctTeamShareOre, locale),
              amount: formatKrExact(amountOre, locale),
            })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <Label htmlFor={`review-${payout.id}`}>{t.reviewNoteLabel}</Label>
          <Input
            id={`review-${payout.id}`}
            value={note}
            maxLength={500}
            onChange={(e) => onNote(e.target.value)}
            placeholder={t.reviewNotePlaceholder}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy || note.trim().length < 3}
          onClick={onResolve}
        >
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="mr-2 h-4 w-4" />
          )}
          {t.reviewResolve}
        </Button>
      </div>
    </div>
  );
}
