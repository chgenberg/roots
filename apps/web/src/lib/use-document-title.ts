"use client";

import { useLayoutEffect } from "react";
import { stripLocalePrefix } from "@/i18n/paths";

/**
 * Sätter fliktiteln på klientrenderade sidor.
 *
 * Portalen och fundraising-vyerna består av 34 sidor som alla är
 * "use client". En sådan sida kan inte exportera `metadata`, så samtliga
 * ärvde root-titeln "Roots — Föreningsnära hårvård". Med tre flikar öppna
 * — beställningar, avräkning, statistik — såg de identiska ut, och den som
 * använder skärmläsare fick samma sidtitel uppläst vid varje navigering.
 *
 * Titeln sätts från layouten och inte från varje sida, eftersom layouten
 * redan räknar ut rubriken från navigationen (getPageTitle). Ett anrop i
 * layouten täcker alla sidor och kan inte glömmas bort när någon lägger
 * till en ny.
 */
/**
 * Rubriken för den aktuella sidan, given navigationen.
 *
 * Exakt matchning först, annars längsta prefixet — så att
 * /lag/bestallningar/nagot ärver "Beställningar" i stället för att falla
 * tillbaka på översikten. Delas av portal- och fundraising-layouten; de
 * hade annars fått varsin kopia som glider ifrån varandra.
 */
export function titleFromNav(
  pathname: string,
  items: { href: string; label: string }[],
  fallback: string
): string {
  // Locale-prefixed paths (`/en/portal/...`) must compare against bare hrefs.
  const bare = stripLocalePrefix(pathname);
  const exact = items.find((i) => i.href === bare);
  if (exact) return exact.label;
  const prefix = items
    // Rot-href:en (t.ex. "/lag") är ett prefix till allting under sig och
    // hade annars alltid vunnit. Den fångas av exakt-matchningen ovan.
    .filter((i) => i.href !== bare && bare.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return prefix?.label ?? fallback;
}

/**
 * Next skriver sidans egen titel efter vår, både när sidan laddas och vid
 * navigering, och då stod det bara "Roots". Titeln sätts därför tillbaka när
 * den ändras. Layout-effekt: städningen måste hinna före den nya sidans titel.
 */
export function useDocumentTitle(title: string | null | undefined) {
  useLayoutEffect(() => {
    if (!title) return;
    const full = `${title} — Roots`;
    const previous = document.title;
    const apply = () => {
      if (document.title !== full) document.title = full;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      // Lämnar inte kvar en titel som inte hör till sidan man landar på.
      if (document.title === full) document.title = previous;
    };
  }, [title]);
}
