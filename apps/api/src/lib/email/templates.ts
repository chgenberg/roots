import {
  LOCKED_MARGIN_PERCENT,
  publicSellerName,
  resolveCanonicalSiteUrl,
  vatOfGrossOre,
} from "@roots/contracts";

const BRAND_COLOR = "#1C1410";

export type EmailLocale = "sv" | "en";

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

/** Prefix path with `/en` for English; Swedish stays unprefixed. */
export function withLocalePath(path: string, locale: EmailLocale): string {
  const bare = path.startsWith("/") ? path : `/${path}`;
  if (locale === "en") {
    return bare === "/" ? "/en" : `/en${bare}`;
  }
  return bare;
}

function fmtMoney(ore: number, locale: EmailLocale): string {
  const amount = ore / 100;
  if (locale === "en") {
    return `SEK ${amount.toLocaleString("en-GB")}`;
  }
  return `${amount.toLocaleString("sv-SE")} kr`;
}

/** Beloppet med två decimaler, utan enhet: 558,25 / 558.25. */
function fmtAmountExact(ore: number, locale: EmailLocale): string {
  return (ore / 100).toLocaleString(locale === "en" ? "en-GB" : "sv-SE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Belopp med ören och enhet, för moms och belopp exkl. moms: 319,20 kr. */
function fmtMoneyExact(ore: number, locale: EmailLocale): string {
  const amount = fmtAmountExact(ore, locale);
  return locale === "en" ? `SEK ${amount}` : `${amount} kr`;
}

/** Ett kalenderdatum (ÅÅÅÅ-MM-DD) som "15 januari 2027", utan tidszonsglidning. */
function fmtCalendarDate(isoDate: string, locale: EmailLocale): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function fmtDate(date: Date, locale: EmailLocale): string {
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * För rubrikkolumnen i en tabell. Mejlets ram tillåter brytning mitt i ord, och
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
<html lang="${locale}">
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
  ${
    locale === "en"
      ? "Company no. 559355-7126"
      : "Org.nr 559355-7126"
  }<br>
  <a href="${url}" style="color:#999">${host}</a> · <a href="mailto:hej@roots.nu" style="color:#999">hej@roots.nu</a>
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
): { subject: string; html: string } {
  const loginUrl = `${siteUrl()}${withLocalePath("/login", locale)}`;

  if (locale === "en") {
    const roleLabel =
      role === "ASSOCIATION_ADMIN"
        ? "club administrator"
        : role === "TEAM_LEADER"
          ? "team leader"
          : "seller";
    const sellerShortcut =
      role === "SELLER"
        ? `<p style="color:#444;line-height:1.6;margin:16px 0 0;font-size:13px">
             ${
               opts.awaitingGuardian
                 ? "Your shop opens once your guardian has approved. We send them an email with a link. You can follow it on"
                 : "You will find your personal shop at"
             }
             <a href="${siteUrl()}${withLocalePath("/min-shop", locale)}" style="color:${BRAND_COLOR}">My shop</a>.
           </p>`
        : "";
    return {
      subject: `Welcome to Roots, ${name}!`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">Welcome, ${esc(name)}!</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        You are now registered as a <strong>${roleLabel}</strong> with Roots.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Sign in to the platform to get started. If you have any questions, you are always welcome to contact us.
      </p>
      <a href="${loginUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Sign in
      </a>
      ${sellerShortcut}
    `,
        locale
      ),
    };
  }

  const roleLabel =
    role === "ASSOCIATION_ADMIN"
      ? "föreningsadministratör"
      : role === "TEAM_LEADER"
        ? "lagansvarig"
        : "säljare";

  // MASTERPLAN_01 KC3.2: /logga-in routar 404 i Next-appen. Den enda
  // login-route som finns är /login. Sellers får dessutom en
  // shortcut till sin nya butik så de inte behöver navigera manuellt.
  const sellerShortcut =
    role === "SELLER"
      ? `<p style="color:#444;line-height:1.6;margin:16px 0 0;font-size:13px">
           ${
             opts.awaitingGuardian
               ? "Din butik öppnar när din vårdnadshavare har godkänt. Vi mejlar hen en länk. Du ser läget på"
               : "Du hittar din personliga butik på"
           }
           <a href="${siteUrl()}/min-shop" style="color:${BRAND_COLOR}">Min shop</a>.
         </p>`
      : "";

  return {
    subject: `Välkommen till Roots, ${name}!`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">Välkommen, ${esc(name)}!</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Du är nu registrerad som <strong>${roleLabel}</strong> hos Roots.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Logga in på plattformen för att komma igång. Om du har frågor är du alltid välkommen att kontakta oss.
      </p>
      <a href="${loginUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Logga in
      </a>
      ${sellerShortcut}
    `),
  };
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
  shippingAddress?: {
    line1: string | null;
    line2: string | null;
    postalCode: string | null;
    city: string | null;
  } | null;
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const en = locale === "en";
  const orderShortId = params.orderId.slice(0, 8);
  // MASTERPLAN_01 KC4: explicit momsrad. Svensk standardmoms 25 % på
  // hårvård. Moms och belopp exkl. moms visas med ören.
  const vatOre = vatOfGrossOre(params.totalOre);
  const totalExVatOre = params.totalOre - vatOre;
  const url = siteUrl();
  const orderPath = withLocalePath(
    `/shop/${params.shopSlug}/order/${params.orderId}`,
    locale
  );
  const orderUrl = `${url}${orderPath}?t=${encodeURIComponent(params.viewToken)}`;
  const termsPath = withLocalePath("/villkor", locale);
  const shippingOre = params.shippingOre ?? 0;
  const t = en
    ? {
        subject: "Order confirmation",
        thanks: "Thank you for your order",
        orderNumber: "Order number",
        product: "Product",
        qty: "Qty",
        sum: "Total",
        shipping: "Shipping, home delivery",
        exVat: "Subtotal excl. VAT",
        vat: "VAT (25%)",
        totalPaid: "Total paid",
        seller: "Seller",
        supports: "You are supporting",
        delivery: "Delivery",
        bulk: "Group delivery via the team. The seller hands over your order to you.",
        direct: "Home delivery",
        directTo: "Home delivery to",
        deliveryDate: "Planned delivery to the team",
        viewOrder: "View order status",
        withdrawal:
          "You have a 14-day right of withdrawal under the Distance Contracts Act, with an exception for opened hygiene packaging. More information at",
      }
    : {
        subject: "Orderbekräftelse",
        thanks: "Tack för din beställning",
        orderNumber: "Ordernummer",
        product: "Produkt",
        qty: "Antal",
        sum: "Summa",
        shipping: "Frakt, hemleverans",
        exVat: "Summa exkl. moms",
        vat: "Moms (25 %)",
        totalPaid: "Totalt betalt",
        seller: "Säljare",
        supports: "Du stöttar",
        delivery: "Leverans",
        bulk: "Samlad leverans via laget. Säljaren lämnar din beställning till dig.",
        direct: "Hemleverans",
        directTo: "Hemleverans till",
        deliveryDate: "Planerad leverans till laget",
        viewOrder: "Se orderstatus",
        withdrawal:
          "Du har 14 dagars ångerrätt enligt distansavtalslagen, med undantag för öppnade hygienförpackningar. Mer info på",
      };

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
  const address = params.shippingAddress;
  const addressText = address
    ? [
        address.line1,
        address.line2,
        [address.postalCode, address.city].filter(Boolean).join(" "),
      ]
        .filter((part): part is string => !!part && part.trim().length > 0)
        .map((part) => esc(part.trim()))
        .join(", ")
    : "";
  const deliveryText =
    params.deliveryType === "DIRECT"
      ? addressText
        ? `${t.directTo} ${addressText}`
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
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${t.thanks}, ${esc(params.customerName)}!</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 8px">
        ${t.orderNumber}: <strong>${orderShortId}</strong>
      </p>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0">
        <tr style="border-bottom:2px solid #eee">
          <th style="text-align:left;padding:8px 0;font-size:13px;color:#888">${t.product}</th>
          <th style="text-align:center;padding:8px 0;font-size:13px;color:#888">${t.qty}</th>
          <th style="text-align:right;padding:8px 0;font-size:13px;color:#888">${t.sum}</th>
        </tr>
        ${itemRows}
      </table>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px">
        ${shippingOre > 0 ? row(t.shipping, fmtMoney(shippingOre, locale)) : ""}
        ${row(t.exVat, fmtMoneyExact(totalExVatOre, locale))}
        ${row(t.vat, fmtMoneyExact(vatOre, locale))}
        <tr style="border-top:1px solid #eee">
          <td style="padding:10px 0 0;color:${BRAND_COLOR};font-size:16px;font-weight:700">${t.totalPaid}</td>
          <td style="padding:10px 0 0;text-align:right;color:${BRAND_COLOR};font-size:16px;font-weight:700">${fmtMoney(params.totalOre, locale)}</td>
        </tr>
      </table>
      ${details}
      <a href="${orderUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        ${t.viewOrder}
      </a>
      <p style="color:#888;font-size:12px;line-height:1.6;margin:24px 0 0">
        ${t.withdrawal}
        <a href="${url}${termsPath}" style="color:#888">${url.replace(/^https?:\/\//, "")}${termsPath}</a>.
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const dateFmt = fmtDate(params.expiresAt, locale);

  if (locale === "en") {
    return {
      subject: `You are invited to lead ${params.teamName} — ${params.orgName}`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        You are invited to lead ${esc(params.teamName)}
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        ${esc(params.inviterName)} from <strong>${esc(params.orgName)}</strong> has invited
        you to be team leader for the campaign
        <strong>${esc(params.campaignName)}</strong>.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        As team leader you invite sellers to your team, track results and
        support the team throughout the campaign. It takes about two minutes
        to get started.
      </p>
      <a href="${params.inviteUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Create account and get started
      </a>
      <p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">
        The link is valid until ${dateFmt}. If you do not want the role,
        ignore this email — no action is required.
      </p>
    `,
        locale
      ),
    };
  }

  return {
    subject: `Du är inbjuden att leda ${params.teamName} — ${params.orgName}`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Du är inbjuden att leda ${esc(params.teamName)}
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        ${esc(params.inviterName)} från <strong>${esc(params.orgName)}</strong> har bjudit in
        dig att vara lagansvarig för kampanjen
        <strong>${esc(params.campaignName)}</strong>.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Som lagansvarig bjuder du in säljare till ditt lag, följer
        resultaten och stöttar laget under hela kampanjen. Det tar 2
        minuter att komma igång.
      </p>
      <a href="${params.inviteUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Skapa konto och kom igång
      </a>
      <p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">
        Länken är giltig till och med ${dateFmt}. Vill du inte ta rollen
        — ignorera mejlet, ingen åtgärd krävs.
      </p>
    `),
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";

  if (locale === "en") {
    return {
      subject: `${params.leaderName} has accepted and now leads ${params.teamName}`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Done! ${esc(params.teamName)} has a team leader.
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hello ${esc(params.adminName)}, <strong>${esc(params.leaderName)}</strong>
        (${esc(params.leaderEmail)}) has accepted your invitation for the
        campaign <strong>${esc(params.campaignName)}</strong>.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Next step: the team can start inviting sellers. You can follow
        progress from the club admin view.
      </p>
      <a href="${params.teamUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        View team
      </a>
    `,
        locale
      ),
    };
  }

  return {
    subject: `${params.leaderName} har accepterat och leder nu ${params.teamName}`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Klart! ${esc(params.teamName)} har en lagansvarig.
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hej ${esc(params.adminName)}, <strong>${esc(params.leaderName)}</strong>
        (${esc(params.leaderEmail)}) har accepterat din inbjudan till
        kampanjen <strong>${esc(params.campaignName)}</strong>.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Nästa steg: laget kan börja bjuda in säljare. Du följer
        progressen från föreningsadminvyn.
      </p>
      <a href="${params.teamUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Visa laget
      </a>
    `),
  };
}

/**
 * MASTERPLAN_01 KC1.5: notifiera assoc-admin när en utbetalning
 * (= deras föreningsandel av kampanjförsäljningen) har markerats som
 * betald. Tonen ska vara *kvitto* — bekräftande, inte tjatigt: "klart,
 * pengarna är på väg / på ditt konto". Datumet anges som svensk
 * locale eftersom mailen alltid går till svenska föreningar.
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  // Med ören: det är exakt det beloppet som förts över.
  const amountSek = fmtAmountExact(params.amountOre, locale);
  const amountLabel = fmtMoneyExact(params.amountOre, locale);
  const dateFmt = fmtDate(params.paidAt, locale);
  const about = [params.teamName, params.campaignName].filter(Boolean).join(", ");
  const teamRow = params.teamName
    ? `<tr>
          <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS}">${locale === "en" ? "Team" : "Lag"}</td>
          <td style="padding:12px 16px;text-align:right;font-weight:600">${esc(params.teamName)}</td>
        </tr>`
    : "";

  if (locale === "en") {
    return {
      subject: `Payout of ${amountLabel} from Roots — ${about}`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        ${amountLabel} is on its way to ${esc(params.orgName)}
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hello ${esc(params.adminName)}, today (${dateFmt}) we paid out your share
        for the campaign <strong>${esc(params.campaignName)}</strong>.
      </p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 24px;background:#f9f7f5;border-radius:8px">
        ${teamRow}
        <tr>
          <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS}">Amount</td>
          <td style="padding:12px 16px;text-align:right;font-weight:600">${amountLabel}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS};border-top:1px solid #eee">Date</td>
          <td style="padding:12px 16px;text-align:right;border-top:1px solid #eee">${dateFmt}</td>
        </tr>
        ${
          params.paymentReference
            ? `<tr>
                 <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS};border-top:1px solid #eee">Reference</td>
                 <td style="padding:12px 16px;text-align:right;border-top:1px solid #eee;font-family:monospace">${esc(params.paymentReference)}</td>
               </tr>`
            : ""
        }
      </table>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        The funds have been transferred to the account you provided under
        Settings. Depending on your bank, it may take 1–2 working days
        before the amount appears.
      </p>
      <a href="${params.payoutsUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        View all payouts
      </a>
    `,
        locale
      ),
    };
  }

  return {
    subject: `Utbetalning ${amountSek} kr från Roots — ${about}`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        ${amountSek} kr är på väg till ${esc(params.orgName)}
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hej ${esc(params.adminName)}, vi har idag (${dateFmt}) betalat ut er andel
        för kampanjen <strong>${esc(params.campaignName)}</strong>.
      </p>
      <table style="width:100%;border-collapse:collapse;margin:0 0 24px;background:#f9f7f5;border-radius:8px">
        ${teamRow}
        <tr>
          <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS}">Belopp</td>
          <td style="padding:12px 16px;text-align:right;font-weight:600">${amountSek} kr</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS};border-top:1px solid #eee">Datum</td>
          <td style="padding:12px 16px;text-align:right;border-top:1px solid #eee">${dateFmt}</td>
        </tr>
        ${
          params.paymentReference
            ? `<tr>
                 <td style="padding:12px 16px;color:#666;font-size:13px;${WHOLE_WORDS};border-top:1px solid #eee">Referens</td>
                 <td style="padding:12px 16px;text-align:right;border-top:1px solid #eee;font-family:monospace">${esc(params.paymentReference)}</td>
               </tr>`
            : ""
        }
      </table>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Pengarna är överförda till det konto ni angav under Inställningar.
        Beroende på er bank kan det ta 1–2 arbetsdagar innan beloppet
        syns på kontot.
      </p>
      <a href="${params.payoutsUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Visa alla utbetalningar
      </a>
    `),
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const dateFmt = fmtDate(params.scheduledDeletionAt, locale);

  if (locale === "en") {
    return {
      subject: "Your request to delete your Roots account",
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        We have received your request
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hello ${esc(params.name)}, we have registered that you want to delete your
        Roots account. We will delete the account on <strong>${dateFmt}</strong>.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Until then you can sign in as usual and cancel the deletion if you
        want to keep the account.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        You can cancel directly via the button below — you do not need to
        sign in.
      </p>
      <a href="${params.cancelUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Cancel deletion
      </a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        After the account is deleted, all personal data is anonymised.
        Orders and invoices are retained in anonymised form for 7 years as
        required by the Swedish Bookkeeping Act. You may request an extract
        or a correction of your data at any time by replying to this email.
      </p>
    `,
        locale
      ),
    };
  }

  return {
    subject: "Din begäran om att radera ditt Roots-konto",
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Vi har tagit emot din begäran
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hej ${esc(params.name)}, vi har registrerat att du vill radera ditt
        Roots-konto. Vi raderar kontot <strong>${dateFmt}</strong>.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Under tiden fram till dess kan du logga in som vanligt och
        ångra raderingen om du vill ha kvar kontot.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Du kan ångra direkt via knappen nedan — du behöver inte
        logga in.
      </p>
      <a href="${params.cancelUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Ångra raderingen
      </a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        Efter att kontot raderats anonymiseras alla personliga uppgifter.
        Beställningar och fakturor sparas i anonymiserad form i 7 år som
        bokföringslagen kräver. Du kan begära ett utdrag eller en
        rättning av dina uppgifter när som helst genom att svara på
        det här e-postmeddelandet.
      </p>
    `),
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";

  if (locale === "en") {
    return {
      subject: "Your account deletion has been cancelled",
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Everything is as usual
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hello ${esc(params.name)}, we have cancelled the deletion of your
        Roots account. You can continue using the account as usual.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 0">
        If this was not you — contact us straight away at
        <a href="mailto:hej@roots.nu" style="color:${BRAND_COLOR}">hej@roots.nu</a>
        and we will help you.
      </p>
    `,
        locale
      ),
    };
  }

  return {
    subject: "Din kontoradering är avbruten",
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Allt är som vanligt
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hej ${esc(params.name)}, vi har avbrutit raderingen av ditt
        Roots-konto. Du kan fortsätta använda kontot som vanligt.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 0">
        Om det här inte var du som ångrade — kontakta oss direkt på
        <a href="mailto:hej@roots.nu" style="color:${BRAND_COLOR}">hej@roots.nu</a>
        så hjälper vi dig.
      </p>
    `),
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";

  if (locale === "en") {
    return {
      subject: `You are invited to ${params.orgName} on Roots`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Welcome to Roots
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hello ${esc(params.name)}, ${esc(params.orgName)} has invited you to their
        Roots portal. Choose a password to get started.
      </p>
      <a href="${params.inviteUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Choose password
      </a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        The link works for ${params.expiresInDays} days. If it has expired you can
        use "Forgot password?" on the sign-in page, or ask the person who
        invited you to send a new one.
      </p>
    `,
        locale
      ),
    };
  }

  return {
    subject: `Du är inbjuden till ${params.orgName} på Roots`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Välkommen till Roots
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hej ${esc(params.name)}, ${esc(params.orgName)} har bjudit in dig till sin
        Roots-portal. Välj ett lösenord för att komma igång.
      </p>
      <a href="${params.inviteUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Välj lösenord
      </a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        Länken fungerar i ${params.expiresInDays} dagar. Har den gått ut kan du
        använda "Glömt lösenordet?" på inloggningssidan, eller be den som bjöd
        in dig att skicka en ny.
      </p>
    `),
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const zone = { timeZone: "Europe/Stockholm" } as const;
  const tag = locale === "en" ? "en-GB" : "sv-SE";
  const day = params.expiresAt.toLocaleDateString(tag, { ...zone, day: "numeric", month: "long" });
  const time = params.expiresAt.toLocaleTimeString(tag, { ...zone, hour: "2-digit", minute: "2-digit" });
  const publicName = publicSellerName(params.sellerName) || params.sellerName;
  // Namnen är fritext från registreringen och ämnesraden går till en
  // adress barnet själv har skrivit in. Kort och på en rad.
  const oneLine = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);
  const subjectSeller = oneLine(params.sellerName, 40);
  const subjectTeam = oneLine(params.teamName, 60);

  if (locale === "en") {
    return {
      subject: `Approve that ${subjectSeller} sells for ${subjectTeam}`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Hello ${esc(params.guardianName)}!
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        <strong>${esc(params.sellerName)}</strong> has registered as a seller for
        ${esc(params.teamName)} (${esc(params.associationName)}) with Roots. As
        ${esc(params.sellerName)} is under 18, we need your approval before the
        shop opens. Until then the shop is not visible and takes no orders.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        The team sells Roots Schampoo through a personal web shop. The club
        keeps ${LOCKED_MARGIN_PERCENT}% of the sales. We take care of payment
        and delivery.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        We store name, year of birth and email address. The shop only shows
        the first name and the first letter of the surname
        (${esc(publicName)}); the team leader and the club see the full name.
      </p>
      <a href="${params.approveUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Approve or decline
      </a>
      <p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">
        The link is valid until ${day} at ${time} (Swedish time). If you decline, we
        close the account and delete the data. Questions? Write to
        <a href="mailto:hej@roots.nu" style="color:${BRAND_COLOR}">hej@roots.nu</a>.
      </p>
    `,
        locale
      ),
    };
  }

  return {
    subject: `Godkänn att ${subjectSeller} säljer för ${subjectTeam}`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Hej ${esc(params.guardianName)}!
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        <strong>${esc(params.sellerName)}</strong> har registrerat sig som säljare
        för ${esc(params.teamName)} (${esc(params.associationName)}) hos Roots.
        Eftersom ${esc(params.sellerName)} är under 18 år behöver vi ditt
        godkännande innan butiken öppnar. Fram till dess syns butiken inte och
        tar inte emot beställningar.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Laget säljer Roots Schampoo i en egen webbutik. Föreningen behåller
        ${LOCKED_MARGIN_PERCENT} % av försäljningen. Betalning och leverans sköter vi.
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        Vi sparar namn, födelseår och e-postadress. I butiken visas bara
        förnamnet och första bokstaven i efternamnet (${esc(publicName)}).
        Lagledaren och föreningen ser hela namnet.
      </p>
      <a href="${params.approveUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Godkänn eller neka
      </a>
      <p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">
        Länken gäller till ${day} kl. ${time}. Nekar du stänger vi
        kontot och raderar uppgifterna. Har du frågor? Skriv till
        <a href="mailto:hej@roots.nu" style="color:${BRAND_COLOR}">hej@roots.nu</a>.
      </p>
    `),
  };
}

export function passwordResetEmail(params: {
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
  locale?: EmailLocale;
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";

  if (locale === "en") {
    return {
      subject: "Reset your Roots password",
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Reset your password
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hello ${esc(params.name)}, someone has requested a password reset for
        your Roots account. Click the button below to choose a new one.
      </p>
      <a href="${params.resetUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Choose new password
      </a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        The link works for ${params.expiresInMinutes} minutes and only once.
        If you did not request it, you do not need to do anything — your
        current password remains valid.
      </p>
    `,
        locale
      ),
    };
  }

  return {
    subject: "Återställ ditt lösenord hos Roots",
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">
        Återställ ditt lösenord
      </h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Hej ${esc(params.name)}, någon har begärt en återställning av lösenordet
        för ditt Roots-konto. Klicka på knappen nedan för att välja ett nytt.
      </p>
      <a href="${params.resetUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Välj nytt lösenord
      </a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        Länken fungerar i ${params.expiresInMinutes} minuter och bara en gång.
        Var det inte du som begärde den behöver du inte göra något — ditt
        nuvarande lösenord fortsätter att gälla.
      </p>
    `),
  };
}

export function milestoneEmail(params: {
  teamName: string;
  milestoneLabel: string;
  totalSales: string;
  locale?: EmailLocale;
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";

  if (locale === "en") {
    return {
      subject: `${params.teamName} — ${params.milestoneLabel}`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${esc(params.milestoneLabel)}</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Congratulations <strong>${esc(params.teamName)}</strong>! You have reached a new milestone.
      </p>
      <div style="background:#f9f7f5;border-radius:8px;padding:16px;text-align:center;margin:0 0 24px">
        <p style="margin:0;color:#888;font-size:13px">Total sales</p>
        <p style="margin:4px 0 0;font-size:24px;font-weight:700;color:${BRAND_COLOR}">${params.totalSales}</p>
      </div>
      <p style="color:#444;line-height:1.6;margin:0">Keep up the brilliant work!</p>
    `,
        locale
      ),
    };
  }

  return {
    subject: `${params.teamName} — ${params.milestoneLabel}`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${esc(params.milestoneLabel)}</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Grattis <strong>${esc(params.teamName)}</strong>! Ni har nått en ny milstolpe.
      </p>
      <div style="background:#f9f7f5;border-radius:8px;padding:16px;text-align:center;margin:0 0 24px">
        <p style="margin:0;color:#888;font-size:13px">Total försäljning</p>
        <p style="margin:4px 0 0;font-size:24px;font-weight:700;color:${BRAND_COLOR}">${params.totalSales}</p>
      </div>
      <p style="color:#444;line-height:1.6;margin:0">Fortsätt det fantastiska arbetet!</p>
    `),
  };
}

/**
 * Internt besked till Roots när en förening har registrerat sig, så att
 * någon kan granska och godkänna den samma dag.
 */
export function associationRegisteredNoticeEmail(params: {
  orgName: string;
  reviewUrl: string;
}): { subject: string; html: string } {
  const orgName = params.orgName.replace(/\s+/g, " ").trim().slice(0, 120);
  return {
    subject: `Ny förening väntar på granskning: ${orgName}`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">En ny förening har registrerat sig</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        <strong>${esc(orgName)}</strong> har skapat ett konto och väntar på att bli godkänd.
        Försäljningen startar och inbjudningarna till lagledarna skickas först efter godkännandet.
      </p>
      <a href="${params.reviewUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Öppna granskningen
      </a>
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
}): { subject: string; html: string } {
  const orgName = params.orgName.replace(/\s+/g, " ").trim().slice(0, 120);
  return {
    subject: `Förening har rättat sina uppgifter: ${orgName}`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">En avvisad förening har skickat in igen</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        <strong>${esc(orgName)}</strong> har rättat sina uppgifter efter avvisningen och väntar på granskning igen.
      </p>
      <a href="${params.reviewUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Öppna granskningen
      </a>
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const en = locale === "en";
  const hello = en ? "Hello" : "Hej";
  const greeting = params.contactName
    ? `${hello} ${esc(params.contactName.split(" ")[0])}!`
    : `${hello}!`;
  const teamCount = params.teamCount ?? 0;
  const unsentInvites = params.unsentInvites ?? 0;
  const paragraph = (text: string) =>
    `<p style="color:#444;line-height:1.6;margin:0 0 16px">${text}</p>`;
  // Nästa steg efter läget: mejlade inbjudningar, länkar som föreningen
  // själv delar, lag som redan finns, eller inga lag alls än.
  const sentenceEn =
    params.invitesSent > 0
      ? `We have sent an invitation to ${params.invitesSent === 1 ? "the team leader" : `${params.invitesSent} team leaders`}. Once they have created their ${params.invitesSent === 1 ? "account" : "accounts"}, they invite their players.${
          unsentInvites > 0
            ? " Teams without an email address get their invitation link from you. You will find the links under Teams."
            : ""
        }`
      : unsentInvites > 0
        ? "The teams are set up. Share the invitation link with each team leader. You will find the links under Teams."
        : teamCount > 0
          ? "The teams are already in place. The team leaders can now invite their players."
          : "The next step is to add the teams that will sell and invite the team leaders.";
  const sentenceSv =
    params.invitesSent > 0
      ? `Vi har skickat inbjudan till ${params.invitesSent === 1 ? "lagledaren" : `${params.invitesSent} lagledare`}. ${params.invitesSent === 1 ? "När lagledaren har skapat sitt konto bjuder hen in sina spelare." : "När de har skapat sina konton bjuder de in sina spelare."}${
          unsentInvites > 0
            ? " Lag utan e-postadress får sin inbjudningslänk av er. Ni hittar länkarna under Lag."
            : ""
        }`
      : unsentInvites > 0
        ? "Lagen är upplagda. Dela inbjudningslänken med varje lagledare. Ni hittar länkarna under Lag."
        : teamCount > 0
          ? "Lagen är redan på plats. Nu kan lagledarna bjuda in sina spelare."
          : "Nästa steg är att lägga upp lagen som ska sälja och bjuda in lagledarna.";
  const invitesLine = paragraph(en ? sentenceEn : sentenceSv);
  if (en) {
    return {
      subject: `${params.orgName} is approved – you can now sell Roots`,
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${greeting}</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        We have gone through the details, and <strong>${esc(params.orgName)}</strong> is approved.
        ${params.campaignActivated ? "Your sales have started and the shops can take orders." : "You can now start your sales."}
      </p>
      ${invitesLine}
      <a href="${params.dashboardUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Go to the club's page
      </a>
      <p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">
        Questions? Reply to this email or write to hej@roots.nu.
      </p>
    `,
        locale
      ),
    };
  }
  return {
    subject: `${params.orgName} är godkänd – nu kan ni sälja Roots`,
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${greeting}</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        Vi har gått igenom uppgifterna och <strong>${esc(params.orgName)}</strong> är godkänd.
        ${params.campaignActivated ? "Er försäljning är startad och butikerna kan ta emot beställningar." : "Nu kan ni starta er försäljning."}
      </p>
      ${invitesLine}
      <a href="${params.dashboardUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        Till föreningens sida
      </a>
      <p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">
        Frågor? Svara på det här mejlet eller skriv till hej@roots.nu.
      </p>
    `),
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const firstName = params.name.trim().split(/\s+/)[0] ?? "";
  const zone = { timeZone: "Europe/Stockholm" } as const;
  const tag = locale === "en" ? "en-GB" : "sv-SE";
  const day = params.expiresAt.toLocaleDateString(tag, { ...zone, day: "numeric", month: "long" });
  const time = params.expiresAt.toLocaleTimeString(tag, { ...zone, hour: "2-digit", minute: "2-digit" });
  const button = `display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px`;

  if (locale === "en") {
    return {
      subject: "You are invited as an admin at Roots",
      html: wrap(
        `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">Hello ${esc(firstName)}!</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        ${esc(params.inviterName)} has invited you as an internal admin in the Roots portal.
      </p>
      <ol style="color:#444;line-height:1.6;margin:0 0 24px;padding-left:20px">
        <li>Choose your password with the button below.</li>
        <li>Sign in at ${siteHost()}.</li>
        <li>If you like, turn on two-factor authentication under Settings.</li>
      </ol>
      <a href="${params.inviteUrl}" style="${button}">Choose password</a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        The link works until ${day} at ${time} (Swedish time) and only once.
        Not expecting this email? Then you do not need to do anything, and you are welcome to tell us at hej@roots.nu.
      </p>
    `,
        locale
      ),
    };
  }

  return {
    subject: "Du är inbjuden som admin hos Roots",
    html: wrap(`
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">Hej ${esc(firstName)}!</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        ${esc(params.inviterName)} har bjudit in dig som intern admin i Roots portal.
      </p>
      <ol style="color:#444;line-height:1.6;margin:0 0 24px;padding-left:20px">
        <li>Välj ditt lösenord med knappen nedan.</li>
        <li>Logga in på ${siteHost()}.</li>
        <li>Vill du, slår du på tvåfaktor under Inställningar.</li>
      </ol>
      <a href="${params.inviteUrl}" style="${button}">Välj lösenord</a>
      <p style="color:#999;line-height:1.6;margin:24px 0 0;font-size:12px">
        Länken gäller till ${day} kl. ${time} och fungerar bara en gång.
        Väntade du dig inte det här mejlet? Då behöver du inte göra något, och du får gärna säga till på hej@roots.nu.
      </p>
    `),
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const en = locale === "en";
  const firstName = params.contactName?.trim().split(" ")[0];
  const greeting = firstName
    ? `${en ? "Hello" : "Hej"} ${esc(firstName)}!`
    : en
      ? "Hello!"
      : "Hej!";
  // Ämnesraden är inte HTML, men får inte innehålla radbrytningar.
  const subjectName = Array.from(params.orgName, (ch) => (ch.charCodeAt(0) < 32 ? " " : ch))
    .join("")
    .trim();
  const reasonHtml = esc(params.reason).replace(/\r?\n/g, "<br>");
  return {
    subject: en
      ? `We could not approve ${subjectName} yet`
      : `Vi kunde inte godkänna ${subjectName} ännu`,
    html: wrap(
      `
      <h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${greeting}</h2>
      <p style="color:#444;line-height:1.6;margin:0 0 16px">
        ${
          en
            ? `We have gone through the details for <strong>${esc(params.orgName)}</strong> and cannot approve the club yet.`
            : `Vi har gått igenom uppgifterna för <strong>${esc(params.orgName)}</strong> och kan inte godkänna föreningen ännu.`
        }
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 16px;padding:12px 16px;background:#f9f7f5;border-radius:8px">
        ${reasonHtml}
      </p>
      <p style="color:#444;line-height:1.6;margin:0 0 24px">
        ${
          en
            ? "Correct the details under Settings and save, and we will look at them again."
            : "Rätta uppgifterna under Inställningar och spara, så tittar vi på dem igen."
        }
      </p>
      <a href="${params.settingsUrl}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
        ${en ? "Go to settings" : "Till inställningarna"}
      </a>
      <p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">
        ${
          en
            ? "Questions? Reply to this email or write to hej@roots.nu."
            : "Frågor? Svara på det här mejlet eller skriv till hej@roots.nu."
        }
      </p>
    `,
      locale
    ),
  };
}

const paragraph = (text: string, margin = "0 0 16px") =>
  `<p style="color:#444;line-height:1.6;margin:${margin}">${text}</p>`;

const fineprint = (text: string) =>
  `<p style="color:#888;font-size:13px;line-height:1.6;margin:24px 0 0">${text}</p>`;

const heading = (text: string) =>
  `<h2 style="margin:0 0 16px;color:${BRAND_COLOR};font-size:22px">${text}</h2>`;

const button = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;background:${BRAND_COLOR};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">${label}</a>`;

const helpLine = (locale: EmailLocale) =>
  `${locale === "en" ? "Questions? Write to" : "Har du frågor? Skriv till"} <a href="mailto:hej@roots.nu" style="color:${BRAND_COLOR}">hej@roots.nu</a>.`;

/** Köparens länk till ordersidan, med den signerade koden som öppnar den. */
function orderPageUrl(
  params: { shopSlug: string; orderId: string; viewToken: string },
  locale: EmailLocale
): string {
  const path = withLocalePath(`/shop/${params.shopSlug}/order/${params.orderId}`, locale);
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const en = locale === "en";
  const orderShortId = params.orderId.slice(0, 8);
  // En del av beloppet kan ha ören; hela kronor visas utan.
  const money = (ore: number) =>
    ore % 100 === 0 ? fmtMoney(ore, locale) : fmtMoneyExact(ore, locale);
  const amount = money(params.amountOre);
  const total = money(params.totalOre);
  const everything = params.refundedOre >= params.totalOre;
  const inOneGo = everything && params.amountOre >= params.totalOre;

  const what = inOneGo
    ? en
      ? `We have refunded the full amount for your order, <strong>${amount}</strong>.`
      : `Vi har betalat tillbaka hela beloppet för din beställning, <strong>${amount}</strong>.`
    : everything
      ? en
        ? `We have refunded <strong>${amount}</strong>. Your whole order of ${total} has now been refunded.`
        : `Vi har betalat tillbaka <strong>${amount}</strong>. Nu är hela din beställning på ${total} återbetald.`
      : en
        ? `We have refunded <strong>${amount}</strong> of the ${total} you paid. The rest of your order is unchanged.`
        : `Vi har betalat tillbaka <strong>${amount}</strong> av de ${total} du betalade. Resten av beställningen gäller som vanligt.`;
  const closed =
    everything && params.willNotShip
      ? paragraph(
          en
            ? "The order is closed and will not be shipped."
            : "Beställningen är avslutad och skickas inte."
        )
      : "";

  return {
    subject: `${en ? "Your refund" : "Din återbetalning"} — ${orderShortId}`,
    html: wrap(
      `
      ${heading(`${en ? "Hello" : "Hej"} ${esc(params.customerName)}!`)}
      ${paragraph(what)}
      ${closed}
      ${paragraph(
        en
          ? "The money goes back to the card you paid with. It usually takes 5–10 banking days before it shows on your account."
          : "Pengarna går tillbaka till kortet du betalade med. Det tar oftast 5–10 bankdagar innan de syns på kontot."
      )}
      ${paragraph(`${en ? "Order number" : "Ordernummer"}: <strong>${orderShortId}</strong>`, "0 0 24px")}
      ${button(orderPageUrl(params, locale), en ? "View your order" : "Se din beställning")}
      ${fineprint(helpLine(locale))}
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
  shippingAddress?: {
    line1: string | null;
    line2: string | null;
    postalCode: string | null;
    city: string | null;
  } | null;
  /** Säljarens förnamn och initial (`publicSellerName`), aldrig hela namnet. */
  sellerName?: string | null;
  teamName?: string | null;
  /** Lagets leveransdag (ÅÅÅÅ-MM-DD), när den är satt och inte passerat. */
  deliveryDate?: string | null;
  locale?: EmailLocale;
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const en = locale === "en";
  const orderShortId = params.orderId.slice(0, 8);
  const address = params.shippingAddress;
  const addressText = address
    ? [
        address.line1,
        address.line2,
        [address.postalCode, address.city].filter(Boolean).join(" "),
      ]
        .filter((part): part is string => !!part && part.trim().length > 0)
        .map((part) => esc(part.trim()))
        .join(", ")
    : "";
  const team = params.teamName ? esc(params.teamName) : en ? "the team" : "laget";
  const seller = params.sellerName ? esc(params.sellerName) : en ? "The seller" : "Säljaren";
  const day = params.deliveryDate ? fmtCalendarDate(params.deliveryDate, locale) : null;

  const what =
    params.deliveryType === "DIRECT"
      ? paragraph(
          en
            ? `Your order has been shipped and is on its way to you${addressText ? `: ${addressText}` : ""}.`
            : `Din beställning är skickad och på väg hem till dig${addressText ? `: ${addressText}` : ""}.`
        )
      : `${paragraph(
          en
            ? `Your order has been shipped to ${team}. ${seller} hands it over to you once it has arrived.`
            : `Din beställning är skickad till ${team}. ${seller} lämnar den till dig när den har kommit fram.`
        )}${
          day
            ? paragraph(
                en
                  ? `Planned delivery to the team: <strong>${day}</strong>`
                  : `Planerad leverans till laget: <strong>${day}</strong>`
              )
            : ""
        }`;

  return {
    subject: `${en ? "Your order has been shipped" : "Din beställning är skickad"} — ${orderShortId}`,
    html: wrap(
      `
      ${heading(`${en ? "Hello" : "Hej"} ${esc(params.customerName)}!`)}
      ${what}
      ${paragraph(`${en ? "Order number" : "Ordernummer"}: <strong>${orderShortId}</strong>`, "0 0 24px")}
      ${button(orderPageUrl(params, locale), en ? "View your order" : "Se din beställning")}
      ${fineprint(helpLine(locale))}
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const en = locale === "en";
  const day = params.opensOn ? fmtCalendarDate(params.opensOn, locale) : null;
  const firstName = publicSellerName(params.sellerName).split(/\s+/)[0] || "";
  const team = esc(params.teamName);
  const shopUrl = `${siteUrl()}${withLocalePath(`/shop/${params.shopSlug}`, locale)}`;
  const myShopUrl = `${siteUrl()}${withLocalePath("/min-shop", locale)}`;

  const subject = day
    ? en
      ? `Your shop opens on ${day}`
      : `Din butik öppnar ${day}`
    : en
      ? "Your shop is open"
      : "Din butik är öppen";
  const status = day
    ? en
      ? `Your guardian has approved. Your shop for ${team} opens on <strong>${day}</strong>.`
      : `Din vårdnadshavare har godkänt. Din butik för ${team} öppnar <strong>${day}</strong>.`
    : en
      ? `Your guardian has approved, and your shop for ${team} is now open.`
      : `Din vårdnadshavare har godkänt och din butik för ${team} är nu öppen.`;

  return {
    subject,
    html: wrap(
      `
      ${heading(firstName ? `${en ? "Hello" : "Hej"} ${esc(firstName)}!` : en ? "Hello!" : "Hej!")}
      ${paragraph(status)}
      ${paragraph(
        `${en ? "Share your link with family and friends" : "Dela din länk med familj och vänner"}:<br><a href="${shopUrl}" style="color:${BRAND_COLOR}">${shopUrl.replace(/^https?:\/\//, "")}</a>`,
        "0 0 24px"
      )}
      ${button(myShopUrl, en ? "Go to My shop" : "Till Min shop")}
      ${fineprint(helpLine(locale))}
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
}): { subject: string; html: string } {
  const locale = params.locale ?? "sv";
  const en = locale === "en";
  const zone = { timeZone: "Europe/Stockholm" } as const;
  const tag = en ? "en-GB" : "sv-SE";
  const day = params.changedAt.toLocaleDateString(tag, { ...zone, day: "numeric", month: "long" });
  const time = params.changedAt.toLocaleTimeString(tag, {
    ...zone,
    hour: "2-digit",
    minute: "2-digit",
  });
  const resetUrl = `${siteUrl()}${withLocalePath("/glomt-losenord", locale)}`;

  return {
    subject: en ? "Your Roots password was changed" : "Ditt lösenord hos Roots är bytt",
    html: wrap(
      `
      ${heading(en ? "Your password was changed" : "Ditt lösenord är bytt")}
      ${paragraph(
        en
          ? `Hello ${esc(params.name)}! The password for your Roots account was changed on ${day} at ${time} (Swedish time).`
          : `Hej ${esc(params.name)}! Lösenordet för ditt Roots-konto byttes ${day} kl. ${time}.`
      )}
      ${paragraph(
        en
          ? "If it was you, you do not need to do anything."
          : "Var det du behöver du inte göra något."
      )}
      ${paragraph(
        en
          ? `If it was not you, choose a new password straight away and write to <a href="mailto:hej@roots.nu" style="color:${BRAND_COLOR}">hej@roots.nu</a>.`
          : `Var det inte du? Välj ett nytt lösenord direkt och skriv till <a href="mailto:hej@roots.nu" style="color:${BRAND_COLOR}">hej@roots.nu</a>.`,
        "0 0 24px"
      )}
      ${button(resetUrl, en ? "Choose a new password" : "Välj nytt lösenord")}
    `,
      locale
    ),
  };
}
