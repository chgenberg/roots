"use client";

import { use, type ReactNode } from "react";

const RETRY_AFTER_MS = 20_000;
const started = new Map<string, Promise<void>>();

/** Null när rotlayouten redan har laddat skriptet. */
function packToWaitFor(src: string): Promise<void> | null {
  const known = started.get(src);
  if (known) return known;
  if (document.querySelector(`script[src="${src}"]`)) return null;
  const promise = new Promise<void>((done) => {
    const script = document.createElement("script");
    script.src = src;
    // Utan paketet visas engelska. Hellre det än en sida som aldrig öppnas.
    script.onload = () => done();
    script.onerror = () => {
      script.remove();
      // Nytt försök vid en senare sidvisning, inte direkt: då skulle sidan aldrig öppnas.
      setTimeout(() => started.delete(src), RETRY_AFTER_MS);
      done();
    };
    document.head.appendChild(script);
  });
  started.set(src, promise);
  return promise;
}

/**
 * Den som går från en publik sida till sin portal utan omladdning har inte
 * fått språkpaketet för inloggade sidor av rotlayouten. Då hämtas det här,
 * innan sidorna ritas.
 */
export function TextPackGate({
  src,
  children,
}: {
  /** Från `textPackSrc`. Null för svenska och engelska. */
  src: string | null;
  children: ReactNode;
}) {
  const wait = src && typeof document !== "undefined" ? packToWaitFor(src) : null;
  if (wait) use(wait);
  return children;
}
