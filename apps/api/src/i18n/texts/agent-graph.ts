import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Texterna på agentens karta. Formen och kopplingarna ligger i `lib/orchestrator/graph.ts`. */
const agentGraphSource = {
  layers: {
    ingress: { sv: "Ingång", en: "Entry" },
    brain: { sv: "Agenten", en: "The agent" },
    roles: { sv: "Roller", en: "Roles" },
    spine: { sv: "Ryggrad", en: "Backbone" },
    outbound: { sv: "Ut", en: "Out" },
  },
  nodes: {
    public: {
      sv: { label: "Publik", blurb: "Det besökaren ser utan konto." },
      en: { label: "Public", blurb: "What a visitor sees without an account." },
    },
    auth: {
      sv: { label: "Auth", blurb: "Session, roll och preview-gate." },
      en: { label: "Auth", blurb: "Session, role and preview gate." },
    },
    shop: {
      sv: { label: "Shop", blurb: "Produkter, kassa och Stripe." },
      en: { label: "Shop", blurb: "Products, checkout and Stripe." },
    },
    fundraising: {
      sv: { label: "Insamling", blurb: "Förening, lag och min-shop." },
      en: { label: "Fundraising", blurb: "Club, team and seller shop." },
    },
    portal: {
      sv: { label: "Portal", blurb: "Klubb- och säljardashboard." },
      en: { label: "Portal", blurb: "Club and sales dashboard." },
    },
    admin: {
      sv: { label: "Admin", blurb: "Intern admin, OS-tavla och grindar." },
      en: { label: "Admin", blurb: "Internal admin, OS board and gates." },
    },
    email: {
      sv: { label: "Mejl", blurb: "Transaktionsmejl. Respektera FEATURE_EMAIL_DISABLED." },
      en: { label: "Email", blurb: "Transactional emails. Respect FEATURE_EMAIL_DISABLED." },
    },
    money: {
      sv: { label: "Pengar", blurb: "35 %, Stripe, utbetalning, Fortnox. Alltid grind." },
      en: { label: "Money", blurb: "35%, Stripe, payout, Fortnox. Always gated." },
    },
  },
  edges: {
    "public-auth": { sv: "logga in", en: "sign in" },
    "public-shop": { sv: "köp", en: "buy" },
    "auth-fundraising": { sv: "förening", en: "club" },
    "auth-portal": { sv: "klubb / sälj", en: "club / sales" },
    "auth-admin": { sv: "intern", en: "internal" },
    "fundraising-email": { sv: "inbjudan", en: "invitation" },
    "fundraising-money": { sv: "35 %", en: "35%" },
    "shop-money": { sv: "Stripe", en: "Stripe" },
    "admin-email": { sv: "larm", en: "alerts" },
    "admin-money": { sv: "utbetalning", en: "payout" },
  },
  playbooks: {
    "supporter-buy": {
      sv: {
        title: "Supporter köper",
        blurb: "Besökaren går från sajten till kassan.",
        steps: [
          "Landar på produktsidan.",
          "Stripe tar betalt.",
          "Order och ev. föreningsandel.",
        ],
      },
      en: {
        title: "A supporter buys",
        blurb: "The visitor goes from the site to checkout.",
        steps: [
          "Lands on the product page.",
          "Stripe takes payment.",
          "Order and any club share.",
        ],
      },
    },
    "club-campaign": {
      sv: {
        title: "Förening säljer",
        blurb: "Förening, lag och säljare driver en kampanj.",
        steps: [
          "Registrerar eller loggar in.",
          "Roll: förening / lag / säljare.",
          "Inbjudan till säljare.",
          "Intäkt med 35 % till klubben.",
        ],
      },
      en: {
        title: "A club sells",
        blurb: "Club, team and sellers run a campaign.",
        steps: [
          "Registers or signs in.",
          "Role: club / team / seller.",
          "Invitation to sellers.",
          "Revenue, with 35% to the club.",
        ],
      },
    },
    payout: {
      sv: {
        title: "Utbetalning",
        blurb: "Människa markerar utbetald. Aldrig en Hand.",
        steps: [
          "Kampanjen har sålt.",
          "Kön syns i admin.",
          "irreversible — Fortnox / bank.",
        ],
      },
      en: {
        title: "Payout",
        blurb: "A person marks it as paid out. Never a Hand.",
        steps: [
          "The campaign has sold.",
          "The queue shows in admin.",
          "irreversible: Fortnox / bank.",
        ],
      },
    },
  },
} as const;
export type AgentGraphTexts = Texts<typeof agentGraphSource>;
export const agentGraph = withTranslations("agentGraph", agentGraphSource);
