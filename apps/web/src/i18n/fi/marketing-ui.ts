import type { MarketingUiTexts } from "../dictionaries/marketing-ui";

export const marketingUi: MarketingUiTexts = {
  team: {
    badge: "Tiimi",
    title: "8 ihmistä. Yksi tavoite.",
    body: "Tulemme seuraelämästä, tekniikan ja tuotekehityksen parista. Nyt rakennamme sitä, mitä kaipasimme, kun itse istuimme hallituksessa.",
    groupAlt: "Rootsin tiimi ulkona",
    groupCaption: "Rootsin tiimi: Kent Gustafsson, Fredrik Lindqvist, Johan Lindqvist, Christopher Genberg, Ola Nordlund, Johan Fogell, Niclas Corse ja Matilda Stukat Grauers.",
    roles: {
      clubRep: "Seuraedustaja",
      networkSales: "Verkostomyynti",
      ceoSales: "Toimitusjohtaja / myyntipäällikkö",
      marketingHr: "Markkinointivastaava ja HR",
      techProduct: "Tekniikka ja tuotekehitys",
    },
  },
  search: {
    aria: "Haku",
    title: "Haku",
    placeholder: "Hae sivuja ja tuotteita…",
    empty: "Ei osumia",
    categories: {
      pages: "Sivut",
      products: "Tuotteet",
      quick: "Pikalinkit",
    },
    items: [
      {
        label: "Etusivu",
      },
      {
        label: "Tuotteet",
      },
      {
        label: "Oppaat",
      },
      {
        label: "Näin se toimii",
      },
      {
        label: "Laske tuotto",
      },
      {
        label: "Ohje",
      },
      {
        label: "Meistä",
      },
      {
        label: "Yhteystiedot",
      },
      {
        label: "Hiusanalyysi",
      },
      {
        label: "Tietosuojaseloste",
      },
      {
        label: "Tilausehdot",
      },
      {
        label: "Roots Schampoo",
      },
      {
        label: "Roots Conditioner",
      },
      {
        label: "Roots Body Wash",
      },
      {
        label: "Roots Basic-paketti",
      },
      {
        label: "Roots Premium-paketti",
      },
      {
        label: "Roots Exclusive-paketti",
      },
      {
        label: "Kirjaudu sisään",
      },
      {
        label: "Aloita hiusanalyysi",
      },
    ],
  },
  chat: {
    title: "Agentti",
    welcome: "Hei, olen Rootsin agentti. Kysy tuotteista, seuramyynnistä tai siitä, miten pääsette alkuun.",
    subtitle: "Kysy meiltä",
    dialogLabel: "Chatti agentin kanssa",
    close: "Sulje chatti",
    history: "Chattihistoria",
    unavailable: "Agentti ei ole juuri nyt käytettävissä",
    thinking: "Miettii…",
    placeholder: "Kirjoita viestisi…",
    send: "Lähetä viesti",
    stop: "Keskeytä vastaus",
    disclaimer: "Agentti voi erehtyä. Tarkista tärkeät tiedot.",
    error: "Jokin meni vikaan. Yritä uudelleen tai lähetä sähköpostia osoitteeseen hej@roots.nu.",
    open: "Avaa chatti",
    noResponse: "Ei vastausta.",
    aborted: "Keskeytetty.",
    clear: "Uusi chatti",
    clearAria: "Tyhjennä keskustelu ja aloita alusta",
    suggestionsLabel: "Usein kysyttyä",
    contactCta: "Ota yhteyttä",
    contactHint: "Haluatko mieluummin puhua ihmisen kanssa?",
    suggestions: [
      "Miten seuramyynti toimii?",
      "Mitä tuotteet sisältävät?",
      "Paljonko seura pitää itsellään?",
      "Miten pääsemme alkuun?",
    ],
  },
  calculator: {
    sellers: "Kuinka moni myy?",
    sellersHint: "Jäsenet, jotka oikeasti myyvät (1–1 000).",
    avgPerSeller: "Paljonko kukin myy?",
    avgHint: "Keskimäärin henkilöä kohti kampanjan aikana (enintään 5 000 SEK).",
    ordersPerSeller: "Tilauksia myyjää kohti",
    avgOrder: "Keskitilauksen arvo",
    perSeller: "myyjää kohti",
    simpleMode: "Takaisin yksinkertaiseen näkymään",
    advancedMode: "Laske tilausten ja tilausarvon perusteella",
    marginLabel: "Seuran osuus",
    marginBody: "Pidätte {pct} % myynnistä. Osuus on kiinteä ja sama kaikille seuroille.",
    goal: "Keräystavoite (valinnainen)",
    profit: "Seuranne tienaa",
    ofGross: "kokonaismyynnistä {gross}",
    perSellerLabel: "Teille myyjää kohti",
    totalSales: "Kokonaismyynti",
    setGoal: "Lisää tavoite yllä ja katso, kuinka pitkälle pääsette.",
    disclaimer: "Tämä on arvio antamienne lukujen perusteella. Tuotto riippuu siitä, kuinka paljon myytte.",
    downloadPdf: "Lataa PDF hallitukselle",
    pdfClubLabel: "Seuran nimi PDF:ssä (valinnainen)",
    pdfClubPlaceholder: "Esim. Hällesåker IF",
    yourNumbers: "Teidän lukunne",
    numbersIntro: "Kaksi liukusäädintä. Luku päivittyy heti.",
    quickPick: "Pikavalinta",
    currencySuffix: "SEK",
    packsApprox: "≈ {n} kpl Premium-paketteja à 399 SEK",
    packsApproxDefault: "≈ {n} kpl Premium-paketteja à 399 SEK",
    hideGoal: "Piilota tavoite",
    addGoal: "Lisää keräystavoite (valinnainen)",
  },
};
