/**
 * Personliga adminkonton. Bara för INTERNAL_ADMIN med eget lösenord (och
 * tvåfaktor när MFA_REQUIRED_ROLES kräver det), aldrig demokonton.
 *
 *   GET  /v1/admin/accounts               lista med status
 *   POST /v1/admin/accounts/invite        bjud in { email, name }
 *   POST /v1/admin/accounts/:id/invite    ny länk till inbjuden, eller slå på ett avstängt konto igen
 *   POST /v1/admin/accounts/:id/disable   stäng av
 *
 * Den inbjudna väljer lösenord via engångslänken (samma inlösen som "glömt
 * lösenord"). Tvåfaktor är frivilligt; när MFA_REQUIRED_ROLES kräver det
 * stänger mfa-required allt utom registreringen tills det är påslaget.
 */

import { Hono } from "hono";
import type { Context } from "hono";
import { eq } from "drizzle-orm";
import { db } from "@roots/db";
import { users } from "@roots/db/schema";
import {
  ADMIN_INVITE_TTL_S,
  AdminAccountError,
  createInternalAdminInvite,
  disableInternalAdmin,
  isActiveInternalAdmin,
  listInternalAdmins,
  reissueInternalAdminInvite,
  type AdminAccount,
  type AdminAccountErrorCode,
  type AdminInvite,
} from "../lib/admin-accounts";
import { auditLog, requestContext } from "../lib/audit";
import { getEmailSender, isRealEmailSend } from "../lib/email";
import { adminInviteEmail } from "../lib/email/templates";
import { requireSession } from "../lib/http-session";
import { childLogger } from "../lib/logger";
import { mfaRequiredForRole } from "../lib/mfa";
import { checkRateLimit } from "../lib/rate-limit";
import { destroyUserSessions, invalidateUserAuthSync } from "../lib/session";
import { resolveUiLocale, uiError, type ErrorKey, type UiLocale } from "../lib/ui-locale";

const log = childLogger("admin-accounts");

export const adminAccounts = new Hono();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVITES_PER_HOUR = 20;

type Guard =
  | { ok: true; actorId: string; actorName: string }
  | { ok: false; status: 401 | 403; body: Record<string, unknown> };

async function requireAdminManager(c: Context): Promise<Guard> {
  const locale = resolveUiLocale(c);
  const session = await requireSession(c);
  if (!session) {
    return { ok: false, status: 401, body: { error: uiError(locale, "notLoggedIn") } };
  }
  if (session.role !== "INTERNAL_ADMIN") {
    return { ok: false, status: 403, body: { error: uiError(locale, "permissionDenied") } };
  }
  // Läser flaggorna direkt och inte via isDemoSession: inspelningsluckan för
  // demofilmer (ROOTS_ALLOW_DEMO_WRITES) ska aldrig gälla adminkonton.
  if (session.demoProfile || session.isDemoAccount) {
    return { ok: false, status: 403, body: { error: uiError(locale, "demoCannotManageAdmins") } };
  }
  // Egen kontroll mot databasen, utöver mfa-required: den som bjuder in en
  // admin ska själv ha ett aktivt personligt konto (med tvåfaktor när
  // MFA_REQUIRED_ROLES kräver det).
  if (!(await isActiveInternalAdmin(session.userId))) {
    if (!mfaRequiredForRole("INTERNAL_ADMIN")) {
      return {
        ok: false,
        status: 403,
        body: { error: uiError(locale, "adminAccountsNeedOwnAccount") },
      };
    }
    return {
      ok: false,
      status: 403,
      body: { error: uiError(locale, "adminAccountsNeedMfa"), mfaEnrollmentRequired: true },
    };
  }
  const [actor] = await db
    .select({ contactName: users.contactName })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  return { ok: true, actorId: session.userId, actorName: actor?.contactName?.trim() || "Roots" };
}

const ERROR_RESPONSES: Record<AdminAccountErrorCode, { status: 400 | 403 | 404 | 409; key: ErrorKey }> = {
  invalid_email: { status: 400, key: "enterValidEmail" },
  invalid_name: { status: 400, key: "adminInviteNameRequired" },
  email_not_allowed: { status: 400, key: "adminInviteEmailNotAllowed" },
  account_exists: { status: 409, key: "adminAccountExists" },
  not_found: { status: 404, key: "adminAccountNotFound" },
  already_active: { status: 409, key: "adminAccountAlreadyActive" },
  account_disabled: { status: 409, key: "adminAccountNotFound" },
  demo_account: { status: 403, key: "adminCannotDisableDemo" },
  cannot_disable_self: { status: 400, key: "adminCannotDisableSelf" },
  last_admin: { status: 409, key: "adminCannotDisableLast" },
  actor_not_active: { status: 403, key: "adminAccountsNeedMfa" },
  deletion_pending: { status: 409, key: "adminAccountDeletionPending" },
};

function errorResponse(c: Context, err: unknown, locale: UiLocale, fallback: ErrorKey) {
  if (err instanceof AdminAccountError) {
    const mapped = ERROR_RESPONSES[err.code];
    return c.json({ error: uiError(locale, mapped.key), code: err.code }, mapped.status);
  }
  log.error({ err }, "admin account request failed");
  return c.json({ error: uiError(locale, fallback) }, 500);
}

function publicAccount(account: AdminAccount, actorId: string) {
  return { ...account, isSelf: account.id === actorId };
}

/** Mejlar inbjudan. Returnerar true bara när ett riktigt mejl gick iväg. */
async function deliverInvite(params: {
  invite: AdminInvite;
  inviterName: string;
  locale: UiLocale;
}): Promise<boolean> {
  const { invite, inviterName, locale } = params;
  try {
    const result = await getEmailSender().sendEmail({
      to: invite.account.email,
      ...adminInviteEmail({
        name: invite.account.name,
        inviterName,
        inviteUrl: invite.inviteUrl,
        expiresAt: invite.expiresAt,
        locale,
      }),
    });
    const sent = isRealEmailSend(result);
    if (!sent) {
      log.warn({ userId: invite.account.id, error: result?.error }, "admin invite email not sent");
    }
    return sent;
  } catch (err) {
    log.warn({ err, userId: invite.account.id }, "admin invite email failed");
    return false;
  }
}

async function inviteLimitReached(actorId: string): Promise<boolean> {
  const rl = await checkRateLimit(`admin-invite:${actorId}`, INVITES_PER_HOUR, 60 * 60);
  return !rl.allowed;
}

adminAccounts.get("/accounts", async (c) => {
  const guard = await requireAdminManager(c);
  if (!guard.ok) return c.json(guard.body, guard.status);
  try {
    const accounts = await listInternalAdmins();
    return c.json({
      accounts: accounts.map((a) => publicAccount(a, guard.actorId)),
      inviteTtlHours: ADMIN_INVITE_TTL_S / 3600,
    });
  } catch (err) {
    return errorResponse(c, err, resolveUiLocale(c), "adminAccountsCouldNotLoad");
  }
});

adminAccounts.post("/accounts/invite", async (c) => {
  const guard = await requireAdminManager(c);
  if (!guard.ok) return c.json(guard.body, guard.status);

  let body: { email?: unknown; name?: unknown; locale?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(resolveUiLocale(c), "invalidJson") }, 400);
  }
  const locale = resolveUiLocale(c, body?.locale);

  if (await inviteLimitReached(guard.actorId)) {
    return c.json({ error: uiError(locale, "rateLimitedShort") }, 429);
  }

  let invite: AdminInvite;
  try {
    invite = await createInternalAdminInvite({
      email: typeof body?.email === "string" ? body.email : "",
      name: typeof body?.name === "string" ? body.name : "",
      ttlSeconds: ADMIN_INVITE_TTL_S,
      locale,
    });
  } catch (err) {
    return errorResponse(c, err, locale, "couldNotSave");
  }

  const emailSent = await deliverInvite({ invite, inviterName: guard.actorName, locale });
  void auditLog({
    userId: guard.actorId,
    action: "admin.account.invited",
    entityType: "user",
    entityId: invite.account.id,
    meta: {
      ...requestContext((n) => c.req.header(n)),
      email: invite.account.email,
      emailSent,
      expiresAt: invite.expiresAt.toISOString(),
    },
  });

  // Gick mejlet inte iväg får den som bjöd in länken, så att den kan lämnas
  // över för hand. Kontot är nytt och har aldrig använts av någon.
  return c.json(
    {
      ok: true,
      account: publicAccount(invite.account, guard.actorId),
      emailSent,
      ...(emailSent ? {} : { inviteUrl: invite.inviteUrl }),
    },
    201
  );
});

adminAccounts.post("/accounts/:id/invite", async (c) => {
  const guard = await requireAdminManager(c);
  if (!guard.ok) return c.json(guard.body, guard.status);

  const body = (await c.req.json().catch(() => ({}))) as { locale?: unknown } | null;
  const locale = resolveUiLocale(c, body?.locale);
  const targetId = c.req.param("id");
  if (!UUID_RE.test(targetId)) {
    return c.json({ error: uiError(locale, "adminAccountNotFound") }, 404);
  }

  if (await inviteLimitReached(guard.actorId)) {
    return c.json({ error: uiError(locale, "rateLimitedShort") }, 429);
  }

  let invite: Awaited<ReturnType<typeof reissueInternalAdminInvite>>;
  try {
    invite = await reissueInternalAdminInvite({
      userId: targetId,
      ttlSeconds: ADMIN_INVITE_TTL_S,
      reviveDisabled: true,
      locale,
    });
  } catch (err) {
    return errorResponse(c, err, locale, "couldNotSave");
  }
  if (invite.revived) {
    // Ett konto som slås på igen börjar om: inga gamla sessioner följer med.
    invalidateUserAuthSync(targetId);
    try {
      await destroyUserSessions(targetId);
    } catch (err) {
      log.warn({ err, userId: targetId }, "could not revoke sessions for re-enabled admin account");
    }
  }

  const emailSent = await deliverInvite({ invite, inviterName: guard.actorName, locale });
  void auditLog({
    userId: guard.actorId,
    action: invite.revived ? "admin.account.reenabled" : "admin.account.invite_resent",
    entityType: "user",
    entityId: targetId,
    meta: {
      ...requestContext((n) => c.req.header(n)),
      email: invite.account.email,
      emailSent,
      expiresAt: invite.expiresAt.toISOString(),
    },
  });

  // Länken lämnas aldrig ut här, till skillnad från vid första inbjudan. Den
  // som bjuder in ska inte kunna ta över ett konto som en kollega redan har
  // använt genom att stänga av det och slå på det igen.
  return c.json({
    ok: true,
    account: publicAccount(invite.account, guard.actorId),
    emailSent,
  });
});

adminAccounts.post("/accounts/:id/disable", async (c) => {
  const guard = await requireAdminManager(c);
  if (!guard.ok) return c.json(guard.body, guard.status);

  const body = (await c.req.json().catch(() => ({}))) as { locale?: unknown } | null;
  const locale = resolveUiLocale(c, body?.locale);
  const targetId = c.req.param("id");
  if (!UUID_RE.test(targetId)) {
    return c.json({ error: uiError(locale, "adminAccountNotFound") }, 404);
  }

  let result: Awaited<ReturnType<typeof disableInternalAdmin>>;
  try {
    result = await disableInternalAdmin({ actorId: guard.actorId, targetId });
  } catch (err) {
    return errorResponse(c, err, locale, "couldNotSave");
  }

  // Spärren ligger redan i databasen. Sessionerna tas bort direkt så att
  // kontot inte lever kvar tills nästa avstämning mot databasen.
  invalidateUserAuthSync(targetId);
  let revokedSessions = 0;
  try {
    revokedSessions = await destroyUserSessions(targetId);
  } catch (err) {
    log.warn({ err, userId: targetId }, "could not revoke sessions for disabled admin account");
  }

  if (!result.alreadyDisabled) {
    void auditLog({
      userId: guard.actorId,
      action: "admin.account.disabled",
      entityType: "user",
      entityId: targetId,
      meta: {
        ...requestContext((n) => c.req.header(n)),
        email: result.account.email,
        revokedSessions,
      },
    });
  }

  return c.json({ ok: true, account: publicAccount(result.account, guard.actorId) });
});
