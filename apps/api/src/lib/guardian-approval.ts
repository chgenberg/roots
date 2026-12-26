import { createHash, randomBytes } from "node:crypto";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  ne,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import {
  GUARDIAN_CONSENT_VERSION,
  isValidEmail,
  nameProblem,
  resolveCanonicalSiteUrl,
  localePath,
} from "@roots/contracts";
import { db } from "@roots/db";
import { guardianApprovals, organizations, sellers, teams, users } from "@roots/db/schema";
import { getEmailSender, isRealEmailSend } from "./email";
import { guardianApprovalRequestEmail } from "./email/templates";
import { isOrgApprovedForPublicSales } from "./org-approval";
import { invalidateUserAuthSync, destroyUserSessions } from "./session";
import { pauseBetweenSends } from "./team-invite-email";
import { childLogger } from "./logger";
import { mailLocale } from "./mail-locale";
import type { UiLocale } from "./ui-locale";
import { emails } from "../i18n/texts/emails";

const log = childLogger("guardian-approval");

export const GUARDIAN_APPROVAL_VALID_DAYS = 14;
const GUARDIAN_APPROVAL_VALID_MS = GUARDIAN_APPROVAL_VALID_DAYS * 24 * 60 * 60 * 1000;

/** Vad säljaren och lagledaren ser. Vårdnadshavarens adress ingår aldrig. */
export type GuardianApprovalState = "NOT_REQUIRED" | "PENDING" | "APPROVED";

/** Läget för en enskild länk, som vårdnadshavaren ser det. */
export type GuardianLinkStatus = "PENDING" | "APPROVED" | "DECLINED" | "EXPIRED" | "SUPERSEDED";

type GuardianFields = {
  role: string;
  guardianEmail: string | null;
  guardianConsentAt: Date | null;
};

/**
 * En säljare väntar på vårdnadshavaren när en vårdnadshavare har angetts men
 * inte svarat. Konton från före länken (2026-12-13) har redan ett samtycke
 * och räknas som godkända. `guardianApprovalPendingSql` är samma regel i SQL.
 */
export function isGuardianApprovalPending(user: GuardianFields): boolean {
  return user.role === "SELLER" && !!user.guardianEmail && !user.guardianConsentAt;
}

export function guardianApprovalState(
  user: GuardianFields & { scheduledDeletionAt?: Date | null }
): GuardianApprovalState {
  // Nekat (eller på väg att raderas) väntar inte längre på någon; säljaren är
  // redan inaktiv och lagets lista ska inte visa "väntar".
  if (user.scheduledDeletionAt && isGuardianApprovalPending(user)) return "NOT_REQUIRED";
  if (isGuardianApprovalPending(user)) return "PENDING";
  return user.guardianConsentAt ? "APPROVED" : "NOT_REQUIRED";
}

/** Sant när användaren som kolumnen pekar på väntar på vårdnadshavaren. */
export function guardianApprovalPendingSql(userIdColumn: AnyColumn): SQL<boolean> {
  return sql<boolean>`EXISTS (SELECT 1 FROM ${users} WHERE ${users.id} = ${userIdColumn} AND ${users.role} = 'SELLER' AND ${users.guardianEmail} IS NOT NULL AND ${users.guardianConsentAt} IS NULL)`;
}

export function hashGuardianToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashGuardianToken(token) };
}

/**
 * Felkoden (nyckel i ui-locale) för vårdnadshavarens namn och adress, de
 * fält som skickats med. Samma koder vid registrering och "skicka igen".
 */
export function guardianInputError(input: {
  name?: string;
  email?: string;
}): "enterGuardianName" | "enterGuardianEmail" | null {
  const { name, email } = input;
  if (name !== undefined && nameProblem(name)) return "enterGuardianName";
  if (email !== undefined && !isValidEmail(email)) return "enterGuardianEmail";
  return null;
}

/** "anna@gmail.com" → "a***@gmail.com". */
export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

type Executor = Pick<typeof db, "insert">;

/**
 * Lägger en begäran utan länk. Länken skapas först när mejlet går
 * (`sendGuardianApprovalRequest`), eftersom bara dess hash sparas.
 */
export async function createGuardianApprovalRequest(
  executor: Executor,
  params: { userId: string; guardianName: string; guardianEmail: string }
): Promise<string> {
  const [row] = await executor
    .insert(guardianApprovals)
    .values({
      userId: params.userId,
      guardianName: params.guardianName,
      guardianEmail: params.guardianEmail,
      tokenHash: newToken().hash,
    })
    .returning({ id: guardianApprovals.id });
  return row!.id;
}

async function sellerContext(userId: string) {
  const [user] = await db
    .select({
      role: users.role,
      orgId: users.orgId,
      contactName: users.contactName,
      locale: users.locale,
      birthYear: users.birthYear,
      guardianEmail: users.guardianEmail,
      guardianConsentAt: users.guardianConsentAt,
      deletedAt: users.deletedAt,
      scheduledDeletionAt: users.scheduledDeletionAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return null;
  const [seller] = await db
    .select({ displayName: sellers.displayName, teamName: teams.name, orgId: teams.orgId })
    .from(sellers)
    .innerJoin(teams, eq(sellers.teamId, teams.id))
    .where(eq(sellers.userId, userId))
    .orderBy(asc(sellers.createdAt))
    .limit(1);
  const orgId = seller?.orgId ?? user.orgId;
  const [org] = orgId
    ? await db
        .select({ name: organizations.name })
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1)
    : [];
  return {
    user,
    orgId,
    sellerName: seller?.displayName ?? user.contactName ?? "",
    teamName: seller?.teamName ?? null,
    associationName: org?.name ?? null,
  };
}

/**
 * Mejlar vårdnadshavaren en ny länk. Bara för en förening som Roots har
 * godkänt; annars ligger begäran kvar och skickas av `onOrgApproved`.
 *
 * Raden märks som skickad, med ny länk, innan mejlet går, så att två
 * samtidiga anrop inte mejlar samma person. Går mejlet inte iväg tas
 * markeringen bort igen. Returnerar true bara när mejlet faktiskt skickades.
 *
 * Vårdnadshavaren har inget konto. Mejlet och länken följer sidan som barnet
 * frågar från (`causedBy`), annars språket på barnets konto.
 */
export async function sendGuardianApprovalRequest(
  approvalId: string,
  causedBy?: UiLocale
): Promise<boolean> {
  const { token, hash } = newToken();
  const release = () =>
    db
      .update(guardianApprovals)
      .set({ sentAt: null, expiresAt: null })
      .where(and(eq(guardianApprovals.id, approvalId), eq(guardianApprovals.tokenHash, hash)));
  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + GUARDIAN_APPROVAL_VALID_MS);
    const [row] = await db
      .update(guardianApprovals)
      .set({ tokenHash: hash, sentAt: now, expiresAt })
      .where(
        and(
          eq(guardianApprovals.id, approvalId),
          isNull(guardianApprovals.sentAt),
          isNull(guardianApprovals.decidedAt),
          isNull(guardianApprovals.supersededAt)
        )
      )
      .returning();
    if (!row) return false;

    const ctx = await sellerContext(row.userId);
    if (
      !ctx ||
      ctx.user.deletedAt ||
      ctx.user.scheduledDeletionAt ||
      !isGuardianApprovalPending(ctx.user)
    ) {
      await db
        .update(guardianApprovals)
        .set({ sentAt: null, expiresAt: null, supersededAt: now })
        .where(eq(guardianApprovals.id, approvalId));
      return false;
    }
    if (!(await isOrgApprovedForPublicSales(ctx.orgId))) {
      await release();
      return false;
    }

    const locale = mailLocale(causedBy, ctx.user.locale);
    const approveUrl = `${resolveCanonicalSiteUrl()}${localePath(`/godkann/${token}`, locale)}`;
    const result = await getEmailSender().sendEmail({
      to: row.guardianEmail,
      ...guardianApprovalRequestEmail({
        guardianName: row.guardianName.split(" ")[0] || row.guardianName,
        sellerName: ctx.sellerName,
        // Föreningens namn före "laget": på finska står ordet lag redan i meningen.
        teamName: ctx.teamName ?? ctx.associationName ?? emails.fallback[locale].theTeam,
        associationName: ctx.associationName ?? emails.fallback[locale].theClub,
        approveUrl,
        expiresAt,
        locale,
      }),
    });
    const sent = isRealEmailSend(result);
    if (!sent) {
      log.warn({ approvalId, error: result?.error }, "guardian approval email not sent");
      await release();
    }
    return sent;
  } catch (err) {
    log.warn({ err, approvalId }, "guardian approval email failed");
    await release().catch(() => {});
    return false;
  }
}

/**
 * Begäran som väntat på att föreningen skulle godkännas. Säkert att köra
 * flera gånger: en skickad rad skickas inte igen.
 */
export async function releaseDeferredGuardianApprovals(
  orgId: string,
  opts: { pauseBeforeFirst?: boolean } = {}
): Promise<number> {
  const queued = await db
    .select({ id: guardianApprovals.id })
    .from(guardianApprovals)
    .innerJoin(users, eq(guardianApprovals.userId, users.id))
    .where(
      and(
        eq(users.orgId, orgId),
        eq(users.role, "SELLER"),
        isNull(users.guardianConsentAt),
        isNull(users.deletedAt),
        isNull(users.scheduledDeletionAt),
        isNull(guardianApprovals.sentAt),
        isNull(guardianApprovals.decidedAt),
        isNull(guardianApprovals.supersededAt)
      )
    )
    .orderBy(asc(guardianApprovals.createdAt));
  let sent = 0;
  for (const [i, row] of queued.entries()) {
    if (i > 0 || opts.pauseBeforeFirst) await pauseBetweenSends();
    if (await sendGuardianApprovalRequest(row.id)) sent += 1;
  }
  return sent;
}

function linkStatus(
  row: typeof guardianApprovals.$inferSelect,
  now: Date
): GuardianLinkStatus {
  if (row.decision === "APPROVED") return "APPROVED";
  if (row.decision === "DECLINED") return "DECLINED";
  if (row.supersededAt) return "SUPERSEDED";
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return "PENDING";
}

const TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;

/** Rätt form på en länk; allt annat är okänt utan att databasen behöver frågas. */
export function isGuardianTokenShape(token: string): boolean {
  return TOKEN_RE.test(token);
}

/** En länk som aldrig mejlats finns inte för den som har den. */
async function findSentByToken(token: string) {
  if (!TOKEN_RE.test(token)) return null;
  const [row] = await db
    .select()
    .from(guardianApprovals)
    .where(
      and(
        eq(guardianApprovals.tokenHash, hashGuardianToken(token)),
        isNotNull(guardianApprovals.sentAt)
      )
    )
    .limit(1);
  return row ?? null;
}

export type GuardianApprovalView = {
  status: GuardianLinkStatus;
  sellerName: string;
  birthYear: number | null;
  teamName: string | null;
  associationName: string | null;
  guardianName: string;
  expiresAt: string | null;
};

/** Det vårdnadshavaren behöver se för att känna igen barnet. */
export async function guardianApprovalView(token: string): Promise<GuardianApprovalView | null> {
  const row = await findSentByToken(token);
  if (!row) return null;
  const ctx = await sellerContext(row.userId);
  if (!ctx || ctx.user.deletedAt) return null;
  let status = linkStatus(row, new Date());
  // En äldre länk efter att vårdnadshavaren redan svarat via en nyare: visa
  // svaret, inte "det finns en nyare länk".
  if (status === "SUPERSEDED") {
    if (ctx.user.guardianConsentAt) status = "APPROVED";
    else if (await guardianDeclined(row.userId)) status = "DECLINED";
  }
  // En länk som inte längre går att svara på kan ligga kvar hos fel
  // mottagare (en felskriven adress som barnet rättat). Den visar bara läget.
  if (status !== "PENDING") {
    return {
      status,
      sellerName: status === "APPROVED" ? ctx.sellerName.trim().split(/\s+/)[0] ?? "" : "",
      birthYear: null,
      teamName: null,
      associationName: null,
      guardianName: "",
      expiresAt: null,
    };
  }
  return {
    status,
    sellerName: ctx.sellerName,
    birthYear: ctx.user.birthYear,
    teamName: ctx.teamName,
    associationName: ctx.associationName,
    guardianName: row.guardianName,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
  };
}

export type GuardianDecisionResult =
  | { ok: true; status: "APPROVED" | "DECLINED"; userId: string; approvalId: string }
  | { ok: false; error: "notFound" }
  | { ok: false; error: "alreadyDecided"; status: "APPROVED" | "DECLINED" }
  | { ok: false; error: "expired" }
  | { ok: false; error: "superseded" };

function refusal(row: typeof guardianApprovals.$inferSelect, now: Date): GuardianDecisionResult {
  const status = linkStatus(row, now);
  if (status === "APPROVED" || status === "DECLINED") {
    return { ok: false, error: "alreadyDecided", status };
  }
  if (status === "SUPERSEDED") return { ok: false, error: "superseded" };
  if (status === "EXPIRED") return { ok: false, error: "expired" };
  return { ok: false, error: "notFound" };
}

/**
 * Vårdnadshavarens svar. Godkänt: samtycket sparas på användaren och butiken
 * öppnar. Nekat: säljarraderna stängs, kontot raderas vid nästa körning av
 * raderingsjobbet och användaren loggas ut. I båda fallen ersätts säljarens
 * andra öppna länkar, så att ett äldre mejl inte kan ändra svaret.
 */
export async function decideGuardianApproval(
  token: string,
  decision: "APPROVE" | "DECLINE",
  ip: string
): Promise<GuardianDecisionResult> {
  const found = await findSentByToken(token);
  if (!found) return { ok: false, error: "notFound" };
  if (linkStatus(found, new Date()) !== "PENDING") return refusal(found, new Date());

  const outcome = decision === "APPROVE" ? "APPROVED" : "DECLINED";
  const decided = await db.transaction(async (tx) => {
    // Låset på användaren gör att två länkar för samma barn inte kan
    // besvaras samtidigt med olika svar.
    const [user] = await tx
      .select({ id: users.id, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, found.userId))
      .for("update");
    if (!user || user.deletedAt) return null;

    const now = new Date();
    const [row] = await tx
      .update(guardianApprovals)
      .set({ decidedAt: now, decision: outcome, decidedIp: ip.slice(0, 45) })
      .where(
        and(
          eq(guardianApprovals.id, found.id),
          isNotNull(guardianApprovals.sentAt),
          isNull(guardianApprovals.decidedAt),
          isNull(guardianApprovals.supersededAt),
          gt(guardianApprovals.expiresAt, now)
        )
      )
      .returning({ id: guardianApprovals.id });
    if (!row) return null;

    await tx
      .update(guardianApprovals)
      .set({ supersededAt: now })
      .where(
        and(
          eq(guardianApprovals.userId, found.userId),
          ne(guardianApprovals.id, found.id),
          isNull(guardianApprovals.decidedAt),
          isNull(guardianApprovals.supersededAt)
        )
      );

    if (outcome === "APPROVED") {
      await tx
        .update(users)
        .set({
          guardianConsentAt: now,
          guardianConsentIp: ip.slice(0, 45),
          guardianConsentVersion: GUARDIAN_CONSENT_VERSION,
          updatedAt: now,
        })
        .where(and(eq(users.id, found.userId), isNull(users.guardianConsentAt)));
    } else {
      await tx
        .update(sellers)
        .set({ status: "INACTIVE", updatedAt: now })
        .where(eq(sellers.userId, found.userId));
      // Samma kolumner som när användaren själv begär radering, men utan
      // ångerfrist: raderingsjobbet tar kontot vid nästa körning.
      await tx
        .update(users)
        .set({ deletionRequestedAt: now, scheduledDeletionAt: now, updatedAt: now })
        .where(eq(users.id, found.userId));
    }
    return row;
  });

  if (!decided) {
    const [current] = await db
      .select()
      .from(guardianApprovals)
      .where(eq(guardianApprovals.id, found.id))
      .limit(1);
    return current ? refusal(current, new Date()) : { ok: false, error: "notFound" };
  }

  invalidateUserAuthSync(found.userId);
  if (outcome === "DECLINED") {
    try {
      await destroyUserSessions(found.userId);
    } catch (err) {
      log.warn({ err, userId: found.userId }, "failed to revoke sessions after guardian decline");
    }
  }
  return { ok: true, status: outcome, userId: found.userId, approvalId: found.id };
}

/** Har en vårdnadshavare nekat det här kontot? Då går raderingen inte att ångra. */
export async function guardianDeclined(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: guardianApprovals.id })
    .from(guardianApprovals)
    .where(and(eq(guardianApprovals.userId, userId), eq(guardianApprovals.decision, "DECLINED")))
    .limit(1);
  return Boolean(row);
}

export type SellerGuardianStatus = {
  status: GuardianApprovalState;
  guardianName: string | null;
  guardianEmailMasked: string | null;
  lastSentAt: string | null;
  /** Den senast mejlade länken har gått ut, så säljaren måste skicka en ny. */
  linkExpired: boolean;
  waitingForOrgApproval: boolean;
};

/** Säljarens egen vy av godkännandet. */
export async function sellerGuardianStatus(userId: string): Promise<SellerGuardianStatus | null> {
  const [user] = await db
    .select({
      role: users.role,
      orgId: users.orgId,
      guardianName: users.guardianName,
      guardianEmail: users.guardianEmail,
      guardianConsentAt: users.guardianConsentAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return null;
  const status = guardianApprovalState(user);
  if (status === "NOT_REQUIRED") {
    return {
      status,
      guardianName: null,
      guardianEmailMasked: null,
      lastSentAt: null,
      linkExpired: false,
      waitingForOrgApproval: false,
    };
  }
  const [latest] = await db
    .select({ sentAt: guardianApprovals.sentAt, expiresAt: guardianApprovals.expiresAt })
    .from(guardianApprovals)
    .where(and(eq(guardianApprovals.userId, userId), isNull(guardianApprovals.supersededAt)))
    .orderBy(desc(guardianApprovals.createdAt))
    .limit(1);
  return {
    status,
    guardianName: user.guardianName,
    guardianEmailMasked: maskEmail(user.guardianEmail),
    lastSentAt: latest?.sentAt ? latest.sentAt.toISOString() : null,
    linkExpired:
      status === "PENDING" &&
      Boolean(latest?.sentAt && latest.expiresAt && latest.expiresAt.getTime() <= Date.now()),
    waitingForOrgApproval:
      status === "PENDING" && !(await isOrgApprovedForPublicSales(user.orgId)),
  };
}

/** Är det här en annan adress än den vårdnadshavaren har nu? */
export async function isNewGuardianEmail(userId: string, email: string): Promise<boolean> {
  const [user] = await db
    .select({ guardianEmail: users.guardianEmail })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return Boolean(user) && user!.guardianEmail !== email;
}

export type ResendResult = { ok: true; sent: boolean } | { ok: false; error: "notPending" };

/**
 * Ny länk till vårdnadshavaren, eventuellt till ett rättat namn eller en
 * rättad adress. De öppna länkarna slutar gälla.
 */
export async function resendGuardianApproval(params: {
  userId: string;
  guardianName?: string;
  guardianEmail?: string;
  locale: UiLocale;
}): Promise<ResendResult> {
  const approvalId = await db.transaction(async (tx) => {
    const [user] = await tx
      .select({
        role: users.role,
        guardianName: users.guardianName,
        guardianEmail: users.guardianEmail,
        guardianConsentAt: users.guardianConsentAt,
        deletedAt: users.deletedAt,
        scheduledDeletionAt: users.scheduledDeletionAt,
      })
      .from(users)
      .where(eq(users.id, params.userId))
      .for("update");
    if (
      !user ||
      user.deletedAt ||
      user.scheduledDeletionAt ||
      !isGuardianApprovalPending(user)
    ) {
      return null;
    }
    const guardianName = params.guardianName ?? user.guardianName ?? "";
    const guardianEmail = params.guardianEmail ?? user.guardianEmail!;
    const now = new Date();
    await tx
      .update(guardianApprovals)
      .set({ supersededAt: now })
      .where(
        and(
          eq(guardianApprovals.userId, params.userId),
          isNull(guardianApprovals.decidedAt),
          isNull(guardianApprovals.supersededAt)
        )
      );
    if (guardianName !== user.guardianName || guardianEmail !== user.guardianEmail) {
      await tx
        .update(users)
        .set({ guardianName, guardianEmail, updatedAt: now })
        .where(eq(users.id, params.userId));
    }
    return createGuardianApprovalRequest(tx, {
      userId: params.userId,
      guardianName,
      guardianEmail,
    });
  });
  if (!approvalId) return { ok: false, error: "notPending" };
  return { ok: true, sent: await sendGuardianApprovalRequest(approvalId, params.locale) };
}
