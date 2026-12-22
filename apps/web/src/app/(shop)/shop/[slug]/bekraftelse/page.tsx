"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  Share2,
  Smartphone,
} from "lucide-react";
import { LocaleLink } from "@/components/locale-link";
import { getBrowserApiBase } from "@/lib/api-base";
import { rootsFetch } from "@/lib/api";
import { useCart } from "@/lib/use-cart";
import { formatKr } from "@/lib/format";
import { shop } from "@/i18n/dictionaries/shop";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import { buyerStorageKey } from "@/lib/checkout-buyer";
import { clubShareOre, fetchFailure, supportedClubLine } from "@/lib/shop-ordering";

const API_URL = getBrowserApiBase();

interface OrderConfirmation {
  orderId: string;
  status: string;
  totalOre: number;
  customerName: string;
  customerEmail: string;
  /**
   * P1.5 (audit 2026-05-26): signerad token vi behöver för att
   * öppna `/shop/[slug]/order/[orderId]?t=…` — annars 401.
   */
  viewToken?: string;
}

/**
 * MASTERPLAN_01 KC4: error-state måste branchas så supportern får
 * användbar feedback istället för en generic "något gick fel".
 *   - missing order-id → "Ogiltig länk"
 *   - 404 → "Vi hittade ingen order"
 *   - 5xx / network, först när alla försök är slut → "Du behöver inte
 *     betala igen" och en knapp för nytt försök
 *   - status FAILED/CANCELLED → "Din betalning gick inte igenom"
 */
type ErrorKind = null | "missing" | "not-found" | "server" | "failed-payment";

/** Det kvittot behöver ur shoppen: vem som säljer, för vilket lag, och andelen. */
interface ShopSummary {
  seller?: { displayName: string };
  team: { name: string } | null;
  organization: { name: string } | null;
  clubSharePercent?: number;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// P2.28 (audit 2026-05-26): Next 15 kräver att useSearchParams ligger
// bakom <Suspense>. Default-exporten gör wrap:en, inner gör jobbet.
export default function ConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
        </div>
      }
    >
      <ConfirmationPageInner />
    </Suspense>
  );
}

function ConfirmationPageInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params.slug as string;
  const orderId = searchParams.get("order_id");
  const urlToken = searchParams.get("t");
  const { locale, href } = useLocale();
  const t = shop.confirmation[locale];
  // MASTERPLAN_01 KC1.6: rensa cart efter lyckad bekräftelse så
  // användaren inte ser kvarvarande items vid retur till shoppen.
  const { clear: clearCart, hydrated: cartHydrated } = useCart(slug);

  const [order, setOrder] = useState<OrderConfirmation | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorKind, setErrorKind] = useState<ErrorKind>(null);
  const [pollExhausted, setPollExhausted] = useState(false);
  const [fetchSlow, setFetchSlow] = useState(false);
  const [round, setRound] = useState(0);

  const [shopSummary, setShopSummary] = useState<ShopSummary | null>(null);
  const [goodsOre, setGoodsOre] = useState<number | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    return () => clearTimeout(copiedTimer.current);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    rootsFetch(`${API_URL}/v1/shop/by-slug/${slug}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<ShopSummary>) : null))
      .then((data) => {
        if (data) setShopSummary(data);
      })
      .catch(() => {
        /* kvittot fungerar utan namnen */
      });
    return () => controller.abort();
  }, [slug]);

  const errorCopy: Record<
    Exclude<ErrorKind, null>,
    { title: string; body: string }
  > = {
    missing: { title: t.missingTitle, body: t.missingBody },
    "not-found": { title: t.notFoundTitle, body: t.notFoundBody },
    server: { title: t.serverTitle, body: t.serverBody },
    "failed-payment": { title: t.failedTitle, body: t.failedBody },
  };

  useEffect(() => {
    // P2.29 (audit 2026-05-26): explicit cancel-flag så att en
    // svarande efter unmount inte triggar setState (dev-strict-mode
    // warning + minnesläcka).
    let cancelled = false;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Betalningen kan fortfarande vara PENDING när kunden landar här
    // (Stripe-webhooken har inte hunnit fram). Poll:a tills status
    // flippar till PAID/CONFIRMED istället för att fastna på
    // "behandlas…". ~36 s (12 × 3 s) räcker gott för webhook-latens.
    const MAX_ATTEMPTS = 12;
    let attempts = 0;
    let orderShown = false;

    // Stripe skickar bara hit den som är klar på betalsidan. Därför töms
    // korgen även när svaret från oss dröjer, så att ingen betalar igen.
    //
    // P2.25 (audit 2026-05-26): rensa bara cart EFTER att useCart har
    // hydrat:s från sessionStorage. Annars race:ar hydration-skrivningen vår
    // clear() och kunden hittar gamla items i nästa besök på shoppen.
    function forgetPurchase() {
      if (cartHydrated) clearCart();
      // Uppgifterna sparas bara för att en avbruten betalning ska slippa
      // skrivas om. Efter ett köp ska nästa köpare på samma telefon inte få
      // dem ifyllda.
      try {
        sessionStorage.removeItem(buyerStorageKey(slug));
      } catch {
        /* privat läge utan lagring */
      }
    }

    /** Ett svar som uteblev är ett försök bland andra, inte ett besked. */
    function retryLater() {
      forgetPurchase();
      if (attempts < MAX_ATTEMPTS) {
        attempts += 1;
        setFetchSlow(true);
        timer = setTimeout(confirm, 3000);
        return;
      }
      if (orderShown) setPollExhausted(true);
      else setErrorKind("server");
      setLoading(false);
    }

    async function confirm() {
      if (!orderId) {
        if (!cancelled) {
          setErrorKind("missing");
          setLoading(false);
        }
        return;
      }
      let viewToken = urlToken;
      if (!viewToken) {
        try {
          viewToken = sessionStorage.getItem(`roots.orderView.${orderId}`);
        } catch {
          viewToken = null;
        }
      }
      if (!viewToken) {
        if (!cancelled) {
          setErrorKind("missing");
          setLoading(false);
        }
        return;
      }
      try {
        const res = await rootsFetch(
          `${API_URL}/v1/checkout/confirm/${orderId}?t=${encodeURIComponent(viewToken)}`,
          { signal: controller.signal }
        );
        if (cancelled) return;
        if (!res.ok) {
          const failure = fetchFailure(res.status);
          if (failure !== "unauthorized" && failure !== "not-found") {
            retryLater();
            return;
          }
          setErrorKind("not-found");
          setLoading(false);
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        if (data.status === "FAILED" || data.status === "CANCELLED") {
          setErrorKind("failed-payment");
        } else {
          setOrder(data);
          orderShown = true;
          const settled =
            data.status === "PAID" || data.status === "CONFIRMED";
          if (!settled && attempts < MAX_ATTEMPTS) {
            attempts += 1;
            timer = setTimeout(confirm, 3000);
          } else if (!settled) {
            setPollExhausted(true);
          }
          // P3.46 (audit 2026-05-26): rensa ÄVEN vid PENDING. Tidigare
          // väntade vi tills status flippat till PAID/CONFIRMED, men
          // medan vi visade "Din betalning behandlas…" låg cart:en
          // kvar i sessionStorage. Backknapp + ny checkout blev en
          // möjlig dubbel-order. PENDING betyder att Stripe har
          // accepterat — om något brister kan kunden lägga till
          // produkterna igen.
          const cartClearable =
            data.status === "PAID" ||
            data.status === "CONFIRMED" ||
            data.status === "PENDING";
          if (cartClearable) forgetPurchase();
        }
        setLoading(false);
      } catch (err) {
        if (cancelled || (err as Error)?.name === "AbortError") return;
        retryLater();
      }
    }
    confirm();

    return () => {
      cancelled = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [orderId, urlToken, slug, clearCart, cartHydrated, round]);

  function tryAgain() {
    setErrorKind(null);
    setPollExhausted(false);
    setFetchSlow(false);
    setLoading(true);
    setRound((n) => n + 1);
  }

  const settledOrderId =
    order && (order.status === "PAID" || order.status === "CONFIRMED")
      ? order.orderId
      : null;
  const settledToken = settledOrderId ? (order?.viewToken ?? null) : null;

  // Varuvärdet utan frakt, som föreningens andel räknas på.
  useEffect(() => {
    if (!settledOrderId || !settledToken) return;
    const controller = new AbortController();
    rootsFetch(
      `${API_URL}/v1/checkout/order-status/${settledOrderId}?t=${encodeURIComponent(settledToken)}`,
      { signal: controller.signal }
    )
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ totalOre?: number; shippingOre?: number }>)
          : null
      )
      .then((data) => {
        if (data && typeof data.totalOre === "number") {
          setGoodsOre(Math.max(0, data.totalOre - (data.shippingOre ?? 0)));
        }
      })
      .catch(() => {
        /* tacket visas utan belopp */
      });
    return () => controller.abort();
  }, [settledOrderId, settledToken]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-400" aria-hidden />
        <p role="status" className="text-sm text-muted-foreground">
          {fetchSlow ? t.fetchingOrderSlow : t.fetchingOrder}
        </p>
      </div>
    );
  }

  if (errorKind || !order) {
    const copy = errorKind ? errorCopy[errorKind] : errorCopy.server;
    return (
      <div className="min-h-screen bg-brand-50/30">
        <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-16">
          <Card className="w-full shadow-lg">
            <CardContent className="flex flex-col items-center gap-5 py-10">
              <AlertCircle className="h-14 w-14 text-destructive" />
              <h1 className="text-balance text-center text-2xl font-semibold">{copy.title}</h1>
              <p className="text-sm text-muted-foreground text-center">
                {copy.body}
              </p>
              <div className="flex w-full flex-col gap-2">
                {errorKind === "failed-payment" && (
                  <Button className="w-full" asChild>
                    <LocaleLink href={`/shop/${slug}`}>{t.tryAgain}</LocaleLink>
                  </Button>
                )}
                {copy === errorCopy.server && (
                  <Button className="w-full" onClick={tryAgain}>
                    {t.tryAgain}
                  </Button>
                )}
                <Button variant="outline" className="w-full" asChild>
                  <LocaleLink href={`/shop/${slug}`}>{t.backToShop}</LocaleLink>
                </Button>
                <Button variant="ghost" className="w-full" asChild>
                  <a
                    href={`mailto:hej@roots.nu?subject=${encodeURIComponent(t.contactSubject)}`}
                  >
                    {t.contactUs}
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const isPending = order.status === "PENDING" || order.status === "DRAFT";

  const clubName =
    shopSummary?.team?.name || shopSummary?.organization?.name || null;
  const sharePercent = shopSummary?.clubSharePercent ?? null;
  const clubLine = supportedClubLine(
    shopSummary?.team?.name,
    shopSummary?.organization?.name
  );
  const thankYouLine =
    !isPending && clubLine && sharePercent !== null && goodsOre !== null && goodsOre > 0
      ? tFill(t.thankYouShare, {
          amount: formatKr(clubShareOre(goodsOre, sharePercent), locale),
          club: clubLine,
        })
      : null;
  const sellerFirstName =
    shopSummary?.seller?.displayName.trim().split(/\s+/)[0] || null;
  const shopUrl = `${typeof window === "undefined" ? "" : window.location.origin}${href(`/shop/${slug}`)}`;
  const shareText =
    clubName && sellerFirstName
      ? tFill(t.shareText, { club: clubName, seller: sellerFirstName })
      : t.shareTextFallback;
  const shareMessage = `${shareText} ${shopUrl}`;

  async function copyMessage() {
    if (await copyToClipboard(shareMessage)) {
      setCopyFallback(false);
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2500);
    } else {
      setCopyFallback(true);
    }
  }

  async function shareShop() {
    try {
      await navigator.share({ title: t.shareTitle, text: shareText, url: shopUrl });
    } catch (err) {
      // Att stänga delningsrutan är ett val, inte ett fel.
      if ((err as Error)?.name !== "AbortError") await copyMessage();
    }
  }

  return (
    <div className="min-h-screen bg-brand-50/30">
      <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-16">
        <Card className="w-full shadow-lg">
          <CardContent className="flex flex-col items-center gap-5 py-10">
            {isPending && pollExhausted ? (
              <Clock className="h-14 w-14 text-brand-400" />
            ) : isPending ? (
              <Loader2 className="h-14 w-14 animate-spin text-brand-400" />
            ) : (
              <CheckCircle2 className="h-14 w-14 text-success" />
            )}
            <h1 className="text-balance text-center text-2xl font-semibold [overflow-wrap:anywhere]">
              {isPending ? t.paymentProcessing : (thankYouLine ?? t.thankYou)}
            </h1>
            {isPending && pollExhausted && (
              <p className="text-center text-sm text-muted-foreground">
                {t.processingSlow}
              </p>
            )}

            <div className="w-full space-y-3 text-center">
              <p className="text-muted-foreground">
                {t.confirmationSentTo}
                <span className="font-medium text-foreground">
                  {order.customerEmail}
                </span>
              </p>
              <div className="rounded-lg bg-brand-50 p-4">
                <p className="text-sm text-muted-foreground">{t.amountLabel}</p>
                <p className="text-xl font-semibold">
                  {formatKr(order.totalOre, locale)}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {tFill(t.orderNumber, { id: order.orderId.slice(0, 8) })}
              </p>
            </div>

            <div className="mt-2 flex flex-col gap-2 w-full">
              <Button variant="outline" className="w-full" asChild>
                <LocaleLink
                  href={
                    order.viewToken
                      ? `/shop/${slug}/order/${order.orderId}?t=${encodeURIComponent(order.viewToken)}`
                      : `/shop/${slug}/order/${order.orderId}`
                  }
                >
                  {t.seeOrderStatus}
                </LocaleLink>
              </Button>
              <div className="mt-2 w-full space-y-2 rounded-xl border border-brand-100 p-4">
                {canShare ? (
                  <Button className="w-full" onClick={() => void shareShop()}>
                    <Share2 className="h-4 w-4" aria-hidden />
                    {t.shareShop}
                  </Button>
                ) : (
                  <p className="text-center text-sm font-medium">{t.shareShop}</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" className="px-3" asChild>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden />
                      {t.shareWhatsApp}
                    </a>
                  </Button>
                  <Button variant="outline" className="px-3" asChild>
                    <a href={`sms:?&body=${encodeURIComponent(shareMessage)}`}>
                      <Smartphone className="h-4 w-4" aria-hidden />
                      {t.shareSms}
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    className="col-span-2 px-3"
                    onClick={() => void copyMessage()}
                  >
                    {copied ? (
                      <Check className="h-4 w-4" aria-hidden />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden />
                    )}
                    {copied ? t.copied : t.copyMessage}
                  </Button>
                </div>
                <span className="sr-only" aria-live="polite">
                  {copied ? t.copied : ""}
                </span>
                {copyFallback && (
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">{t.copyManually}</p>
                    <textarea
                      readOnly
                      value={shareMessage}
                      onFocus={(e) => e.currentTarget.select()}
                      rows={3}
                      aria-label={t.copyManually}
                      className="w-full rounded-lg border border-border bg-background p-2 text-sm"
                    />
                  </div>
                )}
              </div>
              <Button variant="ghost" className="w-full" asChild>
                <LocaleLink href={`/shop/${slug}`}>{t.backToShop}</LocaleLink>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
