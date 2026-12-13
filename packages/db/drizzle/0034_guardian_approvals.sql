-- Vårdnadshavarens godkännande av en säljare under 18 år. Vårdnadshavaren
-- får en länk i ett mejl och godkänner eller nekar. Bara en ny tabell, så en
-- äldre version av koden kan köra mot samma databas.
--
-- Länken sparas aldrig, bara dess sha256. `sent_at` är tom så länge mejlet
-- inte har gått, till exempel medan föreningen väntar på Roots granskning.
-- En ny begäran för samma säljare ersätter de öppna (`superseded_at`).
CREATE TABLE IF NOT EXISTS "guardian_approvals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "guardian_name" varchar(255) NOT NULL,
  "guardian_email" varchar(255) NOT NULL,
  "token_hash" varchar(64) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "sent_at" timestamp,
  "expires_at" timestamp,
  "decided_at" timestamp,
  "decision" varchar(16),
  "decided_ip" varchar(45),
  "superseded_at" timestamp,
  CONSTRAINT "guardian_approvals_token_hash_unique" UNIQUE ("token_hash")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "guardian_approvals_user_id_idx" ON "guardian_approvals" ("user_id");
