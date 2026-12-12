-- Föreningens bankuppgifter för utbetalning och avvisning i granskningen.
-- Bara nya tabeller: ingen befintlig tabell får nya kolumner, så inget
-- `select()` i en äldre version av koden påverkas och inga rader skrivs om.
-- Egen tabell för bankuppgifterna så att de inte följer med i varje
-- `select()` på `organizations`.
CREATE TABLE IF NOT EXISTS "organization_payout_details" (
  "org_id" uuid PRIMARY KEY NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "method" varchar(16) NOT NULL,
  "account_number" varchar(32) NOT NULL,
  "clearing_number" varchar(8),
  "account_holder" varchar(255) NOT NULL,
  "created_by_user_id" uuid,
  "updated_by_user_id" uuid,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- En rad per förening som avvisats i granskningen. Raden tas bort när
-- föreningen godkänns eller skickar in nya uppgifter; historiken finns i
-- audit-loggen.
CREATE TABLE IF NOT EXISTS "organization_review_rejections" (
  "org_id" uuid PRIMARY KEY NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "reason" text NOT NULL,
  "rejected_by_user_id" uuid,
  "rejected_at" timestamp DEFAULT now() NOT NULL
);
