import { ImageResponse } from "next/og";
import { DEFAULT_LOCALE, isLocale } from "@roots/contracts";
import { demo } from "@/i18n/dictionaries/demo";
import { tFill } from "@/i18n/format";
import { OG_SIZE, OgFrame, ogParam } from "../og-frame";
import { localeTag } from "@/i18n/config";
import { withCurrency } from "@/lib/format";

export const runtime = "edge";

export function GET(request: Request) {
  const url = new URL(request.url);
  const lang = url.searchParams.get("locale");
  const locale = isLocale(lang) ? lang : DEFAULT_LOCALE;
  const t = demo[locale];
  const club = ogParam(url, "forening", 60);
  const amount = Math.max(0, Math.min(99_999_999, Math.round(Number(ogParam(url, "belopp", 9)) || 0)));
  const n = amount.toLocaleString(localeTag(locale)).replace(/\u00a0/g, " ");
  const formatted = withCurrency(n, locale);
  const download = url.searchParams.get("ladda") === "1";

  const response = new ImageResponse(
    (
      <OgFrame>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 40, color: "#6D614D" }}>
            {club ? tFill(t.ogCalcLead, { club }) : t.ogCalcLeadNoClub}
          </div>
          <div style={{ display: "flex", fontSize: 168, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1, marginTop: 12 }}>
            {formatted}
          </div>
          <div style={{ display: "flex", fontSize: 32, marginTop: 24, color: "#6D614D" }}>{t.ogCalcBody}</div>
        </div>
      </OgFrame>
    ),
    { ...OG_SIZE }
  );

  if (download) {
    response.headers.set("Content-Disposition", 'attachment; filename="roots-kalkyl.png"');
  }
  return response;
}
