/**
 * Notifications feed — Sprint E11.
 *
 *   GET /v1/notifications
 *     Returns the 20 most-recent events relevant to the calling user,
 *     scoped by role. We don't have a dedicated `notifications` table
 *     yet — this endpoint is a *projection* over the data we already
 *     write (customer_orders, audit_logs) so we don't need a schema
 *     migration to ship the inbox UI. When we eventually persist
 *     per-user reads (mark-as-read, dismiss, etc.) the response shape
 *     here is intentionally already shaped like a notification model
 *     so the FE doesn't need to change.
 *
 *     Read-state is currently tracked client-side via localStorage —
 *     "unread" = `createdAt > lastReadAt` set by the bell dropdown.
 *
 * Scope per role (orders ≈ "X bought from your seller"):
 *   SELLER             — own customer_orders (last 30 days)
 *   TEAM_LEADER        — customer_orders for own team
 *   ASSOCIATION_ADMIN  — customer_orders for own org + team_invites used
 *   CLUB_ADMIN/MEMBER  — own org's order invoiceStatus transitions
 *   SALES_REP/ADMIN    — own assigned leads + new quotes
 *   INTERNAL_ADMIN     — high-signal audit events (logins, errors)
 */

import { Hono } from "hono";
import { and, desc, eq, gte, inArray, isNull, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@roots/db";
import {
  customerOrders,
  organizations,
  teams,
  sellers,
  auditLogs,
  teamInvites,
  orders as platformOrders,
  calculatorLinks,
  calculatorLeads,
  teamMessages,
} from "@roots/db/schema";
import { countsAsRevenue } from "@roots/contracts";
import { listedOrderSql } from "../lib/order-visibility";
import { requireSession } from "../lib/http-session";
import { isDemoSession } from "../lib/session";
import { childLogger } from "../lib/logger";
import {
  resolveUiLocale,
  uiError,
  type UiLocale,
} from "../lib/ui-locale";
import { localizeStored } from "../lib/stored-text";

const log = childLogger("notifications");

export const notifications = new Hono();

interface NotificationItem {
  id: string; // stable per source row so the FE can dedupe
  type:
    | "ORDER_NEW"
    | "ORDER_PAID"
    | "ORDER_UPDATE"
    | "CHAT_MESSAGE"
    | "INVOICE_PAID"
    | "INVOICE_ISSUED"
    | "TEAM_INVITE_CLAIMED"
    | "AUDIT_EVENT";
  title: string;
  body: string;
  createdAt: string;
  href?: string;
}

const LOOKBACK_DAYS = 30;
const FEED_LIMIT = 20;

const ORDER_STATUS_LABEL: Record<
  UiLocale,
  Record<string, string>
> = {
  sv: {
    draft: "Utkast",
    pending: "Väntar på betalning",
    paid: "Betald",
    confirmed: "Bekräftad",
    shipped: "Skickad",
    delivered: "Levererad",
    cancelled: "Avbruten",
    refunded: "Återbetald",
    failed: "Misslyckad",
  },
  en: {
    draft: "Draft",
    pending: "Awaiting payment",
    paid: "Paid",
    confirmed: "Confirmed",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
    refunded: "Refunded",
    failed: "Failed",
  },
};

/** Rubriken för de händelser ur audit-loggen som intern admin får i klockan. */
const AUDIT_EVENT_LABEL: Record<UiLocale, Record<string, string>> = {
  sv: {
    "auth.login.failed": "Misslyckad inloggning",
    "auth.change_password.ok": "Ett lösenord har bytts",
    "association.team_invite.claimed": "En lagledare har anslutit sig",
    "sales.lead.created": "Nytt lead i pipelinen",
    "association.campaign.created": "En förening har skapat en kampanj",
  },
  en: {
    "auth.login.failed": "Failed sign-in",
    "auth.change_password.ok": "A password was changed",
    "association.team_invite.claimed": "A team leader has joined",
    "sales.lead.created": "New lead in the pipeline",
    "association.campaign.created": "A club has created a campaign",
  },
};

function orderStatusLabel(status: string, locale: UiLocale): string {
  const key = status.toLowerCase();
  return ORDER_STATUS_LABEL[locale][key] ?? status;
}

const NOTIF_COPY = {
  sv: {
    fetchFailed: "Kunde inte hämta aviseringar",
    orderShipped: "Order skickad",
    orderDelivered: "Order levererad",
    orderRefunded: "Order återbetald",
    chatFromLeader: (n: number) =>
      n > 1 ? `${n} nya meddelanden från lagledaren` : "Nytt meddelande från lagledaren",
    chatToTeam: "Meddelande till hela laget",
    chatFromSeller: (name: string, n: number) =>
      n > 1 ? `${n} nya meddelanden från ${name}` : `Nytt meddelande från ${name}`,
    sellerPaid: (name: string, amount: string) =>
      `${name} betalade ${amount}`,
    sellerNew: (name: string) => `Ny beställning från ${name}`,
    status: (status: string) => `Status: ${orderStatusLabel(status, "sv")}`,
    teamPaid: (amount: string) => `Beställning betald: ${amount}`,
    teamNew: "Ny beställning till laget",
    customerStatus: (name: string, status: string) =>
      `${name} (${orderStatusLabel(status, "sv")})`,
    orgPaid: (amount: string) => `Beställning betald: ${amount}`,
    orgNew: "Ny beställning i föreningen",
    teamClaimed: (teamName: string) =>
      `Lagansvarig anslöt sig: ${teamName}`,
    teamClaimedBody: "Laget är nu aktivt och kan bjuda in säljare.",
    invoicePaid: (amount: string) => `Faktura betald: ${amount}`,
    invoiceIssued: (amount: string) => `Faktura skickad: ${amount}`,
    fortnoxInvoice: (id: string) => `Fortnox-fakt. #${id}`,
    orderShort: (id: string) => `Order #${id}`,
    newLead: (name: string) => `Nytt lead: ${name}`,
    leadSource: (source: string) => `Källa: ${source}`,
    incomingProspect: "Inkommande prospekt",
    calcLeadPublic: "Ny lead från webbkalkylatorn",
    calcLead: (name: string) => `Ny kalkyl-lead: ${name}`,
    publicWebAssociation: "Öppen kalkylator (webbplatsen)",
    systemEvent: "Ny händelse i loggen",
  },
  en: {
    fetchFailed: "Could not fetch notifications",
    orderShipped: "Order shipped",
    orderDelivered: "Order delivered",
    orderRefunded: "Order refunded",
    chatFromLeader: (n: number) =>
      n > 1 ? `${n} new messages from your team leader` : "New message from your team leader",
    chatToTeam: "Message to the whole team",
    chatFromSeller: (name: string, n: number) =>
      n > 1 ? `${n} new messages from ${name}` : `New message from ${name}`,
    sellerPaid: (name: string, amount: string) =>
      `${name} paid ${amount}`,
    sellerNew: (name: string) => `New order from ${name}`,
    status: (status: string) => `Status: ${orderStatusLabel(status, "en")}`,
    teamPaid: (amount: string) => `Order paid: ${amount}`,
    teamNew: "New order for the team",
    customerStatus: (name: string, status: string) =>
      `${name} (${orderStatusLabel(status, "en")})`,
    orgPaid: (amount: string) => `Order paid: ${amount}`,
    orgNew: "New order in the club",
    teamClaimed: (teamName: string) =>
      `Team leader joined: ${teamName}`,
    teamClaimedBody: "The team is now active and can invite sellers.",
    invoicePaid: (amount: string) => `Invoice paid: ${amount}`,
    invoiceIssued: (amount: string) => `Invoice sent: ${amount}`,
    fortnoxInvoice: (id: string) => `Fortnox inv. #${id}`,
    orderShort: (id: string) => `Order #${id}`,
    newLead: (name: string) => `New lead: ${name}`,
    leadSource: (source: string) => `Source: ${source}`,
    incomingProspect: "Incoming prospect",
    calcLeadPublic: "New lead from the web calculator",
    calcLead: (name: string) => `New calculator lead: ${name}`,
    publicWebAssociation: "Open calculator (website)",
    systemEvent: "New event in the log",
  },
} as const;

function formatSek(ore: number, locale: UiLocale): string {
  const amount = Math.round(ore / 100).toLocaleString(
    locale === "en" ? "en-GB" : "sv-SE"
  );
  return locale === "en" ? `SEK ${amount}` : `${amount} kr`;
}

/** Obetalda och avbrutna köp är inga beställningar och ger ingen notis. */
const NOTIFIED_ORDER = and(
  listedOrderSql,
  notInArray(customerOrders.status, ["DRAFT", "FAILED", "CANCELLED"])
);

/** Rubriken säger vad som hänt med ordern. */
function orderHeadline(
  status: string,
  locale: UiLocale,
  texts: { paid: string; fresh: string }
): { type: NotificationItem["type"]; title: string } {
  const t = NOTIF_COPY[locale];
  if (status === "SHIPPED") return { type: "ORDER_UPDATE", title: t.orderShipped };
  if (status === "DELIVERED") return { type: "ORDER_UPDATE", title: t.orderDelivered };
  if (status === "REFUNDED") return { type: "ORDER_UPDATE", title: t.orderRefunded };
  if (countsAsRevenue(status)) return { type: "ORDER_PAID", title: texts.paid };
  return { type: "ORDER_NEW", title: texts.fresh };
}

/**
 * Chattmeddelanden till den inloggade, en rad per tråd. Privata meddelanden
 * tas med tills de är lästa. Meddelanden till hela laget har ingen
 * läsmarkering per säljare och visas därför som övriga notiser.
 */
async function chatItems(
  where: SQL | undefined,
  describe: (
    latest: { sellerName: string; broadcast: boolean },
    count: number
  ) => { title: string; href: string }
): Promise<NotificationItem[]> {
  const rows = await db
    .select({
      id: teamMessages.id,
      body: teamMessages.body,
      createdAt: teamMessages.createdAt,
      recipientSellerId: teamMessages.recipientSellerId,
      sellerName: sellers.displayName,
    })
    .from(teamMessages)
    .leftJoin(sellers, eq(teamMessages.recipientSellerId, sellers.id))
    .where(where)
    .orderBy(desc(teamMessages.createdAt))
    .limit(100);

  const threads = new Map<string | null, { latest: (typeof rows)[number]; count: number }>();
  for (const row of rows) {
    const thread = threads.get(row.recipientSellerId);
    if (thread) thread.count += 1;
    else threads.set(row.recipientSellerId, { latest: row, count: 1 });
  }

  return [...threads.values()].map(({ latest, count }) => ({
    id: `chat:${latest.id}`,
    type: "CHAT_MESSAGE" as const,
    ...describe(
      {
        sellerName: latest.sellerName ?? "",
        broadcast: latest.recipientSellerId === null,
      },
      count
    ),
    body: latest.body.slice(0, 140),
    createdAt: latest.createdAt.toISOString(),
  }));
}

notifications.get("/", async (c) => {
  const locale = resolveUiLocale(c);
  const t = NOTIF_COPY[locale];

  const session = await requireSession(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);

  const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const items: NotificationItem[] = [];

  try {
    // ── SELLER feed: own customer orders ─────────────────────────
    if (session.role === "SELLER") {
      const [seller] = await db
        .select({ id: sellers.id, teamId: sellers.teamId })
        .from(sellers)
        .where(eq(sellers.userId, session.userId))
        .limit(1);
      if (seller) {
        const rows = await db
          .select()
          .from(customerOrders)
          .where(
            and(
              eq(customerOrders.sellerId, seller.id),
              gte(customerOrders.createdAt, since),
              NOTIFIED_ORDER
            )
          )
          .orderBy(desc(customerOrders.createdAt))
          .limit(FEED_LIMIT);
        for (const r of rows) {
          items.push({
            id: `order:${r.id}`,
            ...orderHeadline(r.status, locale, {
              paid: t.sellerPaid(r.customerName, formatSek(r.totalOre, locale)),
              fresh: t.sellerNew(r.customerName),
            }),
            // "Order skickad" säger inte vems, så namnet står under.
            body: countsAsRevenue(r.status) || r.status === "REFUNDED"
              ? t.customerStatus(r.customerName, r.status.toLowerCase())
              : t.status(r.status.toLowerCase()),
            createdAt: r.createdAt.toISOString(),
            href: "/min-shop/bestallningar",
          });
        }
        items.push(
          ...(await chatItems(
            and(
              eq(teamMessages.teamId, seller.teamId),
              gte(teamMessages.createdAt, since),
              ne(teamMessages.senderUserId, session.userId),
              or(
                isNull(teamMessages.recipientSellerId),
                and(
                  eq(teamMessages.recipientSellerId, seller.id),
                  isNull(teamMessages.readAt)
                )
              )
            ),
            (latest, count) => ({
              title: latest.broadcast ? t.chatToTeam : t.chatFromLeader(count),
              href: "/min-shop/chatt",
            })
          ))
        );
      }
    }

    // ── TEAM_LEADER feed: team's customer orders ─────────────────
    if (session.role === "TEAM_LEADER") {
      const [team] = await db
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.leaderId, session.userId))
        .limit(1);
      if (team) {
        const rows = await db
          .select()
          .from(customerOrders)
          .where(
            and(
              eq(customerOrders.teamId, team.id),
              gte(customerOrders.createdAt, since),
              NOTIFIED_ORDER
            )
          )
          .orderBy(desc(customerOrders.createdAt))
          .limit(FEED_LIMIT);
        for (const r of rows) {
          items.push({
            id: `order:${r.id}`,
            ...orderHeadline(r.status, locale, {
              paid: t.teamPaid(formatSek(r.totalOre, locale)),
              fresh: t.teamNew,
            }),
            body: t.customerStatus(r.customerName, r.status.toLowerCase()),
            createdAt: r.createdAt.toISOString(),
            href: "/lag/bestallningar",
          });
        }
        // Bara det säljarna själva skrivit: avsändaren äger trådens säljarkonto.
        items.push(
          ...(await chatItems(
            and(
              eq(teamMessages.teamId, team.id),
              gte(teamMessages.createdAt, since),
              isNull(teamMessages.readAt),
              eq(teamMessages.senderUserId, sellers.userId)
            ),
            (latest, count) => ({
              title: t.chatFromSeller(localizeStored(locale, latest.sellerName), count),
              href: "/lag/chatt",
            })
          ))
        );
      }
    }

    // ── ASSOCIATION_ADMIN feed: org orders + team-invite claims ──
    if (session.role === "ASSOCIATION_ADMIN" && session.orgId) {
      const orderRows = await db
        .select()
        .from(customerOrders)
        .where(
          and(
            eq(customerOrders.orgId, session.orgId),
            gte(customerOrders.createdAt, since),
            NOTIFIED_ORDER
          )
        )
        .orderBy(desc(customerOrders.createdAt))
        .limit(FEED_LIMIT);
      for (const r of orderRows) {
        items.push({
          id: `order:${r.id}`,
          ...orderHeadline(r.status, locale, {
            paid: t.orgPaid(formatSek(r.totalOre, locale)),
            fresh: t.orgNew,
          }),
          body: t.customerStatus(r.customerName, r.status.toLowerCase()),
          createdAt: r.createdAt.toISOString(),
          href: "/forening",
        });
      }
      const claims = await db
        .select()
        .from(teamInvites)
        .where(
          and(
            eq(teamInvites.orgId, session.orgId),
            // Only surface claims, not pending invites — the admin
            // already has the link if it's pending.
            sql`${teamInvites.usedAt} IS NOT NULL`,
            gte(teamInvites.usedAt, since)
          )
        )
        .orderBy(desc(teamInvites.usedAt))
        .limit(10);
      for (const claim of claims) {
        if (!claim.usedAt) continue;
        items.push({
          id: `claim:${claim.id}`,
          type: "TEAM_INVITE_CLAIMED",
          title: t.teamClaimed(claim.teamName),
          body: t.teamClaimedBody,
          createdAt: claim.usedAt.toISOString(),
          href: "/forening/lag",
        });
      }
    }

    // ── CLUB_ADMIN/MEMBER feed: invoice state for own org ────────
    if (
      (session.role === "CLUB_ADMIN" || session.role === "CLUB_MEMBER") &&
      session.orgId
    ) {
      const rows = await db
        .select()
        .from(platformOrders)
        .where(
          and(
            eq(platformOrders.orgId, session.orgId),
            gte(platformOrders.createdAt, since),
            inArray(platformOrders.invoiceStatus, ["ISSUED", "PAID"])
          )
        )
        .orderBy(desc(platformOrders.createdAt))
        .limit(FEED_LIMIT);
      for (const r of rows) {
        items.push({
          id: `invoice:${r.id}`,
          type: r.invoiceStatus === "PAID" ? "INVOICE_PAID" : "INVOICE_ISSUED",
          title:
            r.invoiceStatus === "PAID"
              ? t.invoicePaid(formatSek(r.totalOre, locale))
              : t.invoiceIssued(formatSek(r.totalOre, locale)),
          body: r.fortnoxInvoiceId
            ? t.fortnoxInvoice(r.fortnoxInvoiceId)
            : t.orderShort(r.id.slice(0, 8)),
          createdAt: r.createdAt.toISOString(),
          href: "/portal/fakturor",
        });
      }
    }

    // ── SALES_REP feed: own assigned leads + lead-created audits ─
    if (session.role === "SALES_REP" || session.role === "SALES_ADMIN") {
      const leadRows = await db
        .select()
        .from(organizations)
        .where(
          and(
            or(
              eq(organizations.assignedAsmUserId, session.userId),
              eq(organizations.crmStatus, "LEAD") // SALES_ADMIN sees all
            )!,
            gte(organizations.createdAt, since)
          )
        )
        .orderBy(desc(organizations.createdAt))
        .limit(FEED_LIMIT);
      for (const r of leadRows) {
        if (
          session.role === "SALES_REP" &&
          r.assignedAsmUserId !== session.userId
        ) {
          continue;
        }
        items.push({
          id: `lead:${r.id}`,
          type: "AUDIT_EVENT",
          title: t.newLead(r.name),
          body: r.leadSource
            ? t.leadSource(r.leadSource.toLowerCase())
            : t.incomingProspect,
          createdAt: r.createdAt.toISOString(),
          href: "/portal/pipeline",
        });
      }

      // Föreningskalkylator: leads från säljarens egna delade länkar.
      // SALES_ADMIN ser alla; SALES_REP bara sina egna länkar.
      const leadRows2 = await db
        .select({
          id: calculatorLeads.id,
          email: calculatorLeads.email,
          contactName: calculatorLeads.contactName,
          associationName: calculatorLinks.associationName,
          createdByUserId: calculatorLinks.createdByUserId,
          createdAt: calculatorLeads.createdAt,
        })
        .from(calculatorLeads)
        .innerJoin(
          calculatorLinks,
          eq(calculatorLeads.calculatorLinkId, calculatorLinks.id)
        )
        .where(gte(calculatorLeads.createdAt, since))
        .orderBy(desc(calculatorLeads.createdAt))
        .limit(FEED_LIMIT);
      for (const r of leadRows2) {
        // Leads från den öppna webbkalkylatorn hör inte till någon enskild
        // säljare (sentinel-länk) → visa dem för alla sälj-roller, inte bara
        // länkägaren. Övriga leads filtreras per ägare för SALES_REP.
        // Match stored Swedish sentinel name regardless of UI locale.
        const isPublicWeb =
          r.associationName === NOTIF_COPY.sv.publicWebAssociation;
        if (
          !isPublicWeb &&
          session.role === "SALES_REP" &&
          r.createdByUserId !== session.userId
        ) {
          continue;
        }
        items.push({
          id: `calc-lead:${r.id}`,
          type: "AUDIT_EVENT",
          title: isPublicWeb
            ? t.calcLeadPublic
            : t.calcLead(r.associationName),
          body: isDemoSession(session)
            ? ""
            : r.contactName
              ? `${r.contactName} · ${r.email}`
              : r.email,
          createdAt: r.createdAt.toISOString(),
          href: "/portal/raknesnurra",
        });
      }
    }

    // ── INTERNAL_ADMIN feed: high-signal audit events ────────────
    if (session.role === "INTERNAL_ADMIN") {
      const highSignal = [
        "auth.login.failed",
        "auth.change_password.ok",
        "association.team_invite.claimed",
        "sales.lead.created",
        "association.campaign.created",
      ];
      const rows = await db
        .select()
        .from(auditLogs)
        .where(
          and(
            inArray(auditLogs.action, highSignal),
            gte(auditLogs.createdAt, since)
          )
        )
        .orderBy(desc(auditLogs.createdAt))
        .limit(FEED_LIMIT);
      for (const r of rows) {
        items.push({
          id: `audit:${r.id}`,
          type: "AUDIT_EVENT",
          title: AUDIT_EVENT_LABEL[locale][r.action] ?? t.systemEvent,
          body: "",
          createdAt: r.createdAt.toISOString(),
          href: "/portal/audit-log",
        });
      }
    }

    // Stable sort newest-first across all sources, then cap.
    items.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const trimmed = items.slice(0, FEED_LIMIT);

    return c.json({
      items: trimmed,
      // The "as-of" timestamp lets the FE compute unread counts
      // deterministically against the localStorage `lastReadAt`.
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    log.error({ err, role: session.role }, "notifications fetch failed");
    return c.json({ error: t.fetchFailed }, 500);
  }
});
