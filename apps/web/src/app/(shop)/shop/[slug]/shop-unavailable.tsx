"use client";

import { Clock, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shop } from "@/i18n/dictionaries/shop";
import { useLocale } from "@/i18n/locale-context";
import type { FetchFailure } from "@/lib/shop-ordering";

/** Butiken och kassan när butiken saknas, är pausad eller inte går att nå. */
export function ShopUnavailable({
  failure,
  onRetry,
}: {
  failure: FetchFailure;
  onRetry: () => void;
}) {
  const { locale } = useLocale();
  const t = shop.storefront[locale];
  const copy =
    failure === "not-found"
      ? { title: t.notFound, body: t.checkLink }
      : failure === "closed"
        ? { title: t.pausedTitle, body: t.pausedBody }
        : { title: t.loadFailedTitle, body: t.loadFailedBody };
  const Icon = failure === "closed" ? Clock : Package;

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <Icon className="h-12 w-12 text-muted-foreground" aria-hidden />
      <h1 className="text-balance text-xl font-semibold">{copy.title}</h1>
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{copy.body}</p>
      {failure !== "not-found" && failure !== "closed" && (
        <Button onClick={onRetry}>{t.retry}</Button>
      )}
    </main>
  );
}
