"use client";

/**
 * Raden överst hos lagledaren och säljaren när försäljningen inte är öppen:
 * före Roots godkännande, före säljperioden och efter avslut. Säger också
 * när föreningens andel är utbetald. Läget kommer från API:t och bygger på
 * butikens egna spärrar, så raden och butiken säger samma sak.
 */

import { CheckCircle2, Clock, Info } from "lucide-react";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import { formatDayMonth } from "@/lib/shop-ordering";
import type { SalesStatus } from "@/types/fundraising";

export function SalesStatusNotice({
  status,
  audience,
}: {
  status: SalesStatus | undefined;
  audience: "team" | "seller";
}) {
  const { locale } = useLocale();
  const t = fundraisingPages.salesStatus[locale];
  if (!status) return null;

  let title: string | null = null;
  let hint: string | null = null;
  switch (status.state) {
    case "AWAITING_APPROVAL":
      title = t.awaitingApproval;
      hint =
        audience === "team" ? t.awaitingApprovalTeamHint : t.awaitingApprovalSellerHint;
      break;
    case "NOT_STARTED": {
      const startDay = formatDayMonth(status.startDate, locale);
      title = startDay ? tFill(t.startsOn, { date: startDay }) : t.notStarted;
      hint = t.notStartedHint;
      break;
    }
    case "ENDED":
      title = t.ended;
      hint = status.payoutPaid ? null : t.endedHint;
      break;
    default:
      break;
  }

  if (!title && !status.payoutPaid) return null;

  const Icon = status.payoutPaid ? CheckCircle2 : status.state === "ENDED" ? Info : Clock;

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4"
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
      <div className="space-y-0.5 text-sm">
        {title ? <p className="font-semibold text-foreground">{title}</p> : null}
        {status.payoutPaid ? (
          <p className={title ? "text-muted-foreground" : "font-semibold text-foreground"}>
            {t.payoutPaid}
          </p>
        ) : null}
        {hint ? <p className="text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

/** Försäljningen tar emot beställningar, eller läget är okänt. */
export function salesOpen(status: SalesStatus | undefined): boolean {
  return !status || status.state === "OPEN" || status.state === null;
}
