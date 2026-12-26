// P2.26 (audit 2026-05-26): tidigare fallback:ade alla
// inbjudningslänkar till localhost — i prod betydde det skadliga
// "Click here to join: http://localhost:3000/..." mail.
import { fillText, localePath, resolveCanonicalSiteUrl, type Locale } from "@roots/contracts";
import { communication } from "../i18n/texts/communication";

const SITE_URL = resolveCanonicalSiteUrl();

type ShareTexts = { sms: string; email: { subject: string; body: string } };

export function getInviteTemplate(params: {
  teamName: string;
  campaignName: string;
  story: string;
  inviteToken: string;
  leaderName: string;
  locale?: Locale;
}): ShareTexts {
  const locale = params.locale ?? "sv";
  const t = communication.invite[locale];
  const vars = {
    leader: params.leaderName,
    team: params.teamName,
    campaign: params.campaignName,
    why: params.story ? fillText(t.why, { story: params.story }) : "",
    url: `${SITE_URL}${localePath(`/registrera/saljare/${params.inviteToken}`, locale)}`,
  };
  return {
    sms: fillText(t.sms, vars),
    email: { subject: fillText(t.subject, vars), body: fillText(t.body, vars) },
  };
}

export function getShopShareTemplate(params: {
  sellerName: string;
  shopSlug: string;
  teamName: string;
  story: string;
  locale?: Locale;
}): ShareTexts {
  const locale = params.locale ?? "sv";
  const t = communication.shop[locale];
  const vars = {
    seller: params.sellerName,
    team: params.teamName,
    story: params.story,
    url: `${SITE_URL}${localePath(`/shop/${params.shopSlug}`, locale)}`,
  };
  return {
    sms: fillText(t.sms, vars),
    email: { subject: fillText(t.subject, vars), body: fillText(t.body, vars) },
  };
}
