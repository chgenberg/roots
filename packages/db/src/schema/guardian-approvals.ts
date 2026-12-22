import { pgTable, uuid, varchar, timestamp, index } from "drizzle-orm/pg-core";
import { users } from "./users";

/**
 * Vårdnadshavarens godkännande av en säljare under 18 år, en rad per
 * utskickad länk. Godkännandet i sig står på användaren
 * (`users.guardian_consent_at`); raden är beviset för vem som fick frågan,
 * när och vad som svarades.
 *
 * Länken sparas aldrig, bara `tokenHash` (sha256, hex). En ny länk skapas
 * varje gång mejlet går, så en rad som väntat på föreningens godkännande
 * får sin länk först då.
 */
export const guardianApprovals = pgTable(
  "guardian_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    guardianName: varchar("guardian_name", { length: 255 }).notNull(),
    guardianEmail: varchar("guardian_email", { length: 255 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    /** Tom tills mejlet har gått, t.ex. medan föreningen väntar på granskning. */
    sentAt: timestamp("sent_at"),
    /** `sentAt` + 14 dagar. */
    expiresAt: timestamp("expires_at"),
    decidedAt: timestamp("decided_at"),
    /** APPROVED eller DECLINED. */
    decision: varchar("decision", { length: 16 }),
    decidedIp: varchar("decided_ip", { length: 45 }),
    /** Satt när en nyare begäran för samma säljare ersatte den här. */
    supersededAt: timestamp("superseded_at"),
    /** När säljaren fick mejlet om att butiken är öppen. Bara för en godkänd rad. */
    sellerNotifiedAt: timestamp("seller_notified_at"),
  },
  (table) => [index("guardian_approvals_user_id_idx").on(table.userId)]
);
