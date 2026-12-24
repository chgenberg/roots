"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { milestoneLabel, milestoneRemaining } from "@/i18n/milestones";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { absoluteLocaleUrl } from "@/i18n/paths";
import { LocaleLink } from "@/components/locale-link";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ShoppingBag,
  Share2,
  Copy,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Award,
  Star,
  TrendingUp,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { GradeBadge, GradeProgress } from "@/components/seller-grade";
import { OrderDetailDialog } from "@/components/order-detail-dialog";
import { MiniTrendCard } from "@/components/charts/mini-trend-card";
import { ShareTemplates } from "@/components/share-templates";
import { SalesStatusNotice, salesOpen } from "@/components/sales-status-notice";
import { SellerGuardianNotice } from "@/components/seller-guardian-notice";
import { OrderAmount } from "@/components/order-amount";
import type {
  SellerDashboard as SellerDashboardData,
  Milestone,
  SellerGuardianApproval,
} from "@/types/fundraising";
import QRCode from "qrcode";

import { getBrowserApiBase } from "@/lib/api-base";
import { rootsFetch } from "@/lib/api";
import { formatKr, formatKrValue, formatPercent } from "@/lib/format";
import { orderStatusColor, orderStatusLabel } from "@/lib/order-status";
import { getPublicSiteUrl } from "@/lib/site-url";
import { LOCKED_MARGIN_PERCENT, publicSellerName } from "@roots/contracts";

const API_URL = getBrowserApiBase();

export default function SellerDashboard() {
  const { locale, href } = useLocale();
  const t = fundraisingPages.myShop[locale];
  const c = fundraisingPages.common[locale];
  const dateLocale = appCommon[locale].dateLocale;

  const [data, setData] = useState<SellerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [guardian, setGuardian] = useState<SellerGuardianApproval | null>(null);
  // Godkänt eller inte aktuellt ändras inte tillbaka, så läget hämtas bara
  // om medan det väntar.
  const guardianSettled = useRef(false);
  const { toast } = useToast();

  // Kommer säljaren direkt från registreringen visas en välkomstrad i
  // dela-rutan. Parametern tas bort så att en omladdning inte visar den igen.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("valkommen") !== "1") return;
    setWelcome(true);
    url.searchParams.delete("valkommen");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const load = useCallback(async (silent = false) => {
    try {
      const [res, guardianRes] = await Promise.all([
        rootsFetch(`${API_URL}/v1/dashboard/seller`),
        guardianSettled.current
          ? null
          : rootsFetch(`${API_URL}/v1/dashboard/seller/guardian-approval`).catch(
              () => null
            ),
      ]);
      if (guardianRes?.ok) {
        const g = (await guardianRes.json()) as SellerGuardianApproval;
        setGuardian(g);
        guardianSettled.current = g.status !== "PENDING";
      } else if (guardianRes && guardianRes.status < 500) {
        guardianSettled.current = true;
      }
      if (res.ok) {
        const d = await res.json();
        setData(d);

        if (d.seller?.shopSlug) {
          const url = absoluteLocaleUrl(
            getPublicSiteUrl(),
            `/shop/${d.seller.shopSlug}`,
            locale
          );
          const dataUrl = await QRCode.toDataURL(url, {
            width: 200,
            margin: 2,
            color: { dark: "#1C1410", light: "#FFFFFF" },
          });
          setQrDataUrl(dataUrl);
        }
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
    // Live-uppdatering: poll:a säljardata var 20:e sekund så nya ordrar
    // dyker upp utan att säljaren behöver ladda om sidan.
    const id = setInterval(() => load(true), 20000);
    return () => clearInterval(id);
  }, [load]);

  async function copyLink() {
    if (!data?.seller?.shopSlug) return;
    try {
      await navigator.clipboard.writeText(
        absoluteLocaleUrl(getPublicSiteUrl(), `/shop/${data.seller.shopSlug}`, locale)
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(c.copyLinkFailed, "error");
    }
  }

  async function share() {
    if (!data?.seller?.shopSlug) return;
    const url = absoluteLocaleUrl(
      getPublicSiteUrl(),
      `/shop/${data.seller.shopSlug}`,
      locale
    );
    if (!navigator.share) {
      copyLink();
      return;
    }
    try {
      await navigator.share({
        title: tFill(t.shareTitle, { name: publicSellerName(data.seller.displayName) }),
        text: data.campaign?.story || t.shareText,
        url,
      });
    } catch (err) {
      // Avbruten delning är ett val, inte ett fel.
      if (err instanceof DOMException && err.name === "AbortError") return;
      copyLink();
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

  if (!data?.seller) {
    return (
      <div className="flex flex-col items-center gap-3 py-20">
        <ShoppingBag className="h-10 w-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          {t.noProfile}
        </p>
      </div>
    );
  }

  const shopUrl = absoluteLocaleUrl(
    getPublicSiteUrl(),
    `/shop/${data.seller.shopSlug}`,
    locale
  );
  const totalSales = data.stats?.totalSalesOre || 0;
  const orderCount = data.stats?.orderCount || 0;
  const estimatedEarnings = data.stats?.estimatedEarningsOre || 0;
  const goal = data.seller.individualGoal || 0;
  const progress =
    goal > 0
      ? Math.min(100, Math.round((totalSales / (goal * 100)) * 100))
      : null;
  const milestones = data.milestones;
  // Texterna säljaren delar hamnar ofta öppet på sociala medier. De
  // undertecknas med förnamnet, aldrig med hela namnet.
  const firstName = publicSellerName(data.seller.displayName).split(" ")[0] ?? "";
  const hasMilestones = Boolean(
    milestones && (milestones.achieved?.length > 0 || milestones.next)
  );
  const open = salesOpen(data.salesStatus);
  // Butiken är stängd tills vårdnadshavaren har godkänt: inget att dela än.
  const guardianPending = guardian?.status === "PENDING";
  // Lagledaren har pausat: butiken tar inte emot köp, så inget ska delas.
  const paused = data.seller.status === "INACTIVE";
  // Läget, inte slutdatumet: en kampanj kan få ta emot köp även efter det.
  const salesEnded = data.salesStatus?.state === "ENDED";

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-muted-foreground">
            {data.team?.name}
            {data.campaign ? ` · ${data.campaign.name}` : ""}
          </p>
        </div>
      </div>

      {guardianPending && guardian ? (
        <SellerGuardianNotice
          approval={guardian}
          welcomeTitle={welcome ? tFill(t.welcomeTitle, { firstName }) : null}
          onChanged={() => void load(true)}
        />
      ) : null}

      <SalesStatusNotice status={data.salesStatus} audience="seller" />

      {paused && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100"
        >
          <p className="font-semibold">{t.pausedTitle}</p>
          <p className="mt-1 text-sm">{t.pausedBody}</p>
        </div>
      )}

      {!guardianPending && !paused && !salesEnded && (
        <section className="overflow-hidden rounded-2xl border border-brand-200 bg-brand-50/70 p-6 sm:p-8">
          {welcome ? (
            <div className="mb-5" role="status">
              <p className="text-xl font-bold text-foreground">
                {tFill(t.welcomeTitle, { firstName })}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {open ? t.welcomeBody : t.welcomeBodyNotOpen}
              </p>
            </div>
          ) : null}
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">
            {t.shareShop}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{t.shareHeroHint}</p>
          <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-start">
            {qrDataUrl ? (
              <div className="rounded-2xl border border-brand-100 bg-white p-4">
                {/* QR-koden genereras i klienten som en data-URL. next/image kan
                    inte optimera data-URL:er, så <img> är rätt val här. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt={t.qrAlt} className="h-44 w-44" />
              </div>
            ) : null}
            <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
              <div className="flex gap-2">
                <Input readOnly value={shopUrl} aria-label={t.copyLink} className="text-xs" />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={copyLink}
                  aria-label={t.copyLink}
                >
                  {copied ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button onClick={share}>
                  <Share2 className="mr-2 h-4 w-4" />
                  {t.shareSocial}
                </Button>
                <Button variant="outline" asChild>
                  <a href={shopUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" />
                    {t.openShop}
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Card>
          <CardContent className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{t.sold}</p>
            <p className="mt-1 text-xl font-bold sm:text-2xl">
              {formatKr(totalSales, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{c.orders}</p>
            <p className="mt-1 text-xl font-bold sm:text-2xl">{orderCount}</p>
          </CardContent>
        </Card>
        <Card className="col-span-2 lg:col-span-1">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-brand-400" />
              <p className="text-xs text-muted-foreground sm:text-sm">{t.estimatedEarnings}</p>
            </div>
            <p className="mt-1 text-xl font-bold text-brand-700 sm:text-2xl">
              {formatKr(estimatedEarnings, locale)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {tFill(c.ofSales, { n: LOCKED_MARGIN_PERCENT })}
            </p>
          </CardContent>
        </Card>
      </div>

      {(progress !== null || data.grade || hasMilestones) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Award className="h-4 w-4 text-brand-500" />
              {t.progressTitle}
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
            {progress !== null && (
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium">{t.yourGoal}</p>
                  <p className="text-sm tabular-nums text-muted-foreground">
                    {formatKr(totalSales, locale)} /{" "}
                    {locale === "en"
                      ? `SEK ${goal.toLocaleString(dateLocale)}`
                      : `${goal.toLocaleString(dateLocale)} kr`}
                    <span className="ml-2 font-semibold text-foreground">{formatPercent(progress, locale)}</span>
                  </p>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-brand-100">
                  <div
                    className="club-meter h-full rounded-full transition-all duration-700"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                {progress >= 100 && (
                  <p className="mt-2 text-sm font-medium text-success">
                    {t.goalReached}
                  </p>
                )}
              </div>
            )}

            {data.grade && (
              <div>
                <div className="flex items-center gap-4">
                  <GradeBadge grade={data.grade} size="lg" />
                  <div>
                    <p className="text-sm font-medium">{t.yourLevel}</p>
                    <p className="text-xs text-muted-foreground">{t.levelHint}</p>
                  </div>
                </div>
                <GradeProgress grade={data.grade} className="mt-4" />
              </div>
            )}

            {hasMilestones && (
              <div className="space-y-3">
                {milestones.next && (
                  <div className="flex items-center gap-3 rounded-lg bg-brand-50 p-3">
                    <Star className="h-5 w-5 shrink-0 text-brand-500" />
                    <div>
                      <p className="text-sm font-medium">
                        {tFill(c.nextMilestone, {
                          label: milestoneLabel(milestones.next.id ?? milestones.next.label, locale),
                        })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {milestoneRemaining(milestones.next.remaining, locale)}
                      </p>
                    </div>
                  </div>
                )}
                {milestones.achieved?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {milestones.achieved.map((m: Milestone) => (
                      <Badge key={m.id} className="bg-brand-100 py-1 text-xs text-brand-700">
                        <Award className="mr-1 h-3 w-3" />
                        {milestoneLabel(m.id, locale, m.label)}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Sprint E12: ready-made share copy. Sellers told us the hardest
          part isn't sharing — it's writing the message. Bara när butiken tar
          emot beställningar. */}
      {open && !guardianPending && !paused && (
        <ShareTemplates
          displayName={firstName}
          shopUrl={shopUrl}
          campaignName={data.campaign?.name ?? c.ourTeam}
          teamName={data.team?.name ?? c.ourTeam}
          initialCount={2}
        />
      )}

      {/* Recent orders */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{c.recentOrders}</CardTitle>
          {/* Sprint E10 — full archive lives on its own page so the
              "min-shop"-dashboard stays focused on the latest activity. */}
          <LocaleLink
            href="/min-shop/bestallningar"
            className="text-xs font-medium text-brand-600 hover:text-brand-800"
          >
            {t.viewAll}
          </LocaleLink>
        </CardHeader>
        <CardContent>
          {!data.orders || data.orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {open && !guardianPending && !paused ? t.noOrdersHint : t.noOrdersYet}
            </p>
          ) : (
            <div className="space-y-2">
              {data.orders?.map((order) => (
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
                    <Badge
                      variant="secondary"
                      className={`text-xs ${orderStatusColor(order.status)}`}
                    >
                      {orderStatusLabel(order.status, locale)}
                    </Badge>
                  </div>
                  <OrderAmount order={order} />
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <MiniTrendCard path="/v1/dashboard/seller/stats" href="/min-shop/statistik" />

      <OrderDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        orderId={detailOrderId}
        // Säljarens egen försäljning och nivå räknas om på servern.
        onStatusChange={() => void load(true)}
      />
    </div>
  );
}
