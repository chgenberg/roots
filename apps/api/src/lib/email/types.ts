export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Annan avsändare än standardadressen, t.ex. "Niclas Corse <niclas@roots.nu>". */
  from?: string;
  replyTo?: string;
  /**
   * Samma nyckel ger högst ett mejl per dygn hos Resend. Behövs där ett
   * misslyckat utskick försöks igen: ett svar som dröjde för länge kan höra
   * till ett mejl som ändå gick iväg.
   */
  idempotencyKey?: string;
}

// Scout fix 2026-05-26 (Integration CRIT-email): expose `error` så
// callers kan särskilja success-utan-id (mock) från provider-failures
// (Resend 4xx/5xx) och rollback:a side-effects som sent-at-claims.
export interface SendEmailResult {
  success: boolean;
  id?: string;
  error?: string;
  /** Mock-provider — inget mejl lämnade huset. */
  mocked?: boolean;
}

export interface EmailSender {
  sendEmail(message: EmailMessage): Promise<SendEmailResult>;
}
