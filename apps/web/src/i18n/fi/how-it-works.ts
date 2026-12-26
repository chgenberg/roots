import type { HowItWorksTexts } from "../dictionaries/how-it-works";

export const howItWorks: HowItWorksTexts = {
  metaTitle: "Näin myynti etenee",
  metaDescription: "Ensimmäisestä puhelusta toimitukseen ja maksatukseen. Näin seura, joukkue tai luokka myy Rootsia, vaihe vaiheelta.",
  title: "Näin myynti etenee",
  lead: "Enemmän yhteisölle. Vähemmän hallinnointia.",
  body: "Rahan kerääminen seuralle, joukkueelle tai luokalle kuuluu olla helppoa. Siksi Roots auttaa teitä koko myynnin ajan – premium-tuotteilla, omilla verkkokaupoilla, selkeillä ohjeilla ja yhteyshenkilöllä, joka on mukana alusta loppuun.",
  heroCta: "Katso, mitä voitte tienata",
  stripLabel: "Koko prosessi kuudessa vaiheessa",
  stripShort: {
    plan: "Suunnittelu",
    shops: "Verkkokauppa",
    share: "Jaa linkki",
    delivery: "Toimitus",
    result: "Tuotto",
    repeat: "Uusintaostot",
  },
  steps: [
    {
      title: "Suunnittelemme yhdessä",
      lead: "Mihin haluatte kerätä rahaa?",
      body: [
        "Turnaukseen, luokkaretkeen vai enemmän liikkumavaraa arjen toimintaan? Päätämme yhdessä tavoitteen ja myyntijakson. Te nimeätte yhteyshenkilön, joka koordinoi ja kannustaa ryhmää. Roots auttaa suunnittelussa, tiedotuksessa ja seurannassa.",
      ],
      cta: {
        label: "Ilmoita kiinnostuksesi",
      },
    },
    {
      title: "Jokainen saa oman verkkokaupan",
      lead: "Autamme teidät valmiiksi.",
      body: [
        "Pystytämme myynnin ja autamme saamaan osallistujat mukaan. Jokainen myyjä saa oman verkkokaupan ja linkin, jonka voi jakaa. Saatte tietoa, oppaita ja materiaalia, joiden avulla on helppo päästä alkuun ja saada kaikki mukaan.",
      ],
    },
    {
      title: "Jakakaa linkki – myynti alkakoon",
      lead: "Tavoittakaa perhe, ystävät, naapurit ja työkaverit.",
      body: [
        "Kertokaa, mihin keräätte, ja jakakaa oma linkkinne tekstiviestillä, sähköpostilla ja somessa. Asiakas valitsee tuotteet ja maksaa suoraan verkkokaupassa. Teidän ei tarvitse kerätä tilauslistoja eikä karhuta maksuja.",
        "Myyntijakson aikana autamme vinkeillä ja seurannalla. Yhteyshenkilönne Rootsilla on lähellä.",
      ],
      cta: {
        label: "Vinkkejä onnistuneeseen myyntiin",
      },
    },
    {
      title: "Toimitus, joka sopii teille ja asiakkaillenne",
      lead: "Yhtenä toimituksena seuralle, joukkueelle tai luokalle.",
      body: [
        "Yhteistoimitus on pääasiallinen tapa. Kotiinkuljetusta voidaan tarjota lisävalintana.",
      ],
      options: [
        {
          title: "Yhteistoimitus seuralle, joukkueelle tai luokalle",
          body: "Pakkaamme tuotteet joukkueittain ja myyjittäin lajiteltuina ja lähetämme ne yhteiseen toimitusosoitteeseenne. Selkeiden toimituslistojen avulla myyjien on helppo jakaa oikeat tuotteet asiakkailleen.",
        },
        {
          title: "Kotiinkuljetus, kun se on tarjolla",
          body: "Kun kotiinkuljetus on käytössä, asiakas voi valita sen kassalla ja maksaa silloin toimituskulut. Roots hoitaa pakkaamisen ja toimituksen loppuun asti, ja teille jää vähemmän paketteja jaettavaksi.",
        },
      ],
      note: "Toimitustavasta riippumatta asiakas tilaa ja maksaa suoraan verkkokaupassa.",
    },
    {
      title: "Katsokaa tulos ja saakaa tuottonne",
      lead: "Yhdessä olette luoneet uusia mahdollisuuksia.",
      body: [
        "Teemme yhteenvedon myynnistä ja maksamme tuottonne. Saatte selkeät talousraportit joukkueittain ja myyjittäin, joten voitte seurata tulosta ja jakaa rahat seuran sisällä.",
        "Nyt olette lähempänä sitä, mihin keräsitte – ja teillä on jotain, mistä olla yhdessä ylpeitä.",
      ],
    },
    {
      title: "Antakaa arjen uusintaostojen jatkaa hyvän tekemistä",
      lead: "Päättynyt myyntijakso voi olla alku jollekin suuremmalle.",
      body: [
        "Shampoota, hoitoainetta ja suihkusaippuaa käytetään joka päivä, ja niitä tarvitsee ostaa lisää. Kun myytte seuraavan kerran, samat asiakkaat voivat ostaa uudelleen.",
      ],
    },
  ],
  flowLabels: {
    goal: "Tavoitteenne",
    goalExamples: [
      "Turnaus",
      "Luokkaretki",
      "Toiminta",
    ],
    period: "Myyntijakso",
    contact: "Yhteyshenkilö",
    club: "Seura",
    seller: "Myyjä",
    link: "Oma linkki",
    audiences: [
      "Perhe",
      "Ystävät",
      "Naapurit",
      "Työkaverit",
    ],
    pays: "Maksaa verkkokaupassa",
    order: "Tilaus",
    collected: "Yhteistoimitus",
    collectedSub: "Lajiteltu joukkueittain ja myyjittäin",
    home: "Kotiin asiakkaalle",
    homeSub: "Kun kotiinkuljetus on tarjolla",
    report: "Raportti joukkueittain",
    teamA: "P12",
    teamB: "T11",
    teamC: "P14",
    payout: "Maksatus",
    share: "35 %",
    daily: "Käytetään joka päivä",
    refill: "Asiakas ostaa uudelleen",
    support: "Tukee teitä taas",
    between: "Seuraavalla myyntijaksolla",
  },
  skipTitle: "Mitä teidän ei tarvitse tehdä",
  skipIntro: "Rootsin kanssa myynnin raskaat vaiheet jäävät pois.",
  skip: [
    {
      title: "Ei tilauslistojen keräämistä",
      body: "Asiakas tilaa suoraan myyjän omasta verkkokaupasta. Teidän ei tarvitse kerätä eikä kirjata tilauksia käsin.",
    },
    {
      title: "Ei asiakkaiden maksujen hoitamista",
      body: "Asiakas maksaa kortilla suoraan verkkokaupassa. Teidän ei tarvitse kerätä rahaa eikä pitää kirjaa siitä, kuka on maksanut.",
    },
    {
      title: "Ei maksamattomien ostosten karhuamista",
      body: "Maksu tapahtuu tilauksen yhteydessä, joten asiakkaille ei tarvitse lähettää muistutuksia.",
    },
    {
      title: "Ei tilausten lajittelua ja pakkaamista",
      body: "Yhteistoimituksessa tuotteet tulevat valmiiksi joukkueittain ja myyjittäin lajiteltuina, ja mukana on selkeät listat jakamista varten.",
    },
    {
      title: "Ei kotiin lähetettävien ostosten jakamista",
      body: "Kun kotiinkuljetus on tarjolla ja asiakas valitsee sen, Roots hoitaa pakkaamisen ja toimituksen suoraan asiakkaalle.",
    },
    {
      title: "Ei myynnin ja tuoton laskemista",
      body: "Roots kokoaa tuloksen joukkueittain ja myyjittäin. Saatte tiedot, joiden avulla voitte jakaa seuran tuoton.",
    },
    {
      title: "Ei myyntimateriaalien tekemistä itse",
      body: "Saatte tietoa, oppaita ja materiaalia, joiden avulla osallistujat pääsevät alkuun ja voivat jakaa omia linkkejään.",
    },
  ],
  skipSummaryTitle: "Enemmän aikaa yhdessäololle",
  skipSummaryBody: "Te keskitytte tavoitteeseen ja linkin jakamiseen. Roots hoitaa tilaukset, maksut, toimituksen ja raportoinnin.",
  allTheWayTitle: "Olemme mukana koko matkan",
  allTheWayBody: "Ensimmäisestä puhelusta toimitukseen, seurantaan ja seuraavaan myyntiin. Käytämme nykyaikaista tekniikkaa työn helpottamiseen ja henkilökohtaista yhteydenpitoa teidän tukemiseenne.",
  allTheWayCta: "Aloita Rootsin käyttö",
  tipsTitle: "Vinkkejä onnistuneeseen myyntiin",
  tipsIntro: "Kaikki alkaa yhteisestä tavoitteesta ja linkistä, jonka useampi näkee. Tässä muutama helppo tapa päästä alkuun ja pitää innostus yllä myyntijakson ajan.",
  tips: [
    {
      title: "Kertokaa, mihin keräätte",
      body: "Tehkää tavoitteesta konkreettinen. Turnaus, luokkaretki tai uudet peliasut auttavat asiakasta ymmärtämään, mihin ostos auttaa.",
    },
    {
      title: "Auttakaa kaikki alkuun",
      body: "Varmistakaa, että jokaisella osallistujalla on oma linkki ja että hän osaa jakaa sen. Käyttäkää siihen muutama minuutti yhdessä harjoituksissa tai kokoontumisessa.",
    },
    {
      title: "Aloittakaa tutuista",
      body: "Lähettäkää henkilökohtainen viesti perheelle, ystäville, naapureille ja työkavereille. Kertokaa, miksi myytte, ja liittäkää mukaan verkkokaupan linkki.",
    },
    {
      title: "Näyttäkää tuotteet ja jakakaa linkki",
      body: "Kertokaa shampoosta, hoitoaineesta ja suihkusaippuasta, joita asiakas voi käyttää arjessa. Hyödyntäkää Rootsin materiaalia ja pitäkää linkki mukana julkaisuissa ja viesteissä.",
    },
    {
      title: "Muistuttakaa ja seuratkaa",
      body: "Kertokaa, miten myynti sujuu, ja muistuttakaa ennen kuin myyntijakso päättyy. Tuokaa esiin osallistujien panos ja näyttäkää, miten jokainen ostos vie lähemmäs tavoitetta.",
    },
    {
      title: "Kiittäkää ostajia",
      body: "Henkilökohtainen kiitos merkitsee paljon. Kertokaa jälkeenpäin, mitä rahoilla saatiin aikaan.",
    },
  ],
  messageTitle: "Esimerkki jaettavasta viestistä",
  message: "Hei! Keräämme rahaa tähän: [tavoitteenne]. Olemme [seura/joukkue/luokka]. Roots-verkkokaupastamme voit ostaa shampoota, hoitoainetta ja suihkusaippuaa ja tukea samalla meitä. Tilaa ja maksa helposti tästä: [henkilökohtainen linkkisi]. Kiitos, että autat meitä lähemmäs tavoitetta!",
  copy: "Kopioi",
  copied: "Kopioitu",
  faqTitle: "Usein kysytyt kysymykset",
  faqs: [
    {
      question: "Miten pääsemme alkuun?",
      answer: "Ilmoittakaa kiinnostuksestanne, niin otamme yhteyttä. Suunnittelemme yhdessä myynnin, päätämme tavoitteen ja myyntijakson ja autamme saamaan osallistujat mukaan.",
    },
    {
      question: "Kuinka pitkä myyntijakso on?",
      answer: "Sovimme myyntijaksosta, kun suunnittelemme myyntiänne. Saatte selkeän aloitus- ja päättymispäivän, jotka voitte kertoa osallistujille ja asiakkaille.",
    },
    {
      question: "Mitä yhteyshenkilömme pitää tehdä?",
      answer: "Yhteyshenkilö koordinoi ryhmää, välittää tietoa ja auttaa pitämään innostuksen yllä. Roots auttaa suunnittelussa, materiaaleissa ja seurannassa ja on tavoitettavissa koko prosessin ajan.",
    },
    {
      question: "Miten maksaminen toimii?",
      answer: "Asiakas tilaa ja maksaa suoraan verkkokaupassa. Myyjien ei siis tarvitse kerätä maksuja asiakkailta.",
    },
    {
      question: "Miten asiakas saa tuotteensa?",
      answer: "Tuotteet toimitetaan yhtenä toimituksena seuralle, joukkueelle tai luokalle, ja myyjät jakavat ne. Myös kotiinkuljetusta voidaan tarjota. Silloin asiakas valitsee sen kassalla ja maksaa toimituskulut.",
    },
    {
      question: "Miten saamme yleiskuvan tuloksesta?",
      answer: "Roots kokoaa myynnin ja antaa teille selkeät talousraportit joukkueittain ja myyjittäin. Niiden avulla voitte seurata tulosta ja jakaa tuoton seuran sisällä.",
    },
    {
      question: "Kuka auttaa, jos meillä on kysyttävää?",
      answer: "Teillä on oma yhteyshenkilö Rootsilla. Hän auttaa suunnittelusta ja myynnin aloituksesta toimitukseen ja seurantaan.",
    },
  ],
};
