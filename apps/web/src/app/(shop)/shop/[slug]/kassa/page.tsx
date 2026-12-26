"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  Loader2,
  Lock,
  Package,
  Plus,
  Truck,
} from "lucide-react";
import { LocaleLink } from "@/components/locale-link";
import { getBrowserApiBase } from "@/lib/api-base";
import { apiFetch, rootsFetch } from "@/lib/api";
import { cartFromQuery, keepSoldItems, useCart } from "@/lib/use-cart";
import { formatKr } from "@/lib/format";
import { formatKrExact } from "@/lib/association-overview";
import { buyerStorageKey, parseSavedBuyer, type CheckoutBuyer } from "@/lib/checkout-buyer";
import { cn } from "@/lib/utils";
import {
  CHECKOUT_FIELD_MAX,
  isDeliverableAddress,
  isMissingHouseNumber,
  isSwedishPostalCode,
  isTownName,
  offeredDeliveryTypes,
  oreLeftToFreeShipping,
  shippingOreForOrder,
  vatOfGrossOre,
  type ShippingSettings,
} from "@roots/contracts";
import { shop } from "@/i18n/dictionaries/shop";
import { products as productDict } from "@/i18n/dictionaries/products";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import type { ProductSlug } from "@/i18n/get-dictionary";
import {
  closedReasonText,
  fetchFailure,
  isGuardianPendingShop,
  supportedClubLine,
  type FetchFailure,
  type ShopClosedReason,
} from "@/lib/shop-ordering";
import { ShopUnavailable } from "../shop-unavailable";
import { keepOnLanguageSwitch } from "@/lib/keep-form";
import type { Locale } from "@/i18n/config";

const API_URL = getBrowserApiBase();

interface CheckoutProduct {
  id: string;
  slug?: string;
  name: string;
  priceOre: number;
}

function localizedProductName(
  product: CheckoutProduct,
  locale: Locale
): string {
  const slug = product.slug;
  if (slug && slug in productDict) {
    return productDict[slug as ProductSlug][locale].name;
  }
  return product.name;
}

interface CheckoutShop {
  seller?: { displayName: string } | null;
  team?: { name: string } | null;
  organization?: { name: string } | null;
  products: CheckoutProduct[];
  campaign: {
    status: string;
    deliveryType?: string | null;
    startDate?: string;
    endDate?: string;
  } | null;
  /** Kassans spärrar räknade av API:t. Saknas fältet gäller kampanjens status. */
  acceptsOrders?: boolean;
  closedReason?: ShopClosedReason | null;
  /** Roots fraktinställning vid hemleverans. Saknas avgift går hemleverans inte att välja. */
  shipping?: {
    homeDeliveryAvailable: boolean;
    homeDeliveryFeeOre: number | null;
    freeShippingThresholdOre: number | null;
  } | null;
}

type FieldKey = "name" | "email" | "address" | "postalCode" | "city";
type FieldErrors = Partial<Record<FieldKey, string>>;

/** Fältens id, i den ordning de står i formuläret. Första felet får fokus. */
const FIELD_ORDER: FieldKey[] = ["name", "email", "address", "postalCode", "city"];

// Samma kontroller som POST /v1/checkout/create gör, så att felet syns vid
// fältet i stället för som ett svar från servern.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// En ring och inte en kantfärg: globals.css sätter kantfärgen på alla element
// utanför Tailwinds lager, så border-färger från klasser slår inte igenom.
const INVALID_FIELD = "ring-2 ring-destructive/50";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

// P2.28 (audit 2026-05-26): useSearchParams kräver <Suspense>-wrap i
// Next 15. Default-exporten wrappar, inner-componenten gör jobbet.
function newIdempotencyKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function CheckoutPage() {
  const { locale } = useLocale();
  const t = shop.checkout[locale];

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-brand-50/30">
          <main className="mx-auto max-w-2xl px-4 py-16 text-center text-muted-foreground">
            {t.loading}
          </main>
        </div>
      }
    >
      <CheckoutPageInner />
    </Suspense>
  );
}

function CheckoutPageInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params.slug as string;
  const { locale } = useLocale();
  const t = shop.checkout[locale];

  const [shopData, setShopData] = useState<CheckoutShop | null>(null);
  const [shopFailure, setShopFailure] = useState<FetchFailure | null>(null);
  const shopError = shopFailure !== null;

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryType, setDeliveryType] = useState<"BULK" | "DIRECT">("BULK");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [note, setNote] = useState("");
  const [addressLeft, setAddressLeft] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const paymentCancelled = searchParams.get("cancelled") === "1";
  const idempotencyKeyRef = useRef(newIdempotencyKey());
  // Nyckeln hindrar dubbla ordrar vid dubbelklick. Efter ett misslyckat
  // försök, eller när webbläsaren visar kassan ur minnet efter Stripe, finns
  // ingen giltig session att återanvända — då behövs en ny nyckel.
  const rotateIdempotencyKey = () => {
    idempotencyKeyRef.current = newIdempotencyKey();
  };
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      idempotencyKeyRef.current = newIdempotencyKey();
      setLoading(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Uppgifterna finns kvar i fliken, så att den som avbryter betalningen hos
  // Stripe och kommer tillbaka har samma leverans och inget att skriva om.
  const [buyerHydrated, setBuyerHydrated] = useState(false);
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(buyerStorageKey(slug));
    } catch {
      /* privat läge: fälten börjar tomma */
    }
    const saved = parseSavedBuyer(raw);
    setCustomerName((prev) => prev || saved.name);
    setCustomerEmail((prev) => prev || saved.email);
    setCustomerPhone((prev) => prev || saved.phone);
    setNote((prev) => prev || saved.note);
    setAddressLine1((prev) => prev || saved.address);
    setPostalCode((prev) => prev || saved.postalCode);
    setCity((prev) => prev || saved.city);
    if (saved.deliveryType === "DIRECT") setDeliveryType("DIRECT");
    if (saved.phone || saved.note) setShowExtras(true);
    setBuyerHydrated(true);
  }, [slug]);
  useEffect(() => {
    if (!buyerHydrated) return;
    const buyer: CheckoutBuyer = {
      name: customerName,
      email: customerEmail,
      phone: customerPhone,
      note,
      deliveryType,
      address: addressLine1,
      postalCode,
      city,
    };
    try {
      sessionStorage.setItem(buyerStorageKey(slug), JSON.stringify(buyer));
    } catch {
      /* privat läge */
    }
  }, [
    buyerHydrated,
    slug,
    customerName,
    customerEmail,
    customerPhone,
    note,
    deliveryType,
    addressLine1,
    postalCode,
    city,
  ]);

  // MASTERPLAN_01 KC4.1: hydra från sessionStorage när URL saknar
  // ?item_*. Tidigare visade kassan "tom varukorg" vid refresh /
  // bookmark / direkt-länk trots persisterad cart. URL-params vinner
  // när de finns (delade länkar med ?item_X=Y ska respekteras).
  const { cart, replace: replaceCart, hydrated } = useCart(slug);

  const checkoutCart = useMemo(() => {
    const fromUrl = cartFromQuery(searchParams.entries());
    return Object.keys(fromUrl).length > 0 ? fromUrl : cart;
  }, [searchParams, cart]);

  const loadShop = useCallback(async () => {
    setShopFailure(null);
    try {
      const res = await rootsFetch(`${API_URL}/v1/shop/by-slug/${slug}`);
      if (!res.ok) {
        setShopFailure(fetchFailure(res.status));
        return;
      }
      const data: unknown = await res.json();
      if (isGuardianPendingShop(data)) {
        // Svaret saknar produkter och kampanj. Kassan visar skälet och
        // tar inte emot något.
        setShopData({
          products: [],
          campaign: null,
          acceptsOrders: false,
          closedReason: data.reason,
          shipping: null,
        });
        return;
      }
      setShopData(data as CheckoutShop);
    } catch {
      setShopFailure(fetchFailure(null));
    }
  }, [slug]);

  useEffect(() => {
    void loadShop();
  }, [loadShop]);

  // Bara varor som butiken säljer visas, räknas och beställs.
  const soldCart = keepSoldItems(checkoutCart, shopData?.products.map((p) => p.id) ?? []);
  const resolvedLines = (shopData?.products ?? [])
    .filter((p) => soldCart[p.id] > 0)
    .map((p) => ({
      productId: p.id,
      name: localizedProductName(p, locale),
      qty: soldCart[p.id],
      unitPriceOre: p.priceOre,
      totalOre: p.priceOre * soldCart[p.id],
    }));
  const itemsRemoved =
    (shopData?.products.length ?? 0) > 0 &&
    Object.keys(soldCart).length < Object.keys(checkoutCart).length;

  const subtotalOre = resolvedLines.reduce((s, l) => s + l.totalOre, 0);

  // MASTERPLAN_01 KC4.2: frakten räknas med samma funktion som API:t
  // använder när ordern skapas, så kunden ser det belopp som sedan dras.
  const shippingSettings: ShippingSettings = {
    homeDeliveryFeeOre: shopData?.shipping?.homeDeliveryFeeOre ?? null,
    freeShippingThresholdOre: shopData?.shipping?.freeShippingThresholdOre ?? null,
  };
  const { bulk: bulkOffered, home: homeOffered } = offeredDeliveryTypes(
    shopData?.campaign?.deliveryType,
    shippingSettings
  );
  const noDeliveryOffered = shopData !== null && !bulkOffered && !homeOffered;

  useEffect(() => {
    if (!shopData) return;
    if (deliveryType === "DIRECT" && !homeOffered && bulkOffered) {
      setDeliveryType("BULK");
    } else if (deliveryType === "BULK" && !bulkOffered && homeOffered) {
      setDeliveryType("DIRECT");
    }
  }, [shopData, deliveryType, homeOffered, bulkOffered]);

  const shippingFee = shippingSettings.homeDeliveryFeeOre;
  const shippingThreshold = shippingSettings.freeShippingThresholdOre;
  const shippingOre =
    shippingOreForOrder(shippingSettings, { deliveryType, goodsOre: subtotalOre }) ?? 0;
  const leftToFreeShippingOre =
    deliveryType === "DIRECT"
      ? oreLeftToFreeShipping(shippingSettings, subtotalOre)
      : null;
  const totalOre = subtotalOre + shippingOre;
  // Priserna är inklusive moms. Samma helper som API:t och orderbekräftelsen
  // använder, så kunden, Stripe och bokföringen ser samma öre.
  const vatOre = vatOfGrossOre(totalOre);
  const acceptsOrders =
    shopData?.acceptsOrders ?? shopData?.campaign?.status === "ACTIVE";
  // Ett tryck innan butiken hunnit laddas fick tidigare inget svar alls.
  const shopPending = shopData === null && !shopError;
  const storefrontCopy = shop.storefront[locale];
  const clubLine = supportedClubLine(shopData?.team?.name, shopData?.organization?.name);

  function validate(): FieldErrors {
    const errs: FieldErrors = {};
    if (!customerName.trim()) errs.name = t.errorName;
    const email = customerEmail.trim();
    if (!email) errs.email = t.errorEmailMissing;
    else if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      errs.email = t.errorEmailInvalid;
    }
    if (deliveryType === "DIRECT") {
      if (!isDeliverableAddress(addressLine1)) errs.address = t.errorAddress;
      if (!isSwedishPostalCode(postalCode)) errs.postalCode = t.errorPostal;
      if (!isTownName(city)) errs.city = t.errorCity;
    }
    return errs;
  }

  const clearFieldError = (key: FieldKey) =>
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (!shopData) {
      // Knappen är spärrad tills butiken laddats; hit kommer bara ett fel.
      setError(t.shopLoadFailed);
      if (shopError) void loadShop();
      return;
    }
    if (!acceptsOrders || noDeliveryOffered) return;
    if (resolvedLines.length === 0) {
      setError(t.emptyCart);
      return;
    }
    const errs = validate();
    setFieldErrors(errs);
    const firstInvalid = FIELD_ORDER.find((key) => errs[key]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }
    setLoading(true);

    try {
      // apiFetch attaches the CSRF token + credentials cookie so the API's
      // CSRF middleware in production accepts the POST.
      const res = await apiFetch<{
        checkoutUrl?: string;
        error?: string;
        orderId?: string;
        viewToken?: string;
      }>(
        "/v1/checkout/create",
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKeyRef.current },
          body: {
            sellerSlug: slug,
            customerName: customerName.trim(),
            customerEmail: customerEmail.trim(),
            customerPhone: customerPhone.trim() || undefined,
            deliveryType,
            shippingAddressLine1:
              deliveryType === "DIRECT" ? addressLine1 : undefined,
            shippingCity: deliveryType === "DIRECT" ? city : undefined,
            shippingPostalCode:
              deliveryType === "DIRECT" ? postalCode : undefined,
            items: resolvedLines.map(({ productId, qty }) => ({ productId, qty })),
            note: note.trim() || undefined,
            locale,
            // Köparen godkänner villkoren genom att trycka på knappen, och
            // raden ovanför knappen säger det. Servern sparar tidpunkt och
            // villkorsversion på ordern.
            acceptTerms: true,
          },
        }
      );

      if (!res.ok) {
        rotateIdempotencyKey();
        setError(res.data?.error || t.errorGeneric);
        setLoading(false);
        return;
      }

      const checkoutUrl = res.data?.checkoutUrl;
      if (!checkoutUrl || !/^https?:\/\//i.test(checkoutUrl)) {
        rotateIdempotencyKey();
        setError(t.checkoutInitFailed);
        setLoading(false);
        return;
      }
      if (res.data.orderId && res.data.viewToken) {
        try {
          sessionStorage.setItem(
            `roots.orderView.${res.data.orderId}`,
            res.data.viewToken
          );
        } catch {
          /* private mode — Stripe-URL bär token */
        }
      }
      // Länken tillbaka från Stripe bär inga varor. Kassan läser dem då ur
      // korgen, även när köparen kom hit med varorna i adressen.
      replaceCart(soldCart);
      // Formuläret är låst tills webbläsaren lämnat sidan, så att det som
      // visas är det som betalas. Avbryts övergången låses det upp igen.
      window.location.href = checkoutUrl;
      window.setTimeout(() => setLoading(false), 15_000);
    } catch {
      rotateIdempotencyKey();
      setError(t.errorServer);
      setLoading(false);
    }
  }

  const homeHint =
    shippingFee === null
      ? t.homeHint
      : shippingFee === 0
        ? t.homeHintFree
        : shippingThreshold !== null
          ? tFill(t.homeHintFeeFreeOver, {
              amount: formatKr(shippingFee, locale),
              threshold: formatKr(shippingThreshold, locale),
            })
          : tFill(t.homeHintFee, { amount: formatKr(shippingFee, locale) });

  const singleDelivery = (
    <div className="flex items-start gap-3 rounded-lg bg-brand-50/60 p-3 text-sm">
      {bulkOffered ? (
        <Package className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      ) : (
        <Truck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      )}
      <p>
        <span className="font-medium">{bulkOffered ? t.bulkTitle : t.homeTitle}</span>
        <span className="text-muted-foreground">
          {" · "}
          {bulkOffered ? t.bulkHint : homeHint}
        </span>
      </p>
    </div>
  );

  if (shopFailure === "not-found" || shopFailure === "closed") {
    return <ShopUnavailable failure={shopFailure} onRetry={() => void loadShop()} />;
  }

  return (
    <div className="min-h-screen bg-brand-50/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          <LocaleLink
            href={`/shop/${slug}`}
            onClick={() => {
              if (resolvedLines.length > 0) replaceCart(soldCart);
            }}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.back}
          </LocaleLink>
          <h1 className="text-lg font-semibold">{t.title}</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {paymentCancelled && !error && (
          <div
            role="status"
            className="mb-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900"
          >
            {t.paymentCancelled}
          </div>
        )}

        <form
          ref={keepOnLanguageSwitch}
          onSubmit={handleCheckout}
          noValidate
          className="space-y-6"
          onKeyDown={(e) => {
            // Villkoren godkänns genom att köparen trycker på betalknappen,
            // där villkorsraden står. Enter i ett fält flyttar dit i stället
            // för att skicka direkt.
            if (e.key !== "Enter" || (e.target as HTMLElement).tagName !== "INPUT") return;
            e.preventDefault();
            const pay = document.getElementById("checkout-pay");
            pay?.scrollIntoView({ block: "center", behavior: "smooth" });
            pay?.focus();
          }}
        >
          {/* Order summary — the supporter can verify what they are about
              to pay for before being redirected to Stripe. */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t.orderSummary}</CardTitle>
              {clubLine && (
                <div className="flex items-start gap-2 pt-1 text-sm">
                  <Heart className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-medium">{tFill(t.supporting, { club: clubLine })}</p>
                    {shopData?.seller?.displayName && (
                      <p className="text-muted-foreground">
                        {tFill(t.supportingVia, { name: shopData.seller.displayName })}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {itemsRemoved && (
                <p
                  role="status"
                  className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900"
                >
                  {storefrontCopy.itemsRemoved}
                </p>
              )}
              {/* KC4.1: medan vi väntar på hydrate/shop-fetch, visa
                  loader istället för en falsk "tom"-skylt — det är en
                  jättevanlig felkälla att se "Din varukorg är tom"
                  blink-fram precis innan items dyker upp. */}
              {shopError ? (
                <div className="space-y-3">
                  <p className="text-sm text-destructive">{t.shopLoadFailed}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void loadShop()}
                  >
                    {t.retry}
                  </Button>
                </div>
              ) : !hydrated || !shopData ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t.fetchingCart}
                </div>
              ) : resolvedLines.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t.emptyCart}{" "}
                  <LocaleLink
                    href={`/shop/${slug}`}
                    className="underline underline-offset-2"
                  >
                    {t.backToShop}
                  </LocaleLink>
                  .
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-border text-sm">
                    {resolvedLines.map((l) => (
                      <li
                        key={l.productId}
                        className="flex items-start justify-between gap-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="break-words font-medium">{l.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {tFill(t.lineQtyPrice, {
                              qty: l.qty,
                              amount: formatKr(l.unitPriceOre, locale),
                            })}
                          </p>
                        </div>
                        <p className="shrink-0 font-medium tabular-nums">
                          {formatKr(l.totalOre, locale)}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <Separator />
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>{t.subtotal}</span>
                      <span className="tabular-nums">
                        {formatKr(subtotalOre, locale)}
                      </span>
                    </div>
                    {deliveryType === "DIRECT" && homeOffered && (
                      <>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>
                            {t.shippingHome}
                            {shippingOre === 0 &&
                            shippingFee !== null &&
                            shippingFee > 0 &&
                            shippingThreshold !== null ? (
                              <span className="ml-1 text-xs">
                                {tFill(t.freeOver, {
                                  amount: formatKr(shippingThreshold, locale),
                                })}
                              </span>
                            ) : null}
                          </span>
                          <span className="tabular-nums">
                            {shippingOre === 0
                              ? t.shippingFree
                              : formatKr(shippingOre, locale)}
                          </span>
                        </div>
                        {leftToFreeShippingOre !== null && (
                          <p className="text-xs text-brand-700">
                            {tFill(t.leftToFreeShipping, {
                              amount: formatKr(leftToFreeShippingOre, locale),
                            })}
                          </p>
                        )}
                      </>
                    )}
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>{t.vatIncluded}</span>
                      <span className="tabular-nums">
                        {formatKrExact(vatOre, locale)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-semibold">
                      <span>{t.totalToPay}</span>
                      <span className="tabular-nums">
                        {formatKr(totalOre, locale)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {(!shopData || acceptsOrders) && (
            <fieldset disabled={loading} className="min-w-0 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t.yourDetails}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* MASTERPLAN_01 KC6.7: autoComplete-tokens enligt WHATWG.
                      På iOS/Android fyller browsern PII automatiskt — på
                      mobil där supportrar konverterar är det skillnaden
                      mellan 30 s checkout och abandon. */}
                  <div className="space-y-2">
                    <Label htmlFor="name">{t.nameLabel}</Label>
                    <Input
                      id="name"
                      required
                      autoComplete="name"
                      maxLength={CHECKOUT_FIELD_MAX.customerName}
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        clearFieldError("name");
                      }}
                      placeholder={t.namePlaceholder}
                      aria-invalid={fieldErrors.name ? true : undefined}
                      aria-describedby={fieldErrors.name ? "name-error" : undefined}
                      className={fieldErrors.name ? INVALID_FIELD : undefined}
                    />
                    <FieldError id="name-error" message={fieldErrors.name} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">{t.emailLabel}</Label>
                    <Input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      inputMode="email"
                      maxLength={CHECKOUT_FIELD_MAX.customerEmail}
                      value={customerEmail}
                      onChange={(e) => {
                        setCustomerEmail(e.target.value);
                        clearFieldError("email");
                      }}
                      placeholder={t.emailPlaceholder}
                      aria-invalid={fieldErrors.email ? true : undefined}
                      aria-describedby={fieldErrors.email ? "email-error" : undefined}
                      className={fieldErrors.email ? INVALID_FIELD : undefined}
                    />
                    <FieldError id="email-error" message={fieldErrors.email} />
                  </div>

                  {/* Ett leveranssätt visas som text. Två blir ett val nedan, och
                      hemleverans står ovanför adressen. */}
                  {bulkOffered && !homeOffered && singleDelivery}

                  {showExtras ? (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="phone">{t.phoneLabel}</Label>
                        <Input
                          id="phone"
                          type="tel"
                          autoComplete="tel"
                          inputMode="tel"
                          maxLength={CHECKOUT_FIELD_MAX.customerPhone}
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder={t.phonePlaceholder}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="note">{t.noteTitle}</Label>
                        <Input
                          id="note"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder={t.notePlaceholder}
                        />
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowExtras(true)}
                      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    >
                      <Plus className="h-4 w-4" aria-hidden />
                      {t.addPhoneOrNote}
                    </button>
                  )}
                </CardContent>
              </Card>

              {(noDeliveryOffered ||
                (bulkOffered && homeOffered) ||
                (deliveryType === "DIRECT" && homeOffered)) && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">{t.delivery}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {noDeliveryOffered && (
                      <p className="text-pretty rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        {t.noDeliveryAvailable}
                      </p>
                    )}
                    {bulkOffered && homeOffered && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setDeliveryType("BULK")}
                          aria-pressed={deliveryType === "BULK"}
                          className={cn(
                            "flex items-start gap-3 rounded-xl border p-4 text-left transition-all disabled:opacity-60",
                            deliveryType === "BULK"
                              ? "bg-brand-50 ring-2 ring-brand-700"
                              : "hover:bg-brand-50/50"
                          )}
                        >
                          <Package className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-sm">{t.bulkTitle}</p>
                            <p className="text-xs text-muted-foreground">
                              {t.bulkHint}
                            </p>
                          </div>
                          {deliveryType === "BULK" && (
                            <CheckCircle2
                              className="mt-0.5 h-5 w-5 shrink-0 text-brand-700"
                              aria-hidden
                            />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeliveryType("DIRECT")}
                          aria-pressed={deliveryType === "DIRECT"}
                          className={cn(
                            "flex items-start gap-3 rounded-xl border p-4 text-left transition-all disabled:opacity-60",
                            deliveryType === "DIRECT"
                              ? "bg-brand-50 ring-2 ring-brand-700"
                              : "hover:bg-brand-50/50"
                          )}
                        >
                          <Truck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-sm">{t.homeTitle}</p>
                            <p className="text-xs text-muted-foreground">{homeHint}</p>
                          </div>
                          {deliveryType === "DIRECT" && (
                            <CheckCircle2
                              className="mt-0.5 h-5 w-5 shrink-0 text-brand-700"
                              aria-hidden
                            />
                          )}
                        </button>
                      </div>
                    )}

                    {homeOffered && !bulkOffered && singleDelivery}

                    {deliveryType === "DIRECT" && homeOffered && (
                      <div className="space-y-3 animate-fade-in">
                        <div className="space-y-2">
                          <Label htmlFor="address">{t.addressLabel}</Label>
                          <Input
                            id="address"
                            required
                            autoComplete="street-address"
                            maxLength={CHECKOUT_FIELD_MAX.shippingAddressLine1}
                            onBlur={() => setAddressLeft(true)}
                            value={addressLine1}
                            onChange={(e) => {
                              setAddressLine1(e.target.value);
                              clearFieldError("address");
                            }}
                            placeholder={t.addressPlaceholder}
                            aria-invalid={fieldErrors.address ? true : undefined}
                            aria-describedby={fieldErrors.address ? "address-error" : undefined}
                            className={fieldErrors.address ? INVALID_FIELD : undefined}
                          />
                          <FieldError id="address-error" message={fieldErrors.address} />
                          {addressLeft && isMissingHouseNumber(addressLine1) && (
                            <p role="status" className="text-sm text-amber-800">
                              {t.addressNoNumber}
                            </p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-2">
                            <Label htmlFor="postalCode">{t.postalLabel}</Label>
                            <Input
                              id="postalCode"
                              required
                              autoComplete="postal-code"
                              inputMode="numeric"
                              maxLength={CHECKOUT_FIELD_MAX.shippingPostalCode}
                              value={postalCode}
                              onChange={(e) => {
                                setPostalCode(e.target.value);
                                clearFieldError("postalCode");
                              }}
                              placeholder="123 45"
                              aria-invalid={fieldErrors.postalCode ? true : undefined}
                              aria-describedby={
                                fieldErrors.postalCode ? "postalCode-error" : undefined
                              }
                              className={fieldErrors.postalCode ? INVALID_FIELD : undefined}
                            />
                            <FieldError id="postalCode-error" message={fieldErrors.postalCode} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="city">{t.cityLabel}</Label>
                            <Input
                              id="city"
                              required
                              autoComplete="address-level2"
                              maxLength={CHECKOUT_FIELD_MAX.shippingCity}
                              value={city}
                              onChange={(e) => {
                                setCity(e.target.value);
                                clearFieldError("city");
                              }}
                              placeholder={t.cityPlaceholder}
                              aria-invalid={fieldErrors.city ? true : undefined}
                              aria-describedby={fieldErrors.city ? "city-error" : undefined}
                              className={fieldErrors.city ? INVALID_FIELD : undefined}
                            />
                            <FieldError id="city-error" message={fieldErrors.city} />
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </fieldset>
          )}

          {error && (
            <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {shopData && !acceptsOrders ? (
            <p
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100"
            >
              {closedReasonText(
                storefrontCopy,
                locale,
                shopData.closedReason,
                shopData.campaign
              )}
            </p>
          ) : !noDeliveryOffered ? (
            <div className="space-y-3">
              {/* Villkoren godkänns med knappen. Länkarna öppnas i ny flik så
                  att kassan finns kvar. */}
              <p className="text-center text-xs leading-relaxed text-muted-foreground">
                {t.termsPrefix}
                <LocaleLink
                  href="/villkor"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-foreground"
                >
                  {t.termsLink}
                </LocaleLink>
                {t.termsAnd}
                <LocaleLink
                  href="/integritet"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-foreground"
                >
                  {t.privacyLink}
                </LocaleLink>
                {t.termsSuffix}
              </p>
              <Button
                id="checkout-pay"
                type="submit"
                size="lg"
                className="h-auto min-h-13 w-full whitespace-normal px-4 py-3"
                disabled={loading || shopPending}
              >
                {loading || shopPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {shopPending ? t.loading : t.preparing}
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" aria-hidden />
                    {resolvedLines.length > 0
                      ? tFill(t.goToPaymentAmount, {
                          amount: formatKr(totalOre, locale),
                        })
                      : t.goToPayment}
                  </>
                )}
              </Button>
              {hasFieldErrors && (
                <p role="alert" className="text-center text-sm text-destructive">
                  {t.fixFields}
                </p>
              )}
            </div>
          ) : null}
        </form>
      </main>
    </div>
  );
}
