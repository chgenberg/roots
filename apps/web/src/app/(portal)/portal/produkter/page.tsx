"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { portalFetch } from "@/lib/portal-api";
import {
  toPortalProductCard,
  publicProductHref,
  byCatalogOrder,
  bundlePartsPrice,
  BUNDLE_SKU,
  FALLBACK_SKU_SLUG,
  type ApiProductRow,
  type PortalProductCard,
} from "@/lib/product-catalog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LocaleLink } from "@/components/locale-link";
import { ClubOrdersClosedNotice } from "@/components/club-orders-closed-notice";
import { usePortalUser } from "@/lib/portal-context";
import { useLocale } from "@/i18n/locale-context";
import { withCurrency } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { portalPages, portalShared } from "@/i18n/dictionaries/portal-pages";
import { products as productDict } from "@/i18n/dictionaries/products";
import type { ProductSlug } from "@/i18n/get-dictionary";
import { tFill } from "@/i18n/format";

function fallbackProducts(
  t: (typeof portalPages)["produkter"][Locale]
): PortalProductCard[] {
  return [
    {
      name: "Roots Schampoo",
      type: t.typeShampoo,
      desc: t.descShampoo,
      price: 199,
      sku: "ROOTS-SH-001",
      slug: FALLBACK_SKU_SLUG["ROOTS-SH-001"]!,
      image: "/images/roots-shampoo-studio-s.jpg",
      isBundle: false,
    },
    {
      name: "Roots Conditioner",
      type: t.typeConditioner,
      desc: t.descConditioner,
      price: 199,
      sku: "ROOTS-CO-001",
      slug: FALLBACK_SKU_SLUG["ROOTS-CO-001"]!,
      image: "/images/roots-conditioner-studio-w.jpg",
      isBundle: false,
    },
    {
      name: "Roots Body Wash",
      type: t.typeBodyWash,
      desc: t.descBodyWash,
      price: 179,
      sku: "ROOTS-BW-001",
      slug: FALLBACK_SKU_SLUG["ROOTS-BW-001"]!,
      image: "/images/roots-body-wash-studio-w.jpg",
      isBundle: false,
    },
    {
      name: t.bundleName,
      type: t.typeBundle,
      desc: t.descBundle,
      price: 399,
      sku: BUNDLE_SKU,
      slug: FALLBACK_SKU_SLUG[BUNDLE_SKU]!,
      image: "/images/roots-collection-studio-s.jpg",
      isBundle: true,
    },
  ];
}

export default function ProdukterPortalPage() {
  // Sortimentet visas som katalog. Härifrån lades tidigare klubbens
  // beställningar; nu går all försäljning via föreningsförsäljningen.
  const portalUser = usePortalUser();
  const isClubRole =
    portalUser.role === "CLUB_ADMIN" || portalUser.role === "CLUB_MEMBER";
  const { locale } = useLocale();
  const t = portalPages.produkter[locale];
  const shared = portalShared[locale];
  const [products, setProducts] = useState<PortalProductCard[]>(() =>
    fallbackProducts(t)
  );
  const [usingFallback, setUsingFallback] = useState(true);

  useEffect(() => {
    if (usingFallback) {
      setProducts(fallbackProducts(t));
    }
  }, [t, usingFallback]);

  useEffect(() => {
    portalFetch<{ products: ApiProductRow[] }>("/products")
      .then((data) => {
        if (data.products?.length) {
          setUsingFallback(false);
          setProducts(
            data.products
              .map((p) => {
                const copy =
                  p.slug && p.slug in productDict
                    ? productDict[p.slug as ProductSlug][locale]
                    : null;
                return toPortalProductCard(p, locale, {
                  name: copy?.name,
                  desc: copy?.description,
                });
              })
              .sort(byCatalogOrder)
          );
        }
      })
      .catch(() => {});
  }, [locale]);

  const bundleSavingKr = useMemo(() => {
    const priceBySlug = Object.fromEntries(products.map((p) => [p.slug, p.price]));
    const saving: Record<string, number> = {};
    for (const p of products) {
      const parts = bundlePartsPrice(p.slug, priceBySlug);
      if (parts !== null && parts > p.price) saving[p.slug] = parts - p.price;
    }
    return saving;
  }, [products]);

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 rounded-xl"
          asChild
        >
          <LocaleLink href="/portal/bestallningar">{t.viewOrders}</LocaleLink>
        </Button>
      </div>

      {isClubRole && <ClubOrdersClosedNotice />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          return (
            <Card
              key={p.sku}
              className="overflow-hidden transition-shadow hover:shadow-md"
            >
              <LocaleLink
                href={publicProductHref(p.slug)}
                className="relative block aspect-[4/3] bg-brand-50 outline-none ring-offset-2 transition-opacity hover:opacity-95 focus-visible:ring-2 focus-visible:ring-brand-900"
              >
                <Image
                  src={p.image}
                  alt={p.name}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 33vw"
                />
                {(bundleSavingKr[p.slug] ?? 0) > 0 && (
                  <span className="absolute left-3 top-3 rounded-full bg-inverse-surface px-3 py-1 text-xs font-semibold text-inverse-on-surface shadow-sm">
                    {tFill(t.saveBadge, { amount: bundleSavingKr[p.slug] })}
                  </span>
                )}
              </LocaleLink>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      <LocaleLink
                        href={publicProductHref(p.slug)}
                        className="hover:text-brand-800 hover:underline"
                      >
                        {p.name}
                      </LocaleLink>
                    </h3>
                    <p className="text-sm text-muted-foreground">{p.type}</p>
                  </div>
                  <p className="shrink-0 text-lg font-bold">
                    {withCurrency(p.price, locale)}
                  </p>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{p.desc}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
