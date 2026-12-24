import ExcelJS from "exceljs";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { LOCKED_MARGIN_PERCENT } from "@roots/contracts";
import { db } from "@roots/db";
import { auditLogs, campaigns, customerOrders, organizations, payouts, teams } from "@roots/db/schema";
import { goodsOreSql } from "../order-money";
import type { UiLocale } from "../ui-locale";
import {
  computeTeamSettlement,
  countsInSettlement,
  orderTeamShareSql,
  payoutReviewState,
} from "./compute";

/**
 * Avräkningsnotan: föreningens underlag för bokföringen av en kampanj.
 *
 * Summorna per lag kommer från `computeTeamSettlement`, samma funktion som
 * avräkningen och omräkningen efter en återbetalning använder. Orderlistan
 * hämtas med samma urval (`countsInSettlement`) och samma uttryck för
 * varuvärde och andel, i samma ögonblicksbild av databasen. Notan vägrar
 * byggas om raderna inte summerar till lagens belopp.
 *
 * Notan innehåller inga köparuppgifter och inga bankuppgifter.
 */

const ISSUER = { name: "Ourroots AB", orgNumber: "559355-7126" } as const;

export interface StatementOrder {
  orderNumber: string;
  /** Dagen ordern betalades, i svensk tid (ÅÅÅÅ-MM-DD). */
  date: string;
  teamId: string;
  teamName: string;
  /** Varuvärdet kunden betalade, utan frakt. */
  goodsOre: number;
  /** Återbetalt varuvärde. */
  refundedOre: number;
  /** Det avräkningen räknar på: varuvärde minus återbetalt. */
  netOre: number;
  marginPercent: number;
  /** Föreningens andel av ordern. */
  shareOre: number;
  /** Helt återbetald. Står med för spårbarhet och räknas som noll. */
  fullyRefunded: boolean;
}

export interface StatementPayout {
  status: "PENDING" | "INVOICED" | "PAID";
  /** Beloppet som står på utbetalningen. */
  teamShareOre: number;
  paidAt: string | null;
  paymentReference: string | null;
  /**
   * Utbetalningen är låst (fakturerad eller betald) med ett annat belopp än
   * underlaget ger i dag, eftersom en order återbetalats eller betalats efteråt.
   */
  differsFromStatement: boolean;
  /**
   * Varför beloppen skiljer: "refund" när föreningen fått för mycket (en
   * order återbetalades efter utbetalningen), "late_payment" när föreningen
   * har pengar kvar att få (en order betalades efter utbetalningen). Null när
   * mellanskillnaden är reglerad.
   */
  differenceReason: "refund" | "late_payment" | null;
  /** När hela mellanskillnaden reglerades, annars null. */
  differenceSettledAt: string | null;
}

export interface StatementTeam {
  teamId: string;
  teamName: string;
  orderCount: number;
  totalSalesOre: number;
  teamShareOre: number;
  rootsShareOre: number;
  payout: StatementPayout | null;
}

export interface SettlementStatement {
  issuer: { name: string; orgNumber: string };
  organization: { id: string; name: string; orgNumber: string | null };
  campaign: {
    id: string;
    name: string;
    slug: string;
    status: string;
    startDate: string;
    /** Planerat slutdatum. */
    endDate: string;
    /** Dagen kampanjen avslutades (svensk tid), om den är avslutad och dagen är känd. */
    endedOn: string | null;
    /** Periodens sista dag på notan: avslutsdagen när den finns, annars det planerade. */
    periodEnd: string;
  };
  generatedAt: string;
  /** Kampanjen är avslutad men inte avräknad: beloppen kan ändras. */
  preliminary: boolean;
  marginPercent: number;
  orders: StatementOrder[];
  teams: StatementTeam[];
  totals: {
    orderCount: number;
    goodsOre: number;
    refundedOre: number;
    totalSalesOre: number;
    teamShareOre: number;
    rootsShareOre: number;
  };
  payout: {
    /**
     * NONE: ingen utbetalning skapad. PARTLY_PAID: några lag är betalda.
     * NOTHING_DUE: inget att betala ut, antingen för att allt är återbetalt
     * eller för att kampanjen avräknats utan försäljning.
     */
    status: "NONE" | "PENDING" | "INVOICED" | "PAID" | "PARTLY_PAID" | "NOTHING_DUE";
    paidOre: number;
    pendingOre: number;
  };
  /** Manuella ordrar som ingen bekräftat och som därför inte ingår. */
  unverifiedManual: { count: number; ore: number };
}

function shortOrderNumber(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

const STOCKHOLM_DAY = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function stockholmDay(date: Date): string {
  return STOCKHOLM_DAY.format(date);
}

/** En väntande utbetalning på noll kronor: lagets ordrar är helt återbetalda. */
export function nothingDue(payout: { status: string; teamShareOre: number }): boolean {
  return payout.status === "PENDING" && payout.teamShareOre === 0;
}

/** Notan för en kampanj, eller null om kampanjen inte finns. */
export async function buildSettlementStatement(
  campaignId: string,
  now: Date = new Date()
): Promise<SettlementStatement | null> {
  return db.transaction(
    async (tx) => {
      const [campaign] = await tx
        .select()
        .from(campaigns)
        .where(eq(campaigns.id, campaignId))
        .limit(1);
      if (!campaign) return null;

      const [org] = await tx
        .select({
          id: organizations.id,
          name: organizations.name,
          displayName: organizations.displayName,
          orgNumber: organizations.orgNumber,
        })
        .from(organizations)
        .where(eq(organizations.id, campaign.orgId))
        .limit(1);

      // Samma lag som avräkningen går igenom.
      const teamList = await tx
        .select({ id: teams.id, name: teams.name })
        .from(teams)
        .where(eq(teams.campaignId, campaignId))
        .orderBy(asc(teams.name));
      const teamIds = teamList.map((t) => t.id);
      const teamName = new Map(teamList.map((t) => [t.id, t.name]));

      const payoutRows = await tx.select().from(payouts).where(eq(payouts.campaignId, campaignId));
      const payoutByTeam = new Map(payoutRows.map((p) => [p.teamId, p]));

      const paidMoment = sql<Date>`COALESCE(${customerOrders.paidAt}, ${customerOrders.createdAt})`;
      const orderColumns = {
        id: customerOrders.id,
        teamId: customerOrders.teamId,
        paidAt: customerOrders.paidAt,
        createdAt: customerOrders.createdAt,
        totalOre: customerOrders.totalOre,
        shippingOre: customerOrders.shippingOre,
        marginPercentAtSale: customerOrders.marginPercentAtSale,
        netOre: sql<number>`${goodsOreSql}`.mapWith(Number),
        shareOre: sql<number>`${orderTeamShareSql}`.mapWith(Number),
      };
      const inTeams = teamIds.length > 0 ? inArray(customerOrders.teamId, teamIds) : sql`false`;

      const counted = await tx
        .select(orderColumns)
        .from(customerOrders)
        .where(and(eq(customerOrders.campaignId, campaignId), inTeams, countsInSettlement))
        .orderBy(asc(paidMoment), asc(customerOrders.id));

      // Helt återbetalda ordrar ingår inte i avräkningen. De visas ändå, med
      // noll kronor, så att föreningen känner igen dem från sin orderlista.
      const refunded = await tx
        .select(orderColumns)
        .from(customerOrders)
        .where(
          and(
            eq(customerOrders.campaignId, campaignId),
            inTeams,
            eq(customerOrders.status, "REFUNDED"),
            sql`(${customerOrders.isManual} = false OR ${customerOrders.verifiedAt} IS NOT NULL)`
          )
        )
        .orderBy(asc(paidMoment), asc(customerOrders.id));

      const orders: StatementOrder[] = [];
      for (const o of counted) {
        const goodsOre = Math.max(0, o.totalOre - o.shippingOre);
        orders.push({
          orderNumber: shortOrderNumber(o.id),
          date: stockholmDay(o.paidAt ?? o.createdAt),
          teamId: o.teamId,
          teamName: teamName.get(o.teamId) ?? "",
          goodsOre,
          refundedOre: Math.max(0, goodsOre - o.netOre),
          netOre: o.netOre,
          marginPercent: o.marginPercentAtSale ?? LOCKED_MARGIN_PERCENT,
          shareOre: o.shareOre,
          fullyRefunded: false,
        });
      }
      for (const o of refunded) {
        const goodsOre = Math.max(0, o.totalOre - o.shippingOre);
        orders.push({
          orderNumber: shortOrderNumber(o.id),
          date: stockholmDay(o.paidAt ?? o.createdAt),
          teamId: o.teamId,
          teamName: teamName.get(o.teamId) ?? "",
          goodsOre,
          refundedOre: goodsOre,
          netOre: 0,
          marginPercent: o.marginPercentAtSale ?? LOCKED_MARGIN_PERCENT,
          shareOre: 0,
          fullyRefunded: true,
        });
      }
      orders.sort((a, b) => a.date.localeCompare(b.date) || a.orderNumber.localeCompare(b.orderNumber));

      const statementTeams: StatementTeam[] = [];
      const unverifiedManual = { count: 0, ore: 0 };
      for (const team of teamList) {
        const computed = await computeTeamSettlement(tx, campaignId, team.id);
        const rows = orders.filter((o) => o.teamId === team.id && !o.fullyRefunded);
        const rowsNet = rows.reduce((sum, o) => sum + o.netOre, 0);
        const rowsShare = rows.reduce((sum, o) => sum + o.shareOre, 0);
        if (rowsNet !== computed.totalSalesOre || rowsShare !== computed.teamShareOre) {
          throw new Error(
            `settlement statement does not add up for campaign ${campaignId}, team ${team.id}`
          );
        }
        unverifiedManual.count += computed.unverifiedManualCount;
        unverifiedManual.ore += computed.unverifiedManualOre;

        const payout = payoutByTeam.get(team.id);
        if (rows.length === 0 && !payout) continue;
        const locked = payout?.status === "INVOICED" || payout?.status === "PAID";
        const review = payout && locked ? payoutReviewState(payout, computed) : null;
        const outstanding =
          !!review && (review.outstandingOre > 0 || review.outstandingUnderpaidOre > 0);
        const differs =
          !!review && (review.overpaidOre > 0 || review.underpaidOre > 0 || outstanding);
        statementTeams.push({
          teamId: team.id,
          teamName: team.name,
          orderCount: rows.length,
          totalSalesOre: computed.totalSalesOre,
          teamShareOre: computed.teamShareOre,
          rootsShareOre: computed.rootsShareOre,
          payout: payout
            ? {
                status: payout.status,
                teamShareOre: payout.teamShareOre,
                paidAt: payout.paidAt ? payout.paidAt.toISOString() : null,
                paymentReference: payout.paymentReference,
                differsFromStatement: differs,
                differenceReason: !outstanding
                  ? null
                  : review.outstandingOre > 0
                    ? "refund"
                    : "late_payment",
                differenceSettledAt:
                  differs && !outstanding
                    ? (payout.reviewResolvedAt?.toISOString() ?? null)
                    : null,
              }
            : null,
        });
      }

      // Kampanjen kan ha avslutats före (eller efter) det planerade slutdatumet.
      // Dagen står bara i audit-loggen, från när kampanjen sattes till avslutad.
      let endedOn: string | null = null;
      if (campaign.status === "ENDED" || campaign.status === "SETTLED") {
        const [ended] = await tx
          .select({ at: auditLogs.createdAt })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.entityType, "campaign"),
              eq(auditLogs.entityId, campaignId),
              eq(auditLogs.action, "campaign.status.changed"),
              sql`${auditLogs.meta}->>'to' = 'ENDED'`
            )
          )
          .orderBy(desc(auditLogs.createdAt))
          .limit(1);
        endedOn = ended ? stockholmDay(ended.at) : null;
      }

      const counting = orders.filter((o) => !o.fullyRefunded);
      const anyPayout = statementTeams.some((t) => t.payout);
      const withPayout = statementTeams.filter((t) => t.payout && !nothingDue(t.payout));
      const paid = withPayout.filter((t) => t.payout!.status === "PAID");
      // Avräkningen skapar ingen utbetalning för lag utan försäljning.
      const settledEmpty =
        campaign.status === "SETTLED" && statementTeams.every((t) => t.teamShareOre === 0);
      const payoutStatus: SettlementStatement["payout"]["status"] = !anyPayout
        ? settledEmpty
          ? "NOTHING_DUE"
          : "NONE"
        : withPayout.length === 0
          ? "NOTHING_DUE"
          : paid.length === withPayout.length
            ? "PAID"
            : paid.length > 0
              ? "PARTLY_PAID"
              : withPayout.some((t) => t.payout!.status === "INVOICED")
                ? "INVOICED"
                : "PENDING";

      return {
        issuer: { ...ISSUER },
        organization: {
          id: campaign.orgId,
          name: org?.displayName ?? org?.name ?? "",
          orgNumber: org?.orgNumber ?? null,
        },
        campaign: {
          id: campaign.id,
          name: campaign.name,
          slug: campaign.slug,
          status: campaign.status,
          startDate: campaign.startDate,
          endDate: campaign.endDate,
          endedOn,
          periodEnd: endedOn ?? campaign.endDate,
        },
        generatedAt: now.toISOString(),
        preliminary: campaign.status !== "SETTLED",
        marginPercent: LOCKED_MARGIN_PERCENT,
        orders,
        teams: statementTeams,
        totals: {
          orderCount: counting.length,
          goodsOre: orders.reduce((sum, o) => sum + o.goodsOre, 0),
          refundedOre: orders.reduce((sum, o) => sum + o.refundedOre, 0),
          totalSalesOre: statementTeams.reduce((sum, t) => sum + t.totalSalesOre, 0),
          teamShareOre: statementTeams.reduce((sum, t) => sum + t.teamShareOre, 0),
          rootsShareOre: statementTeams.reduce((sum, t) => sum + t.rootsShareOre, 0),
        },
        payout: {
          status: payoutStatus,
          paidOre: paid.reduce((sum, t) => sum + t.payout!.teamShareOre, 0),
          pendingOre: withPayout
            .filter((t) => t.payout!.status !== "PAID")
            .reduce((sum, t) => sum + t.payout!.teamShareOre, 0),
        },
        unverifiedManual,
      };
    },
    // En ögonblicksbild: orderlistan och summorna läses ur samma läge även
    // om en order betalas eller återbetalas medan notan byggs.
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
}

// ── Filer ────────────────────────────────────────────────────────

const LABELS = {
  sv: {
    title: "Avräkningsnota",
    preliminaryTitle: "Preliminär avräkningsnota",
    from: "Från",
    association: "Förening",
    orgNumber: "Organisationsnummer",
    campaign: "Kampanj",
    period: "Period",
    created: "Skapad",
    payoutStatus: "Utbetalning",
    order: "Ordernummer",
    date: "Datum",
    team: "Lag",
    goods: "Varuvärde (kr)",
    refunded: "Återbetalt (kr)",
    net: "Försäljning (kr)",
    percent: "Andel (%)",
    share: "Föreningens andel (kr)",
    note: "Anmärkning",
    fullyRefunded: "Helt återbetald",
    partlyRefunded: "Delvis återbetald",
    sum: "Summa",
    totalSales: "Summa försäljning",
    clubShare: "Föreningens andel",
    perTeam: "Per lag",
    orders: "Antal ordrar",
    paidOut: "Utbetalt (kr)",
    paidAt: "Betald",
    reference: "Referens",
    differs:
      "Utbetalt belopp skiljer sig från underlaget eftersom en order återbetalats efter utbetalningen. Roots reglerar mellanskillnaden med föreningen.",
    differsLatePayment:
      "Utbetalt belopp är lägre än underlaget eftersom en order betalades efter utbetalningen. Roots betalar ut mellanskillnaden till föreningen.",
    differenceSettled:
      "{team}: utbetalt belopp skiljer sig från underlaget eftersom en order ändrats efter utbetalningen. Mellanskillnaden reglerades {date}.",
    basis:
      "Varuvärdet är det kunderna betalat för varor, utan frakt. Återbetalt är avdraget. Föreningens andel räknas per order.",
    unverified: "Manuella ordrar som inte är bekräftade ingår inte: {count} st, {amount} kr.",
    statuses: {
      NONE: "Inte avräknad",
      PENDING: "Väntar på utbetalning",
      INVOICED: "Fakturerad",
      PAID: "Utbetald",
      PARTLY_PAID: "Delvis utbetald",
      NOTHING_DUE: "Inget att betala ut",
    },
  },
  en: {
    title: "Settlement statement",
    preliminaryTitle: "Preliminary settlement statement",
    from: "From",
    association: "Club",
    orgNumber: "Company registration number",
    campaign: "Campaign",
    period: "Period",
    created: "Created",
    payoutStatus: "Payout",
    order: "Order number",
    date: "Date",
    team: "Team",
    goods: "Goods value (SEK)",
    refunded: "Refunded (SEK)",
    net: "Sales (SEK)",
    percent: "Share (%)",
    share: "Club share (SEK)",
    note: "Note",
    fullyRefunded: "Fully refunded",
    partlyRefunded: "Partly refunded",
    sum: "Total",
    totalSales: "Total sales",
    clubShare: "Club share",
    perTeam: "Per team",
    orders: "Orders",
    paidOut: "Paid out (SEK)",
    paidAt: "Paid",
    reference: "Reference",
    differs:
      "The amount paid differs from this statement because an order was refunded after the payout. Roots settles the difference with the club.",
    differsLatePayment:
      "The amount paid is lower than this statement because an order was paid after the payout. Roots pays the difference to the club.",
    differenceSettled:
      "{team}: the amount paid differs from this statement because an order changed after the payout. The difference was settled on {date}.",
    basis:
      "Goods value is what customers paid for goods, without shipping. Refunds are deducted. The club share is calculated per order.",
    unverified: "Manual orders that are not confirmed are not included: {count}, SEK {amount}.",
    statuses: {
      NONE: "Not settled",
      PENDING: "Awaiting payout",
      INVOICED: "Invoiced",
      PAID: "Paid out",
      PARTLY_PAID: "Partly paid out",
      NOTHING_DUE: "Nothing to pay out",
    },
  },
} as const;

/** Öre till kronor som tal med två decimaler. */
const kr = (ore: number) => Math.round(ore) / 100;

/**
 * Text som börjar med =, +, - eller @ tolkas av Excel som en formel. Namn på
 * lag och kampanjer skrivs in av användare och får aldrig bli körbara.
 */
function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function metaRows(statement: SettlementStatement, locale: UiLocale): Array<[string, string]> {
  const t = LABELS[locale];
  return [
    [t.from, `${statement.issuer.name}, ${statement.issuer.orgNumber}`],
    [t.association, statement.organization.name],
    [t.orgNumber, statement.organization.orgNumber ?? ""],
    [t.campaign, statement.campaign.name],
    [t.period, `${statement.campaign.startDate} – ${statement.campaign.periodEnd}`],
    [t.created, stockholmDay(new Date(statement.generatedAt))],
    [t.payoutStatus, t.statuses[statement.payout.status]],
  ];
}

function teamPayoutStatus(
  team: StatementTeam,
  preliminary: boolean
): keyof (typeof LABELS)["sv"]["statuses"] {
  // Avräkningen lägger ingen utbetalning för ett lag utan något att få.
  if (!team.payout) return !preliminary && team.teamShareOre === 0 ? "NOTHING_DUE" : "NONE";
  return nothingDue(team.payout) ? "NOTHING_DUE" : team.payout.status;
}

function orderNote(order: StatementOrder, locale: UiLocale): string {
  const t = LABELS[locale];
  if (order.fullyRefunded) return t.fullyRefunded;
  return order.refundedOre > 0 ? t.partlyRefunded : "";
}

function footnotes(statement: SettlementStatement, locale: UiLocale): string[] {
  const t = LABELS[locale];
  const notes: string[] = [t.basis];
  if (statement.unverifiedManual.count > 0) {
    notes.push(
      t.unverified
        .replace("{count}", String(statement.unverifiedManual.count))
        .replace("{amount}", kr(statement.unverifiedManual.ore).toFixed(2))
    );
  }
  if (statement.teams.some((team) => team.payout?.differenceReason === "refund")) {
    notes.push(t.differs);
  }
  if (statement.teams.some((team) => team.payout?.differenceReason === "late_payment")) {
    notes.push(t.differsLatePayment);
  }
  for (const team of statement.teams) {
    if (!team.payout?.differenceSettledAt) continue;
    notes.push(
      t.differenceSettled
        .replace("{team}", () => team.teamName)
        .replace("{date}", stockholmDay(new Date(team.payout.differenceSettledAt)))
    );
  }
  return notes;
}

export async function statementToXlsx(
  statement: SettlementStatement,
  locale: UiLocale = "sv"
): Promise<Buffer> {
  const t = LABELS[locale];
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date(statement.generatedAt);
  const money = "#,##0.00";

  const sheet = workbook.addWorksheet(t.title);
  sheet.columns = [
    { width: 22 },
    { width: 14 },
    { width: 28 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 11 },
    { width: 22 },
    { width: 20 },
  ];
  const titleRow = sheet.addRow([statement.preliminary ? t.preliminaryTitle : t.title]);
  titleRow.font = { bold: true, size: 14 };
  for (const [label, value] of metaRows(statement, locale)) {
    const row = sheet.addRow([label, safeText(value)]);
    row.getCell(1).font = { bold: true };
  }
  sheet.addRow([]);

  const header = sheet.addRow([
    t.order,
    t.date,
    t.team,
    t.goods,
    t.refunded,
    t.net,
    t.percent,
    t.share,
    t.note,
  ]);
  header.font = { bold: true };
  for (const order of statement.orders) {
    const row = sheet.addRow([
      order.orderNumber,
      order.date,
      safeText(order.teamName),
      kr(order.goodsOre),
      kr(order.refundedOre),
      kr(order.netOre),
      order.marginPercent,
      kr(order.shareOre),
      orderNote(order, locale),
    ]);
    for (const col of [4, 5, 6, 8]) row.getCell(col).numFmt = money;
  }
  const sum = sheet.addRow([
    t.sum,
    "",
    "",
    kr(statement.totals.goodsOre),
    kr(statement.totals.refundedOre),
    kr(statement.totals.totalSalesOre),
    "",
    kr(statement.totals.teamShareOre),
    "",
  ]);
  sum.font = { bold: true };
  for (const col of [4, 5, 6, 8]) sum.getCell(col).numFmt = money;
  sheet.addRow([]);
  for (const note of footnotes(statement, locale)) sheet.addRow([safeText(note)]);

  const perTeam = workbook.addWorksheet(t.perTeam);
  perTeam.columns = [
    { header: t.team, width: 28 },
    { header: t.orders, width: 14 },
    { header: t.net, width: 18 },
    { header: t.share, width: 22 },
    { header: t.payoutStatus, width: 24 },
    { header: t.paidOut, width: 16 },
    { header: t.paidAt, width: 14 },
    { header: t.reference, width: 26 },
  ];
  perTeam.getRow(1).font = { bold: true };
  for (const team of statement.teams) {
    const row = perTeam.addRow([
      safeText(team.teamName),
      team.orderCount,
      kr(team.totalSalesOre),
      kr(team.teamShareOre),
      t.statuses[teamPayoutStatus(team, statement.preliminary)],
      team.payout?.status === "PAID" ? kr(team.payout.teamShareOre) : "",
      team.payout?.paidAt ? stockholmDay(new Date(team.payout.paidAt)) : "",
      safeText(team.payout?.paymentReference ?? ""),
    ]);
    for (const col of [3, 4, 6]) row.getCell(col).numFmt = money;
  }
  const teamSum = perTeam.addRow([
    t.sum,
    statement.totals.orderCount,
    kr(statement.totals.totalSalesOre),
    kr(statement.totals.teamShareOre),
    t.statuses[statement.payout.status],
    kr(statement.payout.paidOre),
    "",
    "",
  ]);
  teamSum.font = { bold: true };
  for (const col of [3, 4, 6]) teamSum.getCell(col).numFmt = money;

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** Byte order mark: får Excel att läsa filen som UTF-8, så att å, ä och ö blir rätt. */
const CSV_BOM = String.fromCharCode(0xfeff);

/** Semikolonseparerad med BOM och decimalkomma, så att svensk Excel öppnar den rätt. */
export function statementToCsv(statement: SettlementStatement, locale: UiLocale = "sv"): string {
  const t = LABELS[locale];
  const amount = (ore: number) => kr(ore).toFixed(2).replace(".", ",");
  const cell = (value: string | number) => {
    const text = typeof value === "number" ? String(value) : safeText(value);
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const line = (...cells: Array<string | number>) => cells.map(cell).join(";");

  const lines: string[] = [line(statement.preliminary ? t.preliminaryTitle : t.title)];
  for (const [label, value] of metaRows(statement, locale)) lines.push(line(label, value));
  lines.push("");
  lines.push(
    line(t.order, t.date, t.team, t.goods, t.refunded, t.net, t.percent, t.share, t.note)
  );
  for (const order of statement.orders) {
    lines.push(
      line(
        order.orderNumber,
        order.date,
        order.teamName,
        amount(order.goodsOre),
        amount(order.refundedOre),
        amount(order.netOre),
        order.marginPercent,
        amount(order.shareOre),
        orderNote(order, locale)
      )
    );
  }
  lines.push(
    line(
      t.sum,
      "",
      "",
      amount(statement.totals.goodsOre),
      amount(statement.totals.refundedOre),
      amount(statement.totals.totalSalesOre),
      "",
      amount(statement.totals.teamShareOre),
      ""
    )
  );
  lines.push("");
  lines.push(line(t.team, t.orders, t.net, t.share, t.payoutStatus, t.paidOut, t.paidAt, t.reference));
  for (const team of statement.teams) {
    lines.push(
      line(
        team.teamName,
        team.orderCount,
        amount(team.totalSalesOre),
        amount(team.teamShareOre),
        t.statuses[teamPayoutStatus(team, statement.preliminary)],
        team.payout?.status === "PAID" ? amount(team.payout.teamShareOre) : "",
        team.payout?.paidAt ? stockholmDay(new Date(team.payout.paidAt)) : "",
        team.payout?.paymentReference ?? ""
      )
    );
  }
  lines.push("");
  for (const note of footnotes(statement, locale)) lines.push(line(note));
  return `${CSV_BOM}${lines.join("\r\n")}\r\n`;
}
