import type { AgentBoardTexts, AgentRepliesTexts, ConductorLabelsTexts, DeskQuestionsTexts, GuardReasonsTexts, RuleResultsTexts, SeedDesksTexts } from "../texts/agent";

export const seedDesks: SeedDesksTexts = {
  forening: {
    name: "Klubb",
    blurb: "Gjennomgang, invitasjoner, kalkulator-leads og onboarding.",
  },
  orderliv: {
    name: "Ordreflyt",
    blurb: "Kasse, bekreftelse og det som skjer når en ordre beveger seg.",
  },
  pengar: {
    name: "Penger",
    blurb: "Oppgjør og utbetaling. Du trykker PAID. Ingenting sendes av seg selv.",
  },
  mejl: {
    name: "E-post",
    blurb: "Utkast til utsendelser. E-postpausen opphever jeg ikke.",
  },
  drift: {
    name: "Drift",
    blurb: "Heartbeat, sperrer og jobber som blir stille. Aldri deploy.",
  },
};

export const conductorLabels: ConductorLabelsTexts = {
  events: {
    "org.pending": "en klubb venter på gjennomgang",
    "invite.created": "en invitasjon opprettes",
    "order.created": "en ordre legges inn",
    "order.paid": "en ordre blir betalt",
    "order.failed": "en betaling mislykkes",
    "settlement.ready": "et oppgjør er klart",
    "payout.pending": "en utbetaling venter",
    "email.paused": "e-postpausen er på",
    "job.stale": "en jobb blir stille",
    "calculator.lead": "noen legger igjen en lead i kalkulatoren",
    "campaign.ended": "en kampanje avsluttes",
  },
  actions: {
    "card.open": "åpne et kort",
    "email.draft": "lag et e-postutkast",
    "fortnox.draft": "lag et Fortnox-utkast",
  },
  newTask: "Nytt oppdrag",
};

export const agentReplies: AgentRepliesTexts = {
  tooShort: "Det var kort. Når skal jeg gjøre det, og hva skal jeg gjøre? Én setning holder.",
  askWhen: "Hva skal utløse det? For eksempel når en ordre legges inn, når en klubb venter eller når noen legger igjen en lead.",
  askWhat: "Hva skal jeg gjøre da? Åpne et kort, lage et e-postutkast eller et Fortnox-utkast?",
  draft: "Jeg lager utkastet «{title}». Når {when} → {then}. Godkjenn det under oppgavene når det stemmer.",
  draftFortnox: "Jeg lager utkastet «{title}». Når {when} → {then}. Det er et Fortnox-utkast. Ingenting sendes. Du trykker bokfør. Godkjenn det under oppgavene når det stemmer.",
  draftEmail: "Jeg lager utkastet «{title}». Når {when} → {then}. Ingen e-post går ut før du godkjenner. E-postpausen opphever jeg ikke. Godkjenn det under oppgavene når det stemmer.",
  greetingIam: "Jeg er {name}.",
  greetingWeAre: "Vi er {names}.",
  theGroup: "gruppen",
  greetingTasks: "Jeg har allerede: {titles}.",
  greetingNoTasks: "Jeg har ingen oppdrag ennå.",
  greetingOneOn: "1 er på.",
  greetingOn: "{n} er på.",
  greetingOneWaiting: "1 utkast venter på godkjenningen din.",
  greetingWaiting: "{n} utkast venter på godkjenningen din.",
  greetingEnd: "Si hva jeg skal gjøre, som til en ansatt.",
  heard: "Jeg er {name}. Jeg hører «{text}».",
  noDraft: "Jeg lagde ikke noe utkast.",
  refuse: "Det kan jeg ikke ta på meg.",
  noted: "Jeg har notert det. Jeg er {name}. Si fra når noe skal skje, så lager jeg et utkast.",
  notedLater: "{name} her. Jeg har notert det. Akkurat nå får jeg ikke tenkt – svar igjen om litt, eller fyll inn det som mangler.",
  ready: "Jeg har det jeg trenger. Si «når …», så lager jeg et utkast under oppgavene.",
};

export const deskQuestions: DeskQuestionsTexts = {
  pengar: [
    "Hvilken hendelse – oppgjør klart eller utbetaling som venter?",
    "Skal jeg bare åpne et kort, eller lage et Fortnox-utkast?",
    "Hvem trykker PAID og skriver inn bankreferansen?",
  ],
  mejl: [
    "Hvilken mal – invitasjon, kvittering eller påminnelse?",
    "Til hvem, og hvor ofte skal jeg sjekke?",
    "Hvem godkjenner før noe går ut av huset? E-postpausen opphever jeg ikke.",
  ],
  order: [
    "Hvilken hendelse – ny ordre, betalt eller mislykket?",
    "Kort eller e-postutkast?",
    "Hvem godkjenner hvis det gjelder penger?",
  ],
  forening: [
    "Gjelder det gjennomgang, invitasjon, kalkulator-lead eller kampanje?",
    "Hva skal den første leveransen være?",
    "Hvem godkjenner klubben før butikken åpner?",
  ],
  drift: [
    "Hva skal jeg passe på – sperren, jobber som blir stille eller e-postpausen?",
    "Et åpent kort holder som regel. Deploy kjører jeg aldri.",
  ],
  open: [
    "Hva skal gjøres, konkret – og hva er første leveranse?",
    "Når og hvor ofte?",
    "Hvem godkjenner før noe går ut?",
  ],
};

export const guardReasons: GuardReasonsTexts = {
  deploy: "Deploy får ikke kjøres.",
  paid: "PAID trykkes ikke herfra.",
  emailPause: "E-postpausen oppheves ikke herfra.",
  fortnox: "Ingenting sendes til Fortnox herfra. Utkast går bra.",
  bank: "Banken røres ikke herfra.",
  empty: "Tomt utkast.",
};

export const ruleResults: RuleResultsTexts = {
  jobMissing: "Fant ikke jobben.",
  alreadyRun: "Allerede kjørt.",
  notApproved: "Venter på at du godkjenner og slår på oppgaven.",
  unknownAction: "Ukjent handling.",
  emailDraft: "Agenten lagde et e-postutkast. Ingenting ble sendt.",
  fortnoxDraft: "Agenten skrev et Fortnox-utkast. Ingenting ble sendt.",
  cardOpened: "Agenten åpnet et kort på tavlen.",
  ruleMissing: "Fant ikke oppgaven.",
  approveFirst: "Godkjenn og slå på først.",
  couldNotQueue: "Kunne ikke legge jobben i kø.",
};

export const agentBoard: AgentBoardTexts = {
  pulse: "{open} åpne, {created} nye, {resolved} løst, {fixed} reparert.",
  memory: "# MEMORY\n\nVarig utdrag for admin når Cursor-filen ikke finnes i containeren.\nIngen hemmeligheter.\n\n- Agenten er et OS. Deploy og irreversible krever et menneske.\n- E-postpausen (`FEATURE_EMAIL_DISABLED`) oppheves ikke av en Hand.\n- Utbetaling, sending til Fortnox og bank er alltid irreversible.\n- Klubbandelen er 35 %.",
};
