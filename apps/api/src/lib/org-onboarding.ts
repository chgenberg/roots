import { and, eq, gt, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { resolveCanonicalSiteUrl, localePath } from "@roots/contracts";
import { db } from "@roots/db";
import { campaigns, organizations, teamInvites, teams, users } from "@roots/db/schema";
import { getEmailSender, isRealEmailSend } from "./email";
import { associationApprovedEmail } from "./email/templates";
import { childLogger } from "./logger";
import { mailLocale } from "./mail-locale";
import { pauseBetweenSends, sendTeamLeaderInvite } from "./team-invite-email";
import { releaseDeferredGuardianApprovals } from "./guardian-approval";
import { emails } from "../i18n/texts/emails";

const log = childLogger("org-onboarding");

const INVITE_VALID_MS = 14 * 24 * 60 * 60 * 1000;

export type OrgApprovalEffects = {
  campaignsActivated: number;
  invitesSent: number;
  /** Inbjudningar som skulle ha mejlats nu men inte gick iväg. */
  invitesFailed: number;
  /** Mejl till vårdnadshavare för säljare under 18 som gick med före godkännandet. */
  guardianRequestsSent: number;
  adminsNotified: number;
  /** Föreningens administratörer som skulle ha fått beskedet men inte fick det. */
  adminsNotNotified: number;
};

/**
 * Det som ska hända när Roots godkänner en förening: kampanjen som lagts
 * upp i väntan aktiveras, lagledarnas inbjudningar mejlas och vårdnadshavare
 * till säljare under 18 får sin fråga om godkännande. Det är säkert
 * att köra flera gånger, så ett nytt godkännande släpper det som fastnat.
 * Föreningen får besked bara vid första godkännandet.
 */
export async function onOrgApproved(
  orgId: string,
  opts: { notifyAssociation: boolean }
): Promise<OrgApprovalEffects> {
  const effects: OrgApprovalEffects = {
    campaignsActivated: 0,
    invitesSent: 0,
    invitesFailed: 0,
    guardianRequestsSent: 0,
    adminsNotified: 0,
    adminsNotNotified: 0,
  };

  const activated = await db
    .update(campaigns)
    .set({ status: "ACTIVE", updatedAt: new Date() })
    .where(and(eq(campaigns.orgId, orgId), eq(campaigns.status, "DRAFT")))
    .returning({ id: campaigns.id });
  effects.campaignsActivated = activated.length;

  // Giltighetstiden räknas från när mejlet går, inte från när föreningen
  // lade upp laget. Det gäller även inbjudningar som hann gå ut medan
  // föreningen väntade på granskningen: de har aldrig mejlats, och
  // föreningen har gjort det den skulle.
  const now = new Date();
  const unsent = await db
    .select({
      id: teamInvites.id,
      expiresAt: teamInvites.expiresAt,
      invitedEmail: teamInvites.invitedEmail,
      createdAt: teamInvites.createdAt,
    })
    .from(teamInvites)
    .where(
      and(
        eq(teamInvites.orgId, orgId),
        isNull(teamInvites.usedAt),
        isNull(teamInvites.emailSentAt),
        isNotNull(teamInvites.invitedEmail)
      )
    );
  // En utgången inbjudan väcks inte om samma lagledare redan har en öppen,
  // annars får hen två mejl. Av flera utgångna till samma adress väcks den
  // senaste.
  const openEmails = new Set(
    (
      await db
        .select({ invitedEmail: teamInvites.invitedEmail })
        .from(teamInvites)
        .where(
          and(
            eq(teamInvites.orgId, orgId),
            isNull(teamInvites.usedAt),
            isNotNull(teamInvites.invitedEmail),
            gt(teamInvites.expiresAt, now)
          )
        )
    ).map((r) => r.invitedEmail!.toLowerCase())
  );
  const queued = unsent.filter((q) => q.expiresAt > now);
  const expired = unsent
    .filter((q) => q.expiresAt <= now)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  for (const invite of expired) {
    const key = invite.invitedEmail!.toLowerCase();
    if (openEmails.has(key)) continue;
    openEmails.add(key);
    queued.push(invite);
  }
  const freshExpiry = new Date(Date.now() + INVITE_VALID_MS);
  const toExtend = queued.filter((q) => q.expiresAt < freshExpiry).map((q) => q.id);
  if (toExtend.length > 0) {
    await db
      .update(teamInvites)
      .set({ expiresAt: freshExpiry })
      .where(inArray(teamInvites.id, toExtend));
  }
  for (const [i, invite] of queued.entries()) {
    if (i > 0) await pauseBetweenSends();
    if (await sendTeamLeaderInvite({ inviteId: invite.id, inviterUserId: null })) {
      effects.invitesSent += 1;
    }
  }
  if (effects.invitesSent < queued.length) {
    // Läses ur databasen: ett godkännande som körs samtidigt kan ha mejlat dem.
    const stillUnsent = await db
      .select({ id: teamInvites.id })
      .from(teamInvites)
      .where(
        and(
          inArray(
            teamInvites.id,
            queued.map((q) => q.id)
          ),
          isNull(teamInvites.usedAt),
          isNull(teamInvites.emailSentAt)
        )
      );
    effects.invitesFailed = stillUnsent.length;
  }

  effects.guardianRequestsSent = await releaseDeferredGuardianApprovals(orgId, {
    pauseBeforeFirst: effects.invitesSent > 0,
  });

  if (!opts.notifyAssociation) {
    log.info({ orgId, ...effects }, "organisation approval re-run: released pending items");
    return effects;
  }

  try {
    // Räknas ned när mejlen går, så att ett fel på vägen inte ser ut som att
    // föreningen fått sitt besked.
    effects.adminsNotNotified = 1;
    const [org] = await db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    const admins = await db
      .select({ email: users.email, contactName: users.contactName, locale: users.locale })
      .from(users)
      .where(
        and(
          eq(users.orgId, orgId),
          eq(users.role, "ASSOCIATION_ADMIN"),
          isNull(users.deletedAt)
        )
      );
    effects.adminsNotNotified = admins.length;
    // Läget efter utskicken, så att mejlet säger rätt nästa steg.
    const [[teamRow], [unsentRow]] = await Promise.all([
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(teams)
        .where(eq(teams.orgId, orgId)),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(teamInvites)
        .where(
          and(
            eq(teamInvites.orgId, orgId),
            isNull(teamInvites.usedAt),
            isNull(teamInvites.emailSentAt),
            gt(teamInvites.expiresAt, new Date())
          )
        ),
    ]);
    for (const [i, admin] of admins.entries()) {
      if (i > 0 || effects.invitesSent > 0 || effects.guardianRequestsSent > 0) {
        await pauseBetweenSends();
      }
      const locale = mailLocale(admin.locale);
      const result = await getEmailSender().sendEmail({
        to: admin.email,
        ...associationApprovedEmail({
          contactName: admin.contactName,
          orgName: org?.name ?? emails.fallback[locale].approvedClub,
          dashboardUrl: `${resolveCanonicalSiteUrl()}${localePath("/forening", locale)}`,
          invitesSent: effects.invitesSent,
          campaignActivated: effects.campaignsActivated > 0,
          teamCount: Number(teamRow?.n ?? 0),
          unsentInvites: Number(unsentRow?.n ?? 0),
          locale,
        }),
      });
      if (isRealEmailSend(result)) {
        effects.adminsNotified += 1;
        effects.adminsNotNotified -= 1;
      }
    }
  } catch (err) {
    log.warn({ err, orgId }, "approval notice to association failed");
  }

  log.info({ orgId, ...effects }, "organisation approved: onboarding effects");
  return effects;
}
