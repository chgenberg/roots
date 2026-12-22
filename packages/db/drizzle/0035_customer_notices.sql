-- Mejl till köparen vid återbetalning och när varan skickats, och till en
-- säljare under 18 år när butiken öppnat. Tidpunkten gör att varje mejl går
-- högst en gång. Bara tillägg: kolumnerna är nullable, så en äldre version av
-- koden kan köra mot samma databas.
ALTER TABLE "customer_orders" ADD COLUMN IF NOT EXISTS "locale" varchar(5);
--> statement-breakpoint
ALTER TABLE "customer_orders" ADD COLUMN IF NOT EXISTS "shipped_email_sent_at" timestamp;
--> statement-breakpoint
ALTER TABLE "customer_order_refunds" ADD COLUMN IF NOT EXISTS "email_sent_at" timestamp;
--> statement-breakpoint
ALTER TABLE "guardian_approvals" ADD COLUMN IF NOT EXISTS "seller_notified_at" timestamp;
--> statement-breakpoint
-- Det som hände innan mejlen fanns ska inte mejlas i efterhand. Raderna
-- räknas som klara.
UPDATE "customer_orders" SET "shipped_email_sent_at" = now() WHERE "shipped_at" IS NOT NULL AND "shipped_email_sent_at" IS NULL;
--> statement-breakpoint
UPDATE "customer_order_refunds" SET "email_sent_at" = now() WHERE "status" = 'SUCCEEDED' AND "email_sent_at" IS NULL;
--> statement-breakpoint
UPDATE "guardian_approvals" SET "seller_notified_at" = now() WHERE "decision" = 'APPROVED' AND "seller_notified_at" IS NULL;
