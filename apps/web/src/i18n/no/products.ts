import type { PackageShowcaseTexts, ProductListingExtrasTexts, ProductsTexts } from "../dictionaries/products";

export const products: ProductsTexts = {
  shampoo: {
    name: "Roots Schampoo",
    subtitle: "Sjampo · 250 ml",
    tagline: "Rengjør på ordentlig.",
    description: "Hodebunnen har sitt eget økosystem: mikrober, egne oljer og en hudbarriere. Roots Schampoo vasker med milde, sukkerbaserte tensider. Smuss og fett forsvinner. Beskyttelsen får bli. SyriCalm® fra takrør (Phragmites Communis) og sopp (Poria Cocos) roer og støtter barrieren. Polyquaternium løser floker, så du slipper å dra. Duften er diskret og nøytral.",
    volume: "250 ml",
    badge: "Bestselger",
    highlights: [
      "Milde, sukkerbaserte tensider",
      "SyriCalm® for en rolig hodebunn",
      "Diskret, nøytral duft",
    ],
    category: "Hårpleie",
    ui: {
      orderViaAssociation: "Bestill gjennom klubben din",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Dette er med",
      inUseAltSuffix: "i bruk",
      notFoundTitle: "Produktet finnes ikke",
    },
  },
  conditioner: {
    name: "Roots Conditioner",
    subtitle: "Balsam · 250 ml",
    tagline: "Mykt og medgjørlig hår.",
    description: "Etter vask trenger håret fukt og smidighet – ikke et lag som tynger. Roots Conditioner pleier med provitamin B5 (panthenol) og et lett, mykgjørende kompleks. Vitamin E og antioksidanter fra svartpepper (Piper Nigrum) og Inga-bark beskytter. SyriCalm® roer hodebunnen. Håret blir mykt, lett å gre ut og beveger seg som det skal. Duften er diskret og nøytral.",
    volume: "250 ml",
    badge: null,
    highlights: [
      "Panthenol for fukt",
      "Vitamin E og planteantioksidanter",
      "Lett, tynger ikke",
    ],
    category: "Hårpleie",
    ui: {
      orderViaAssociation: "Bestill gjennom klubben din",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Dette er med",
      inUseAltSuffix: "i bruk",
      notFoundTitle: "Produktet finnes ikke",
    },
  },
  "body-wash": {
    name: "Roots Body Wash",
    subtitle: "Body wash · 250 ml",
    tagline: "En skånsom dusj.",
    description: "Huden har samme slags balanse som hodebunnen: en barriere og et mikroliv som beskytter. Roots Body Wash vasker med milde tensider og et kremet skum. Panthenol gjør huden myk. SyriCalm® fra takrør (Phragmites Communis) og sopp (Poria Cocos) roer og hjelper barrieren. Duften er diskret – du føler deg ren, ikke parfymert.",
    volume: "250 ml",
    badge: null,
    highlights: [
      "Milde tensider",
      "SyriCalm® for hudbarrieren",
      "Diskret, nøytral duft",
    ],
    category: "Kroppspleie",
    ui: {
      orderViaAssociation: "Bestill gjennom klubben din",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Dette er med",
      inUseAltSuffix: "i bruk",
      notFoundTitle: "Produktet finnes ikke",
    },
  },
  "paket-basic": {
    name: "Roots Basicpakke",
    subtitle: "Sjampo og balsam",
    tagline: "Grunnlaget for håret.",
    description: "Sjampo og balsam som er laget for å brukes sammen. Sjampoen vasker skånsomt med sukkerbaserte tensider. Balsamen gir fukt og smidighet uten å tynge. SyriCalm® fra takrør og sopp finnes i begge. Duften er diskret og nøytral. Som pakke: 299 SEK i stedet for 398 SEK hver for seg.",
    volume: "2 × 250 ml",
    badge: "Spar 99 SEK",
    highlights: [
      "Sjampo og balsam",
      "Spar 99 SEK",
      "SyriCalm® i begge",
    ],
    contains: [
      {
        label: "Roots Schampoo, 250 ml",
      },
      {
        label: "Roots Conditioner, 250 ml",
      },
    ],
    category: "Pakke",
    ui: {
      orderViaAssociation: "Bestill gjennom klubben din",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Dette er med",
      inUseAltSuffix: "i bruk",
      notFoundTitle: "Produktet finnes ikke",
    },
  },
  paket: {
    name: "Roots Premiumpakke",
    subtitle: "Sjampo, balsam og body wash",
    tagline: "Tre flasker. Én rutine.",
    description: "Sjampo, balsam og body wash som er laget for å brukes sammen. De vasker skånsomt, pleier det som trenger pleie og lar balansen i hår og hud være i fred. SyriCalm® fra takrør og sopp finnes i alle tre. Duften er diskret og nøytral. Som pakke: 399 SEK i stedet for 577 SEK hver for seg.",
    volume: "3 × 250 ml",
    badge: "Spar 178 SEK",
    highlights: [
      "Alle tre produktene",
      "Spar 178 SEK",
      "SyriCalm® i hele rutinen",
    ],
    contains: [
      {
        label: "Roots Schampoo, 250 ml",
      },
      {
        label: "Roots Conditioner, 250 ml",
      },
      {
        label: "Roots Body Wash, 250 ml",
      },
    ],
    category: "Pakke",
    ui: {
      orderViaAssociation: "Bestill gjennom klubben din",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Dette er med",
      inUseAltSuffix: "i bruk",
      notFoundTitle: "Produktet finnes ikke",
    },
  },
  "paket-exclusive": {
    name: "Roots Exclusivepakke",
    subtitle: "To sjampo, balsam og body wash",
    tagline: "Hele rutinen, med en sjampo i reserve.",
    description: "Hele rutinen med en ekstra sjampo, for husholdningen der sjampoen tar slutt først. Sjampo, balsam og body wash som er laget for å brukes sammen. De vasker skånsomt, pleier det som trenger pleie og lar balansen i hår og hud være i fred. SyriCalm® fra takrør og sopp finnes i alle. Som pakke: 499 SEK i stedet for 776 SEK hver for seg.",
    volume: "4 × 250 ml",
    badge: "Spar 277 SEK",
    highlights: [
      "To sjampo, balsam og body wash",
      "Spar 277 SEK",
      "Lavest pris per flaske",
    ],
    contains: [
      {
        label: "2 × Roots Schampoo, 250 ml",
      },
      {
        label: "Roots Conditioner, 250 ml",
      },
      {
        label: "Roots Body Wash, 250 ml",
      },
    ],
    category: "Pakke",
    ui: {
      orderViaAssociation: "Bestill gjennom klubben din",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Dette er med",
      inUseAltSuffix: "i bruk",
      notFoundTitle: "Produktet finnes ikke",
    },
  },
};

export const productListingExtras: ProductListingExtrasTexts = {
  shampoo: {
    listingTagline: "Vasker med sukkerbaserte tensider. SyriCalm® roer. Hodebunnen får være i fred.",
    listingHighlights: [
      "Sukkerbaserte tensider",
      "SyriCalm®",
      "Nøytral duft",
    ],
  },
  conditioner: {
    listingTagline: "Fukt og smidighet uten å tynge. Panthenol, vitamin E og SyriCalm®.",
    listingHighlights: [
      "Panthenol",
      "Vitamin E",
      "Tynger ikke",
    ],
  },
  "body-wash": {
    listingTagline: "Vasker uten å tørke ut. Panthenol og SyriCalm® gjør huden myk.",
    listingHighlights: [
      "Milde tensider",
      "SyriCalm®",
      "Nøytral duft",
    ],
  },
  paket: {
    listingTagline: "Tre flasker. Én rutine. Alle produktene til en lavere pris.",
    listingHighlights: [
      "Alle tre produktene",
      "3 × 250 ml",
      "Hele rutinen",
    ],
  },
  "paket-basic": {
    listingTagline: "Sjampo og balsam. Grunnlaget for håret, til en lavere pris.",
    listingHighlights: [
      "Sjampo og balsam",
      "2 × 250 ml",
      "Spar 99 SEK",
    ],
  },
  "paket-exclusive": {
    listingTagline: "Hele rutinen med en ekstra sjampo. Lavest pris per flaske.",
    listingHighlights: [
      "Fire flasker",
      "4 × 250 ml",
      "Spar 277 SEK",
    ],
  },
};

export const packageShowcase: PackageShowcaseTexts = {
  eyebrow: "Pakker",
  title: "Mer rutine, lavere pris",
  body: "De samme produktene i tre pakker. Jo mer som er med, jo mer sparer du.",
  popular: "Mest populær",
  save: "Du sparer {n} SEK",
  compareAt: "hver for seg",
  cta: "Se pakken",
  tiers: {
    "paket-basic": {
      label: "Basic",
      pitch: "Sjampo og balsam.",
    },
    paket: {
      label: "Premium",
      pitch: "Hele rutinen for hår og hud.",
    },
    "paket-exclusive": {
      label: "Exclusive",
      pitch: "Hele rutinen, pluss en ekstra sjampo.",
    },
  },
};
