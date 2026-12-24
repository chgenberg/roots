"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocaleLink } from "@/components/locale-link";
import { useToast } from "@/components/ui/toast";
import { apiFetch, rootsFetch } from "@/lib/api";
import { getBrowserApiBase } from "@/lib/api-base";
import { formatKrExact } from "@/lib/association-overview";
import { nothingToPay } from "@/lib/payout-review";
import { LEGAL_IDENTITY } from "@/lib/legal-identity";
import { useLocale } from "@/i18n/locale-context";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";

type PayoutStatus = "NONE" | "PENDING" | "INVOICED" | "PAID" | "PARTLY_PAID" | "NOTHING_DUE";

interface StatementOrder {
  orderNumber: string;
  date: string;
  teamId: string;
  teamName: string;
  goodsOre: number;
  refundedOre: number;
  netOre: number;
  marginPercent: number;
  shareOre: number;
  fullyRefunded: boolean;
}

interface StatementTeam {
  teamId: string;
  teamName: string;
  orderCount: number;
  totalSalesOre: number;
  teamShareOre: number;
  rootsShareOre: number;
  payout: {
    status: "PENDING" | "INVOICED" | "PAID";
    teamShareOre: number;
    paidAt: string | null;
    paymentReference: string | null;
    differsFromStatement: boolean;
    /** "refund": föreningen fick för mycket. "late_payment": föreningen har kvar att få. */
    differenceReason?: "refund" | "late_payment" | null;
    /** När mellanskillnaden reglerades. */
    differenceSettledAt?: string | null;
  } | null;
}

interface Statement {
  issuer: { name: string; orgNumber: string };
  organization: { id: string; name: string; orgNumber: string | null };
  campaign: {
    id: string;
    name: string;
    status: string;
    startDate: string;
    endDate: string;
    /** Avslutsdagen när kampanjen avslutats, annars det planerade slutdatumet. */
    periodEnd?: string;
  };
  generatedAt: string;
  preliminary: boolean;
  marginPercent: number;
  orders: StatementOrder[];
  teams: StatementTeam[];
  totals: {
    orderCount: number;
    goodsOre: number;
    refundedOre: number;
    totalSalesOre: number;
    teamShareOre: number;
    rootsShareOre: number;
  };
  payout: { status: PayoutStatus; paidOre: number; pendingOre: number };
  unverifiedManual: { count: number; ore: number };
}

const API_URL = getBrowserApiBase();

/**
 * Avräkningsnotan som en sida som går att skriva ut eller spara som PDF.
 * Vid utskrift syns bara notan: allt annat på sidan (meny, knappar) döljs
 * med regeln längst ner, så notan behöver ingen egen layout.
 */
export function SettlementStatement({
  campaignId,
  backHref,
}: {
  campaignId: string;
  backHref: string;
}) {
  const { locale } = useLocale();
  const t = associationFinance.statement[locale];
  const { toast } = useToast();

  const [statement, setStatement] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<"xlsx" | "csv" | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ statement?: Statement; error?: string }>(`/v1/settlement/statement/${campaignId}`)
      .then(({ ok, status, data }) => {
        if (cancelled) return;
        if (ok && data.statement) setStatement(data.statement);
        else setError(status === 409 ? t.notAvailable : data?.error || t.loadFailed);
      })
      .catch(() => {
        if (!cancelled) setError(t.loadFailed);
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId, t.loadFailed, t.notAvailable]);

  async function download(format: "xlsx" | "csv") {
    setDownloading(format);
    try {
      const res = await rootsFetch(
        `${API_URL}/v1/settlement/statement/${campaignId}?format=${format}&locale=${locale}`
      );
      if (!res.ok) {
        toast(t.downloadFailed, "error");
        return;
      }
      const name =
        /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ??
        `Roots_avrakningsnota.${format}`;
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast(t.downloadFailed, "error");
    } finally {
      setDownloading(null);
    }
  }

  if (error) {
    return (
      <div className="space-y-4 py-10 text-center">
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
        <Button variant="outline" asChild>
          <LocaleLink href={backHref}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t.back}
          </LocaleLink>
        </Button>
      </div>
    );
  }

  if (!statement) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
      </div>
    );
  }

  const money = (ore: number) => formatKrExact(ore, locale);
  // Perioden och tabellen skriver datum som 2026-12-24. Samma här på båda språken.
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
  const s = statement;
  const refundedOrders = s.orders.filter((order) => order.fullyRefunded).length;
  const notes = [
    t.basis,
    s.unverifiedManual.count > 0
      ? tFill(t.unverified, {
          count: s.unverifiedManual.count,
          amount: money(s.unverifiedManual.ore),
        })
      : null,
    s.teams.some((team) => team.payout?.differenceReason === "refund") ? t.differs : null,
    s.teams.some((team) => team.payout?.differenceReason === "late_payment")
      ? t.differsLatePayment
      : null,
    ...s.teams.map((team) =>
      team.payout?.differenceSettledAt
        ? tFill(t.differenceSettled, {
            team: team.teamName,
            date: day(team.payout.differenceSettledAt),
          })
        : null
    ),
  ].filter((note): note is string => !!note);

  return (
    <div className="space-y-6">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #settlement-statement, #settlement-statement * { visibility: visible !important; }
          #settlement-statement { position: absolute; inset: 0 auto auto 0; width: 100%; margin: 0; padding: 0; border: 0; box-shadow: none; }
          @page { margin: 16mm; }
        }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <LocaleLink href={backHref}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t.back}
          </LocaleLink>
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={downloading !== null}
            onClick={() => void download("xlsx")}
          >
            {downloading === "xlsx" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            {t.downloadXlsx}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={downloading !== null}
            onClick={() => void download("csv")}
          >
            {downloading === "csv" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            {t.downloadCsv}
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            {t.print}
          </Button>
        </div>
      </div>

      <article
        id="settlement-statement"
        className="rounded-xl border bg-white p-6 text-sm text-black shadow-sm sm:p-10"
      >
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-neutral-300 pb-6">
          <div>
            <h1 className="text-2xl font-bold">
              {s.preliminary ? t.preliminaryTitle : t.title}
            </h1>
            <p className="mt-1 text-neutral-600">{s.campaign.name}</p>
          </div>
          <div className="text-right text-xs text-neutral-600">
            <p className="text-sm font-semibold text-black">{s.issuer.name}</p>
            <p>
              {t.orgNumber} {s.issuer.orgNumber}
            </p>
            <p>
              {LEGAL_IDENTITY.address.street}, {LEGAL_IDENTITY.address.postalCode}{" "}
              {LEGAL_IDENTITY.address.city}
            </p>
            <p>{LEGAL_IDENTITY.contact.email}</p>
          </div>
        </header>

        {s.preliminary ? (
          <p className="mt-4 rounded-md border border-neutral-300 bg-neutral-50 p-3 text-pretty text-xs">
            {t.preliminaryNote}
          </p>
        ) : null}

        <dl className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {(
            [
              [t.association, s.organization.name],
              [t.orgNumber, s.organization.orgNumber || t.orgNumberMissing],
              [t.campaign, s.campaign.name],
              [t.period, `${s.campaign.startDate} – ${s.campaign.periodEnd ?? s.campaign.endDate}`],
              [t.created, day(s.generatedAt)],
              [t.payout, t[s.payout.status]],
            ] as Array<[string, string]>
          ).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-b border-neutral-200 pb-1">
              <dt className="text-neutral-600">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-neutral-300 p-4">
            <p className="text-xs uppercase tracking-wide text-neutral-600">{t.totalSales}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{money(s.totals.totalSalesOre)}</p>
          </div>
          <div className="rounded-lg border border-neutral-300 p-4">
            <p className="text-xs uppercase tracking-wide text-neutral-600">
              {tFill(t.clubSharePct, { pct: s.marginPercent })}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{money(s.totals.teamShareOre)}</p>
          </div>
        </div>

        <h2 className="mt-8 text-base font-semibold">{t.perTeam}</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm print:text-xs">
            <thead>
              <tr className="border-b border-neutral-400">
                <th className="py-2 pr-3 font-semibold">{t.team}</th>
                <th className="py-2 pr-3 text-right font-semibold">{t.orders}</th>
                <th className="py-2 pr-3 text-right font-semibold">{t.net}</th>
                <th className="py-2 pr-3 text-right font-semibold">{t.share}</th>
                <th className="py-2 font-semibold">{t.status}</th>
              </tr>
            </thead>
            <tbody>
              {s.teams.map((team) => (
                <tr key={team.teamId} className="border-b border-neutral-200 align-top">
                  <td className="py-2 pr-3">{team.teamName}</td>
                  <td className="py-2 pr-3 whitespace-nowrap text-right tabular-nums">{team.orderCount}</td>
                  <td className="py-2 pr-3 whitespace-nowrap text-right tabular-nums">
                    {money(team.totalSalesOre)}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-right tabular-nums">{money(team.teamShareOre)}</td>
                  <td className="py-2">
                    {t[
                      (team.payout
                        ? nothingToPay(team.payout)
                        : !s.preliminary && team.teamShareOre === 0)
                        ? "NOTHING_DUE"
                        : (team.payout?.status ?? "NONE")
                    ]}
                    {team.payout?.status === "PAID" ? (
                      <span className="block text-xs text-neutral-600">
                        {[
                          `${t.paidOut} ${money(team.payout.teamShareOre)}`,
                          team.payout.paidAt ? `${t.paidAt} ${day(team.payout.paidAt)}` : null,
                          team.payout.paymentReference
                            ? `${t.reference} ${team.payout.paymentReference}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="mt-8 text-base font-semibold">
          {t.orders} (
          {refundedOrders > 0
            ? tFill(refundedOrders === 1 ? t.ordersWithOneRefunded : t.ordersWithRefunded, {
                count: s.totals.orderCount,
                refunded: refundedOrders,
              })
            : s.totals.orderCount}
          )
        </h2>
        {s.orders.length === 0 ? (
          <p className="mt-2 text-neutral-600">{t.noOrders}</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm print:text-xs">
              <thead>
                <tr className="border-b border-neutral-400">
                  <th className="py-2 pr-3 font-semibold">{t.order}</th>
                  <th className="py-2 pr-3 font-semibold">{t.date}</th>
                  <th className="py-2 pr-3 font-semibold">{t.team}</th>
                  <th className="py-2 pr-3 text-right font-semibold">{t.goods}</th>
                  <th className="py-2 pr-3 text-right font-semibold">{t.refunded}</th>
                  <th className="py-2 pr-3 text-right font-semibold">{t.net}</th>
                  <th className="py-2 text-right font-semibold">{t.share}</th>
                </tr>
              </thead>
              <tbody>
                {s.orders.map((order) => (
                  <tr
                    key={order.orderNumber}
                    className="border-b border-neutral-200 break-inside-avoid"
                  >
                    <td className="whitespace-nowrap py-1.5 pr-3 font-mono">
                      {order.orderNumber}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums">{order.date}</td>
                    <td className="py-1.5 pr-3">{order.teamName}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-right tabular-nums">
                      {money(order.goodsOre)}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-right tabular-nums">
                      {order.refundedOre > 0 ? (
                        <>
                          {money(order.refundedOre)}
                          <span className="block text-[11px] text-neutral-600">
                            {order.fullyRefunded ? t.fullyRefunded : t.partlyRefunded}
                          </span>
                        </>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-right tabular-nums">{money(order.netOre)}</td>
                    <td className="py-1.5 whitespace-nowrap text-right tabular-nums">{money(order.shareOre)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-neutral-500 font-semibold">
                  <td className="py-2 pr-3" colSpan={3}>
                    {t.sum}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-right tabular-nums">{money(s.totals.goodsOre)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap text-right tabular-nums">
                    {money(s.totals.refundedOre)}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-right tabular-nums">
                    {money(s.totals.totalSalesOre)}
                  </td>
                  <td className="py-2 whitespace-nowrap text-right tabular-nums">{money(s.totals.teamShareOre)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <footer className="mt-8 space-y-1 border-t border-neutral-300 pt-4 text-xs text-neutral-600">
          {notes.map((note) => (
            <p key={note} className="text-pretty">
              {note}
            </p>
          ))}
        </footer>
      </article>
    </div>
  );
}
