"use client";

/**
 * Idag — startsidan för intern admin. Backas av:
 *   GET  /v1/admin/today
 *   POST /v1/admin/organizations/:orgId/approve   (godkänn direkt i listan)
 */

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarX,
  CheckCircle2,
  CreditCard,
  Flag,
  Loader2,
  Mail,
  MessageSquare,
  PackageCheck,
  Phone,
  RefreshCw,
  ShieldAlert,
  Truck,
  Undo2,
  UserPlus,
  Wallet,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/load-error";
import { LocaleLink } from "@/components/locale-link";
import { apiFetch } from "@/lib/api";
import { formatKr } from "@/lib/format";
import { useLocale } from "@/i18n/locale-context";
import { portalPages, portalShared } from "@/i18n/dictionaries/portal-pages";
import { tFill } from "@/i18n/format";

/** Samma form som `TodayResponse` i apps/api/src/lib/today.ts. */
type GroupKey = keyof (typeof portalPages.today)["sv"]["groups"];

interface TodayItem {
  id: string;
  title: string;
  detail: string | null;
  code: string | null;
  amountOre: number | null;
  at: string;
  ageHours: number;
  href: string | null;
}

interface TodayGroup {
  key: GroupKey;
  count: number;
  oldestAt: string | null;
  oldestAgeHours: number | null;
  href: string | null;
  items: TodayItem[];
}

interface TodayResponse {
  generatedAt: string;
  demo: boolean;
  total: number;
  groups: TodayGroup[];
}

const GROUP_ICONS: Record<GroupKey, React.ComponentType<{ className?: string }>> = {
  stuckRefunds: Undo2,
  reconcileIssues: AlertTriangle,
  unpaidCheckStripe: CreditCard,
  payoutsFlagged: Flag,
  warehouseStale: Truck,
  warehouseQueue: PackageCheck,
  orgReview: ShieldAlert,
  payoutsPending: Wallet,
  campaignsOverdue: CalendarX,
  contactMessages: Mail,
  feedback: MessageSquare,
  interestLeads: UserPlus,
  interestIncomplete: Phone,
};

type TodayCopy = (typeof portalPages.today)["sv"] | (typeof portalPages.today)["en"];
type WarehouseCopy =
  | (typeof portalPages.kundordrar)["sv"]
  | (typeof portalPages.kundordrar)["en"];

function formatAge(hours: number, t: TodayCopy): string {
  if (hours < 1) return t.ageUnderHour;
  if (hours < 48) return tFill(t.ageHours, { count: hours });
  const days = Math.floor(hours / 24);
  return days === 1 ? t.ageOneDay : tFill(t.ageDays, { count: days });
}

function lookup(copy: object, key: string): string | null {
  const value = (copy as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

/** Statuskoden på raden i klartext, eller null om den inte ska visas. */
function codeLabel(
  group: GroupKey,
  code: string | null,
  t: TodayCopy,
  warehouse: WarehouseCopy,
  dateLocale: string
): string | null {
  switch (group) {
    case "warehouseQueue":
    case "reconcileIssues":
      return lookup(warehouse, code ? `rc${code}` : "rcNone");
    case "payoutsPending":
    case "payoutsFlagged":
      return code ? lookup(t, `payout${code}`) : null;
    case "interestIncomplete":
      return code ? lookup(t, `type${code}`) : null;
    case "campaignsOverdue": {
      if (!code) return null;
      const date = new Date(`${code}T12:00:00Z`);
      if (Number.isNaN(date.getTime())) return null;
      return tFill(t.endedOn, {
        date: date.toLocaleDateString(dateLocale, { day: "numeric", month: "short" }),
      });
    }
    default:
      return null;
  }
}

function RowTarget({
  href,
  className,
  children,
}: {
  href: string | null;
  className: string;
  children: React.ReactNode;
}) {
  if (!href) return <div className={className}>{children}</div>;
  if (href.startsWith("tel:")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <LocaleLink href={href} className={className}>
      {children}
    </LocaleLink>
  );
}

function GroupCard({
  group,
  onApprove,
}: {
  group: TodayGroup;
  onApprove: (item: TodayItem) => void;
}) {
  const { locale } = useLocale();
  const t = portalPages.today[locale];
  const warehouse = portalPages.kundordrar[locale];
  const shared = portalShared[locale];
  const copy = t.groups[group.key];
  const Icon = GROUP_ICONS[group.key];
  const hidden = group.count - group.items.length;

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50">
              <Icon className="h-5 w-5 text-brand-700" />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold">
                {copy.title}{" "}
                <span className="tabular-nums text-muted-foreground">({group.count})</span>
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{copy.hint}</p>
              {group.oldestAgeHours !== null && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {tFill(t.waiting, { count: group.count })} ·{" "}
                  {tFill(t.oldest, { age: formatAge(group.oldestAgeHours, t) })}
                </p>
              )}
            </div>
          </div>
          {group.href && (
            <Button size="sm" variant="secondary" asChild>
              <LocaleLink href={group.href}>
                {t.open}
                <ArrowRight className="h-3.5 w-3.5" />
              </LocaleLink>
            </Button>
          )}
        </div>

        {group.items.length > 0 && (
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {group.items.map((item) => {
              const meta = [
                item.detail,
                codeLabel(group.key, item.code, t, warehouse, shared.dateLocale),
                item.amountOre !== null ? formatKr(item.amountOre, locale) : null,
              ].filter((part): part is string => !!part);
              return (
                <li key={item.id} className="flex items-center gap-3 py-2.5">
                  <RowTarget
                    href={item.href}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md transition-colors hover:text-foreground"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {item.title || "—"}
                      </span>
                      {meta.length > 0 && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {meta.join(" · ")}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {item.href?.startsWith("tel:") ? t.call : formatAge(item.ageHours, t)}
                    </span>
                  </RowTarget>
                  {group.key === "orgReview" && (
                    <Button
                      type="button"
                      size="sm"
                      className="shrink-0"
                      onClick={() => onApprove(item)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {t.approve}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {hidden > 0 && group.items.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {group.href ? (
              <LocaleLink href={group.href} className="underline-offset-2 hover:underline">
                {tFill(t.moreRows, { count: hidden })}
              </LocaleLink>
            ) : (
              tFill(t.moreRows, { count: hidden })
            )}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function TodayView({ name }: { name: string }) {
  const { locale } = useLocale();
  const t = portalPages.today[locale];
  const review = portalPages.granskning[locale];
  const shared = portalShared[locale];
  const { toast } = useToast();
  const [data, setData] = useState<TodayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<TodayItem | null>(null);
  const [approving, setApproving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<TodayResponse & { error?: string }>("/v1/admin/today");
      if (!res.ok) {
        setError(
          res.status === 403 ? shared.permissionDenied : res.data?.error || t.loadError
        );
        return;
      }
      setData(res.data);
    } catch {
      setError(shared.networkServer);
    } finally {
      setLoading(false);
    }
  }, [shared.networkServer, shared.permissionDenied, t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function approve() {
    if (!confirming) return;
    const orgId = confirming.id;
    setApproving(true);
    try {
      const res = await apiFetch<{ error?: string }>(
        `/v1/admin/organizations/${orgId}/approve`,
        { method: "POST", body: { approved: true } }
      );
      if (!res.ok) {
        toast(res.data?.error || review.updateFail, "error");
        return;
      }
      toast(review.approvedToast, "success");
      setConfirming(null);
      setData((prev) =>
        prev
          ? {
              ...prev,
              total: Math.max(0, prev.total - 1),
              groups: prev.groups.map((g) =>
                g.key === "orgReview"
                  ? {
                      ...g,
                      count: Math.max(0, g.count - 1),
                      items: g.items.filter((i) => i.id !== orgId),
                    }
                  : g
              ),
            }
          : prev
      );
      // Nästa förening i kön och rätt äldsta ålder.
      void load();
    } catch {
      toast(shared.networkError, "error");
    } finally {
      setApproving(false);
    }
  }

  // En grupp som en nyare API-version lagt till visas först när webben har text för den.
  const groups = (data?.groups ?? []).filter((g) => g.key in GROUP_ICONS);
  const open = groups.filter((g) => g.count > 0);
  const done = groups.filter((g) => g.count === 0);

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{tFill(t.subtitle, { name })}</p>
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

      {data?.demo && (
        <p className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          {t.demoNote}
        </p>
      )}

      {error && <LoadError message={error} onRetry={() => void load()} inline />}

      {loading && !data && !error && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          {t.loading}
        </div>
      )}

      {data && open.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <CheckCircle2 className="h-8 w-8 text-brand-500" />
            <div>
              <p className="font-medium">{t.allClearTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t.allClearBody}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {open.length > 0 && (
        <div className="space-y-4">
          {open.map((group) => (
            <GroupCard key={group.key} group={group} onApprove={setConfirming} />
          ))}
        </div>
      )}

      {data && open.length > 0 && done.length > 0 && (
        <details className="rounded-lg border border-border bg-card px-4 py-3">
          <summary className="cursor-pointer select-none text-sm font-medium text-muted-foreground">
            {tFill(t.emptyGroups, { count: done.length })}
          </summary>
          <p className="mt-2 text-xs text-muted-foreground">{t.emptyGroupsHint}</p>
          <ul className="mt-2 space-y-1.5">
            {done.map((group) => (
              <li key={group.key} className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-500" />
                {group.href ? (
                  <LocaleLink href={group.href} className="hover:underline">
                    {t.groups[group.key].title}
                  </LocaleLink>
                ) : (
                  <span>{t.groups[group.key].title}</span>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <Dialog
        open={!!confirming}
        onOpenChange={(next) => {
          if (!next && !approving) setConfirming(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {tFill(t.approveTitle, { name: confirming?.title ?? "" })}
            </DialogTitle>
            <DialogDescription>{t.approveBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirming(null)}
              disabled={approving}
            >
              {shared.cancel}
            </Button>
            <Button type="button" onClick={() => void approve()} disabled={approving}>
              {approving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              )}
              {t.approveConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
