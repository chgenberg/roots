import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

/** Agentens bord: flödet, rollerna och förslagen på uppdrag. */
const deskMapSource = {
  sv: {
    steps: {
      site: {
        title: "Något händer på sajten",
        note: "En order, en lead, en förening som väntar eller en avräkning.",
      },
      route: {
        title: "Rätt anställd tar det",
        note: "Förening, Orderliv, Pengar, Mejl eller Drift. I mitten delar de upp.",
      },
      draft: {
        title: "Utkast, inget går ut",
        note: "Hen lägger uppdraget som utkast. Du ser det i chatten till höger.",
      },
      approve: {
        title: "Du godkänner",
        note: "Godkänn och slå på. Utan ditt ja händer inget irreversibelt.",
      },
      do: {
        title: "Hen gör det när det händer igen",
        note: "Öppnar kort eller lägger utkast. Inte PAID. Inte deploy. Inte mejlpaus.",
      },
    },
    roles: {
      forening: {
        name: "Förening",
        watches: "Ny förening, inbjudan, kalkyl-lead, kampanj.",
        does: "Öppnar kort och förbereder inbjudan. Du godkänner föreningen.",
      },
      orderliv: {
        name: "Orderliv",
        watches: "Order lagd, betald, misslyckad, kampanj slut.",
        does: "Öppnar kort och lägger mejlutkast kring ordern.",
      },
      pengar: {
        name: "Pengar",
        watches: "Avräkning redo, utbetalning väntar.",
        does: "Skriver Fortnox-utkast och pay-pack. Du trycker PAID.",
      },
      mejl: {
        name: "Mejl",
        watches: "Inbjudan, kvitto, mejlpaus.",
        does: "Lägger utkast. Mejlpausen lyfter hen inte.",
      },
      drift: {
        name: "Drift",
        watches: "Grind, tysta jobb, heartbeat.",
        does: "Öppnar kort. Deploy körs aldrig.",
      },
    },
    siteEvents: {
      order: "Order",
      forening: "Förening",
      lead: "Lead",
      pengar: "Pengar",
      mejl: "Mejl",
    },
    deskActions: {
      card: "Kort",
      fortnox: "Fortnox-utkast",
      mail: "Mejlutkast",
    },
    cadence: {
      always: "Hela tiden",
      hourly: "Varje timme",
      every_6h: "Var 6:e timme",
      every_12h: "Var 12:e timme",
      daily: "En gång per dygn",
      weekly: "En gång per vecka",
    },
    /** Ett förslag på uppdrag: händelsen och vad agenten ska göra. */
    idea: "När {event}, {action}.",
    events: {
      "org.pending": "en förening väntar på granskning",
      "invite.created": "en inbjudan skapas",
      "order.created": "en order läggs",
      "order.paid": "en order blir betald",
      "order.failed": "en betalning misslyckas",
      "settlement.ready": "en avräkning är redo",
      "payout.pending": "en utbetalning väntar",
      "email.paused": "mejlpausen är på",
      "job.stale": "ett jobb tystnar",
      "calculator.lead": "någon lämnar en kalkyl-lead",
      "campaign.ended": "en kampanj avslutas",
    },
    actions: {
      "card.open": "öppna ett kort",
      "email.draft": "lägg mejlutkast",
      "fortnox.draft": "lägg Fortnox-utkast",
    },
  },
  en: {
    steps: {
      site: {
        title: "Something happens on the site",
        note: "An order, a lead, a club that is waiting or a settlement.",
      },
      route: {
        title: "The right one picks it up",
        note: "Club, Orders, Money, Email or Operations. In the middle they share it out.",
      },
      draft: {
        title: "A draft, nothing goes out",
        note: "They put the task down as a draft. You see it in the chat on the right.",
      },
      approve: {
        title: "You approve",
        note: "Approve and switch on. Nothing irreversible happens without your yes.",
      },
      do: {
        title: "They do it when it happens again",
        note: "Opens a card or adds a draft. No PAID. No deploy. No email pause.",
      },
    },
    roles: {
      forening: {
        name: "Club",
        watches: "New club, invitation, calculator lead, campaign.",
        does: "Opens cards and prepares the invitation. You approve the club.",
      },
      orderliv: {
        name: "Orders",
        watches: "Order placed, paid, failed, campaign ended.",
        does: "Opens cards and adds email drafts about the order.",
      },
      pengar: {
        name: "Money",
        watches: "Settlement ready, payout waiting.",
        does: "Writes Fortnox drafts and the pay pack. You press PAID.",
      },
      mejl: {
        name: "Email",
        watches: "Invitation, receipt, email pause.",
        does: "Adds drafts. Does not lift the email pause.",
      },
      drift: {
        name: "Operations",
        watches: "Gates, quiet jobs, heartbeat.",
        does: "Opens cards. Deploy is never run.",
      },
    },
    siteEvents: {
      order: "Order",
      forening: "Club",
      lead: "Lead",
      pengar: "Money",
      mejl: "Email",
    },
    deskActions: {
      card: "Card",
      fortnox: "Fortnox draft",
      mail: "Email draft",
    },
    cadence: {
      always: "All the time",
      hourly: "Every hour",
      every_6h: "Every 6 hours",
      every_12h: "Every 12 hours",
      daily: "Once a day",
      weekly: "Once a week",
    },
    idea: "When {event}, {action}.",
    events: {
      "org.pending": "a club is waiting for review",
      "invite.created": "an invitation is created",
      "order.created": "an order is placed",
      "order.paid": "an order is paid",
      "order.failed": "a payment fails",
      "settlement.ready": "a settlement is ready",
      "payout.pending": "a payout is waiting",
      "email.paused": "the email pause is on",
      "job.stale": "a job goes quiet",
      "calculator.lead": "someone leaves a calculator lead",
      "campaign.ended": "a campaign ends",
    },
    actions: {
      "card.open": "open a card",
      "email.draft": "add an email draft",
      "fortnox.draft": "add a Fortnox draft",
    },
  },
} as const satisfies Record<SourceLocale, unknown>;
export type DeskMapTexts = Texts<typeof deskMapSource>;
export const deskMap = withTranslations("deskMap", deskMapSource);
