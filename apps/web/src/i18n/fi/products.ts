import type { PackageShowcaseTexts, ProductListingExtrasTexts, ProductsTexts } from "../dictionaries/products";

export const products: ProductsTexts = {
  shampoo: {
    name: "Roots Schampoo",
    subtitle: "Shampoo · 250 ml",
    tagline: "Puhdistaa kunnolla.",
    description: "Hiuspohjalla on oma ekosysteeminsä: mikrobeja, omia öljyjä ja ihon suojakerros. Roots Schampoo puhdistaa miedoilla, sokeripohjaisilla pinta-aktiivisilla aineilla. Lika ja rasva lähtevät. Suoja saa jäädä. Järviruo'osta (Phragmites Communis) ja sienestä (Poria Cocos) saatu SyriCalm® rauhoittaa ja tukee suojakerrosta. Polyquaternium selvittää takut, joten sinun ei tarvitse repiä. Tuoksu on hillitty ja neutraali.",
    volume: "250 ml",
    badge: "Myydyin",
    highlights: [
      "Miedot, sokeripohjaiset pesuaineet",
      "SyriCalm® rauhoittaa hiuspohjaa",
      "Hillitty, neutraali tuoksu",
    ],
    category: "Hiustenhoito",
    ui: {
      orderViaAssociation: "Tilaa seurasi kautta",
      allProducts: "Kaikki tuotteet",
      ingredientsHeading: "Ainesosat (INCI)",
      containsHeading: "Paketin sisältö",
      inUseAltSuffix: "käytössä",
      notFoundTitle: "Tuotetta ei ole",
    },
  },
  conditioner: {
    name: "Roots Conditioner",
    subtitle: "Hoitoaine · 250 ml",
    tagline: "Pehmeät, sileät hiukset.",
    description: "Pesun jälkeen hiukset tarvitsevat kosteutta ja notkeutta – eivät painavaa kerrosta. Roots Conditioner hoitaa provitamiini B5:llä (pantenoli) ja kevyellä pehmentävällä yhdistelmällä. E-vitamiini sekä mustapippurin (Piper Nigrum) ja Inga-puun kuoren antioksidantit suojaavat. SyriCalm® rauhoittaa hiuspohjaa. Hiuksista tulee pehmeät ja helposti selvitettävät, ja ne liikkuvat niin kuin pitääkin. Tuoksu on hillitty ja neutraali.",
    volume: "250 ml",
    badge: null,
    highlights: [
      "Pantenolia kosteuteen",
      "E-vitamiinia ja kasviantioksidantteja",
      "Kevyt, ei paina",
    ],
    category: "Hiustenhoito",
    ui: {
      orderViaAssociation: "Tilaa seurasi kautta",
      allProducts: "Kaikki tuotteet",
      ingredientsHeading: "Ainesosat (INCI)",
      containsHeading: "Paketin sisältö",
      inUseAltSuffix: "käytössä",
      notFoundTitle: "Tuotetta ei ole",
    },
  },
  "body-wash": {
    name: "Roots Body Wash",
    subtitle: "Suihkusaippua · 250 ml",
    tagline: "Hellävarainen suihku.",
    description: "Iholla on samanlainen tasapaino kuin hiuspohjalla: suojakerros ja sitä suojaava mikrobisto. Roots Body Wash puhdistaa miedoilla pesuaineilla ja kermaisella vaahdolla. Pantenoli jättää ihon pehmeäksi. Järviruo'osta (Phragmites Communis) ja sienestä (Poria Cocos) saatu SyriCalm® rauhoittaa ja auttaa suojakerrosta. Tuoksu on hillitty – olosi on puhdas, ei parfymoitu.",
    volume: "250 ml",
    badge: null,
    highlights: [
      "Miedot pesuaineet",
      "SyriCalm® ihon suojakerrokselle",
      "Hillitty, neutraali tuoksu",
    ],
    category: "Vartalonhoito",
    ui: {
      orderViaAssociation: "Tilaa seurasi kautta",
      allProducts: "Kaikki tuotteet",
      ingredientsHeading: "Ainesosat (INCI)",
      containsHeading: "Paketin sisältö",
      inUseAltSuffix: "käytössä",
      notFoundTitle: "Tuotetta ei ole",
    },
  },
  "paket-basic": {
    name: "Roots Basic-paketti",
    subtitle: "Shampoo ja hoitoaine",
    tagline: "Hiusten perusta.",
    description: "Shampoo ja hoitoaine, jotka on tehty käytettäviksi yhdessä. Shampoo puhdistaa hellävaraisesti sokeripohjaisilla pinta-aktiivisilla aineilla. Hoitoaine antaa kosteutta ja notkeutta painamatta. Molemmissa on järviruo'osta ja sienestä saatua SyriCalm®-ainesosaa. Tuoksu on hillitty ja neutraali. Pakettina 299 SEK, erikseen ostettuna 398 SEK.",
    volume: "2 × 250 ml",
    badge: "Säästä 99 SEK",
    highlights: [
      "Shampoo ja hoitoaine",
      "Säästä 99 SEK",
      "SyriCalm® molemmissa",
    ],
    contains: [
      {
        label: "Roots Schampoo, 250 ml",
      },
      {
        label: "Roots Conditioner, 250 ml",
      },
    ],
    category: "Paketti",
    ui: {
      orderViaAssociation: "Tilaa seurasi kautta",
      allProducts: "Kaikki tuotteet",
      ingredientsHeading: "Ainesosat (INCI)",
      containsHeading: "Paketin sisältö",
      inUseAltSuffix: "käytössä",
      notFoundTitle: "Tuotetta ei ole",
    },
  },
  paket: {
    name: "Roots Premium-paketti",
    subtitle: "Shampoo, hoitoaine ja suihkusaippua",
    tagline: "Kolme pulloa. Yksi rutiini.",
    description: "Shampoo, hoitoaine ja suihkusaippua, jotka on tehty käytettäviksi yhdessä. Ne puhdistavat hellävaraisesti, hoitavat sitä, mikä hoitoa kaipaa, ja jättävät hiusten ja ihon tasapainon rauhaan. Kaikissa kolmessa on järviruo'osta ja sienestä saatua SyriCalm®-ainesosaa. Tuoksu on hillitty ja neutraali. Pakettina 399 SEK, erikseen ostettuna 577 SEK.",
    volume: "3 × 250 ml",
    badge: "Säästä 178 SEK",
    highlights: [
      "Kaikki kolme tuotetta",
      "Säästä 178 SEK",
      "SyriCalm® koko rutiinissa",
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
    category: "Paketti",
    ui: {
      orderViaAssociation: "Tilaa seurasi kautta",
      allProducts: "Kaikki tuotteet",
      ingredientsHeading: "Ainesosat (INCI)",
      containsHeading: "Paketin sisältö",
      inUseAltSuffix: "käytössä",
      notFoundTitle: "Tuotetta ei ole",
    },
  },
  "paket-exclusive": {
    name: "Roots Exclusive-paketti",
    subtitle: "Kaksi shampoota, hoitoaine ja suihkusaippua",
    tagline: "Koko rutiini ja yksi shampoo varalle.",
    description: "Koko rutiini ja ylimääräinen shampoo kotiin, jossa shampoo loppuu ensimmäisenä. Shampoo, hoitoaine ja suihkusaippua on tehty käytettäviksi yhdessä. Ne puhdistavat hellävaraisesti, hoitavat sitä, mikä hoitoa kaipaa, ja jättävät hiusten ja ihon tasapainon rauhaan. Kaikissa on järviruo'osta ja sienestä saatua SyriCalm®-ainesosaa. Pakettina 499 SEK, erikseen ostettuna 776 SEK.",
    volume: "4 × 250 ml",
    badge: "Säästä 277 SEK",
    highlights: [
      "Kaksi shampoota, hoitoaine ja suihkusaippua",
      "Säästä 277 SEK",
      "Halvin hinta pulloa kohden",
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
    category: "Paketti",
    ui: {
      orderViaAssociation: "Tilaa seurasi kautta",
      allProducts: "Kaikki tuotteet",
      ingredientsHeading: "Ainesosat (INCI)",
      containsHeading: "Paketin sisältö",
      inUseAltSuffix: "käytössä",
      notFoundTitle: "Tuotetta ei ole",
    },
  },
};

export const productListingExtras: ProductListingExtrasTexts = {
  shampoo: {
    listingTagline: "Puhdistaa sokeripohjaisilla pesuaineilla. SyriCalm® rauhoittaa. Hiuspohja saa olla rauhassa.",
    listingHighlights: [
      "Sokeripohjaiset pesuaineet",
      "SyriCalm®",
      "Neutraali tuoksu",
    ],
  },
  conditioner: {
    listingTagline: "Kosteutta ja notkeutta painamatta. Pantenoli, E-vitamiini ja SyriCalm®.",
    listingHighlights: [
      "Pantenoli",
      "E-vitamiini",
      "Ei paina",
    ],
  },
  "body-wash": {
    listingTagline: "Puhdistaa kuivattamatta. Pantenoli ja SyriCalm® jättävät ihon pehmeäksi.",
    listingHighlights: [
      "Miedot pesuaineet",
      "SyriCalm®",
      "Neutraali tuoksu",
    ],
  },
  paket: {
    listingTagline: "Kolme pulloa. Yksi rutiini. Kaikki tuotteet edullisemmin.",
    listingHighlights: [
      "Kaikki kolme tuotetta",
      "3 × 250 ml",
      "Koko rutiini",
    ],
  },
  "paket-basic": {
    listingTagline: "Shampoo ja hoitoaine. Hiusten perusta edullisemmin.",
    listingHighlights: [
      "Shampoo ja hoitoaine",
      "2 × 250 ml",
      "Säästä 99 SEK",
    ],
  },
  "paket-exclusive": {
    listingTagline: "Koko rutiini ja ylimääräinen shampoo. Halvin hinta pulloa kohden.",
    listingHighlights: [
      "Neljä pulloa",
      "4 × 250 ml",
      "Säästä 277 SEK",
    ],
  },
};

export const packageShowcase: PackageShowcaseTexts = {
  eyebrow: "Paketit",
  title: "Enemmän rutiinia, edullisemmin",
  body: "Samat tuotteet kolmena pakettina. Mitä enemmän paketissa on, sitä enemmän säästät.",
  popular: "Suosituin",
  save: "Säästät {n} SEK",
  compareAt: "erikseen",
  cta: "Katso paketti",
  tiers: {
    "paket-basic": {
      label: "Basic",
      pitch: "Shampoo ja hoitoaine.",
    },
    paket: {
      label: "Premium",
      pitch: "Koko rutiini hiuksille ja iholle.",
    },
    "paket-exclusive": {
      label: "Exclusive",
      pitch: "Koko rutiini ja ylimääräinen shampoo.",
    },
  },
};
