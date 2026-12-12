import { redis } from "../redis";
import { childLogger } from "../logger";
import { captureException } from "../sentry";
import { getEmailSender, isRealEmailSend } from "../email";

const log = childLogger("alerts");

/**
 * Ett larm om en enskild händelse, till samma adress som driftkontrollen i
 * `alerts.ts` (`ALERT_EMAIL`).
 *
 * Driftkontrollen larmar om tillstånd som den själv mäter var femte minut.
 * Det här är för det som händer en gång och sedan är över: en betalning som
 * fick lagas, ett belopp som inte stämmer, ett jobb som föll. Den som
 * upptäcker händelsen anropar `sendOpsAlert` direkt.
 */
export interface OpsAlert {
  /** Samma nyckel larmar bara en gång inom `quietSeconds`. */
  key: string;
  severity: "critical" | "warning";
  title: string;
  /** En mening per rad, i klartext. Inga personuppgifter. */
  lines: string[];
  quietSeconds: number;
}

export type OpsAlertOutcome = "sent" | "suppressed" | "no-recipient" | "failed";

const KEY_PREFIX = "alert:sent:";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function claim(key: string, quietSeconds: number): Promise<boolean> {
  try {
    const set = await redis.set(`${KEY_PREFIX}${key}`, "1", "EX", quietSeconds, "NX");
    return set === "OK";
  } catch (err) {
    // Samma val som i alerts.ts: ett dubblerat larm är ett mindre problem
    // än ett uteblivet.
    log.warn({ err, key }, "kunde inte kontrollera larm-spärr; skickar ändå");
    return true;
  }
}

/** Släpper spärren, så att nästa förekomst larmar direkt. */
export async function clearOpsAlert(key: string): Promise<void> {
  try {
    await redis.del(`${KEY_PREFIX}${key}`);
  } catch {
    /* spärren löper ut av sig själv */
  }
}

function render(alert: OpsAlert): { subject: string; html: string; text: string } {
  const critical = alert.severity === "critical";
  const subject = `[Roots] ${critical ? "Kritiskt" : "Varning"}: ${alert.title}`;
  const html = `
    <div style="font-family: -apple-system, system-ui, sans-serif; max-width: 600px;">
      <h2 style="margin: 0 0 16px;">Roots — driftlarm</h2>
      <div style="border-left: 3px solid ${critical ? "#B42318" : "#B54708"}; padding: 8px 0 8px 12px; margin-bottom: 16px;">
        <p style="margin: 0 0 4px; font-weight: 600;">${escapeHtml(alert.title)}</p>
        ${alert.lines
          .map(
            (line) =>
              `<p style="margin: 0 0 4px; color: #475467; font-size: 14px;">${escapeHtml(line)}</p>`
          )
          .join("")}
      </div>
      <p style="color: #667085; font-size: 13px;">
        Skickat ${new Date().toISOString()}.
      </p>
    </div>`;
  return { subject, html, text: [alert.title, ...alert.lines].join("\n") };
}

/**
 * Skickar larmet till `ALERT_EMAIL` och Sentry. Kastar aldrig: ett larm som
 * inte går att skicka får inte fälla det som larmet handlar om.
 */
export async function sendOpsAlert(alert: OpsAlert): Promise<OpsAlertOutcome> {
  try {
    if (!(await claim(alert.key, alert.quietSeconds))) return "suppressed";

    captureException(new Error(`[alert] ${alert.title}`), {
      tags: { source: "ops-alert", severity: alert.severity },
      extra: { key: alert.key, lines: alert.lines },
    });

    const recipient = process.env.ALERT_EMAIL?.trim();
    if (!recipient) {
      log.error(
        { key: alert.key, title: alert.title, lines: alert.lines },
        "ALERT_EMAIL saknas — larmet loggas men skickas inte"
      );
      return "no-recipient";
    }

    const result = await getEmailSender().sendEmail({ to: recipient, ...render(alert) });
    if (result?.success && !isRealEmailSend(result)) {
      // Mejlpausen svarar "skickat" utan att något lämnar huset. Spärren
      // släpps, så att larmet går nästa gång händelsen upptäcks efter att
      // pausen lyfts.
      await clearOpsAlert(alert.key);
      log.error(
        { key: alert.key, title: alert.title, lines: alert.lines },
        "larmet skickades inte: mejlen är pausade"
      );
      return "failed";
    }
    if (!isRealEmailSend(result)) {
      throw new Error(result?.error || "Email provider returned success=false");
    }
    log.warn({ key: alert.key, title: alert.title, lines: alert.lines }, "larm skickat");
    return "sent";
  } catch (err) {
    // Spärren släpps så att samma händelse kan larma vid nästa tillfälle.
    await clearOpsAlert(alert.key);
    log.error(
      { err, key: alert.key, title: alert.title, lines: alert.lines },
      "kunde inte skicka larm-mejl"
    );
    return "failed";
  }
}
