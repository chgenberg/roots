import type { PackageShowcaseTexts, ProductListingExtrasTexts, ProductsTexts } from "../dictionaries/products";

export const products: ProductsTexts = {
  shampoo: {
    name: "Roots Schampoo",
    subtitle: "Shampoo · 250 ml",
    tagline: "Rigtig rent.",
    description: "Din hovedbund har sit eget økosystem: mikrober, naturlige olier og en hudbarriere. Roots Schampoo renser med milde, sukkerbaserede tensider. Snavs og fedt forsvinder. Beskyttelsen får lov at blive. SyriCalm® fra tagrør (Phragmites Communis) og svamp (Poria Cocos) beroliger og støtter barrieren. Polyquaternium reder håret ud, så du slipper for at rive. Duften er diskret og neutral.",
    volume: "250 ml",
    badge: "Bestseller",
    highlights: [
      "Milde, sukkerbaserede tensider",
      "SyriCalm® til en rolig hovedbund",
      "Diskret, neutral duft",
    ],
    category: "Hårpleje",
    ui: {
      orderViaAssociation: "Bestil gennem din forening",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Det får du",
      inUseAltSuffix: "i brug",
      notFoundTitle: "Produktet findes ikke",
    },
  },
  conditioner: {
    name: "Roots Conditioner",
    subtitle: "Balsam · 250 ml",
    tagline: "Blødt og medgørligt hår.",
    description: "Efter vask har håret brug for fugt og smidighed – ikke et lag, der tynger. Roots Conditioner plejer med provitamin B5 (Panthenol) og et let, blødgørende kompleks. E-vitamin og antioxidanter fra sort peber (Piper Nigrum) og Inga-bark beskytter. SyriCalm® beroliger hovedbunden. Håret bliver blødt, let at rede ud og bevæger sig, som det skal. Duften er diskret og neutral.",
    volume: "250 ml",
    badge: null,
    highlights: [
      "Panthenol giver fugt",
      "E-vitamin og planteantioxidanter",
      "Let og tynger ikke",
    ],
    category: "Hårpleje",
    ui: {
      orderViaAssociation: "Bestil gennem din forening",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Det får du",
      inUseAltSuffix: "i brug",
      notFoundTitle: "Produktet findes ikke",
    },
  },
  "body-wash": {
    name: "Roots Body Wash",
    subtitle: "Body wash · 250 ml",
    tagline: "Et skånsomt brusebad.",
    description: "Huden har samme slags balance som hovedbunden: en barriere og et mikroliv, der beskytter. Roots Body Wash renser med milde tensider og et cremet skum. Panthenol efterlader huden blød. SyriCalm® fra tagrør (Phragmites Communis) og svamp (Poria Cocos) beroliger og hjælper barrieren. Duften er diskret – du føler dig ren, ikke parfumeret.",
    volume: "250 ml",
    badge: null,
    highlights: [
      "Milde tensider",
      "SyriCalm® til hudbarrieren",
      "Diskret, neutral duft",
    ],
    category: "Kropspleje",
    ui: {
      orderViaAssociation: "Bestil gennem din forening",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Det får du",
      inUseAltSuffix: "i brug",
      notFoundTitle: "Produktet findes ikke",
    },
  },
  "paket-basic": {
    name: "Roots Basicpakke",
    subtitle: "Shampoo og balsam",
    tagline: "Grundlaget for dit hår.",
    description: "Shampoo og balsam, der er lavet til at blive brugt sammen. Shampooen renser skånsomt med sukkerbaserede tensider. Balsammen giver fugt og smidighed uden at tynge. SyriCalm® fra tagrør og svamp findes i begge. Duften er diskret og neutral. Som pakke: 299 SEK i stedet for 398 SEK hver for sig.",
    volume: "2 × 250 ml",
    badge: "Spar 99 SEK",
    highlights: [
      "Shampoo og balsam",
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
      orderViaAssociation: "Bestil gennem din forening",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Det får du",
      inUseAltSuffix: "i brug",
      notFoundTitle: "Produktet findes ikke",
    },
  },
  paket: {
    name: "Roots Premiumpakke",
    subtitle: "Shampoo, balsam og body wash",
    tagline: "Tre flasker. Én rutine.",
    description: "Shampoo, balsam og body wash, der er lavet til at blive brugt sammen. De renser skånsomt, plejer det, der trænger til pleje, og lader hårets og hudens balance være i fred. SyriCalm® fra tagrør og svamp findes i alle tre. Duften er diskret og neutral. Som pakke: 399 SEK i stedet for 577 SEK hver for sig.",
    volume: "3 × 250 ml",
    badge: "Spar 178 SEK",
    highlights: [
      "Alle tre produkter",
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
      orderViaAssociation: "Bestil gennem din forening",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Det får du",
      inUseAltSuffix: "i brug",
      notFoundTitle: "Produktet findes ikke",
    },
  },
  "paket-exclusive": {
    name: "Roots Exclusivepakke",
    subtitle: "To shampooer, balsam og body wash",
    tagline: "Hele rutinen med en shampoo i reserve.",
    description: "Hele rutinen med en ekstra shampoo, til husstanden, hvor shampooen slipper op først. Shampoo, balsam og body wash, der er lavet til at blive brugt sammen. De renser skånsomt, plejer det, der trænger til pleje, og lader hårets og hudens balance være i fred. SyriCalm® fra tagrør og svamp findes i dem alle. Som pakke: 499 SEK i stedet for 776 SEK hver for sig.",
    volume: "4 × 250 ml",
    badge: "Spar 277 SEK",
    highlights: [
      "To shampooer, balsam og body wash",
      "Spar 277 SEK",
      "Laveste pris pr. flaske",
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
      orderViaAssociation: "Bestil gennem din forening",
      allProducts: "Alle produkter",
      ingredientsHeading: "Ingredienser (INCI)",
      containsHeading: "Det får du",
      inUseAltSuffix: "i brug",
      notFoundTitle: "Produktet findes ikke",
    },
  },
};

export const productListingExtras: ProductListingExtrasTexts = {
  shampoo: {
    listingTagline: "Renser med sukkerbaserede tensider. SyriCalm® beroliger. Hovedbunden får lov at være.",
    listingHighlights: [
      "Sukkerbaserede tensider",
      "SyriCalm®",
      "Neutral duft",
    ],
  },
  conditioner: {
    listingTagline: "Fugt og smidighed uden at tynge. Panthenol, E-vitamin og SyriCalm®.",
    listingHighlights: [
      "Panthenol",
      "E-vitamin",
      "Tynger ikke",
    ],
  },
  "body-wash": {
    listingTagline: "Renser uden at udtørre. Panthenol og SyriCalm® efterlader huden blød.",
    listingHighlights: [
      "Milde tensider",
      "SyriCalm®",
      "Neutral duft",
    ],
  },
  paket: {
    listingTagline: "Tre flasker. Én rutine. Alle produkter til en lavere pris.",
    listingHighlights: [
      "Alle tre produkter",
      "3 × 250 ml",
      "Hele rutinen",
    ],
  },
  "paket-basic": {
    listingTagline: "Shampoo og balsam. Grundlaget for dit hår til en lavere pris.",
    listingHighlights: [
      "Shampoo og balsam",
      "2 × 250 ml",
      "Spar 99 SEK",
    ],
  },
  "paket-exclusive": {
    listingTagline: "Hele rutinen med en ekstra shampoo. Laveste pris pr. flaske.",
    listingHighlights: [
      "Fire flasker",
      "4 × 250 ml",
      "Spar 277 SEK",
    ],
  },
};

export const packageShowcase: PackageShowcaseTexts = {
  eyebrow: "Pakker",
  title: "Mere rutine, lavere pris",
  body: "De samme produkter i tre pakker. Jo mere der er med, jo mere sparer du.",
  popular: "Mest populær",
  save: "Du sparer {n} SEK",
  compareAt: "hver for sig",
  cta: "Se pakken",
  tiers: {
    "paket-basic": {
      label: "Basic",
      pitch: "Shampoo og balsam.",
    },
    paket: {
      label: "Premium",
      pitch: "Hele rutinen til hår og hud.",
    },
    "paket-exclusive": {
      label: "Exclusive",
      pitch: "Hele rutinen plus en ekstra shampoo.",
    },
  },
};
