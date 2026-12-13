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
import { ArrowLeft, Loader2, Lock, Package, Plus, Truck } from "lucide-react";
import { LocaleLink } from "@/components/locale-link";
import { getBrowserApiBase } from "@/lib/api-base";
import { apiFetch, rootsFetch } from "@/lib/api";
import { useCart } from "@/lib/use-cart";
import { formatKr } from "@/lib/format";
import {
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
  isGuardianPendingShop,
  type ShopClosedReason,
} from "@/lib/shop-ordering";

const API_URL = getBrowserApiBase();

interface CheckoutProduct {
  id: string;
  slug?: string;
  name: string;
  priceOre: number;
}

function localizedProductName(
  product: CheckoutProduct,
  locale: "sv" | "en"
): string {
  const slug = product.slug;
  if (slug && slug in productDict) {
    return productDict[slug as ProductSlug][locale].name;
  }
  return product.name;
}

interface CheckoutShop {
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
const POSTAL_PATTERN = /^\d{5}$/;

const buyerStorageKey = (slug: string) => `roots.buyer:${slug}`;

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
  const [shopError, setShopError] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryType, setDeliveryType] = useState<"BULK" | "DIRECT">("BULK");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [note, setNote] = useState("");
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
      if (event.persisted) idempotencyKeyRef.current = newIdempotencyKey();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Namn och e-post finns kvar i fliken, så att den som avbryter betalningen
  // hos Stripe och kommer tillbaka inte behöver skriva dem igen.
  const [buyerHydrated, setBuyerHydrated] = useState(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(buyerStorageKey(slug));
      const saved = raw ? (JSON.parse(raw) as { name?: unknown; email?: unknown }) : null;
      if (typeof saved?.name === "string") {
        const name = saved.name;
        setCustomerName((prev) => prev || name);
      }
      if (typeof saved?.email === "string") {
        const email = saved.email;
        setCustomerEmail((prev) => prev || email);
      }
    } catch {
      /* privat läge eller trasigt värde: fälten börjar tomma */
    }
    setBuyerHydrated(true);
  }, [slug]);
  useEffect(() => {
    if (!buyerHydrated) return;
    try {
      sessionStorage.setItem(
        buyerStorageKey(slug),
        JSON.stringify({ name: customerName, email: customerEmail })
      );
    } catch {
      /* privat läge */
    }
  }, [buyerHydrated, slug, customerName, customerEmail]);

  // MASTERPLAN_01 KC4.1: hydra från sessionStorage när URL saknar
  // ?item_*. Tidigare visade kassan "tom varukorg" vid refresh /
  // bookmark / direkt-länk trots persisterad cart. URL-params vinner
  // när de finns (delade länkar med ?item_X=Y ska respekteras).
  const { cart, hydrated } = useCart(slug);

  const urlItems = useMemo(() => {
    return Array.from(searchParams.entries())
      .filter(([key]) => key.startsWith("item_"))
      .map(([key, val]) => ({
        productId: key.replace("item_", ""),
        qty: parseInt(val, 10),
      }))
      .filter((i) => Number.isFinite(i.qty) && i.qty > 0);
  }, [searchParams]);

  const items = useMemo(() => {
    if (urlItems.length > 0) return urlItems;
    if (!hydrated) return [];
    return Object.entries(cart)
      .map(([productId, qty]) => ({ productId, qty }))
      .filter((i) => Number.isFinite(i.qty) && i.qty > 0);
  }, [urlItems, cart, hydrated]);

  const loadShop = useCallback(async () => {
    setShopError(false);
    try {
      const res = await rootsFetch(`${API_URL}/v1/shop/by-slug/${slug}`);
      if (!res.ok) {
        setShopError(true);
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
      setShopError(true);
    }
  }, [slug]);

  useEffect(() => {
    void loadShop();
  }, [loadShop]);

  const resolvedLines = shopData
    ? items
        .map((line) => {
          const p = shopData.products.find((p) => p.id === line.productId);
          if (!p) return null;
          return {
            productId: p.id,
            name: localizedProductName(p, locale),
            qty: line.qty,
            unitPriceOre: p.priceOre,
            totalOre: p.priceOre * line.qty,
          };
        })
        .filter((l): l is NonNullable<typeof l> => l !== null)
    : [];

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

  function validate(): FieldErrors {
    const errs: FieldErrors = {};
    if (!customerName.trim()) errs.name = t.errorName;
    const email = customerEmail.trim();
    if (!email) errs.email = t.errorEmailMissing;
    else if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      errs.email = t.errorEmailInvalid;
    }
    if (deliveryType === "DIRECT") {
      if (addressLine1.trim().length < 2) errs.address = t.errorAddress;
      if (!POSTAL_PATTERN.test(postalCode.replace(/\s+/g, ""))) {
        errs.postalCode = t.errorPostal;
      }
      if (city.trim().length < 2) errs.city = t.errorCity;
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
            items,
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
        return;
      }

      const checkoutUrl = res.data?.checkoutUrl;
      if (!checkoutUrl || !/^https?:\/\//i.test(checkoutUrl)) {
        rotateIdempotencyKey();
        setError(t.checkoutInitFailed);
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
      window.location.href = checkoutUrl;
    } catch {
      rotateIdempotencyKey();
      setError(t.errorServer);
    } finally {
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

  return (
    <div className="min-h-screen bg-brand-50/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          <LocaleLink
            href={`/shop/${slug}`}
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
            </CardHeader>
            <CardContent className="space-y-3">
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
                          <p className="truncate font-medium">{l.name}</p>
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
                        {formatKr(vatOre, locale)}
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
            <>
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

                  {/* Ett leveranssätt visas som text. Två blir ett val nedan. */}
                  {!(bulkOffered && homeOffered) && (bulkOffered || homeOffered) && (
                    <div className="flex items-start gap-3 rounded-lg bg-brand-50/60 p-3 text-sm">
                      {bulkOffered ? (
                        <Package className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      ) : (
                        <Truck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      )}
                      <p>
                        <span className="font-medium">
                          {bulkOffered ? t.bulkTitle : t.homeTitle}
                        </span>
                        <span className="text-muted-foreground">
                          {" · "}
                          {bulkOffered ? t.bulkHint : homeHint}
                        </span>
                      </p>
                    </div>
                  )}

                  {showExtras ? (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="phone">{t.phoneLabel}</Label>
                        <Input
                          id="phone"
                          type="tel"
                          autoComplete="tel"
                          inputMode="tel"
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
                          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                            deliveryType === "BULK"
                              ? "border-brand-700 bg-brand-50/50"
                              : "hover:border-brand-300"
                          }`}
                        >
                          <Package className="mt-0.5 h-5 w-5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">{t.bulkTitle}</p>
                            <p className="text-xs text-muted-foreground">
                              {t.bulkHint}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeliveryType("DIRECT")}
                          aria-pressed={deliveryType === "DIRECT"}
                          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                            deliveryType === "DIRECT"
                              ? "border-brand-700 bg-brand-50/50"
                              : "hover:border-brand-300"
                          }`}
                        >
                          <Truck className="mt-0.5 h-5 w-5 shrink-0" />
                          <div>
                            <p className="font-medium text-sm">{t.homeTitle}</p>
                            <p className="text-xs text-muted-foreground">{homeHint}</p>
                          </div>
                        </button>
                      </div>
                    )}

                    {deliveryType === "DIRECT" && homeOffered && (
                      <div className="space-y-3 animate-fade-in">
                        <div className="space-y-2">
                          <Label htmlFor="address">{t.addressLabel}</Label>
                          <Input
                            id="address"
                            required
                            autoComplete="street-address"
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
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-2">
                            <Label htmlFor="postalCode">{t.postalLabel}</Label>
                            <Input
                              id="postalCode"
                              required
                              autoComplete="postal-code"
                              inputMode="numeric"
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
            </>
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
