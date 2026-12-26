import type { OnboardingStepsTexts, PublicCalculatorTexts, ReviewerTextsTexts, SystemStatusTexts, WeekdaysShortTexts } from "../texts/portal";

export const onboardingSteps: OnboardingStepsTexts = {
  approval: {
    label: "Tarkistamme seuraa",
    approved: "Seura on hyväksytty ja voi ottaa vastaan tilauksia.",
    rejected: "Emme voineet vielä hyväksyä seuraa. Korjatkaa tiedot kohdassa Asetukset ja tallentakaa, niin katsomme ne uudelleen.",
    waiting: "Ennen kuin kauppanne voi ottaa vastaan maksuja, tarkistamme, että tiedot ovat oikein. Voitte valmistella kaiken muun sillä välin.",
    correct: "Korjaa tiedot",
    complete: "Täydennä tietoja",
    view: "Näytä tiedot",
  },
  orgDetails: {
    label: "Täytä seuran tiedot",
    description: "Tarvitsemme rekisterinumeron (organisationsnummer), jotta voimme laskuttaa ja tehdä maksatuksia.",
    todo: "Täytä nyt",
    done: "Näytä tiedot",
  },
  campaign: {
    label: "Aloita ensimmäinen kampanja",
    description: "Asettakaa tavoite sekä aloitus- ja päättymispäivä. Näistä tulee yhteinen myyntijaksonne.",
    todo: "Aloita kampanja",
    done: "Hallitse kampanjaa",
  },
  team: {
    label: "Luo joukkue tai kutsu joukkue",
    description: "Joukkueenjohtajat kutsuvat sitten myyjät. Voitte aloittaa yhdellä joukkueella.",
    todo: "Luo joukkue",
    done: "Hallitse joukkueita",
  },
  deliveryAddress: {
    label: "Lisää toimitusosoite",
    description: "Tänne laatikot toimitetaan, kun myynti on valmis. Voitte muuttaa osoitetta siihen asti.",
    todo: "Täytä nyt",
    done: "Näytä osoite",
  },
  teamLeader: {
    label: "Hankkikaa joukkueenjohtaja",
    description: "Kun joku klikkaa kutsulinkkiänne ja rekisteröityy, saatte joukkueenjohtajan.",
    todo: "Näytä avoimet kutsut",
    done: "Näytä joukkueenjohtajat",
  },
  firstSale: {
    label: "Saakaa ensimmäinen maksettu tilaus",
    description: "Kun asiakas on maksanut ensimmäisen tilauksen, se näkyy tässä. Silloin olette todella vauhdissa.",
    todo: "Kutsu myyjiä",
    done: "Näytä myynti",
  },
  payoutDetails: {
    label: "Lisää pankkitiedot maksatusta varten",
    description: "Meidän täytyy tietää, minne seuran osuus maksetaan tilityksen jälkeen. Tämä voi odottaa, kunnes kampanja lähestyy loppuaan.",
    todo: "Täytä nyt",
    done: "Näytä tiedot",
  },
};

export const weekdaysShort: WeekdaysShortTexts = [
  "Ma",
  "Ti",
  "Ke",
  "To",
  "Pe",
  "La",
  "Su",
];

export const systemStatus: SystemStatusTexts = {
  ok: "Toiminnassa",
  down: "Alhaalla",
  email: "Sähköposti (Resend)",
  payments: "Maksut (Stripe)",
  fortnoxOn: "Fortnox (käytössä)",
  fortnoxOff: "Fortnox (pois käytöstä)",
};

export const publicCalculator: PublicCalculatorTexts = {
  linkName: "Avoin laskuri (verkkosivusto)",
  yourClub: "seuranne",
};

export const reviewerTexts: ReviewerTextsTexts = {
  fallbackNoted: "Merkitsin asian muistiin. Jos se pitää paikkansa, voit painaa Lähetä – tai kirjoita lisää, jos jotain puuttuu.",
  fallbackClarify: "Voisitko tarkentaa hieman – mitä sivua asia koskee, ja mitä pitäisi tapahtua sen sijaan?",
  notUnderstood: "En saanut tätä juuri nyt selväksi. Voisitko kirjoittaa sen uudelleen ja kertoa yhdellä lauseella, mitä sivua se koskee ja mitä pitäisi tapahtua sen sijaan?",
  thanks: "Lähetetty. Christopher näkee sen yleisnäkymässään. Aloita uusi keskustelu, jos jotain muuta pitää muuttaa.",
};
