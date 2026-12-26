import type { CommunicationTexts } from "../texts/communication";

export const communication: CommunicationTexts = {
  invite: {
    sms: "Hej! {leader} inviterer dig til at sælge sammen med {team}. Vær med her: {url}",
    subject: "Vær med i {team} – sælg med Roots",
    leaderFallback: "Holdleder",
    why: "Derfor sælger vi: {story}",
    body: "Hej!\n\n{leader} inviterer dig til at sælge Roots-produkter sammen med {team}.\n\n{why}\n\nKampagne: {campaign}\n\nKlik her for at være med og få din personlige butik:\n{url}\n\nDet tager kun et minut at komme i gang!\n\nVenlig hilsen\n{leader}",
  },
  shop: {
    sms: "Hej! Støt {team} ved at købe naturlige Roots-produkter i min butik: {url}",
    subject: "Køb Roots-produkter – støt {team}",
    body: "Hej!\n\nJeg sælger naturlige hårplejeprodukter fra Roots for at støtte {team}.\n\n{story}\n\nBesøg min personlige butik her:\n{url}\n\nShampoo, balsam og body wash – helt uden sulfater, silikoner og parabener.\n\nTak for din støtte!\n{seller}",
  },
};
