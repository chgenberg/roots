import { pgTable, uuid, varchar, text, timestamp } from "drizzle-orm/pg-core";
import { organizations } from "./organizations";

/**
 * Vart Roots betalar ut föreningens andel. Egen tabell så att
 * bankuppgifterna inte följer med i varje `select()` på `organizations`:
 * de får bara lämna API:t till föreningens admin och intern admin.
 *
 * `accountNumber` är bara siffror. För bankgiro och plusgiro är det hela
 * numret; för bankkonto är det kontonumret, med clearingnumret för sig.
 *
 * Det finns ingen kolumn för lås. Uppgifterna är låsta för föreningen när
 * den är godkänd och raden finns (se apps/api/src/lib/payout-details.ts).
 */
export const organizationPayoutDetails = pgTable("organization_payout_details", {
  orgId: uuid("org_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  /** BANKGIRO, PLUSGIRO eller BANK_ACCOUNT. */
  method: varchar("method", { length: 16 }).notNull(),
  accountNumber: varchar("account_number", { length: 32 }).notNull(),
  clearingNumber: varchar("clearing_number", { length: 8 }),
  accountHolder: varchar("account_holder", { length: 255 }).notNull(),
  createdByUserId: uuid("created_by_user_id"),
  updatedByUserId: uuid("updated_by_user_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  /** Senaste ändringen. Styr varningen "ändrade nyligen" på utbetalningen. */
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Föreningar som avvisats i granskningen. Raden tas bort när föreningen
 * godkänns eller skickar in nya uppgifter, så tabellen visar bara läget nu.
 * Vad som hänt tidigare står i audit-loggen.
 */
export const organizationReviewRejections = pgTable("organization_review_rejections", {
  orgId: uuid("org_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  /** Motiveringen som mejlades till föreningen. */
  reason: text("reason").notNull(),
  rejectedByUserId: uuid("rejected_by_user_id"),
  rejectedAt: timestamp("rejected_at").defaultNow().notNull(),
});
