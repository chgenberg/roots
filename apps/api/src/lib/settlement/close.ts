import { and, eq } from "drizzle-orm";
import { db } from "@roots/db";
import { campaigns, payouts, teams } from "@roots/db/schema";
import { auditLog } from "../audit";
import { stockholmDateIso } from "../date";
import { childLogger } from "../logger";
import { noteConductorEvent } from "../orchestrator/conductor-rules";
import { redis } from "../redis";
import { computeTeamSettlement, lockCampaignSettlement } from "./compute";

const log = childLogger("settlement");

/**
 * Att avsluta en kampanj och att starta avräkningen. Föreningens admin och
 * intern admin går genom samma två funktioner, så att behörighet, lås,
 * beräkning och audit-logg är desamma oavsett vem som trycker.
 *
 * Ingenting här körs av automation: en människa avslutar kampanjen och en
 * människa startar avräkningen. Utbetalningen skapas som väntande och
 * markeras som betald för hand på /portal/utbetalningar.
 */

export interface CampaignActor {
  userId: string | null | undefined;
  role: string;
  orgId: string | null | undefined;
}

type Campaign = typeof campaigns.$inferSelect;

function mayActOn(actor: CampaignActor, campaign: Campaign): boolean {
  if (actor.role === "INTERNAL_ADMIN") return true;
  return actor.role === "ASSOCIATION_ADMIN" && !!actor.orgId && actor.orgId === campaign.orgId;
}

export type EndCampaignResult =
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "already"; campaign: Campaign }
  | { kind: "wrong_status"; status: string }
  /** Intern admin avslutar bara kampanjer vars slutdatum har passerat. */
  | { kind: "not_past_end_date"; endDate: string }
  | { kind: "ended"; campaign: Campaign };

/**
 * ACTIVE → ENDED. Föreningen kan avsluta sin kampanj när den vill. Intern
 * admin gör det i föreningens ställe och bara när slutdatumet har passerat:
 * en pågående försäljning ska inte kunna stängas av misstag från portalen.
 */
export async function endCampaignForSettlement(
  campaignId: string,
  actor: CampaignActor,
  auditContext: Record<string, unknown>,
  now: Date = new Date()
): Promise<EndCampaignResult> {
  const result = await db.transaction(async (tx): Promise<EndCampaignResult> => {
    // Samma lås som avräkningen, återbetalning och avbokning tar.
    await lockCampaignSettlement(tx, campaignId);
    const [campaign] = await tx
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .for("update")
      .limit(1);
    if (!campaign) return { kind: "not_found" };
    if (!mayActOn(actor, campaign)) return { kind: "forbidden" };
    if (campaign.status === "ENDED" || campaign.status === "SETTLED") {
      return { kind: "already", campaign };
    }
    if (campaign.status !== "ACTIVE") {
      return { kind: "wrong_status", status: campaign.status };
    }
    if (actor.role === "INTERNAL_ADMIN" && campaign.endDate >= stockholmDateIso(now)) {
      return { kind: "not_past_end_date", endDate: campaign.endDate };
    }
    const [updated] = await tx
      .update(campaigns)
      .set({ status: "ENDED", updatedAt: now })
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.status, "ACTIVE")))
      .returning();
    if (!updated) return { kind: "wrong_status", status: campaign.status };
    return { kind: "ended", campaign: updated };
  });

  if (result.kind === "ended") {
    void noteConductorEvent("campaign.ended", campaignId);
    void auditLog({
      userId: actor.userId,
      action: "campaign.status.changed",
      entityType: "campaign",
      entityId: campaignId,
      meta: {
        ...auditContext,
        from: "ACTIVE",
        to: "ENDED",
        orgId: result.campaign.orgId,
        actorRole: actor.role,
      },
    });
  }
  return result;
}

export type GenerateSettlementResult =
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "wrong_status"; status: string }
  /** En annan körning för samma kampanj pågår. */
  | { kind: "already_running" }
  /** Låset gick inte att ta (Redis nere) och vi kör i produktion. */
  | { kind: "lock_unavailable" }
  | { kind: "settled"; settlements: Array<Record<string, unknown>> };

/**
 * ENDED → SETTLED: räknar fram varje lags andel och skapar väntande
 * utbetalningar. Beloppen kommer från `computeTeamSettlement`.
 */
export async function generateCampaignSettlement(
  campaignId: string,
  actor: CampaignActor,
  auditContext: Record<string, unknown>
): Promise<GenerateSettlementResult> {
  // P3.48 (audit 2026-05-26): två parallella körningar kunde tidigare båda
  // passera statuskontrollen, båda skriva utbetalningar och båda sätta
  // kampanjen till SETTLED. Ett lås per kampanj i Redis med kort livslängd.
  const lockKey = `settlement:generate:${campaignId}`;
  let acquired: "OK" | null | "error";
  try {
    acquired = (await redis.set(lockKey, "1", "EX", 120, "NX")) as "OK" | null;
  } catch (err) {
    log.error({ err, campaignId }, "settlement lock unavailable (redis)");
    // Fail closed i produktion: avräkningen skriver riktiga utbetalningar,
    // och utan lås kan två parallella körningar dubbla belopp. Att vänta
    // några minuter på Redis är billigare än att betala ut fel summa.
    if (process.env.NODE_ENV === "production") return { kind: "lock_unavailable" };
    acquired = "error";
  }
  if (acquired === null) return { kind: "already_running" };

  try {
    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);
    if (!campaign) return { kind: "not_found" };
    if (!mayActOn(actor, campaign)) return { kind: "forbidden" };
    if (campaign.status !== "ENDED") {
      return { kind: "wrong_status", status: campaign.status };
    }

    const teamList = await db.select().from(teams).where(eq(teams.campaignId, campaignId));

    let statusUnderLock: string | null = null;
    const results = await db.transaction(async (tx) => {
      const txResults: Array<Record<string, unknown>> = [];

      // Samma lås som en återbetalning eller avbokning tar. Summorna nedan
      // läses därför aldrig mitt i en orderändring, och en ändring som
      // väntar på låset hittar utbetalningen när vi är klara.
      await lockCampaignSettlement(tx, campaignId);

      // Statusen läses om under låset. Redis-låset ovan stoppar två
      // körningar i normalfallet; det här håller även när Redis inte svarar.
      const [current] = await tx
        .select({ status: campaigns.status })
        .from(campaigns)
        .where(eq(campaigns.id, campaignId))
        .for("update")
        .limit(1);
      statusUnderLock = current?.status ?? null;
      if (statusUnderLock !== "ENDED") return null;

      for (const team of teamList) {
        // Samma beräkning som omräkningen efter en återbetalning och
        // kontrollen av betalda utbetalningar (lib/settlement/compute.ts).
        const computed = await computeTeamSettlement(tx, campaignId, team.id);
        const totalSalesOre = computed.totalSalesOre;
        const frozenTeamShareOre = computed.teamShareOre;

        // Vad som lämnats utanför, så att admin ser att det finns pengar
        // kvar att bekräfta istället för att undra över en låg summa.
        const unverifiedOre = computed.unverifiedManualOre;
        const unverifiedCount = computed.unverifiedManualCount;

        // MASTERPLAN_01 KC1.8: don't manufacture payout-rows for teams
        // that didn't sell anything. They clutter Fortnox, confuse the
        // assoc-admin payout view, and skew settlement audit-meta. If
        // an existing row is present (re-run on a corrected sale list)
        // keep it so we never lose history.
        const [existing] = await tx
          .select()
          .from(payouts)
          .where(and(eq(payouts.campaignId, campaignId), eq(payouts.teamId, team.id)))
          .for("update")
          .limit(1);

        if (totalSalesOre === 0 && !existing) {
          txResults.push({
            teamId: team.id,
            teamName: team.name,
            totalSalesOre: 0,
            teamShareOre: 0,
            rootsShareOre: 0,
            unverifiedManualOre: unverifiedOre,
            unverifiedManualCount: unverifiedCount,
            skipped: true,
          });
          continue;
        }

        const teamShareOre = frozenTeamShareOre;
        const rootsShareOre = totalSalesOre - teamShareOre;

        if (existing) {
          // P1.1 (audit 2026-05-26): skydda redan fakturerade/utbetalda
          // payouts mot belopps-drift vid re-run. När en payout har
          // status INVOICED finns det redan en Fortnox-faktura kopplad
          // till `existing.rootsShareOre`; PAID-rader är dessutom
          // pengar som faktiskt transfererats. Vi får ALDRIG silently
          // skriva över dem med en omräknad summa — ops måste först
          // makulera fakturan / reversera betalningen manuellt.
          if (existing.status === "INVOICED" || existing.status === "PAID") {
            const amountDrift =
              existing.totalSalesOre !== totalSalesOre ||
              existing.teamShareOre !== teamShareOre ||
              existing.rootsShareOre !== rootsShareOre;
            txResults.push({
              teamId: team.id,
              teamName: team.name,
              totalSalesOre: existing.totalSalesOre,
              teamShareOre: existing.teamShareOre,
              rootsShareOre: existing.rootsShareOre,
              payoutId: existing.id,
              status: existing.status,
              skipped: true,
              reason: existing.status === "INVOICED" ? "already_invoiced" : "already_paid",
              recalculatedTotalSalesOre: amountDrift ? totalSalesOre : undefined,
              recalculatedTeamShareOre: amountDrift ? teamShareOre : undefined,
              recalculatedRootsShareOre: amountDrift ? rootsShareOre : undefined,
            });
            if (amountDrift) {
              log.warn(
                {
                  payoutId: existing.id,
                  status: existing.status,
                  storedTotalSalesOre: existing.totalSalesOre,
                  recomputedTotalSalesOre: totalSalesOre,
                },
                "settlement re-run found amount drift on locked payout — keeping stored values"
              );
            }
            continue;
          }

          await tx
            .update(payouts)
            .set({
              totalSalesOre,
              rootsShareOre,
              teamShareOre,
              updatedAt: new Date(),
            })
            // Bara en väntande utbetalning får nya belopp. Raden är låst
            // ovan, så statusen kan inte ha ändrats sedan den lästes; det
            // här är en andra spärr om någon skulle ta bort låset.
            .where(and(eq(payouts.id, existing.id), eq(payouts.status, "PENDING")));

          txResults.push({
            teamId: team.id,
            teamName: team.name,
            totalSalesOre,
            teamShareOre,
            rootsShareOre,
            unverifiedManualOre: unverifiedOre,
            unverifiedManualCount: unverifiedCount,
            payoutId: existing.id,
            updated: true,
          });
        } else {
          const [payout] = await tx
            .insert(payouts)
            .values({
              campaignId,
              orgId: campaign.orgId,
              teamId: team.id,
              totalSalesOre,
              rootsShareOre,
              teamShareOre,
              status: "PENDING",
            })
            .returning();

          txResults.push({
            teamId: team.id,
            teamName: team.name,
            totalSalesOre,
            teamShareOre,
            rootsShareOre,
            unverifiedManualOre: unverifiedOre,
            unverifiedManualCount: unverifiedCount,
            payoutId: payout.id,
          });
        }
      }

      await tx
        .update(campaigns)
        .set({ status: "SETTLED", updatedAt: new Date() })
        .where(eq(campaigns.id, campaignId));

      return txResults;
    });

    if (!results) return { kind: "wrong_status", status: statusUnderLock ?? "UNKNOWN" };

    // MASTERPLAN_01 KC1.3: invariant check + audit-meta enrichment. We
    // want a single line in `audit_logs` that lets ops verify that
    // team_share + roots_share == total_sales for every payout row in
    // this run, and recover the exact payout-IDs if Fortnox needs a
    // sanity-cross-check later.
    const settledRows = results.filter((r) => !r.skipped);
    const totalSales = settledRows.reduce((s, r) => s + Number(r.totalSalesOre ?? 0), 0);
    const totalTeamShare = settledRows.reduce((s, r) => s + Number(r.teamShareOre ?? 0), 0);
    const totalRootsShare = settledRows.reduce((s, r) => s + Number(r.rootsShareOre ?? 0), 0);
    const checksumOk = totalTeamShare + totalRootsShare === totalSales;
    if (!checksumOk) {
      log.error(
        { campaignId, totalSales, totalTeamShare, totalRootsShare },
        "settlement checksum mismatch"
      );
    }
    const payoutIds = settledRows
      .map((r) => r.payoutId)
      .filter((id): id is string => typeof id === "string");

    void noteConductorEvent("settlement.ready", campaignId);
    for (const payoutId of payoutIds) {
      void noteConductorEvent("payout.pending", payoutId);
    }
    void auditLog({
      userId: actor.userId,
      action: "campaign.status.changed",
      entityType: "campaign",
      entityId: campaignId,
      meta: {
        ...auditContext,
        from: campaign.status,
        to: "SETTLED",
        orgId: campaign.orgId,
        actorRole: actor.role,
        settlementCount: settledRows.length,
        skippedCount: results.length - settledRows.length,
        totalSalesOre: totalSales,
        totalTeamShareOre: totalTeamShare,
        totalRootsShareOre: totalRootsShare,
        checksumOk,
        payoutIds,
      },
    });

    return { kind: "settled", settlements: results };
  } finally {
    await redis.del(lockKey).catch(() => {});
  }
}
