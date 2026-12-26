import type { DeskMapTexts } from "../dictionaries/desk-map";

export const deskMap: DeskMapTexts = {
  steps: {
    site: {
      title: "Der sker noget på siden",
      note: "En ordre, et lead, en forening der venter eller en afregning.",
    },
    route: {
      title: "Den rette medarbejder tager den",
      note: "Forening, Ordrer, Penge, E-mail eller Drift. I midten fordeler de opgaverne.",
    },
    draft: {
      title: "Kladde, intet sendes",
      note: "De lægger opgaven ind som kladde. Du ser den i chatten til højre.",
    },
    approve: {
      title: "Du godkender",
      note: "Godkend og slå til. Uden dit ja sker der intet, som ikke kan fortrydes.",
    },
    do: {
      title: "De gør det, næste gang det sker",
      note: "Opretter kort eller kladder. Ikke PAID. Ikke deploy. Ikke mailpause.",
    },
  },
  roles: {
    forening: {
      name: "Forening",
      watches: "Ny forening, invitation, lead fra beregneren, kampagne.",
      does: "Opretter kort og forbereder invitationen. Du godkender foreningen.",
    },
    orderliv: {
      name: "Ordrer",
      watches: "Ordre afgivet, betalt, mislykket, kampagne slut.",
      does: "Opretter kort og kladder til e-mails om ordren.",
    },
    pengar: {
      name: "Penge",
      watches: "Afregning klar, udbetaling venter.",
      does: "Skriver Fortnox-kladder og udbetalingspakken. Du trykker PAID.",
    },
    mejl: {
      name: "E-mail",
      watches: "Invitation, kvittering, mailpause.",
      does: "Laver kladder. Ophæver ikke mailpausen.",
    },
    drift: {
      name: "Drift",
      watches: "Godkendelser, stille job, heartbeat.",
      does: "Opretter kort. Deploy køres aldrig.",
    },
  },
  siteEvents: {
    order: "Ordre",
    forening: "Forening",
    lead: "Lead",
    pengar: "Penge",
    mejl: "E-mail",
  },
  deskActions: {
    card: "Kort",
    fortnox: "Fortnox-kladde",
    mail: "Mailkladde",
  },
  cadence: {
    always: "Hele tiden",
    hourly: "Hver time",
    every_6h: "Hver 6. time",
    every_12h: "Hver 12. time",
    daily: "En gang i døgnet",
    weekly: "En gang om ugen",
  },
  idea: "Når {event}, så {action}.",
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
};
