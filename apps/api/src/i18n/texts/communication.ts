import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/** Färdiga texter som lagledaren och säljaren själva skickar vidare (sms och mejl). */
const communicationSource = {
  invite: {
    sv: {
      sms: "Hej! {leader} bjuder in dig att sälja med {team}. Gå med här: {url}",
      subject: "Gå med i {team} — sälj med Roots",
      leaderFallback: "Lagansvarig",
      why: "Varför vi säljer: {story}",
      body: `Hej!

{leader} bjuder in dig att sälja Roots-produkter med {team}.

{why}

Kampanj: {campaign}

Klicka här för att gå med och få din personliga shop:
{url}

Det tar bara en minut att komma igång!

Med vänliga hälsningar,
{leader}`,
    },
    en: {
      sms: "Hi! {leader} invites you to sell with {team}. Join here: {url}",
      subject: "Join {team} — sell with Roots",
      leaderFallback: "Team leader",
      why: "Why we sell: {story}",
      body: `Hi!

{leader} invites you to sell Roots products with {team}.

{why}

Campaign: {campaign}

Click here to join and get your personal shop:
{url}

It only takes a minute to get started!

Kind regards,
{leader}`,
    },
  },
  shop: {
    sv: {
      sms: "Hej! Stöd {team} genom att köpa naturliga Roots-produkter via min shop: {url}",
      subject: "Köp Roots-produkter — stöd {team}",
      body: `Hej!

Jag säljer naturliga hårvårdsprodukter från Roots för att stödja {team}.

{story}

Besök min personliga shop här:
{url}

Schampo, balsam och body wash — helt utan sulfater, silikoner och parabener.

Tack för ditt stöd!
{seller}`,
    },
    en: {
      sms: "Hi! Support {team} by buying natural Roots products via my shop: {url}",
      subject: "Buy Roots products — support {team}",
      body: `Hi!

I am selling natural hair care products from Roots to support {team}.

{story}

Visit my personal shop here:
{url}

Shampoo, conditioner and body wash — free from sulphates, silicones and parabens.

Thank you for your support!
{seller}`,
    },
  },
};
export type CommunicationTexts = Texts<typeof communicationSource>;
export const communication = withTranslations("communication", communicationSource);
