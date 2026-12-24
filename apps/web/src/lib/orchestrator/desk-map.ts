export type DeskRoleKey =
  | "forening"
  | "orderliv"
  | "pengar"
  | "mejl"
  | "drift";

export type DeskFlowStep = {
  id: string;
  title: string;
  note: string;
  titleEn: string;
  noteEn: string;
  hot: "site" | "desks" | "draft" | "approve" | "do";
};

export const DESK_FLOW_STEPS: DeskFlowStep[] = [
  {
    id: "site",
    title: "Något händer på sajten",
    note: "En order, en lead, en förening som väntar eller en avräkning.",
    titleEn: "Something happens on the site",
    noteEn: "An order, a lead, a club that is waiting or a settlement.",
    hot: "site",
  },
  {
    id: "route",
    title: "Rätt anställd tar det",
    note: "Förening, Orderliv, Pengar, Mejl eller Drift. I mitten delar de upp.",
    titleEn: "The right one picks it up",
    noteEn: "Club, Orders, Money, Email or Operations. In the middle they share it out.",
    hot: "desks",
  },
  {
    id: "draft",
    title: "Utkast, inget går ut",
    note: "Hen lägger uppdraget som utkast. Du ser det i chatten till höger.",
    titleEn: "A draft, nothing goes out",
    noteEn: "They put the task down as a draft. You see it in the chat on the right.",
    hot: "draft",
  },
  {
    id: "approve",
    title: "Du godkänner",
    note: "Godkänn och slå på. Utan ditt ja händer inget irreversibelt.",
    titleEn: "You approve",
    noteEn: "Approve and switch on. Nothing irreversible happens without your yes.",
    hot: "approve",
  },
  {
    id: "do",
    title: "Hen gör det när det händer igen",
    note: "Öppnar kort eller lägger utkast. Inte PAID. Inte deploy. Inte mejlpaus.",
    titleEn: "They do it when it happens again",
    noteEn: "Opens a card or adds a draft. No PAID. No deploy. No email pause.",
    hot: "do",
  },
];

export type DeskRole = {
  key: DeskRoleKey;
  name: string;
  watches: string;
  does: string;
  nameEn: string;
  watchesEn: string;
  doesEn: string;
};

export const DESK_ROLES: DeskRole[] = [
  {
    key: "forening",
    name: "Förening",
    watches: "Ny förening, inbjudan, kalkyl-lead, kampanj.",
    does: "Öppnar kort och förbereder inbjudan. Du godkänner föreningen.",
    nameEn: "Club",
    watchesEn: "New club, invitation, calculator lead, campaign.",
    doesEn: "Opens cards and prepares the invitation. You approve the club.",
  },
  {
    key: "orderliv",
    name: "Orderliv",
    watches: "Order lagd, betald, misslyckad, kampanj slut.",
    does: "Öppnar kort och lägger mejlutkast kring ordern.",
    nameEn: "Orders",
    watchesEn: "Order placed, paid, failed, campaign ended.",
    doesEn: "Opens cards and adds email drafts about the order.",
  },
  {
    key: "pengar",
    name: "Pengar",
    watches: "Avräkning redo, utbetalning väntar.",
    does: "Skriver Fortnox-utkast och pay-pack. Du trycker PAID.",
    nameEn: "Money",
    watchesEn: "Settlement ready, payout waiting.",
    doesEn: "Writes Fortnox drafts and the pay pack. You press PAID.",
  },
  {
    key: "mejl",
    name: "Mejl",
    watches: "Inbjudan, kvitto, mejlpaus.",
    does: "Lägger utkast. Mejlpausen lyfter hen inte.",
    nameEn: "Email",
    watchesEn: "Invitation, receipt, email pause.",
    doesEn: "Adds drafts. Does not lift the email pause.",
  },
  {
    key: "drift",
    name: "Drift",
    watches: "Grind, tysta jobb, heartbeat.",
    does: "Öppnar kort. Deploy körs aldrig.",
    nameEn: "Operations",
    watchesEn: "Gates, quiet jobs, heartbeat.",
    doesEn: "Opens cards. Deploy is never run.",
  },
];

export const SITE_EVENTS = [
  { id: "order", label: "Order", labelEn: "Order" },
  { id: "forening", label: "Förening", labelEn: "Club" },
  { id: "lead", label: "Lead", labelEn: "Lead" },
  { id: "pengar", label: "Pengar", labelEn: "Money" },
  { id: "mejl", label: "Mejl", labelEn: "Email" },
] as const;

export const DESK_ACTIONS = [
  { id: "card", label: "Kort", labelEn: "Card" },
  { id: "fortnox", label: "Fortnox-utkast", labelEn: "Fortnox draft" },
  { id: "mail", label: "Mejlutkast", labelEn: "Email draft" },
] as const;

export function roleByKey(key: string): DeskRole | undefined {
  return DESK_ROLES.find((r) => r.key === key);
}
