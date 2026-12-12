/**
 * Publik FAQ-data för /hjalp — delas mellan klient-sidan och
 * server-side FaqJsonLd i layouten (page.tsx är "use client").
 *
 * Note: the live help page primarily uses `pages.hjalp` dictionaries;
 * this module is kept bilingual for JSON-LD / legacy imports.
 */

import type { Locale } from "@/i18n/config";

export type HelpFaq = {
  question: string;
  answer: string;
};

const PUBLIC_FAQS: Record<Locale, HelpFaq[]> = {
  sv: [
    {
      question: "Vad är Roots?",
      answer:
        "En plattform för insamlings­kampanjer där föreningar säljer produkter via personliga shopar. Köparen betalar med kort i shoppen.",
    },
    {
      question: "Hur startar vi en kampanj?",
      answer:
        "Besök kontakt-sidan eller boka demo. En av våra ASM:er kontaktar er inom 24 timmar.",
    },
    {
      question: "Vad kostar det?",
      answer:
        "Roots tar inga uppstartsavgifter — vi finansieras via marginalen på sålda produkter. Kontakta sälj för aktuell prislista.",
    },
    {
      question: "Är det GDPR-säkert?",
      answer:
        "Ja. All data lagras inom EU, betalningar hanteras av Stripe, och vi loggar alla användaråtgärder för spårbarhet.",
    },
    {
      question: "Vad är en personlig shop?",
      answer:
        "Varje säljare får en egen shopsida med länk och QR-kod. Vänner och familj beställer därifrån — köpet räknas till rätt lag och säljare i portalen. Köparen betalar med kort i shoppen, så du behöver inte ta emot några pengar.",
    },
    {
      question: "Hur mycket får föreningen?",
      answer:
        "Föreningen behåller 35 % av försäljningen enligt en fast modell. Samma siffra syns i kalkylatorn, portalen och kommunikationen utåt, så att lagledare och säljare pratar samma språk.",
    },
    {
      question: "Hur fungerar leveransen?",
      answer:
        "Kunden betalar online. Produkterna levereras samlat till föreningen eller laget när försäljningen är slut, och säljaren lämnar dem till sina kunder. Hemleverans kan erbjudas som tillval. Då väljer kunden den i kassan och betalar frakten.",
    },
    {
      question: "Vad skiljer Roots från godisförsäljning?",
      answer:
        "Godis kräver ofta lager i förväg och manuell betalning. Med Roots är beställning och betalning digitala: kunden betalar online, och produkterna levereras samlat till föreningen när försäljningen är slut. Premium hårvård kan dessutom bli en återkommande vana — inte bara en engångskampanj.",
    },
  ],
  en: [
    {
      question: "What is Roots?",
      answer:
        "A fundraising platform where clubs sell products through personal shops. The buyer pays by card in the shop.",
    },
    {
      question: "How do we start a campaign?",
      answer:
        "Visit the contact page or book a demo. One of our account managers will contact you within 24 hours.",
    },
    {
      question: "What does it cost?",
      answer:
        "Roots charges no start-up fees — we are funded through the margin on products sold. Contact sales for the current price list.",
    },
    {
      question: "Is it GDPR-safe?",
      answer:
        "Yes. All data is stored within the EU, payments are handled by Stripe, and we log user actions for auditability.",
    },
    {
      question: "What is a personal shop?",
      answer:
        "Every seller gets their own shop page with a link and QR code. Friends and family order from there — the purchase is attributed to the right team and seller in the portal. The buyer pays by card in the shop, so you never need to take any money.",
    },
    {
      question: "How much does the club keep?",
      answer:
        "The club keeps 35% of sales under a fixed model. The same figure appears in the calculator, portal and outward communication so team leaders and sellers speak the same language.",
    },
    {
      question: "How does delivery work?",
      answer:
        "The customer pays online. The products are delivered together to the club or team when the sale has ended, and the seller hands them to their customers. Home delivery may be offered as an option. The customer then chooses it at checkout and pays the shipping.",
    },
    {
      question: "How is Roots different from selling sweets?",
      answer:
        "Sweets often require stock up front and manual payment. With Roots, ordering and payment are digital: the customer pays online, and the products are delivered together to the club when the sale has ended. Premium hair care can also become a recurring habit — not just a one-off campaign.",
    },
  ],
};

/** Role-agnostic FAQ (About Roots) — indexed via FAQPage JSON-LD. */
export function getHelpPublicFaqs(locale: Locale = "sv"): HelpFaq[] {
  return PUBLIC_FAQS[locale];
}

/** @deprecated Prefer getHelpPublicFaqs(locale) */
export const HELP_PUBLIC_FAQS: HelpFaq[] = PUBLIC_FAQS.sv;
