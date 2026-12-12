import { resolveCanonicalSiteUrl } from "@roots/contracts";
import { getEmailSender } from "./email";
import { associationResubmittedNoticeEmail } from "./email/templates";
import { childLogger } from "./logger";

const log = childLogger("org-review");

/**
 * Besked till Roots när en avvisad förening har rättat sina uppgifter och
 * ligger i granskningen igen. Går till samma adress som beskedet om en ny
 * förening (ALERT_EMAIL) och stoppar aldrig det föreningen gjorde.
 */
export function notifyOrgResubmitted(org: { id: string; name: string }): void {
  void (async () => {
    try {
      const recipient = process.env.ALERT_EMAIL?.trim();
      if (!recipient) {
        log.warn({ orgId: org.id }, "ALERT_EMAIL saknas, inget besked om ny granskning skickades");
        return;
      }
      const result = await getEmailSender().sendEmail({
        to: recipient,
        ...associationResubmittedNoticeEmail({
          orgName: org.name,
          reviewUrl: `${resolveCanonicalSiteUrl()}/portal/granskning#org-${org.id}`,
        }),
      });
      if (!result.success) {
        log.error({ orgId: org.id, error: result.error }, "Besked om ny granskning kunde inte skickas");
      }
    } catch (err) {
      log.error({ err, orgId: org.id }, "Besked om ny granskning kunde inte skickas");
    }
  })();
}
