import type { AgentBoardTexts, AgentRepliesTexts, ConductorLabelsTexts, DeskQuestionsTexts, GuardReasonsTexts, RuleResultsTexts, SeedDesksTexts } from "../texts/agent";

export const seedDesks: SeedDesksTexts = {
  forening: {
    name: "Forening",
    blurb: "Gennemgang, invitationer, beregner-leads og onboarding.",
  },
  orderliv: {
    name: "Ordrer",
    blurb: "Kasse, bekræftelse og hvad der sker, når en ordre flytter sig.",
  },
  pengar: {
    name: "Penge",
    blurb: "Afregning og udbetaling. Du trykker PAID. Intet sendes af sig selv.",
  },
  mejl: {
    name: "E-mail",
    blurb: "Kladder til udsendelser. E-mailpausen ophæver jeg ikke.",
  },
  drift: {
    name: "Drift",
    blurb: "Heartbeat, godkendelser og jobs, der går i stå. Aldrig deploy.",
  },
};

export const conductorLabels: ConductorLabelsTexts = {
  events: {
    "org.pending": "en forening venter på gennemgang",
    "invite.created": "en invitation bliver oprettet",
    "order.created": "en ordre bliver afgivet",
    "order.paid": "en ordre bliver betalt",
    "order.failed": "en betaling mislykkes",
    "settlement.ready": "en afregning er klar",
    "payout.pending": "en udbetaling venter",
    "email.paused": "mailpausen er slået til",
    "job.stale": "et job går i stå",
    "calculator.lead": "nogen efterlader et lead i beregneren",
    "campaign.ended": "en kampagne afsluttes",
  },
  actions: {
    "card.open": "opret et kort",
    "email.draft": "lav en mailkladde",
    "fortnox.draft": "lav en Fortnox-kladde",
  },
  newTask: "Ny opgave",
};

export const agentReplies: AgentRepliesTexts = {
  tooShort: "Det var kort. Hvornår skal jeg gøre det, og hvad skal jeg gøre? En sætning er nok.",
  askWhen: "Hvad skal udløse det? F.eks. når en ordre afgives, når en forening venter, eller når nogen efterlader et lead.",
  askWhat: "Hvad skal jeg så gøre? Oprette et kort, lave en e-mailkladde eller en Fortnox-kladde?",
  draft: "Jeg opretter kladden \"{title}\". Når {when} → {then}. Godkend den under opgaverne, når den ser rigtig ud.",
  draftFortnox: "Jeg opretter kladden \"{title}\". Når {when} → {then}. Det er en Fortnox-kladde. Intet sendes. Du trykker bogfør. Godkend den under opgaverne, når den ser rigtig ud.",
  draftEmail: "Jeg opretter kladden \"{title}\". Når {when} → {then}. Der sendes ingen e-mail, før du godkender. E-mailpausen ophæver jeg ikke. Godkend den under opgaverne, når den ser rigtig ud.",
  greetingIam: "Jeg er {name}.",
  greetingWeAre: "Vi er {names}.",
  theGroup: "gruppen",
  greetingTasks: "Jeg har allerede: {titles}.",
  greetingNoTasks: "Jeg har ingen opgaver endnu.",
  greetingOneOn: "1 er slået til.",
  greetingOn: "{n} er slået til.",
  greetingOneWaiting: "1 kladde venter på din godkendelse.",
  greetingWaiting: "{n} kladder venter på din godkendelse.",
  greetingEnd: "Sig, hvad jeg skal gøre, som til en medarbejder.",
  heard: "Jeg er {name}. Jeg hører \"{text}\".",
  noDraft: "Jeg har ikke oprettet nogen kladde.",
  refuse: "Den kan jeg ikke tage.",
  noted: "Jeg har noteret det. Jeg er {name}. Sig, hvornår noget skal ske, så opretter jeg en kladde.",
  notedLater: "{name} her. Jeg har noteret det. Lige nu kan jeg ikke tænke det igennem – svar igen om lidt, eller udfyld det, der mangler.",
  ready: "Jeg har det, jeg skal bruge. Sig \"når …\", så opretter jeg en kladde under opgaverne.",
};

export const deskQuestions: DeskQuestionsTexts = {
  pengar: [
    "Hvilken hændelse – at afregningen er klar, eller at en udbetaling venter?",
    "Skal jeg bare oprette et kort eller lave en Fortnox-kladde?",
    "Hvem trykker PAID og skriver bankreferencen?",
  ],
  mejl: [
    "Hvilken skabelon – invitation, kvittering eller påmindelse?",
    "Til hvem, og hvor tit skal jeg kigge?",
    "Hvem godkender, før noget sendes ud af huset? E-mailpausen ophæver jeg ikke.",
  ],
  order: [
    "Hvilken hændelse – ny, betalt eller mislykket ordre?",
    "Kort eller e-mailkladde?",
    "Hvem godkender, hvis det handler om penge?",
  ],
  forening: [
    "Handler det om gennemgang, invitation, beregner-lead eller kampagne?",
    "Hvad skal den første leverance være?",
    "Hvem godkender foreningen, før butikken åbner?",
  ],
  drift: [
    "Hvad skal jeg holde øje med – godkendelser, jobs, der går i stå, eller e-mailpausen?",
    "Det er som regel nok at oprette et kort. Deploy kører jeg aldrig.",
  ],
  open: [
    "Hvad skal der helt konkret gøres – hvad er første leverance?",
    "Hvornår og hvor tit?",
    "Hvem godkender, før noget sendes ud?",
  ],
};

export const guardReasons: GuardReasonsTexts = {
  deploy: "Deploy må ikke køres.",
  paid: "PAID trykkes ikke herfra.",
  emailPause: "E-mailpausen ophæves ikke herfra.",
  fortnox: "Der sendes ikke til Fortnox herfra. En kladde er i orden.",
  bank: "Banken røres ikke herfra.",
  empty: "Tom kladde.",
};

export const ruleResults: RuleResultsTexts = {
  jobMissing: "Jobbet blev ikke fundet.",
  alreadyRun: "Allerede kørt.",
  notApproved: "Venter på, at du godkender og slår opgaven til.",
  unknownAction: "Ukendt handling.",
  emailDraft: "Agenten har lavet en e-mailkladde. Intet blev sendt.",
  fortnoxDraft: "Agenten har skrevet en Fortnox-kladde. Intet blev sendt.",
  cardOpened: "Agenten har oprettet et kort på tavlen.",
  ruleMissing: "Opgaven blev ikke fundet.",
  approveFirst: "Godkend og slå til først.",
  couldNotQueue: "Kunne ikke sætte jobbet i kø.",
};

export const agentBoard: AgentBoardTexts = {
  pulse: "{open} åbne, {created} nye, {resolved} løste, {fixed} rettede.",
  memory: "# MEMORY\n\nHoldbart uddrag til admin, når Cursor-filen ikke findes i containeren.\nIngen hemmeligheder.\n\n- Agenten er et OS. Deploy og irreversible handlinger kræver et menneske.\n- E-mailpausen (`FEATURE_EMAIL_DISABLED`) ophæves ikke af en Hand.\n- Udbetaling, afsendelse til Fortnox og bank er altid irreversible.\n- Klubbens andel er 35 %.",
};
