import type { AgentGraphTexts } from "../texts/agent-graph";

export const agentGraph: AgentGraphTexts = {
  layers: {
    ingress: "Sisäänkäynti",
    brain: "Agentti",
    roles: "Roolit",
    spine: "Selkäranka",
    outbound: "Ulos",
  },
  nodes: {
    public: {
      label: "Julkinen",
      blurb: "Mitä kävijä näkee ilman tiliä.",
    },
    auth: {
      label: "Tunnistautuminen",
      blurb: "Istunto, rooli ja esikatseluportti.",
    },
    shop: {
      label: "Kauppa",
      blurb: "Tuotteet, kassa ja Stripe.",
    },
    fundraising: {
      label: "Varainkeruu",
      blurb: "Seura, joukkue ja oma kauppa.",
    },
    portal: {
      label: "Portaali",
      blurb: "Seuran ja myynnin koontinäkymä.",
    },
    admin: {
      label: "Ylläpito",
      blurb: "Sisäinen ylläpito, OS-taulu ja portit.",
    },
    email: {
      label: "Sähköposti",
      blurb: "Tapahtumaviestit sähköpostilla. Huomioi FEATURE_EMAIL_DISABLED.",
    },
    money: {
      label: "Raha",
      blurb: "35 %, Stripe, maksatus, Fortnox. Aina portin takana.",
    },
  },
  edges: {
    "public-auth": "kirjaudu sisään",
    "public-shop": "osto",
    "auth-fundraising": "seura",
    "auth-portal": "seura / myynti",
    "auth-admin": "sisäinen",
    "fundraising-email": "kutsu",
    "fundraising-money": "35 %",
    "shop-money": "Stripe",
    "admin-email": "hälytykset",
    "admin-money": "maksatus",
  },
  playbooks: {
    "supporter-buy": {
      title: "Tukija ostaa",
      blurb: "Kävijä siirtyy sivustolta kassalle.",
      steps: [
        "Saapuu tuotesivulle.",
        "Stripe veloittaa maksun.",
        "Tilaus ja mahdollinen seuran osuus.",
      ],
    },
    "club-campaign": {
      title: "Seura myy",
      blurb: "Seura, joukkue ja myyjät vetävät kampanjaa.",
      steps: [
        "Rekisteröityy tai kirjautuu sisään.",
        "Rooli: seura / joukkue / myyjä.",
        "Kutsu myyjille.",
        "Tuotto, josta 35 % seuralle.",
      ],
    },
    payout: {
      title: "Maksatus",
      blurb: "Ihminen merkitsee maksetuksi. Ei koskaan Käsi.",
      steps: [
        "Kampanja on tuottanut myyntiä.",
        "Jono näkyy ylläpidossa.",
        "irreversible – Fortnox / pankki.",
      ],
    },
  },
};
