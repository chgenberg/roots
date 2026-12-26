import type { MarketingUiTexts } from "../dictionaries/marketing-ui";

export const marketingUi: MarketingUiTexts = {
  team: {
    badge: "Teamet",
    title: "8 personer. Ett mål.",
    body: "Vi kommer fra foreningslivet, teknologien og produktsiden. Nå bygger vi det vi savnet da vi selv satt i styret.",
    groupAlt: "Roots-teamet samlet utendørs",
    groupCaption: "Roots-teamet: Kent Gustafsson, Fredrik Lindqvist, Johan Lindqvist, Christopher Genberg, Ola Nordlund, Johan Fogell, Niclas Corse og Matilda Stukat Grauers.",
    roles: {
      clubRep: "Klubbrepresentant",
      networkSales: "Nettverksselger",
      ceoSales: "Daglig leder / salgssjef",
      marketingHr: "Markedsansvarlig og HR",
      techProduct: "Teknologi og produktutvikling",
    },
  },
  search: {
    aria: "Søk",
    title: "Søk",
    placeholder: "Søk i sider og produkter…",
    empty: "Ingen treff",
    categories: {
      pages: "Sider",
      products: "Produkter",
      quick: "Snarveier",
    },
    items: [
      {
        label: "Hjem",
      },
      {
        label: "Produkter",
      },
      {
        label: "Guider",
      },
      {
        label: "Slik fungerer det",
      },
      {
        label: "Regn ut inntekten",
      },
      {
        label: "Hjelp",
      },
      {
        label: "Om oss",
      },
      {
        label: "Kontakt",
      },
      {
        label: "Håranalyse",
      },
      {
        label: "Personvernerklæring",
      },
      {
        label: "Kjøpsvilkår",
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
        label: "Roots Basicpakke",
      },
      {
        label: "Roots Premiumpakke",
      },
      {
        label: "Roots Exclusivepakke",
      },
      {
        label: "Logg inn",
      },
      {
        label: "Start håranalyse",
      },
    ],
  },
  chat: {
    title: "Agenten",
    welcome: "Hei, jeg er agenten hos Roots. Spør om produktene, dugnadssalget eller hvordan dere kommer i gang.",
    subtitle: "Spør oss",
    dialogLabel: "Chat med agenten",
    close: "Lukk chatten",
    history: "Chathistorikk",
    unavailable: "Agenten er ikke tilgjengelig akkurat nå",
    thinking: "Tenker…",
    placeholder: "Skriv meldingen din…",
    send: "Send melding",
    stop: "Stopp svaret",
    disclaimer: "Agenten kan ta feil. Dobbeltsjekk viktige opplysninger.",
    error: "Noe gikk galt. Prøv igjen eller send e-post til hej@roots.nu.",
    open: "Åpne chatten",
    noResponse: "Ikke noe svar.",
    aborted: "Avbrutt.",
    clear: "Ny chat",
    clearAria: "Tøm samtalen og start på nytt",
    suggestionsLabel: "Vanlige spørsmål",
    contactCta: "Kontakt oss",
    contactHint: "Vil du heller snakke med et menneske?",
    suggestions: [
      "Hvordan fungerer dugnadssalg?",
      "Hva inneholder produktene?",
      "Hvor mye beholder klubben?",
      "Hvordan kommer vi i gang?",
    ],
  },
  calculator: {
    sellers: "Hvor mange selger?",
    sellersHint: "Medlemmer som faktisk selger (1–1 000).",
    avgPerSeller: "Hvor mye selger hver og en?",
    avgHint: "Snitt per person i kampanjen (maks 5 000 SEK).",
    ordersPerSeller: "Antall ordrer per selger",
    avgOrder: "Gjennomsnittlig ordreverdi",
    perSeller: "per selger",
    simpleMode: "Tilbake til enkel visning",
    advancedMode: "Regn ut fra ordrer og ordreverdi i stedet",
    marginLabel: "Klubbens andel",
    marginBody: "Dere beholder {pct} % av salget. Andelen er fast og lik for alle klubber.",
    goal: "Innsamlingsmål (valgfritt)",
    profit: "Klubben deres tjener",
    ofGross: "av {gross} i totalt salg",
    perSellerLabel: "Til dere per selger",
    totalSales: "Samlet salg",
    setGoal: "Legg inn et mål ovenfor og se hvor langt dere når.",
    disclaimer: "Dette er et anslag basert på tallene deres. Hvor mye dere tjener, avhenger av hvor mye dere selger.",
    downloadPdf: "Last ned PDF til styret",
    pdfClubLabel: "Klubbens navn i PDF-en (valgfritt)",
    pdfClubPlaceholder: "F.eks. Hällesåker IF",
    yourNumbers: "Tallene deres",
    numbersIntro: "To glidebrytere. Tallet oppdateres med en gang.",
    quickPick: "Hurtigvalg",
    currencySuffix: "SEK",
    packsApprox: "≈ {n} Premiumpakker à 399 SEK",
    packsApproxDefault: "≈ {n} Premiumpakker à 399 SEK",
    hideGoal: "Skjul mål",
    addGoal: "Legg til innsamlingsmål (valgfritt)",
  },
};
