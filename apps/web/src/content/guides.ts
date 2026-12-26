import type { Texts } from "@roots/contracts";
import type { Locale, SourceLocale } from "@/i18n/config";
import { withTranslations } from "@/i18n/translations";

export type GuideCategory = "forening" | "ingrediens" | "harvard" | "sport";

export type GuideSection = { heading?: string; paragraphs: string[] };
export type GuideFaq = { question: string; answer: string };
export type GuideCta = { href: string; label: string };

export type GuideCopy = {
  title: string;
  description: string;
  sections: GuideSection[];
  faqs?: GuideFaq[];
  cta?: GuideCta;
};

export type GuideDefinition = {
  slug: GuideSlug;
  publishedAt: string;
  updatedAt: string;
  category: GuideCategory;
  heroImage?: string;
  relatedSlugs?: string[];
};

/** Resolved guide for a single locale — what pages render. */
export type Guide = {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
  category: GuideCategory;
  heroImage?: string;
  sections: GuideSection[];
  faqs?: GuideFaq[];
  relatedSlugs?: string[];
  cta?: GuideCta;
};

const guideCategoriesSource: Record<
  SourceLocale,
  Record<GuideCategory, { label: string; description: string }>
> = {
  sv: {
    forening: {
      label: "Förening",
      description: "Så fungerar Roots för klubbar, lag och säljare.",
    },
    sport: {
      label: "Sport",
      description: "Guider riktade till fotbolls- och ishockeylag.",
    },
    ingrediens: {
      label: "Ingredienser",
      description: "Vad som finns i produkterna.",
    },
    harvard: {
      label: "Hårvård",
      description: "Rutiner och kunskap kring hår och hårbotten.",
    },
  },
  en: {
    forening: {
      label: "Club",
      description: "How Roots works for clubs, teams and sellers.",
    },
    sport: {
      label: "Sport",
      description: "Guides aimed at football and ice hockey teams.",
    },
    ingrediens: {
      label: "Ingredients",
      description: "What's in the products.",
    },
    harvard: {
      label: "Hair care",
      description: "Routines and practical guidance for hair and scalp.",
    },
  },
};
export type GuideCategoriesTexts = Texts<typeof guideCategoriesSource>;
export const guideCategories = withTranslations("guideCategories", guideCategoriesSource);

export function getGuideCategories(
  locale: Locale = "sv"
): Record<GuideCategory, { label: string; description: string }> {
  return guideCategories[locale];
}

/** Swedish default — prefer getGuideCategories(locale). */
export const GUIDE_CATEGORIES = getGuideCategories("sv");

const guideTextsSource = {
  "foreningsforsaljning": {
    sv: {
      title: "Föreningsförsäljning med premiumprodukter för vardagen",
      description:
        "Föreningsförsäljning har länge hjälpt svenska föreningar att förverkliga sina mål. Roots bygger vidare på den traditionen med hår- och kroppsvård och enkel digital försäljning.",
      sections: [
        {
          heading: "Föreningsförsäljning i korthet",
          paragraphs: [
            "Föreningsförsäljning är när en klubb, ett lag eller en klass säljer produkter för att finansiera exempelvis cupresor, material eller gemensamma aktiviteter. Medlemmar och föräldrar hjälps åt, och försäljningen skapar både intäkter och engagemang.",
            "Genom åren har etablerade aktörer inom bland annat kakor, kläder, godis och lotter byggt upp en stark tradition. Deras arbete har gjort föreningsförsäljning till ett välkänt och uppskattat sätt att stötta föreningslivet.",
            "Med Roots vill vi bidra till att utveckla den marknaden vidare. Vårt bidrag är premiumprodukter inom hår- och kroppsvård – produkter som används i vardagen, tar slut och behöver köpas igen.",
          ],
        },
        {
          heading: "Varför hår- och kroppsvård passar föreningar",
          paragraphs: [
            "Schampo, conditioner och body wash finns redan på många människors inköpslista. När föreningen erbjuder [Roots Schampoo](/produkter/shampoo), [Roots Conditioner](/produkter/conditioner) och [Roots Body Wash](/produkter/body-wash) får kunden möjlighet att kombinera ett vardagsinköp med ett stöd till föreningslivet.",
            "Bakom produkterna finns lång erfarenhet och kunskap inom hår- och hudvård. För oss handlar premium om genomtänkta produkter som kunden uppskattar och gärna väljer igen.",
            "Just återköpet är en viktig del av Roots. När produkterna blir en del av kundens vardag kan samma kunder handla igen nästa gång ni säljer. Det skapar möjlighet till en relation som håller över tid.",
          ],
        },
        {
          heading: "Hur Roots gör försäljningen enkel",
          paragraphs: [
            "Enkelhet är ett ledord för Roots. Vi vill vara den hjälpande handen som gör det lätt att komma igång och smidigt att genomföra försäljningen.",
            "Varje säljare får en personlig shop och QR-kod som kan delas med familj, vänner och andra som vill stötta. Kunden beställer och betalar online. Produkterna levereras samlat till föreningen, laget eller klassen. Hemleverans kan erbjudas som tillval i kassan.",
            "Föreningen följer försäljningen i portalen och får 35 procent av försäljningsvärdet under den gemensamma säljperioden. Digital beställning och betalning minskar administrationen och gör det enkelt att följa hur försäljningen går.",
            "Läs mer i [Så här går det till](/sa-har-gar-det-till).",
          ],
        },
        {
          heading: "Vad ni behöver tänka på innan ni startar",
          paragraphs: [
            "Börja med ett gemensamt mål. En cupresa, nytt material eller en aktivitet som alla ser fram emot gör det lättare att skapa engagemang.",
            "Välj ett erbjudande som passar er förening och ge säljarna en enkel beskrivning av produkterna, sin personliga länk och ett tydligt mål att arbeta mot. Berätta också hur mycket försäljningen ger till föreningen och vad pengarna ska användas till.",
            "Vill ni se hur Roots skulle kunna fungera hos er? Boka en genomgång via [kontaktformuläret](/kontakt?intent=demo).",
          ],
        },
        {
          heading: "Ett köp i vardagen – ett stöd som kan fortsätta",
          paragraphs: [
            "En lyckad försäljning behöver fungera mellan skola, jobb och träning. Med den personliga shoppen finns erbjudandet nära till hands när säljaren träffar någon, skickar ett meddelande eller delar en länk.",
            "Den personliga kontakten är fortfarande viktig. Det är engagemanget för laget, klassen eller föreningen som för försäljningen framåt. Roots gör det enkelt att omsätta det engagemanget i ett köp – och ger kunden anledning att komma tillbaka när produkterna tar slut.",
            "Det är så vi vill bidra till föreningsförsäljningens nästa kapitel: med premium för vardagen, enkel hantering och möjlighet till ett långsiktigt stöd för föreningslivet.",
          ],
        },
      ],
      faqs: [
        {
          question: "Är föreningsförsäljning samma sak som MLM?",
          answer:
            "Nej. Roots är föreningsförsäljning via klubbens egna säljare och shoppar — inte ett nätverksförsäljningssystem. Intäkten går till föreningen enligt den avtalade modellen.",
        },
        {
          question: "Behöver vi lagra produkter själva?",
          answer:
            "Nej. Beställningar hanteras digitalt och levereras samlat till föreningen, laget eller klassen. Hemleverans kan erbjudas som tillval. Ni behöver inte ha lager i klubbstugan.",
        },
        {
          question: "Passar det bara idrott?",
          answer:
            "Nej. Modellen fungerar för idrottslag, kulturföreningar och andra ideella verksamheter som vill samla in pengar på ett mer modernt sätt.",
        },
      ],
      cta: { href: "/sa-har-gar-det-till", label: "Så här går det till" },
    },
    en: {
      title: "Club fundraising with premium products for everyday life",
      description:
        "Club fundraising has long helped Swedish clubs reach their goals. Roots builds on that tradition with hair and body care and simple digital selling.",
      sections: [
        {
          heading: "Club fundraising in brief",
          paragraphs: [
            "Club fundraising is when a club, team or class sells products to fund things like tournament trips, equipment or shared activities. Members and parents pitch in together, and the sale creates both income and engagement.",
            "Over the years, established companies selling cakes, clothing, sweets and raffle tickets, among other things, have built a strong tradition. Their work has made club fundraising a well-known and appreciated way to support club life.",
            "With Roots we want to help develop that market further. Our contribution is premium hair and body care – products that are used every day, run out and need to be bought again.",
          ],
        },
        {
          heading: "Why hair and body care suits clubs",
          paragraphs: [
            "Shampoo, conditioner and body wash are already on many people's shopping lists. When the club offers [Roots Schampoo](/produkter/shampoo), [Roots Conditioner](/produkter/conditioner) and [Roots Body Wash](/produkter/body-wash), the customer can combine an everyday purchase with support for club life.",
            "Behind the products lies long experience and knowledge of hair and skin care. To us, premium means well-thought-out products that customers appreciate and happily choose again.",
            "Repeat purchases are an important part of Roots. When the products become part of the customer's everyday life, the same customers can buy again the next time you sell. That creates the chance of a relationship that lasts.",
          ],
        },
        {
          heading: "How Roots makes selling simple",
          paragraphs: [
            "Simplicity is a guiding principle for Roots. We want to be the helping hand that makes it easy to get started and smooth to run the sale.",
            "Every seller gets a personal shop and QR code to share with family, friends and others who want to help. The customer orders and pays online. The products are delivered together to the club, team or class. Home delivery may be offered as an option at checkout.",
            "The club follows the sale in the portal and receives 35% of the sales value during the shared sales period. Digital ordering and payment reduce admin and make it easy to see how the sale is going.",
            "Read more in [How it works](/sa-har-gar-det-till).",
          ],
        },
        {
          heading: "What to think about before you start",
          paragraphs: [
            "Start with a shared goal. A tournament trip, new equipment or an activity everyone is looking forward to makes it easier to build engagement.",
            "Choose an offer that suits your club and give sellers a simple description of the products, their personal link and a clear goal to work towards. Also tell them how much the sale gives the club and what the money will be used for.",
            "Want to see how Roots could work for you? Book a walkthrough via the [contact form](/kontakt?intent=demo).",
          ],
        },
        {
          heading: "An everyday purchase – support that can continue",
          paragraphs: [
            "A successful sale has to work between school, work and training. With the personal shop, the offer is close at hand when the seller meets someone, sends a message or shares a link.",
            "Personal contact still matters. It is the commitment to the team, class or club that drives the sale forward. Roots makes it easy to turn that commitment into a purchase – and gives the customer a reason to come back when the products run out.",
            "That is how we want to contribute to the next chapter of club fundraising: with premium for everyday life, simple handling and the chance of long-term support for club life.",
          ],
        },
      ],
      faqs: [
        {
          question: "Is club fundraising the same as MLM?",
          answer:
            "No. Roots is club fundraising through the club's own sellers and shops — not a network marketing system. Revenue goes to the club according to the agreed model.",
        },
        {
          question: "Do we need to store products ourselves?",
          answer:
            "No. Orders are handled digitally and delivered together to the club, team or class. Home delivery may be offered as an option. You do not need stock in the clubhouse.",
        },
        {
          question: "Does it only suit sports?",
          answer:
            "No. The model works for sports teams, cultural clubs and other non-profits that want to raise money in a more modern way.",
        },
      ],
      cta: { href: "/sa-har-gar-det-till", label: "How it works" },
    },
  },
  "sa-fungerar-roots": {
    sv: {
      title: "Så fungerar Roots: från anmälan till utbetalning",
      description:
        "Fyra steg från anslutning till utbetalning. Se vem som gör vad i föreningen, laget och shoppen, och hur ni kan ha säljare igång samma vecka.",
      sections: [
        {
          heading: "Översikt: fyra nivåer",
          paragraphs: [
            "Roots är uppbyggt så att ansvar och synlighet matchar hur föreningar faktiskt fungerar. Högst upp finns föreningen. Under den finns lag eller grupper. Sedan kommer säljarna — ofta spelare eller föräldrar — och sist den personliga shoppen där köpet sker.",
            "Ni behöver inte förstå hela plattformen på dag ett. Börja med att ansluta föreningen, bjud in lagledare och låt säljarna dela sin länk. Resten syns i portalen.",
          ],
        },
        {
          heading: "1. Föreningen ansluter",
          paragraphs: [
            "En ansvarig i klubben registrerar föreningen och får tillgång till portalen. Där sätts grundläggande uppgifter, lagstruktur och mål. Ingen startavgift krävs för att komma igång — ni aktiverar försäljningen när ni är redo.",
            "Vill ni hellre få en genomgång först? [Boka en demo via kontaktformuläret](/kontakt?intent=demo) så visar vi flödet live.",
          ],
        },
        {
          heading: "2. Lag och ledare",
          paragraphs: [
            "Inom föreningen skapas lag eller grupper. Lagledare kan följa försäljning, stötta säljare och se hur ni ligger mot målet. Det gör att en stor klubb kan hålla ordning utan att allt landar på en enda person.",
            "En bra lagledare behöver inte göra allt själv. Uppgiften är snarare att skapa en enkel start, svara på de vanligaste frågorna och se till att alla vet var de hittar sin länk. Då behåller varje säljare friheten att bidra i sin egen takt.",
          ],
        },
        {
          heading: "3. Säljaren får sin shop",
          paragraphs: [
            "Varje säljare får en personlig shopsida med länk och QR-kod. Därifrån kan vänner, familj och kollegor beställa [produkterna](/produkter) — schampo, balsam, body wash eller Premiumpaket. Kunden betalar med kort i shoppen, så säljaren behöver inte ta emot några pengar.",
            "Tips för hur man delar shoppen finns i guiden [Tips till säljare](/guider/tips-till-saljare) och mer om QR i [Personlig shop](/guider/personlig-shop).",
          ],
        },
        {
          heading: "4. Order, leverans och intäkt",
          paragraphs: [
            "Kunden betalar online. Produkterna levereras samlat till föreningen eller laget när försäljningen är slut, och hemleverans kan erbjudas som tillval. Föreningens andel räknas enligt den fasta 35 %-modellen — mer om det i [Hur mycket tjänar föreningen?](/guider/hur-mycket-tjanar-foreningen). Ni följer läget i portalen och får utbetalning enligt överenskommelse.",
            "Vill ni se kalkylen live? Gå till [Så fungerar det](/sa-fungerar-det) och testa räknesnurran.",
          ],
        },
        {
          heading: "Ett flöde som är lätt att äga tillsammans",
          paragraphs: [
            "Det bästa upplägget är ofta det som fördelar små uppgifter tydligt. Föreningsansvarig sätter ramarna, ledaren samlar laget och varje säljare delar sin egen shop. Ingen behöver bli butikschef, och ingen behöver gissa vart en order hör hemma.",
            "Inför starten kan ni bestämma kampanjens mål, period och hur ni berättar om den. Följ sedan resultatet med lugn och fokus på gemensam rörelse framåt. [Så här går det till](/sa-har-gar-det-till) beskriver modellen på övergripande nivå, medan [tips till säljare](/guider/tips-till-saljare) hjälper varje person med nästa lilla steg.",
          ],
        },
      ],
      faqs: [
        {
          question: "Hur lång tid tar det att komma igång?",
          answer:
            "Själva registreringen tar några minuter. De flesta klubbar har säljare igång samma vecka när lagledare och länkar är på plats.",
        },
        {
          question: "Behöver varje säljare ett lager?",
          answer:
            "Nej. Shoppen är digital. Kunden beställer och betalar där, och produkterna kommer samlat till föreningen eller laget när försäljningen är slut. Då lämnar säljaren dem till sina kunder.",
        },
      ],
      cta: { href: "/sa-fungerar-det", label: "Se så fungerar det" },
    },
    en: {
      title: "How Roots works: from sign-up to payout",
      description:
        "Four steps from joining to payout. See who does what in the club, the team and the shop, and how you can have sellers up and running the same week.",
      sections: [
        {
          heading: "Overview: four levels",
          paragraphs: [
            "Roots is structured so that responsibility and visibility match how clubs actually work. At the top is the club. Under that are teams or groups. Then come the sellers — often players or parents — and finally the personal shop where the purchase happens.",
            "You do not need to understand the whole platform on day one. Start by getting the club signed up, invite team leaders and let sellers share their link. The rest shows up in the portal.",
          ],
        },
        {
          heading: "1. The club joins",
          paragraphs: [
            "Someone responsible in the club registers the club and gets access to the portal. There you set basic details, team structure and goals. No start-up fee is required to get going — you activate sales when you are ready.",
            "Prefer a walkthrough first? [Book a demo](/kontakt?intent=demo) and we’ll show you the flow live.",
          ],
        },
        {
          heading: "2. Teams and leaders",
          paragraphs: [
            "Within the club you create teams or groups. Team leaders can follow sales, support sellers and see how you are tracking against the goal. That lets a larger club stay organised without everything landing on one person.",
            "A good team leader does not need to do everything themselves. The role is rather to create a simple start, answer the most common questions and make sure everyone knows where to find their link. Then each seller keeps the freedom to contribute at their own pace.",
          ],
        },
        {
          heading: "3. The seller gets their shop",
          paragraphs: [
            "Each seller gets a personal shop page with a link and QR code. From there friends, family and colleagues can order the [products](/produkter) — shampoo, conditioner, body wash or the Premium pack. The customer pays by card in the shop, so the seller never needs to take any money.",
            "Tips for sharing the shop are in the guide [Tips for sellers](/guider/tips-till-saljare) and more on QR in [Personal shop](/guider/personlig-shop).",
          ],
        },
        {
          heading: "4. Order, delivery and revenue",
          paragraphs: [
            "The customer pays online. The products are delivered together to the club or team when the sale has ended, and home delivery may be offered as an option. The club's share is calculated according to the fixed 35% model — more on that in [How much does the club earn?](/guider/hur-mycket-tjanar-foreningen). You follow progress in the portal and receive payout according to agreement.",
            "Want to see the numbers live? Go to [How it works](/sa-fungerar-det) and try the calculator.",
          ],
        },
        {
          heading: "A flow that is easy to own together",
          paragraphs: [
            "The best setup often distributes small tasks clearly. The club admin sets the framework, the leader gathers the team and each seller shares their own shop. Nobody needs to become a shop manager, and nobody needs to guess where an order belongs.",
            "Before kick-off you can decide the campaign goal, period and how you talk about it. Then follow the result calmly with a focus on shared progress. [How it works](/sa-har-gar-det-till) describes the model at a high level, while [tips for sellers](/guider/tips-till-saljare) helps each person with the next small step.",
          ],
        },
      ],
      faqs: [
        {
          question: "How long does it take to get started?",
          answer:
            "Registration itself takes a few minutes. Most clubs have sellers up and running the same week once team leaders and links are in place.",
        },
        {
          question: "Does every seller need inventory?",
          answer:
            "No. The shop is digital. The customer orders and pays there, and the products arrive together at the club or team when the sale has ended. The seller then hands them to their customers.",
        },
      ],
      cta: { href: "/sa-fungerar-det", label: "See how it works" },
    },
  },
  "hur-mycket-tjanar-foreningen": {
    sv: {
      title: "Hur mycket tjänar föreningen? 35 % med räkneexempel",
      description:
        "Föreningen, laget eller klassen behåller 35 %. Med 20 säljare som säljer för cirka 2 400 kr var blir det 16 800 kr. Så sätter ni ett mål som håller.",
      sections: [
        {
          heading: "Den fasta modellen: 35 %",
          paragraphs: [
            "Hos Roots är föreningens marginal en fast affärsterm: **föreningen, laget eller klassen behåller 35 % av försäljningen**. Det är samma siffra i kalkylatorn, i portalen och i kommunikationen utåt — så att lagledare och säljare pratar samma språk.",
            "Ni behöver inte förhandla fram en egen procentsats för att förstå erbjudandet. Fokusera i stället på antal aktiva säljare och hur mycket varje säljare i snitt omsätter under kampanjen.",
          ],
        },
        {
          heading: "Räkneexempel",
          paragraphs: [
            "Exempel 1: En förening, ett lag eller en klass med 20 säljare där varje säljare i snitt säljer för cirka 2 400 kr (6 Premiumpaket). Bruttoförsäljning: 48 000 kr. Andel (35 %): 16 800 kr.",
            "Exempel 2: 300 medlemmar som säljer, cirka 2 400 kr per säljare. Brutto: 720 000 kr. Andel: 252 000 kr.",
            "Exempel 3: 25 säljare × cirka 2 400 kr (6 Premiumpaket) = 60 000 kr brutto → 21 000 kr till föreningen, laget eller klassen. Siffrorna är illustrationer; er faktiska försäljning beror på engagemang, timing och hur enkelt det är att dela shoppen.",
          ],
        },
        {
          heading: "Vad påverkar resultatet mest?",
          paragraphs: [
            "Tre saker: hur många som faktiskt delar sin länk, hur tydligt målet är (t.ex. ”cupresa i påsk”) och om produkten känns relevant. Premiumvård som [Premiumpaket](/produkter/paket) är lättare att tipsa om än engångsvaror — särskilt till vuxna i nätverket.",
            "Använd gärna räknesnurran på [Så fungerar det](/sa-fungerar-det) för att testa egna antaganden innan ni sätter mål internt.",
          ],
        },
        {
          heading: "Transparens bygger förtroende",
          paragraphs: [
            "Berätta öppet för medlemmar och föräldrar hur 35 %-modellen fungerar. När alla förstår att köpet både ger en bra produkt och stödjer laget blir samtalet enklare — och säljarna mer trygga.",
            "Mer om helheten finns i [Så här går det till](/sa-har-gar-det-till). Vill ni gå igenom siffrorna tillsammans? [Boka en demo](/kontakt?intent=demo).",
          ],
        },
        {
          heading: "Planera med ett mål som laget tror på",
          paragraphs: [
            "Ett rimligt mål gör kampanjen lättare att samlas kring. Börja med vad pengarna ska möjliggöra, räkna baklänges med 35 %-modellen och dela upp målet i hanterbara delar. Då blir det tydligt att även en enskild delning eller order faktiskt bidrar.",
            "Låt ändå prognosen vara just en prognos. Försäljning varierar mellan säsonger och nätverk, och det är bättre att följa utvecklingen öppet än att lova ett visst belopp. Använd [Så fungerar det](/sa-fungerar-det) för att prova era egna förutsättningar och se aktuellt pris på produktsidan när ni planerar kommunikationen.",
          ],
        },
      ],
      faqs: [
        {
          question: "Är 35 % på bruttoförsäljningen?",
          answer:
            "Ja. Föreningens andel beräknas som 35 % av försäljningen enligt den låsta marginalmodellen i Roots kalkylator och avräkning.",
        },
        {
          question: "Kan vi ändra procenten?",
          answer:
            "I det publika erbjudandet och kalkylatorn är 35 % låst så att alla ser samma modell. Kontakta oss om ni har frågor kring er förenings avräkning.",
        },
        {
          question: "När får vi pengarna?",
          answer:
            "Utbetalning sker enligt överenskommen avräkning när kampanj eller period avslutas. Detaljerna syns i portalen för föreningsansvariga.",
        },
      ],
      cta: { href: "/sa-fungerar-det", label: "Testa räknesnurran" },
    },
    en: {
      title: "How much does the club earn? 35% with worked examples",
      description:
        "The club, team or class keeps 35%. With 20 sellers selling about SEK 2,400 each, that comes to SEK 16,800. Here is how to set a goal that holds up.",
      sections: [
        {
          heading: "The fixed model: 35%",
          paragraphs: [
            "At Roots the club's margin is a fixed business term: **the club, team or class keeps 35% of sales**. It is the same figure in the calculator, the portal and all external messaging — so team leaders and sellers stay aligned.",
            "You do not need to negotiate your own percentage to understand the offer. Focus instead on how many active sellers you have and how much each seller turns over on average during the campaign.",
          ],
        },
        {
          heading: "Worked examples",
          paragraphs: [
            "Example 1: A club, team or class with 20 sellers where each seller averages about SEK 2,400 (6 Premium packs). Gross sales: SEK 48,000. Share (35%): SEK 16,800.",
            "Example 2: 300 members who sell, about SEK 2,400 per seller. Gross: SEK 720,000. Share: SEK 252,000.",
            "Example 3: 25 sellers × about SEK 2,400 (6 Premium packs) = SEK 60,000 gross → SEK 21,000 to the club, team or class. The figures are illustrations; your actual sales depend on engagement, timing and how easy it is to share the shop.",
          ],
        },
        {
          heading: "What affects the result most?",
          paragraphs: [
            "Three things: how many people actually share their link, how clear the goal is (e.g. “tournament trip at Easter”) and whether the product feels relevant. Premium care like the [Premium pack](/produkter/paket) is easier to recommend than one-off goods — especially to adults in the network.",
            "You can use the calculator on [How it works](/sa-fungerar-det) to test your own assumptions before you set goals internally.",
          ],
        },
        {
          heading: "Transparency builds trust",
          paragraphs: [
            "Tell members and parents openly how the 35% model works. When everyone understands that a purchase both delivers a good product and supports the team, the conversation gets easier — and sellers feel more confident.",
            "For the full picture, see [How it works](/sa-har-gar-det-till). Want to go through the numbers together? [Book a demo](/kontakt?intent=demo).",
          ],
        },
        {
          heading: "Plan with a goal the team believes in",
          paragraphs: [
            "A reasonable goal makes the campaign easier to rally around. Start with what the money should enable, work backwards with the 35% model and break the goal into manageable parts. Then it becomes clear that even a single share or order actually contributes.",
            "Still treat the forecast as a forecast. Sales vary between seasons and networks, and it is better to follow progress openly than to promise a specific amount. Use [How it works](/sa-fungerar-det) to try your own conditions and check current prices on the product page when you plan your messages.",
          ],
        },
      ],
      faqs: [
        {
          question: "Is the 35% calculated on gross sales?",
          answer:
            "Yes. The club's share is calculated as 35% of sales according to the fixed margin model in Roots' calculator and settlement.",
        },
        {
          question: "Can we change the percentage?",
          answer:
            "In the public offer and calculator, 35% is fixed so everyone sees the same model. Contact us if you have questions about your club's settlement.",
        },
        {
          question: "When do we get the money?",
          answer:
            "Payout happens according to agreed settlement when the campaign or period ends. Details appear in the portal for club admins.",
        },
      ],
      cta: { href: "/sa-fungerar-det", label: "Try the calculator" },
    },
  },
  "personlig-shop": {
    sv: {
      title: "Personlig shop och QR: sälj med länk i stället för listor",
      description:
        "Varje säljare får en egen länk och QR-kod. Kunden betalar med kort i shoppen. Se var QR-koden gör mest nytta och hur du delar utan att tjata.",
      sections: [
        {
          heading: "En shop per säljare",
          paragraphs: [
            "När du är säljare i en Roots-ansluten förening får du en personlig shopsida. Den är knuten till dig och ditt lag, så att köp som sker via din länk räknas till rätt ställe i portalen.",
            "Kunden behöver inte skapa konto hos föreningen för att handla. De öppnar länken, väljer produkter och betalar — ungefär som i vilken modern webbshop som helst.",
          ],
        },
        {
          heading: "Länk och QR-kod",
          paragraphs: [
            "I portalen kan du kopiera din shop-länk eller visa en QR-kod. QR fungerar bra i omklädningsrum, på anslagstavlan, i matchprogram eller när någon vill scanna direkt från din telefon.",
            "Länken passar SMS, Messenger, Instagram-stories och mail till släkten. Många kombinerar båda: QR lokalt, länk digitalt.",
          ],
        },
        {
          heading: "Vad kunden ser",
          paragraphs: [
            "I shoppen finns Roots sortiment — bland annat [schampo](/produkter/shampoo), [balsam](/produkter/conditioner), [body wash](/produkter/body-wash) och [Premiumpaket](/produkter/paket). Aktuella priser syns alltid på produktsidorna och i shoppen.",
            "Kunden får en tydlig checkout och betalar med kort. Produkterna kommer samlat till laget när försäljningen är slut, och då lämnar du dem till dina kunder. Hemleverans kan erbjudas som tillval. Du som säljare behöver inte ta emot pengar.",
          ],
        },
        {
          heading: "Bra vanor för delning",
          paragraphs: [
            "Uppdatera gärna profilbilden och en kort text om lagets mål. Dela när det finns en anledning — inför cup, säsongsstart eller ”sista chansen den här veckan”. Undvik att spamma samma grupp varje dag; några genomtänkta påminnelser räcker längre.",
            "Fler praktiska tips finns i [Tips till säljare](/guider/tips-till-saljare). Övergripande flöde: [Så fungerar Roots](/guider/sa-fungerar-roots).",
          ],
        },
        {
          heading: "Gör det enkelt för den som vill stötta",
          paragraphs: [
            "En bra shopsida ska svara på de frågor kunden annars hade ställt i en chatt: vad produkterna är, varför laget samlar in pengar och hur köpet går till. Därför är det klokt att dela länken tillsammans med en kort, personlig rad om ert mål.",
            "Tänk på QR-koden som en genväg, inte som hela budskapet. Vid en match eller ett klubbarrangemang kan en skylt med QR fungera utmärkt när någon samtidigt berättar om laget. Digitalt passar länken bättre. Se [tips till säljare](/guider/tips-till-saljare) för formuleringar som känns respektfulla.",
            "Håll gärna informationen uppdaterad under kampanjen. Om lagets mål ändras eller en aktivitet närmar sig kan en kort ny förklaring ge länken ny relevans, utan att du behöver skicka samma budskap om och om igen.",
          ],
        },
      ],
      faqs: [
        {
          question: "Kan flera i samma familj ha egen shop?",
          answer:
            "Ja, varje säljare har sin egen länk. Det gör det enkelt att följa vem som bidragit — utan att blanda ihop ordrar.",
        },
        {
          question: "Fungerar QR utan app?",
          answer:
            "Ja. Mobilkameran öppnar länken direkt i webbläsaren. Kunden behöver inte ladda ner något extra.",
        },
      ],
      cta: { href: "/hjalp", label: "Hjälp för säljare" },
    },
    en: {
      title: "Personal shop and QR: sell with a link instead of lists",
      description:
        "Every seller gets their own link and QR code. The customer pays by card in the shop. See where QR works best and how to share without nagging.",
      sections: [
        {
          heading: "One shop per seller",
          paragraphs: [
            "When you are a seller in a Roots-connected club you get a personal shop page. It is tied to you and your team, so purchases via your link are counted in the right place in the portal.",
            "The customer does not need to create an account with the club to shop. They open the link, choose products and pay — much like any modern web shop.",
          ],
        },
        {
          heading: "Link and QR code",
          paragraphs: [
            "In the portal you can copy your shop link or show a QR code. QR works well in the changing room, on the noticeboard, in the match programme or when someone wants to scan straight from your phone.",
            "The link suits SMS, Messenger, Instagram Stories and email to relatives. Many combine both: QR locally, link digitally.",
          ],
        },
        {
          heading: "What the customer sees",
          paragraphs: [
            "The shop carries the Roots range — including [shampoo](/produkter/shampoo), [conditioner](/produkter/conditioner), [body wash](/produkter/body-wash) and the [Premium pack](/produkter/paket). Current prices always appear on the product pages and in the shop.",
            "The customer gets a clear checkout and pays by card. The products arrive together at the team when the sale has ended, and you then hand them to your customers. Home delivery may be offered as an option. As a seller you do not need to take any money.",
          ],
        },
        {
          heading: "Good habits for sharing",
          paragraphs: [
            "Consider updating the profile image and a short note about the team's goal. Share when there is a reason — before a tournament, season start or “last chance this week”. Avoid spamming the same group every day; a few thoughtful reminders go further.",
            "More practical tips are in [Tips for sellers](/guider/tips-till-saljare). Overall flow: [How Roots works](/guider/sa-fungerar-roots).",
          ],
        },
        {
          heading: "Make it easy for people who want to support",
          paragraphs: [
            "A good shop page should answer the questions the customer would otherwise have asked in a chat: what the products are, why the team is fundraising and how the purchase works. That is why it is smart to share the link together with a short, personal line about your goal.",
            "Think of the QR code as a shortcut, not the whole message. At a match or club event a sign with QR works well when someone also talks about the team. Digitally the link fits better. See [tips for sellers](/guider/tips-till-saljare) for wording that feels respectful.",
            "Keep the information updated during the campaign. If the team's goal changes or an activity is approaching, a short new explanation can give the link fresh relevance — without you sending the same message over and over.",
          ],
        },
      ],
      faqs: [
        {
          question: "Can several people in the same family have their own shop?",
          answer:
            "Yes, each seller has their own link. That makes it easy to see who contributed — without mixing up orders.",
        },
        {
          question: "Does QR work without an app?",
          answer:
            "Yes. The phone camera opens the link straight in the browser. The customer does not need to download anything extra.",
        },
      ],
      cta: { href: "/hjalp", label: "Help for sellers" },
    },
  },
  "tips-till-saljare": {
    sv: {
      title: "Säljtips för unga och föräldrar: sälj utan att tjata",
      description:
        "Få ett färdigt meddelande att skicka, välj rätt kanal och undvik de vanligaste misstagen. Så säljer du för laget utan press och pinsamma pitchar.",
      sections: [
        {
          heading: "Sälj med syfte, inte skuld",
          paragraphs: [
            "Det starkaste argumentet är lagets mål. ”Vi samlar till cupresan” eller ”Vi vill sänka träningsavgiften” är tydligare än ”Köp av mig”. När mottagaren förstår *varför* blir det lättare att säga ja — eller nej utan dåligt samvete.",
            "Roots är premiumvård, inte en tiggarrunda. Du erbjuder en produkt många redan behöver, och en del av köpet går till föreningen.",
          ],
        },
        {
          heading: "En mening som funkar",
          paragraphs: [
            "Håll det kort: vem du är, vad laget samlar till, vad produkten är, och länken. Exempel: ”Hej! Jag säljer Roots hårvård till lagets cupresa — sulfatsnålt schampo och balsam. Här är min shop om du vill kika.”",
            "Lägg gärna till att aktuellt pris syns i shoppen och på [produktsidorna](/produkter). Det sparar frågor.",
          ],
        },
        {
          heading: "Välj rätt kanal",
          paragraphs: [
            "Föräldrar: klassföräldragruppen, jobbet, grannarna. Ungdomar: story, gruppchatt, QR i klubbhuset. Undvik att posta samma text i tio trådar samma kväll — det slår tillbaka.",
            "Personlig shop och QR förklaras i [Personlig shop](/guider/personlig-shop).",
          ],
        },
        {
          heading: "Vanliga misstag",
          paragraphs: [
            "Att lova medicinska effekter. Roots är kosmetisk hår- och kroppsvård — prata om känsla, doft, rutin och formulering, inte om att ”bota” något.",
            "Att skämmas för priset. Premium är en del av erbjudandet. Pekar någon på priset: hänvisa till innehållet, till [SyriCalm®](/guider/syricalm) och till att föreningen får 35 %.",
            "Att glömma uppföljning. En vänlig påminnelse efter en vecka räcker ofta. Tacka alltid den som köpt — det bygger nästa säsong.",
          ],
        },
        {
          heading: "För lagledare",
          paragraphs: [
            "Sätt ett gemensamt mål, dela en gemensam pitch och fira milstolpar. Gör det socialt utan att peka ut den som sålt minst. Mer om flödet: [Så fungerar Roots](/guider/sa-fungerar-roots) och [Så här går det till](/sa-har-gar-det-till).",
            "Gör informationen lätt att hitta även efter uppstarten. En fast post i lagets grupp med mål, tidsperiod och länk till hjälp minskar onödiga följdfrågor. Det ger också nya familjer en trygg väg in utan att någon behöver känna sig sen eller utpekad.",
          ],
        },
        {
          heading: "Bygg förtroende i varje kontakt",
          paragraphs: [
            "Den bästa försäljningen börjar ofta med att lyssna. Fråga om personen redan använder hårvård de trivs med, berätta kort om lagets mål och lämna länken utan krav. Då blir Roots ett erbjudande som mottagaren kan titta på i egen takt, snarare än ett samtal som behöver avslutas med ett ja.",
            "Var också noga med det du inte vet. Du behöver inte svara på frågor om exakta ingredienser, leverans eller aktuellt pris på rak arm; hänvisa till [produktsidorna](/produkter) och din shop. Det skapar en trygg, proffsig upplevelse för både dig, kunden och föreningen.",
          ],
        },
      ],
      faqs: [
        {
          question: "Vad säger jag om någon frågar om pris?",
          answer:
            "Hänvisa till shoppen eller produktsidan — där syns alltid aktuellt pris. Du behöver inte memorera siffror.",
        },
        {
          question: "Hur ofta får jag påminna?",
          answer:
            "Hellre få, tydliga tillfällen (kickoff, mitt i kampanjen, sista dagarna) än dagliga påminnelser i samma chatt.",
        },
        {
          question: "Kan jag sälja till personer utanför föreningen?",
          answer:
            "Ja. Din shop är öppen för alla som får länken — vänner, släkt, kollegor och grannar.",
        },
      ],
      cta: { href: "/kontakt?intent=demo", label: "Fråga oss om er kampanj" },
    },
    en: {
      title: "Sales tips for young people and parents: sell without nagging",
      description:
        "Get a ready-made message to send, pick the right channel and avoid the most common mistakes. How to sell for the team without pressure or awkward pitches.",
      sections: [
        {
          heading: "Sell with purpose, not guilt",
          paragraphs: [
            "The strongest argument is the team's goal. “We're raising money for the tournament trip” or “We want to lower the training fee” is clearer than “Buy from me”. When the recipient understands *why*, it is easier to say yes — or no without feeling bad.",
            "Roots is premium care, not going round with a begging bowl. You offer a product many people already need, and part of the purchase goes to the club.",
          ],
        },
        {
          heading: "One sentence that works",
          paragraphs: [
            "Keep it short: who you are, what the team is raising money for, what the product is, and the link. Example: “Hi! I'm selling Roots hair care for the team's tournament trip — low-sulphate shampoo and conditioner. Here's my shop if you want to take a look.”",
            "You can add that current prices appear in the shop and on the [product pages](/produkter). That saves questions.",
          ],
        },
        {
          heading: "Choose the right channel",
          paragraphs: [
            "Parents: the class parents' group, work, neighbours. Young people: Stories, group chat, QR in the clubhouse. Avoid posting the same text in ten threads the same evening — it backfires.",
            "Personal shop and QR are explained in [Personal shop](/guider/personlig-shop).",
          ],
        },
        {
          heading: "Common mistakes",
          paragraphs: [
            "Promising medical effects. Roots is cosmetic hair and body care — talk about feel, scent, routine and formula, not about “curing” anything.",
            "Being embarrassed about the price. Premium is part of the offer. If someone points at the price: refer to the contents, to [SyriCalm®](/guider/syricalm) and to the fact that the club gets 35%.",
            "Forgetting follow-up. A friendly reminder after a week is often enough. Always thank anyone who bought — that builds next season.",
          ],
        },
        {
          heading: "For team leaders",
          paragraphs: [
            "Set a shared goal, share a common pitch and celebrate milestones. Make it social without calling out whoever sold the least. More about the flow: [How Roots works](/guider/sa-fungerar-roots) and [How it works](/sa-har-gar-det-till).",
            "Make the information easy to find even after kick-off. A pinned post in the team's group with goal, time period and a link to help reduces unnecessary follow-up questions. It also gives new families a comfortable way in without anyone feeling late or singled out.",
          ],
        },
        {
          heading: "Build trust in every contact",
          paragraphs: [
            "The best selling often starts with listening. Ask whether the person already uses hair care they like, briefly explain the team's goal and leave the link without pressure. Then Roots becomes an offer the recipient can look at at their own pace, rather than a conversation that needs to end with a yes.",
            "Also be careful about what you do not know. You do not need to answer questions about exact ingredients, delivery or current price off the cuff; point to the [product pages](/produkter) and your shop. That creates a calm, professional experience for you, the customer and the club.",
          ],
        },
      ],
      faqs: [
        {
          question: "What do I say if someone asks about price?",
          answer:
            "Point to the shop or product page — current price always shows there. You do not need to memorise figures.",
        },
        {
          question: "How often may I remind people?",
          answer:
            "Prefer a few clear moments (kick-off, mid-campaign, final days) over daily reminders in the same chat.",
        },
        {
          question: "Can I sell to people outside the club?",
          answer:
            "Yes. Your shop is open to anyone who gets the link — friends, family, colleagues and neighbours.",
        },
      ],
      cta: { href: "/kontakt?intent=demo", label: "Ask us about your campaign" },
    },
  },
  "for-fotbollslag": {
    sv: {
      title: "Fotbollslag: så fyller ni lagkassan inför cupen",
      description:
        "25 säljare som säljer för cirka 2 400 kr var ger 21 000 kr till föreningen. Så kommer ni igång, från föräldramötet till QR-koden i omklädningsrummet.",
      sections: [
        {
          heading: "Fotbollens verklighet: alltid något att finansiera",
          paragraphs: [
            "Cupresor, nya bollar, domaravgifter, träningsläger — fotbollslag har en jämn ström av kostnader. Traditionell försäljning tar tid från planen. Roots är tänkt att sitta i fickan: varje spelare eller förälder delar sin shop mellan träningarna.",
            "Sätt gärna en ansvarig vuxen som fångar upp praktiska frågor, men låt själva budskapet vara lagets. När spelare och föräldrar kan berätta med egna ord varför ni samlar in pengar blir kampanjen mer trovärdig och mindre som ännu en administrativ uppgift.",
          ],
        },
        {
          heading: "Varför hårvård funkar i fotbollsmiljön",
          paragraphs: [
            "Efter match och träning duschar nästan alla. [Schampo](/produkter/shampoo), [balsam](/produkter/conditioner) och [body wash](/produkter/body-wash) är konkret i den vardagen — särskilt med en sulfatsnål, sportnära formulering.",
            "Det gör samtalet naturligt: ”Vi säljer det vi själva använder efter träning” snarare än ”Vill du ha en påse godis?”.",
          ],
        },
        {
          heading: "Så rullar ni ut det i laget",
          paragraphs: [
            "1) Sätt ett mål (t.ex. höstcupen). 2) Bjud in säljare via portalen. 3) Dela QR i omklädningsrummet och länk i föräldrachatten. 4) Följ upp milstolpar utan att peka ut någon.",
            "Steg-för-steg finns i [Så fungerar Roots](/guider/sa-fungerar-roots). Säljtips: [Tips till säljare](/guider/tips-till-saljare).",
          ],
        },
        {
          heading: "Räkna på lagkassan",
          paragraphs: [
            "Med 25 spelare/föräldrar som säljare och cirka 2 400 kr i snitt per person (6 Premiumpaket) landar bruttoförsäljningen på 60 000 kr. Föreningens andel på 35 % blir 21 000 kr — ofta ett meningsfullt bidrag till en cupresa.",
            "Testa egna tal i [räknesnurran](/sa-fungerar-det) och läs mer i [Så här går det till](/sa-har-gar-det-till).",
          ],
        },
        {
          heading: "Från föräldramöte till avspark",
          paragraphs: [
            "I fotbollslag fungerar en tydlig kickoff ofta bäst. Avsätt några minuter på ett föräldramöte eller efter träningen, visa hur den personliga shoppen fungerar och koppla kampanjen till något alla kan se framför sig. Då börjar ni gemensamt, men varje familj kan bidra på sitt eget sätt.",
            "Håll sedan kommunikationen rytmisk och enkel: en påminnelse i början, en mitt i perioden och en när målet närmar sig. Använd [personlig shop och QR](/guider/personlig-shop) för det praktiska och [35 %-guiden](/guider/hur-mycket-tjanar-foreningen) när ni vill förklara hur försäljningen stärker lagkassan.",
            "Gör också plats för frågor vid sidlinjen. När någon förälder har genomfört ett köp eller förstått flödet kan den personen ofta hjälpa nästa familj, vilket gör att kampanjen blir ett gemensamt lagarbete.",
          ],
        },
      ],
      faqs: [
        {
          question: "Passar det pojklag, flicklag och seniorer?",
          answer:
            "Ja. Modellen är densamma. Anpassa bara pitch och kanaler efter ålder och föräldraengagemang.",
        },
        {
          question: "Kan hela föreningen köra samtidigt?",
          answer:
            "Ja. Föreningen kan ha flera lag igång parallellt, med egen uppföljning per lag i portalen.",
        },
      ],
      cta: { href: "/kontakt?intent=demo", label: "Boka demo för laget" },
    },
    en: {
      title: "Football teams: fund your next tournament trip",
      description:
        "25 sellers selling about SEK 2,400 each bring SEK 21,000 to the club. How to get started, from the parents' meeting to the QR code in the changing room.",
      sections: [
        {
          heading: "Football reality: always something to fund",
          paragraphs: [
            "Tournament trips, new balls, referee fees, training camps — football teams have a steady stream of costs. Traditional selling takes time away from the pitch. Roots is meant to sit in your pocket: each player or parent shares their shop between sessions.",
            "Consider appointing a responsible adult who can field practical questions, but let the message itself belong to the team. When players and parents can explain in their own words why you are fundraising, the campaign feels more credible and less like another admin task.",
          ],
        },
        {
          heading: "Why hair care works in a football setting",
          paragraphs: [
            "After matches and training almost everyone showers. [Shampoo](/produkter/shampoo), [conditioner](/produkter/conditioner) and [body wash](/produkter/body-wash) are concrete in that everyday life — especially with a low-sulphate formula made with sport in mind.",
            "That makes the conversation natural: “We sell what we use ourselves after training” rather than “Want a bag of sweets?”.",
          ],
        },
        {
          heading: "How you roll it out in the team",
          paragraphs: [
            "1) Set a goal (e.g. the autumn tournament). 2) Invite sellers via the portal. 3) Share QR in the changing room and the link in the parent chat. 4) Follow milestones without calling anyone out.",
            "Step by step is in [How Roots works](/guider/sa-fungerar-roots). Sales tips: [Tips for sellers](/guider/tips-till-saljare).",
          ],
        },
        {
          heading: "Work out the team fund",
          paragraphs: [
            "With 25 players/parents as sellers and about SEK 2,400 average per person (6 Premium packs), gross sales land at SEK 60,000. The club's 35% share becomes SEK 21,000 — often a meaningful contribution to a tournament trip.",
            "Test your own numbers in the [calculator](/sa-fungerar-det) and read more in [How it works](/sa-har-gar-det-till).",
          ],
        },
        {
          heading: "From parents' meeting to kick-off",
          paragraphs: [
            "In football teams a clear kick-off often works best. Set aside a few minutes at a parents' meeting or after training, show how the personal shop works and tie the campaign to something everyone can picture. Then you start together, but each family can contribute in their own way.",
            "Then keep communication rhythmic and simple: a reminder at the start, one mid-period and one as the goal approaches. Use [personal shop and QR](/guider/personlig-shop) for the practical bits and the [35% guide](/guider/hur-mycket-tjanar-foreningen) when you want to explain how sales strengthen the team fund.",
            "Also make room for questions on the sideline. When one parent has completed a purchase or understood the flow, that person can often help the next family — so the campaign becomes shared team work.",
          ],
        },
      ],
      faqs: [
        {
          question: "Does it suit boys' teams, girls' teams and seniors?",
          answer:
            "Yes. The model is the same. Just adapt pitch and channels to age and parent engagement.",
        },
        {
          question: "Can the whole club run at once?",
          answer:
            "Yes. The club can have several teams running in parallel, with separate follow-up per team in the portal.",
        },
      ],
      cta: { href: "/kontakt?intent=demo", label: "Book a demo for the team" },
    },
  },
  "for-ishockeylag": {
    sv: {
      title: "Ishockeylag: en insamling som inte tar tid från isen",
      description:
        "Ishockey är dyrt och schemat är fullt. Så samlar laget in pengar med länk och QR i båset, utan lager och kvällsknackning. Föreningen behåller 35 %.",
      sections: [
        {
          heading: "Ishockeyns kostnader är höga — tiden är knappare",
          paragraphs: [
            "Utrustning, ishyror och resor gör ishockey till en av de dyraste ungdomsidrotterna. Samtidigt är scheman packade. En försäljningsmodell som kräver lager och kvällsknackning konkurrerar med det laget egentligen vill göra: träna och spela.",
            "Roots flyttar försäljningen till en länk och en QR-kod. Lagledaren ser läget i portalen; säljaren delar shoppen när det passar.",
          ],
        },
        {
          heading: "En produkt som hör hemma i duschen efter isen",
          paragraphs: [
            "Efter match är hår och hud utsatta för svett, hjälm och kyla. En skonsam rutin med [Roots Schampoo](/produkter/shampoo) och [Body Wash](/produkter/body-wash) är lätt att förklara för både spelare och föräldrar.",
            "Läs gärna [Rutin efter träning](/guider/rutin-efter-traning) för tips kring just den stunden.",
          ],
        },
        {
          heading: "Kampanjupplägg som funkar i hockey",
          paragraphs: [
            "Kör gärna kampanjer kring säsongsstart, julcup eller vårens slutspel. Sätt QR i båset eller i klubbhusets entré. Be föräldrar dela i jobbnätverket — där sitter ofta köpkraften.",
            "Föreningen behåller 35 % av försäljningen. Räkneexempel och mål finns i [Hur mycket tjänar föreningen?](/guider/hur-mycket-tjanar-foreningen).",
          ],
        },
        {
          heading: "Från A-lag till ungdom",
          paragraphs: [
            "Samma plattform fungerar oavsett nivå. Skillnaden är tonen: ungdomslag pratar cup och material, seniorer kan prata lagkassa och gemensamma aktiviteter. Se helheten i [Så här går det till](/sa-har-gar-det-till) eller [boka en demo](/kontakt?intent=demo).",
            "Oavsett om ni är ett ungdomslag eller spelar på seniornivå blir det tydligare när kampanjens syfte är gemensamt och kommunicerat. Låt laget välja ett konkret mål och återkoppla löpande, så att försäljningen känns som en del av lagets plan snarare än ett sidospår.",
          ],
        },
        {
          heading: "Låt kampanjen passa säsongen",
          paragraphs: [
            "Hockeyåret har redan sina naturliga hållpunkter: uppstart, cuper, lov och slutspel. Välj en period när laget kan fokusera i två eller tre veckor, i stället för att låta en insamling bli ännu en sak som pågår i bakgrunden hela säsongen.",
            "En gemensam ambition fungerar bäst när alla känner sig inkluderade. Fördela inte press efter antal sålda produkter; fira hellre att laget når delmål och att fler har delat sin shop. [Så fungerar Roots](/guider/sa-fungerar-roots) visar hur rollerna hänger ihop från förening till säljare.",
            "Förankra upplägget i god tid före en kostnad som laget vill möta. När familjer vet om målbilden, exempelvis en resa eller utrustning, blir det lättare att planera sin delning. En tydlig deadline hjälper utan att skapa onödig stress. Samla gärna vanliga frågor i ett enda lagmeddelande så att informationen blir konsekvent och enkel att återvända till.",
          ],
        },
      ],
      faqs: [
        {
          question: "Fungerar det för både pojk- och damlag?",
          answer:
            "Ja. Shop, QR och 35 %-modellen är desamma. Anpassa budskapet efter lagets mål.",
        },
        {
          question: "Kan vi sälja i samband med matcher?",
          answer:
            "Ja — QR på programblad, i kiosken eller via speaker. Själva köpet sker digitalt och betalas med kort, så ni slipper hantera pengar vid sargen.",
        },
      ],
      cta: { href: "/sa-har-gar-det-till", label: "Så här går det till" },
    },
    en: {
      title: "Hockey teams: fundraising that doesn't cost ice time",
      description:
        "Hockey is expensive and schedules are packed. Raise money with a link and a QR code on the bench, with no stock and no door-knocking. The club keeps 35%.",
      sections: [
        {
          heading: "Hockey costs are high — time is tighter",
          paragraphs: [
            "Equipment, ice hire and travel make ice hockey one of the more expensive youth sports. At the same time schedules are packed. A sales model that needs stock and evening door-knocking competes with what the team actually wants to do: train and play.",
            "Roots moves selling to a link and a QR code. The team leader sees how things stand in the portal; the seller shares the shop when it suits them.",
          ],
        },
        {
          heading: "A product that belongs in the shower after the ice",
          paragraphs: [
            "After a game, hair and skin have been exposed to sweat, a helmet and the cold. A gentle routine with [Roots Schampoo](/produkter/shampoo) and [Body Wash](/produkter/body-wash) is easy to explain to both players and parents.",
            "You may also read [Routine after training](/guider/rutin-efter-traning) for tips around that moment.",
          ],
        },
        {
          heading: "Campaign setups that work in hockey",
          paragraphs: [
            "Run campaigns around season start, Christmas tournaments or spring play-offs. Put up a QR code in the bench area or at the clubhouse entrance. Ask parents to share in their work network — that is often where the spending power is.",
            "The club keeps 35% of sales. Examples and goals are in [How much does the club earn?](/guider/hur-mycket-tjanar-foreningen).",
          ],
        },
        {
          heading: "From first team to youth",
          paragraphs: [
            "The same platform works at every level. The difference is tone: youth teams talk tournaments and kit, seniors can talk team funds and shared activities. See the full picture in [How it works](/sa-har-gar-det-till) or [book a demo](/kontakt?intent=demo).",
            "Whether you are a youth team or play at senior level, it gets clearer when the campaign purpose is shared and communicated. Let the team choose a concrete goal and report back regularly, so selling feels like part of the team's plan rather than a side track.",
          ],
        },
        {
          heading: "Let the campaign fit the season",
          paragraphs: [
            "The hockey year already has natural checkpoints: start-up, tournaments, holidays and play-offs. Choose a period when the team can focus for two or three weeks, instead of letting a fundraiser become another thing humming in the background all season.",
            "A shared ambition works best when everyone feels included. Do not put pressure on people according to how many products they have sold; celebrate reaching milestones and that more people have shared their shop. [How Roots works](/guider/sa-fungerar-roots) shows how the roles connect from club to seller.",
            "Get everyone behind the plan well before a cost the team wants to meet. When families know what the goal is — for example a trip or equipment — it is easier to plan their sharing. A clear deadline helps without creating unnecessary stress. Gather common questions in a single team message so the information stays consistent and easy to return to.",
          ],
        },
      ],
      faqs: [
        {
          question: "Does it work for both boys' and women's teams?",
          answer:
            "Yes. Shop, QR and the 35% model are the same. Adapt the message to the team's goal.",
        },
        {
          question: "Can we sell in connection with matches?",
          answer:
            "Yes — QR on programmes, in the kiosk or via the PA. The purchase itself is digital and paid by card, so you avoid handling money by the boards.",
        },
      ],
      cta: { href: "/sa-har-gar-det-till", label: "How it works" },
    },
  },
  "syricalm": {
    sv: {
      title: "Vad är SyriCalm®? Vass och svamp för lugnare hårbotten",
      description:
        "SyriCalm® bygger på extrakt från vass och svampen Poria Cocos. Läs vad den gör i schampo, balsam och body wash, och vad den inte lovar.",
      sections: [
        {
          heading: "Vad är SyriCalm®?",
          paragraphs: [
            "SyriCalm® är en forskningsförankrad aktiv som bygger på extrakt från vass (*Phragmites Communis*) och svampen *Poria Cocos*. I Roots sortiment används den för att ge en lugnande, behaglig känsla på hårbotten och hud — inom ramen för kosmetisk vård.",
            "Du hittar den i [schampo](/produkter/shampoo), [balsam](/produkter/conditioner) och [body wash](/produkter/body-wash). Tanken är en röd tråd genom hela rutinen.",
          ],
        },
        {
          heading: "Vad vi menar med ”lugnar”",
          paragraphs: [
            "I kosmetiskt språk handlar det om komfort: att hårbotten och hud ska kännas mindre irriterade av vardagens påfrestningar som tvätt, svett och väder. Det är inte samma sak som att behandla sjukdom, eksem eller andra medicinska tillstånd.",
            "Har du besvär som inte går över bör du kontakta vårdpersonal. Roots ersätter inte medicinsk rådgivning.",
          ],
        },
        {
          heading: "Varför nordiska råvaror?",
          paragraphs: [
            "Vass och Poria ger en tydlig nordisk/asiatiskt inspirerad story som passar Roots position: naturlig känsla, modern formulering, föreningsnära varumärke. Vi undviker stora ord om ”mirakel” — hellre ärlig funktion i duschen.",
            "Mer om helheten finns i [Naturlig hårvård i Norden](/guider/naturlig-harvard-norden).",
          ],
        },
        {
          heading: "Hur du märker det i praktiken",
          paragraphs: [
            "Många beskriver resultatet som rent hår och en hårbotten som känns i balans efter tvätt — särskilt tillsammans med sulfatsnåla tvättämnen. Se också guiderna [Hårbotten i balans](/guider/harbotten) och [Sulfatsnålt schampo](/guider/sulfatsnalt-schampo).",
            "Aktuellt pris finns alltid på respektive produktsida.",
          ],
        },
        {
          heading: "Kosmetisk omsorg utan stora löften",
          paragraphs: [
            "Ingrediensnamn kan låta tekniska, men användningen ska vara enkel: schamponera, skölj och följ upp med balsam när längderna behöver det. SyriCalm® är en del av den samlade sensoriska upplevelsen i Roots produkter, där rengöring, fukt och komfort får samspela.",
            "Reaktioner och behov varierar alltid mellan personer. Läs ingrediensförteckningen om du vet att du är känslig för något och avbryt användningen vid obehag. Vid kvarstående eller uttalade besvär ska du söka professionell rådgivning. För produktöversikt, börja på [Roots produkter](/produkter).",
            "Det mest användbara sättet att utvärdera en produkt är att utgå från din egen vardag: hur den doftar, löddrar, sköljs ur och vilken känsla den lämnar efteråt. Sådana kosmetiska upplevelser kan vara personliga och behöver inte se likadana ut för alla.",
          ],
        },
      ],
      faqs: [
        {
          question: "Är SyriCalm® ett läkemedel?",
          answer:
            "Nej. Det är en kosmetisk aktiv i hår- och hudvård. Roots produkter är inte avsedda att diagnosticera, behandla eller bota sjukdom.",
        },
        {
          question: "Finns SyriCalm® i alla Roots produkter?",
          answer:
            "Ja, den går igenom schampo, balsam och body wash i det nuvarande sortimentet.",
        },
      ],
      cta: { href: "/produkter/shampoo", label: "Se Roots Schampoo" },
    },
    en: {
      title: "What is SyriCalm®? Reed and mushroom for a calmer scalp",
      description:
        "SyriCalm® is based on extracts from reed and the mushroom Poria Cocos. What it does in shampoo, conditioner and body wash, and what it does not promise.",
      sections: [
        {
          heading: "What is SyriCalm®?",
          paragraphs: [
            "SyriCalm® is a research-based active ingredient made from extracts from reed (*Phragmites Communis*) and the mushroom *Poria Cocos*. In the Roots range it is used to give a soothing, pleasant feel on scalp and skin — within the limits of cosmetic care.",
            "You will find it in [shampoo](/produkter/shampoo), [conditioner](/produkter/conditioner) and [body wash](/produkter/body-wash). The idea is a common thread through the whole routine.",
          ],
        },
        {
          heading: "What we mean by “soothes”",
          paragraphs: [
            "In cosmetic language it is about comfort: that scalp and skin should feel less irritated by everyday strain such as washing, sweat and weather. That is not the same as treating disease, eczema or other medical conditions.",
            "If you have issues that do not settle, contact a healthcare professional. Roots does not replace medical advice.",
          ],
        },
        {
          heading: "Why Nordic raw materials?",
          paragraphs: [
            "Reed and Poria give a clear Nordic/Asian-inspired story that fits Roots' position: natural feel, modern formulation, club-focused brand. We avoid big words about “miracles” — prefer honest function in the shower.",
            "For the full picture, see [Natural hair care in the Nordics](/guider/naturlig-harvard-norden).",
          ],
        },
        {
          heading: "How you notice it in practice",
          paragraphs: [
            "Many describe the result as clean hair and a scalp that feels in balance after washing — especially together with low-sulphate surfactants. See also the guides [Scalp in balance](/guider/harbotten) and [Low-sulphate shampoo](/guider/sulfatsnalt-schampo).",
            "Current prices are always on each product page.",
          ],
        },
        {
          heading: "Cosmetic care without big promises",
          paragraphs: [
            "Ingredient names can sound technical, but use should be simple: shampoo, rinse and follow with conditioner when the lengths need it. SyriCalm® is part of the overall sensory experience in Roots products, where cleansing, moisture and comfort work together.",
            "Reactions and needs always vary between people. Read the ingredient list if you know you are sensitive to something and stop use if you feel discomfort. For persistent or pronounced issues, seek professional advice. For a product overview, start at [Roots products](/produkter).",
            "The most useful way to evaluate a product is to start from your own everyday life: how it smells, lathers, rinses and what feel it leaves afterwards. Such cosmetic experiences can be personal and do not need to look the same for everyone.",
          ],
        },
      ],
      faqs: [
        {
          question: "Is SyriCalm® a medicine?",
          answer:
            "No. It is a cosmetic active ingredient in hair and skin care. Roots products are not intended to diagnose, treat or cure disease.",
        },
        {
          question: "Is SyriCalm® in all Roots products?",
          answer:
            "Yes, it runs through shampoo, conditioner and body wash in the current range.",
        },
      ],
      cta: { href: "/produkter/shampoo", label: "See Roots Schampoo" },
    },
  },
  "multimoist": {
    sv: {
      title: "Rödbeta i balsamet? Beta Vulgaris och mjukare hår",
      description:
        "Roots Conditioner innehåller rödbetsextrakt och panthenol. Så bidrar de till mjukare, mer följsamt hår, plus en rutin i tre steg för hår som känns torrt.",
      sections: [
        {
          heading: "Fukt är mer än ”blött hår”",
          paragraphs: [
            "När vi pratar fukt i hårvård menar vi hur hårstrået känns och beter sig när det torkat: mjukhet, elasticitet och hur lätt det är att reda ut. Torrhetskänsla kan komma från väder, hård tvätt, styling eller helt enkelt en rutin som tar mer än den ger tillbaka.",
            "I [Roots Conditioner](/produkter/conditioner) finns bland annat *Beta Vulgaris Root Extract* (rödbetsextrakt) tillsammans med fuktstödjande ingredienser som Panthenol (pro-vitamin B5).",
          ],
        },
        {
          heading: "Beta Vulgaris i kosmetisk kontext",
          paragraphs: [
            "Rödbetsextrakt används i moderna formuleringar för sin fuktrelaterade profil. Vi beskriver det som en del av balsamets förmåga att lämna håret mer följsamt — inte som ett botemedel mot hårsjukdomar eller medicinska brister.",
            "Tillsammans med ett lätt emollient-komplex ska resultatet kännas närande utan att tynga, vilket passar både vardag och träning.",
          ],
        },
        {
          heading: "Så bygger du en fuktig rutin",
          paragraphs: [
            "1) Rengör skonsamt med [sulfatsnålt schampo](/guider/sulfatsnalt-schampo). 2) Tillför fukt och lyster med balsam. 3) Låt inte hett vatten och dubbeltvätt bli standard om håret redan känns torrt.",
            "Efter träning: se [Rutin efter träning](/guider/rutin-efter-traning). För hårbottenkomfort: [SyriCalm®](/guider/syricalm).",
          ],
        },
        {
          heading: "Paket vs enstaka produkt",
          paragraphs: [
            "Många som handlar via förening väljer [Premiumpaket](/produkter/paket) för att få samma språk genom hela duschen. Aktuellt pris ser du alltid på produktsidan — vi låser inte kampanjpriser i den här guiden.",
            "Välj mängd efter hårets längd och täthet, och koncentrera balsamet på längderna där det ofta gör mest nytta. En kort verkningstid medan du tvättar kroppen kan räcka för att göra steget enkelt att få in i vardagen.",
          ],
        },
        {
          heading: "Följsamhet är en del av helheten",
          paragraphs: [
            "Hur håret känns efter duschen avgörs inte av en enda ingrediens. Tvättfrekvens, vattentemperatur, borstning och hur länge balsamet får verka spelar också roll. Beta Vulgaris och andra fuktstödjande ingredienser är därför en del av en genomtänkt kosmetisk formulering, inte ett löfte om samma resultat för alla.",
            "Börja gärna enkelt och utvärdera rutinen över tid. Om längderna känns torra kan [Roots Conditioner](/produkter/conditioner) vara ett naturligt nästa steg efter schampo; om du vill samla rutinen finns [Premiumpaket](/produkter/paket). Se aktuellt pris på respektive produktsida.",
          ],
        },
      ],
      faqs: [
        {
          question: "Gör Beta Vulgaris att håret växer snabbare?",
          answer:
            "Nej, det är inte så vi kommunicerar ingrediensen. Fokus ligger på fukt, mjukhet och följsamhet i kosmetisk mening.",
        },
        {
          question: "Kan jag använda balsamet utan schampo?",
          answer:
            "Balsam är formulerat som komplement efter tvätt. En del använder små mängder som leave-in på längderna — känn efter vad som passar ditt hår.",
        },
      ],
      cta: { href: "/produkter/conditioner", label: "Se Roots Conditioner" },
    },
    en: {
      title: "Beetroot in conditioner? Beta Vulgaris and softer hair",
      description:
        "Roots Conditioner contains beetroot extract and panthenol. How they help hair feel softer, plus a three-step routine for hair that feels dry.",
      sections: [
        {
          heading: "Moisture is more than “wet hair”",
          paragraphs: [
            "When we talk moisture in hair care we mean how the hair strand feels and behaves once dry: softness, elasticity and how easy it is to detangle. A dry feel can come from weather, harsh washing, styling or simply a routine that takes more than it gives back.",
            "In [Roots Conditioner](/produkter/conditioner) you will find among other things *Beta Vulgaris Root Extract* (beetroot extract) together with moisture-supporting ingredients such as Panthenol (pro-vitamin B5).",
          ],
        },
        {
          heading: "Beta Vulgaris in a cosmetic context",
          paragraphs: [
            "Beetroot extract is used in modern formulations for its moisture-related profile. We describe it as part of the conditioner's ability to leave hair more manageable — not as a cure for hair disease or medical deficiencies.",
            "Together with a light emollient complex the result should feel nourishing without weighing hair down, which suits both everyday life and training.",
          ],
        },
        {
          heading: "How you build a moisturising routine",
          paragraphs: [
            "1) Cleanse gently with [low-sulphate shampoo](/guider/sulfatsnalt-schampo). 2) Add moisture and shine with conditioner. 3) Do not let hot water and double washing become the default if hair already feels dry.",
            "After training: see [Routine after training](/guider/rutin-efter-traning). For scalp comfort: [SyriCalm®](/guider/syricalm).",
          ],
        },
        {
          heading: "Pack or single product",
          paragraphs: [
            "Many people who buy through their club choose the [Premium pack](/produkter/paket) to get the same feel throughout the shower. Current prices are always on the product page — we do not lock campaign prices in this guide.",
            "Choose amount by hair length and density, and concentrate conditioner on the lengths where it often helps most. Leaving it in briefly while you wash your body can be enough to make the step easy to fit into everyday life.",
          ],
        },
        {
          heading: "Manageability is part of the whole",
          paragraphs: [
            "How hair feels after the shower is not decided by a single ingredient. Wash frequency, water temperature, brushing and how long conditioner is left on also matter. Beta Vulgaris and other moisture-supporting ingredients are therefore part of a considered cosmetic formula, not a promise of the same result for everyone.",
            "Start simply and evaluate the routine over time. If lengths feel dry, [Roots Conditioner](/produkter/conditioner) can be a natural next step after shampoo; if you want to gather the routine there is the [Premium pack](/produkter/paket). See current prices on each product page.",
          ],
        },
      ],
      faqs: [
        {
          question: "Does Beta Vulgaris make hair grow faster?",
          answer:
            "No, that is not a claim we make for the ingredient. Focus is on moisture, softness and manageability in a cosmetic sense.",
        },
        {
          question: "Can I use the conditioner without shampoo?",
          answer:
            "Conditioner is formulated as a complement after washing. Some use small amounts as leave-in on the lengths — see what suits your hair.",
        },
      ],
      cta: { href: "/produkter/conditioner", label: "See Roots Conditioner" },
    },
  },
  "harbotten": {
    sv: {
      title: "Stram hårbotten efter tvätt? Vanor som ofta hjälper",
      description:
        "Mild tvätt, rätt vattentemperatur och vanor som funkar med hjälm och mössa. Du får också veta när du ska söka vård i stället för att byta schampo.",
      sections: [
        {
          heading: "Hårbotten är hud",
          paragraphs: [
            "Hårbotten är hud med hårsäckar — den påverkas av samma saker som ansiktet: tvätt, svett, kyla, mössor och produkter. Att den ”kliar ibland” eller känns stram efter en hård schampotvätt är vanligt, men det betyder inte automatiskt sjukdom.",
            "Målet med en bra rutin är komfort och balans, inte att jaga medicinska diagnoser i badrumsskåpet.",
          ],
        },
        {
          heading: "Vanor som ofta hjälper",
          paragraphs: [
            "Välj ett [sulfatsnålt schampo](/guider/sulfatsnalt-schampo) om du tvättar ofta. Massera in produkten med fingertopparna, inte naglarna. Skölj ordentligt. Undvik att lägga tung styling direkt på botten om du redan upplever obehag.",
            "[Roots Schampoo](/produkter/shampoo) är formulerat med SyriCalm® för en lugnande känsla — se [SyriCalm®-guiden](/guider/syricalm).",
          ],
        },
        {
          heading: "Sport, hjälm och mössa",
          paragraphs: [
            "Hjälm, keps och mössa skapar värme och fukt. Efter träning: skölj eller tvätta när det behövs, men överdriv inte med hett vatten och dubbeltvätt varje gång. Mer i [Rutin efter träning](/guider/rutin-efter-traning).",
            "Efter svettiga pass kan det vara skönt att låta hår och hårbotten torka ordentligt innan mössa eller hjälm åker på igen. Små vanor som rena handdukar och att inte dela borstar kan också göra duschrutinen mer behaglig.",
          ],
        },
        {
          heading: "När kosmetik inte räcker",
          paragraphs: [
            "Om du har kraftig rodnad, sår, håravfall i fläckar eller besvär som inte ger med sig — kontakta vård eller hudterapeut. Roots produkter är kosmetiska och ersätter inte medicinsk bedömning.",
            "Vill du hellre förstå produkterna först? Börja på [Produkter](/produkter) eller [Naturlig hårvård i Norden](/guider/naturlig-harvard-norden).",
          ],
        },
        {
          heading: "Låt rutinen vara enkel att hålla",
          paragraphs: [
            "Många byter produkter för snabbt när hårbotten känns annorlunda en dag. Prova i stället att justera en sak i taget: mindre produktmängd, ordentlig sköljning eller lite lägre vattentemperatur. Det gör det lättare att förstå vad som känns bra för just dig.",
            "Kosmetisk hårvård har en tydlig men begränsad roll: den kan bidra till en ren och behaglig vardagsrutin. Den ska inte användas för att självdiagnostisera eller behandla medicinska besvär. Läs [Sulfatsnålt schampo](/guider/sulfatsnalt-schampo) om du vill fördjupa dig i mild rengöring.",
            "Om du provar en ny rutin, ge den lite tid och skriv gärna ned vad du ändrat. Då slipper du blanda ihop effekten av schampo, styling, väder och träningsmängd på en gång.",
          ],
        },
      ],
      faqs: [
        {
          question: "Kan schampo bota mjäll?",
          answer:
            "Vi lovar inte medicinska resultat. Vid ihållande mjällbesvär bör du rådgöra med apotek eller vård — kosmetisk vård kan kännas skonsam men är inte behandling.",
        },
        {
          question: "Hur ofta ska jag tvätta hårbotten?",
          answer:
            "Det varierar med hårtyp, träning och klimat. Många som tränar ofta tvättar oftare — då blir milda tvättämnen särskilt viktiga.",
        },
      ],
      cta: { href: "/produkter", label: "Utforska produkterna" },
    },
    en: {
      title: "Tight scalp after washing? Habits that often help",
      description:
        "Gentle washing, the right water temperature and habits for helmets and hats. Plus when to see a professional instead of switching shampoo.",
      sections: [
        {
          heading: "The scalp is skin",
          paragraphs: [
            "The scalp is skin with hair follicles — it is affected by the same things as the face: washing, sweat, cold, hats and products. That it “itches sometimes” or feels tight after a harsh shampoo wash is common, but it does not automatically mean disease.",
            "The goal of a good routine is comfort and balance, not chasing medical diagnoses in the bathroom cabinet.",
          ],
        },
        {
          heading: "Habits that often help",
          paragraphs: [
            "Choose a [low-sulphate shampoo](/guider/sulfatsnalt-schampo) if you wash often. Massage the product in with fingertips, not nails. Rinse thoroughly. Avoid putting heavy styling straight on the scalp if you already feel discomfort.",
            "[Roots Schampoo](/produkter/shampoo) is formulated with SyriCalm® for a soothing feel — see the [SyriCalm® guide](/guider/syricalm).",
          ],
        },
        {
          heading: "Sport, helmet and hat",
          paragraphs: [
            "Helmet, cap and hat create heat and moisture. After training: rinse or wash when needed, but do not overdo hot water and double washing every time. More in [Routine after training](/guider/rutin-efter-traning).",
            "After sweaty sessions it can feel good to let hair and scalp dry properly before hat or helmet go back on. Small habits like clean towels and not sharing brushes can also make the shower routine more pleasant.",
          ],
        },
        {
          heading: "When cosmetics are not enough",
          paragraphs: [
            "If you have strong redness, sores, patchy hair loss or issues that do not ease — contact a healthcare professional or a skin therapist. Roots products are cosmetic and do not replace medical assessment.",
            "Prefer to understand the products first? Start at [Products](/produkter) or [Natural hair care in the Nordics](/guider/naturlig-harvard-norden).",
          ],
        },
        {
          heading: "Keep the routine easy to stick with",
          paragraphs: [
            "Many switch products too quickly when the scalp feels different one day. Instead try adjusting one thing at a time: less product, thorough rinsing or slightly lower water temperature. That makes it easier to understand what feels good for you.",
            "Cosmetic hair care has a clear but limited role: it can support a clean, pleasant everyday routine. It should not be used to self-diagnose or treat medical issues. Read [Low-sulphate shampoo](/guider/sulfatsnalt-schampo) if you want to go deeper on gentle cleansing.",
            "If you try a new routine, give it a little time and note what you changed. Then you avoid mixing up the effect of shampoo, styling, weather and training volume all at once.",
          ],
        },
      ],
      faqs: [
        {
          question: "Can shampoo cure dandruff?",
          answer:
            "We do not promise medical results. For persistent dandruff, consult a pharmacist or healthcare professional — cosmetic care can feel gentle but is not treatment.",
        },
        {
          question: "How often should I wash my scalp?",
          answer:
            "It varies with hair type, training and climate. People who train a lot often wash more often, which makes mild surfactants especially important.",
        },
      ],
      cta: { href: "/produkter", label: "Explore the products" },
    },
  },
  "sulfatsnalt-schampo": {
    sv: {
      title: "Sulfatsnålt schampo: vad betyder det på riktigt?",
      description:
        "Lödder är inte samma sak som rent. Så skiljer sig sulfatsnålt schampo från schampo med sulfater, vem som har mest nytta och hur du testar i två veckor.",
      sections: [
        {
          heading: "Vad är sulfater i schampo?",
          paragraphs: [
            "Sulfater (t.ex. SLS/SLES) är kraftfulla tensider som skapar mycket lödder och effektiv avfettning. De är vanliga — men kan lämna hår och hårbotten med en torr eller stram känsla, särskilt om du tvättar ofta.",
            "”Sulfatsnålt” betyder att formuleringen prioriterar mildare tvättämnen och undviker den hårdaste sulfatprofilen. Det är ett kosmetiskt val kring komfort, inte ett medicinskt påstående.",
          ],
        },
        {
          heading: "Sockerbaserade tvättämnen",
          paragraphs: [
            "I [Roots Schampoo](/produkter/shampoo) används bland annat sockerbaserade och andra milda tensider för att lösa smuts och fett utan att känslan ska bli ”skurad”. Målet är rent, lätt hår och en hårbotten som får vara i ro.",
            "Tillsammans med [SyriCalm®](/guider/syricalm) blir helheten: rengöring + behaglig känsla.",
          ],
        },
        {
          heading: "Vem har mest nytta av sulfatsnålt?",
          paragraphs: [
            "Du som tvättar ofta efter träning, du som upplever att vanliga schampon lämnar håret elet, och du som vill ha en mer återhållsam vardagsrutin. Det ersätter inte specialschampo som förskrivits av vården.",
            "Komplettera gärna med [balsam](/produkter/conditioner) för längderna — se [MultiMoist / fukt](/guider/multimoist).",
          ],
        },
        {
          heading: "Så testar du i praktiken",
          paragraphs: [
            "Ge en ny rutin ett par veckor. Anpassa mängd efter hårets längd. Skölj ordentligt. Notera känslan dag 1 och dag 14 — inte bara löddret i duschen.",
            "Handla via din förenings shop eller läs mer på [Produkter](/produkter). Aktuellt pris syns på produktsidan.",
          ],
        },
        {
          heading: "Milt betyder inte att det inte rengör",
          paragraphs: [
            "Ett schampo behöver fortfarande lösa upp vardagens svett, talg och stylingrester. Skillnaden ligger i hur formulan är sammansatt och vilken känsla den lämnar efteråt. En mildare profil kan passa bra för regelbunden tvätt, men mängd, sköljning och egen hårtyp spelar alltid in.",
            "Använd tillräckligt med vatten innan du applicerar schampot och massera lugnt i hårbotten. Längderna får ofta rengöring när skummet sköljs ur. Avsluta med [Roots Conditioner](/produkter/conditioner) om ditt hår mår bra av mer följsamhet, eller läs [hårbotten i balans](/guider/harbotten) för fler vardagsvanor.",
            "Det är helt rimligt att anpassa efter säsong. Efter många träningspass eller dagar med styling kan håret behöva mer rengöring än under en lugn ledighet, medan upplevelsen ändå kan vara mjuk och behaglig.",
          ],
        },
      ],
      faqs: [
        {
          question: "Är sulfatfritt alltid bättre?",
          answer:
            "Inte nödvändigtvis för alla. Det handlar om vad din hårbotten och ditt hår tål, och hur ofta du tvättar. Sulfatsnålt är ett skonsamt vardagsval för många — inte en universell sanning.",
        },
        {
          question: "Ger mildare schampo mindre lödder?",
          answer:
            "Ibland, ja. Lödder är inte samma sak som renhet. Många vänjer sig snabbt vid en krämigare, mindre ”skummig” känsla.",
        },
      ],
      cta: { href: "/produkter/shampoo", label: "Till Roots Schampoo" },
    },
    en: {
      title: "Low-sulphate shampoo: what does it really mean?",
      description:
        "Lather is not the same as clean. How low-sulphate shampoo differs from shampoo with sulphates, who benefits most and how to test it over two weeks.",
      sections: [
        {
          heading: "What are sulphates in shampoo?",
          paragraphs: [
            "Sulphates (e.g. SLS/SLES) are powerful surfactants that create a lot of lather and effective degreasing. They are common — but can leave hair and scalp with a dry or tight feel, especially if you wash often.",
            "“Low-sulphate” means the formula prioritises milder surfactants and avoids the harshest sulphate profile. It is a cosmetic choice around comfort, not a medical claim.",
          ],
        },
        {
          heading: "Sugar-based surfactants",
          paragraphs: [
            "In [Roots Schampoo](/produkter/shampoo) sugar-based and other mild surfactants are used among other things to lift dirt and oil without the feel becoming “scrubbed”. The goal is clean, light hair and a scalp that gets to rest.",
            "Together with [SyriCalm®](/guider/syricalm) the result is cleansing plus a pleasant feel.",
          ],
        },
        {
          heading: "Who benefits most from a low-sulphate shampoo?",
          paragraphs: [
            "People who wash often after training, people who find that ordinary shampoos leave their hair static, and anyone who wants a more restrained everyday routine. It does not replace specialist shampoo prescribed by a healthcare professional.",
            "You can pair it with [conditioner](/produkter/conditioner) for the lengths — see [MultiMoist / moisture](/guider/multimoist).",
          ],
        },
        {
          heading: "How you try it in practice",
          paragraphs: [
            "Give a new routine a couple of weeks. Adapt amount to hair length. Rinse thoroughly. Note the feel on day 1 and day 14 — not only the lather in the shower.",
            "Shop via your club's shop or read more at [Products](/produkter). Current price shows on the product page.",
          ],
        },
        {
          heading: "Mild does not mean it does not cleanse",
          paragraphs: [
            "A shampoo still needs to dissolve everyday sweat, sebum and styling residue. The difference lies in how the formula is composed and what feel it leaves afterwards. A milder profile can suit regular washing well, but amount, rinsing and your own hair type always play a part.",
            "Use enough water before you apply shampoo and massage calmly into the scalp. The lengths often get cleansed as the foam rinses out. Finish with [Roots Conditioner](/produkter/conditioner) if your hair benefits from more manageability, or read [scalp in balance](/guider/harbotten) for more everyday habits.",
            "It is entirely reasonable to adapt by season. After many training sessions or days with styling, hair may need more cleansing than during a quiet break, while the experience can still feel soft and pleasant.",
          ],
        },
      ],
      faqs: [
        {
          question: "Is sulphate-free always better?",
          answer:
            "Not necessarily for everyone. It depends on what your scalp and hair tolerate, and how often you wash. Low-sulphate is a gentle everyday choice for many — not a universal truth.",
        },
        {
          question: "Does milder shampoo give less lather?",
          answer:
            "Sometimes, yes. Lather is not the same as cleanliness. Many quickly get used to a creamier, less “foamy” feel.",
        },
      ],
      cta: { href: "/produkter/shampoo", label: "View Roots Schampoo" },
    },
  },
  "naturlig-harvard-norden": {
    sv: {
      title: "Naturlig hårvård i Norden: vad betyder det egentligen?",
      description:
        "”Naturlig” används lättvindigt i skönhetsbranschen. Så tolkar Roots ordet, varför nordisk vardag är hård mot håret och hur du väljer i sortimentet.",
      sections: [
        {
          heading: "Naturlig — utan fluff",
          paragraphs: [
            "Ordet ”naturlig” används lättvindigt i skönhetsbranschen. För Roots betyder det konkreta val: sulfatsnåla tvättämnen där det passar, inga silikoner eller parabener i vår kommunikation kring sortimentet, och aktiva som [SyriCalm®](/guider/syricalm) med tydligt ursprung i vass och Poria.",
            "Vi lovar inte att allt i flaskan är ”100 % vildplockat”. Vi lovar en formulering som känns ärlig i spegeln och i omklädningsrummet.",
          ],
        },
        {
          heading: "Nordisk vardag, nordisk rutin",
          paragraphs: [
            "Kallt klimat, mössa halva året, inomhusluft och träning — nordisk vardag är hård mot hår och hud. Därför ligger fokus på balans och fukt snarare än på aggressiv ”detox” varje morgon.",
            "Se [Hårbotten i balans](/guider/harbotten) och [Rutin efter träning](/guider/rutin-efter-traning).",
          ],
        },
        {
          heading: "Föreningslivet är en del av produkten",
          paragraphs: [
            "Roots säljs genom föreningar. En del av varje köp går tillbaka till laget enligt 35 %-modellen. Det gör hårvården till mer än en flaska i duschen — den blir också ett sätt att stötta lokalt idrotts- och föreningsliv.",
            "Läs [Så här går det till](/sa-har-gar-det-till) eller [Vad är föreningsförsäljning?](/guider/foreningsforsaljning).",
          ],
        },
        {
          heading: "Så väljer du i sortimentet",
          paragraphs: [
            "Börja med [schampo](/produkter/shampoo) och [balsam](/produkter/conditioner), lägg till [body wash](/produkter/body-wash) om du vill ha samma språk på huden, eller ta [Premiumpaket](/produkter/paket). Priser uppdateras på produktsidorna.",
            "Nyfiken på ingredienserna? Fortsätt till [MultiMoist / Beta Vulgaris](/guider/multimoist).",
          ],
        },
        {
          heading: "Transparens före trender",
          paragraphs: [
            "Bra hårvårdskommunikation gör det lättare att fatta ett genomtänkt val. Därför beskriver Roots ingredienser och produktupplevelse med kosmetiska ord som rengöring, fukt och komfort, i stället för att låna medicinska löften. Det är också mer förenligt med hur en produkt faktiskt används i vardagen.",
            "När du väljer produkt kan du börja med din rutin, inte en etikett. [Schampo](/produkter/shampoo) passar tvättsteget, [balsam](/produkter/conditioner) kompletterar längderna och [body wash](/produkter/body-wash) hör hemma i kroppsduschen. Vill du stötta ett lag samtidigt får du den kopplingen via föreningens shop.",
            "Nordisk känsla handlar för oss även om återhållsamhet: tydliga val, få överdrifter och produkter som är lätta att använda efter vardag, arbete och träning. Läs alltid produktinformationen om du vill veta exakt vad som ingår i den rutin du väljer. Se aktuellt pris på produktsidan när du vill jämföra alternativen.",
          ],
        },
      ],
      faqs: [
        {
          question: "Är Roots ekologiskt certifierat?",
          answer:
            "Vi kommunicerar formulering och känsla utifrån våra valda ingredienser. För certifieringsfrågor — kontakta oss så hänvisar vi till aktuell produktdokumentation.",
        },
        {
          question: "Passar produkterna barn?",
          answer:
            "Sortimentet är framtaget som vardagsvård för den som tränar och duschar ofta. Vid känslig hud eller osäkerhet: följ märkning och rådfråga apotek vid behov.",
        },
      ],
      cta: { href: "/om-oss", label: "Om Roots" },
    },
    en: {
      title: "Natural Nordic hair care: what does it actually mean?",
      description:
        "“Natural” is used loosely in beauty. How Roots reads the word, why Nordic everyday life is hard on hair and how to choose from the range.",
      sections: [
        {
          heading: "Natural — without fluff",
          paragraphs: [
            "The word “natural” is used lightly in beauty. For Roots it means concrete choices: low-sulphate surfactants where they fit, no silicones or parabens in how we talk about the range, and actives like [SyriCalm®](/guider/syricalm) with a clear origin in reed and Poria.",
            "We do not promise that everything in the bottle is “100% wild-harvested”. We promise a formula that feels honest in the mirror and in the changing room.",
          ],
        },
        {
          heading: "Nordic everyday life, Nordic routine",
          paragraphs: [
            "Cold climate, hats half the year, indoor air and training — Nordic everyday life is hard on hair and skin. That is why the focus is on balance and moisture rather than aggressive “detox” every morning.",
            "See [Scalp in balance](/guider/harbotten) and [Routine after training](/guider/rutin-efter-traning).",
          ],
        },
        {
          heading: "Club fundraising is part of the product",
          paragraphs: [
            "Roots is sold through clubs. Part of every purchase goes back to the team according to the 35% model. That makes hair care more than a bottle in the shower — it also becomes a way to support local sport and community clubs.",
            "Read [How it works](/sa-har-gar-det-till) or [What is club fundraising?](/guider/foreningsforsaljning).",
          ],
        },
        {
          heading: "How you choose in the range",
          paragraphs: [
            "Start with [shampoo](/produkter/shampoo) and [conditioner](/produkter/conditioner), add [body wash](/produkter/body-wash) if you want the same feel on your skin, or take the [Premium pack](/produkter/paket). Prices are updated on the product pages.",
            "Curious about the ingredients? Continue to [MultiMoist / Beta Vulgaris](/guider/multimoist).",
          ],
        },
        {
          heading: "Transparency before trends",
          paragraphs: [
            "Good hair-care communication makes it easier to make a considered choice. That is why Roots describes ingredients and product experience with cosmetic words like cleansing, moisture and comfort, instead of borrowing medical claims. It is also more consistent with how a product is actually used day to day.",
            "When you choose a product you can start from your routine, not a label. [Shampoo](/produkter/shampoo) fits the wash step, [conditioner](/produkter/conditioner) complements the lengths and [body wash](/produkter/body-wash) is for washing your body. If you want to support a team at the same time, you can do so through the club's shop.",
            "Nordic feel for us also means restraint: clear choices, few exaggerations and products that are easy to use after a normal day, work and training. Always read the product information if you want to know exactly what is in the routine you choose. See current prices on the product page when you want to compare options.",
          ],
        },
      ],
      faqs: [
        {
          question: "Is Roots certified organic?",
          answer:
            "We communicate formula and feel based on our chosen ingredients. For certification questions — contact us and we will point you to current product documentation.",
        },
        {
          question: "Do the products suit children?",
          answer:
            "The range is developed as everyday care for people who train and shower often. For sensitive skin or uncertainty: follow labelling and ask a pharmacist if needed.",
        },
      ],
      cta: { href: "/om-oss", label: "About Roots" },
    },
  },
  "rutin-efter-traning": {
    sv: {
      title: "Duschrutin efter träning: tre steg för hår och hud",
      description:
        "En rutin som är snabb nog att bli av och snäll nog att upprepas. Tre steg i duschen, rätt vattentemperatur och när det räcker att skölja.",
      sections: [
        {
          heading: "Varför efter träning är ett eget kapitel",
          paragraphs: [
            "Svett, salt, solskydd, hjälm och tvätt i hast — efter träning är både hårbotten och hud mer utsatta. En bra rutin behöver vara snabb nog att faktiskt bli av, och snäll nog att orka upprepas flera gånger i veckan.",
            "Torka håret försiktigt genom att krama med handduken i stället för att gnugga hårt. Det är en enkel detalj som många upplever ger en mjukare känsla, särskilt när dusch och träning är återkommande delar av veckan.",
          ],
        },
        {
          heading: "Tre steg i duschen",
          paragraphs: [
            "1) [Body wash](/produkter/body-wash) på kroppen — krämigt lödder, ingen känsla av uttorkning. 2) [Schampo](/produkter/shampoo) i hårbotten, massera kort, skölj. 3) [Balsam](/produkter/conditioner) på längderna om håret behöver det; botten behöver sällan lika mycket.",
            "Aktuellt pris och storlekar syns på produktsidorna. Många lag säljer [Premiumpaket](/produkter/paket) just för den här rutinen.",
          ],
        },
        {
          heading: "Temperatur, tid och frekvens",
          paragraphs: [
            "Ljummet vatten räcker ofta. Skållhett vatten kan förstärka torrhetskänsla. Om du tränar dagligen: överväg om varje pass verkligen kräver full schampotvätt, eller om sköljning + body wash räcker vissa dagar.",
            "Mer om mild tvätt: [Sulfatsnålt schampo](/guider/sulfatsnalt-schampo). Mer om botten: [Hårbotten i balans](/guider/harbotten).",
          ],
        },
        {
          heading: "Kopplingen till laget",
          paragraphs: [
            "När hela laget pratar samma rutin blir försäljningen mer naturlig — särskilt i [fotboll](/guider/for-fotbollslag) och [ishockey](/guider/for-ishockeylag). Du delar din [personliga shop](/guider/personlig-shop), laget får sin andel, och produkten används på riktigt.",
            "Kom igång via [Så här går det till](/sa-har-gar-det-till) eller [boka demo](/kontakt?intent=demo).",
          ],
        },
        {
          heading: "Gör rutinen möjlig även på trötta dagar",
          paragraphs: [
            "Efter ett sent träningspass är det sällan rätt tillfälle för en avancerad ritual. Förbered i stället väskan med det du använder och bestäm en enkel ordning som fungerar i hallens dusch. Det viktigaste är att du lämnar träningen ren och bekväm, utan att överbehandla hår eller hud.",
            "På vilodagar kan samma produkter fortfarande vara en del av vardagen, men behovet kan se annorlunda ut. Anpassa mängd och frekvens efter din träning, ditt hår och din hud. För en sammanhållen rutin, utforska [Roots produkter](/produkter) eller [Premiumpaket](/produkter/paket).",
          ],
        },
      ],
      faqs: [
        {
          question: "Måste jag använda balsam efter varje träning?",
          answer:
            "Nej. Anpassa efter hårets längd och känsla. Kort hår behöver ofta mindre; långt eller färgat hår mer.",
        },
        {
          question: "Kan jag ha produkterna i väskan till hallen?",
          answer:
            "Ja, 250 ml-formatet är praktiskt i träningsväskan. Tänk på hallens regler kring glas/plast i duschen.",
        },
        {
          question: "Ersätter body wash ansiktstvätt?",
          answer:
            "Body wash är tänkt för kroppen. Ansiktet har ofta egna behov — använd det som passar din hud.",
        },
      ],
      cta: { href: "/produkter/paket", label: "Se Premiumpaket" },
    },
    en: {
      title: "Shower after training: three steps for hair and skin",
      description:
        "A routine quick enough to actually happen and gentle enough to repeat. Three steps in the shower, the right water temperature and when a rinse is enough.",
      sections: [
        {
          heading: "Why after training is its own chapter",
          paragraphs: [
            "Sweat, salt, sunscreen, helmet and washing in a hurry — after training both scalp and skin are more exposed. A good routine needs to be quick enough to actually happen, and kind enough to repeat several times a week.",
            "Dry hair gently by squeezing with the towel instead of rubbing hard. It is a simple detail many find leaves a softer feel, especially when shower and training are recurring parts of the week.",
          ],
        },
        {
          heading: "Three steps in the shower",
          paragraphs: [
            "1) [Body wash](/produkter/body-wash) on the body — creamy lather, no stripped feel. 2) [Shampoo](/produkter/shampoo) on the scalp, massage briefly, rinse. 3) [Conditioner](/produkter/conditioner) on the lengths if hair needs it; the scalp rarely needs as much.",
            "Current prices and sizes show on the product pages. Many teams sell the [Premium pack](/produkter/paket) exactly for this routine.",
          ],
        },
        {
          heading: "Temperature, time and frequency",
          paragraphs: [
            "Lukewarm water is often enough. Scalding hot water can amplify a dry feel. If you train daily: consider whether every session really needs a full shampoo wash, or whether rinsing + body wash is enough some days.",
            "More on gentle washing: [Low-sulphate shampoo](/guider/sulfatsnalt-schampo). More on the scalp: [Scalp in balance](/guider/harbotten).",
          ],
        },
        {
          heading: "The link to the team",
          paragraphs: [
            "When the whole team shares the same routine, selling becomes more natural — especially in [football](/guider/for-fotbollslag) and [ice hockey](/guider/for-ishockeylag). You share your [personal shop](/guider/personlig-shop), the team gets its share, and the product is used for real.",
            "Get started with [How it works](/sa-har-gar-det-till) or [book a demo](/kontakt?intent=demo).",
          ],
        },
        {
          heading: "Make the routine possible even on tired days",
          paragraphs: [
            "After a late training session it is rarely the right time for an advanced ritual. Instead pack your bag with what you use and decide a simple order that works in the sports hall shower. The most important thing is that you leave training clean and comfortable, without over-treating hair or skin.",
            "On rest days the same products can still be part of everyday life, but the need may look different. Adapt amount and frequency to your training, hair and skin. For a coherent routine, explore [Roots products](/produkter) or the [Premium pack](/produkter/paket).",
          ],
        },
      ],
      faqs: [
        {
          question: "Do I have to use conditioner after every training?",
          answer:
            "No. Adapt to hair length and feel. Short hair often needs less; long or coloured hair more.",
        },
        {
          question: "Can I take the products in my training bag?",
          answer:
            "Yes, the 250 ml format is practical in a training bag. Check the venue's rules about glass/plastic in the shower.",
        },
        {
          question: "Does body wash replace face wash?",
          answer:
            "Body wash is intended for the body. The face often has its own needs — use what suits your skin.",
        },
      ],
      cta: { href: "/produkter/paket", label: "See the Premium pack" },
    },
  },
} satisfies Record<string, Record<SourceLocale, GuideCopy>>;
export type GuideTextsTexts = Texts<typeof guideTextsSource>;
export const guideTexts = withTranslations("guideTexts", guideTextsSource);

export type GuideSlug = keyof typeof guideTextsSource;

export const guideDefinitions: GuideDefinition[] = [
  {
    slug: "foreningsforsaljning",
    publishedAt: "2026-03-01",
    updatedAt: "2026-12-12",
    category: "forening",
    heroImage: "/images/roots-collection-studio-s.jpg",
    relatedSlugs: [
      "personlig-shop",
      "hur-mycket-tjanar-foreningen",
      "sa-fungerar-roots",
    ],
  },
  {
    slug: "sa-fungerar-roots",
    publishedAt: "2026-03-01",
    updatedAt: "2026-12-12",
    category: "forening",
    heroImage: "/images/sport/basket-foto-2.jpg",
    relatedSlugs: [
      "personlig-shop",
      "hur-mycket-tjanar-foreningen",
      "tips-till-saljare",
    ],
  },
  {
    slug: "hur-mycket-tjanar-foreningen",
    publishedAt: "2026-03-05",
    updatedAt: "2026-08-01",
    category: "forening",
    heroImage: "/images/sport/friidrott-foto.jpg",
    relatedSlugs: [
      "sa-fungerar-roots",
      "foreningsforsaljning",
      "personlig-shop",
    ],
  },
  {
    slug: "personlig-shop",
    publishedAt: "2026-03-10",
    updatedAt: "2026-12-12",
    category: "forening",
    heroImage: "/images/sport/tennis-foto-2.jpg",
    relatedSlugs: [
      "tips-till-saljare",
      "sa-fungerar-roots",
      "for-fotbollslag",
    ],
  },
  {
    slug: "tips-till-saljare",
    publishedAt: "2026-03-12",
    updatedAt: "2026-08-01",
    category: "forening",
    heroImage: "/images/sport/gymnastik-foto.jpg",
    relatedSlugs: [
      "personlig-shop",
      "hur-mycket-tjanar-foreningen",
      "foreningsforsaljning",
    ],
  },
  {
    slug: "for-fotbollslag",
    publishedAt: "2026-03-20",
    updatedAt: "2026-08-01",
    category: "sport",
    heroImage: "/images/sport/fotboll-match-foto.jpg",
    relatedSlugs: [
      "for-ishockeylag",
      "personlig-shop",
      "hur-mycket-tjanar-foreningen",
    ],
  },
  {
    slug: "for-ishockeylag",
    publishedAt: "2026-03-20",
    updatedAt: "2026-12-12",
    category: "sport",
    heroImage: "/images/sport/ishockey-foto.jpg",
    relatedSlugs: [
      "for-fotbollslag",
      "rutin-efter-traning",
      "sa-fungerar-roots",
    ],
  },
  {
    slug: "syricalm",
    publishedAt: "2026-04-01",
    updatedAt: "2026-08-01",
    category: "ingrediens",
    heroImage: "/images/roots-shampoo-studio-s.jpg",
    relatedSlugs: [
      "harbotten",
      "multimoist",
      "naturlig-harvard-norden",
    ],
  },
  {
    slug: "multimoist",
    publishedAt: "2026-04-05",
    updatedAt: "2026-08-01",
    category: "ingrediens",
    heroImage: "/images/roots-conditioner-studio-w.jpg",
    relatedSlugs: [
      "syricalm",
      "sulfatsnalt-schampo",
      "rutin-efter-traning",
    ],
  },
  {
    slug: "harbotten",
    publishedAt: "2026-04-10",
    updatedAt: "2026-08-01",
    category: "harvard",
    heroImage: "/images/sport/simidrott-foto-2.jpg",
    relatedSlugs: [
      "syricalm",
      "sulfatsnalt-schampo",
      "rutin-efter-traning",
    ],
  },
  {
    slug: "sulfatsnalt-schampo",
    publishedAt: "2026-04-12",
    updatedAt: "2026-08-01",
    category: "harvard",
    heroImage: "/images/roots-shampoo-lifestyle-s.jpg",
    relatedSlugs: [
      "harbotten",
      "syricalm",
      "naturlig-harvard-norden",
    ],
  },
  {
    slug: "naturlig-harvard-norden",
    publishedAt: "2026-04-15",
    updatedAt: "2026-08-01",
    category: "harvard",
    heroImage: "/images/roots-collection-studio-s.jpg",
    relatedSlugs: [
      "syricalm",
      "sulfatsnalt-schampo",
      "foreningsforsaljning",
    ],
  },
  {
    slug: "rutin-efter-traning",
    publishedAt: "2026-04-18",
    updatedAt: "2026-08-01",
    category: "harvard",
    heroImage: "/images/sport/budo-foto.jpg",
    relatedSlugs: [
      "for-fotbollslag",
      "for-ishockeylag",
      "sulfatsnalt-schampo",
    ],
  },
];

function localizeGuide(def: GuideDefinition, locale: Locale): Guide {
  const copy: GuideCopy = guideTexts[def.slug][locale];
  return {
    slug: def.slug,
    publishedAt: def.publishedAt,
    updatedAt: def.updatedAt,
    category: def.category,
    heroImage: def.heroImage,
    relatedSlugs: def.relatedSlugs,
    title: copy.title,
    description: copy.description,
    sections: copy.sections,
    faqs: copy.faqs,
    cta: copy.cta,
  };
}

export function getGuides(locale: Locale = "sv"): Guide[] {
  return guideDefinitions.map((def) => localizeGuide(def, locale));
}

export function getGuide(
  slug: string,
  locale: Locale = "sv"
): Guide | undefined {
  const def = guideDefinitions.find((g) => g.slug === slug);
  return def ? localizeGuide(def, locale) : undefined;
}

/** Swedish guides — prefer getGuides(locale) for locale-aware pages. */
export const guides: Guide[] = getGuides("sv");

export const GUIDE_SLUGS: string[] = guideDefinitions.map((g) => g.slug);
