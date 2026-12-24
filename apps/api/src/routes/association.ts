/**
 * Association-portal endpoints — Sprint E9.
 *
 * Surfaces three new actions for ASSOCIATION_ADMIN users that were
 * documented as P0 gaps in `docs/ROLE_GAP_AUDIT.md`:
 *
 *   POST /v1/association/team-invites      — create a pre-team invite
 *   GET  /v1/association/team-invites/:t   — public preview of an invite
 *   POST /v1/association/team-invites/claim — public, claim + create team
 *   POST /v1/association/campaigns         — start a new fundraising campaign
 *
 * The team-invite flow exists because `teams.leader_id` is NOT NULL, so
 * we can't write a row before the coach has accepted. We hold the
 * "team-to-be" metadata in `team_invites` until then.
 */

import { Hono } from "hono";
import { eq, and, sql, gt, isNull, inArray, desc } from "drizzle-orm";
import {
  LOCKED_MARGIN_PERCENT,
  REVENUE_ORDER_STATUSES,
  isHomeDeliveryAvailable,
  normalizeEmail,
  normalizeName,
  resolveCanonicalSiteUrl,
} from "@roots/contracts";
import { getShippingSettings } from "../lib/platform-settings";
import {
  campaignPhase,
  daysBetween,
  pickCurrentCampaign,
  resolveCampaignGoal,
} from "../lib/association-overview";
import { stockholmDateIso } from "../lib/date";
import {
  errorWithoutValues,
  parsePayoutDetails,
  payoutDetailsAuditMeta,
  payoutDetailsView,
  sameNumber,
} from "../lib/payout-details";
import { loadPayoutDetails } from "../lib/payout-details-store";
import { endCampaignForSettlement } from "../lib/settlement/close";
import { computeSettlementByTeam } from "../lib/settlement/compute";
import { packagesByTeam } from "../lib/packages-by-team";
import { sellerAccountClosed } from "../lib/seller-account";
import { pauseBetweenSends, sendTeamLeaderInvite } from "../lib/team-invite-email";
import { onOrgApproved } from "../lib/org-onboarding";
import { isOrgApprovedForPublicSales, orgHasBeenApproved } from "../lib/org-approval";
import { notifyOrgResubmitted } from "../lib/org-review-notice";
import {
  deliveryAddressChangedFields,
  deliveryAddressView,
  isCompleteDeliveryAddress,
  loadOrgDeliveryAddress,
  parseDeliveryAddress,
  saveOrgDeliveryAddress,
} from "../lib/warehouse/delivery-address";
import { hash } from "@node-rs/argon2";
import { randomBytes } from "crypto";
import { db } from "@roots/db";
import {
  organizations,
  organizationPayoutDetails,
  organizationReviewRejections,
  campaigns,
  teams,
  teamGoals,
  teamInvites,
  sellers,
  users,
  customerOrders,
} from "@roots/db/schema";
import { isDemoSession, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS, createSession } from "../lib/session";
import type { SessionData } from "../lib/session";
import { requireSession } from "../lib/http-session";
import { auditLog, requestContext } from "../lib/audit";
import { noteConductorEvent } from "../lib/orchestrator/conductor-rules";
import {
  teamInviteCreateRateLimit,
  teamInviteResendCooldown,
  teamInviteResendRateLimit,
} from "../lib/rate-limit";
import { validatePassword } from "./auth";
import { childLogger } from "../lib/logger";
import { setCookie } from "hono/cookie";
import {
  accountIdentityError,
  optionalFieldsError,
  optionalText,
} from "../lib/account-input";
import { getEmailSender, isRealEmailSend } from "../lib/email";
import {
  teamLeaderInviteEmail,
  teamLeaderClaimedEmail,
  withLocalePath,
} from "../lib/email/templates";
import { mailLocale, pageLocale } from "../lib/mail-locale";
import { resolveUiLocale, uiError, uiErrorFill, type UiLocale } from "../lib/ui-locale";
import { loadOrgBrand } from "../lib/club-brand";
import {
  localizeDemoCampaignName,
  localizeDemoOrgName,
  localizeDemoTeamName,
} from "../lib/demo-i18n";
const SITE_URL = resolveCanonicalSiteUrl();

const log = childLogger("association");

const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  outputLen: 32,
  parallelism: 1,
} as const;

// P2.10 (audit 2026-05-26): tidigare hade association.ts en egen
// SESSION_COOKIE_OPTIONS med sameSite=Lax och egen maxAge. När web
// och API ligger på olika hosts i prod blockar Lax cookie-sättningen
// vid en cross-site POST → team-leader fastnade på inloggnings-
// modal direkt efter team-invite-claim. Vi använder nu den centrala
// import:en från session.ts (sameSite=none + secure i prod).

export const association = new Hono();

// ── helpers ──────────────────────────────────────────────────────
function generateToken(): string {
  // 32 chars of url-safe hex — collision-resistant + short enough for QR.
  return randomBytes(16).toString("hex");
}

/**
 * MASTERPLAN_01 KC3.1 — onboarding-status för ASSOCIATION_ADMIN.
 *
 * Returnerar en checklist som /forening/kom-igang renderar. Varje
 * `step` har en stabil `id` så att UI:t kan animera / fokusera den
 * specifika punkten utan att jämföra labels.
 *
 * Steps räknas som "completed" enligt:
 *   - `org_details`     — orgNumber satt i organizations
 *   - `campaign`        — minst en kampanj finns (oavsett status)
 *   - `team`            — minst ett team finns ELLER en pending invite
 *   - `delivery_address` — gatuadress, postnummer och ort för samlad leverans
 *   - `team_leader`     — minst en TEAM_LEADER-user i org:en
 *   - `first_sale`      — minst en PAID customer-order
 *   - `payout_details`  — bankuppgifter för utbetalningen är sparade
 *
 * `completed: true` om ALLA steg är klara. Front-end använder det för
 * att gömma onboarding-banner permanent.
 *
 * Snabb O(few small queries). Vi joinar inte — separata SELECT:s är
 * billigare + tydligare.
 */
association.get("/onboarding-status", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }

  try {
    const orgId = session.orgId;

    const [org] = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        displayName: organizations.displayName,
        orgNumber: organizations.orgNumber,
        verified: organizations.verified,
      })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);

    if (!org) return c.json({ error: uiError(locale, "organisationNotFoundPeriod") }, 404);

    // count() returnerar [{ c: <num> }] — vi använder `sql<number>` så
    // typen blir korrekt utan en explicit cast.
    const [campaignCount] = await db
      .select({ c: sql<number>`COUNT(*)::int` })
      .from(campaigns)
      .where(eq(campaigns.orgId, orgId));

    const [teamCount] = await db
      .select({ c: sql<number>`COUNT(*)::int` })
      .from(teams)
      .where(eq(teams.orgId, orgId));

    // Pending invites räknas som "team progress" så att admin som
    // skickat en TL-invite ser checken bockad även innan claim.
    const [pendingInviteCount] = await db
      .select({ c: sql<number>`COUNT(*)::int` })
      .from(teamInvites)
      .where(
        and(
          eq(teamInvites.orgId, orgId),
          isNull(teamInvites.usedAt),
          gt(teamInvites.expiresAt, new Date())
        )
      );

    // P3.31 (audit 2026-05-26): exkludera GDPR-purgade users så
    // onboarding-checklistan inte räknar tombstones som aktiva ledare.
    const [teamLeaderCount] = await db
      .select({ c: sql<number>`COUNT(*)::int` })
      .from(users)
      .where(
        and(
          eq(users.orgId, orgId),
          eq(users.role, "TEAM_LEADER"),
          isNull(users.deletedAt)
        )
      );

    const [paidOrderCount] = await db
      .select({ c: sql<number>`COUNT(*)::int` })
      .from(customerOrders)
      .where(
        and(
          eq(customerOrders.orgId, orgId),
          inArray(customerOrders.status, REVENUE_ORDER_STATUSES)
        )
      );

    const [payoutDetails, deliveryAddress] = await Promise.all([
      loadPayoutDetails(orgId),
      loadOrgDeliveryAddress(orgId),
    ]);
    const [rejection] = org.verified
      ? []
      : await db
          .select({
            reason: organizationReviewRejections.reason,
            rejectedAt: organizationReviewRejections.rejectedAt,
          })
          .from(organizationReviewRejections)
          .where(eq(organizationReviewRejections.orgId, orgId))
          .limit(1);

    const hasOrgDetails = Boolean(org.orgNumber);
    const hasPayoutDetails = Boolean(payoutDetails);
    const hasCampaign = (campaignCount?.c ?? 0) > 0;
    const hasTeam =
      (teamCount?.c ?? 0) > 0 || (pendingInviteCount?.c ?? 0) > 0;
    const hasTeamLeader = (teamLeaderCount?.c ?? 0) > 0;
    const firstSaleMade = (paidOrderCount?.c ?? 0) > 0;
    const hasDeliveryAddress = isCompleteDeliveryAddress(deliveryAddress);

    const en = locale === "en";
    const steps = [
      {
        // Ligger först eftersom det är det enda steget föreningen inte kan
        // bocka av själv. Utan det hade "Starta kampanj" bara gett ett
        // avslag utan förklaring.
        id: "approval" as const,
        label: en ? "We are reviewing the club" : "Vi granskar föreningen",
        description: org.verified
          ? en
            ? "The club is approved and can accept orders."
            : "Föreningen är godkänd och kan ta emot beställningar."
          : rejection
            ? en
              ? "We could not approve the club yet. Correct the details under Settings and save, and we will look again."
              : "Vi kunde inte godkänna föreningen ännu. Rätta uppgifterna under Inställningar och spara, så tittar vi igen."
            : en
              ? "Before your shop can accept payments we check that the details are correct. You can set everything else up in the meantime."
              : "Innan er butik kan ta emot betalningar kontrollerar vi att uppgifterna stämmer. Ni kan sätta upp allt annat under tiden.",
        completed: !!org.verified,
        ctaHref: "/installningar",
        // "Komplettera" bara när något faktiskt saknas för granskningen.
        ctaLabel: !org.verified && rejection
          ? en
            ? "Correct the details"
            : "Rätta uppgifterna"
          : !org.verified && !hasOrgDetails
            ? en
              ? "Complete details"
              : "Komplettera uppgifter"
            : en
              ? "View details"
              : "Visa uppgifter",
      },
      {
        id: "org_details" as const,
        label: en
          ? "Fill in the club details"
          : "Fyll i föreningens uppgifter",
        description: en
          ? "We need your company registration number (org.nr) to invoice and pay out."
          : "Vi behöver organisationsnummer för att kunna fakturera och göra utbetalningar.",
        completed: hasOrgDetails,
        ctaHref: "/installningar",
        ctaLabel: hasOrgDetails
          ? en
            ? "View details"
            : "Visa uppgifter"
          : en
            ? "Fill in now"
            : "Fyll i nu",
      },
      {
        id: "campaign" as const,
        label: en ? "Start your first campaign" : "Starta din första kampanj",
        description: en
          ? "Set a goal and start/end dates. This becomes your shared sales period."
          : "Sätt mål, start- och slutdatum. Den blir er gemensamma försäljningsperiod.",
        completed: hasCampaign,
        ctaHref: hasCampaign ? "/forening?editCampaign=1" : "/forening?openCampaign=1",
        ctaLabel: hasCampaign
          ? en
            ? "Manage campaign"
            : "Hantera kampanj"
          : en
            ? "Start campaign"
            : "Starta kampanj",
      },
      {
        id: "team" as const,
        label: en ? "Create or invite a team" : "Skapa eller bjud in ett lag",
        description: en
          ? "Team leaders then invite sellers. You can start with a single team."
          : "Lagansvariga bjuder sedan in säljare. Du kan börja med ett enda lag.",
        completed: hasTeam,
        ctaHref: "/forening/lag",
        ctaLabel: hasTeam
          ? en
            ? "Manage teams"
            : "Hantera lag"
          : en
            ? "Create team"
            : "Skapa lag",
      },
      {
        // Samlad leverans är det enda leveranssättet i piloten: utan adress
        // vet lagret inte vart lådan ska.
        id: "delivery_address" as const,
        label: en ? "Add the delivery address" : "Lägg in leveransadressen",
        description: en
          ? "Where the boxes are delivered when the sale is over. You can change it until then."
          : "Hit levereras lådorna när försäljningen är klar. Ni kan ändra den fram till dess.",
        completed: hasDeliveryAddress,
        ctaHref: "/installningar#leverans",
        ctaLabel: hasDeliveryAddress
          ? en
            ? "View address"
            : "Visa adressen"
          : en
            ? "Fill in now"
            : "Fyll i nu",
      },
      {
        id: "team_leader" as const,
        label: en
          ? "Get a team leader in place"
          : "Få en lagansvarig på plats",
        description: en
          ? "When someone clicks your invitation link and registers, you get a team leader."
          : "När någon klickar på er inbjudningslänk och registrerar sig får ni en lagansvarig.",
        completed: hasTeamLeader,
        ctaHref: "/forening/lag",
        ctaLabel: hasTeamLeader
          ? en
            ? "View team leaders"
            : "Visa lagansvariga"
          : en
            ? "View pending invites"
            : "Visa pågående inbjudningar",
      },
      {
        id: "first_sale" as const,
        label: en
          ? "Get your first paid order"
          : "Få in er första betalda order",
        description: en
          ? "When a customer has paid the first order it shows up here — then you are truly up and running."
          : "När en kund har betalat den första beställningen syns den här. Då är ni igång på riktigt.",
        completed: firstSaleMade,
        ctaHref: firstSaleMade ? "/forening/statistik" : "/forening/lag",
        ctaLabel: firstSaleMade
          ? en
            ? "View sales"
            : "Visa försäljning"
          : en
            ? "Invite sellers"
            : "Bjud in säljare",
      },
      {
        // Sist i listan: uppgifterna behövs först när Roots ska betala ut.
        id: "payout_details" as const,
        label: en
          ? "Add bank details for the payout"
          : "Lägg in bankuppgifter för utbetalningen",
        description: en
          ? "We need to know where to pay the club share after the settlement. This can wait until the campaign is coming to an end."
          : "Vi behöver veta vart föreningens andel ska betalas efter avräkningen. Det kan vänta tills kampanjen närmar sig slutet.",
        completed: hasPayoutDetails,
        ctaHref: "/installningar#utbetalning",
        ctaLabel: hasPayoutDetails
          ? en
            ? "View details"
            : "Visa uppgifter"
          : en
            ? "Fill in now"
            : "Fyll i nu",
      },
    ];

    const completedCount = steps.filter((s) => s.completed).length;
    const completed = completedCount === steps.length;

    return c.json({
      orgId,
      orgName: localizeDemoOrgName(
        locale,
        org.displayName ?? org.name
      ),
      orgApproved: !!org.verified,
      review: org.verified
        ? { status: "APPROVED" as const }
        : rejection
          ? {
              status: "REJECTED" as const,
              reason: rejection.reason,
              rejectedAt: rejection.rejectedAt.toISOString(),
            }
          : { status: "PENDING" as const },
      completed,
      completedCount,
      totalSteps: steps.length,
      steps,
    });
  } catch (err) {
    log.error({ err, orgId: session.orgId }, "onboarding-status failed");
    return c.json({ error: uiError(locale, "couldNotFetchOnboarding") }, 500);
  }
});

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 80) || "kampanj"
  );
}

async function ensureUniqueSlug(
  base: string,
  executor: Pick<typeof db, "select"> = db
): Promise<string> {
  // We append a 4-char suffix until we find a free slug. Campaigns
  // are rare enough that this loop converges quickly.
  let candidate = base;
  for (let attempt = 0; attempt < 8; attempt++) {
    const [hit] = await executor
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(eq(campaigns.slug, candidate))
      .limit(1);
    if (!hit) return candidate;
    candidate = `${base}-${randomBytes(2).toString("hex")}`;
  }
  // Extremely unlikely; surface as a 500 rather than spin forever.
  throw new Error("Could not generate a unique campaign slug.");
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Den första av adresserna som redan har ett konto. En inbjudan till en sådan
 * adress går inte att ta emot, så den avvisas innan den skapas.
 */
async function emailWithAccount(emails: string[]): Promise<string | null> {
  if (emails.length === 0) return null;
  const [hit] = await db
    .select({ email: users.email })
    .from(users)
    .where(inArray(users.email, emails))
    .limit(1);
  return hit?.email ?? null;
}

/** Det första av namnen som redan är ett lag, eller en öppen inbjudan, i kampanjen. */
async function takenTeamName(
  executor: Pick<typeof db, "select">,
  campaignId: string,
  names: string[],
  exceptTeamId?: string
): Promise<string | null> {
  const existing = await executor
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(eq(teams.campaignId, campaignId));
  const invited = await executor
    .select({ name: teamInvites.teamName })
    .from(teamInvites)
    .where(
      and(
        eq(teamInvites.campaignId, campaignId),
        isNull(teamInvites.usedAt),
        gt(teamInvites.expiresAt, new Date())
      )
    );
  const taken = new Set(
    [...existing.filter((t) => t.id !== exceptTeamId), ...invited].map((t) =>
      t.name.toLowerCase()
    )
  );
  return names.find((n) => taken.has(n.toLowerCase())) ?? null;
}

// ── POST /team-invites ───────────────────────────────────────────
/**
 * Create a pre-team invite. Requires ASSOCIATION_ADMIN whose orgId
 * matches the inviting org. Body must include the target campaignId
 * (must belong to the same org) and the desired team name. An optional
 * `invitedEmail` lets the UI suggest who the invite is meant for —
 * we don't actually email it from here (the operator copies the URL).
 */
association.post("/team-invites", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  // P3.29 (audit 2026-05-26): demo-konton ska inte muta:a DB.
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotCreateInvites") }, 403);
  }

  type Body = {
    campaignId?: string;
    teamName?: string;
    invitedEmail?: string;
  };

  let body: Body;
  try {
    body = await c.req.json<Body>();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  const campaignId = (body.campaignId ?? "").trim();
  const teamName = oneLine(body.teamName);
  const invitedEmail = body.invitedEmail?.trim().toLowerCase() || null;

  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) {
    return c.json({ error: uiError(locale, "invalidCampaignId") }, 400);
  }
  if (!teamName || teamName.length < 2 || teamName.length > 255) {
    return c.json({ error: uiError(locale, "teamNameLength") }, 400);
  }
  if (invitedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invitedEmail)) {
    return c.json({ error: uiError(locale, "invalidEmail") }, 400);
  }

  try {
    // Validate campaign belongs to the inviting org.
    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);
    if (!campaign) return c.json({ error: uiError(locale, "campaignNotFoundPeriod") }, 404);
    if (
      session.role !== "INTERNAL_ADMIN" &&
      campaign.orgId !== session.orgId
    ) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }

    const limit = await teamInviteCreateRateLimit(campaign.orgId);
    if (!limit.allowed) {
      c.header("Retry-After", String(limit.resetInSeconds));
      return c.json({ error: uiError(locale, "tooManyRequests") }, 429);
    }
    if (invitedEmail && (await emailWithAccount([invitedEmail]))) {
      return c.json(
        { error: uiErrorFill(locale, "inviteEmailHasAccount", { email: invitedEmail }) },
        409
      );
    }
    if (await takenTeamName(db, campaign.id, [teamName])) {
      return c.json(
        { error: uiErrorFill(locale, "teamNameTaken", { name: teamName }) },
        409
      );
    }

    const token = generateToken();
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const [invite] = await db
      .insert(teamInvites)
      .values({
        orgId: campaign.orgId,
        campaignId: campaign.id,
        teamName,
        invitedEmail,
        token,
        createdByUserId: session.userId ?? null,
        expiresAt,
      })
      .returning();

    void noteConductorEvent("invite.created", invite.id);
    void auditLog({
      userId: session.userId,
      action: "association.team_invite.created",
      entityType: "team_invite",
      entityId: invite.id,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgId: campaign.orgId,
        campaignId: campaign.id,
        emailQueued: Boolean(invitedEmail),
      },
    });

    // Före godkännandet sparas inbjudan men mejlas inte: en förening vi
    // inte granskat ska inte kunna skicka mejl från vår domän. Kön töms när
    // Roots godkänner föreningen (lib/org-onboarding.ts).
    let emailSent = false;
    let emailQueued = false;
    if (invitedEmail) {
      if (await isOrgApprovedForPublicSales(campaign.orgId)) {
        emailSent = await sendTeamLeaderInvite({
          inviteId: invite.id,
          inviterUserId: session.userId,
          causedBy: locale,
        });
      } else {
        emailQueued = true;
      }
    }

    return c.json(
      {
        id: invite.id,
        token: invite.token,
        teamName: invite.teamName,
        campaignId: invite.campaignId,
        expiresAt: invite.expiresAt.toISOString(),
        emailSent,
        emailQueued,
      },
      201
    );
  } catch (err) {
    log.error({ err }, "team invite create failed");
    return c.json({ error: uiError(locale, "couldNotCreateInvite") }, 500);
  }
});

// ── GET /team-invites — föreningens inbjudningar till lagledare ──
/**
 * Alla inbjudningar föreningen lagt upp, med läget för var och en, så att
 * föreningen ser vilka lagledare som inte kommit in och kan skicka igen.
 *
 *   USED              lagledaren har skapat sitt konto
 *   EXPIRED           giltighetstiden gick ut innan den användes
 *   WAITING_APPROVAL  mejlas när Roots har godkänt föreningen
 *   SENT              mejlad till lagledaren
 *   NOT_SENT          mejlet gick inte iväg; kan skickas igen
 *   LINK_ONLY         ingen adress angavs; länken delas för hand
 */
association.get("/team-invites", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  const orgId = session.orgId;

  try {
    const approved = await isOrgApprovedForPublicSales(orgId);
    const [rejection] = approved
      ? []
      : await db
          .select({ orgId: organizationReviewRejections.orgId })
          .from(organizationReviewRejections)
          .where(eq(organizationReviewRejections.orgId, orgId))
          .limit(1);
    const rows = await db
      .select({
        id: teamInvites.id,
        teamName: teamInvites.teamName,
        invitedEmail: teamInvites.invitedEmail,
        token: teamInvites.token,
        campaignId: teamInvites.campaignId,
        campaignName: campaigns.name,
        campaignSlug: campaigns.slug,
        createdAt: teamInvites.createdAt,
        expiresAt: teamInvites.expiresAt,
        emailSentAt: teamInvites.emailSentAt,
        usedAt: teamInvites.usedAt,
      })
      .from(teamInvites)
      .leftJoin(campaigns, eq(teamInvites.campaignId, campaigns.id))
      .where(eq(teamInvites.orgId, orgId))
      .orderBy(desc(teamInvites.createdAt))
      .limit(200);

    const now = Date.now();
    c.header("Cache-Control", "no-store");
    return c.json({
      approved,
      // Avvisad: inbjudningarna väntar tills föreningen rättat sina uppgifter.
      rejected: Boolean(rejection),
      invites: rows.map((r) => {
        const open = !r.usedAt && r.expiresAt.getTime() > now;
        const status = r.usedAt
          ? ("USED" as const)
          : !open
            ? ("EXPIRED" as const)
            : !r.invitedEmail
              ? ("LINK_ONLY" as const)
              : r.emailSentAt
                ? ("SENT" as const)
                : approved
                  ? ("NOT_SENT" as const)
                  : ("WAITING_APPROVAL" as const);
        return {
          id: r.id,
          teamName: localizeDemoTeamName(locale, r.teamName),
          invitedEmail: r.invitedEmail,
          campaignId: r.campaignId,
          campaignName: r.campaignName
            ? localizeDemoCampaignName(locale, r.campaignName, r.campaignSlug)
            : null,
          status,
          createdAt: r.createdAt.toISOString(),
          expiresAt: r.expiresAt.toISOString(),
          emailSentAt: r.emailSentAt ? r.emailSentAt.toISOString() : null,
          usedAt: r.usedAt ? r.usedAt.toISOString() : null,
          // Länken gäller bara så länge inbjudan är öppen.
          inviteUrl: open
            ? `${SITE_URL}${withLocalePath(`/registrera/lagansvarig/${r.token}`, locale)}`
            : null,
          canResend: open && Boolean(r.invitedEmail) && approved,
        };
      }),
    });
  } catch (err) {
    log.error({ err }, "team invite list failed");
    return c.json({ error: uiError(locale, "couldNotFetchInvites") }, 500);
  }
});

// ── GET /team-invites/:token (public preview) ────────────────────
/**
 * Public read-only endpoint used by `/registrera/lagansvarig/[token]`
 * to render org + team info before the leader fills in their account.
 * Returns 404 if expired, used, or unknown — we don't leak why.
 */
association.get("/team-invites/:token", async (c) => {
  const locale = resolveUiLocale(c);
  const token = c.req.param("token");
  if (!token || token.length < 16 || token.length > 64) {
    return c.json({ error: uiError(locale, "inviteNotFound") }, 404);
  }

  try {
    const [invite] = await db
      .select()
      .from(teamInvites)
      .where(eq(teamInvites.token, token))
      .limit(1);

    if (!invite) return c.json({ error: uiError(locale, "inviteNotFound") }, 404);
    if (invite.usedAt)
      return c.json({ error: uiError(locale, "inviteAlreadyUsed") }, 410);
    if (invite.expiresAt.getTime() < Date.now())
      return c.json({ error: uiError(locale, "inviteExpired") }, 410);

    const [org] = await db
      .select({ id: organizations.id, name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, invite.orgId))
      .limit(1);

    const [campaign] = await db
      .select({ id: campaigns.id, name: campaigns.name })
      .from(campaigns)
      .where(eq(campaigns.id, invite.campaignId))
      .limit(1);

    return c.json({
      teamName: localizeDemoTeamName(locale, invite.teamName),
      invitedEmail: invite.invitedEmail,
      orgName: org
        ? localizeDemoOrgName(locale, org.name)
        : uiError(locale, "unknownOrganisation"),
      campaignName: campaign
        ? localizeDemoCampaignName(locale, campaign.name)
        : uiError(locale, "unknownCampaign"),
      expiresAt: invite.expiresAt.toISOString(),
      orgBrand: await loadOrgBrand(org?.id).catch(() => null),
    });
  } catch (err) {
    log.error({ err }, "team invite preview failed");
    return c.json({ error: uiError(locale, "couldNotFetchInvite") }, 500);
  }
});

// ── POST /team-invites/claim (public) ────────────────────────────
/**
 * Public claim flow. The team leader posts their account details +
 * the invite token; we atomically create the user, create the team
 * with leader_id pointing at the new user, and mark the invite used.
 * A session cookie is set so the new leader lands on `/lag` already
 * logged in.
 */
association.post("/team-invites/claim", async (c) => {
  let locale = resolveUiLocale(c);
  type Body = {
    token?: string;
    email?: string;
    password?: string;
    contactName?: string;
    phone?: string;
  };

  let body: Body;
  try {
    body = await c.req.json<Body>();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const contactName = normalizeName(body.contactName);
  const phone = optionalText(body.phone);

  if (!token || token.length < 16 || token.length > 64) {
    return c.json({ error: uiError(locale, "inviteNotFound") }, 404);
  }
  const fieldError =
    accountIdentityError(
      locale,
      [{ field: "contactName", value: contactName, missingKey: "enterYourName" }],
      email
    ) ?? optionalFieldsError(locale, { phone });
  if (fieldError) return c.json(fieldError, 400);
  const pwErr = validatePassword(password, locale);
  if (pwErr) return c.json({ error: pwErr, field: "password" }, 400);

  try {
    const [invite] = await db
      .select()
      .from(teamInvites)
      .where(eq(teamInvites.token, token))
      .limit(1);
    if (!invite) return c.json({ error: uiError(locale, "inviteNotFound") }, 404);
    if (invite.usedAt)
      return c.json({ error: uiError(locale, "inviteAlreadyUsed") }, 410);
    if (invite.expiresAt.getTime() < Date.now())
      return c.json({ error: uiError(locale, "inviteExpired") }, 410);

    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existingUser) {
      return c.json({ error: uiError(locale, "emailAlreadyRegistered") }, 409);
    }

    const passwordHash = await hash(password, ARGON2_OPTIONS);

    // P1.6 (audit 2026-05-26): TOCTOU-skydd. Pre-checken ovan är inte
    // tillräcklig — två samtidiga POST:s med samma token kunde tidigare
    // båda skapa users/teams innan någon hann markera inviten som
    // använd. Vi gate:ar nu på det faktiska redemption-steget med en
    // konditional UPDATE `WHERE used_at IS NULL` inuti tx:n. Den som
    // får 0 raden tappade race:n och får 410 utan att ha bränt en
    // user-row.
    let raceLost = false;
    let tx: { user: { id: string }; team: { id: string } } | null = null;
    try {
      tx = await db.transaction(async (trx) => {
        const [user] = await trx
          .insert(users)
          .values({
            email,
            passwordHash,
            role: "TEAM_LEADER",
            orgId: invite.orgId,
            contactName,
            phone,
            locale: pageLocale(c, (body as { locale?: unknown }).locale),
          })
          .returning();

        // Seller-invite token for *this* new team. Same shape as the
        // existing seller invite-flow (see `/registrera/saljare/[token]`).
        const sellerInviteToken = generateToken();

        const [team] = await trx
          .insert(teams)
          .values({
            orgId: invite.orgId,
            campaignId: invite.campaignId,
            leaderId: user.id,
            name: invite.teamName,
            inviteToken: sellerInviteToken,
          })
          .returning();

        const claimedRows = await trx
          .update(teamInvites)
          .set({ usedAt: new Date(), usedByTeamId: team.id })
          .where(
            and(eq(teamInvites.id, invite.id), isNull(teamInvites.usedAt))
          )
          .returning({ id: teamInvites.id });

        if (claimedRows.length === 0) {
          // Annan request hann före — rulla tillbaka hela tx:n så
          // ingen user/team läcker.
          raceLost = true;
          throw new Error("invite_already_claimed");
        }

        return { user, team };
      });
    } catch (err) {
      if (raceLost) {
        return c.json({ error: uiError(locale, "inviteAlreadyUsed") }, 410);
      }
      // Två samtidiga registreringar med samma adress: den andra stoppas av
      // databasen och ska få samma besked som förkontrollen ger.
      const [taken] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (taken) {
        return c.json({ error: uiError(locale, "emailAlreadyRegistered") }, 409);
      }
      throw err;
    }
    if (!tx) {
      return c.json({ error: uiError(locale, "couldNotCompleteInvite") }, 500);
    }

    const sessionData: SessionData = {
      userId: tx.user.id,
      role: "TEAM_LEADER",
      orgId: invite.orgId,
      createdAt: Date.now(),
    };
    const sessionId = await createSession(sessionData);
    setCookie(c, SESSION_COOKIE_NAME, sessionId, SESSION_COOKIE_OPTIONS);

    void auditLog({
      userId: tx.user.id,
      action: "association.team_invite.claimed",
      entityType: "team",
      entityId: tx.team.id,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        inviteId: invite.id,
        orgId: invite.orgId,
        campaignId: invite.campaignId,
      },
    });

    // MASTERPLAN_01 KC3.7: notifiera föreningsadmin som skapade
    // inbjudan att den nu är accepterad. Helt fire-and-forget — TL:s
    // session/cookie får inte hänga på email-providern.
    if (invite.createdByUserId) {
      void (async () => {
        try {
          const [admin] = await db
            .select({
              email: users.email,
              contactName: users.contactName,
              locale: users.locale,
            })
            .from(users)
            .where(eq(users.id, invite.createdByUserId!))
            .limit(1);
          if (!admin) return;

          const [campaign] = await db
            .select({ name: campaigns.name })
            .from(campaigns)
            .where(eq(campaigns.id, invite.campaignId))
            .limit(1);

          // Föreningsadminens eget språk, inte lagledarens som just
          // registrerade sig.
          const recipientLocale = mailLocale(admin.locale);

          await getEmailSender().sendEmail({
            to: admin.email,
            ...teamLeaderClaimedEmail({
              adminName:
                admin.contactName?.split(" ")[0] ||
                admin.email.split("@")[0] ||
                (recipientLocale === "en" ? "there" : "där"),
              leaderName: contactName,
              leaderEmail: email,
              teamName: invite.teamName,
              campaignName:
                localizeDemoCampaignName(recipientLocale, campaign?.name) ||
                (recipientLocale === "en" ? "the campaign" : "kampanjen"),
              teamUrl: `${SITE_URL}${withLocalePath("/forening", recipientLocale)}`,
              locale: recipientLocale,
            }),
          });
        } catch (err) {
          log.error(
            { err, inviteId: invite.id },
            "team-leader claimed notification failed"
          );
        }
      })();
    }

    return c.json(
      {
        ok: true,
        teamId: tx.team.id,
        redirect: "/lag",
      },
      201
    );
  } catch (err) {
    log.error({ err }, "team invite claim failed");
    return c.json({ error: uiError(locale, "couldNotCompleteInvite") }, 500);
  }
});

// ── POST /team-invites/:id/resend ────────────────────────────────
/**
 * MASTERPLAN_01 KC3.9: "skicka inbjudan igen". Använder samma email-
 * template + token som den ursprungliga inbjudan. Får INTE ge en ny
 * token (det skulle ogiltigförklara den TL eventuellt redan har i
 * sin inkorg). Får INTE skicka om inbjudan redan är claimad eller
 * utgången — då måste admin skapa en ny.
 *
 * Hastighetskrav är inte hårda — admins gör detta manuellt — men vi
 * lägger en mjuk gräns på 5 resends per 10 min per invite för att
 * inte trigga Resend-rate-limits ifall en admin spammar "Skicka igen".
 */
association.post("/team-invites/:id/resend", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  // Scout fix 2026-05-26 (Auth-C2): demo-konton kunde tidigare
  // resend:a riktiga invite-mail.
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotSendInvitesAccounts") }, 403);
  }

  const inviteId = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(inviteId)) {
    return c.json({ error: uiError(locale, "invalidId") }, 400);
  }

  // P3.26 (audit 2026-05-26): kommentaren ovan utlovar 5 resends/10 min/
  // invite men ingen guard fanns. Lägg den nu — räcker för normala
  // admins men stoppar "spamma Skicka igen"-knappen.
  const rl = await teamInviteResendRateLimit(inviteId);
  if (!rl.allowed) {
    c.header("Retry-After", String(rl.resetInSeconds));
    return c.json(
      { error: uiError(locale, "inviteResendRateLimited") },
      429
    );
  }

  let body: { email?: string; locale?: unknown } = {};
  try {
    body = await c.req.json<{ email?: string; locale?: unknown }>();
  } catch {
    // Body är valfri — en tom POST betyder "skicka till den adress vi
    // redan har på inbjudan".
  }
  locale = resolveUiLocale(c, body.locale);
  const overrideEmail = body.email?.trim().toLowerCase() || null;
  if (overrideEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(overrideEmail)) {
    return c.json({ error: uiError(locale, "invalidEmail") }, 400);
  }

  try {
    const [invite] = await db
      .select()
      .from(teamInvites)
      .where(eq(teamInvites.id, inviteId))
      .limit(1);
    if (!invite) return c.json({ error: uiError(locale, "inviteNotFound") }, 404);

    // Org-tenancy check. INTERNAL_ADMIN får överskrida.
    if (
      session.role !== "INTERNAL_ADMIN" &&
      invite.orgId !== session.orgId
    ) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    if (invite.usedAt) {
      return c.json({ error: uiError(locale, "inviteAlreadyAccepted") }, 410);
    }
    if (invite.expiresAt.getTime() < Date.now()) {
      return c.json(
        { error: uiError(locale, "inviteExpiredCreateNew") },
        410
      );
    }

    const targetEmail = overrideEmail ?? invite.invitedEmail;
    if (!targetEmail) {
      return c.json(
        { error: uiError(locale, "inviteNoEmail") },
        400
      );
    }
    if (!(await isOrgApprovedForPublicSales(invite.orgId))) {
      return c.json({ error: uiError(locale, "invitesWaitForApproval") }, 409);
    }
    if (await emailWithAccount([targetEmail])) {
      return c.json(
        { error: uiErrorFill(locale, "inviteEmailHasAccount", { email: targetEmail }) },
        409
      );
    }
    const cooldown = await teamInviteResendCooldown(invite.id);
    if (!cooldown.allowed) {
      c.header("Retry-After", String(cooldown.resetInSeconds));
      return c.json({ error: uiError(locale, "inviteResendWaitMinute") }, 429);
    }

    const [campaign] = await db
      .select({ name: campaigns.name, orgId: campaigns.orgId })
      .from(campaigns)
      .where(eq(campaigns.id, invite.campaignId))
      .limit(1);

    const [org] = await db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, invite.orgId))
      .limit(1);

    const [inviter] = session.userId
      ? await db
          .select({ contactName: users.contactName, email: users.email })
          .from(users)
          .where(eq(users.id, session.userId))
          .limit(1)
      : [];

    const inviterName =
      inviter?.contactName ||
      inviter?.email?.split("@")[0] ||
      (locale === "en" ? "Club admin" : "Föreningsadmin");

    const inviteUrl = `${SITE_URL}${withLocalePath(`/registrera/lagansvarig/${invite.token}`, locale)}`;

    // Spara override-adressen så efterföljande resends defaultar till
    // den nya adressen + UI:t kan visa "skickad till X".
    if (overrideEmail && overrideEmail !== invite.invitedEmail) {
      await db
        .update(teamInvites)
        .set({ invitedEmail: overrideEmail })
        .where(eq(teamInvites.id, invite.id));
    }

    const result = await getEmailSender().sendEmail({
      to: targetEmail,
      ...teamLeaderInviteEmail({
        inviterName,
        orgName: localizeDemoOrgName(
          locale,
          org?.name ?? (locale === "en" ? "the club" : "föreningen")
        ),
        campaignName: localizeDemoCampaignName(
          locale,
          campaign?.name ??
            (locale === "en" ? "the campaign" : "kampanjen")
        ),
        teamName: localizeDemoTeamName(locale, invite.teamName),
        inviteUrl,
        expiresAt: invite.expiresAt,
        locale,
      }),
    });
    const emailSent = isRealEmailSend(result);
    if (emailSent) {
      await db
        .update(teamInvites)
        .set({ emailSentAt: new Date() })
        .where(eq(teamInvites.id, invite.id));
    } else {
      log.error(
        { inviteId: invite.id, error: result?.error },
        "team-leader invite resend email failed"
      );
    }

    void auditLog({
      userId: session.userId,
      action: "association.team_invite.resent",
      entityType: "team_invite",
      entityId: invite.id,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgId: invite.orgId,
        targetEmail,
      },
    });

    return c.json({ ok: true, sentTo: targetEmail, emailSent });
  } catch (err) {
    log.error({ err }, "team invite resend failed");
    return c.json({ error: uiError(locale, "couldNotSendInvite") }, 500);
  }
});

// ── DELETE /team-invites/:id ─────────────────────────────────────
/**
 * Föreningen tar bort en inbjudan som ingen använt, så att länken slutar
 * gälla. Raden raderas: en utgången men kvarliggande rad skulle väckas av
 * godkännandet (lib/org-onboarding.ts).
 */
association.delete("/team-invites/:id", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotCreateInvites") }, 403);
  }
  const inviteId = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(inviteId)) {
    return c.json({ error: uiError(locale, "invalidId") }, 400);
  }

  try {
    const [invite] = await db
      .select({ orgId: teamInvites.orgId })
      .from(teamInvites)
      .where(eq(teamInvites.id, inviteId))
      .limit(1);
    if (!invite) return c.json({ error: uiError(locale, "inviteNotFound") }, 404);
    if (session.role !== "INTERNAL_ADMIN" && invite.orgId !== session.orgId) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    // Villkoret i själva raderingen: lagledaren kan hinna före.
    const removed = await db
      .delete(teamInvites)
      .where(and(eq(teamInvites.id, inviteId), isNull(teamInvites.usedAt)))
      .returning({ id: teamInvites.id });
    if (removed.length === 0) {
      return c.json({ error: uiError(locale, "inviteAlreadyAccepted") }, 409);
    }

    void auditLog({
      userId: session.userId,
      action: "association.team_invite.removed",
      entityType: "team_invite",
      entityId: inviteId,
      meta: { ...requestContext((n) => c.req.header(n)), orgId: invite.orgId },
    });
    return c.json({ ok: true });
  } catch (err) {
    log.error({ err }, "team invite remove failed");
    return c.json({ error: uiError(locale, "couldNotRemoveInvite") }, 500);
  }
});

// ── PATCH /teams/:id — byt lagnamn ───────────────────────────────
association.patch("/teams/:id", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotCreateInvites") }, 403);
  }
  const teamId = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(teamId)) {
    return c.json({ error: uiError(locale, "invalidId") }, 400);
  }
  let body: { name?: unknown; locale?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, body?.locale);
  const name = oneLine(body?.name);
  if (name.length < 2 || name.length > 255) {
    return c.json({ error: uiError(locale, "teamNameLength") }, 400);
  }

  try {
    const [team] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
    if (!team) return c.json({ error: uiError(locale, "teamNotFoundShort") }, 404);
    if (session.role !== "INTERNAL_ADMIN" && team.orgId !== session.orgId) {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    if (name === team.name) return c.json({ ok: true, name });
    if (await takenTeamName(db, team.campaignId, [name], team.id)) {
      return c.json({ error: uiErrorFill(locale, "teamNameTaken", { name }) }, 409);
    }

    await db.transaction(async (tx) => {
      await tx.update(teams).set({ name, updatedAt: new Date() }).where(eq(teams.id, teamId));
      // Inbjudningslistan visar lagets namn, inte det som stod vid inbjudan.
      await tx
        .update(teamInvites)
        .set({ teamName: name })
        .where(eq(teamInvites.usedByTeamId, teamId));
    });

    void auditLog({
      userId: session.userId,
      action: "association.team.renamed",
      entityType: "team",
      entityId: teamId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgId: team.orgId,
        from: team.name,
        to: name,
      },
    });
    return c.json({ ok: true, name });
  } catch (err) {
    log.error({ err, teamId }, "team rename failed");
    return c.json({ error: uiError(locale, "couldNotRenameTeam") }, 500);
  }
});

// ── POST /quick-start ────────────────────────────────────────────
/**
 * Snabbstart: föreningen anger bara vilka lag som ska sälja och vem som
 * leder dem. Kampanjen skapas med standardval (två veckor från i dag,
 * samlad leverans), eller så läggs lagen till i den kampanj som redan
 * finns. Före godkännandet blir kampanjen ett utkast och inbjudningarna
 * väntar; båda släpps när Roots godkänner föreningen.
 */
const QUICK_START_MAX_TEAMS = 30;
const QUICK_START_DEFAULT_DAYS = 14;

function stockholmDate(offsetDays = 0): string {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return date.toISOString().slice(0, 10);
}

/**
 * Text från föreningen som hamnar i mejlens ämnesrad och i säljarnas texter:
 * inga radbrytningar eller styrtecken.
 */
function oneLine(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return Array.from(raw, (ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127 ? " " : ch;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function defaultCampaignName(startDate: string, locale: UiLocale): string {
  const [year, month] = startDate.split("-").map(Number);
  const spring = month <= 6;
  return locale === "en"
    ? `Roots sale ${spring ? "spring" : "autumn"} ${year}`
    : `Roots-försäljning ${spring ? "våren" : "hösten"} ${year}`;
}

association.post("/quick-start", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotCreateCampaigns") }, 403);
  }
  const orgId = session.orgId;

  type Body = {
    teams?: Array<{ name?: string; leaderEmail?: string }>;
    endDate?: string;
    /** Ändamålet, "Vad samlar ni in till?". Blir kampanjens namn. */
    campaignName?: string;
    locale?: unknown;
  };
  let body: Body;
  try {
    body = await c.req.json<Body>();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, body.locale);

  const rows = Array.isArray(body.teams) ? body.teams : [];
  const teamsIn = rows
    .map((r) => ({
      // Lagnamnet hamnar i mejlens ämnesrad; inga radbrytningar eller styrtecken.
      name: oneLine(r?.name),
      email: (r?.leaderEmail ?? "").trim().toLowerCase() || null,
    }))
    .filter((r) => r.name || r.email);
  if (teamsIn.length === 0 || teamsIn.length > QUICK_START_MAX_TEAMS) {
    return c.json({ error: uiError(locale, "quickStartTeamCount") }, 400);
  }
  const seenNames = new Set<string>();
  const seenEmails = new Set<string>();
  for (const t of teamsIn) {
    if (t.name.length < 2 || t.name.length > 255) {
      return c.json({ error: uiError(locale, "teamNameLength") }, 400);
    }
    if (t.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email)) {
      return c.json({ error: uiError(locale, "invalidEmail") }, 400);
    }
    const key = t.name.toLowerCase();
    if (seenNames.has(key)) {
      return c.json({ error: uiError(locale, "quickStartDuplicateTeam") }, 400);
    }
    seenNames.add(key);
    // En e-post kan bara ta emot en lagledarroll.
    if (t.email) {
      if (seenEmails.has(t.email)) {
        return c.json({ error: uiError(locale, "quickStartDuplicateEmail") }, 400);
      }
      seenEmails.add(t.email);
    }
  }

  const purpose = oneLine(body.campaignName);
  if (purpose && (purpose.length < 3 || purpose.length > 255)) {
    return c.json({ error: uiError(locale, "campaignNameLength") }, 400);
  }

  const startDate = stockholmDate();
  const endDate = body.endDate ?? stockholmDate(QUICK_START_DEFAULT_DAYS);
  if (!isRealDate(endDate) || endDate < startDate || endDate > stockholmDate(366)) {
    return c.json({ error: uiError(locale, "endDateAfterStart") }, 400);
  }

  const approved = await isOrgApprovedForPublicSales(orgId);

  try {
    const limit = await teamInviteCreateRateLimit(orgId);
    if (!limit.allowed) {
      c.header("Retry-After", String(limit.resetInSeconds));
      return c.json({ error: uiError(locale, "tooManyRequests") }, 429);
    }
    const taken = await emailWithAccount([...seenEmails]);
    if (taken) {
      return c.json(
        { error: uiErrorFill(locale, "inviteEmailHasAccount", { email: taken }) },
        409
      );
    }

    const created = await db.transaction(async (tx) => {
      // En snabbstart i taget per förening: två samtidiga skulle annars båda
      // se en tom förening och skapa var sin kampanj och inbjudan.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`roots:quick-start:${orgId}`}))`
      );
      // Lagen läggs i samma kampanj som föreningens sidor visar.
      const running = await tx
        .select()
        .from(campaigns)
        .where(
          and(eq(campaigns.orgId, orgId), inArray(campaigns.status, ["DRAFT", "ACTIVE"]))
        );
      const teamRows = await tx
        .select({ campaignId: teams.campaignId })
        .from(teams)
        .where(eq(teams.orgId, orgId));
      const inviteRows = await tx
        .select({ campaignId: teamInvites.campaignId })
        .from(teamInvites)
        .where(
          and(
            eq(teamInvites.orgId, orgId),
            isNull(teamInvites.usedAt),
            gt(teamInvites.expiresAt, new Date())
          )
        );
      const existing = pickCurrentCampaign(
        running.map((row) => ({
          ...row,
          teamCount: teamRows.filter((t) => t.campaignId === row.id).length,
          pendingTeamCount: inviteRows.filter((i) => i.campaignId === row.id).length,
        })),
        startDate
      );

      let campaign: typeof campaigns.$inferSelect | null = existing;
      if (!campaign) {
        const name = purpose || defaultCampaignName(startDate, locale);
        const slug = await ensureUniqueSlug(slugify(name), tx);
        [campaign] = await tx
          .insert(campaigns)
          .values({
            orgId,
            name,
            slug,
            description: "",
            story: "",
            status: approved ? "ACTIVE" : "DRAFT",
            goalType: "AMOUNT",
            goalValue: 0,
            startDate,
            endDate,
            deliveryDate: null,
            allowSalesOutsidePeriod: true,
            deliveryType: "BULK",
            marginPercent: LOCKED_MARGIN_PERCENT,
          })
          .returning();
      }

      // Ett nytt försök (dubbelklick, timeout) ska inte ge samma lagledare en
      // andra inbjudan: en öppen inbjudan till samma adress återanvänds.
      const emails = teamsIn.map((t) => t.email).filter((e): e is string => Boolean(e));
      const open = emails.length
        ? await tx
            .select()
            .from(teamInvites)
            .where(
              and(
                eq(teamInvites.orgId, orgId),
                inArray(teamInvites.invitedEmail, emails),
                isNull(teamInvites.usedAt),
                gt(teamInvites.expiresAt, new Date())
              )
            )
        : [];
      const openByEmail = new Map(open.map((i) => [i.invitedEmail, i]));
      const fresh = teamsIn.filter((t) => !t.email || !openByEmail.has(t.email));
      // Inget har skrivits när kampanjen fanns, och en ny kampanj har inga lag.
      const duplicate = await takenTeamName(
        tx,
        campaign.id,
        fresh.map((t) => t.name)
      );
      if (duplicate) return { duplicate };

      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      const inserted = fresh.length
        ? await tx
            .insert(teamInvites)
            .values(
              fresh.map((t) => ({
                orgId,
                campaignId: campaign!.id,
                teamName: t.name,
                invitedEmail: t.email,
                token: generateToken(),
                createdByUserId: session.userId ?? null,
                expiresAt,
              }))
            )
            .returning()
        : [];
      const insertedIds = new Set(inserted.map((i) => i.id));
      const invites = teamsIn.map((t) => {
        const existingInvite = t.email ? openByEmail.get(t.email) : undefined;
        if (existingInvite) return existingInvite;
        const row = inserted.find((i) => i.teamName === t.name && i.invitedEmail === t.email);
        if (!row) throw new Error("quick start: inserted invite missing");
        return row;
      });
      return { campaign, campaignCreated: !existing, invites, insertedIds };
    });
    if ("duplicate" in created) {
      return c.json(
        { error: uiErrorFill(locale, "teamNameTaken", { name: created.duplicate! }) },
        409
      );
    }

    const results = [];
    let sends = 0;
    for (const invite of created.invites) {
      const isNew = created.insertedIds.has(invite.id);
      let emailSent = false;
      if (approved && isNew && invite.invitedEmail) {
        if (sends > 0) await pauseBetweenSends();
        sends += 1;
        emailSent = await sendTeamLeaderInvite({
          inviteId: invite.id,
          inviterUserId: session.userId,
          causedBy: locale,
        });
      }
      results.push({
        id: invite.id,
        teamName: invite.teamName,
        invitedEmail: invite.invitedEmail,
        token: invite.token,
        inviteUrl: `${SITE_URL}${withLocalePath(`/registrera/lagansvarig/${invite.token}`, locale)}`,
        emailSent,
        emailQueued: !approved && isNew && Boolean(invite.invitedEmail),
        alreadyInvited: !isNew,
      });
    }

    // Godkändes föreningen medan lagen lades upp har aktiveringen redan
    // körts utan den här kampanjen. Släpp den nu i stället för att vänta
    // på nästa godkännande.
    if (!approved && (await isOrgApprovedForPublicSales(orgId))) {
      await onOrgApproved(orgId, { notifyAssociation: false }).catch((err) =>
        log.warn({ err, orgId }, "quick start: release after late approval failed")
      );
    }

    void auditLog({
      userId: session.userId,
      action: "association.quick_start",
      entityType: "campaign",
      entityId: created.campaign.id,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgId,
        campaignCreated: created.campaignCreated,
        teams: results.length,
        approved,
      },
    });
    for (const r of results) void noteConductorEvent("invite.created", r.id);

    return c.json(
      {
        campaign: {
          id: created.campaign.id,
          name: created.campaign.name,
          status: created.campaign.status,
          startDate: created.campaign.startDate,
          endDate: created.campaign.endDate,
        },
        campaignCreated: created.campaignCreated,
        awaitingApproval: !approved,
        invites: results,
      },
      201
    );
  } catch (err) {
    log.error({ err }, "quick start failed");
    return c.json({ error: uiError(locale, "couldNotCreateCampaign") }, 500);
  }
});

// ── POST /campaigns ──────────────────────────────────────────────
/**
 * Create a new fundraising campaign owned by the calling
 * ASSOCIATION_ADMIN's org. Returns the created row so the UI can
 * navigate to it / show it in the list.
 */
association.post("/campaigns", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  // P3.29 (audit 2026-05-26): demo-konton ska inte muta:a DB.
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotCreateCampaigns") }, 403);
  }

  type Body = {
    name?: string;
    description?: string;
    story?: string;
    goalType?: "AMOUNT" | "PACKAGES";
    goalValue?: number;
    startDate?: string; // YYYY-MM-DD
    endDate?: string;
    deliveryDate?: string; // YYYY-MM-DD, leverans till klubben
    allowSalesOutsidePeriod?: boolean;
    deliveryType?: "BULK" | "DIRECT" | "BOTH";
    marginPercent?: number;
  };

  let body: Body;
  try {
    body = await c.req.json<Body>();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  const name = (body.name ?? "").trim();
  if (!name || name.length < 3 || name.length > 255) {
    return c.json({ error: uiError(locale, "campaignNameLength") }, 400);
  }
  const goalType = body.goalType === "PACKAGES" ? "PACKAGES" : "AMOUNT";
  const goalValue = Math.max(0, Math.floor(body.goalValue ?? 0));

  const startDate = body.startDate ?? "";
  const endDate = body.endDate ?? "";
  if (!startDate || !endDate) {
    return c.json({ error: uiError(locale, "startEndDatesRequired") }, 400);
  }
  if (!isRealDate(startDate) || !isRealDate(endDate) || endDate < startDate) {
    return c.json({ error: uiError(locale, "endDateAfterStart") }, 400);
  }
  if (startDate < stockholmDate()) {
    return c.json({ error: uiError(locale, "campaignDatesPast") }, 400);
  }

  // Valfritt leveransdatum till klubben (måste vara giltigt om angivet).
  let deliveryDate: string | null = null;
  if (body.deliveryDate) {
    if (!isRealDate(body.deliveryDate)) {
      return c.json({ error: uiError(locale, "deliveryDateFormat") }, 400);
    }
    if (body.deliveryDate < startDate) {
      return c.json({ error: uiError(locale, "deliveryDateBeforeStart") }, 400);
    }
    deliveryDate = body.deliveryDate;
  }
  const allowSalesOutsidePeriod = body.allowSalesOutsidePeriod !== false;

  const deliveryType =
    body.deliveryType === "DIRECT"
      ? "DIRECT"
      : body.deliveryType === "BOTH"
        ? "BOTH"
        : "BULK";
  const marginPercent = LOCKED_MARGIN_PERCENT;

  // Före godkännandet blir kampanjen ett utkast som aktiveras när Roots
  // godkänner föreningen. Kassan har dessutom en egen spärr.
  const approved = await isOrgApprovedForPublicSales(session.orgId);

  try {
    const slug = await ensureUniqueSlug(slugify(name));
    const [campaign] = await db
      .insert(campaigns)
      .values({
        orgId: session.orgId,
        name,
        slug,
        description: (body.description ?? "").slice(0, 1000),
        story: (body.story ?? "").slice(0, 4000),
        status: approved ? "ACTIVE" : "DRAFT",
        goalType,
        goalValue,
        startDate,
        endDate,
        deliveryDate,
        allowSalesOutsidePeriod,
        deliveryType,
        marginPercent,
      })
      .returning();

    void auditLog({
      userId: session.userId,
      action: "association.campaign.created",
      entityType: "campaign",
      entityId: campaign.id,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgId: session.orgId,
      },
    });

    return c.json(
      {
        id: campaign.id,
        slug: campaign.slug,
        name: campaign.name,
        status: campaign.status,
        awaitingApproval: !approved,
      },
      201
    );
  } catch (err) {
    log.error({ err }, "campaign create failed");
    return c.json({ error: uiError(locale, "couldNotCreateCampaign") }, 500);
  }
});

// ── GET/PATCH /org — föreningens uppgifter (org.nr m.m.) ─────────

type ReviewState =
  | { status: "APPROVED" }
  | { status: "PENDING" }
  | { status: "REJECTED"; reason: string; rejectedAt: string };

async function loadReviewState(orgId: string, verified: boolean): Promise<ReviewState> {
  if (verified) return { status: "APPROVED" };
  const [rejection] = await db
    .select({
      reason: organizationReviewRejections.reason,
      rejectedAt: organizationReviewRejections.rejectedAt,
    })
    .from(organizationReviewRejections)
    .where(eq(organizationReviewRejections.orgId, orgId))
    .limit(1);
  return rejection
    ? {
        status: "REJECTED",
        reason: rejection.reason,
        rejectedAt: rejection.rejectedAt.toISOString(),
      }
    : { status: "PENDING" };
}

association.get("/org", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }

  try {
    const [row] = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        displayName: organizations.displayName,
        orgNumber: organizations.orgNumber,
        sportType: organizations.sportType,
        nationalFederation: organizations.nationalFederation,
        postalCode: organizations.postalCode,
        municipality: organizations.municipality,
        verified: organizations.verified,
        verifiedAt: organizations.verifiedAt,
      })
      .from(organizations)
      .where(eq(organizations.id, session.orgId))
      .limit(1);

    if (!row) return c.json({ error: uiError(locale, "associationNotFoundThe") }, 404);
    const { verifiedAt, ...org } = row;
    const homeDeliveryAvailable = isHomeDeliveryAvailable(await getShippingSettings());
    const [payoutDetails, review, everApproved] = await Promise.all([
      loadPayoutDetails(org.id),
      loadReviewState(org.id, org.verified),
      orgHasBeenApproved({ id: org.id, verified: org.verified, verifiedAt }),
    ]);
    return c.json({
      homeDeliveryAvailable,
      // Efter godkännandet kan föreningen inte byta organisationsnummer
      // själv: det är numret Roots granskade och betalar ut till. Låset
      // står kvar om godkännandet återkallas.
      orgNumberLocked: everApproved && Boolean(org.orgNumber),
      // Ett första nummer låses direkt när det sparas. Sidan frågar innan.
      orgNumberLocksOnSave: everApproved && !org.orgNumber,
      // Bara om de finns. Själva uppgifterna hämtas från /payout-details.
      payoutDetailsSaved: Boolean(payoutDetails),
      review,
      organization: {
        ...org,
        name: localizeDemoOrgName(locale, org.name),
        displayName: org.displayName
          ? localizeDemoOrgName(locale, org.displayName)
          : org.displayName,
      },
    });
  } catch (err) {
    log.error({ err }, "association org get failed");
    return c.json({ error: uiError(locale, "couldNotFetchAssociationDetails") }, 500);
  }
});

association.patch("/org", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeAssociation") }, 403);
  }
  const orgId = session.orgId;

  type Body = {
    orgNumber?: string;
    sportType?: string;
    nationalFederation?: string;
    postalCode?: string;
    municipality?: string;
  };

  let body: Body;
  try {
    body = await c.req.json<Body>();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown }).locale);

  const patch: {
    orgNumber?: string | null;
    sportType?: string | null;
    nationalFederation?: string | null;
    postalCode?: string | null;
    municipality?: string | null;
    updatedAt: Date;
  } = { updatedAt: new Date() };

  if (body.orgNumber !== undefined) {
    const orgNumber = String(body.orgNumber ?? "").trim().replace(/\s+/g, "");
    if (orgNumber && !/^\d{6,12}-?\d{4}$/.test(orgNumber)) {
      return c.json(
        { error: uiError(locale, "orgNumberFormat") },
        400
      );
    }
    patch.orgNumber = orgNumber || null;
  }
  if (body.sportType !== undefined) {
    patch.sportType = String(body.sportType ?? "").trim().slice(0, 100) || null;
  }
  if (body.nationalFederation !== undefined) {
    patch.nationalFederation =
      String(body.nationalFederation ?? "").trim().slice(0, 255) || null;
  }
  if (body.postalCode !== undefined) {
    const postal = String(body.postalCode ?? "").trim().replace(/\s+/g, "");
    if (postal && !/^\d{5}$/.test(postal)) {
      return c.json({ error: uiError(locale, "postalCodeFiveDigits") }, 400);
    }
    patch.postalCode = postal || null;
  }
  if (body.municipality !== undefined) {
    patch.municipality = String(body.municipality ?? "").trim().slice(0, 120) || null;
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      // Raden låses så att ett godkännande som sker samtidigt antingen har
      // hunnit före (numret är låst) eller kommer efter (numret är sparat).
      const [current] = await tx
        .select({
          id: organizations.id,
          name: organizations.name,
          orgNumber: organizations.orgNumber,
          sportType: organizations.sportType,
          nationalFederation: organizations.nationalFederation,
          postalCode: organizations.postalCode,
          municipality: organizations.municipality,
          verified: organizations.verified,
          verifiedAt: organizations.verifiedAt,
        })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .for("update")
        .limit(1);
      if (!current) return { kind: "not_found" as const };
      const everApproved = await orgHasBeenApproved(current, tx);

      // Efter godkännandet är organisationsnumret låst för föreningen, även
      // om godkännandet har återkallats. Samma nummer i ett annat skrivsätt
      // räknas inte som en ändring.
      if (patch.orgNumber !== undefined && current.orgNumber) {
        if (sameNumber(patch.orgNumber, current.orgNumber)) {
          delete patch.orgNumber;
        } else if (everApproved) {
          return { kind: "org_number_locked" as const };
        }
      }

      const changed = (
        ["orgNumber", "sportType", "nationalFederation", "postalCode", "municipality"] as const
      ).filter((field) => patch[field] !== undefined && (patch[field] ?? null) !== (current[field] ?? null));

      // En avvisad förening går tillbaka till granskningen när den rättat
      // något. En tom sparning ska inte lägga den i kön igen.
      const [rejection] = current.verified
        ? []
        : await tx
            .select({ orgId: organizationReviewRejections.orgId })
            .from(organizationReviewRejections)
            .where(eq(organizationReviewRejections.orgId, orgId))
            .for("update")
            .limit(1);
      if (rejection && changed.length === 0) return { kind: "unchanged" as const };

      const [updated] = await tx
        .update(organizations)
        .set(patch)
        .where(eq(organizations.id, orgId))
        .returning({
          id: organizations.id,
          name: organizations.name,
          orgNumber: organizations.orgNumber,
          sportType: organizations.sportType,
          nationalFederation: organizations.nationalFederation,
          postalCode: organizations.postalCode,
          municipality: organizations.municipality,
          verified: organizations.verified,
        });

      const requeued = rejection
        ? await tx
            .delete(organizationReviewRejections)
            .where(eq(organizationReviewRejections.orgId, orgId))
            .returning({ orgId: organizationReviewRejections.orgId })
        : [];

      return {
        kind: "ok" as const,
        updated,
        changed,
        everApproved,
        requeued: requeued.length > 0,
      };
    });

    if (outcome.kind === "not_found") {
      return c.json({ error: uiError(locale, "associationNotFoundThe") }, 404);
    }
    if (outcome.kind === "org_number_locked") {
      return c.json({ error: uiError(locale, "orgNumberLocked") }, 409);
    }
    if (outcome.kind === "unchanged") {
      return c.json({ error: uiError(locale, "orgResubmitNeedsChange") }, 400);
    }
    const { updated, requeued, changed, everApproved } = outcome;

    void auditLog({
      userId: session.userId,
      action: "association.org.updated",
      entityType: "organization",
      entityId: updated.id,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        fields: changed,
        ...(requeued ? { backInReview: true } : {}),
      },
    });
    if (requeued) notifyOrgResubmitted(updated);

    return c.json({
      ok: true,
      organization: updated,
      orgNumberLocked: everApproved && Boolean(updated.orgNumber),
      backInReview: requeued,
    });
  } catch (err) {
    log.error({ err }, "association org patch failed");
    return c.json({ error: uiError(locale, "couldNotSaveAssociation") }, 500);
  }
});

// ── GET/PUT /payout-details — vart föreningens andel betalas ─────
//
// Bara föreningens egen admin når de här två. Intern admin läser och ändrar
// via /v1/admin/organizations/:orgId/finance. Uppgifterna skrivs aldrig i
// loggar; i audit-loggen står valt sätt och en maskad form av numret.
//
// När föreningen är godkänd och uppgifterna är sparade är de låsta för
// föreningen. Det finns ingen egen kolumn för låset: en förening som inte är
// godkänd kan rätta sina uppgifter fram till godkännandet, och en godkänd
// förening kan lägga in dem en gång. Ett återkallat godkännande låser inte
// upp dem (orgHasBeenApproved i lib/org-approval.ts).

association.get("/payout-details", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "ASSOCIATION_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);

  try {
    const [org] = await db
      .select({
        id: organizations.id,
        verified: organizations.verified,
        verifiedAt: organizations.verifiedAt,
      })
      .from(organizations)
      .where(eq(organizations.id, session.orgId))
      .limit(1);
    if (!org) return c.json({ error: uiError(locale, "associationNotFoundThe") }, 404);
    const [row, everApproved] = await Promise.all([
      loadPayoutDetails(session.orgId),
      orgHasBeenApproved(org),
    ]);
    c.header("Cache-Control", "no-store");
    return c.json({
      payoutDetails: payoutDetailsView(row),
      approved: org.verified,
      locked: everApproved && Boolean(row),
    });
  } catch (err) {
    log.error({ err: errorWithoutValues(err) }, "payout details get failed");
    return c.json({ error: uiError(locale, "couldNotFetchPayoutDetails") }, 500);
  }
});

association.put("/payout-details", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "ASSOCIATION_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeAssociation") }, 403);
  }
  const orgId = session.orgId;

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown } | null)?.locale);

  const parsed = parsePayoutDetails(body);
  if (!parsed.ok) return c.json({ error: uiError(locale, parsed.error) }, 400);
  const value = parsed.value;
  // Webben kontrollerar numret innan den ber föreningen bekräfta att
  // uppgifterna låses. Ingenting sparas.
  if ((body as { validateOnly?: unknown } | null)?.validateOnly === true) {
    return c.json({ ok: true, valid: true });
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      // Samma radlås som godkännandet tar, så att "godkänd" och "sparade"
      // alltid läses i en bestämd ordning.
      const [org] = await tx
        .select({
          id: organizations.id,
          name: organizations.name,
          verified: organizations.verified,
          verifiedAt: organizations.verifiedAt,
        })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .for("update")
        .limit(1);
      if (!org) return { kind: "not_found" as const };
      const existing = await loadPayoutDetails(orgId, tx);
      const everApproved = await orgHasBeenApproved(org, tx);
      if (everApproved && existing) return { kind: "locked" as const };

      // En avvisad förening som rättar bankuppgifterna går tillbaka till
      // granskningen, precis som när den rättar föreningens uppgifter.
      const [rejection] = org.verified
        ? []
        : await tx
            .select({ orgId: organizationReviewRejections.orgId })
            .from(organizationReviewRejections)
            .where(eq(organizationReviewRejections.orgId, orgId))
            .for("update")
            .limit(1);
      const unchanged =
        existing !== null &&
        existing.method === value.method &&
        existing.accountNumber === value.accountNumber &&
        (existing.clearingNumber ?? null) === (value.clearingNumber ?? null) &&
        existing.accountHolder === value.accountHolder;
      if (rejection && unchanged) return { kind: "unchanged" as const };

      const now = new Date();
      const [saved] = await tx
        .insert(organizationPayoutDetails)
        .values({
          orgId,
          method: value.method,
          accountNumber: value.accountNumber,
          clearingNumber: value.clearingNumber,
          accountHolder: value.accountHolder,
          createdByUserId: session.userId ?? null,
          updatedByUserId: session.userId ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: organizationPayoutDetails.orgId,
          set: {
            method: value.method,
            accountNumber: value.accountNumber,
            clearingNumber: value.clearingNumber,
            accountHolder: value.accountHolder,
            updatedByUserId: session.userId ?? null,
            updatedAt: now,
          },
        })
        .returning();
      const requeued = rejection
        ? await tx
            .delete(organizationReviewRejections)
            .where(eq(organizationReviewRejections.orgId, orgId))
            .returning({ orgId: organizationReviewRejections.orgId })
        : [];
      return {
        kind: "ok" as const,
        saved,
        existing,
        org,
        locked: everApproved,
        requeued: requeued.length > 0,
      };
    });

    if (outcome.kind === "not_found") {
      return c.json({ error: uiError(locale, "associationNotFoundThe") }, 404);
    }
    if (outcome.kind === "locked") {
      return c.json({ error: uiError(locale, "payoutDetailsLocked") }, 409);
    }
    if (outcome.kind === "unchanged") {
      return c.json({ error: uiError(locale, "orgResubmitNeedsChange") }, 400);
    }
    if (outcome.requeued) notifyOrgResubmitted(outcome.org);

    void auditLog({
      userId: session.userId,
      action: "association.payout_details.saved",
      entityType: "organization",
      entityId: orgId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        ...payoutDetailsAuditMeta(outcome.saved),
        first: !outcome.existing,
        previous: outcome.existing ? payoutDetailsAuditMeta(outcome.existing) : null,
        ...(outcome.requeued ? { backInReview: true } : {}),
      },
    });

    c.header("Cache-Control", "no-store");
    return c.json({
      ok: true,
      payoutDetails: payoutDetailsView(outcome.saved),
      approved: outcome.org.verified,
      locked: outcome.locked,
      backInReview: outcome.requeued,
    });
  } catch (err) {
    log.error({ err: errorWithoutValues(err) }, "payout details save failed");
    return c.json({ error: uiError(locale, "couldNotSavePayoutDetails") }, 500);
  }
});

// ── GET/PUT /delivery-address — dit samlade leveranser går ───────
//
// Samlad leverans är det leveranssätt piloten använder. Adressen hamnar i
// plocklistan när lagledaren inte har någon egen (se
// lib/warehouse/delivery-address.ts för var den sparas). Den är inte låst:
// föreningen kan ändra den tills lådorna skickas.

association.get("/delivery-address", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "ASSOCIATION_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);

  try {
    const [org] = await db
      .select({ postalCode: organizations.postalCode, municipality: organizations.municipality })
      .from(organizations)
      .where(eq(organizations.id, session.orgId))
      .limit(1);
    if (!org) return c.json({ error: uiError(locale, "associationNotFoundThe") }, 404);
    const address = await loadOrgDeliveryAddress(session.orgId);
    c.header("Cache-Control", "no-store");
    return c.json({
      deliveryAddress: deliveryAddressView(address),
      // Förslag till ett tomt formulär: det föreningen angett under sina uppgifter.
      suggestion: { postalCode: org.postalCode, city: org.municipality },
    });
  } catch (err) {
    log.error({ err }, "delivery address get failed");
    return c.json({ error: uiError(locale, "couldNotFetchAssociationDetails") }, 500);
  }
});

association.put("/delivery-address", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (session.role !== "ASSOCIATION_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotChangeAssociation") }, 403);
  }
  const orgId = session.orgId;

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, (body as { locale?: unknown } | null)?.locale);
  const parsed = parseDeliveryAddress(body);
  if (!parsed.ok) return c.json({ error: uiError(locale, parsed.error) }, 400);

  try {
    const outcome = await db.transaction(async (tx) => {
      const saved = await saveOrgDeliveryAddress(orgId, parsed.value, tx);
      if (!saved) return null;
      const changed = deliveryAddressChangedFields(saved.previous, saved.saved);
      // En avvisad förening som rättar adressen går tillbaka till granskningen,
      // som när den rättar föreningens uppgifter eller bankuppgifterna.
      const [org] = await tx
        .select({ id: organizations.id, name: organizations.name, verified: organizations.verified })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1);
      const requeued =
        org && !org.verified && changed.length > 0
          ? await tx
              .delete(organizationReviewRejections)
              .where(eq(organizationReviewRejections.orgId, orgId))
              .returning({ orgId: organizationReviewRejections.orgId })
          : [];
      return { saved, changed, org, requeued: requeued.length > 0 };
    });
    if (!outcome) return c.json({ error: uiError(locale, "deliveryAddressNoAdmin") }, 409);
    if (outcome.requeued && outcome.org) notifyOrgResubmitted(outcome.org);

    void auditLog({
      userId: session.userId,
      action: "association.delivery_address.saved",
      entityType: "organization",
      entityId: orgId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        fields: outcome.changed,
        ...(outcome.requeued ? { backInReview: true } : {}),
      },
    });
    c.header("Cache-Control", "no-store");
    return c.json({
      ok: true,
      deliveryAddress: deliveryAddressView(outcome.saved.saved),
      backInReview: outcome.requeued,
    });
  } catch (err) {
    log.error({ err, orgId }, "delivery address save failed");
    return c.json({ error: uiError(locale, "couldNotSaveDeliveryAddress") }, 500);
  }
});

// ── GET/PATCH /campaigns/:id — ändra kampanjen ───────────────────
//
// Föreningen ändrar ändamålet (kampanjens namn, som står i säljarnas och
// lagledarnas texter), slutdatum, leveransdatum, mål och leveranssätt. Start och status
// ändras inte här: kampanjen startar vid godkännandet och avslutas via
// avräkningen. En avslutad eller avräknad kampanj ändras inte.

const EDITABLE_CAMPAIGN_STATUSES: Array<"DRAFT" | "ACTIVE"> = ["DRAFT", "ACTIVE"];
const MAX_CAMPAIGN_GOAL = 100_000_000;

async function loadOwnCampaign(session: SessionData, campaignId: string) {
  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  if (!campaign) return { kind: "not_found" as const };
  const seesAll = session.role === "INTERNAL_ADMIN" && !isDemoSession(session);
  if (!seesAll && campaign.orgId !== session.orgId) {
    return { kind: "forbidden" as const };
  }
  return { kind: "ok" as const, campaign };
}

function campaignEditView(campaign: typeof campaigns.$inferSelect, locale: UiLocale) {
  return {
    id: campaign.id,
    name: localizeDemoCampaignName(locale, campaign.name, campaign.slug),
    status: campaign.status,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    deliveryDate: campaign.deliveryDate,
    goalType: campaign.goalType,
    goalValue: campaign.goalValue,
    deliveryType: campaign.deliveryType,
    editable: (EDITABLE_CAMPAIGN_STATUSES as string[]).includes(campaign.status),
  };
}

association.get("/campaigns/:id", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  const campaignId = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) {
    return c.json({ error: uiError(locale, "invalidCampaignIdLower") }, 400);
  }

  try {
    const found = await loadOwnCampaign(session, campaignId);
    if (found.kind === "not_found") {
      return c.json({ error: uiError(locale, "campaignNotFoundThe") }, 404);
    }
    if (found.kind === "forbidden") {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    c.header("Cache-Control", "no-store");
    return c.json({
      campaign: campaignEditView(found.campaign, locale),
      today: stockholmDate(),
      homeDeliveryAvailable: isHomeDeliveryAvailable(await getShippingSettings()),
    });
  } catch (err) {
    log.error({ err, campaignId }, "campaign get failed");
    return c.json({ error: uiError(locale, "couldNotFetchData") }, 500);
  }
});

association.patch("/campaigns/:id", async (c) => {
  const session = await requireSession(c);
  let locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotCreateCampaigns") }, 403);
  }
  const campaignId = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) {
    return c.json({ error: uiError(locale, "invalidCampaignIdLower") }, 400);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await c.req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return c.json({ error: uiError(locale, "invalidJson") }, 400);
  }
  locale = resolveUiLocale(c, body.locale);

  try {
    const found = await loadOwnCampaign(session, campaignId);
    if (found.kind === "not_found") {
      return c.json({ error: uiError(locale, "campaignNotFoundThe") }, 404);
    }
    if (found.kind === "forbidden") {
      return c.json({ error: uiError(locale, "permissionDenied") }, 403);
    }
    const current = found.campaign;
    if (!(EDITABLE_CAMPAIGN_STATUSES as string[]).includes(current.status)) {
      return c.json({ error: uiError(locale, "campaignNotEditable") }, 409);
    }

    const patch: Partial<
      Pick<
        typeof campaigns.$inferInsert,
        "name" | "endDate" | "deliveryDate" | "goalType" | "goalValue" | "deliveryType"
      >
    > = {};

    if (body.name !== undefined) {
      const name = oneLine(body.name);
      if (name.length < 3 || name.length > 255) {
        return c.json({ error: uiError(locale, "campaignNameLength") }, 400);
      }
      // Dialogen visar standardnamnet översatt på engelska och skickar alltid
      // med fältet. Ett orört namn ska inte skriva över det svenska.
      if (name !== localizeDemoCampaignName(locale, current.name, current.slug)) {
        patch.name = name;
      }
    }
    if (body.endDate !== undefined) {
      const endDate = typeof body.endDate === "string" ? body.endDate : "";
      if (!isRealDate(endDate) || endDate < current.startDate || endDate > stockholmDate(366)) {
        return c.json({ error: uiError(locale, "endDateAfterStart") }, 400);
      }
      // Ett slutdatum bakåt i tiden skulle stänga försäljningen i smyg.
      // Att avsluta görs med avsiktligt steg under Avräkning.
      if (endDate !== current.endDate && endDate < stockholmDate()) {
        return c.json({ error: uiError(locale, "campaignEndDateNotPast") }, 400);
      }
      patch.endDate = endDate;
    }
    if (body.deliveryDate !== undefined) {
      // Tomt fält tar bort datumet.
      const deliveryDate = body.deliveryDate || null;
      if (deliveryDate !== null && deliveryDate !== current.deliveryDate) {
        if (typeof deliveryDate !== "string" || !isRealDate(deliveryDate)) {
          return c.json({ error: uiError(locale, "deliveryDateFormat") }, 400);
        }
        if (deliveryDate < current.startDate) {
          return c.json({ error: uiError(locale, "deliveryDateBeforeStart") }, 400);
        }
      }
      patch.deliveryDate = deliveryDate as string | null;
    }
    if (body.goalType !== undefined || body.goalValue !== undefined) {
      const goalType = body.goalType ?? current.goalType;
      const goalValue = body.goalValue ?? current.goalValue;
      if (
        (goalType !== "AMOUNT" && goalType !== "PACKAGES") ||
        typeof goalValue !== "number" ||
        !Number.isInteger(goalValue) ||
        goalValue < 0 ||
        goalValue > MAX_CAMPAIGN_GOAL
      ) {
        return c.json({ error: uiError(locale, "campaignGoalInvalid") }, 400);
      }
      patch.goalType = goalType;
      patch.goalValue = goalValue;
    }
    if (body.deliveryType !== undefined) {
      const deliveryType = body.deliveryType;
      if (deliveryType !== "BULK" && deliveryType !== "DIRECT" && deliveryType !== "BOTH") {
        return c.json({ error: uiError(locale, "invalidFormat") }, 400);
      }
      // Hemleverans bara när Roots satt en fraktavgift, annars avvisar
      // kassan varje köp. Ett val som redan gäller får stå kvar.
      if (
        deliveryType !== "BULK" &&
        deliveryType !== current.deliveryType &&
        !isHomeDeliveryAvailable(await getShippingSettings())
      ) {
        return c.json({ error: uiError(locale, "campaignHomeDeliveryUnavailable") }, 400);
      }
      patch.deliveryType = deliveryType;
    }

    const changed = (Object.keys(patch) as Array<keyof typeof patch>).filter(
      (field) => patch[field] !== current[field]
    );
    if (changed.length === 0) {
      return c.json({ ok: true, campaign: campaignEditView(current, locale), changed: [] });
    }

    // Statusen kontrolleras i samma uppdatering, så att en kampanj som
    // avslutas samtidigt inte ändras efteråt.
    const [updated] = await db
      .update(campaigns)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(campaigns.id, campaignId),
          inArray(campaigns.status, EDITABLE_CAMPAIGN_STATUSES)
        )
      )
      .returning();
    if (!updated) {
      return c.json({ error: uiError(locale, "campaignNotEditable") }, 409);
    }

    void auditLog({
      userId: session.userId,
      action: "association.campaign.updated",
      entityType: "campaign",
      entityId: campaignId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        orgId: updated.orgId,
        fields: changed,
        ...(patch.endDate !== undefined && patch.endDate !== current.endDate
          ? { endDate: { from: current.endDate, to: updated.endDate } }
          : {}),
      },
    });

    return c.json({ ok: true, campaign: campaignEditView(updated, locale), changed });
  } catch (err) {
    log.error({ err, campaignId }, "campaign update failed");
    return c.json({ error: uiError(locale, "couldNotUpdateCampaign") }, 500);
  }
});

// ── POST /campaigns/:id/end — avsluta kampanj inför avräkning ────

association.post("/campaigns/:id/end", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (
    session.role !== "ASSOCIATION_ADMIN" &&
    session.role !== "INTERNAL_ADMIN"
  ) {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  if (isDemoSession(session)) {
    return c.json({ error: uiError(locale, "demoCannotEndCampaigns") }, 403);
  }

  const campaignId = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(campaignId)) {
    return c.json({ error: uiError(locale, "invalidCampaignIdLower") }, 400);
  }

  try {
    // Samma funktion som intern admin använder från portalen
    // (POST /v1/settlement/admin/campaigns/:id/end).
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
    log.error({ err, campaignId }, "campaign end failed");
    return c.json({ error: uiError(locale, "couldNotEndCampaign") }, 500);
  }
});

// ── GET /overview — samma siffror på alla föreningens sidor ──────
/**
 * Kampanjens läge, målet och försäljningen för föreningens sidor. Översikt,
 * mål, kalender, avräkning och statistik läser härifrån i stället för att
 * var och en välja kampanj och räkna på sitt sätt (se
 * lib/association-overview.ts).
 *
 * Summorna är de avräkningen skulle ge just nu (lib/settlement/compute.ts),
 * så föreningens andel på översikten är samma belopp som sedan står på
 * utbetalningen.
 */
association.get("/overview", async (c) => {
  const session = await requireSession(c);
  const locale = resolveUiLocale(c);
  if (!session) return c.json({ error: uiError(locale, "notLoggedIn") }, 401);
  if (!session.orgId) return c.json({ error: uiError(locale, "noOrganisation") }, 403);
  if (session.role !== "ASSOCIATION_ADMIN" && session.role !== "INTERNAL_ADMIN") {
    return c.json({ error: uiError(locale, "permissionDenied") }, 403);
  }
  const orgId = session.orgId;

  try {
    const [org] = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        displayName: organizations.displayName,
        orgNumber: organizations.orgNumber,
        verified: organizations.verified,
      })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    if (!org) return c.json({ error: uiError(locale, "associationNotFoundThe") }, 404);

    const campaignList = await db.select().from(campaigns).where(eq(campaigns.orgId, orgId));
    const teamList = await db
      .select({ id: teams.id, name: teams.name, campaignId: teams.campaignId })
      .from(teams)
      .where(eq(teams.orgId, orgId));
    const goalRows = await db
      .select({
        teamId: teamGoals.teamId,
        campaignId: teamGoals.campaignId,
        goalType: teamGoals.goalType,
        goalValue: teamGoals.goalValue,
      })
      .from(teamGoals)
      .innerJoin(teams, eq(teamGoals.teamId, teams.id))
      .where(eq(teams.orgId, orgId));
    const openSellers = (
      await db
        .select({
          teamId: sellers.teamId,
          status: sellers.status,
          deletedAt: users.deletedAt,
          scheduledDeletionAt: users.scheduledDeletionAt,
        })
        .from(sellers)
        .innerJoin(teams, eq(sellers.teamId, teams.id))
        .innerJoin(users, eq(sellers.userId, users.id))
        .where(eq(teams.orgId, orgId))
    ).filter((s) => !sellerAccountClosed(s));
    // Lag som väntar på sin lagledare: inbjudan är öppen men inte använd.
    // Laget finns först när lagledaren skapat sitt konto.
    const pendingInvites = await db
      .select({ campaignId: teamInvites.campaignId, c: sql<number>`COUNT(*)::int` })
      .from(teamInvites)
      .where(
        and(
          eq(teamInvites.orgId, orgId),
          isNull(teamInvites.usedAt),
          gt(teamInvites.expiresAt, new Date())
        )
      )
      .groupBy(teamInvites.campaignId);
    const sums = await computeSettlementByTeam(
      db,
      campaignList.map((camp) => camp.id)
    );
    const campaignIds = campaignList.map((camp) => camp.id);
    // Paketmål räknas i sålda paket, inte i beställningar.
    const packageRows = await packagesByTeam(campaignIds);
    // Samma urval som knappen "Markera som skickade till klubben" uppdaterar
    // (routes/dashboard.ts, ship-bulk), och det som ännu väntar hos Roots.
    const handedOver =
      session.role === "INTERNAL_ADMIN"
        ? sql`true`
        : sql`(${customerOrders.sentToWarehouseAt} IS NOT NULL OR ${customerOrders.paymentMethod} <> 'STRIPE' OR ${customerOrders.stripeCheckoutSessionId} IS NULL)`;
    const shipRows = campaignIds.length
      ? await db
          .select({
            campaignId: customerOrders.campaignId,
            ready: sql<number>`(COUNT(*) FILTER (WHERE ${handedOver}))::int`,
            waiting: sql<number>`(COUNT(*) FILTER (WHERE NOT ${handedOver}))::int`,
          })
          .from(customerOrders)
          .where(
            and(
              inArray(customerOrders.campaignId, campaignIds),
              eq(customerOrders.status, "PAID"),
              eq(customerOrders.deliveryType, "BULK")
            )
          )
          .groupBy(customerOrders.campaignId)
      : [];
    const packagesFor = (campaignId: string, teamId?: string) =>
      packageRows
        .filter((r) => r.campaignId === campaignId && (!teamId || r.teamId === teamId))
        .reduce((sum, r) => sum + r.c, 0);
    const [payoutDetails, review, deliveryAddress] = await Promise.all([
      loadPayoutDetails(orgId),
      loadReviewState(orgId, org.verified),
      loadOrgDeliveryAddress(orgId),
    ]);

    const today = stockholmDateIso();
    const current = pickCurrentCampaign(
      campaignList.map((camp) => ({
        ...camp,
        teamCount: teamList.filter((t) => t.campaignId === camp.id).length,
        pendingTeamCount: pendingInvites.find((p) => p.campaignId === camp.id)?.c ?? 0,
      })),
      today
    );
    const sumFor = (campaignId: string, teamId: string) =>
      sums.find((s) => s.campaignId === campaignId && s.teamId === teamId);

    c.header("Cache-Control", "no-store");
    return c.json({
      today,
      marginPercent: LOCKED_MARGIN_PERCENT,
      organization: {
        id: org.id,
        name: localizeDemoOrgName(locale, org.displayName ?? org.name),
        approved: org.verified,
        review,
        orgNumberMissing: !org.orgNumber,
        payoutDetailsMissing: !payoutDetails,
        deliveryAddressMissing: !isCompleteDeliveryAddress(deliveryAddress),
      },
      currentCampaignId: current?.id ?? null,
      campaigns: campaignList
        .map((camp) => {
          const campSums = sums.filter((s) => s.campaignId === camp.id);
          return {
            id: camp.id,
            name: localizeDemoCampaignName(locale, camp.name, camp.slug),
            status: camp.status,
            phase: campaignPhase(camp, today, org.verified),
            startDate: camp.startDate,
            endDate: camp.endDate,
            daysLeft: daysBetween(today, camp.endDate),
            deliveryDate: camp.deliveryDate,
            deliveryType: camp.deliveryType,
            allowSalesOutsidePeriod: camp.allowSalesOutsidePeriod,
            shippableOrderCount: shipRows.find((r) => r.campaignId === camp.id)?.ready ?? 0,
            waitingAtRootsCount: shipRows.find((r) => r.campaignId === camp.id)?.waiting ?? 0,
            goal: resolveCampaignGoal(
              camp,
              goalRows.filter((g) => g.campaignId === camp.id)
            ),
            totals: {
              salesOre: campSums.reduce((sum, s) => sum + s.totalSalesOre, 0),
              clubShareOre: campSums.reduce((sum, s) => sum + s.teamShareOre, 0),
              rootsShareOre: campSums.reduce((sum, s) => sum + s.rootsShareOre, 0),
              orderCount: campSums.reduce((sum, s) => sum + s.orderCount, 0),
              packageCount: packagesFor(camp.id),
            },
            teamCount: teamList.filter((t) => t.campaignId === camp.id).length,
            pendingTeamCount:
              pendingInvites.find((p) => p.campaignId === camp.id)?.c ?? 0,
          };
        })
        .sort((a, b) => b.startDate.localeCompare(a.startDate)),
      teams: teamList.map((t) => {
        const sum = sumFor(t.campaignId, t.id);
        const goal = goalRows.find((g) => g.teamId === t.id && g.campaignId === t.campaignId);
        return {
          id: t.id,
          name: localizeDemoTeamName(locale, t.name),
          campaignId: t.campaignId,
          memberCount: openSellers.filter((s) => s.teamId === t.id).length,
          salesOre: sum?.totalSalesOre ?? 0,
          clubShareOre: sum?.teamShareOre ?? 0,
          orderCount: sum?.orderCount ?? 0,
          packageCount: packagesFor(t.campaignId, t.id),
          goalType: goal?.goalType ?? null,
          goalValue: goal?.goalValue ?? 0,
        };
      }),
    });
  } catch (err) {
    log.error({ err, orgId }, "association overview failed");
    return c.json({ error: uiError(locale, "couldNotFetchOverview") }, 500);
  }
});
