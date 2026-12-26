import {
  LOCALE_INFO,
  LOCKED_MARGIN_PERCENT,
  fillText,
  formatPercent,
  formatSek,
  localePath,
  localeTag,
  publicSellerName,
  resolveCanonicalSiteUrl,
  vatOfGrossOre,
  type Locale,
} from "@roots/contracts";
import { emails } from "../../i18n/texts/emails";

const BRAND_COLOR = "#1C1410";
const CONTACT_EMAIL = "hej@roots.nu";

export type EmailLocale = Locale;
type Email = { subject: string; html: string };
type Vars = Record<string, string | number>;

/**
 * Text som användare skrivit in (namn, förening, lag) hamnar i mejl från
 * vår domän. Den tvättas så att ingen kan lägga in egna länkar eller HTML.
 */
function esc(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Fyll en text som ska in i HTML. Allt i `vars` tvättas; färdig HTML går i `html`. */
function fill(template: string, vars: Vars, html: Vars = {}): string {
  const escaped = Object.fromEntries(
    Object.entries(vars).map(([key, value]) => [key, esc(String(value))])
  );
  return fillText(template, { ...escaped, ...html });
}

function siteUrl(): string {
  return resolveCanonicalSiteUrl();
}

function siteHost(): string {
  try {
    return new URL(siteUrl()).host;
  } catch {
    return "roots.nu";
  }
}

const fmtMoney = (ore: number, locale: EmailLocale) => formatSek(ore / 100, locale);

/** Belopp med ören och enhet, för moms och belopp exkl. moms: 319,20 kr. */
const fmtMoneyExact = (ore: number, locale: EmailLocale) =>
  formatSek(ore / 100, locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Ett kalenderdatum (ÅÅÅÅ-MM-DD) som "15 januari 2027", utan tidszonsglidning. */
function fmtCalendarDate(isoDate: string, locale: EmailLocale): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return date.toLocaleDateString(localeTag(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function fmtDate(date: Date, locale: EmailLocale): string {
  return date.toLocaleDateString(localeTag(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Dag och klockslag i svensk tid. */
function fmtDayAndTime(date: Date, locale: EmailLocale): { day: string; time: string } {
  const zone = { timeZone: "Europe/Stockholm" } as const;
  const tag = localeTag(locale);
  return {
    day: date.toLocaleDateString(tag, { ...zone, day: "numeric", month: "long" }),
    time: date.toLocaleTimeString(tag, { ...zone, hour: "2-digit", minute: "2-digit" }),
  };
}

const heading = (text: string) =>
  `<h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${text}</h2>`;

const paragraph = (text: string, margin = "0 0 16px") =>
  `<p style="color:#444;line-height:1.6;margin:${margin}">${text}</p>`;

/** Sista stycket före knappen. */
const lastParagraph = (text: string) => paragraph(text, "0 0 24px");

const button = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">${label}</a>`;

const fineprint = (text: string) =>
  `<p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">${text}</p>`;

const smallprint = (text: string) =>
  `<p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">${text}</p>`;

const contactLink = `<a href="mailto:${CONTACT_EMAIL}" style="color:${BRAND_COLOR}">${CONTACT_EMAIL}</a>`;

const greeting = (name: string | null | undefined, locale: EmailLocale) =>
  heading(
    name
      ? fill(emails.shared[locale].helloName, { name })
      : emails.shared[locale].hello
  );

const helpLine = (locale: EmailLocale) =>
  fineprint(fill(emails.shared[locale].questions, {}, { email: contactLink }));

/**
 * För rubrikerna i en tabell. Mejlets ram tillåter brytning mitt i ord, och
 * då blir kolumnen så smal på mobilen att rubrikerna delas ("Sälja-re").
 */
const WHOLE_WORDS = "word-break:normal;overflow-wrap:normal";

function wrap(content: string, locale: EmailLocale = "sv"): string {
  const url = siteUrl();
  const host = siteHost();
  // MASTERPLAN_01 KC7: e-postfötter måste innehålla full legal-identity
  // (bokföringslagen + e-handelslagen). Org.nr + momsreg.nr hårdkodas
  // medvetet för att matcha legal-identity-block.tsx — det är publik
  // information och får aldrig variera mellan miljöer.
  return `<!DOCTYPE html>
<html lang="${LOCALE_INFO[locale].htmlLang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f9f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9f7f5;padding:32px 16px">
<tr><td align="center">
<table width="100%" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08)">
<tr><td style="background:${BRAND_COLOR};padding:24px 32px;text-align:center">
  <span style="color:#fff;font-size:20px;font-weight:700;letter-spacing:0.5px">Roots</span>
</td></tr>
<tr><td style="padding:32px;word-break:break-word;overflow-wrap:anywhere">${content}</td></tr>
<tr><td style="padding:16px 32px 24px;text-align:center;color:#999;font-size:12px;line-height:1.6">
  <strong style="color:#666">Ourroots AB</strong><br>
  Mossängsvägen 4, 429 34 Kullavik<br>
  ${emails.shared[locale].orgNumber}<br>
  <a href="${url}" style="color:#999">${host}</a> · <a href="mailto:${CONTACT_EMAIL}" style="color:#999">${CONTACT_EMAIL}</a>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

export function welcomeEmail(
  name: string,
  role: string,
  locale: EmailLocale = "sv",
  /** Säljare under 18: butiken är stängd tills vårdnadshavaren har svarat. */
  opts: { awaitingGuardian?: boolean } = {}
): Email {
  const t = emails.welcome[locale];
  const registeredAs =
    role === "ASSOCIATION_ADMIN"
      ? t.asAssociation
      : role === "TEAM_LEADER"
        ? t.asLeader
        : t.asSeller;
  // MASTERPLAN_01 KC3.2: /logga-in routar 404 i Next-appen. Den enda
  // login-route som finns är /login. Sellers får dessutom en
  // shortcut till sin nya butik så de inte behöver navigera manuellt.
  const link = `<a href="${siteUrl()}${localePath("/min-shop", locale)}" style="color:${BRAND_COLOR}">${t.myShop}</a>`;
  const sellerShortcut =
    role === "SELLER"
      ? `<p style="color:#444;line-height:1.6;margin:16px 0 0;font-size:13px">${fill(
          opts.awaitingGuardian ? t.shopAwaitingGuardian : t.shop,
          {},
          { link }
        )}</p>`
      : "";

  return {
    subject: fillText(t.subject, { name }),
    html: wrap(
      `
      ${heading(fill(t.heading, { name }))}
      ${paragraph(registeredAs)}
      ${lastParagraph(t.intro)}
      ${button(`${siteUrl()}${localePath("/login", locale)}`, t.signIn)}
      ${sellerShortcut}
    `,
      locale
    ),
  };
}

type DeliveryAddress = {
  line1: string | null;
  line2: string | null;
  postalCode: string | null;
  city: string | null;
};

/** Adressen på en rad, tvättad. Tom när inget är ifyllt. */
function addressLine(address: DeliveryAddress | null | undefined): string {
  if (!address) return "";
  return [
    address.line1,
    address.line2,
    [address.postalCode, address.city].filter(Boolean).join(" "),
  ]
    .filter((part): part is string => !!part && part.trim().length > 0)
    .map((part) => esc(part.trim()))
    .join(", ");
}

export function orderConfirmationEmail(params: {
  customerName: string;
  orderId: string;
  totalOre: number;
  shopSlug: string;
  items: Array<{ name: string; qty: number; unitPriceOre: number }>;
  /** Frakt vid hemleverans. Visas som egen rad när kunden betalat frakt. */
  shippingOre?: number;
  /** Samlad leverans via laget (BULK) eller hemleverans (DIRECT). */
  deliveryType?: "BULK" | "DIRECT";
  /** Adressen vid hemleverans. */
  shippingAddress?: DeliveryAddress | null;
  /** Säljarens förnamn och initial (`publicSellerName`), aldrig hela namnet. */
  sellerName?: string | null;
  teamName?: string | null;
  associationName?: string | null;
  /** Kampanjens leveransdatum till laget (ÅÅÅÅ-MM-DD), när det är satt och inte passerat. */
  deliveryDate?: string | null;
  /**
   * P1.5 (audit 2026-05-26): signerad token som låser order-status-
   * länken till just den här kunden. Utan token är endpointen 401:ad.
   */
  viewToken: string;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const orderShortId = params.orderId.slice(0, 8);
  // MASTERPLAN_01 KC4: explicit momsrad. Svensk standardmoms 25 % på
  // hårvård. Moms och belopp exkl. moms visas med ören.
  const vatOre = vatOfGrossOre(params.totalOre);
  const totalExVatOre = params.totalOre - vatOre;
  const url = siteUrl();
  const orderPath = localePath(
    `/shop/${params.shopSlug}/order/${params.orderId}`,
    locale
  );
  const orderUrl = `${url}${orderPath}?t=${encodeURIComponent(params.viewToken)}`;
  const termsPath = localePath("/villkor", locale);
  const termsLink = `<a href="${url}${termsPath}" style="color:#888">${url.replace(/^https?:\/\//, "")}${termsPath}</a>`;
  const shippingOre = params.shippingOre ?? 0;
  const t = emails.orderConfirmation[locale];
  const shared = emails.shared[locale];

  const cell = "padding:4px 0;color:#666;font-size:13px";
  const row = (label: string, value: string) =>
    `<tr>
          <td style="${cell};vertical-align:top;padding-right:12px;${WHOLE_WORDS}">${label}</td>
          <td style="${cell};text-align:right">${value}</td>
        </tr>`;

  const itemRows = params.items
    .map(
      (item) =>
        `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #eee;color:#444;font-size:14px">${esc(item.name)}</td>
          <td style="padding:8px 0;border-bottom:1px solid #eee;color:#444;font-size:14px;text-align:center">${item.qty}</td>
          <td style="padding:8px 0;border-bottom:1px solid #eee;color:#444;font-size:14px;text-align:right">${fmtMoney(item.unitPriceOre * item.qty, locale)}</td>
        </tr>`
    )
    .join("");

  // Vem kunden köpte av och hur beställningen kommer fram.
  const addressText = addressLine(params.shippingAddress);
  const deliveryText =
    params.deliveryType === "DIRECT"
      ? addressText
        ? fillText(t.directTo, { address: addressText })
        : t.direct
      : t.bulk;
  const deliveryDate =
    params.deliveryType !== "DIRECT" && params.deliveryDate
      ? fmtCalendarDate(params.deliveryDate, locale)
      : null;
  const supports = [...new Set([params.teamName, params.associationName])]
    .filter((name): name is string => !!name)
    .map(esc)
    .join(", ");
  const detailRows = [
    params.sellerName ? row(t.seller, esc(params.sellerName)) : "",
    supports ? row(t.supports, supports) : "",
    params.deliveryType ? row(t.delivery, deliveryText) : "",
    deliveryDate ? row(t.deliveryDate, deliveryDate) : "",
  ].join("");
  const details = detailRows
    ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;border-top:1px solid #eee;padding-top:8px">
        ${detailRows}
      </table>`
    : "";

  return {
    subject: `${t.subject} — ${orderShortId}`,
    html: wrap(
      `
      ${heading(fill(t.thanks, { name: params.customerName }))}
      <p style="color:#444;line-height:1.6;margin:0 0 8px">
        ${shared.orderNumber}: <strong>${orderShortId}</strong>
      </p>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0">
        <tr style="border-bottom:2px solid #eee">
          <th style="text-align:left;padding:8px 0;font-size:13px;color:#888;${WHOLE_WORDS}">${t.product}</th>
          <th style="text-align:center;padding:8px 0;font-size:13px;color:#888;${WHOLE_WORDS}">${t.qty}</th>
          <th style="text-align:right;padding:8px 0 8px 8px;font-size:13px;color:#888;${WHOLE_WORDS}">${t.sum}</th>
        </tr>
        ${itemRows}
      </table>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px">
        ${shippingOre > 0 ? row(t.shipping, fmtMoney(shippingOre, locale)) : ""}
        ${row(t.exVat, fmtMoneyExact(totalExVatOre, locale))}
        ${row(fillText(t.vat, { percent: formatPercent(25, locale) }), fmtMoneyExact(vatOre, locale))}
        <tr style="border-top:1px solid #eee">
          <td style="padding:10px 0 0;color:${BRAND_COLOR};font-size:16px;font-weight:700">${t.totalPaid}</td>
          <td style="padding:10px 0 0;text-align:right;color:${BRAND_COLOR};font-size:16px;font-weight:700">${fmtMoney(params.totalOre, locale)}</td>
        </tr>
      </table>
      ${details}
      ${button(orderUrl, t.viewOrder)}
      <p style="color:#888;font-size:12px;line-height:1.6;margin:24px 0 0">
        ${fill(t.withdrawal, {}, { link: termsLink })}
      </p>
    `,
      locale
    ),
  };
}

/**
 * MASTERPLAN_01 KC3.3: invite-email till en utsedd lagansvarig. Skickas
 * direkt från `association.post(/team-invites)` när admin angett en
 * `invitedEmail`. Tonen: kort förklaring av rollen → tydligt CTA.
 *
 * `inviterName` och `orgName` brukas för att personalisera "från vem"
 * — sänker risken att tas för spam. `inviteUrl` är en absolut URL
 * eftersom mail-klienter inte tolkar relativa länkar.
 */
export function teamLeaderInviteEmail(params: {
  inviterName: string;
  orgName: string;
  campaignName: string;
  teamName: string;
  inviteUrl: string;
  expiresAt: Date;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.teamLeaderInvite[locale];
  const vars = {
    inviter: params.inviterName,
    org: params.orgName,
    campaign: params.campaignName,
    team: params.teamName,
  };

  return {
    subject: fillText(t.subject, vars),
    html: wrap(
      `
      ${heading(fill(t.heading, vars))}
      ${paragraph(fill(t.invited, vars))}
      ${lastParagraph(t.role)}
      ${button(params.inviteUrl, t.button)}
      ${fineprint(fill(t.validUntil, { date: fmtDate(params.expiresAt, locale) }))}
    `,
      locale
    ),
  };
}

/**
 * MASTERPLAN_01 KC3.7: bekräftelse till föreningsadmin när en TL har
 * claimat en invite. Stänger feedback-loopen så assoc-admin slipper
 * pinga lagledaren manuellt och fråga "har du registrerat dig?".
 */
export function teamLeaderClaimedEmail(params: {
  adminName: string;
  leaderName: string;
  leaderEmail: string;
  teamName: string;
  campaignName: string;
  teamUrl: string;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.teamLeaderClaimed[locale];
  const vars = {
    name: params.adminName,
    leader: params.leaderName,
    email: params.leaderEmail,
    team: params.teamName,
    campaign: params.campaignName,
  };

  return {
    subject: fillText(t.subject, vars),
    html: wrap(
      `
      ${heading(fill(t.heading, vars))}
      ${paragraph(fill(t.accepted, vars))}
      ${lastParagraph(t.next)}
      ${button(params.teamUrl, t.button)}
    `,
      locale
    ),
  };
}

/**
 * MASTERPLAN_01 KC1.5: notifiera assoc-admin när en utbetalning
 * (= deras föreningsandel av kampanjförsäljningen) har markerats som
 * betald. Tonen ska vara *kvitto* — bekräftande, inte tjatigt: "klart,
 * pengarna är på väg / på ditt konto".
 *
 * `paymentReference` är optionellt — det visas bara om admin angav
 * en bank-referens när de markerade payouten PAID (typiskt OCR-nr
 * eller fakturanummer).
 */
export function payoutPaidEmail(params: {
  adminName: string;
  orgName: string;
  campaignName: string;
  /** Lagets namn: föreningen får ett mejl per lag. */
  teamName?: string | null;
  amountOre: number;
  paidAt: Date;
  paymentReference?: string | null;
  payoutsUrl: string;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.payoutPaid[locale];
  // Med ören: det är exakt det beloppet som förts över.
  const amount = fmtMoneyExact(params.amountOre, locale);
  const date = fmtDate(params.paidAt, locale);
  const vars = {
    amount,
    date,
    name: params.adminName,
    org: params.orgName,
    campaign: params.campaignName,
    about: [params.teamName, params.campaignName].filter(Boolean).join(", "),
  };
  const row = (label: string, value: string, label_ = "", value_ = "") =>
    `<tr>
          <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS}${label_}">${label}</td>
          <td style="padding:12px 16px;text-align:right${value_}">${value}</td>
        </tr>`;
  const line = ";border-top:1px solid #eee";

  return {
    subject: fillText(t.subject, vars),
    html: wrap(
      `
      ${heading(fill(t.heading, vars))}
      ${paragraph(fill(t.paid, vars))}
      <table style="width:100%;border-collapse:collapse;margin:0 0 24px;background:#f9f7f5;border-radius:8px">
        ${params.teamName ? row(t.team, esc(params.teamName), "", ";font-weight:600") : ""}
        ${row(t.amount, amount, "", ";font-weight:600")}
        ${row(t.date, date, line, line)}
        ${
          params.paymentReference
            ? row(t.reference, esc(params.paymentReference), line, `${line};font-family:monospace`)
            : ""
        }
      </table>
      ${lastParagraph(t.transferred)}
      ${button(params.payoutsUrl, t.button)}
    `,
      locale
    ),
  };
}

/**
 * MASTERPLAN_01 KC2.7: bekräftelse-email när användaren har begärt
 * radering av sitt konto. Tonen ska vara *informativ* — ingen guilt-
 * trip, men tydlig om vad som händer härnäst och att ångerlänken
 * fungerar i hela 14-dagars-fönstret. GDPR-art. 17 kräver att
 * användaren har en transparent dokumentation av request:en.
 *
 * `cancelUrl` är en magisk-token-länk så användaren INTE behöver
 * logga in för att ångra (logotypen kan ha makulerats av en hackare
 * som inte vet lösenordet — användaren ska kunna ångra ändå).
 */
export function deletionRequestEmail(params: {
  name: string;
  scheduledDeletionAt: Date;
  cancelUrl: string;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.deletionRequest[locale];

  return {
    subject: t.subject,
    html: wrap(
      `
      ${heading(t.heading)}
      ${paragraph(fill(t.registered, { name: params.name, date: fmtDate(params.scheduledDeletionAt, locale) }))}
      ${paragraph(t.until)}
      ${lastParagraph(t.cancelHere)}
      ${button(params.cancelUrl, t.button)}
      ${smallprint(t.after)}
    `,
      locale
    ),
  };
}

/**
 * MASTERPLAN_01 KC2.7: bekräftelse-email när användaren har ångrat
 * sin radering. Kort och vänlig — "välkommen tillbaka, allt är som
 * vanligt".
 */
export function deletionCancelledEmail(params: {
  name: string;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.deletionCancelled[locale];

  return {
    subject: t.subject,
    html: wrap(
      `
      ${heading(t.heading)}
      ${paragraph(fill(t.cancelled, { name: params.name }))}
      ${paragraph(fill(t.notYou, {}, { email: contactLink }), "0 0 0")}
    `,
      locale
    ),
  };
}

/**
 * Inbjudan till en klubbmedlem. Kontot skapas med en icke-inloggningsbar
 * sentinel-hash; det här mejlet är enda vägen in. Utan det fanns kontot men
 * kunde aldrig användas.
 */
export function memberInviteEmail(params: {
  name: string;
  orgName: string;
  inviteUrl: string;
  expiresInDays: number;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.memberInvite[locale];
  const vars = { name: params.name, org: params.orgName, days: params.expiresInDays };

  return {
    subject: fillText(t.subject, vars),
    html: wrap(
      `
      ${heading(t.heading)}
      ${paragraph(fill(t.invited, vars))}
      ${button(params.inviteUrl, t.button)}
      ${smallprint(fill(t.validFor, vars))}
    `,
      locale
    ),
  };
}

/**
 * Till vårdnadshavaren när en säljare under 18 år har registrerat sig.
 * Butiken öppnar först när vårdnadshavaren har godkänt via länken.
 */
export function guardianApprovalRequestEmail(params: {
  guardianName: string;
  sellerName: string;
  teamName: string;
  associationName: string;
  approveUrl: string;
  expiresAt: Date;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.guardianApproval[locale];
  const vars = {
    seller: params.sellerName,
    team: params.teamName,
    org: params.associationName,
    percent: formatPercent(LOCKED_MARGIN_PERCENT, locale),
    publicName: publicSellerName(params.sellerName) || params.sellerName,
    ...fmtDayAndTime(params.expiresAt, locale),
  };
  // Namnen är fritext från registreringen och ämnesraden går till en
  // adress barnet själv har skrivit in. Kort och på en rad.
  const oneLine = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);

  return {
    subject: fillText(t.subject, {
      seller: oneLine(params.sellerName, 40),
      team: oneLine(params.teamName, 60),
    }),
    html: wrap(
      `
      ${greeting(params.guardianName, locale)}
      ${paragraph(fill(t.registered, vars))}
      ${paragraph(fill(t.how, vars))}
      ${lastParagraph(fill(t.data, vars))}
      ${button(params.approveUrl, t.button)}
      ${fineprint(fill(t.validUntil, vars, { email: contactLink }))}
    `,
      locale
    ),
  };
}

export function passwordResetEmail(params: {
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.passwordReset[locale];

  return {
    subject: t.subject,
    html: wrap(
      `
      ${heading(t.heading)}
      ${paragraph(fill(t.requested, { name: params.name }))}
      ${button(params.resetUrl, emails.shared[locale].chooseNewPassword)}
      ${smallprint(fill(t.validFor, { minutes: params.expiresInMinutes }))}
    `,
      locale
    ),
  };
}

export function milestoneEmail(params: {
  teamName: string;
  milestoneLabel: string;
  totalSales: string;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.milestone[locale];

  return {
    subject: `${params.teamName} — ${params.milestoneLabel}`,
    html: wrap(
      `
      ${heading(esc(params.milestoneLabel))}
      ${paragraph(fill(t.congratulations, { team: params.teamName }))}
      <div style="background:#f9f7f5;border-radius:8px;padding:16px;text-align:center;margin:0 0 24px">
        <p style="margin:0;color:#888;font-size:13px">${t.totalSales}</p>
        <p style="margin:4px 0 0;font-size:24px;font-weight:700;color:${BRAND_COLOR}">${params.totalSales}</p>
      </div>
      ${paragraph(t.keepGoing, "0")}
    `,
      locale
    ),
  };
}

/**
 * Internt besked till Roots när en förening har registrerat sig, så att
 * någon kan granska och godkänna den samma dag.
 */
export function associationRegisteredNoticeEmail(params: {
  orgName: string;
  reviewUrl: string;
}): Email {
  const orgName = params.orgName.replace(/\s+/g, " ").trim().slice(0, 120);
  return {
    subject: `Ny förening väntar på granskning: ${orgName}`,
    html: wrap(`
      ${heading("En ny förening har registrerat sig")}
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        <strong>${esc(orgName)}</strong> har skapat ett konto och väntar på att bli godkänd.
        Försäljningen startar och inbjudningarna till lagledarna skickas först efter godkännandet.
      </p>
      ${button(params.reviewUrl, "Öppna granskningen")}
    `),
  };
}

/**
 * Internt besked till Roots när en avvisad förening har rättat sina
 * uppgifter och ligger i granskningen igen.
 */
export function associationResubmittedNoticeEmail(params: {
  orgName: string;
  reviewUrl: string;
}): Email {
  const orgName = params.orgName.replace(/\s+/g, " ").trim().slice(0, 120);
  return {
    subject: `Förening har rättat sina uppgifter: ${orgName}`,
    html: wrap(`
      ${heading("En avvisad förening har skickat in igen")}
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        <strong>${esc(orgName)}</strong> har rättat sina uppgifter efter avvisningen och väntar på granskning igen.
      </p>
      ${button(params.reviewUrl, "Öppna granskningen")}
    `),
  };
}

/**
 * Besked till föreningen när Roots har godkänt den. Utan det väntar
 * föreningen utan att veta att butiken nu kan ta emot betalningar.
 */
export function associationApprovedEmail(params: {
  contactName: string | null;
  orgName: string;
  dashboardUrl: string;
  invitesSent: number;
  campaignActivated: boolean;
  /** Lag där lagledaren redan skapat sitt konto. */
  teamCount?: number;
  /** Öppna inbjudningar som inte mejlats: utan adress, eller mejlet gick inte iväg. */
  unsentInvites?: number;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.associationApproved[locale];
  const teamCount = params.teamCount ?? 0;
  const unsentInvites = params.unsentInvites ?? 0;
  // Nästa steg efter läget: mejlade inbjudningar, länkar som föreningen
  // själv delar, lag som redan finns, eller inga lag alls än.
  const nextStep =
    params.invitesSent > 0
      ? [
          params.invitesSent === 1
            ? t.inviteSent
            : fillText(t.invitesSent, { count: params.invitesSent }),
          unsentInvites > 0 ? t.someUnsent : "",
        ]
          .filter(Boolean)
          .join(" ")
      : unsentInvites > 0
        ? t.shareLinks
        : teamCount > 0
          ? t.teamsReady
          : t.addTeams;

  return {
    subject: fillText(t.subject, { org: params.orgName }),
    html: wrap(
      `
      ${greeting(params.contactName?.split(" ")[0], locale)}
      ${paragraph(
        fill(params.campaignActivated ? t.approvedStarted : t.approvedReady, { org: params.orgName })
      )}
      ${paragraph(nextStep)}
      ${button(params.dashboardUrl, t.button)}
      ${fineprint(emails.shared[locale].questionsReply)}
    `,
      locale
    ),
  };
}

/**
 * Inbjudan till ett personligt adminkonto. Länken är en engångslänk där
 * mottagaren väljer sitt lösenord. Tvåfaktor är frivilligt (mfa.ts).
 */
export function adminInviteEmail(params: {
  name: string;
  inviterName: string;
  inviteUrl: string;
  expiresAt: Date;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.adminInvite[locale];

  return {
    subject: t.subject,
    html: wrap(
      `
      ${heading(fill(emails.shared[locale].helloName, { name: params.name.trim().split(/\s+/)[0] ?? "" }))}
      ${paragraph(fill(t.invited, { inviter: params.inviterName }))}
      <ol style="color:#444;line-height:1.6;margin:0 0 24px;padding-left:20px">
        <li>${t.stepPassword}</li>
        <li>${fill(t.stepSignIn, { site: siteHost() })}</li>
        <li>${t.stepMfa}</li>
      </ol>
      ${button(params.inviteUrl, t.button)}
      ${smallprint(fill(t.validUntil, fmtDayAndTime(params.expiresAt, locale)))}
    `,
      locale
    ),
  };
}

/**
 * Besked till föreningens administratör när Roots inte kan godkänna
 * föreningen. Motiveringen skrivs av den som granskar och tvättas som all
 * annan inmatad text.
 */
export function associationRejectedEmail(params: {
  contactName: string | null;
  orgName: string;
  reason: string;
  settingsUrl: string;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.associationRejected[locale];
  // Ämnesraden är inte HTML, men får inte innehålla radbrytningar.
  const subjectName = Array.from(params.orgName, (ch) => (ch.charCodeAt(0) < 32 ? " " : ch))
    .join("")
    .trim();
  const reasonHtml = esc(params.reason).replace(/\r?\n/g, "<br>");

  return {
    subject: fillText(t.subject, { org: subjectName }),
    html: wrap(
      `
      ${greeting(params.contactName?.trim().split(" ")[0], locale)}
      ${paragraph(fill(t.notYet, { org: params.orgName }))}
      <p style="color:#444;line-height:1.6;margin:0 0 16px;padding:12px 16px;background:#f9f7f5;border-radius:8px">
        ${reasonHtml}
      </p>
      ${lastParagraph(t.fix)}
      ${button(params.settingsUrl, t.button)}
      ${fineprint(emails.shared[locale].questionsReply)}
    `,
      locale
    ),
  };
}

/** Köparens länk till ordersidan, med den signerade koden som öppnar den. */
function orderPageUrl(
  params: { shopSlug: string; orderId: string; viewToken: string },
  locale: EmailLocale
): string {
  const path = localePath(`/shop/${params.shopSlug}/order/${params.orderId}`, locale);
  return `${siteUrl()}${path}?t=${encodeURIComponent(params.viewToken)}`;
}

/**
 * Till köparen när Roots har betalat tillbaka hela eller en del av köpet.
 * Skälet är en intern anteckning och står aldrig i mejlet.
 */
export function orderRefundedEmail(params: {
  customerName: string;
  orderId: string;
  shopSlug: string;
  viewToken: string;
  /** Beloppet i den här återbetalningen. */
  amountOre: number;
  totalOre: number;
  /** Allt som är återbetalt på ordern, den här återbetalningen inräknad. */
  refundedOre: number;
  /** Varorna har inte lämnats till lagret, så de kommer inte att skickas. */
  willNotShip: boolean;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.orderRefunded[locale];
  const shared = emails.shared[locale];
  const orderShortId = params.orderId.slice(0, 8);
  // En del av beloppet kan ha ören; hela kronor visas utan.
  const money = (ore: number) =>
    ore % 100 === 0 ? fmtMoney(ore, locale) : fmtMoneyExact(ore, locale);
  const everything = params.refundedOre >= params.totalOre;
  const inOneGo = everything && params.amountOre >= params.totalOre;

  return {
    subject: `${t.subject} — ${orderShortId}`,
    html: wrap(
      `
      ${greeting(params.customerName, locale)}
      ${paragraph(
        fill(inOneGo ? t.full : everything ? t.nowFull : t.partly, {
          amount: money(params.amountOre),
          total: money(params.totalOre),
        })
      )}
      ${everything && params.willNotShip ? paragraph(t.closed) : ""}
      ${paragraph(t.toCard)}
      ${lastParagraph(`${shared.orderNumber}: <strong>${orderShortId}</strong>`)}
      ${button(orderPageUrl(params, locale), shared.viewYourOrder)}
      ${helpLine(locale)}
    `,
      locale
    ),
  };
}

/** Till köparen när varan har lämnat lagret. */
export function orderShippedEmail(params: {
  customerName: string;
  orderId: string;
  shopSlug: string;
  viewToken: string;
  deliveryType: "BULK" | "DIRECT";
  /** Adressen vid hemleverans. */
  shippingAddress?: DeliveryAddress | null;
  /** Säljarens förnamn och initial (`publicSellerName`), aldrig hela namnet. */
  sellerName?: string | null;
  teamName?: string | null;
  /** Lagets leveransdag (ÅÅÅÅ-MM-DD), när den är satt och inte passerat. */
  deliveryDate?: string | null;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.orderShipped[locale];
  const shared = emails.shared[locale];
  const orderShortId = params.orderId.slice(0, 8);
  const address = addressLine(params.shippingAddress);
  const day = params.deliveryDate ? fmtCalendarDate(params.deliveryDate, locale) : null;
  const toTeam = [
    params.teamName ? fill(t.toTeam, { team: params.teamName }) : t.toTheTeam,
    params.sellerName ? fill(t.sellerDelivers, { seller: params.sellerName }) : t.theSellerDelivers,
  ].join(" ");

  return {
    subject: `${t.subject} — ${orderShortId}`,
    html: wrap(
      `
      ${greeting(params.customerName, locale)}
      ${
        params.deliveryType === "DIRECT"
          ? paragraph(address ? fillText(t.toYouAddress, { address }) : t.toYou)
          : `${paragraph(toTeam)}${day ? paragraph(fill(t.deliveryDate, { day })) : ""}`
      }
      ${lastParagraph(`${shared.orderNumber}: <strong>${orderShortId}</strong>`)}
      ${button(orderPageUrl(params, locale), shared.viewYourOrder)}
      ${helpLine(locale)}
    `,
      locale
    ),
  };
}

/** Till en säljare under 18 år när vårdnadshavaren har godkänt och butiken är öppen. */
export function sellerShopOpenEmail(params: {
  sellerName: string;
  teamName: string;
  shopSlug: string;
  /** Första säljdagen (ÅÅÅÅ-MM-DD) när den ligger framåt; annars är butiken öppen nu. */
  opensOn?: string | null;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.shopOpen[locale];
  const day = params.opensOn ? fmtCalendarDate(params.opensOn, locale) : null;
  const firstName = publicSellerName(params.sellerName).split(/\s+/)[0] || "";
  const shopUrl = `${siteUrl()}${localePath(`/shop/${params.shopSlug}`, locale)}`;
  const shopLink = `<a href="${shopUrl}" style="color:${BRAND_COLOR}">${shopUrl.replace(/^https?:\/\//, "")}</a>`;

  return {
    subject: day ? fillText(t.subjectOpensOn, { day }) : t.subjectOpen,
    html: wrap(
      `
      ${greeting(firstName, locale)}
      ${paragraph(fill(day ? t.opensOn : t.open, { team: params.teamName, day: day ?? "" }))}
      ${lastParagraph(`${t.share}<br>${shopLink}`)}
      ${button(`${siteUrl()}${localePath("/min-shop", locale)}`, t.button)}
      ${helpLine(locale)}
    `,
      locale
    ),
  };
}

/**
 * Till kontots ägare när lösenordet har bytts, så att ett byte någon annan
 * gjort märks. Aldrig en länk som ändrar något direkt: knappen går till
 * sidan där man begär ett nytt lösenord.
 */
export function passwordChangedEmail(params: {
  name: string;
  changedAt: Date;
  locale?: EmailLocale;
}): Email {
  const locale = params.locale ?? "sv";
  const t = emails.passwordChanged[locale];

  return {
    subject: t.subject,
    html: wrap(
      `
      ${heading(t.heading)}
      ${paragraph(fill(t.changed, { name: params.name, ...fmtDayAndTime(params.changedAt, locale) }))}
      ${paragraph(t.wasYou)}
      ${lastParagraph(fill(t.notYou, {}, { email: contactLink }))}
      ${button(`${siteUrl()}${localePath("/glomt-losenord", locale)}`, emails.shared[locale].chooseNewPassword)}
    `,
      locale
    ),
  };
}
