"use client";

import { useEffect, type MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/config";
import { stripLocalePrefix, withLocale } from "@/i18n/paths";
import { useLocale } from "@/i18n/locale-context";
import { dropUnclaimedForms, saveFormsForLanguageSwitch } from "@/lib/keep-form";

/**
 * Flaggor som SVG. Windows ritar inte flaggor som emoji, där hade det stått
 * "GB" och "SE" i stället.
 */
function Flag({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      focusable="false"
      className={cn("h-4 w-6 shrink-0 rounded-[3px]", className)}
    >
      {locale === "sv" ? (
        <>
          <path fill="#006AA7" d="M0 0h24v16H0z" />
          <path fill="#FECC02" d="M7 0h3.2v16H7zM0 6.4h24v3.2H0z" />
        </>
      ) : (
        <>
          <path fill="#012169" d="M0 0h24v16H0z" />
          <path stroke="#fff" strokeWidth="3.2" d="m0 0 24 16M24 0 0 16" />
          <path stroke="#C8102E" strokeWidth="1.4" d="m0 0 24 16M24 0 0 16" />
          <path fill="#fff" d="M9.4 0h5.2v16H9.4zM0 5.4h24v5.2H0z" />
          <path fill="#C8102E" d="M10.5 0h3v16h-3zM0 6.5h24v3H0z" />
        </>
      )}
      {/* Tunn kant så att vita fält syns mot vit bakgrund. */}
      <rect
        x=".25"
        y=".25"
        width="23.5"
        height="15.5"
        rx="2.6"
        fill="none"
        stroke="#000"
        strokeOpacity=".18"
        strokeWidth=".5"
      />
    </svg>
  );
}

/**
 * Språkval: flagga och namn på språket man byter till. Bokstäverna behövs,
 * en ensam brittisk flagga på den svenska sidan läses som "sidan är på engelska".
 *
 * Uses a full document navigation (plain `<a>`, not Next `<Link>`). Soft
 * navigation cannot reliably refresh RSC page trees when middleware rewrites
 * `/en/...` → `/...` — chrome would update while hero/body stayed on the
 * previous language.
 *
 * `floating` är för sidor utan sidhuvud (butik, inloggning, kalkylator): en
 * liten platta uppe till höger i närmaste `relative`.
 */
export function LanguageSwitcher({
  className,
  floating = false,
}: {
  className?: string;
  floating?: boolean;
}) {
  const routerPathname = usePathname() || "/";
  const { locale } = useLocale();
  // usePathname may or may not carry `/en` after the middleware rewrite, and
  // window.location is stale during a soft navigation. Strip the prefix and
  // take the current locale from context instead.
  const other: Locale = locale === "sv" ? "en" : "sv";
  const target = withLocale(stripLocalePrefix(routerPathname), other);

  useEffect(dropUnclaimedForms, []);

  // Frågesträng och ankare finns bara i webbläsaren. Utan dem tappar man
  // t.ex. den delade uträkningen eller `?next=` när man byter språk.
  function keepSearchAndHash(e: MouseEvent<HTMLAnchorElement>) {
    const { search, hash } = window.location;
    e.currentTarget.href = `${target}${search}${hash}`;
    const opensHere = !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    if (e.type === "click" && opensHere) saveFormsForLanguageSwitch();
  }

  return (
    <a
      href={target}
      hrefLang={other}
      onClick={keepSearchAndHash}
      onAuxClick={keepSearchAndHash}
      className={cn(
        "group flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-2 transition-colors duration-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        floating &&
          "absolute right-3 top-3 z-20 h-9 bg-background/95 px-3 shadow-sm ring-1 ring-black/5 hover:bg-background print:hidden sm:right-4 sm:top-4",
        className
      )}
      aria-label={other === "en" ? "Switch to English" : "Byt till svenska"}
      title={other === "en" ? "English" : "Svenska"}
    >
      <Flag locale={other} />
      <span className="font-display text-[11px] font-medium tracking-[0.1em] text-muted-foreground transition-colors group-hover:text-foreground">
        {other === "en" ? "EN" : "SV"}
      </span>
    </a>
  );
}
