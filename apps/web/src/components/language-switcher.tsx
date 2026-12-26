"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { LOCALE_INFO, LOCALES } from "@roots/contracts";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/config";
import { ui } from "@/i18n/dictionaries/ui";
import { stripLocalePrefix, withLocale } from "@/i18n/paths";
import { useLocale } from "@/i18n/locale-context";
import { dropUnclaimedForms, saveFormsForLanguageSwitch } from "@/lib/keep-form";

/**
 * Flaggor som SVG. Windows ritar inte flaggor som emoji, där hade det stått
 * "GB" och "SE" i stället.
 */
const FLAGS: Record<Locale, ReactNode> = {
  sv: (
    <>
      <path fill="#006AA7" d="M0 0h24v16H0z" />
      <path fill="#FECC02" d="M7 0h3.2v16H7zM0 6.4h24v3.2H0z" />
    </>
  ),
  en: (
    <>
      <path fill="#012169" d="M0 0h24v16H0z" />
      <path stroke="#fff" strokeWidth="3.2" d="m0 0 24 16M24 0 0 16" />
      <path stroke="#C8102E" strokeWidth="1.4" d="m0 0 24 16M24 0 0 16" />
      <path fill="#fff" d="M9.4 0h5.2v16H9.4zM0 5.4h24v5.2H0z" />
      <path fill="#C8102E" d="M10.5 0h3v16h-3zM0 6.5h24v3H0z" />
    </>
  ),
  da: (
    <>
      <path fill="#C8102E" d="M0 0h24v16H0z" />
      <path fill="#fff" d="M7.4 0h2.8v16H7.4zM0 6.6h24v2.8H0z" />
    </>
  ),
  no: (
    <>
      <path fill="#BA0C2F" d="M0 0h24v16H0z" />
      <path fill="#fff" d="M6.5 0h4.4v16H6.5zM0 5.8h24v4.4H0z" />
      <path fill="#00205B" d="M7.6 0h2.2v16H7.6zM0 6.9h24v2.2H0z" />
    </>
  ),
  fi: (
    <>
      <path fill="#fff" d="M0 0h24v16H0z" />
      <path fill="#002F6C" d="M6.7 0h4v16h-4zM0 5.9h24v4.2H0z" />
    </>
  ),
};

function Flag({ locale }: { locale: Locale }) {
  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      focusable="false"
      className="h-4 w-6 shrink-0 rounded-[3px]"
    >
      {FLAGS[locale]}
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
 * Språkval: knappen visar språket man läser på, menyn alla språk med flagga
 * och språkets eget namn.
 *
 * Uses full document navigations (plain `<a>`, not Next `<Link>`). Soft
 * navigation cannot reliably refresh RSC page trees when middleware rewrites
 * `/en/...` → `/...` — chrome would update while hero/body stayed on the
 * previous language.
 *
 * `floating` är för sidor utan sidhuvud (butik, inloggning, kalkylator): en
 * liten platta uppe till höger i närmaste `relative`. `align="left"` när
 * knappen står till vänster, så att menyn inte hamnar utanför skärmen.
 */
export function LanguageSwitcher({
  className,
  floating = false,
  align = "right",
}: {
  className?: string;
  floating?: boolean;
  align?: "left" | "right";
}) {
  const routerPathname = usePathname() || "/";
  const { locale } = useLocale();
  // usePathname may or may not carry `/en` after the middleware rewrite, and
  // window.location is stale during a soft navigation. Strip the prefix and
  // take the current locale from context instead.
  const barePath = stripLocalePrefix(routerPathname);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(dropUnclaimedForms, []);

  useEffect(() => {
    if (!open) return;
    function closeOutside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  const links = () => [...(root.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && open) {
      // Annars stänger samma tryck även dialogen eller menyn runt omkring.
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    if (!open && e.key !== "ArrowDown") return;
    e.preventDefault();
    const all = links();
    const at = all.indexOf(document.activeElement as HTMLAnchorElement);
    const next = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at <= 0 ? all.length : at) - 1,
      Home: 0,
      End: all.length - 1,
    }[e.key as "ArrowDown" | "ArrowUp" | "Home" | "End"];
    setOpen(true);
    // Länken går att fokusera först när menyn har ritats.
    requestAnimationFrame(() => all[next]?.focus());
  }

  // Frågesträng och ankare finns bara i webbläsaren. Utan dem tappar man
  // t.ex. den delade uträkningen eller `?next=` när man byter språk.
  function keepSearchAndHash(e: MouseEvent<HTMLAnchorElement>, target: string) {
    const { search, hash } = window.location;
    e.currentTarget.href = `${target}${search}${hash}`;
    const opensHere = !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    if (e.type !== "click" || !opensHere) return;
    saveFormsForLanguageSwitch();
    setOpen(false);
  }

  return (
    <div
      ref={root}
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        // Utan mål är det fönstret som tappat fokus, eller ett tryck i menyn.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      className={cn(
        "shrink-0",
        floating
          ? "absolute right-3 top-3 z-30 print:hidden sm:right-4 sm:top-4"
          : "relative",
        className
      )}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${ui[locale].chooseLanguage}: ${LOCALE_INFO[locale].ownName}`}
        title={ui[locale].chooseLanguage}
        className={cn(
          "group flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-2 transition-colors duration-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          floating &&
            "h-9 bg-background/95 px-3 shadow-sm ring-1 ring-black/5 hover:bg-background"
        )}
      >
        <Flag locale={locale} />
        <span className="font-display text-[11px] font-medium tracking-[0.1em] text-muted-foreground transition-colors group-hover:text-foreground">
          {LOCALE_INFO[locale].short}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "-ml-0.5 hidden h-3 w-3 text-muted-foreground transition-transform duration-200 sm:block",
            open && "rotate-180"
          )}
        />
      </button>
      <ul
        id={menuId}
        hidden={!open}
        aria-label={ui[locale].chooseLanguage}
        className={cn(
          "absolute top-full z-50 mt-2 w-44 rounded-2xl border bg-background p-1.5 text-left shadow-lg",
          align === "right" ? "right-0" : "left-0"
        )}
      >
        {LOCALES.map((l) => {
          const { htmlLang, ownName } = LOCALE_INFO[l];
          const target = withLocale(barePath, l);
          return (
            <li key={l}>
              <a
                href={target}
                hrefLang={htmlLang}
                lang={htmlLang}
                aria-current={l === locale ? "true" : undefined}
                onClick={(e) => keepSearchAndHash(e, target)}
                onAuxClick={(e) => keepSearchAndHash(e, target)}
                className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm text-foreground transition-colors hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current]:font-semibold"
              >
                <Flag locale={l} />
                {ownName}
                {l === locale && <Check aria-hidden="true" className="ml-auto h-4 w-4" />}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
