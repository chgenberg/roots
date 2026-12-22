import { useEffect } from "react";

const SETTLE_MS = 4000;
const USER_MOVED = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Rullar till ankaret i adressen när sidans innehåll hämtas efter laddningen.
 * Webbläsarens eget hopp sker innan rutan finns. Rutor ovanför växer medan
 * de laddar, så läget rättas tills sidan lagt sig eller personen själv rör sig.
 */
export function useHashScroll(ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;

    const scroll = () => document.getElementById(id)?.scrollIntoView({ block: "start" });
    const observer = new ResizeObserver(scroll);
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      for (const event of USER_MOVED) window.removeEventListener(event, stop);
    };
    const timer = window.setTimeout(stop, SETTLE_MS);
    for (const event of USER_MOVED) {
      window.addEventListener(event, stop, { passive: true });
    }
    scroll();
    observer.observe(document.body);
    return stop;
  }, [ready]);
}
