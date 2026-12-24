const FORENING = [
  "När en förening väntar på granskning, öppna ett kort.",
  "När en inbjudan skapas, öppna ett kort.",
  "När någon lämnar en kalkyl-lead, öppna ett kort.",
  "När en kampanj avslutas, öppna ett kort.",
];

const ORDERLIV = [
  "När en order läggs, öppna ett kort.",
  "När en order blir betald, öppna ett kort.",
  "När en betalning misslyckas, öppna ett kort.",
  "När en order blir betald, lägg mejlutkast.",
];

const PENGAR = [
  "När en avräkning är redo, öppna ett kort.",
  "När en utbetalning väntar, öppna ett kort.",
  "När en avräkning är redo, lägg Fortnox-utkast.",
];

const MEJL = [
  "När en inbjudan skapas, lägg mejlutkast.",
  "När mejlpausen är på, öppna ett kort.",
  "När en order blir betald, lägg mejlutkast.",
];

const DRIFT = [
  "När ett jobb tystnar, öppna ett kort.",
  "När mejlpausen är på, öppna ett kort.",
  "När en förening väntar på granskning, öppna ett kort.",
];

const GENERIC = [
  "När en order läggs, öppna ett kort.",
  "När en förening väntar på granskning, öppna ett kort.",
  "När någon lämnar en kalkyl-lead, öppna ett kort.",
];

const GROUP = [
  "När en order läggs, öppna ett kort.",
  "När en förening väntar på granskning, öppna ett kort.",
  "När en utbetalning väntar, öppna ett kort.",
  "När någon lämnar en kalkyl-lead, öppna ett kort.",
];

const FORENING_EN = [
  "When a club is waiting for review, open a card.",
  "When an invitation is created, open a card.",
  "When someone leaves a calculator lead, open a card.",
  "When a campaign ends, open a card.",
];

const ORDERLIV_EN = [
  "When an order is placed, open a card.",
  "When an order is paid, open a card.",
  "When a payment fails, open a card.",
  "When an order is paid, add an email draft.",
];

const PENGAR_EN = [
  "When a settlement is ready, open a card.",
  "When a payout is waiting, open a card.",
  "When a settlement is ready, add a Fortnox draft.",
];

const MEJL_EN = [
  "When an invitation is created, add an email draft.",
  "When the email pause is on, open a card.",
  "When an order is paid, add an email draft.",
];

const DRIFT_EN = [
  "When a job goes quiet, open a card.",
  "When the email pause is on, open a card.",
  "When a club is waiting for review, open a card.",
];

const GENERIC_EN = [
  "When an order is placed, open a card.",
  "When a club is waiting for review, open a card.",
  "When someone leaves a calculator lead, open a card.",
];

const GROUP_EN = [
  "When an order is placed, open a card.",
  "When a club is waiting for review, open a card.",
  "When a payout is waiting, open a card.",
  "When someone leaves a calculator lead, open a card.",
];

export function ideasForDesk(
  desk: { key: string; name: string },
  locale: "sv" | "en" = "sv"
): string[] {
  const key = desk.key;
  const name = desk.name.toLowerCase();
  const en = locale === "en";
  if (
    key === "forening" ||
    /förening|forening/.test(name) ||
    (en && /\bclubs?\b/.test(name))
  )
    return en ? FORENING_EN : FORENING;
  if (key === "orderliv") return en ? ORDERLIV_EN : ORDERLIV;
  if (
    key === "pengar" ||
    /pengar|bokför/.test(name) ||
    (en && /money|bookkeep/.test(name))
  )
    return en ? PENGAR_EN : PENGAR;
  if (key === "mejl") return en ? MEJL_EN : MEJL;
  if (key === "drift") return en ? DRIFT_EN : DRIFT;
  return en ? GENERIC_EN : GENERIC;
}

export function ideasForGroup(locale: "sv" | "en" = "sv"): string[] {
  return locale === "en" ? GROUP_EN : GROUP;
}
