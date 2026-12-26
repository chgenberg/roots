/** Filmens undertexter, `apps/web/public/film/*-<språk>.vtt`, ur ordboken `filmSubtitles`. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TranslatedLocale } from "../../packages/contracts/src/index";
import { ROOT } from "./kallor";

const NAME = "roots-film-v3";

export function writeSubtitles(locale: TranslatedLocale, textFor: (key: string) => string): void {
  const dir = join(ROOT, "apps/web/public/film");
  let index = 0;
  const vtt = readFileSync(join(dir, `${NAME}-en.vtt`), "utf8")
    .trimEnd()
    .split("\n\n")
    .map((block) => {
      const [time] = block.split("\n");
      if (!time.includes("-->")) return block;
      return `${time}\n${textFor(`webb/film-subtitles#filmSubtitles.${index++}`)}`;
    })
    .join("\n\n");
  writeFileSync(join(dir, `${NAME}-${locale}.vtt`), `${vtt}\n`);
}
