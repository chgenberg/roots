import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

type FilmCopy = {
  tab: string;
  tabLabel: string;
  title: string;
  description: string;
  close: string;
  start: string;
  replay: string;
  loadFailed: string;
};

const filmSource: Record<SourceLocale, FilmCopy> = {
  sv: {
    tab: "Så fungerar det",
    tabLabel: "Se filmen: så fungerar Roots (30 sekunder)",
    title: "Så fungerar Roots",
    description:
      "En film på 30 sekunder om hur en förening säljer Roots och får 35 % av försäljningen.",
    close: "Stäng filmen",
    start: "Kom igång",
    replay: "Se igen",
    loadFailed: "Filmen gick inte att spela upp just nu.",
  },
  en: {
    tab: "How it works",
    tabLabel: "Watch the film: how Roots works (30 seconds)",
    title: "How Roots works",
    description:
      "A 30-second film about how a club sells Roots and keeps 35% of the sales.",
    close: "Close the film",
    start: "Get started",
    replay: "Watch again",
    loadFailed: "The film could not be played right now.",
  },
};
export type FilmTexts = Texts<typeof filmSource>;
export const film = withTranslations("film", filmSource);
