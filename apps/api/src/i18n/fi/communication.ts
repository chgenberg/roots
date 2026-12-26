import type { CommunicationTexts } from "../texts/communication";

export const communication: CommunicationTexts = {
  invite: {
    sms: "Hei! {leader} kutsuu sinut myymään yhdessä joukkueen {team} kanssa. Liity tästä: {url}",
    subject: "Liity joukkueeseen {team} – myy Rootsia",
    leaderFallback: "Joukkueenjohtaja",
    why: "Miksi myymme: {story}",
    body: "Hei!\n\n{leader} kutsuu sinut myymään Roots-tuotteita yhdessä joukkueen {team} kanssa.\n\n{why}\n\nKampanja: {campaign}\n\nLiity ja saat oman kaupan klikkaamalla tästä:\n{url}\n\nAloittaminen vie vain minuutin!\n\nTerveisin\n{leader}",
  },
  shop: {
    sms: "Hei! Tue joukkuetta {team} ostamalla luonnollisia Roots-tuotteita kaupastani: {url}",
    subject: "Osta Roots-tuotteita – tue joukkuetta {team}",
    body: "Hei!\n\nMyyn Rootsin luonnollisia hiustenhoitotuotteita joukkueen {team} tukemiseksi.\n\n{story}\n\nTutustu omaan kauppaani täällä:\n{url}\n\nShampoo, hoitoaine ja suihkusaippua – täysin ilman sulfaatteja, silikoneja ja parabeeneja.\n\nKiitos tuestasi!\n{seller}",
  },
};
