import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@roots/db";
import { auditLogs, organizations, organizationReviewRejections } from "@roots/db/schema";
import { childLogger } from "./logger";

const log = childLogger("org-approval");

/**
 * Föreningar som väntar på granskning. Leads från intresseanmälan är
 * overifierade men har inga användare och kan inte sälja; de hör hemma i
 * pipelinen, inte i granskningskön, tills de blir kunder. En avvisad
 * förening har fått besked och väntar inte på oss: den kommer tillbaka i
 * kön när den rättar sina uppgifter.
 */
export const pendingOrgReviewWhere = and(
  eq(organizations.verified, false),
  sql`${organizations.crmStatus} IS DISTINCT FROM 'LEAD'`,
  sql`NOT EXISTS (SELECT 1 FROM ${organizationReviewRejections} WHERE ${organizationReviewRejections.orgId} = ${organizations.id})`
);

/** Avvisade föreningar som inte har rättat något sedan dess. */
export const rejectedOrgReviewWhere = and(
  eq(organizations.verified, false),
  sql`EXISTS (SELECT 1 FROM ${organizationReviewRejections} WHERE ${organizationReviewRejections.orgId} = ${organizations.id})`
);

type Reader = Pick<typeof db, "select">;

/**
 * Har föreningen någon gång varit godkänd? Då är organisationsnummer och
 * bankuppgifter låsta för föreningen, även om godkännandet har återkallats:
 * ett återkallande ska inte låta någon byta kontot pengarna går till.
 *
 * `verifiedAt` sätts vid godkännandet och står kvar när det återkallas, och
 * läses under samma radlås som sparandet. Föreningar som godkändes före
 * flödet (migration 0018) saknar tidpunkten; för dem räknas ett godkännande
 * eller återkallande i audit-loggen.
 */
export async function orgHasBeenApproved(
  org: { id: string; verified: boolean; verifiedAt: Date | null },
  executor: Reader = db
): Promise<boolean> {
  if (org.verified || org.verifiedAt) return true;
  const [row] = await executor
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.entityType, "organization"),
        eq(auditLogs.entityId, org.id),
        inArray(auditLogs.action, [
          "admin.organization.approved",
          "admin.organization.approval_revoked",
        ])
      )
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Får den här föreningen sälja till allmänheten?
 *
 * Bakgrunden är att /v1/auth/register/association är helt öppen: vem som
 * helst fyller i ett namn och får ASSOCIATION_ADMIN över en ny organisation
 * i samma sekund. För en förening som bara vill titta runt är det bra — det
 * är hela poängen med att kunna prova produkten.
 *
 * Problemet är steget efter. Ingenting hindrade samma person från att skriva
 * "IFK Göteborg" i namnfältet, starta en kampanj, publicera en säljshop och
 * börja ta emot pengar från supportrar i en riktig förenings namn. Pengarna
 * går sedan till de utbetalningsuppgifter som personen själv angett. Det är
 * inte ett dataläckage — en ASSOCIATION_ADMIN ser bara sin egen
 * organisation — utan bedrägeri mot tredje part med vår plattform som verktyg.
 *
 * Kolumnen `organizations.verified` fanns redan i schemat sedan första
 * migrationen men lästes inte på ett enda ställe. Här blir den den spärr den
 * alltid var tänkt att vara: registrering och uppsättning är fri, men steget
 * där allmänheten kan betala kräver att någon hos oss har tittat på
 * föreningen.
 *
 * Spärren sitter medvetet på två ställen: när kampanjen aktiveras (så att
 * felmeddelandet kommer där användaren står) och i kassan (så att en
 * kampanj som blivit aktiv på något annat sätt fortfarande inte kan ta emot
 * pengar). Den andra är den som faktiskt skyddar.
 */

export async function isOrgApprovedForPublicSales(
  orgId: string | null | undefined
): Promise<boolean> {
  if (!orgId) return false;
  try {
    const [org] = await db
      .select({ verified: organizations.verified })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    return !!org?.verified;
  } catch (err) {
    // Fail closed. En databashicka ska inte öppna kassan för en förening vi
    // inte hunnit granska — det är precis det scenariot spärren finns för.
    log.error({ err, orgId }, "kunde inte läsa godkännandestatus");
    return false;
  }
}
