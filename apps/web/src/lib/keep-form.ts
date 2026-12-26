import { stripLocalePrefix } from "@/i18n/paths";

/**
 * Språkbytet laddar om sidan under den andra adressen. I de formulär som har
 * `ref={keepOnLanguageSwitch}` följer det man skrivit med: fälten läggs i
 * flikens sessionStorage när man väljer språk och tas bort därifrån när
 * formuläret öppnas på det nya språket.
 *
 * Bara för formulär där inget blir fel om en del saknas efteråt. Lösenord,
 * kryssrutor och filer följer aldrig med. Använd det inte för bankuppgifter,
 * engångskoder eller formulär som sparar direkt när ett fält ändras.
 *
 * Har ett fält en färdig text står den också i `data-default-text`. Är den
 * orörd följer den inte med, så att den visas på det nya språket.
 */
const KEY = "roots.sprakbyte";
const MARK = "data-keep-on-language-switch";
const MAX_AGE_MS = 60_000;
const FIELDS = [
  "textarea",
  "select",
  "input[type=radio]",
  ...["text", "email", "tel", "number", "date", "url"].map((type) => `input[type=${type}]`),
  "input:not([type])",
].join(",");
const SKIP = "[data-secret], [autocomplete$=password], :disabled";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const isRadio = (el: Field): el is HTMLInputElement => el.type === "radio";
const keyOf = (el: Field) => el.name || el.id;
const fieldsIn = (root: ParentNode) =>
  [...root.querySelectorAll<Field>(FIELDS)].filter((el) => keyOf(el) && !el.matches(SKIP));

export function saveFormsForLanguageSwitch(): void {
  const values: Record<string, string> = {};
  for (const form of document.querySelectorAll(`[${MARK}]`)) {
    for (const el of fieldsIn(form)) {
      if (el.value === el.dataset.defaultText) continue;
      if (el.value && (!isRadio(el) || el.checked)) values[keyOf(el)] = el.value;
    }
  }
  try {
    if (Object.keys(values).length === 0) sessionStorage.removeItem(KEY);
    else {
      const path = stripLocalePrefix(window.location.pathname);
      sessionStorage.setItem(KEY, JSON.stringify({ path, at: Date.now(), values }));
    }
  } catch {
    // Lagringen kan vara avstängd. Då börjar man om, som utan den här filen.
  }
}

/** Sätter värdet så att React uppfattar det som att någon skrivit det. */
function type(el: Field, value: string): void {
  const proto = Object.getPrototypeOf(el) as object;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/**
 * Tar bort det som inget formulär hämtade, till exempel när inbjudan inte
 * längre gäller. Returnerar en funktion som avbryter.
 */
export function dropUnclaimedForms(): () => void {
  const timer = setTimeout(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // Se ovan.
    }
  }, 15_000);
  return () => clearTimeout(timer);
}

function takeSaved(): Map<string, string> {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as {
      path: string;
      at: number;
      values: Record<string, string>;
    } | null;
    sessionStorage.removeItem(KEY);
    const samePage = saved?.path === stripLocalePrefix(window.location.pathname);
    if (saved && samePage && Date.now() - saved.at < MAX_AGE_MS) {
      return new Map(Object.entries(saved.values));
    }
  } catch {
    // Se ovan.
  }
  return new Map();
}

/** Sätts som `ref` på formuläret. Körs när React har kopplat fälten. */
export function keepOnLanguageSwitch(form: HTMLFormElement | null): (() => void) | undefined {
  if (!form) return undefined;
  form.setAttribute(MARK, "");
  const left = takeSaved();
  if (left.size === 0) return undefined;

  // Några fält visas först när ett annat är ifyllt, till exempel
  // vårdnadshavarens uppgifter efter födelseåret. Därför flera varv.
  let tries = 0;
  const timer = setInterval(() => {
    for (const el of fieldsIn(form)) {
      const value = left.get(keyOf(el));
      if (value === undefined) continue;
      if (isRadio(el)) {
        if (el.value !== value) continue;
        if (!el.checked) el.click();
      } else if (el.value !== value) {
        // Även förifyllda fält: man kan ha ändrat adressen i inbjudan.
        type(el, value);
      }
      if (el.value !== "") left.delete(keyOf(el));
    }
    if (left.size === 0 || ++tries >= 25) clearInterval(timer);
  }, 200);
  return () => clearInterval(timer);
}
