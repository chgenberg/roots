"use client";

/**
 * Klubbens egna beställningar är avstängda: all försäljning går via
 * föreningsförsäljningen och betalas med kort. Visas för klubbadmin och
 * klubbmedlem där knapparna för att beställa låg.
 */

import { ArrowRight, Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { LocaleLink } from "@/components/locale-link";
import { useLocale } from "@/i18n/locale-context";
import { portalPages } from "@/i18n/dictionaries/portal-pages";

export function ClubOrdersClosedNotice() {
  const { locale } = useLocale();
  const t = portalPages.bestallningar[locale];

  return (
    <Card className="border-l-2 border-l-brand-300">
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
          <div>
            <h2 className="text-sm font-semibold">{t.closedTitle}</h2>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">
              {t.closedBody}
            </p>
            <LocaleLink
              href="/sa-fungerar-det"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-800 hover:underline"
            >
              {t.closedLink}
              <ArrowRight className="h-3.5 w-3.5" />
            </LocaleLink>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
