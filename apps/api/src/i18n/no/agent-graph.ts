import type { AgentGraphTexts } from "../texts/agent-graph";

export const agentGraph: AgentGraphTexts = {
  layers: {
    ingress: "Inngang",
    brain: "Agenten",
    roles: "Roller",
    spine: "Ryggrad",
    outbound: "Ut",
  },
  nodes: {
    public: {
      label: "Offentlig",
      blurb: "Det den besøkende ser uten konto.",
    },
    auth: {
      label: "Auth",
      blurb: "Økt, rolle og forhåndsvisningssperre.",
    },
    shop: {
      label: "Butikk",
      blurb: "Produkter, kasse og Stripe.",
    },
    fundraising: {
      label: "Innsamling",
      blurb: "Klubb, lag og selgerbutikk.",
    },
    portal: {
      label: "Portal",
      blurb: "Dashbord for klubb og salg.",
    },
    admin: {
      label: "Admin",
      blurb: "Intern admin, OS-tavle og sperrer.",
    },
    email: {
      label: "E-post",
      blurb: "Transaksjonsmailer. Respekter FEATURE_EMAIL_DISABLED.",
    },
    money: {
      label: "Penger",
      blurb: "35 %, Stripe, utbetaling, Fortnox. Alltid sperre.",
    },
  },
  edges: {
    "public-auth": "logg inn",
    "public-shop": "kjøp",
    "auth-fundraising": "klubb",
    "auth-portal": "klubb / salg",
    "auth-admin": "intern",
    "fundraising-email": "invitasjon",
    "fundraising-money": "35 %",
    "shop-money": "Stripe",
    "admin-email": "varsler",
    "admin-money": "utbetaling",
  },
  playbooks: {
    "supporter-buy": {
      title: "En supporter kjøper",
      blurb: "Den besøkende går fra nettsiden til kassen.",
      steps: [
        "Lander på produktsiden.",
        "Stripe tar betalt.",
        "Ordre og eventuell klubbandel.",
      ],
    },
    "club-campaign": {
      title: "Klubben selger",
      blurb: "Klubb, lag og selgere driver en kampanje.",
      steps: [
        "Registrerer seg eller logger inn.",
        "Rolle: klubb / lag / selger.",
        "Invitasjon til selgere.",
        "Inntekt med 35 % til klubben.",
      ],
    },
    payout: {
      title: "Utbetaling",
      blurb: "Et menneske merker som utbetalt. Aldri en Hand.",
      steps: [
        "Kampanjen har solgt.",
        "Køen vises i admin.",
        "irreversible – Fortnox / bank.",
      ],
    },
  },
};
