"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { formatKrExact, rowAmountOre } from "@/lib/team-view";

/** Beloppet på en orderrad, med det återbetalade på en egen rad. */
export function OrderAmount({
  order,
}: {
  order: { totalOre: number; goodsOre?: number; refundedOre?: number };
}) {
  const { locale } = useLocale();
  return (
    <div className="shrink-0 text-right">
      <p className="whitespace-nowrap text-sm font-semibold">
        {formatKrExact(rowAmountOre(order), locale)}
      </p>
      {(order.refundedOre ?? 0) > 0 && (
        <p className="whitespace-nowrap text-xs text-muted-foreground">
          {tFill(fundraisingPages.common[locale].refundedNote, {
            amount: formatKrExact(order.refundedOre ?? 0, locale),
          })}
        </p>
      )}
    </div>
  );
}
