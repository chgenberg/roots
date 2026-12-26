"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ShoppingBag,
  Plus,
  Minus,
  Loader2,
  AlertCircle,
  Heart,
  Clock,
} from "lucide-react";
import { offeredDeliveryTypes } from "@roots/contracts";

import { getBrowserApiBase } from "@/lib/api-base";
import { rootsFetch } from "@/lib/api";
import { cartQueryString, keepSoldItems, useCart } from "@/lib/use-cart";
import { BreadcrumbJsonLd, ProductJsonLd } from "@/components/json-ld";
import { LocaleLink } from "@/components/locale-link";
import { formatKr, formatKrUnbroken } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  productImage,
  byCatalogOrder,
  bundlePartsPrice,
  isBundleSlug,
  BUNDLE_SKU,
  BUNDLE_SLUG,
  PACKAGE_SLUGS,
} from "@/lib/product-catalog";
import {
  clubShareOre,
  closedReasonText,
  fetchFailure,
  isGuardianPendingShop,
  upcomingDeliveryDay,
  type FetchFailure,
  type GuardianPendingShop,
  type ShopClosedReason,
} from "@/lib/shop-ordering";
import { shop } from "@/i18n/dictionaries/shop";
import { products, type ProductCopy } from "@/i18n/dictionaries/products";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import { clubThemeVars, type OrgBrand } from "@/lib/club-brand/theme";
import { ClubMark } from "@/components/club-brand/club-mark";
import type { ProductSlug } from "@/i18n/get-dictionary";
import { ShopUnavailable } from "./shop-unavailable";
import type { Locale } from "@/i18n/config";

const API_URL = getBrowserApiBase();

/** Marketing product pages that exist under /produkter/[slug]. */
const MARKETING_PRODUCT_SLUGS = new Set([
  "shampoo",
  "conditioner",
  "body-wash",
  ...PACKAGE_SLUGS,
]);

function localizedCatalogCopy(
  slug: string,
  locale: Locale
): ProductCopy | null {
  if (!(slug in products)) return null;
  return products[slug as ProductSlug][locale];
}

function productSeoUrl(productSlug: string, shopSlug: string): string {
  if (MARKETING_PRODUCT_SLUGS.has(productSlug)) {
    return `/produkter/${productSlug}`;
  }
  return `/shop/${shopSlug}`;
}

interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description: string;
  priceOre: number;
  currency: string;
}

interface ShopData {
  seller: {
    id: string;
    displayName: string;
    shopSlug: string;
    individualGoal: number | null;
  };
  team: { id: string; name: string } | null;
  campaign: {
    id: string;
    name: string;
    story: string;
    description: string;
    startDate?: string;
    endDate?: string;
    deliveryDate?: string | null;
    goalType: string;
    goalValue: number;
    deliveryType: string;
    status: string;
  } | null;
  /** Kassans spärrar räknade av API:t. Saknas fältet gäller kampanjens status. */
  acceptsOrders?: boolean;
  closedReason?: ShopClosedReason | null;
  /** Föreningens andel av varupriset i procent, för visning. */
  clubSharePercent?: number;
  shipping?: {
    homeDeliveryAvailable: boolean;
    homeDeliveryFeeOre: number | null;
    freeShippingThresholdOre: number | null;
  } | null;
  organization: { name: string; brand?: OrgBrand | null } | null;
  products: Product[];
  stats: {
    totalSoldOre: number;
    orderCount: number;
  };
}

export default function SellerShopPage() {
  const params = useParams();
  const slug = params.slug as string;
  const { locale, href } = useLocale();
  const t = shop.storefront[locale];

  const [shopData, setShopData] = useState<ShopData | null>(null);
  const [pendingShop, setPendingShop] = useState<GuardianPendingShop | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<FetchFailure | null>(null);
  const [itemsRemoved, setItemsRemoved] = useState(false);
  const {
    cart,
    update: updateCart,
    replace: replaceCart,
    totalItems,
    toQueryString,
    hydrated: cartHydrated,
  } = useCart(slug);

  const load = useCallback(async () => {
    setLoading(true);
    setFailure(null);
    try {
      const res = await rootsFetch(`${API_URL}/v1/shop/by-slug/${slug}`);
      if (!res.ok) {
        setFailure(fetchFailure(res.status));
        return;
      }
      const data = await res.json();
      if (isGuardianPendingShop(data)) {
        setPendingShop(data);
      } else if (data?.seller) {
        setShopData(data);
      } else {
        setFailure("temporary");
      }
    } catch {
      setFailure(fetchFailure(null));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  // En vara som slutat säljas kan ligga kvar i korgen från ett tidigare besök.
  useEffect(() => {
    if (!cartHydrated || !shopData || shopData.products.length === 0) return;
    const kept = keepSoldItems(cart, shopData.products.map((p) => p.id));
    if (Object.keys(kept).length === Object.keys(cart).length) return;
    replaceCart(kept);
    setItemsRemoved(true);
  }, [cartHydrated, shopData, cart, replaceCart]);

  const totalOre = shopData
    ? Object.entries(cart).reduce((sum, [id, qty]) => {
        const p = shopData.products.find((p) => p.id === id);
        return sum + (p ? p.priceOre * qty : 0);
      }, 0)
    : 0;

  // Premiumpaketet först — det självklara valet. Sedan Basic och Exclusive,
  // och flaskorna som tillval.
  const sortedProducts = useMemo(() => {
    const rank = (slug: string) =>
      slug === BUNDLE_SLUG ? 0 : isBundleSlug(slug) ? 1 : 2;
    return [...(shopData?.products ?? [])].sort(
      (a, b) => rank(a.slug) - rank(b.slug) || byCatalogOrder(a, b)
    );
  }, [shopData?.products]);

  // Vad varje paket sparar jämfört med att köpa flaskorna var för sig. Räknas
  // ur kampanjens katalog så siffran inte kan bli fel när ett pris ändras.
  const bundleSavingOre = useMemo(() => {
    const priceBySlug = Object.fromEntries(
      sortedProducts.map((p) => [p.slug, p.priceOre])
    );
    const saving: Record<string, number> = {};
    for (const p of sortedProducts) {
      const parts = bundlePartsPrice(p.slug, priceBySlug);
      if (parts !== null && parts > p.priceOre) saving[p.slug] = parts - p.priceOre;
    }
    return saving;
  }, [sortedProducts]);

  // Snabbköpet: Premiumpaketet, annars kampanjens dyraste paket.
  const quickBuyProduct = useMemo(() => {
    const list = shopData?.products ?? [];
    return (
      list.find((p) => p.sku === BUNDLE_SKU) ??
      list
        .filter((p) => isBundleSlug(p.slug))
        .sort((a, b) => b.priceOre - a.priceOre)[0] ??
      null
    );
  }, [shopData?.products]);

  const campaignStatus = shopData?.campaign?.status ?? null;
  const acceptsOrders =
    shopData?.acceptsOrders ?? campaignStatus === "ACTIVE";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
      </div>
    );
  }

  if (pendingShop) {
    // Säljaren syns inte förrän vårdnadshavaren har godkänt: inget namn,
    // bara lag och förening.
    const clubLine = [pendingShop.teamName, pendingShop.associationName]
      .filter(Boolean)
      .join(" · ");
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <Clock className="h-10 w-10 text-muted-foreground" aria-hidden />
        {clubLine ? (
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">
            {clubLine}
          </p>
        ) : null}
        <h1 className="text-2xl font-bold tracking-tight">{t.guardianPendingTitle}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t.guardianPendingBody}
        </p>
      </main>
    );
  }

  if (failure || !shopData) {
    return (
      <ShopUnavailable failure={failure ?? "temporary"} onRetry={() => void load()} />
    );
  }

  const brand = shopData.organization?.brand ?? null;
  const branded = Boolean(brand && (brand.color || brand.logoPath));

  const sellerFirstName =
    shopData.seller.displayName.trim().split(/\s+/)[0] || shopData.seller.displayName;
  const clubName =
    shopData.team?.name || shopData.organization?.name || t.clubFallback;
  const sharePercent = shopData.clubSharePercent ?? null;
  const quickBuyName = quickBuyProduct
    ? (localizedCatalogCopy(quickBuyProduct.slug, locale)?.name ?? quickBuyProduct.name)
        .replace(/^Roots\s+/, "")
    : null;
  const cartHasItems = totalOre > 0;
  const quickBuyCart = quickBuyProduct ? { [quickBuyProduct.id]: 1 } : {};

  const offered = offeredDeliveryTypes(shopData.campaign?.deliveryType, {
    homeDeliveryFeeOre: shopData.shipping?.homeDeliveryFeeOre ?? null,
    freeShippingThresholdOre: shopData.shipping?.freeShippingThresholdOre ?? null,
  });
  const deliveryDate = offered.bulk ? shopData.campaign?.deliveryDate : null;
  const deliveryDay = upcomingDeliveryDay(deliveryDate, locale);

  return (
    <div className="flex min-h-screen flex-col bg-brand-50/30" style={clubThemeVars(brand)}>
      <BreadcrumbJsonLd
        items={[
          { name: t.breadcrumbHome, url: href("/") },
          { name: t.breadcrumbShop, url: href(`/shop/${slug}`) },
          {
            name: shopData.seller.displayName || slug,
            url: href(`/shop/${slug}`),
          },
        ]}
      />
      {/* P3.54 (audit 2026-05-26): emit Product JSON-LD per produkt så
          shop-sidor får samma rich-result-stöd som marketing/produkter.
          URL pekar på marknadsproduktsidan när den finns, annars shoppen. */}
      {shopData.products.map((p) => {
        const copy = localizedCatalogCopy(p.slug, locale);
        return (
          <ProductJsonLd
            key={p.id}
            name={copy?.name ?? p.name}
            description={copy?.description ?? p.description}
            sku={p.sku}
            price={p.priceOre}
            currency={p.currency || "SEK"}
            image={productImage(p.slug)}
            url={productSeoUrl(p.slug, slug)}
          />
        );
      })}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-8 pt-16 lg:pt-8">
        {/* Skälet visas överst i stället för ett fel först i kassan. */}
        {!acceptsOrders && (
          <div
            role="status"
            className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">
                {closedReasonText(
                  t,
                  locale,
                  shopData.closedReason,
                  shopData.campaign
                )}
              </p>
              <p className="mt-1 text-amber-900/80 dark:text-amber-100/80">
                {t.campaignInactiveBody}
              </p>
            </div>
          </div>
        )}

        {itemsRemoved && (
          <p
            role="status"
            className="mb-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100"
          >
            {t.itemsRemoved}
          </p>
        )}

        <section className="mb-8 overflow-hidden rounded-2xl border border-brand-100 bg-background">
          {branded && <div className="club-stripe h-1.5" />}
          <div className={cn("p-6 [overflow-wrap:anywhere] sm:p-8", branded && "club-soft")}>
            <div className="flex items-center gap-4">
              {branded && shopData.organization && (
                <ClubMark
                  brand={brand}
                  name={shopData.organization.name}
                  className="h-14 w-14 sm:h-16 sm:w-16"
                />
              )}
              <p className="club-ink min-w-0 text-xs font-semibold uppercase tracking-[0.14em]">
                {[shopData.team?.name, shopData.organization?.name]
                  .filter(Boolean)
                  .join(" · ") || "Roots"}
              </p>
            </div>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              {shopData.team?.name
                ? tFill(t.sellingFor, {
                    name: shopData.seller.displayName,
                    team: shopData.team.name,
                  })
                : tFill(t.buyFrom, { name: shopData.seller.displayName })}
            </h1>

            {acceptsOrders && quickBuyProduct && quickBuyName ? (
              <div className="mt-5">
                <Button
                  size="lg"
                  className="h-auto min-h-13 w-full whitespace-normal px-4 py-3 sm:w-auto sm:px-8"
                  asChild
                >
                  {cartHasItems ? (
                    <LocaleLink href={`/shop/${slug}/kassa?${toQueryString()}`}>
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      {tFill(t.cartCheckout, { amount: formatKrUnbroken(totalOre, locale) })}
                    </LocaleLink>
                  ) : (
                    <LocaleLink
                      href={`/shop/${slug}/kassa?${cartQueryString(quickBuyCart)}`}
                      onClick={() => replaceCart(quickBuyCart)}
                    >
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      {tFill(t.quickBuy, {
                        name: quickBuyName,
                        price: formatKrUnbroken(quickBuyProduct.priceOre, locale),
                      })}
                    </LocaleLink>
                  )}
                </Button>
                {sharePercent !== null && (
                  <p className="mt-3 flex items-start gap-2 text-sm font-medium">
                    <Heart className="club-ink mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    {cartHasItems
                      ? tFill(t.cartShare, {
                          amount: formatKr(clubShareOre(totalOre, sharePercent), locale),
                          club: clubName,
                        })
                      : tFill(t.quickBuyShare, {
                          amount: formatKr(
                            clubShareOre(quickBuyProduct.priceOre, sharePercent),
                            locale
                          ),
                          product: quickBuyName,
                          club: clubName,
                        })}
                  </p>
                )}
                <a
                  href="#produkter"
                  className="mt-2 inline-block text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  {t.otherProducts}
                </a>
              </div>
            ) : acceptsOrders && sharePercent !== null ? (
              <p className="mt-4 flex items-start gap-2 text-sm font-medium">
                <Heart className="club-ink mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {tFill(t.shareOfPrice, { percent: sharePercent, club: clubName })}
              </p>
            ) : null}

            {shopData.campaign?.story ? (
              <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
                {shopData.campaign.story}
              </p>
            ) : shopData.campaign?.name ? (
              <p className="mt-5 text-sm text-muted-foreground">
                {shopData.campaign.name}
              </p>
            ) : null}

            {shopData.stats.totalSoldOre > 0 ? (
              <div className="mt-6 rounded-xl bg-brand-50/60 px-4 py-3">
                <p className="font-medium">
                  {tFill(t.soldSoFar, {
                    name: sellerFirstName,
                    amount: formatKr(shopData.stats.totalSoldOre, locale),
                  })}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {shopData.stats.orderCount === 1
                    ? t.orderSoFarOne
                    : tFill(t.ordersSoFar, { count: shopData.stats.orderCount })}
                </p>
              </div>
            ) : acceptsOrders ? (
              <p className="mt-6 text-sm text-muted-foreground">
                {tFill(t.firstCustomer, { name: sellerFirstName })}
              </p>
            ) : null}

            {shopData.campaign && (
              <p className="mt-6 text-sm text-muted-foreground">
                {offered.bulk && !offered.home
                  ? t.deliveryBulk
                  : offered.bulk && offered.home
                    ? t.deliveryChoice
                    : offered.home
                      ? t.deliveryDirect
                      : ""}
                {offered.home &&
                shopData.shipping?.homeDeliveryFeeOre &&
                shopData.shipping.freeShippingThresholdOre
                  ? tFill(t.freeShippingOver, {
                      amount: formatKr(
                        shopData.shipping.freeShippingThresholdOre,
                        locale
                      ),
                    })
                  : ""}
              </p>
            )}
            {acceptsOrders && deliveryDay ? (
              <p className="mt-2 text-sm font-medium">
                {tFill(offered.home ? t.deliveryByIfBulk : t.deliveryBy, {
                  name: sellerFirstName,
                  date: deliveryDay,
                })}
              </p>
            ) : acceptsOrders && deliveryDate ? (
              <p className="mt-2 text-sm font-medium">{t.deliveryDayPassed}</p>
            ) : null}
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              {t.aboutRoots}
            </p>
          </div>
        </section>

        {/* Products */}
        <h2 id="produkter" className="mb-4 scroll-mt-6 text-lg font-semibold">
          {t.productsHeading}
        </h2>
        <div className="grid gap-4">
          {sortedProducts.map((product) => {
            const qty = cart[product.id] || 0;
            const imgSrc = productImage(product.slug);
            const isFeatured = product.slug === BUNDLE_SLUG;
            const savingOre = bundleSavingOre[product.slug] ?? 0;
            const copy = localizedCatalogCopy(product.slug, locale);
            const displayName = copy?.name ?? product.name;
            const displayDescription =
              copy?.description ?? product.description;

            return (
              <Card
                key={product.id}
                className={cn(
                  "overflow-hidden",
                  isFeatured && "ring-2 ring-brand-700/25"
                )}
              >
                <div className="flex">
                  <div className="relative h-32 w-24 shrink-0 bg-brand-50 min-[400px]:w-32 sm:h-40 sm:w-40">
                    <Image
                      src={imgSrc}
                      alt={displayName}
                      fill
                      sizes="(min-width: 640px) 160px, 128px"
                      className="object-cover"
                    />
                  </div>
                  <CardContent className="flex min-w-0 flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{displayName}</h3>
                        {isFeatured ? (
                          <Badge
                            variant="secondary"
                            className="bg-brand-700 text-white"
                          >
                            {t.recommended}
                          </Badge>
                        ) : null}
                        {savingOre > 0 && (
                          <Badge
                            variant="secondary"
                            className="bg-brand-100 text-brand-800"
                          >
                            {tFill(t.saveAmount, {
                              amount: formatKr(savingOre, locale),
                            })}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                        {displayDescription}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="whitespace-nowrap text-lg font-semibold">
                        {formatKr(product.priceOre, locale)}
                      </p>
                      {/* MASTERPLAN_01 KC6.1: qty-steppers behöver 44x44
                          så supportern (oftast på mobil) inte trycker
                          på fel knapp i shop-listan. */}
                      {acceptsOrders && (
                        <div className="flex items-center gap-1">
                          {qty > 0 && (
                            <Button
                              size="icon"
                              variant="outline"
                              className="h-11 w-11"
                              onClick={() => updateCart(product.id, -1)}
                              aria-label={tFill(t.removeOne, {
                                name: displayName,
                              })}
                            >
                              <Minus className="h-4 w-4" />
                            </Button>
                          )}
                          {qty > 0 && (
                            <span
                              className="min-w-[2rem] text-center text-sm font-medium tabular-nums"
                              aria-live="polite"
                              aria-atomic="true"
                            >
                              {qty}
                            </span>
                          )}
                          <Button
                            size="icon"
                            variant={qty > 0 ? "outline" : "default"}
                            className="h-11 w-11"
                            onClick={() => updateCart(product.id, 1)}
                            aria-label={tFill(t.addOne, { name: displayName })}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </div>
              </Card>
            );
          })}
        </div>
      </main>

      {/* Följer med längst ned men stannar ovanför sidfoten, så att villkor och
          kontakt går att nå med varor i korgen. */}
      {totalItems > 0 && acceptsOrders && (
        <div
          className="sticky bottom-0 z-10 border-t bg-background/95 backdrop-blur-sm"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="text-sm text-muted-foreground">
                {tFill(totalItems === 1 ? t.productOne : t.productMany, {
                  count: totalItems,
                })}
              </p>
              <p className="whitespace-nowrap text-lg font-semibold">
                {formatKr(totalOre, locale)}
              </p>
            </div>
            <Button size="lg" className="max-[359px]:px-5" asChild>
              <LocaleLink href={`/shop/${slug}/kassa?${toQueryString()}`}>
                <ShoppingBag className="mr-2 h-4 w-4" />
                {t.checkout}
              </LocaleLink>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
