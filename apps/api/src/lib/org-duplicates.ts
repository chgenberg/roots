import { inArray, or, sql } from "drizzle-orm";
import { db } from "@roots/db";
import { organizations, organizationReviewRejections } from "@roots/db/schema";
import { digitsOnly } from "./payout-details";

/**
 * Finns föreningen redan? Vid granskningen jämförs organisationsnummer och
 * namn mot alla andra föreningar, så att den som granskar ser om någon
 * registrerat sig i en befintlig förenings namn, eller om samma förening
 * kommit in två gånger.
 */

export interface OrgDuplicate {
  id: string;
  name: string;
  orgNumber: string | null;
  /** Vad som är lika. */
  match: Array<"ORG_NUMBER" | "NAME">;
  /** Den andra föreningens läge: godkänd, väntar på granskning, avvisad, eller lead i pipelinen. */
  state: "APPROVED" | "PENDING" | "REJECTED" | "LEAD";
}

export function normalizeOrgName(name: string | null | undefined): string {
  return (name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Bara nummer som är långa nog att vara ett organisationsnummer jämförs. */
function comparableNumber(orgNumber: string | null | undefined): string {
  const digits = digitsOnly(orgNumber ?? "");
  return /^\d{8,}$/.test(digits) ? digits : "";
}

export async function findDuplicateOrganizations(
  orgs: Array<{ id: string; name: string; orgNumber: string | null }>
): Promise<Map<string, OrgDuplicate[]>> {
  const result = new Map<string, OrgDuplicate[]>();
  const names = [...new Set(orgs.map((o) => normalizeOrgName(o.name)).filter(Boolean))];
  const numbers = [...new Set(orgs.map((o) => comparableNumber(o.orgNumber)).filter(Boolean))];
  if (names.length === 0 && numbers.length === 0) return result;

  const nameSql = sql`lower(regexp_replace(btrim(${organizations.name}), '\\s+', ' ', 'g'))`;
  const numberSql = sql`regexp_replace(coalesce(${organizations.orgNumber}, ''), '[^0-9]', '', 'g')`;
  const candidates = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      orgNumber: organizations.orgNumber,
      verified: organizations.verified,
      crmStatus: organizations.crmStatus,
      rejected: sql<boolean>`EXISTS (SELECT 1 FROM ${organizationReviewRejections} WHERE ${organizationReviewRejections.orgId} = ${organizations.id})`,
    })
    .from(organizations)
    .where(
      or(
        names.length > 0 ? inArray(nameSql, names) : undefined,
        numbers.length > 0 ? inArray(numberSql, numbers) : undefined
      )
    )
    .limit(1000);

  for (const org of orgs) {
    const name = normalizeOrgName(org.name);
    const number = comparableNumber(org.orgNumber);
    const hits: OrgDuplicate[] = [];
    for (const other of candidates) {
      if (other.id === org.id) continue;
      const match: OrgDuplicate["match"] = [];
      if (number && comparableNumber(other.orgNumber) === number) match.push("ORG_NUMBER");
      if (name && normalizeOrgName(other.name) === name) match.push("NAME");
      if (match.length === 0) continue;
      hits.push({
        id: other.id,
        name: other.name,
        orgNumber: other.orgNumber,
        match,
        state: other.verified
          ? "APPROVED"
          : other.crmStatus === "LEAD"
            ? "LEAD"
            : other.rejected
              ? "REJECTED"
              : "PENDING",
      });
    }
    if (hits.length > 0) result.set(org.id, hits);
  }
  return result;
}
