import type { AgentGraphTexts } from "../texts/agent-graph";

export const agentGraph: AgentGraphTexts = {
  layers: {
    ingress: "Indgang",
    brain: "Agenten",
    roles: "Roller",
    spine: "Rygrad",
    outbound: "Ud",
  },
  nodes: {
    public: {
      label: "Offentlig",
      blurb: "Det, en besøgende ser uden konto.",
    },
    auth: {
      label: "Auth",
      blurb: "Session, rolle og preview-gate.",
    },
    shop: {
      label: "Butik",
      blurb: "Produkter, kasse og Stripe.",
    },
    fundraising: {
      label: "Indsamling",
      blurb: "Forening, hold og sælgerbutik.",
    },
    portal: {
      label: "Portal",
      blurb: "Dashboard for klub og salg.",
    },
    admin: {
      label: "Admin",
      blurb: "Intern admin, OS-tavle og godkendelsestrin.",
    },
    email: {
      label: "E-mail",
      blurb: "Transaktionsmails. Respektér FEATURE_EMAIL_DISABLED.",
    },
    money: {
      label: "Penge",
      blurb: "35 %, Stripe, udbetaling, Fortnox. Kræver altid godkendelse.",
    },
  },
  edges: {
    "public-auth": "log ind",
    "public-shop": "køb",
    "auth-fundraising": "forening",
    "auth-portal": "klub / salg",
    "auth-admin": "intern",
    "fundraising-email": "invitation",
    "fundraising-money": "35 %",
    "shop-money": "Stripe",
    "admin-email": "alarmer",
    "admin-money": "udbetaling",
  },
  playbooks: {
    "supporter-buy": {
      title: "En supporter køber",
      blurb: "Den besøgende går fra siden til kassen.",
      steps: [
        "Lander på produktsiden.",
        "Stripe tager imod betalingen.",
        "Ordre og eventuel andel til foreningen.",
      ],
    },
    "club-campaign": {
      title: "En forening sælger",
      blurb: "Forening, hold og sælgere kører en kampagne.",
      steps: [
        "Registrerer sig eller logger ind.",
        "Rolle: forening / hold / sælger.",
        "Invitation til sælgere.",
        "Indtægt med 35 % til klubben.",
      ],
    },
    payout: {
      title: "Udbetaling",
      blurb: "Et menneske markerer udbetalingen som udført. Aldrig en Hand.",
      steps: [
        "Kampagnen har solgt.",
        "Køen vises i admin.",
        "irreversibelt – Fortnox / bank.",
      ],
    },
  },
};
