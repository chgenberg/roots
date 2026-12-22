"use client";

/**
 * Minimal cart hook for the supporter shop.
 *
 * Design goals:
 * - Preserve existing URL query-string contract (`?item_<productId>=<qty>`)
 *   so the checkout page keeps working when navigated to directly.
 * - Persist cart state across reloads and per-slug in sessionStorage when
 *   the `NEXT_PUBLIC_FEATURE_CART_PERSISTENCE` flag is on (default on).
 * - Stay SSR-safe: all storage access is deferred to effects.
 */

import { useCallback, useEffect, useState } from "react";
import { webFlags } from "@/lib/flags";

const MAX_QTY_PER_ITEM = 100;

export type Cart = Record<string, number>;

/** Varorna i kassans adress (`item_<productId>=<qty>`). */
export function cartFromQuery(entries: Iterable<[string, string]>): Cart {
  const cart: Cart = {};
  for (const [key, value] of entries) {
    if (!key.startsWith("item_")) continue;
    const qty = parseInt(value, 10);
    if (Number.isFinite(qty) && qty > 0) {
      cart[key.slice("item_".length)] = Math.min(MAX_QTY_PER_ITEM, qty);
    }
  }
  return cart;
}

/** Korgen utan varor som inte längre finns i butikens sortiment. */
export function keepSoldItems(cart: Cart, soldIds: string[]): Cart {
  const sold = new Set(soldIds);
  return Object.fromEntries(Object.entries(cart).filter(([id]) => sold.has(id)));
}

const storageKey = (slug: string) => `roots.cart:${slug}`;

function readStorage(slug: string): Cart {
  if (typeof window === "undefined") return {};
  if (!webFlags.cartPersistence()) return {};
  try {
    const raw = sessionStorage.getItem(storageKey(slug));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object") {
      const out: Cart = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        const qty = Number(v);
        if (Number.isFinite(qty) && qty > 0) out[k] = Math.floor(qty);
      }
      return out;
    }
  } catch {
    // ignore corrupt storage
  }
  return {};
}

function writeStorage(slug: string, cart: Cart) {
  if (typeof window === "undefined") return;
  if (!webFlags.cartPersistence()) return;
  try {
    sessionStorage.setItem(storageKey(slug), JSON.stringify(cart));
  } catch {
    // quota / privacy mode — silently fail
  }
}

/** Kassans adressform för en korg: `item_<productId>=<qty>`. */
export function cartQueryString(cart: Cart): string {
  const params = new URLSearchParams();
  for (const [id, qty] of Object.entries(cart)) {
    if (qty > 0) params.set(`item_${id}`, String(qty));
  }
  return params.toString();
}

export function useCart(slug: string) {
  const [cart, setCart] = useState<Cart>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setCart(readStorage(slug));
    setHydrated(true);
  }, [slug]);

  useEffect(() => {
    if (!hydrated) return;
    writeStorage(slug, cart);
  }, [cart, slug, hydrated]);

  const update = useCallback((productId: string, delta: number) => {
    setCart((prev) => {
      const current = prev[productId] || 0;
      // Kassan tar emot högst 100 av samma vara.
      const next = Math.min(MAX_QTY_PER_ITEM, Math.max(0, current + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  }, []);

  // Skrivs direkt och inte via effekten ovan: anroparen lämnar sidan i samma
  // klick, och kassan läser korgen härifrån när köparen kommer tillbaka från
  // en avbruten betalning.
  const replace = useCallback(
    (next: Cart) => {
      writeStorage(slug, next);
      setCart(next);
    },
    [slug]
  );

  const clear = useCallback(() => setCart({}), []);

  const totalItems = Object.values(cart).reduce((s, q) => s + q, 0);

  const toQueryString = useCallback(() => cartQueryString(cart), [cart]);

  return { cart, update, replace, clear, totalItems, toQueryString, hydrated };
}
