import type { CommunicationTexts } from "../texts/communication";

export const communication: CommunicationTexts = {
  invite: {
    sms: "Hei! {leader} inviterer deg til å selge sammen med {team}. Bli med her: {url}",
    subject: "Bli med i {team} – selg med Roots",
    leaderFallback: "Lagleder",
    why: "Hvorfor vi selger: {story}",
    body: "Hei!\n\n{leader} inviterer deg til å selge Roots-produkter sammen med {team}.\n\n{why}\n\nKampanje: {campaign}\n\nKlikk her for å bli med og få din egen butikk:\n{url}\n\nDet tar bare et minutt å komme i gang!\n\nMed vennlig hilsen\n{leader}",
  },
  shop: {
    sms: "Hei! Støtt {team} ved å kjøpe naturlige Roots-produkter i butikken min: {url}",
    subject: "Kjøp Roots-produkter – støtt {team}",
    body: "Hei!\n\nJeg selger naturlige hårpleieprodukter fra Roots for å støtte {team}.\n\n{story}\n\nBesøk butikken min her:\n{url}\n\nSjampo, balsam og body wash – helt uten sulfater, silikoner og parabener.\n\nTakk for støtten!\n{seller}",
  },
};
