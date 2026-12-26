import type { DeskMapTexts } from "../dictionaries/desk-map";

export const deskMap: DeskMapTexts = {
  steps: {
    site: {
      title: "Noe skjer på nettstedet",
      note: "En ordre, en lead, en klubb som venter eller et oppgjør.",
    },
    route: {
      title: "Riktig ansatt tar det",
      note: "Klubb, Ordreflyt, Penger, E-post eller Drift. I midten fordeler de.",
    },
    draft: {
      title: "Utkast, ingenting går ut",
      note: "Den ansatte legger oppdraget som utkast. Du ser det i chatten til høyre.",
    },
    approve: {
      title: "Du godkjenner",
      note: "Godkjenn og slå på. Uten ditt ja skjer ingenting uopprettelig.",
    },
    do: {
      title: "Den gjør det når det skjer igjen",
      note: "Åpner kort eller lager utkast. Ikke PAID. Ikke deploy. Ikke e-postpause.",
    },
  },
  roles: {
    forening: {
      name: "Klubb",
      watches: "Ny klubb, invitasjon, lead fra kalkulatoren, kampanje.",
      does: "Åpner kort og forbereder invitasjonen. Du godkjenner klubben.",
    },
    orderliv: {
      name: "Ordreflyt",
      watches: "Ordre lagt inn, betalt, mislyktes, kampanje avsluttet.",
      does: "Åpner kort og lager e-postutkast om ordren.",
    },
    pengar: {
      name: "Penger",
      watches: "Oppgjør klart, utbetaling venter.",
      does: "Skriver Fortnox-utkast og pay-pack. Du trykker PAID.",
    },
    mejl: {
      name: "E-post",
      watches: "Invitasjon, kvittering, e-postpause.",
      does: "Lager utkast. Opphever ikke e-postpausen.",
    },
    drift: {
      name: "Drift",
      watches: "Sperre, jobber som har stilnet, heartbeat.",
      does: "Åpner kort. Deploy kjøres aldri.",
    },
  },
  siteEvents: {
    order: "Ordre",
    forening: "Klubb",
    lead: "Lead",
    pengar: "Penger",
    mejl: "E-post",
  },
  deskActions: {
    card: "Kort",
    fortnox: "Fortnox-utkast",
    mail: "E-postutkast",
  },
  cadence: {
    always: "Hele tiden",
    hourly: "Hver time",
    every_6h: "Hver 6. time",
    every_12h: "Hver 12. time",
    daily: "En gang i døgnet",
    weekly: "En gang i uken",
  },
  idea: "Når {event}, {action}.",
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
};
