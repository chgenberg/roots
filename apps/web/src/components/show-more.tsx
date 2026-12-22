"use client";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";

/** "Visa fler" under en lång lista. Syns inte när allt redan visas. */
export function ShowMore({ hidden, onClick }: { hidden: number; onClick: () => void }) {
  const { locale } = useLocale();
  if (hidden <= 0) return null;
  return (
    <div className="flex justify-center pt-3">
      <Button variant="outline" size="sm" onClick={onClick}>
        {tFill(fundraisingPages.common[locale].showMore, { n: hidden })}
      </Button>
    </div>
  );
}
