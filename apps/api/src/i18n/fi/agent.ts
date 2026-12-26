import type { AgentBoardTexts, AgentRepliesTexts, ConductorLabelsTexts, DeskQuestionsTexts, GuardReasonsTexts, RuleResultsTexts, SeedDesksTexts } from "../texts/agent";

export const seedDesks: SeedDesksTexts = {
  forening: {
    name: "Seura",
    blurb: "Tarkastus, kutsut, laskurin liidit ja käyttöönotto.",
  },
  orderliv: {
    name: "Tilaukset",
    blurb: "Kassa, vahvistus ja mitä tapahtuu, kun tilaus etenee.",
  },
  pengar: {
    name: "Raha",
    blurb: "Tilitys ja maksatus. Sinä painat PAID. Mitään ei lähetetä itsestään.",
  },
  mejl: {
    name: "Sähköposti",
    blurb: "Lähetysten luonnokset. Sähköpostitaukoa en poista.",
  },
  drift: {
    name: "Ylläpito",
    blurb: "Syke, portit ja hiljentyneet työt. Ei koskaan julkaisua.",
  },
};

export const conductorLabels: ConductorLabelsTexts = {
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
  newTask: "Uusi tehtävä",
};

export const agentReplies: AgentRepliesTexts = {
  tooShort: "Olipa lyhyt. Milloin minun pitää tehdä se, ja mitä minun pitää tehdä? Yksi lause riittää.",
  askWhen: "Minkä pitää käynnistää se? Esimerkiksi kun tilaus tehdään, kun seura odottaa tai kun joku jättää liidin.",
  askWhat: "Mitä teen silloin? Avaanko kortin vai teenkö sähköposti- tai Fortnox-luonnoksen?",
  draft: "Lisään luonnoksen ”{title}”. Kun {when} → {then}. Hyväksy se tehtävien alla, kun se on kunnossa.",
  draftFortnox: "Lisään luonnoksen ”{title}”. Kun {when} → {then}. Se on Fortnox-luonnos. Mitään ei lähetetä. Sinä hoidat kirjauksen. Hyväksy se tehtävien alla, kun se on kunnossa.",
  draftEmail: "Lisään luonnoksen ”{title}”. Kun {when} → {then}. Sähköposteja ei lähde ennen kuin hyväksyt. Sähköpostitaukoa en poista. Hyväksy luonnos tehtävien alla, kun se on kunnossa.",
  greetingIam: "Olen {name}.",
  greetingWeAre: "Me olemme {names}.",
  theGroup: "ryhmä",
  greetingTasks: "Minulla on jo: {titles}.",
  greetingNoTasks: "Minulla ei ole vielä tehtäviä.",
  greetingOneOn: "1 on käytössä.",
  greetingOn: "{n} on käytössä.",
  greetingOneWaiting: "1 luonnos odottaa hyväksyntääsi.",
  greetingWaiting: "Hyväksyntääsi odottavia luonnoksia: {n}.",
  greetingEnd: "Kerro, mitä minun pitää tehdä, niin kuin kertoisit työntekijälle.",
  heard: "Olen {name}. Kuulen: ”{text}”.",
  noDraft: "En lisännyt luonnosta.",
  refuse: "En voi ottaa sitä hoitaakseni.",
  noted: "Merkitsin sen muistiin. Olen {name}. Kerro, milloin jotain pitää tapahtua, niin teen luonnoksen.",
  notedLater: "Tässä {name}. Merkitsin asian muistiin. En juuri nyt pysty miettimään sitä – vastaa hetken päästä uudelleen tai täydennä puuttuvat tiedot.",
  ready: "Minulla on kaikki tarvittava. Sano ”kun …”, niin lisään luonnoksen tehtävien alle.",
};

export const deskQuestions: DeskQuestionsTexts = {
  pengar: [
    "Mikä tapahtuma – tilitys valmis vai maksatus odottaa?",
    "Avaanko vain kortin vai teenkö Fortnox-luonnoksen?",
    "Kuka painaa PAID ja kirjoittaa pankin viitteen?",
  ],
  mejl: [
    "Mikä pohja – kutsu, kuitti vai muistutus?",
    "Kenelle, ja kuinka usein tarkistan?",
    "Kuka hyväksyy ennen kuin mitään lähtee talosta? Sähköpostitaukoa en poista.",
  ],
  order: [
    "Mikä tapahtuma – uusi, maksettu vai epäonnistunut tilaus?",
    "Kortti vai sähköpostiluonnos?",
    "Kuka hyväksyy, jos asia koskee rahaa?",
  ],
  forening: [
    "Koskeeko tämä tarkastusta, kutsua, laskurin liidiä vai kampanjaa?",
    "Mikä on ensimmäinen toimitus?",
    "Kuka hyväksyy seuran ennen kuin kauppa avautuu?",
  ],
  drift: [
    "Mitä valvon – porttia, hiljentyneitä töitä vai sähköpostitaukoa?",
    "Kortin avaaminen riittää yleensä. Julkaisua en käynnistä koskaan.",
  ],
  open: [
    "Mitä tarkalleen pitää tehdä – mikä on ensimmäinen toimitus?",
    "Milloin ja kuinka usein?",
    "Kuka hyväksyy ennen kuin mitään lähtee?",
  ],
};

export const guardReasons: GuardReasonsTexts = {
  deploy: "Julkaisua ei saa käynnistää.",
  paid: "PAID-merkintää ei tehdä täältä.",
  emailPause: "Sähköpostitaukoa ei poisteta täältä.",
  fortnox: "Fortnoxiin ei lähetetä mitään täältä. Luonnos käy hyvin.",
  bank: "Pankkiin ei kosketa täältä.",
  empty: "Tyhjä luonnos.",
};

export const ruleResults: RuleResultsTexts = {
  jobMissing: "Työtä ei löydy.",
  alreadyRun: "On jo suoritettu.",
  notApproved: "Odottaa, että hyväksyt tehtävän ja otat sen käyttöön.",
  unknownAction: "Tuntematon toimenpide.",
  emailDraft: "Agentti teki sähköpostiluonnoksen. Mitään ei lähetetty.",
  fortnoxDraft: "Agentti kirjoitti Fortnox-luonnoksen. Mitään ei lähetetty.",
  cardOpened: "Agentti avasi kortin taululle.",
  ruleMissing: "Tehtävää ei löydy.",
  approveFirst: "Hyväksy ja ota käyttöön ensin.",
  couldNotQueue: "Työtä ei voitu lisätä jonoon.",
};

export const agentBoard: AgentBoardTexts = {
  pulse: "Avoinna {open}, uusia {created}, ratkaistuja {resolved}, korjattuja {fixed}.",
  memory: "# MEMORY\n\nPysyvä ote ylläpidolle, kun Cursor-tiedosto ei ole kontissa.\nEi salaisuuksia.\n\n- Agentti on käyttöjärjestelmä. Julkaisu ja irreversible vaativat ihmisen.\n- Käsi ei poista sähköpostitaukoa (`FEATURE_EMAIL_DISABLED`).\n- Maksatus, Fortnox-lähetys ja pankki ovat aina peruuttamattomia.\n- Seuran osuus on 35 %.",
};
