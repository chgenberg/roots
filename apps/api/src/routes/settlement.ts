import { Hono } from "hono";
import type { Context } from "hono";
import { eq, and, asc, isNull, lt, or } from "drizzle-orm";
import { LOCKED_MARGIN_PERCENT } from "@roots/contracts";
import { db } from "@roots/db";
import {
  campaigns,
  teams,
  payouts,
  organizations,
  users,
} from "@roots/db/schema";
import { getSession, isDemoSession } from "../lib/session";
import { getInvoiceProvider } from "../lib/invoicing";
import type { SessionData } from "../lib/session";
import { getSessionId, requireSession } from "../lib/http-session";
import { childLogger } from "../lib/logger";
import { auditLog, requestContext } from "../lib/audit";
import { stockholmDateIso } from "../lib/date";
import {
  payoutDetailsStatus,
} from "../lib/payout-details";
import { loadPayoutDetails, loadPayoutDetailsForOrgs } from "../lib/payout-details-store";
import { redis } from "../lib/redis";
import { endCampaignForSettlement, generateCampaignSettlement } from "../lib/settlement/close";
import {
  computeSettlementByTeam,
  computeTeamSettlement,
  payoutReviewState,
} from "../lib/settlement/compute";
import {
  buildSettlementStatement,
  statementToCsv,
  statementToXlsx,
} from "../lib/settlement/statement";
import { localizeDemoCampaignName } from "../lib/demo-i18n";
import { slugify } from "../lib/slug";
import { resolveUiLocale, uiError, uiErrorFill } from "../lib/ui-locale";
import { settlement as settlementTexts } from "../i18n/texts/settlement";

const log = childLogger("settlement");

const UUID_RE = /^[0-9a-f-]{36}$/i;

export const settlement = new Hono();

async function requireAdmin(c: Context): Promise<SessionData | null> {
  const sessionId = getSessionId(c);
  if (!sessionId) return null;
  try {
    const session = await getSession(sessionId);
    if (
      !session ||
      (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN")
    ) {
      return null;
    }
    // MASTERPLAN_01 KC2.1: settlement writes real payouts (and triggers
    // Fortnox). Demo-sessions live in memory with `orgId: null` so they
    // would either crash or — worse — settle an arbitrary org. Reject.
    if (isDemoSession(session)) return null;
    return session;
  } catch {
    return null;
  }
}

settlement.post("/generate/:campaignId", async (c) => {
  const session = await requireAdmin(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "permissionDenied") }, 403);

  const campaignId = c.req.param("campaignId");
  if (!UUID_RE.test(campaignId)) {
    return c.json({ error: uiError(locale, "campaignNotFound") }, 404);
  }

  try {
    // Föreningens admin och intern admin går genom samma funktion: samma
    // lås, samma beräkning och samma rad i audit-loggen.
    const result = await generateCampaignSettlement(
      campaignId,
      session,
      requestContext((n) => c.req.header(n))
    );
    switch (result.kind) {
      case "lock_unavailable":
        return c.json({ error: uiError(locale, "settlementLockUnavailable") }, 503);
      case "already_running":
        return c.json({ error: uiError(locale, "settlementAlreadyRunning") }, 409);
      case "not_found":
        return c.json({ error: uiError(locale, "campaignNotFound") }, 404);
      case "forbidden":
        return c.json({ error: uiError(locale, "permissionDeniedForCampaign") }, 403);
      case "wrong_status":
        return c.json({ error: uiError(locale, "campaignMustBeEndedForSettlement") }, 400);
      case "settled":
        return c.json({ ok: true, settlements: result.settlements });
    }
  } catch (err) {
    log.error({ err }, "Settlement generation failed");
    return c.json({ error: uiError(locale, "settlementFailed") }, 500);
  }
});

// ── Intern admin: kampanjer som väntar på avslut eller avräkning ──
//
// Glömmer föreningen att avsluta kampanjen eller starta avräkningen blir det
// ingen utbetalning. Intern admin kan göra båda stegen i föreningens ställe
// från /portal/utbetalningar. Ingenting görs automatiskt.

async function requireInternalAdmin(c: Context): Promise<SessionData | null> {
  const session = await requireSession(c);
  return session?.role === "INTERNAL_ADMIN" ? session : null;
}

settlement.get("/admin/campaigns", async (c) => {
  const locale = resolveUiLocale(c);
  const session = await requireInternalAdmin(c);
  if (!session) return c.json({ error: uiError(locale, "permissionDenied") }, 403);

  try {
    const today = stockholmDateIso();
    const rows = await db
      .select({
        id: campaigns.id,
        name: campaigns.name,
        status: campaigns.status,
        startDate: campaigns.startDate,
        endDate: campaigns.endDate,
        updatedAt: campaigns.updatedAt,
        orgId: campaigns.orgId,
        orgName: organizations.name,
        orgDisplayName: organizations.displayName,
      })
      .from(campaigns)
      .leftJoin(organizations, eq(campaigns.orgId, organizations.id))
      .where(
        or(
          eq(campaigns.status, "ENDED"),
          and(eq(campaigns.status, "ACTIVE"), lt(campaigns.endDate, today))
        )
      )
      .orderBy(asc(campaigns.endDate));

    c.header("Cache-Control", "no-store");
    // Demokontot har ingen tvåfaktor och får, som på Idag, bara antalet.
    if (isDemoSession(session)) {
      return c.json({ today, redacted: true, count: rows.length, campaigns: [] });
    }

    const sums = await computeSettlementByTeam(
      db,
      rows.map((r) => r.id)
    );
    const bank = await loadPayoutDetailsForOrgs(rows.map((r) => r.orgId));

    return c.json({
      today,
      redacted: false,
      count: rows.length,
      campaigns: rows.map((r) => {
        const teamSums = sums.filter((s) => s.campaignId === r.id);
        return {
          id: r.id,
          name: localizeDemoCampaignName(locale, r.name),
          status: r.status,
          startDate: r.startDate,
          endDate: r.endDate,
          orgId: r.orgId,
          orgName: r.orgDisplayName ?? r.orgName ?? "",
          // Vad avräkningen skulle ge om den startades nu.
          totalSalesOre: teamSums.reduce((sum, s) => sum + s.totalSalesOre, 0),
          teamShareOre: teamSums.reduce((sum, s) => sum + s.teamShareOre, 0),
          orderCount: teamSums.reduce((sum, s) => sum + s.orderCount, 0),
          payoutDetails: payoutDetailsStatus(bank.get(r.orgId)),
        };
      }),
    });
  } catch (err) {
    log.error({ err }, "admin campaign list failed");
    return c.json({ error: uiError(locale, "couldNotFetchSettlement") }, 500);
  }
});

settlement.post("/admin/campaigns/:campaignId/end", async (c) => {
  const locale = resolveUiLocale(c);
  const session = await requireInternalAdmin(c);
  if (!session) return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotEndCampaigns") }, 403);
  }

  const campaignId = c.req.param("campaignId");
  if (!UUID_RE.test(campaignId)) {
    return c.json({ error: uiError(locale, "invalidCampaignIdLower") }, 400);
  }

  try {
    const result = await endCampaignForSettlement(
      campaignId,
      session,
      requestContext((n) => c.req.header(n))
    );
    switch (result.kind) {
      case "not_found":
        return c.json({ error: uiError(locale, "campaignNotFoundThe") }, 404);
      case "forbidden":
        return c.json({ error: uiError(locale, "permissionDenied") }, 403);
      case "already":
        return c.json({
          ok: true,
          alreadyEnded: true,
          id: result.campaign.id,
          status: result.campaign.status,
        });
      case "wrong_status":
        return c.json(
          { error: uiError(locale, "campaignCannotEndStatusPrefix") + result.status + "." },
          409
        );
      case "not_past_end_date":
        return c.json({ error: uiError(locale, "campaignNotPastEndDate") }, 409);
      case "ended":
        return c.json({
          ok: true,
          id: result.campaign.id,
          name: result.campaign.name,
          status: result.campaign.status,
        });
    }
  } catch (err) {
    log.error({ err, campaignId }, "admin campaign end failed");
    return c.json({ error: uiError(locale, "couldNotEndCampaign") }, 500);
  }
});

// ── Avräkningsnota ───────────────────────────────────────────────
//
// GET /v1/settlement/statement/:campaignId            JSON, för utskriftssidan
// GET /v1/settlement/statement/:campaignId?format=xlsx|csv   fil
//
// Föreningens admin ser sin egen förenings kampanjer, intern admin alla.
settlement.get("/statement/:campaignId", async (c) => {
  const session = await requireAdmin(c);
  const locale = resolveUiLocale(c, c.req.query("locale"));
  if (!session) return c.json({ error: uiError(locale, "permissionDenied") }, 403);

  const campaignId = c.req.param("campaignId");
  if (!UUID_RE.test(campaignId)) {
    return c.json({ error: uiError(locale, "campaignNotFound") }, 404);
  }
  const formatQuery = c.req.query("format");
  const format = formatQuery === "xlsx" || formatQuery === "csv" ? formatQuery : "json";

  try {
    const [campaign] = await db
      .select({ id: campaigns.id, orgId: campaigns.orgId, status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);
    if (!campaign) return c.json({ error: uiError(locale, "campaignNotFound") }, 404);
    if (session.role !== "INTERNAL_ADMIN" && campaign.orgId !== session.orgId) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    // En pågående kampanj har inget underlag att bokföra än.
    if (campaign.status !== "ENDED" && campaign.status !== "SETTLED") {
      return c.json({ error: uiError(locale, "statementNotAvailable") }, 409);
    }

    const statement = await buildSettlementStatement(campaignId);
    if (!statement) return c.json({ error: uiError(locale, "campaignNotFound") }, 404);
    statement.campaign.name = localizeDemoCampaignName(
      locale,
      statement.campaign.name,
      statement.campaign.slug
    );

    c.header("Cache-Control", "no-store");
    if (format === "json") return c.json({ statement });

    const day = stockholmDateIso(new Date(statement.generatedAt));
    const t = settlementTexts[locale];
    const slug =
      statement.campaign.slug.replace(/[^a-z0-9-]/gi, "").slice(0, 60) || slugify(t.campaign);
    c.header(
      "Content-Disposition",
      `attachment; filename="Roots_${slugify(t.title)}_${slug}_${day}.${format}"`
    );
    if (format === "csv") {
      c.header("Content-Type", "text/csv; charset=utf-8");
      return c.body(statementToCsv(statement, locale));
    }
    c.header(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    return c.body(new Uint8Array(await statementToXlsx(statement, locale)));
  } catch (err) {
    log.error({ err, campaignId }, "settlement statement failed");
    return c.json({ error: uiError(locale, "statementFailed") }, 500);
  }
});

settlement.get("/by-campaign/:campaignId", async (c) => {
  const session = await requireAdmin(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "permissionDenied") }, 403);

  const campaignId = c.req.param("campaignId");

  try {
    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);

    if (!campaign) return c.json({ error: uiError(locale, "campaignNotFound") }, 404);

    if (
      session.role !== "INTERNAL_ADMIN" &&
      campaign.orgId !== session.orgId
    ) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    const payoutList = await db
      .select()
      .from(payouts)
      .where(eq(payouts.campaignId, campaignId));

    const teamList = await db
      .select()
      .from(teams)
      .where(eq(teams.campaignId, campaignId));

    const teamMap = new Map(teamList.map((t) => [t.id, t.name]));

    // Utbetalningar som inte längre stämmer mot försäljningen: det som
    // återstår att reglera, åt ena eller andra hållet.
    const differences = new Map<string, { stillOwedOre: number; paidTooMuchOre: number }>();
    for (const p of payoutList) {
      if (!p.reviewRequiredAt) continue;
      const review = payoutReviewState(
        p,
        await computeTeamSettlement(db, p.campaignId, p.teamId)
      );
      if (!review.needsReview) continue;
      differences.set(p.id, {
        stillOwedOre: review.outstandingUnderpaidOre,
        paidTooMuchOre: review.outstandingOre,
      });
    }

    return c.json({
      campaign: {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        marginPercent: LOCKED_MARGIN_PERCENT,
      },
      payouts: payoutList.map((p) => ({
        id: p.id,
        teamId: p.teamId,
        teamName: teamMap.get(p.teamId) || uiError(locale, "unknownTeam"),
        totalSalesOre: p.totalSalesOre,
        rootsShareOre: p.rootsShareOre,
        teamShareOre: p.teamShareOre,
        status: p.status,
        fortnoxInvoiceId: p.fortnoxInvoiceId,
        stillOwedOre: differences.get(p.id)?.stillOwedOre ?? 0,
        paidTooMuchOre: differences.get(p.id)?.paidTooMuchOre ?? 0,
      })),
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch settlement by campaign");
    return c.json({ error: uiError(locale, "couldNotFetchSettlement") }, 500);
  }
});

settlement.post("/create-invoice/:payoutId", async (c) => {
  const session = await requireAdmin(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "permissionDenied") }, 403);

  // Scout fix 2026-05-26 (Integration CRIT-settlement-null): med
  // FORTNOX_ENABLED=false används NullProvider som skapar
  // "NULL-INV-*"-id:n i process-minne. Om någon kör create-invoice i
  // prod utan riktig Fortnox sparas detta i DB som om fakturan
  // existerade — bokföringsmässig blackhole vid restart. Vi vägrar
  // helt i prod tills Fortnox är aktiv.
  if (
    process.env.NODE_ENV === "production" &&
    process.env.FORTNOX_ENABLED?.trim().toLowerCase() !== "true"
  ) {
    return c.json(
      {
        error: uiError(locale, "fortnoxNotEnabledInvoice"),
      },
      503
    );
  }

  const payoutId = c.req.param("payoutId");

  try {
    const [payout] = await db
      .select()
      .from(payouts)
      .where(eq(payouts.id, payoutId))
      .limit(1);

    if (!payout) {
      return c.json({ error: uiError(locale, "payoutNotFound") }, 404);
    }

    if (
      session.role !== "INTERNAL_ADMIN" &&
      payout.orgId !== session.orgId
    ) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    // P1.2 (audit 2026-05-26): idempotency på create-invoice.
    // Tidigare kunde en dubbel-klick / retry efter Fortnox-timeout
    // skapa en andra extern faktura medan bara den senaste ID:n
    // sparades i DB. Vi gate:ar på faktiskt status + befintligt
    // fortnoxInvoiceId och returnerar det existerande id:t som ett
    // 200 OK så att UI:t inte tror att något misslyckades.
    if (payout.status === "INVOICED" || payout.status === "PAID") {
      if (payout.fortnoxInvoiceId) {
        return c.json({
          ok: true,
          invoiceId: payout.fortnoxInvoiceId,
          alreadyInvoiced: true,
          status: payout.status,
        });
      }
      // Status säger INVOICED men fakturan saknar id — det är en
      // tidigare halv-genomförd skapelse vi inte automatiskt kan
      // återhämta. Kräv manuell granskning innan vi får trigga
      // Fortnox igen.
      return c.json(
        {
          error: uiError(locale, "payoutInvoicedMissingFortnoxId"),
        },
        409
      );
    }
    if (payout.status !== "PENDING") {
      return c.json(
        { error: uiError(locale, "payoutCannotInvoiceStatusPrefix") + payout.status + "." },
        409
      );
    }
    // Samma spärr som när utbetalningen markeras betald: utan bankuppgifter
    // finns inget konto att betala till.
    if (!(await loadPayoutDetails(payout.orgId))) {
      return c.json(
        { error: uiError(locale, "payoutMissingBankDetails"), code: "missing_bank_details" },
        409
      );
    }

    // MASTERPLAN_01 KC1.4: ladda faktisk klubb-data istället för
    // hårdkodat "Roots AB". Tidigare blev customer-namnet tomt i
    // Fortnox vilket gjorde att bok-export inte gick att tilldela
    // någon kund. Använd masterdata-fälten (displayName, postalCode)
    // när de finns, annars legacy `name`. Address-fält som street/city
    // saknas i organizations-schemat — schema-utvidgning är egen story
    // (se docs/runbooks/onboard-fortnox.md). Fortnox accepterar
    // kunden utan postadress; vi fyller den senare via /forening UI.
    const [org] = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        displayName: organizations.displayName,
        orgNumber: organizations.orgNumber,
        postalCode: organizations.postalCode,
        municipality: organizations.municipality,
      })
      .from(organizations)
      .where(eq(organizations.id, payout.orgId))
      .limit(1);

    if (!org) {
      return c.json({ error: uiError(locale, "associationNotFoundThe") }, 404);
    }
    if (!org.orgNumber) {
      return c.json(
        {
          error: uiError(locale, "orgMissingOrgNumberInvoice"),
        },
        422
      );
    }

    // Billing-mail: vi har inget dedicerat org-fält idag, använd
    // primär assoc-admins e-post. När /installningar får en
    // billingEmail-input räcker det att lägga till organizations.billing_email
    // + byta SELECT-listan ovan.
    let billingEmail = "";
    const [admin] = await db
      .select({ email: users.email })
      .from(users)
      .where(and(eq(users.orgId, payout.orgId), eq(users.role, "ASSOCIATION_ADMIN")))
      .limit(1);
    billingEmail = admin?.email ?? "";

    // P2.24 (audit 2026-05-26): tidigare var Fortnox-anropet + DB
    // UPDATE inte atomiska. Två concurrent requests (admin
    // dubbel-klick eller automation-retry) kunde båda passera
    // PENDING-checken och båda skapa en faktura hos Fortnox medan
    // bara den ena externa ID:n landade i DB → orphan invoice +
    // dubbel-fakturering av föreningen.
    //
    // Vi tar ett distribuerat Redis-lås per payoutId över hela
    // operationen. Lås-TTL är 5 min så ett crashat API-instance
    // inte permanent blockar nya försök. Om låset inte kan tas →
    // 409 (en parallell operation pågår, klienten kan poll:a status).
    const lockKey = `settlement:invoice:${payoutId}`;
    // `null` = låset redan taget → 409. Redis-fel får inte blockera
    // fakturering; vi fail-open:ar och skyddas av re-läsningen av
    // payout-status (PENDING-guard) inuti låset nedan.
    let lockAcquired: "OK" | null | "error";
    try {
      lockAcquired = (await redis.set(lockKey, "1", "EX", 300, "NX")) as
        | "OK"
        | null;
    } catch (err) {
      log.warn(
        { err, payoutId },
        "invoice lock unavailable (redis) — proceeding best-effort"
      );
      lockAcquired = "error";
    }
    if (lockAcquired === null) {
      return c.json(
        { error: uiError(locale, "invoiceAlreadyCreating") },
        409
      );
    }

    try {
      // Inom låset: re-läs payout-status så vi inte race:ade förbi
      // idempotency-gaten ovan från en parallell körning.
      const [latest] = await db
        .select({ status: payouts.status, fortnoxInvoiceId: payouts.fortnoxInvoiceId })
        .from(payouts)
        .where(eq(payouts.id, payoutId))
        .limit(1);
      if (!latest || latest.status !== "PENDING") {
        return c.json(
          {
            ok: true,
            alreadyInvoiced: true,
            invoiceId: latest?.fortnoxInvoiceId ?? null,
            status: latest?.status ?? "UNKNOWN",
          },
          200
        );
      }

      const invoiceProvider = getInvoiceProvider();
      const result = await invoiceProvider.createInvoiceFromOrder({
        orderId: payout.id,
        customer: {
          orgId: payout.orgId,
          name:
            org.displayName ??
            org.name ??
            uiError(locale, "unknownOrganisation"),
          orgNumber: org.orgNumber,
          email: billingEmail,
          address: {
            postalCode: org.postalCode ?? undefined,
            city: org.municipality ?? undefined,
            countryCode: "SE",
          },
        },
        lines: [
          {
            sku: "SETTLEMENT",
            description: uiErrorFill(locale, "settlementInvoiceLine", {
              name: payout.id.slice(0, 8),
            }),
            qty: 1,
            unitPriceOre: payout.rootsShareOre,
            vatPercent: 25,
            accountNumber: 3001,
          },
        ],
        totalOre: payout.rootsShareOre,
      });

      if (result.status === "error" || !result.externalId) {
        return c.json(
          {
            error:
              result.message ||
              uiError(locale, "settlementInvoiceCreateFailed"),
          },
          502
        );
      }

      // P2.24: conditional UPDATE — vi sätter bara INVOICED + extern
      // ID om raden fortfarande är PENDING och saknar invoice-id.
      // Om vi får 0 rader tillbaka betyder det att vi har en orphan
      // faktura hos Fortnox vi inte fick fäst i DB:n; det loggas
      // CRITICAL så ops kan rensa manuellt med externalId.
      const updated = await db
        .update(payouts)
        .set({
          status: "INVOICED",
          fortnoxInvoiceId: result.externalId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(payouts.id, payoutId),
            eq(payouts.status, "PENDING"),
            isNull(payouts.fortnoxInvoiceId)
          )
        )
        .returning({ id: payouts.id });

      if (updated.length === 0) {
        log.error(
          {
            payoutId,
            orphanInvoiceId: result.externalId,
          },
          "CRITICAL: Fortnox invoice created but DB update failed — manual reconciliation required"
        );
        return c.json(
          {
            error: uiError(locale, "invoiceCreatedNotSaved"),
            invoiceId: result.externalId,
          },
          500
        );
      }

      void auditLog({
        userId: session.userId,
        action: "payout.invoiced",
        entityType: "payout",
        entityId: payoutId,
        meta: {
          ...requestContext((n) => c.req.header(n)),
          orgId: payout.orgId,
          campaignId: payout.campaignId,
          invoiceExternalId: result.externalId,
          rootsShareOre: payout.rootsShareOre,
        },
      });

      return c.json({ ok: true, invoiceId: result.externalId });
    } finally {
      await redis.del(lockKey).catch(() => {});
    }
  } catch (err) {
    log.error({ err }, "Invoice creation failed");
    return c.json({ error: uiError(locale, "invoiceCreateFailed") }, 500);
  }
});
