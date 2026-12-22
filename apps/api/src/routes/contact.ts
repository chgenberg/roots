import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db } from "@roots/db";
import { contactMessages } from "@roots/db/schema";
import { getEmailSender } from "../lib/email";
import { checkRateLimit } from "../lib/rate-limit";
import { getClientIp, ipRateKey } from "../lib/client-ip";
import { childLogger } from "../lib/logger";
import { resolveUiLocale, uiError } from "../lib/ui-locale";
import { isValidEmail } from "@roots/contracts";

const log = childLogger("contact");

export const contact = new Hono();

// P3.24 (audit 2026-05-26): tidigare interpolerades användarens
// fritext rakt in i HTML-mailet till staffen — submittern kunde
// injecta <script>/<a>/etc i operations-inbox.
function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

contact.post("/", async (c) => {
  let body: {
    name: string;
    email: string;
    subject: string;
    message: string;
    locale?: string;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: uiError(resolveUiLocale(c), "invalidFormat") }, 400);
  }

  const locale = resolveUiLocale(c, body.locale);
  const { name, email, subject, message } = body;
  if (
    [name, email, subject, message].some((v) => typeof v !== "string" || !v.trim())
  ) {
    return c.json({ error: uiError(locale, "allFieldsRequired") }, 400);
  }

  if (
    name.length > 200 ||
    email.length > 254 ||
    subject.length > 300 ||
    message.length > 5000
  ) {
    return c.json({ error: uiError(locale, "fieldTooLong") }, 400);
  }

  if (!isValidEmail(email)) {
    return c.json({ error: uiError(locale, "invalidEmail") }, 400);
  }

  const ip = ipRateKey(getClientIp(c));
  const rateCheck = await checkRateLimit(`contact:${ip}`, 5, 3600);
  if (!rateCheck.allowed) {
    return c.json({ error: uiError(locale, "rateLimited") }, 429);
  }

  let savedId: string | null = null;
  try {
    const [row] = await db
      .insert(contactMessages)
      .values({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
        locale,
      })
      .returning({ id: contactMessages.id });
    savedId = row?.id ?? null;
  } catch (err) {
    log.error({ err }, "Failed to save contact message");
  }

  const emailPaused =
    process.env.FEATURE_EMAIL_DISABLED?.trim().toLowerCase() === "true";
  if (emailPaused && savedId) return c.json({ ok: true });

  try {
    const sender = getEmailSender();
    const recipientEmail = process.env.CONTACT_FORM_EMAIL || "hej@roots.nu";

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeSubject = escapeHtml(subject);
    const safeMessage = escapeHtml(message).replace(/\n/g, "<br />");
    // Ämnesraden är ren text, inte HTML, och får inte innehålla radbrytningar.
    const plainSubject = subject.replace(/\s+/g, " ").trim();
    const en = locale === "en";
    const result = await sender.sendEmail({
      to: recipientEmail,
      replyTo: email.trim(),
      subject: en
        ? `Contact form: ${plainSubject}`
        : `Kontaktformulär: ${plainSubject}`,
      html: en
        ? `
        <h2>New message via the contact form</h2>
        <p><strong>Name:</strong> ${safeName}</p>
        <p><strong>Email:</strong> ${safeEmail}</p>
        <p><strong>Subject:</strong> ${safeSubject}</p>
        <hr />
        <p>${safeMessage}</p>
      `
        : `
        <h2>Nytt meddelande via kontaktformuläret</h2>
        <p><strong>Namn:</strong> ${safeName}</p>
        <p><strong>E-post:</strong> ${safeEmail}</p>
        <p><strong>Ämne:</strong> ${safeSubject}</p>
        <hr />
        <p>${safeMessage}</p>
      `,
      text: en
        ? `Name: ${name}\nEmail: ${email}\nSubject: ${subject}\n\n${message}`
        : `Namn: ${name}\nE-post: ${email}\nÄmne: ${subject}\n\n${message}`,
    });

    if (!result.success) {
      log.warn("Contact form email rejected by provider");
      if (savedId) return c.json({ ok: true });
      return c.json(
        { error: uiError(locale, "contactSendFailed") },
        502
      );
    }

    if (savedId) {
      await db
        .update(contactMessages)
        .set({ emailed: true })
        .where(eq(contactMessages.id, savedId))
        .catch((err) => log.warn({ err }, "Failed to flag contact message as emailed"));
    }
    return c.json({ ok: true });
  } catch (err) {
    log.error({ err }, "Failed to send contact email");
    if (savedId) return c.json({ ok: true });
    return c.json(
      { error: uiError(locale, "contactSendFailedRetry") },
      500
    );
  }
});
