import { TEXT_AREAS } from "@/i18n/text-area";
import { isTranslatedLocale, textPack } from "@/i18n/text-pack";

/** Språkpaketen, `/texter/da-publik.js`. Se `i18n/text-pack.ts`. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ fil: string }> }
): Promise<Response> {
  const { fil } = await params;
  const [locale, area] = fil.replace(/\.js$/, "").split("-");
  const known = TEXT_AREAS.find((a) => a === area);
  if (!fil.endsWith(".js") || !isTranslatedLocale(locale) || !known) {
    return new Response("Not found", { status: 404 });
  }
  const { body, version } = textPack(locale, known);
  const asked = new URL(request.url).searchParams.get("v");
  return new Response(body, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      // Under en deploy kan en ny sida fråga den gamla servern. Då får svaret
      // inte sparas under den nya versionens adress.
      "cache-control":
        asked === version ? "public, max-age=31536000, immutable" : "no-store",
    },
  });
}
