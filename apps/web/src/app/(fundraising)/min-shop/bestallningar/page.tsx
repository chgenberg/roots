"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { LocaleLink } from "@/components/locale-link";
import { formatKr } from "@/lib/format";

/**
 * Seller order history — Sprint E10.
 *
 * /min-shop already shows a "Senaste beställningar" card with the 5–10
 * most recent. This page is the full archive with status + date-range
 * filters and CSV export so a seller can audit themselves.
 *
 * Data source: GET /v1/dashboard/seller (the existing seller dashboard
 * endpoint already returns ALL orders for the logged-in seller — see
 * apps/api/src/routes/dashboard.ts → orders array).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/load-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  ShoppingBag,
  Loader2,
  ArrowLeft,
  Download,
  Filter,
  ChevronRight,
  Clock,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { countsAsRevenue } from "@roots/contracts";
import type { SellerDashboard as SellerDashboardData } from "@/types/fundraising";
import { getBrowserApiBase } from "@/lib/api-base";
import { rootsFetch } from "@/lib/api";
import { OrderDetailDialog } from "@/components/order-detail-dialog";
import { orderStatusColor, orderStatusLabel } from "@/lib/order-status";
import { downloadCustomerOrdersCsv } from "@/lib/orders-csv";
import { OrderAmount } from "@/components/order-amount";
import { ShowMore } from "@/components/show-more";
import { PAGE_SIZE, stockholmDay } from "@/lib/team-view";
import type { Locale } from "@/i18n/config";
import { localeTag } from "@/i18n/config";

const API_URL = getBrowserApiBase();

type SellerOrder = SellerDashboardData["orders"][number];

function formatSek(ore: number, locale: Locale): string {
  return formatKr(ore, locale);
}

function formatDate(iso: string, dateLocale: string): string {
  try {
    return new Date(iso).toLocaleDateString(dateLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function SellerOrdersPage() {
  const { locale, href } = useLocale();
  const t = fundraisingPages.myShopOrders[locale];
  const c = fundraisingPages.common[locale];
  const dateLocale = localeTag(locale);
  const [data, setData] = useState<SellerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter state — kept local so a URL refresh doesn't drag stale
  // filters with it. Date inputs use ISO YYYY-MM-DD which sorts
  // lexically, so we can compare strings directly.
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const { toast } = useToast();
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Order-detail dialog: the shared component owns the fetch — we
  // just track which order to look at.
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);

  function openOrderDetail(orderId: string) {
    setDetailOrderId(orderId);
    setDetailOpen(true);
  }

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await rootsFetch(`${API_URL}/v1/dashboard/seller`);
      if (res.ok) {
        setData(await res.json());
      } else {
        setError(t.loadFailed);
      }
    } catch {
      setError(c.networkErrorShort);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Egen memo: `data?.orders ?? []` gav en ny array-referens per render, vilket
  // invaliderade filter- och sorterings-memona nedan varje gång.
  const orders = useMemo(() => data?.orders ?? [], [data]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (
        statusFilter === "PAID"
          ? !countsAsRevenue(o.status)
          : statusFilter !== "ALL" && o.status !== statusFilter
      ) {
        return false;
      }
      const day = stockholmDay(o.createdAt);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
  }, [orders, statusFilter, fromDate, toDate]);

  const sortedFiltered = useMemo(
    () =>
      [...filtered].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [filtered]
  );

  const totalOre = sortedFiltered
    .filter((o) => countsAsRevenue(o.status))
    .reduce((acc, o) => acc + (o.goodsOre ?? o.totalOre), 0);
  const orderCount = sortedFiltered.length;

  function exportCsv() {
    if (sortedFiltered.length === 0) {
      toast(t.nothingToExport, "error");
      return;
    }
    downloadCustomerOrdersCsv(
      t.csvFilename,
      sortedFiltered.map((o: SellerOrder) => ({
        id: o.id,
        createdAt: o.createdAt,
        customerName: o.customerName || c.unknown,
        status: o.status,
        totalOre: o.totalOre,
        goodsOre: o.goodsOre,
        refundedOre: o.refundedOre,
      })),
      locale
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
      </div>
    );
  }

  if (error) {
    return <LoadError message={error} onRetry={() => void load()} />;
  }

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <LocaleLink
            href="/min-shop"
            className="mb-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.back}
          </LocaleLink>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-muted-foreground">
            {t.subtitle}
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv}>
          <Download className="mr-2 h-4 w-4" />
          {t.export}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">{t.shownOrders}</p>
            <p className="mt-1 text-2xl font-bold">{orderCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">
              {t.paidInSelection}
            </p>
            <p className="mt-1 text-2xl font-bold">{formatSek(totalOre, locale)}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-medium">
            <Filter className="h-4 w-4 text-brand-500" />
            {t.filters}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="statusFilter">{t.status}</Label>
              <select
                id="statusFilter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="ALL">{t.allStatuses}</option>
                <option value="PAID">{fundraisingPages.orderStatus[locale].PAID}</option>
                {/* Väntande och avbrutna finns bara bland äldre manuella ordrar. */}
                {(["REFUNDED", "PENDING", "CANCELLED"] as const)
                  .filter((s) => orders.some((o) => o.status === s))
                  .map((s) => (
                    <option key={s} value={s}>
                      {orderStatusLabel(s, locale)}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Label htmlFor="fromDate">{t.from}</Label>
              <Input
                id="fromDate"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="toDate">{t.to}</Label>
              <Input
                id="toDate"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
          {(statusFilter !== "ALL" || fromDate || toDate) && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => {
                setStatusFilter("ALL");
                setFromDate("");
                setToDate("");
              }}
            >
              {t.clearFilters}
            </Button>
          )}
        </CardContent>
      </Card>

      {sortedFiltered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12">
            <ShoppingBag className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {orders.length === 0
                ? t.empty
                : t.emptyFiltered}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="divide-y">
              {sortedFiltered.slice(0, limit).map((o) => {
                const statusClass = orderStatusColor(o.status);
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => openOrderDetail(o.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-brand-50/50 focus-visible:outline-none focus-visible:bg-brand-50"
                    aria-label={tFill(c.viewOrderDetails, {
                      name: o.customerName || c.unknownCustomer,
                    })}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="break-words text-sm font-medium">
                        {o.customerName || c.unknownCustomer}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(o.createdAt, dateLocale)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={`text-[10px] uppercase tracking-wide ${statusClass}`}
                      >
                        {orderStatusLabel(o.status, locale)}
                      </Badge>
                      {/* En egen registrerad order syns i statistiken men
                          betalas inte ut förrän lagledaren bekräftat den.
                          Säljaren behöver veta det innan avräkningen. */}
                      {o.isManual && countsAsRevenue(o.status) && !o.verifiedAt && (
                        <Badge
                          variant="outline"
                          className="border-warning-edge bg-warning-surface text-[10px] text-warning-strong"
                        >
                          <Clock className="mr-1 h-3 w-3" />
                          {t.awaitingLeader}
                        </Badge>
                      )}
                    </div>
                    <OrderAmount order={o} />
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
            <div className="pb-3 empty:hidden">
              <ShowMore
                hidden={sortedFiltered.length - limit}
                onClick={() => setLimit((n) => n + PAGE_SIZE)}
              />
            </div>
          </CardContent>
        </Card>
      )}

      <OrderDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        orderId={detailOrderId}
        // En avbokning ändrar både status och de summor sidan visar, så
        // underlaget hämtas om istället för att lappas lokalt.
        onStatusChange={() => void load()}
      />
    </div>
  );
}
