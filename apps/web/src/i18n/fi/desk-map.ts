import type { DeskMapTexts } from "../dictionaries/desk-map";

export const deskMap: DeskMapTexts = {
  steps: {
    site: {
      title: "Sivustolla tapahtuu jotain",
      note: "Tilaus, liidi, odottava seura tai tilitys.",
    },
    route: {
      title: "Oikea työntekijä ottaa sen",
      note: "Seura, Tilaukset, Raha, Sähköposti tai Ylläpito. Keskellä tehtävät jaetaan.",
    },
    draft: {
      title: "Luonnos, mitään ei lähde",
      note: "Hän tekee tehtävästä luonnoksen. Näet sen oikeanpuoleisessa chatissa.",
    },
    approve: {
      title: "Sinä hyväksyt",
      note: "Hyväksy ja ota käyttöön. Ilman hyväksyntääsi mitään peruuttamatonta ei tapahdu.",
    },
    do: {
      title: "Hän tekee sen, kun sama toistuu",
      note: "Avaa kortin tai tekee luonnoksen. Ei PAID-merkintää. Ei julkaisua. Ei sähköpostitaukoa.",
    },
  },
  roles: {
    forening: {
      name: "Seura",
      watches: "Uusi seura, kutsu, laskurin liidi, kampanja.",
      does: "Avaa kortteja ja valmistelee kutsun. Sinä hyväksyt seuran.",
    },
    orderliv: {
      name: "Tilaukset",
      watches: "Tilaus tehty, maksettu, epäonnistunut, kampanja päättynyt.",
      does: "Avaa kortteja ja tekee sähköpostiluonnoksia tilauksesta.",
    },
    pengar: {
      name: "Raha",
      watches: "Tilitys valmis, maksatus odottaa.",
      does: "Kirjoittaa Fortnox-luonnokset ja maksupaketin. Sinä painat PAID.",
    },
    mejl: {
      name: "Sähköposti",
      watches: "Kutsu, kuitti, sähköpostitauko.",
      does: "Tekee luonnoksia. Sähköpostitaukoa hän ei poista.",
    },
    drift: {
      name: "Ylläpito",
      watches: "Portit, hiljenneet ajot, heartbeat.",
      does: "Avaa kortteja. Julkaisua ei koskaan ajeta.",
    },
  },
  siteEvents: {
    order: "Tilaus",
    forening: "Seura",
    lead: "Liidi",
    pengar: "Raha",
    mejl: "Sähköposti",
  },
  deskActions: {
    card: "Kortti",
    fortnox: "Fortnox-luonnos",
    mail: "Sähköpostiluonnos",
  },
  cadence: {
    always: "Koko ajan",
    hourly: "Tunnin välein",
    every_6h: "6 tunnin välein",
    every_12h: "12 tunnin välein",
    daily: "Kerran päivässä",
    weekly: "Kerran viikossa",
  },
  idea: "Kun {event}, {action}.",
  events: {
    "org.pending": "seura odottaa tarkistusta",
    "invite.created": "kutsu luodaan",
    "order.created": "tilaus tehdään",
    "order.paid": "tilaus maksetaan",
    "order.failed": "maksu epäonnistuu",
    "settlement.ready": "tilitys on valmis",
    "payout.pending": "maksatus odottaa",
    "email.paused": "sähköpostitauko on päällä",
    "job.stale": "ajo hiljenee",
    "calculator.lead": "joku jättää laskurin liidin",
    "campaign.ended": "kampanja päättyy",
  },
  actions: {
    "card.open": "avaa kortti",
    "email.draft": "tee sähköpostiluonnos",
    "fortnox.draft": "tee Fortnox-luonnos",
  },
};
