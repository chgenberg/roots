import { fillText } from "@roots/contracts";
import {
  defaultCampaignName,
  demoCampaigns,
  demoNames,
} from "../i18n/texts/demo-data";
import { fromSwedish } from "../i18n/translations";
import type { UiLocale } from "./ui-locale";

/**
 * Demo seed content in packages/db is Swedish. In the other languages, overlay
 * known demo campaign / org / team strings so shops and portals read fully in
 * one language without mutating the DB.
 */

type DemoSlug = keyof typeof demoCampaigns;
const isDemoSlug = (slug: string | null | undefined): slug is DemoSlug =>
  !!slug && Object.hasOwn(demoCampaigns, slug);

function localizedDefaultCampaignName(locale: UiLocale, value: string): string {
  const m = /^Roots-försäljning (våren|hösten) (\d{4})$/.exec(value);
  if (!m) return value;
  const season = m[1] === "våren" ? "spring" : "autumn";
  return fillText(defaultCampaignName[locale][season], { year: m[2] });
}

function overlayString(locale: UiLocale, value: string | null | undefined): string {
  if (!value) return value ?? "";
  if (locale === "sv") return value;
  const name = fromSwedish(demoNames[locale], demoNames.sv, value);
  if (name !== value) return name;
  for (const campaign of Object.values(demoCampaigns)) {
    const text: string = fromSwedish(campaign[locale], campaign.sv, value);
    if (text !== value) return text;
  }
  return localizedDefaultCampaignName(locale, value);
}

export function localizeDemoOrgName(
  locale: UiLocale,
  name: string | null | undefined
): string {
  return overlayString(locale, name);
}

export function localizeDemoTeamName(
  locale: UiLocale,
  name: string | null | undefined
): string {
  return overlayString(locale, name);
}

export function localizeDemoCampaignFields(
  locale: UiLocale,
  campaign: {
    slug?: string | null;
    name?: string | null;
    description?: string | null;
    story?: string | null;
  }
): { name: string; description: string; story: string } {
  if (locale !== "sv" && isDemoSlug(campaign.slug)) {
    return { ...demoCampaigns[campaign.slug][locale] };
  }
  return {
    name: overlayString(locale, campaign.name),
    description: overlayString(locale, campaign.description),
    story: overlayString(locale, campaign.story),
  };
}

export function localizeDemoCampaignName(
  locale: UiLocale,
  name: string | null | undefined,
  slug?: string | null
): string {
  if (locale !== "sv" && isDemoSlug(slug)) return demoCampaigns[slug][locale].name;
  return overlayString(locale, name);
}
