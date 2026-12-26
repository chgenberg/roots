import type { MarketingUiTexts } from "../dictionaries/marketing-ui";

export const marketingUi: MarketingUiTexts = {
  team: {
    badge: "Teamet",
    title: "8 personer. Ét mål.",
    body: "Vi kommer fra foreningslivet, teknologien og produktudviklingen. Nu bygger vi det, vi selv manglede, da vi sad i bestyrelsen.",
    groupAlt: "Roots-teamet samlet udendørs",
    groupCaption: "Roots-teamet: Kent Gustafsson, Fredrik Lindqvist, Johan Lindqvist, Christopher Genberg, Ola Nordlund, Johan Fogell, Niclas Corse og Matilda Stukat Grauers.",
    roles: {
      clubRep: "Foreningsrepræsentant",
      networkSales: "Netværkssælger",
      ceoSales: "Adm. direktør/salgschef",
      marketingHr: "Marketingansvarlig og HR",
      techProduct: "Tech- og produktudvikler",
    },
  },
  search: {
    aria: "Søg",
    title: "Søg",
    placeholder: "Søg efter sider og produkter…",
    empty: "Ingen resultater",
    categories: {
      pages: "Sider",
      products: "Produkter",
      quick: "Genveje",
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
        label: "Sådan fungerer det",
      },
      {
        label: "Beregn indtægten",
      },
      {
        label: "Hjælp",
      },
      {
        label: "Om os",
      },
      {
        label: "Kontakt",
      },
      {
        label: "Håranalyse",
      },
      {
        label: "Privatlivspolitik",
      },
      {
        label: "Købsvilkår",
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
        label: "Log ind",
      },
      {
        label: "Start håranalyse",
      },
    ],
  },
  chat: {
    title: "Agenten",
    welcome: "Hej, jeg er agenten hos Roots. Spørg om produkterne, foreningssalg, eller hvordan I kommer i gang.",
    subtitle: "Spørg os",
    dialogLabel: "Chat med agenten",
    close: "Luk chatten",
    history: "Chathistorik",
    unavailable: "Agenten er ikke tilgængelig lige nu",
    thinking: "Tænker…",
    placeholder: "Skriv din besked…",
    send: "Send besked",
    stop: "Stop svaret",
    disclaimer: "Agenten kan tage fejl. Dobbelttjek vigtige oplysninger.",
    error: "Noget gik galt. Prøv igen, eller skriv til hej@roots.nu.",
    open: "Åbn chatten",
    noResponse: "Intet svar.",
    aborted: "Afbrudt.",
    clear: "Ny chat",
    clearAria: "Ryd samtalen, og start forfra",
    suggestionsLabel: "Ofte stillede spørgsmål",
    contactCta: "Kontakt os",
    contactHint: "Vil du hellere tale med et menneske?",
    suggestions: [
      "Hvordan fungerer foreningssalg?",
      "Hvad indeholder produkterne?",
      "Hvor meget beholder foreningen?",
      "Hvordan kommer vi i gang?",
    ],
  },
  calculator: {
    sellers: "Hvor mange sælger?",
    sellersHint: "Medlemmer, der rent faktisk sælger (1–1.000).",
    avgPerSeller: "Hvor meget sælger hver især?",
    avgHint: "Gennemsnit pr. person i kampagnen (maks. 5.000 SEK).",
    ordersPerSeller: "Antal ordrer pr. sælger",
    avgOrder: "Gennemsnitlig ordreværdi",
    perSeller: "pr. sælger",
    simpleMode: "Tilbage til enkel visning",
    advancedMode: "Regn i stedet på ordrer og ordreværdi",
    marginLabel: "Foreningens andel",
    marginBody: "I beholder {pct} % af salget. Andelen er fast og den samme for alle foreninger.",
    goal: "Indsamlingsmål (valgfrit)",
    profit: "Jeres forening tjener",
    ofGross: "af {gross} i samlet salg",
    perSellerLabel: "Til jer pr. sælger",
    totalSales: "Samlet salg",
    setGoal: "Tilføj et mål ovenfor, og se, hvor langt I når.",
    disclaimer: "Det her er et skøn ud fra jeres tal. Hvor meget I tjener, afhænger af, hvor meget I sælger.",
    downloadPdf: "Hent PDF til bestyrelsen",
    pdfClubLabel: "Foreningens navn i PDF'en (valgfrit)",
    pdfClubPlaceholder: "F.eks. Hällesåker IF",
    yourNumbers: "Jeres tal",
    numbersIntro: "To skydere. Tallet opdateres med det samme.",
    quickPick: "Hurtigvalg",
    currencySuffix: "SEK",
    packsApprox: "≈ {n} Premiumpakker à 399 SEK",
    packsApproxDefault: "≈ {n} Premiumpakker à 399 SEK",
    hideGoal: "Skjul mål",
    addGoal: "Tilføj indsamlingsmål (valgfrit)",
  },
};
