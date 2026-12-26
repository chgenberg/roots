import type { PagesTexts } from "../dictionaries/pages";

export const pages: PagesTexts = {
  produkter: {
    title: "Tuotteet",
    description: "Shampoo, hoitoaine ja suihkusaippua. Kehitetty Pohjoismaissa. Ilman sulfaatteja, silikoneja ja parabeeneja. 35 % jokaisesta ostoksesta jää seuralle.",
    heroTitle: "Kolme premium-tuotetta",
    heroBody: "Shampoo, hoitoaine ja suihkusaippua ilman sulfaatteja, silikoneja ja parabeeneja. Luonnolliset ainesosat, joista jokaisella on selkeä tehtävä hiusten ja ihon hoidossa. Laadukkaita tuotteita päivittäiseen käyttöön. Yksittäin tai paketissa.",
    itemListName: "Rootsin tuotteet",
    breadcrumbNav: "Murupolku",
    breadcrumbHome: "Etusivu",
    values: [
      "SyriCalm® joka pullossa",
      "Ilman sulfaatteja ja silikoneja",
      "Sama rutiini koko joukkueelle",
    ],
    principles: [
      {
        value: "SyriCalm®",
        label: "shampoossa, hoitoaineessa ja suihkusaippuassa",
      },
      {
        value: "0",
        label: "sulfaatteja, silikoneja, parabeeneja",
      },
      {
        value: "Pohjoismaat",
        label: "kehitetty ja valmistettu",
      },
    ],
    readMore: "Lue lisää",
    ctaTitle: "Osta seuran kautta",
    ctaBody: "Rootsia myydään seurojen kautta. 35 % jokaisesta ostoksesta jää sinne.",
    ctaButton: "Näin seuranne aloittaa",
  },
  foreningsliv: {
    title: "Seuroille",
    description: "Seurat myyvät Rootsia. 35 % jää seuralle. Ei mappeja, ei kerättäviä rahoja, ei aloitusmaksua.",
    badge: "Seuroille",
    heroIntro: "Roots rakentaa tulevaisuuden seuramyyntiä hiusten- ja ihonhoidon premium-tuotteilla. Jokaisen valinnan taustalla on halu vahvistaa seuraelämää ja luoda pitkäjänteisiä mahdollisuuksia lapsille ja nuorille.",
    heroTitleLead: "Te myytte.",
    heroTitleAccent: "Me hoidamme loput.",
    heroBody: "Jokainen jäsen saa oman kaupan. Asiakas maksaa kortilla. Roots toimittaa. Seura pitää 35 %.",
    heroImageAlt: "Lasten jääkiekkoharjoitukset jäähallissa",
    ctaPrimary: "Myy kanssamme",
    ctaSecondary: "Ota yhteyttä",
    ctaCalc: "Laske tuotto",
    ctaAfterSteps: "Laske tuotto",
    ctaHowTo: "Katso koko prosessi",
    bottomCalcCta: "Laske tuotto",
    stepsTitle: "Näin myynti etenee",
    stepsSubtitle: "Neljä vaihetta. Ei mappeja.",
    steps: [
      {
        step: "01",
        title: "Liittykää",
        description: "Rekisteröikää seura. Se vie muutaman minuutin.",
      },
      {
        step: "02",
        title: "Avatkaa kauppa",
        description: "Jokainen jäsen saa linkin ja QR-koodin.",
      },
      {
        step: "03",
        title: "Toimitus",
        description: "Lähetämme kaiken yhtenä toimituksena seuralle. Kotiinkuljetusta voidaan tarjota lisävalintana.",
      },
      {
        step: "04",
        title: "35 %",
        description: "Seura pitää 35 % kaikesta myynnistä.",
      },
    ],
    midImageAlt: "Tyttöjen jalkapallo-ottelu, vanhemmat sivurajalla",
    sellingImageAlt: "Kaksi nuorta myy Rootsia seuratalon luona – kolme pulloa pöydällä",
    campImageAlt: "Leirillä oleva joukkue kokoontuneena mökkien luo, etualalla Roots-pulloja",
    bottomTitle: "Valmiina?",
    bottomBody: "Liittäkää seura mukaan. Jäsenet saavat omat kauppansa. Te näette rahojen kertyvän.",
    bottomCta: "Myy kanssamme",
  },
  saFungerarDet: {
    title: "Näin se toimii",
    description: "Kolme vaihetta. Ei mappeja, ei kerättäviä rahoja. Laskekaa, mitä myynti voi tuoda seurallenne.",
    howToName: "Näin Roots toimii",
    howToDescription: "Näin Roots toimii seuroille kolmessa vaiheessa – aloituksesta myyntiin.",
    badge: "Seuroille",
    heroTitle: "Näin se toimii",
    heroBody: "Seura asettaa tavoitteen. Jäsen jakaa kauppansa. Asiakas ostaa puhelimella. 35 % jää teille.",
    ctaCalc: "Laske tuotto",
    ctaMid: "Laske tuotto",
    ctaBottom: "Katso, mitä Roots voi antaa seurallenne",
    ctaDemo: "Varaa esittely",
    demoEyebrow: "Katso käytännössä",
    demoTitle: "Helppoa joka vaiheessa",
    demoSubtitle: "Vaihda roolia. Ei mappeja, ei kerättäviä rahoja – kaikki hoituu puhelimella.",
    roleTablistLabel: "Valitse rooli",
    steps: [
      {
        tab: "Seura",
        eyebrow: "Vaihe 1",
        title: "Seura pääsee alkuun",
        description: "Seuran vastuuhenkilö kirjautuu sisään, asettaa tavoitteen ja avaa myyntijakson. Kaikki näkyy hallintanäkymässä reaaliajassa – näette tarkalleen, paljonko tavoitteesta vielä puuttuu.",
        bullets: [
          "Asettakaa tavoitteet joukkueittain tai myyjittäin/jäsenittäin",
          "Luokaa myyntijaksoja aloitus- ja päättymispäivineen",
          "Seuratkaa myyntiä reaaliajassa suhteessa tavoitteeseen",
        ],
      },
      {
        tab: "Järjestäjä",
        eyebrow: "Vaihe 2",
        title: "Järjestäjä kutsuu jäsenet",
        description: "Järjestäjä lähettää rekisteröitymislinkin – ilman ainuttakaan mappia. Se, kuka järjestäjä on, riippuu siitä, miten myytte.",
        bullets: [
          "Seurassa: myynti- tai kampanjavastaava",
          "Joukkueessa: joukkueenjohtaja tai vanhempainryhmä",
          "Luokassa: myynti- tai kampanjavastaava tai vanhempainryhmä",
        ],
      },
      {
        tab: "Jäsen",
        eyebrow: "Vaihe 3",
        title: "Jäsen myy",
        description: "Pelaaja saa oman henkilökohtaisen kauppalinkin. Hän jakaa sen sukulaisille ja ystäville, jotka tilaavat ja maksavat kortilla muutamassa sekunnissa.",
        bullets: [
          "Oma verkkokauppasivu",
          "Jako tekstiviestillä, somessa tai QR-koodilla",
          "Korttimaksu suoraan puhelimella",
        ],
      },
    ],
    calcEyebrow: "Laske tuotto",
    calcTitle: "Paljonko seuranne voi tienata?",
    calcBody: "Kaksi liukusäädintä. Luku päivittyy heti. Roots laskee loput.",
    calcBullets: [
      "Säädä myyjien määrää ja keskimääräistä myyntiä",
      "Katso tuotto ja kuinka lähellä tavoitetta olette",
      "Jakakaa tulos – autamme teidät alkuun",
    ],
    calcTryBelow: "Kokeile itse alla",
    leadTitle: "Haluatteko nähdä, miltä tämä näyttäisi teidän seurallenne?",
    leadBody: "Jättäkää sähköpostiosoitteenne, niin otamme yhteyttä. Ei sitoumuksia.",
    leadEmailLabel: "Sähköposti *",
    leadEmailPlaceholder: "nimi@seura.fi",
    leadNameLabel: "Nimi (valinnainen)",
    leadNamePlaceholder: "Nimesi",
    leadMessageLabel: "Viesti (valinnainen)",
    leadMessagePlaceholder: "Kertokaa halutessanne vähän seurastanne",
    leadConsent: "Kyllä, saatte lähettää minulle sähköpostia Rootsista seuroille. Käsittelemme tietoja tietosuojaselosteemme mukaisesti.",
    leadConsentPrivacyLink: "tietosuojaselosteen",
    leadSubmit: "Ottakaa minuun yhteyttä",
    leadSubmitting: "Lähetetään…",
    leadThanksTitle: "Kiitos!",
    leadThanksBody: "Otamme yhteyttä 1–2 arkipäivän kuluessa. Sillä välin voit jatkaa laskemista yllä.",
    leadErrorInvalidEmail: "Anna kelvollinen sähköpostiosoite.",
    leadErrorGeneric: "Jokin meni vikaan. Yritä uudelleen.",
  },
  omOss: {
    title: "Meistä",
    description: "Hiusten- ja ihonhoidon premium-tuotteita, jotka vahvistavat seuraelämää. 35 % jokaisesta myydystä kruunusta palaa seuralle.",
    eyebrow: "Meistä",
    brand: "Roots",
    heroBody: "Roots rakentaa tulevaisuuden seuramyyntiä hiusten- ja ihonhoidon premium-tuotteilla. Jokaisen valinnan taustalla on halu vahvistaa seuraelämää ja luoda pitkäjänteisiä mahdollisuuksia lapsille ja nuorille.",
    ctaContact: "Ota yhteyttä",
    photos: [
      {
        alt: "Ratsastustunti ratsastusseurassa harmaana syyspäivänä",
      },
      {
        alt: "Taitoluisteluharjoitukset jäähallissa",
      },
      {
        alt: "Lasten judoharjoitukset tatamilla",
      },
    ],
    sections: [
      {
        title: "Skandinaavista huolenpitoa ja toimivuutta",
        body: "Roots on tehty huolella, ja sen laadukkaat, hellävaraiset koostumukset on kehitetty Skandinaviassa aktiivisille ihmisille päivittäiseen käyttöön. Luonnollisista ainesosista jokaisella on selkeä tehtävä hiusten ja ihon hoidossa. Toimivuus, tyylikäs muotoilu ja korkea laatu yhdistyvät koko perheelle sopivaksi kokonaisuudeksi.",
      },
      {
        title: "Luotu suurempaa tarkoitusta varten",
        body: "Roots on enemmän kuin hiusten- ja ihonhoitoa: se on ihmisiä ja seuroja niiden takana. Tuotteet vastaavat arjen tarpeeseen, ja samalla 35 % jokaisesta myydystä kruunusta menee suoraan paikalliselle seuralle ilman piilomaksuja. Taustalla on vahva usko: kun mielekäs muotoilu ja kuluttaminen yhdistyvät suurempaan tarkoitukseen, seuraelämä rikastuu ja nuorilla on paremmat edellytykset kehittyä.",
      },
      {
        title: "Kaikki kasvu alkaa vahvoista juurista",
        body: "Rootsin ovat perustaneet ihmiset, jotka tuntevat seuraelämän omasta kokemuksesta, ja se rakentuu sille, mitä seurat oikeasti tarvitsevat ja haluavat. Ajatuksemme on, että tulevaisuuden menestys syntyy ruohonjuuritasolla ja että kun seuraelämää ravitaan, myös sen ihmiset kasvavat. Visiomme on pitkäjänteinen: kestäviä kumppanuuksia ilman hankalaa hallintoa, tukena nykyaikainen digitaalinen alusta.",
      },
      {
        title: "Itsestään selvä valinta",
        body: "Rootsilta saat premium-laatua kohtuulliseen ja rehelliseen hintaan, tuotteita, joita käytetään ympäri vuoden yhä uudelleen. Niiden takana on ihmisiä, joilla on vankka kokemus ihonhoitoalalta. Sinun ei tarvitse valita kylpyhuoneen todella hyvän tuotteen ja joukkueesi tai seurasi auttamisen väliltä. Saat molemmat. Hiljaista laatua ja aitoa sitoutumista kylpyhuoneen hyllyltä seurayhteisöön asti.",
      },
    ],
    pressEyebrow: "Media",
    pressTitle: "Kuvamateriaali ja haastattelut",
    pressBodyBefore: "Ota yhteyttä osoitteeseen",
    pressEmail: "hej@roots.nu",
    jobsEyebrow: "Työpaikat",
    jobsTitle: "Töihin meille",
    jobsBodyBefore: "Lähetä hakemuksesi osoitteeseen",
    jobsEmail: "hej@roots.nu",
  },
  kontakt: {
    title: "Yhteystiedot",
    description: "Ottakaa yhteyttä, kun haluatte kysyä tuotteista, seuramyynnistä tai alkuun pääsemisestä.",
    heroTitle: "Ota yhteyttä",
    heroBody: "Tuotteet, seura tai alkuun pääseminen – kirjoita meille. Vastaamme niin pian kuin voimme.",
    form: {
      name: "Nimi",
      namePlaceholder: "Nimesi",
      email: "Sähköposti",
      emailPlaceholder: "sinun@sahkoposti.fi",
      subject: "Aihe",
      subjectPlaceholder: "Mitä asiasi koskee?",
      message: "Viesti",
      messagePlaceholder: "Kuvaile asiaasi...",
      submit: "Lähetä viesti",
      submitting: "Lähetetään...",
    },
    demoSubject: "Varaa esittely",
    successTitle: "Kiitos viestistäsi",
    successBody: "Olemme saaneet viestisi ja vastaamme yleensä 1–2 arkipäivän kuluessa.",
    errorGeneric: "Jokin meni vikaan.",
    errorSendFailed: "Viestiä ei voitu lähettää.",
    emailLabel: "Sähköposti",
    email: "hej@roots.nu",
    phoneLabel: "Puhelin",
    addressLabel: "Osoite",
    orgNumberLabel: "Rek.nro",
    responseTitle: "Vastausaika",
    responseBody: "Vastaamme 1–2 arkipäivän kuluessa. Onko kiire? Kirjoita aiheriville ”Kiireellinen”.",
  },
  hjalp: {
    title: "Ohje",
    badge: "Ohje ja tuki",
    heroTitle: "Kysymykset roolin mukaan.",
    heroBody: "Yleisimmät vastaukset ensin. Etkö löydä omaasi? Käytä lomaketta alimpana – vastaamme 1–2 arkipäivän kuluessa.",
    loggedInAs: "Kirjautunut käyttäjä:",
    roleLabel: "rooli",
    backToPortal: "Takaisin portaaliin",
    questionsCount: "{n} kysymystä",
    yourRoleBadge: "Sinun roolisi",
    contactTitle: "Ota yhteyttä tukeen",
    contactSubtitle: "Vastaamme 1–2 arkipäivän kuluessa.",
    contactSuccessTitle: "Viesti on lähetetty",
    contactSuccessBody: "Vastaamme osoitteeseen {email}.",
    contactForm: {
      name: "Nimi",
      email: "Sähköposti",
      subject: "Aihe",
      subjectDefault: "Apua portaalin kautta",
      message: "Viesti",
      charCount: "{n}/5000 merkkiä",
      submit: "Lähetä viesti",
      submitting: "Lähetetään…",
      allFieldsRequired: "Kaikki kentät on täytettävä.",
      sendFailed: "Viestiä ei voitu lähettää.",
      networkError: "Verkkovirhe. Yritä uudelleen.",
    },
    emailLabel: "Sähköposti",
    email: "hej@roots.nu",
    phoneLabel: "Puhelin",
    phoneHours: "Arkisin 09–17",
    sections: [
      {
        title: "Myyjät ja oma kauppa",
        items: [
          {
            q: "Miten jaan kauppani?",
            a: "Siirry kohtaan Oma kauppa → kopioi linkki tai käytä QR-koodia. Jakosivulta voit jakaa suoraan tekstiviestillä, sähköpostilla ja somessa.",
          },
          {
            q: "Mistä näen tilaukseni?",
            a: "Klikkaa vasemmasta reunasta Tilaukset. Siellä voit suodattaa tilan ja päivämäärän mukaan sekä viedä tiedot CSV-tiedostoon.",
          },
          {
            q: "Miten vaihdan salasanan?",
            a: "Siirry kohtaan Asetukset ja Vaihda salasana. Jos olet unohtanut vanhan salasanan, valitse kirjautumissivulla ”Unohditko salasanan?”.",
          },
          {
            q: "Saanko rahat heti?",
            a: "Et. Ostaja maksaa kortilla Rootsille. Kun myynti on päättynyt, Roots tekee tilityksen ja maksaa seuralle sen osuuden eli 35 % tavaroiden arvosta.",
          },
        ],
      },
      {
        title: "Joukkueenjohtaja",
        items: [
          {
            q: "Miten kutsun myyjiä?",
            a: "Joukkueella on kutsulinkki. Kopioi se yleisnäkymästä tai kohdasta Myyjät ja lähetä pelaajille. Jokainen rekisteröityy linkin kautta ja saa oman kaupan.",
          },
          {
            q: "Voinko asettaa myyjille eri tavoitteet?",
            a: "Kyllä. Klikkaa myyjäluettelossa Aseta tavoite tai Muokkaa kunkin myyjän edistymispalkin vieressä.",
          },
          {
            q: "Miten näen joukkueen kokonaismyynnin?",
            a: "Yleisnäkymä näyttää joukkueen myynnin, tuoton, tilaukset ja myyjät.",
          },
        ],
      },
      {
        title: "Seura ja kampanjat",
        items: [
          {
            q: "Miten aloitan uuden kampanjan?",
            a: "Seura → Uusi kampanja. Anna nimi, tavoite ja päivämäärät – seuran osuus on aina 35 %.",
          },
          {
            q: "Miten lisään uuden joukkueen?",
            a: "Seura → Joukkueet → Luo uusi joukkue. Luot kutsulinkin, jonka avulla joukkueenjohtaja aktivoi tilinsä.",
          },
          {
            q: "Miten hoidan useaa kampanjaa yhtä aikaa?",
            a: "Kampanja koskee kaikkia seuran joukkueita. Luo yksi kutakin myyntijaksoa kohti.",
          },
        ],
      },
      {
        title: "Seura",
        items: [
          {
            q: "Mistä löydän laskuni?",
            a: "Portaali → Laskut. Suodata tilan (avoin, maksettu, mitätöity) ja päivämäärän mukaan. Kirjanpitoa varten on CSV-vienti.",
          },
          {
            q: "Miten lisään jäseniä?",
            a: "Portaali → Jäsenet → Kutsu. Kutsut lähetetään sähköpostitse, ja ne ovat voimassa 7 päivää.",
          },
        ],
      },
      {
        title: "Myyntitiimi ja myyntiputki",
        items: [
          {
            q: "Miten luon uuden liidin?",
            a: "Portaali → Myyntiputki → Uusi liidi. Anna seuran nimi, lähde ja potentiaali, niin liidi tulee suoraan sinulle.",
          },
          {
            q: "Miten saan kaupan päätökseen?",
            a: "Siirrä tarjous myyntiputkessa tilaan Hyväksytty. Seurasta tulee silloin asiakas.",
          },
        ],
      },
      {
        title: "Ylläpito ja hallinto",
        items: [
          {
            q: "Mistä löydän tarkastuslokin?",
            a: "Portaali → Tarkastusloki. Voit suodattaa toimenpiteen, kohteen tyypin, käyttäjän UUID:n ja aikavälin mukaan.",
          },
          {
            q: "Miten näen järjestelmän tilan?",
            a: "Portaali → Järjestelmä näyttää toimintatilan ja sen, paljonko chattia käytetään.",
          },
        ],
      },
      {
        title: "Yleistä Rootsista",
        items: [
          {
            q: "Mikä Roots on?",
            a: "Alusta keräyskampanjoille, joissa seurat myyvät tuotteita omien kauppojen kautta. Ostaja maksaa kortilla kaupassa.",
          },
          {
            q: "Miten aloitamme kampanjan?",
            a: "Rekisteröikää seura osoitteessa roots.nu tai kirjoittakaa meille yhteydenottosivun kautta. Vastaamme 1–2 arkipäivän kuluessa.",
          },
          {
            q: "Mitä se maksaa?",
            a: "Paketit maksavat 299, 399 ja 499 SEK. Roots ei peri aloitusmaksua.",
          },
          {
            q: "Onko se GDPR:n mukainen?",
            a: "Noudatamme GDPR:ää. Maksut hoitaa Stripe. Tietosuojaselosteessa kerrotaan, mitä palveluntarjoajia käytämme ja missä tietoja käsitellään.",
          },
          {
            q: "Mikä on oma kauppa?",
            a: "Jokainen myyjä saa oman kauppasivun, jossa on linkki ja QR-koodi. Ystävät ja sukulaiset tilaavat sieltä, ja ostos kirjautuu portaalissa oikealle joukkueelle ja myyjälle. Ostaja maksaa kortilla kaupassa, joten sinun ei tarvitse ottaa vastaan rahaa.",
          },
          {
            q: "Paljonko seura saa?",
            a: "Seura pitää 35 % myynnistä kiinteän mallin mukaan. Sama luku näkyy laskurissa, portaalissa ja ulkoisessa viestinnässä, joten joukkueenjohtajat ja myyjät puhuvat samaa kieltä.",
          },
          {
            q: "Miten toimitus toimii?",
            a: "Asiakas maksaa verkossa. Kun myynti on päättynyt, tuotteet toimitetaan yhtenä toimituksena seuralle tai joukkueelle, ja myyjä vie ne asiakkailleen. Kotiinkuljetusta voidaan tarjota lisävalintana. Silloin asiakas valitsee sen kassalla ja maksaa toimituskulut.",
          },
          {
            q: "Miten Roots eroaa makeisten myynnistä?",
            a: "Makeiset pitää usein hankkia varastoon etukäteen, ja maksut hoidetaan käsin. Rootsissa tilaaminen ja maksaminen ovat digitaalisia: asiakas maksaa verkossa, ja tuotteet toimitetaan seuralle yhtenä toimituksena, kun myynti on päättynyt. Laadukkaasta hiustenhoidosta voi lisäksi tulla toistuva tapa eikä vain kertaluonteinen kampanja.",
          },
        ],
      },
    ],
  },
  integritet: {
    title: "Tietosuojaseloste",
    description: "Näin Roots käsittelee henkilötietojasi GDPR:n mukaisesti.",
    updated: "Päivitetty viimeksi: 13. joulukuuta 2026",
    companyName: "Ourroots AB",
    contactEmail: "hej@roots.nu",
    sections: [
      {
        heading: "1. Rekisterinpitäjä",
        paragraphs: [
          "Ourroots AB on henkilötietojesi käsittelyn rekisterinpitäjä.",
        ],
      },
      {
        heading: "2. Mitä tietoja keräämme",
        paragraphs: [
          "Keräämme seuraaviin ryhmiin kuuluvia henkilötietoja:",
        ],
        bullets: [
          {
            label: "Yhteystiedot",
            text: "nimi, sähköpostiosoite, puhelinnumero ja toimitusosoite ostosten tai yhteydenottolomakkeen yhteydessä.",
          },
          {
            label: "Tilaustiedot",
            text: "tilausnumero, tuotteet, summa ja maksuviite.",
          },
          {
            label: "Tilitiedot",
            text: "sähköposti ja salasana (tiivisteenä) seurojen ja myyjien portaalissa.",
          },
          {
            label: "Myyjätilit",
            text: "nimi, sähköposti ja syntymävuosi. Jos myyjä on alle 18-vuotias, tallennamme myös huoltajan nimen ja sähköpostiosoitteen. Huoltaja saa sähköpostiin linkin ja hyväksyy tilin ennen kuin kauppa aukeaa. Jos huoltaja hylkää sen, tili suljetaan ja tiedot poistetaan. Kaupassa näkyy vain myyjän etunimi ja sukunimen ensimmäinen kirjain.",
          },
          {
            label: "Hiusanalyysi",
            text: "sähköpostiosoite, ladatut kuvat ja kyselyn vastaukset. Kuvia säilytetään vain analyysin ajan, ja ne poistetaan sen jälkeen automaattisesti.",
          },
          {
            label: "Tekniset tiedot",
            text: "IP-osoite, selaimen tyyppi ja sivunäytöt. Google Analyticsin kävijätilastoja kerätään vain, jos olet hyväksynyt analytiikkaevästeet.",
          },
        ],
      },
      {
        heading: "3. Käyttötarkoitukset ja oikeusperuste",
        bullets: [
          {
            label: "Sopimuksen täyttäminen",
            text: "tilausten, toimitusten ja asiakaspalvelun hoitaminen (GDPR 6 artiklan 1 kohdan b alakohta).",
          },
          {
            label: "Oikeutettu etu",
            text: "palveluidemme parantaminen, koostettujen käyttötilastojen analysointi ja väärinkäytösten estäminen (GDPR 6 artiklan 1 kohdan f alakohta).",
          },
          {
            label: "Suostumus",
            text: "uutiskirjeiden ja markkinoinnin lähettäminen sekä kävijätilastojen mittaaminen Google Analyticsilla, jos olet hyväksynyt analytiikkaevästeet. Voit peruuttaa suostumuksesi milloin tahansa (GDPR 6 artiklan 1 kohdan a alakohta).",
          },
          {
            label: "Lakisääteinen velvoite",
            text: "kirjanpito- ja verolainsäädäntö edellyttää, että säilytämme tietyt tiedot (GDPR 6 artiklan 1 kohdan c alakohta).",
          },
        ],
      },
      {
        heading: "4. Kuinka kauan säilytämme tietoja",
        bullets: [
          {
            text: "Tilaustiedot – 7 vuotta (Ruotsin kirjanpitolaki, bokföringslagen).",
          },
          {
            text: "Tilitiedot – kunnes tili poistetaan.",
          },
          {
            text: "Hiusanalyysin kuvat – poistetaan heti analyysin jälkeen.",
          },
          {
            text: "Uutiskirjeen tilaus – kunnes perut tilauksen.",
          },
          {
            text: "Google Analyticsin kävijätilastot – 14 kuukautta, minkä jälkeen ne poistetaan automaattisesti.",
          },
          {
            text: "Oma nimetön kävijätilastomme – 90 päivää, minkä jälkeen se poistetaan automaattisesti.",
          },
        ],
      },
      {
        heading: "5. Tietojen vastaanottajat",
        paragraphs: [
          "Jaamme henkilötietoja seuraaviin ryhmiin kuuluville vastaanottajille, aina asianmukaisin suojatoimin:",
        ],
        bullets: [
          {
            text: "Maksupalveluntarjoaja – maksutapahtumien käsittelyyn.",
          },
          {
            text: "Kuljetusyhtiöt – fyysisten tuotteiden toimittamiseen.",
          },
          {
            text: "Fortnox – kirjanpito ja laskutus.",
          },
          {
            text: "OpenAI – hiusanalyysi ja tekoälychatti (sekä julkisen sivun chatti että portaalin agentti). Tiedot lähetetään salattuina, eikä OpenAI tallenna niitä mallien kouluttamista varten yritysasetustemme mukaisesti.",
          },
          {
            text: "Google (Google Ireland Ltd) – Google Analytics 4 kävijätilastoja varten, vain jos olet hyväksynyt analytiikkaevästeet. Googlen mainostoimintoja ei käytetä.",
          },
          {
            text: "Palvelinpalveluntarjoaja (Railway) – infrastruktuuri EU:n ja ETA:n alueella.",
          },
        ],
      },
      {
        heading: "6. Siirrot EU:n ja ETA:n ulkopuolelle",
        paragraphs: [
          "Pyrimme pitämään kaikki tiedot EU:n ja ETA:n alueella. Kun tietoja siirretään kolmanteen maahan (esim. OpenAI:n ja Googlen palvelimille Yhdysvalloissa), varmistamme riittävät suojatoimet, kuten Euroopan komission vakiosopimuslausekkeet (SCC) tai päätöksen tietosuojan riittävyydestä.",
        ],
      },
      {
        heading: "7. Oikeutesi",
        paragraphs: [
          "GDPR:n mukaan sinulla on oikeus:",
        ],
        bullets: [
          {
            text: "Saada pääsy henkilötietoihisi (rekisteriote).",
          },
          {
            text: "Oikaista virheelliset tiedot.",
          },
          {
            text: "Poistaa tiedot (”oikeus tulla unohdetuksi”).",
          },
          {
            text: "Rajoittaa käsittelyä.",
          },
          {
            text: "Vastustaa oikeutettuun etuun perustuvaa käsittelyä.",
          },
          {
            text: "Siirtää tiedot järjestelmästä toiseen – saada tietosi koneellisesti luettavassa muodossa.",
          },
          {
            text: "Peruuttaa suostumus uutiskirjeisiin ja markkinointiin.",
          },
        ],
        after: [
          "Voit käyttää oikeuksiasi kahdella tavalla. Nopeinta on lähettää sähköpostia osoitteeseen hej@roots.nu siitä osoitteesta, jonka olemme tallentaneet sinulle. Muodollisissa pyynnöissä – esim. valtakirja tai jos haluat vastauksen postitse – lähetä kirje Ourroots AB:lle ja merkitse kuoreen ”Dataskydd” (tietosuoja).",
          "Vastaamme pyyntöihin 30 päivän kuluessa GDPR:n 12 artiklan 3 kohdan mukaisesti.",
        ],
      },
      {
        heading: "8. Evästeet",
        paragraphs: [
          "Välttämättömiä evästeitä käytetään kirjautumiseen ja ostoskoriin, ja evästevalintasi tallennetaan selaimeesi. Ne eivät vaadi suostumusta.",
          "Google Analytics 4:n analytiikkaevästeet (_ga ja _ga_*) asetetaan vain, jos klikkaat evästeilmoituksessa Hyväksy. Ne kertovat, miten kävijät löytävät sivustolle ja käyttävät sitä. Niitä säilytetään enintään 2 vuotta, eikä niitä käytetä mainontaan. Jos klikkaat Hylkää, Google Analyticsia ei ladata lainkaan.",
          "Lisäksi laskemme itse julkisten sivujen sivunäytöt ja klikkaukset: mikä sivu, mikä painike tai linkki, mistä käynti tuli ja oliko laite puhelin vai tietokone. Tämä tapahtuu ilman evästeitä eikä IP-osoitetta tai mitään tunnistetta tallenneta, joten tietoja ei voi yhdistää sinuun. Niitä säilytetään 90 päivää.",
          "Voit muuttaa valintaasi milloin tahansa sivun alareunan kohdasta Evästeasetukset.",
        ],
      },
      {
        heading: "9. Tietoturva",
        paragraphs: [
          "Suojaamme tietojasi teknisin ja organisatorisin toimin, kuten salauksella (TLS), salasanojen tiivistämisellä (Argon2id), käyttöoikeuksien hallinnalla ja säännöllisillä tietoturvatarkastuksilla.",
        ],
      },
      {
        heading: "10. Valitukset",
        paragraphs: [
          "Jos katsot, että käsittelemme henkilötietojasi virheellisesti, sinulla on oikeus tehdä valitus Ruotsin tietosuojaviranomaiselle (Integritetsskyddsmyndigheten, IMY), www.imy.se.",
        ],
      },
      {
        heading: "11. Muutokset",
        paragraphs: [
          "Voimme päivittää tätä selostetta. Olennaisista muutoksista ilmoitetaan sähköpostitse tai verkkosivustolla. Yläreunan päivämäärä kertoo uusimman version.",
        ],
      },
    ],
  },
  villkor: {
    title: "Tilausehdot",
    description: "Rootsin tilausehdot – peruuttamisoikeus, toimitus, reklamaatiot ja muuta.",
    updated: "Päivitetty viimeksi: 12. joulukuuta 2026",
    companyName: "Ourroots AB",
    contactEmail: "hej@roots.nu",
    sections: [
      {
        heading: "1. Yleistä",
        paragraphs: [
          "Nämä tilausehdot koskevat kaikkia tuotteiden ostoja Ourroots AB:ltä, jäljempänä ”Roots”, ”me” tai ”meitä”. Tekemällä tilauksen hyväksyt nämä ehdot.",
        ],
      },
      {
        heading: "2. Hinnat ja maksaminen",
        bullets: [
          {
            text: "Kaikki hinnat ovat Ruotsin kruunuina (SEK) ja sisältävät arvonlisäveron.",
          },
          {
            text: "Mahdolliset toimituskulut ilmoitetaan erikseen ennen kuin tilaus viimeistellään.",
          },
          {
            text: "Maksu suoritetaan kassalla tarjolla olevilla maksutavoilla.",
          },
          {
            text: "Laskutettava hinta on tilaushetkellä näytetty hinta. Hinnanmuutokset koskevat vain tulevia tilauksia eivätkä vaikuta jo tehtyihin tilauksiin.",
          },
        ],
      },
      {
        heading: "3. Toimitus",
        bullets: [
          {
            text: "Toimitamme Ruotsin sisällä.",
          },
          {
            text: "Toimitus tehdään ensisijaisesti yhteistoimituksena seuralle tai joukkueelle myyntijakson päätyttyä. Sen jälkeen myyjä tai joukkue toimittaa tuotteet sinulle. Suunniteltu toimituspäivä näkyy myyjän kaupassa, kun se on päätetty.",
          },
          {
            text: "Kotiinkuljetus osoitteeseesi on mahdollinen vain, kun sitä tarjotaan kassalla. Toimituskulu näytetään silloin ennen maksamista. Toimitus voi olla maksuton, jos ostos ylittää kassalla näkyvän summarajan.",
          },
          {
            text: "Vastaamme tuotteesta, kunnes olet vastaanottanut sen. Jos tuote vaurioituu kuljetuksessa, ota meihin heti yhteyttä.",
          },
        ],
      },
      {
        heading: "4. Peruuttamisoikeus",
        paragraphs: [
          "Ruotsin etämyyntilain (distansavtalslagen) mukaan sinulla on kuluttajana 14 päivän peruuttamisoikeus siitä päivästä, jona vastaanotit tuotteen. Voit siis palauttaa tuotteen ilman, että sinun tarvitsee perustella päätöstä.",
          "Jos haluat käyttää peruuttamisoikeutta, ota meihin yhteyttä osoitteessa hej@roots.nu 14 päivän kuluessa. Voit käyttää myös Konsumentverketin (Ruotsin kuluttajavirasto) peruuttamislomaketta. Palautuksen toimituskulut maksat itse.",
          "Poikkeus: Peruuttamisoikeus ei koske tuotteita, joiden sinetti on terveys- tai hygieniasyistä rikottu, esimerkiksi avattuja shampoo-, hoitoaine- tai body wash -pakkauksia.",
        ],
      },
      {
        heading: "5. Reklamaatio",
        paragraphs: [
          "Ruotsin kuluttajakauppalain (konsumentköplagen) mukaan sinulla on 3 vuoden reklamaatio-oikeus. Jos tuotteessa on virhe, reklamoi kohtuullisessa ajassa virheen havaitsemisesta. Ota yhteyttä osoitteeseen hej@roots.nu ja kerro tilausnumero sekä kuvaus virheestä.",
          "Jos reklamaatio hyväksytään, tarjoamme ensisijaisesti korvaavan tuotteen ja toissijaisesti hyvityksen.",
        ],
      },
      {
        heading: "6. Tilausvahvistus",
        paragraphs: [
          "Kun tilaus on tehty, lähetämme tilausvahvistuksen sähköpostiisi. Tarkista, että tiedot ovat oikein. Jos jokin on väärin, ota meihin heti yhteyttä.",
        ],
      },
      {
        heading: "7. Henkilötiedot",
        paragraphs: [
          "Käsittelemme henkilötietojasi GDPR:n ja [tietosuojaselosteemme] mukaisesti.",
        ],
      },
      {
        heading: "8. Ylivoimainen este",
        paragraphs: [
          "Roots ei vastaa viivästyksistä, jotka johtuvat meistä riippumattomista syistä, kuten luonnonkatastrofeista, pandemioista, lakoista, viranomaispäätöksistä tai muista ylivoimaisista esteistä.",
        ],
      },
      {
        heading: "9. Erimielisyydet",
        paragraphs: [
          "Noudatamme Allmänna reklamationsnämndenin (ARN, Ruotsin kuluttajariitalautakunta) suosituksia. Jos emme saa erimielisyyttä ratkaistuksi suoraan, voit kääntyä ARN:n puoleen: arn.se, Box 174, 101 23 Stockholm.",
          "Kaikkiin ostoksiin sovelletaan Ruotsin lakia.",
        ],
      },
      {
        heading: "10. Yhteystiedot",
        paragraphs: [
          "Ourroots AB – ota yhteyttä osoitteessa hej@roots.nu. Täydellinen osoite ja yritystiedot näkyvät sivulla.",
        ],
      },
    ],
  },
  guiderIndex: {
    title: "Oppaat",
    description: "Lyhyitä oppaita seuramyynnistä, tuotteista ja hiustenhoidosta.",
    breadcrumbHome: "Etusivu",
    heroTitle: "Oppaat",
    heroBody: "Seuroille, joukkueille ja kaikille, jotka haluavat tietää, mitä pullossa on.",
    itemListName: "Rootsin oppaat",
    readGuide: "Lue opas",
    categories: {
      forening: {
        label: "Seura",
        description: "Näin Roots toimii seuroille, joukkueille ja myyjille.",
      },
      sport: {
        label: "Urheilu",
        description: "Oppaita jalkapallo- ja jääkiekkojoukkueille.",
      },
      ingrediens: {
        label: "Ainesosat",
        description: "Mitä tuotteissa on.",
      },
      harvard: {
        label: "Hiustenhoito",
        description: "Rutiineja ja tietoa hiuksista ja hiuspohjasta.",
      },
    },
  },
  guiderArticle: {
    breadcrumbHome: "Etusivu",
    breadcrumbGuides: "Oppaat",
    updatedPrefix: "Päivitetty",
    faqTitle: "Usein kysytyt kysymykset",
    nextStepTitle: "Seuraava askel",
    nextStepBody: "Haluatteko aloittaa seuran kanssa vai vain tutustua tuotteisiin? Ottakaa yhteyttä.",
    relatedTitle: "Aiheeseen liittyvät oppaat",
    allGuides: "← Kaikki oppaat",
    notFoundTitle: "Opasta ei löytynyt",
    notFoundDescription: "Tätä opasta ei ole olemassa.",
  },
  haranalys: {
    title: "Hiusanalyysi",
    badge: "Maksuton hiusanalyysi",
    heroTitle: "Kaksi kuvaa. Muutama kysymys. Oma rutiini.",
    heroBody: "Lataa kaksi kuvaa, vastaa lyhyesti ja saat suosituksen Rootsin valikoimasta. Maksutta.",
    ctaStart: "Aloita hiusanalyysi",
    overviewSteps: [
      {
        title: "Lataa kuvat",
        desc: "Kaksi kuvaa – takaa ja ylhäältä",
      },
      {
        title: "Vastaa kysymyksiin",
        desc: "Lyhyitä kysymyksiä tottumuksistasi",
      },
      {
        title: "Saat suosituksen",
        desc: "Henkilökohtainen analyysi alle 2 minuutissa",
      },
    ],
    benefitsTitle: "Miksi Rootsin hiusanalyysi?",
    benefitsSubtitle: "Kattava analyysi, joka perustuu hiuksiisi, tottumuksiisi ja pohjoismaiseen asiantuntemukseen.",
    benefits: [
      {
        title: "Henkilökohtainen analyysi",
        desc: "Tekoäly analysoi kuvasi ja vastauksesi ja antaa juuri sinulle sopivat suositukset.",
      },
      {
        title: "Pohjoismaiset ainesosat",
        desc: "Suosituksemme perustuvat tuotteisiin, joissa on luonnollisia pohjoismaisia raaka-aineita eikä lainkaan sulfaatteja.",
      },
      {
        title: "Täysin maksuton",
        desc: "Ei maksua eikä tilausta. Voit tehdä analyysin niin monta kertaa kuin haluat.",
      },
    ],
    howBadge: "Vaihe vaiheelta",
    howTitle: "Näin se toimii",
    howSteps: [
      {
        num: "1",
        title: "Lataa kaksi kuvaa",
        desc: "Ota hiuksistasi yksi kuva takaa ja yksi ylhäältä. Parhaan tuloksen saat kuivista, muotoilemattomista hiuksista. Käytä tasaista valoa äläkä salamaa.",
      },
      {
        num: "2",
        title: "Vastaa lyhyisiin kysymyksiin",
        desc: "Kerro, kuinka usein peset hiuksesi, käytätkö lämpömuotoilulaitteita tai kemiallisia käsittelyjä ja kuinka stressaantunut olet. Vie noin minuutin.",
      },
      {
        num: "3",
        title: "Saat henkilökohtaisen analyysin",
        desc: "Tekoälymme analysoi kuvat ja vastauksesi ja antaa yksityiskohtaisen arvion sekä hiuksillesi sopivat elämäntapa-, ruokavalio- ja tuotesuositukset.",
      },
    ],
    ctaStartNow: "Aloita hiusanalyysi nyt",
    socialProofCount: "500+",
    socialProofLabel: "analyysia tehty",
    faqTitle: "Usein kysytyt kysymykset",
    faqSubtitle: "Kaikki, mitä sinun tarvitsee tietää hiusanalyysista.",
    faqs: [
      {
        q: "Onko hiusanalyysi oikeasti maksuton?",
        a: "Kyllä, täysin maksuton. Sinun tarvitsee vain antaa sähköpostiosoitteesi ja ladata kaksi kuvaa. Piilokuluja ei ole.",
      },
      {
        q: "Kuinka kauan se kestää?",
        a: "Koko prosessi vie alle 2 minuuttia – kuvien lataus, kysymykset ja analyysi mukaan lukien.",
      },
      {
        q: "Mitä kuvilleni tapahtuu?",
        a: "Tekoäly analysoi kuvasi, ja ne poistetaan automaattisesti, kun analyysi on valmis. Emme säilytä kuviasi. Lue lisää tietosuojaselosteestamme.",
      },
      {
        q: "Korvaako analyysi käynnin kampaajalla tai ihotautilääkärillä?",
        a: "Ei. Analyysi on suuntaa-antava ja tarjoaa yleisiä neuvoja. Jos vaivat jatkuvat, käänny aina ammattilaisen puoleen.",
      },
      {
        q: "Mitä tuotteita suositellaan?",
        a: "Ehdotamme analyysisi perusteella tuotteita Rootsin valikoimasta – luonnollista hiustenhoitoa ilman sulfaatteja, silikoneja ja parabeeneja, pohjoismaisilla ainesosilla.",
      },
    ],
    bottomTitle: "Haluatko ymmärtää hiuksiasi paremmin?",
    bottomBody: "Se vie alle 2 minuuttia eikä maksa mitään.",
    bottomCta: "Aloita maksuton hiusanalyysi",
  },
  kalkylatorShare: {
    metaTitle: "Tuottolaskuri",
    metaDescription: "Laske, paljonko seuramyynti Rootsin kanssa voisi tuottaa seurallenne.",
    legalNavAria: "Oikeudelliset asiat",
    privacy: "Tietosuojaseloste",
    contact: "Yhteystiedot",
    notFoundTitle: "Laskuria ei löytynyt",
    notFoundBody: "Linkki on virheellinen tai poistettu. Pyydä uusi linkki Roots-yhteyshenkilöltäsi.",
    readMore: "Lue lisää Rootsista",
    badge: "Tuottolaskuri: {name}",
    title: "Katso, paljonko {name} voi ansaita",
    body: "Vedä liukusäätimiä ja näe heti, paljonko myynti voisi tuottaa seurallenne. Säädä myyjien määrää ja sitä, kuinka paljon kukin myy.",
    leadTitle: "Haluatteko aloittaa?",
    leadBody: "Jättäkää sähköpostiosoitteenne, niin otamme yhteyttä. Ei sitoumuksia.",
    emailLabel: "Sähköposti *",
    emailPlaceholder: "nimi@seura.fi",
    nameLabel: "Nimi (valinnainen)",
    namePlaceholder: "Nimesi",
    messageLabel: "Viesti (valinnainen)",
    messagePlaceholder: "Kertokaa halutessanne vähän seurastanne",
    consentBefore: "Kyllä, saatte lähettää minulle sähköpostia Rootsista seuroille. Tietojen käsittelystä saat lisätietoja, kun avaat ",
    privacyLink: "tietosuojaselosteen",
    consentAfter: ".",
    submit: "Ottakaa minuun yhteyttä",
    submitting: "Lähetetään…",
    thanksTitle: "Kiitos!",
    thanksBody: "Otamme yhteyttä 1–2 arkipäivän kuluessa. Sillä välin voit jatkaa laskemista yllä.",
    errorInvalidEmail: "Anna kelvollinen sähköpostiosoite.",
    errorGeneric: "Jokin meni vikaan. Yritä uudelleen.",
  },
  notFound: {
    title: "Sivua ei löytynyt",
    description: "Etsimääsi sivua ei ole olemassa tai se on siirretty.",
    code: "404",
    heading: "Sivua ei löytynyt",
    body: "Etsimääsi sivua ei ole olemassa tai se on siirretty. Tarkista osoite tai palaa etusivulle.",
    homeCta: "Etusivulle",
    helpCta: "Hae apua",
  },
};
