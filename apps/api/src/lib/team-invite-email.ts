import { and, eq, isNull } from "drizzle-orm";
import { resolveCanonicalSiteUrl } from "@roots/contracts";
import { db } from "@roots/db";
import { campaigns, organizations, teamInvites, users } from "@roots/db/schema";
import { getEmailSender, isRealEmailSend } from "./email";
import { teamLeaderInviteEmail, withLocalePath } from "./email/templates";
import { childLogger } from "./logger";
import { mailLocale } from "./mail-locale";
import {
  localizeDemoCampaignName,
  localizeDemoOrgName,
  localizeDemoTeamName,
} from "./demo-i18n";
import type { UiLocale } from "./ui-locale";

const log = childLogger("team-invite-email");

/** Resend tar emot ungefär två mejl i sekunden; utskick i följd väntar mellan. */
export const INVITE_SEND_GAP_MS = 500;

export function pauseBetweenSends(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, INVITE_SEND_GAP_MS));
}

/**
 * Mejlar lagledarens inbjudan första gången. Inbjudan markeras som skickad
 * innan mejlet går, så att två samtidiga anrop inte mejlar samma person två
 * gånger; misslyckas utskicket tas markeringen bort igen. Ett mejlfel stoppar
 * aldrig inbjudan: länken går fortfarande att dela för hand.
 * Returnerar true bara när mejlet faktiskt skickades.
 *
 * Lagledaren har inget konto än. Mejlet och länken följer sidan som den som
 * bjuder in skickar från (`causedBy`). Skickas inbjudan senare, när Roots
 * godkänt föreningen, gäller språket på inbjudarens konto.
 */
export async function sendTeamLeaderInvite(params: {
  inviteId: string;
  inviterUserId: string | null | undefined;
  causedBy?: UiLocale;
}): Promise<boolean> {
  const { inviteId, inviterUserId, causedBy } = params;
  try {
    const [invite] = await db
      .update(teamInvites)
      .set({ emailSentAt: new Date() })
      .where(and(eq(teamInvites.id, inviteId), isNull(teamInvites.emailSentAt)))
      .returning();
    if (!invite) return false;
    if (!invite.invitedEmail) {
      await releaseClaim(inviteId);
      return false;
    }

    const [campaign] = await db
      .select({ name: campaigns.name, slug: campaigns.slug })
      .from(campaigns)
      .where(eq(campaigns.id, invite.campaignId))
      .limit(1);
    const [org] = await db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, invite.orgId))
      .limit(1);
    const inviterId = inviterUserId ?? invite.createdByUserId;
    const [inviter] = inviterId
      ? await db
          .select({ contactName: users.contactName, email: users.email, locale: users.locale })
          .from(users)
          .where(eq(users.id, inviterId))
          .limit(1)
      : [];
    const locale = mailLocale(causedBy, inviter?.locale);

    const inviterName =
      inviter?.contactName ||
      inviter?.email?.split("@")[0] ||
      (locale === "en" ? "Club admin" : "Föreningsadmin");
    const inviteUrl = `${resolveCanonicalSiteUrl()}${withLocalePath(
      `/registrera/lagansvarig/${invite.token}`,
      locale
    )}`;

    const result = await getEmailSender().sendEmail({
      to: invite.invitedEmail,
      ...teamLeaderInviteEmail({
        inviterName,
        orgName: localizeDemoOrgName(
          locale,
          org?.name ?? (locale === "en" ? "the club" : "föreningen")
        ),
        campaignName: localizeDemoCampaignName(
          locale,
          campaign?.name ?? (locale === "en" ? "the campaign" : "kampanjen"),
          campaign?.slug
        ),
        teamName: localizeDemoTeamName(locale, invite.teamName),
        inviteUrl,
        expiresAt: invite.expiresAt,
        locale,
      }),
    });
    const sent = isRealEmailSend(result);
    if (!sent) {
      log.warn({ inviteId, error: result?.error }, "team-leader invite email not sent");
      await releaseClaim(inviteId);
    }
    return sent;
  } catch (err) {
    log.warn({ err, inviteId }, "team-leader invite email failed");
    await releaseClaim(inviteId).catch(() => {});
    return false;
  }
}

async function releaseClaim(inviteId: string): Promise<void> {
  await db
    .update(teamInvites)
    .set({ emailSentAt: null })
    .where(eq(teamInvites.id, inviteId));
}
