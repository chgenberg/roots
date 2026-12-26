"use client";

import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Play, RotateCcw, X } from "lucide-react";
import { LocaleLink } from "@/components/locale-link";
import { useLocale } from "@/i18n/locale-context";
import { film } from "@/i18n/dictionaries/film";
import { cn } from "@/lib/utils";
import { DEFAULT_LOCALE, LOCALE_INFO } from "@roots/contracts";

/**
 * Filmerna ligger i public/film. Byt namn när en film ersätts: webbläsare och
 * Cloudflare håller kvar en gammal fil med samma namn länge.
 */
const FILMS = {
  landscape: { src: "/film/roots-film-v3-16x9.mp4", poster: "/film/roots-film-v3-16x9.jpg" },
  portrait: { src: "/film/roots-film-v3-9x16.mp4", poster: "/film/roots-film-v3-9x16.jpg" },
} as const;

type Format = keyof typeof FILMS;

/** Stående film på skärmar som är högre än breda, alltså mobilen. */
function pickFormat(): Format {
  if (typeof window === "undefined") return "landscape";
  return window.matchMedia("(max-aspect-ratio: 1/1)").matches ? "portrait" : "landscape";
}

/**
 * Flik på högerkanten av förstasidan som öppnar reklamfilmen i en popup.
 * Fliken står kvar när man scrollar och när filmen stängs.
 */
export function FilmLauncher() {
  const { locale } = useLocale();
  const t = film[locale];
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<Format>("landscape");

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      {/* Trigger, så att fokus går tillbaka till fliken när filmen stängs. */}
      <DialogPrimitive.Trigger
        onClick={() => setFormat(pickFormat())}
        aria-label={t.tabLabel}
        className={cn(
          "group fixed right-0 top-[36%] z-30 flex -translate-y-1/2 flex-col items-center gap-2 rounded-l-xl",
          "bg-brand-700 px-1.5 py-2.5 text-white shadow-lg transition-all duration-200 sm:top-[58%] sm:px-2 sm:py-3",
          "hover:bg-brand-800 hover:pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2",
          "motion-reduce:transition-none",
          open && "pointer-events-none opacity-0"
        )}
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/15 sm:h-6 sm:w-6">
          <Play className="h-3 w-3 translate-x-[1px] fill-current" aria-hidden="true" />
        </span>
        <span
          className="text-xs font-semibold tracking-wide [writing-mode:vertical-rl] sm:text-[13px]"
          style={{ transform: "rotate(180deg)" }}
          aria-hidden="true"
        >
          {t.tab}
        </span>
      </DialogPrimitive.Trigger>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-[96] -translate-x-1/2 -translate-y-1/2 outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
            format === "portrait"
              ? "aspect-[9/16] h-[min(88dvh,calc(92vw*16/9))]"
              : "aspect-video w-[min(92vw,calc(82dvh*16/9),1280px)]"
          )}
        >
          <DialogPrimitive.Title className="sr-only">{t.title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t.description}</DialogPrimitive.Description>
          {/* Först i koden, så att den får fokus före videons egna knappar. */}
          <DialogPrimitive.Close
            className="absolute right-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={t.close}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </DialogPrimitive.Close>
          <FilmPlayer format={format} locale={locale} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function FilmPlayer({ format, locale }: { format: Format; locale: keyof typeof film }) {
  const t = film[locale];
  const ref = useRef<HTMLVideoElement>(null);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const { src, poster } = FILMS[format];

  useEffect(() => {
    // Klicket på fliken räknas som användarens val, så filmen får starta
    // med ljud. Nekar webbläsaren ändå startar den utan ljud.
    const video = ref.current;
    if (!video) return;
    video.play().catch(() => {
      video.muted = true;
      video.play().catch(() => {});
    });
  }, []);

  function replay() {
    const video = ref.current;
    if (!video) return;
    setEnded(false);
    video.currentTime = 0;
    void video.play().catch(() => {});
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl bg-black shadow-2xl">
      <video
        ref={ref}
        src={src}
        poster={poster}
        controls
        playsInline
        preload="auto"
        className="h-full w-full object-contain"
        onEnded={() => setEnded(true)}
        onPlay={() => setEnded(false)}
        onError={() => setFailed(true)}
      >
        {/* Texten i själva filmen är på svenska. */}
        {locale !== DEFAULT_LOCALE ? (
          <track
            key={locale}
            default
            kind="subtitles"
            src={`/film/roots-film-v3-${locale}.vtt`}
            srcLang={LOCALE_INFO[locale].htmlLang}
            label={LOCALE_INFO[locale].ownName}
          />
        ) : null}
      </video>
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-6 text-center text-sm text-white">
          {t.loadFailed}
        </div>
      ) : null}
      {ended && !failed ? (
        <div className="absolute inset-x-0 bottom-16 flex flex-wrap items-center justify-center gap-2 px-4">
          <LocaleLink
            href="/registrera"
            className="rounded-full bg-brand-700 px-6 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-brand-800"
          >
            {t.start}
          </LocaleLink>
          <button
            type="button"
            onClick={replay}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-3 text-sm font-medium text-brand-800 shadow-lg transition-colors hover:bg-white"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t.replay}
          </button>
        </div>
      ) : null}
    </div>
  );
}
