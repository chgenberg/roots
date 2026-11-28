-- När lagledarens inbjudan mejlades. En förening kan lägga upp lag innan
-- Roots har godkänt den, men inbjudningarna skickas först vid godkännandet.
-- Bara ett tillägg, så en äldre version av koden kan köra mot samma databas.
ALTER TABLE "team_invites" ADD COLUMN IF NOT EXISTS "email_sent_at" timestamp;
--> statement-breakpoint
-- Befintliga inbjudningar med adress mejlades när de skapades.
UPDATE "team_invites" SET "email_sent_at" = "created_at"
WHERE "invited_email" IS NOT NULL AND "email_sent_at" IS NULL;
