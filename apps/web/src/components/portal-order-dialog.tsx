"use client";

/**
 * Portal (B2B) order / invoice detail dialog.
 */

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  Mail,
  Building2,
  Package,
  FileText,
  ExternalLink,
} from "lucide-react";
import { getBrowserApiBase } from "@/lib/api-base";
import { rootsFetch } from "@/lib/api";
import { useLocale } from "@/i18n/locale-context";
import { withCurrency } from "@/lib/format";
import { portalPages, portalShared } from "@/i18n/dictionaries/portal-pages";
import { tFill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import { localeTag } from "@/i18n/config";

const API_URL = getBrowserApiBase();

export interface PortalOrderDetail {
  order: {
    id: string;
    status: "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED";
    invoiceStatus: "NONE" | "PENDING" | "ISSUED" | "PAID" | "CANCELLED";
    fortnoxInvoiceId: string | null;
    totalOre: number;
    idempotencyKey: string | null;
    quoteId: string | null;
    createdAt: string;
    updatedAt: string;
  };
  organization: { id: string; name: string } | null;
  buyer: { id: string; name: string; email: string } | null;
  lines: Array<{
    id: string;
    productId: string;
    productName: string;
    productSku: string | null;
    qty: number;
    unitPriceOre: number;
    lineTotalOre: number;
  }>;
}

const ORDER_STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-warning-surface text-warning-strong border-warning-edge",
  CONFIRMED: "bg-success/15 text-success border-success/40",
  SHIPPED: "bg-success/15 text-success border-success/40",
  DELIVERED: "bg-success/15 text-success border-success/40",
  CANCELLED: "bg-destructive/10 text-destructive border-destructive/30",
};
const INVOICE_STATUS_COLORS: Record<string, string> = {
  NONE: "bg-muted text-muted-foreground border-border",
  PENDING: "bg-warning-surface text-warning-strong border-warning-edge",
  ISSUED: "bg-accent-sky/20 text-foreground border-accent-sky/50",
  PAID: "bg-success/15 text-success border-success/40",
  CANCELLED: "bg-destructive/10 text-destructive border-destructive/30",
};

function formatSek(ore: number, dateLocale: string, locale: Locale): string {
  const amount = (ore / 100).toLocaleString(dateLocale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return withCurrency(amount, locale);
}

function formatDateTime(iso: string, dateLocale: string): string {
  try {
    return new Date(iso).toLocaleString(dateLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string | null;
}

export function PortalOrderDialog({ open, onOpenChange, orderId }: Props) {
  const { locale } = useLocale();
  const t = portalPages.orderDialog[locale];
  const shared = portalShared[locale];
  const orderLabels = shared.orderStatusApi;
  const invoiceLabels = shared.invoiceStatusShort;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<PortalOrderDetail | null>(null);

  useEffect(() => {
    if (!open || !orderId) return;
    let cancelled = false;
    setDetail(null);
    setError(null);
    setLoading(true);
    (async () => {
      try {
        const res = await rootsFetch(`${API_URL}/v1/portal/orders/${orderId}`);
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          if (!cancelled) {
            setError(j?.error ?? t.loadError);
          }
          return;
        }
        const json = (await res.json()) as PortalOrderDetail;
        if (!cancelled) setDetail(json);
      } catch {
        if (!cancelled) setError(t.networkError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, orderId, t.loadError, t.networkError]);

  const subtotalOre = detail
    ? detail.lines.reduce((sum, l) => sum + l.lineTotalOre, 0)
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>
            {detail
              ? tFill(t.orderDesc, {
                  id: detail.order.id.slice(0, 8),
                  date: formatDateTime(detail.order.createdAt, localeTag(locale)),
                })
              : t.loadingDesc}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 pb-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
            </div>
          ) : error ? (
            <p className="py-8 text-center text-sm text-destructive">
              {error}
            </p>
          ) : detail ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={`text-[10px] uppercase tracking-wide ${
                    ORDER_STATUS_COLORS[detail.order.status] ?? ""
                  }`}
                >
                  {orderLabels[detail.order.status] ?? detail.order.status}
                </Badge>
                <Badge
                  variant="outline"
                  className={`text-[10px] uppercase tracking-wide ${
                    INVOICE_STATUS_COLORS[detail.order.invoiceStatus] ?? ""
                  }`}
                >
                  {t.invoicePrefix}{" "}
                  {invoiceLabels[detail.order.invoiceStatus] ??
                    detail.order.invoiceStatus}
                </Badge>
                {detail.order.fortnoxInvoiceId && (
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px]"
                    title={t.fortnoxTitle}
                  >
                    Fortnox #{detail.order.fortnoxInvoiceId}
                  </Badge>
                )}
                {detail.order.quoteId && (
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px]"
                    title={t.quoteTitle}
                  >
                    {tFill(t.quoteLabel, {
                      id: detail.order.quoteId.slice(0, 8),
                    })}
                  </Badge>
                )}
              </div>

              {(detail.organization || detail.buyer) && (
                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t.buyer}
                  </h3>
                  <div className="rounded-lg border bg-brand-50/40 p-4 text-sm">
                    {detail.organization && (
                      <p className="flex items-center gap-2 font-medium">
                        <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                        {detail.organization.name}
                      </p>
                    )}
                    {detail.buyer && (
                      <>
                        <p className="mt-1 text-muted-foreground">
                          {detail.buyer.name}
                        </p>
                        {detail.buyer.email && (
                          <p className="mt-0.5 flex items-center gap-2 text-muted-foreground">
                            <Mail className="h-3.5 w-3.5" />
                            <a
                              href={`mailto:${detail.buyer.email}`}
                              className="hover:underline"
                            >
                              {detail.buyer.email}
                            </a>
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </section>
              )}

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.products}
                </h3>
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium">
                          {t.product}
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          {t.qty}
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          {t.unitPrice}
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          {t.sum}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {detail.lines.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-3 py-4 text-center text-xs text-muted-foreground"
                          >
                            {t.noLines}
                          </td>
                        </tr>
                      ) : (
                        detail.lines.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2">
                              <div className="flex items-start gap-2">
                                <Package className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                <div>
                                  <p className="font-medium">
                                    {l.productName}
                                  </p>
                                  {l.productSku && (
                                    <p className="font-mono text-[10px] text-muted-foreground">
                                      {l.productSku}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {l.qty}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                              {formatSek(l.unitPriceOre, localeTag(locale), locale)}
                            </td>
                            <td className="px-3 py-2 text-right font-medium tabular-nums">
                              {formatSek(l.lineTotalOre, localeTag(locale), locale)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>{t.subtotal}</span>
                    <span className="tabular-nums">
                      {formatSek(subtotalOre, localeTag(locale), locale)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t pt-2 text-base font-semibold">
                    <span>{t.total}</span>
                    <span className="tabular-nums">
                      {formatSek(detail.order.totalOre, localeTag(locale), locale)}
                    </span>
                  </div>
                </div>
              </section>

              {detail.order.fortnoxInvoiceId && (
                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t.accounting}
                  </h3>
                  <div className="flex items-start gap-2 rounded-lg border bg-brand-50/40 p-4 text-sm">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <div>
                      <p>
                        {tFill(t.fortnoxSynced, {
                          id: detail.order.fortnoxInvoiceId,
                        })}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t.fortnoxNote}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              <p className="text-xs text-muted-foreground">
                {tFill(t.created, {
                  date: formatDateTime(detail.order.createdAt, localeTag(locale)),
                })}
                {detail.order.updatedAt !== detail.order.createdAt && (
                  <>
                    {" · "}
                    {tFill(t.updated, {
                      date: formatDateTime(detail.order.updatedAt, localeTag(locale)),
                    })}
                  </>
                )}
              </p>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { ExternalLink };
