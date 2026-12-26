import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/**
 * Agentens bord som de såddes. Borden sparas på svenska i databasen och visas
 * på läsarens språk så länge namnet eller raden är kvar som den såddes.
 */
const seedDesksSource = {
  forening: {
    sv: {
      name: "Förening",
      blurb: "Granskning, inbjudningar, kalkyl-leads och onboarding.",
    },
    en: {
      name: "Club",
      blurb: "Review, invitations, calculator leads and onboarding.",
    },
  },
  orderliv: {
    sv: {
      name: "Orderliv",
      blurb: "Kassa, bekräftelse och vad som händer när en order rör sig.",
    },
    en: {
      name: "Orders",
      blurb: "Checkout, confirmation and what happens when an order moves.",
    },
  },
  pengar: {
    sv: {
      name: "Pengar",
      blurb: "Avräkning och utbetalning. Du trycker PAID. Inget skickas av sig självt.",
    },
    en: {
      name: "Money",
      blurb: "Settlement and payout. You press PAID. Nothing is sent on its own.",
    },
  },
  mejl: {
    sv: {
      name: "Mejl",
      blurb: "Utkast till utskick. Mejlpausen lyfter jag inte.",
    },
    en: {
      name: "Email",
      blurb: "Drafts for mailings. I do not lift the email pause.",
    },
  },
  drift: {
    sv: {
      name: "Drift",
      blurb: "Heartbeat, grind och tysta jobb. Aldrig deploy.",
    },
    en: {
      name: "Operations",
      blurb: "Heartbeat, gates and jobs that go quiet. Never deploy.",
    },
  },
} as const;
export type SeedDesksTexts = Texts<typeof seedDesksSource>;
export const seedDesks = withTranslations("seedDesks", seedDesksSource);

/** Händelser och åtgärder i agentens regler: "När {händelse} → {åtgärd}". */
const conductorLabelsSource = {
  sv: {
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
    newTask: "Nytt uppdrag",
  },
  en: {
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
    newTask: "New task",
  },
} as const;
export type ConductorLabelsTexts = Texts<typeof conductorLabelsSource>;
export const conductorLabels = withTranslations("conductorLabels", conductorLabelsSource);

/** Det agenten svarar i chatten när svaret inte skrivs av modellen. */
const agentRepliesSource = {
  sv: {
    tooShort:
      "Det var kort. När ska jag göra det, och vad ska jag göra? En mening räcker.",
    askWhen:
      "Vad ska utlösa det? Till exempel när en order läggs, när en förening väntar eller när någon lämnar en lead.",
    askWhat:
      "Vad ska jag göra då? Öppna ett kort, lägga mejlutkast eller Fortnox-utkast?",
    draft:
      "Jag lägger utkastet “{title}”. När {when} → {then}. Godkänn det under uppgifterna när det stämmer.",
    draftFortnox:
      "Jag lägger utkastet “{title}”. När {when} → {then}. Det är ett Fortnox-utkast. Inget skickas. Du trycker bokför. Godkänn det under uppgifterna när det stämmer.",
    draftEmail:
      "Jag lägger utkastet “{title}”. När {when} → {then}. Mejl går inte förrän du godkänner. Mejlpausen lyfter jag inte. Godkänn det under uppgifterna när det stämmer.",
    greetingIam: "Jag är {name}.",
    greetingWeAre: "Vi är {names}.",
    theGroup: "gruppen",
    greetingTasks: "Jag har redan: {titles}.",
    greetingNoTasks: "Jag har inga uppdrag än.",
    greetingOneOn: "1 är på.",
    greetingOn: "{n} är på.",
    greetingOneWaiting: "1 utkast väntar på att du godkänner.",
    greetingWaiting: "{n} utkast väntar på att du godkänner.",
    greetingEnd: "Säg vad jag ska göra, som till en anställd.",
    heard: "Jag är {name}. Jag hör “{text}”.",
    noDraft: "Jag lade inget utkast.",
    refuse: "Jag kan inte ta det.",
    noted:
      "Jag har antecknat det. Jag är {name}. Säg när något ska hända så lägger jag ett utkast.",
    notedLater:
      "{name} här. Jag har antecknat. Just nu når jag inte tanken — svara igen om en stund, eller fyll i det som saknas.",
    ready:
      "Jag har det jag behöver. Säg “när …” så lägger jag ett utkast under uppgifterna.",
  },
  en: {
    tooShort:
      "Short one. When should I do it, and what should I do? One sentence is enough.",
    askWhen:
      "What should trigger it? For example when an order is placed, when a club is waiting or when someone leaves a lead.",
    askWhat:
      "What should I do then? Open a card, add an email draft or a Fortnox draft?",
    draft:
      "I will add the draft “{title}”. When {when} → {then}. Approve it under the tasks when it looks right.",
    draftFortnox:
      "I will add the draft “{title}”. When {when} → {then}. It is a Fortnox draft. Nothing is sent. You do the bookkeeping. Approve it under the tasks when it looks right.",
    draftEmail:
      "I will add the draft “{title}”. When {when} → {then}. No email goes out until you approve. I do not lift the email pause. Approve it under the tasks when it looks right.",
    greetingIam: "I am {name}.",
    greetingWeAre: "We are {names}.",
    theGroup: "the group",
    greetingTasks: "I already have: {titles}.",
    greetingNoTasks: "I have no tasks yet.",
    greetingOneOn: "1 is on.",
    greetingOn: "{n} are on.",
    greetingOneWaiting: "1 draft is waiting for your approval.",
    greetingWaiting: "{n} drafts are waiting for your approval.",
    greetingEnd: "Tell me what to do, as you would a member of staff.",
    heard: "I am {name}. I hear “{text}”.",
    noDraft: "I did not add a draft.",
    refuse: "I cannot take that on.",
    noted:
      "I have noted that. I am {name}. Tell me when something should happen and I will add a draft.",
    notedLater:
      "{name} here. I have noted that. I cannot think it through right now. Reply again in a while, or fill in what is missing.",
    ready:
      "I have what I need. Say “when …” and I will add a draft under the tasks.",
  },
} as const;
export type AgentRepliesTexts = Texts<typeof agentRepliesSource>;
export const agentReplies = withTranslations("agentReplies", agentRepliesSource);

/** Motfrågor per ämne, tills uppdraget går att utföra. */
const deskQuestionsSource = {
  pengar: {
    sv: [
      "Vilken händelse — avräkning redo eller utbetalning väntar?",
      "Ska jag bara öppna ett kort, eller lägga ett Fortnox-utkast?",
      "Vem trycker PAID och skriver bankreferensen?",
    ],
    en: [
      "Which event: a settlement is ready or a payout is waiting?",
      "Should I only open a card, or add a Fortnox draft?",
      "Who presses PAID and enters the bank reference?",
    ],
  },
  mejl: {
    sv: [
      "Vilken mall — inbjudan, kvitto eller påminnelse?",
      "Till vem, och hur ofta ska jag kika?",
      "Vem godkänner innan något lämnar huset? Mejlpausen lyfter jag inte.",
    ],
    en: [
      "Which template: invitation, receipt or reminder?",
      "To whom, and how often should I check?",
      "Who approves before anything goes out? I do not lift the email pause.",
    ],
  },
  order: {
    sv: [
      "Vilken händelse — ny order, betald eller misslyckad?",
      "Kort eller mejlutkast?",
      "Vem godkänner om det rör pengar?",
    ],
    en: [
      "Which event: a new order, a paid one or a failed one?",
      "A card or an email draft?",
      "Who approves if it involves money?",
    ],
  },
  forening: {
    sv: [
      "Gäller det granskning, inbjudan, kalkyl-lead eller kampanj?",
      "Vad ska första leveransen vara?",
      "Vem godkänner föreningen innan shoppen öppnar?",
    ],
    en: [
      "Is it about review, an invitation, a calculator lead or a campaign?",
      "What should the first delivery be?",
      "Who approves the club before the shop opens?",
    ],
  },
  drift: {
    sv: [
      "Vad ska jag vakta — grind, tysta jobb eller mejlpaus?",
      "Öppna kort räcker oftast. Deploy kör jag aldrig.",
    ],
    en: [
      "What should I watch: the gate, jobs that go quiet or the email pause?",
      "Opening a card is usually enough. I never run a deploy.",
    ],
  },
  open: {
    sv: [
      "Vad ska göras, konkret — första leveransen?",
      "När och hur ofta?",
      "Vem godkänner innan något går ut?",
    ],
    en: [
      "What exactly needs doing, and what is the first delivery?",
      "When and how often?",
      "Who approves before anything goes out?",
    ],
  },
} as const;
export type DeskQuestionsTexts = Texts<typeof deskQuestionsSource>;
export const deskQuestions = withTranslations("deskQuestions", deskQuestionsSource);

/** Det agenten aldrig gör, och varför. */
const guardReasonsSource = {
  sv: {
    deploy: "Deploy får inte köras.",
    paid: "PAID trycks inte härifrån.",
    emailPause: "Mejlpausen lyfts inte härifrån.",
    fortnox: "Fortnox skickas inte härifrån. Utkast går bra.",
    bank: "Banken rörs inte härifrån.",
    empty: "Tomt utkast.",
  },
  en: {
    deploy: "Deploy must not be run.",
    paid: "PAID is not pressed from here.",
    emailPause: "The email pause is not lifted from here.",
    fortnox: "Nothing is sent to Fortnox from here. A draft is fine.",
    bank: "The bank is not touched from here.",
    empty: "Empty draft.",
  },
} as const;
export type GuardReasonsTexts = Texts<typeof guardReasonsSource>;
export const guardReasons = withTranslations("guardReasons", guardReasonsSource);

/** Svaret när någon kör en av agentens regler för hand. */
const ruleResultsSource = {
  sv: {
    jobMissing: "Jobbet saknas.",
    alreadyRun: "Redan kört.",
    notApproved: "Väntar på att du godkänner och slår på uppgiften.",
    unknownAction: "Okänd åtgärd.",
    emailDraft: "Agenten lade ett mejlutkast. Inget skickades.",
    fortnoxDraft: "Agenten skrev ett Fortnox-utkast. Inget skickades.",
    cardOpened: "Agenten öppnade ett kort på tavlan.",
    ruleMissing: "Uppgiften saknas.",
    approveFirst: "Godkänn och slå på först.",
    couldNotQueue: "Kunde inte lägga jobbet.",
  },
  en: {
    jobMissing: "The job was not found.",
    alreadyRun: "Already run.",
    notApproved: "Waiting for you to approve and switch on the task.",
    unknownAction: "Unknown action.",
    emailDraft: "The agent added an email draft. Nothing was sent.",
    fortnoxDraft: "The agent wrote a Fortnox draft. Nothing was sent.",
    cardOpened: "The agent opened a card on the board.",
    ruleMissing: "The task was not found.",
    approveFirst: "Approve and switch on first.",
    couldNotQueue: "Could not queue the job.",
  },
} as const;
export type RuleResultsTexts = Texts<typeof ruleResultsSource>;
export const ruleResults = withTranslations("ruleResults", ruleResultsSource);

/** Agentens tavla: pulsens sammanfattning och det medföljande minnet. */
const agentBoardSource = {
  sv: {
    pulse: "{open} öppna, {created} nya, {resolved} lösta, {fixed} lagade.",
    memory:
      "# MEMORY\n\nHållbart excerpt för admin när Cursor-filen inte finns i containern.\nInga hemligheter.\n\n- Agenten är ett OS. Deploy och irreversible kräver människa.\n- Mejlpaus (`FEATURE_EMAIL_DISABLED`) lyfts inte av en Hand.\n- Utbetalning, Fortnox-skick och bank är alltid irreversibla.\n- Klubbandelen är 35 %.",
  },
  en: {
    pulse: "{open} open, {created} new, {resolved} resolved, {fixed} fixed.",
    memory:
      "# MEMORY\n\nA durable excerpt for admin when the Cursor file is not in the container.\nNo secrets.\n\n- The agent is an OS. Deploy and irreversible actions require a person.\n- The email pause (`FEATURE_EMAIL_DISABLED`) is not lifted by a Hand.\n- Payouts, sending to Fortnox and the bank are always irreversible.\n- The club's share is 35%.",
  },
} as const;
export type AgentBoardTexts = Texts<typeof agentBoardSource>;
export const agentBoard = withTranslations("agentBoard", agentBoardSource);
