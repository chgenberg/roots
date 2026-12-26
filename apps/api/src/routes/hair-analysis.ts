import { isLocale } from "@roots/contracts";
import { hairPackNames } from "../i18n/texts/catalog";
import { hairAnalysisTexts } from "../i18n/texts/hair-analysis";
import { pageLocale } from "../lib/mail-locale";
import type { UiLocale } from "../lib/ui-locale";
import { Hono } from "hono";
import { isAiConfigured } from "../lib/ai/openclaw-client";
import { runHairAnalysisVision, type HairAnswers } from "../lib/ai/hair-analysis-run";
import { recordAiUsage, recordAiIncident } from "../lib/ai/usage";
import { hairAnalysisIpRateLimit, aiGlobalVisionDailyCap } from "../lib/rate-limit";
import { getClientIp } from "../lib/client-ip";
import { childLogger } from "../lib/logger";
import { flags } from "../lib/flags";
import { redis } from "../lib/redis";
// Scout fix 2026-05-26 (AI-HIGH-02): sanitizeNotes + scrubPii flyttade
// till delad `lib/ai/pii.ts` så public-chat / portal-chat kan använda
// samma regex-bank. Ingen logisk förändring av semantiken.
import { sanitizeNotes, scrubPiiText as scrubPii } from "../lib/ai/pii";

const log = childLogger("hair-analysis");

export const hairAnalysis = new Hono();

// P2.32 (audit 2026-05-26): Redis-cache för hair-analysis-resultat
// keyed på idempotencyKey. TTL 60 min — tillräckligt för retries och
// duplicate submits men inte så långt att stale resultat blir
// problem. Fail-soft: en cache-fel ska aldrig bryta vision-anropet.
type CachedVisionResult = {
  analysis: string;
  model: string;
  disclaimer: string;
  fallback?: boolean;
};
const VISION_CACHE_TTL_S = 60 * 60;
const visionResultCache = {
  async get(key: string): Promise<CachedVisionResult | null> {
    try {
      const raw = await redis.get(`hair-vision:${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as CachedVisionResult;
    } catch {
      return null;
    }
  },
  async set(key: string, value: CachedVisionResult): Promise<void> {
    try {
      await redis.set(
        `hair-vision:${key}`,
        JSON.stringify(value),
        "EX",
        VISION_CACHE_TTL_S
      );
    } catch {
      // ignore — cache-fail får inte blockera response
    }
  },
};

// P2.33 (audit 2026-05-26): 6.5 MB base64 var avsiktligt generöst
// för iPhone-orörda bilder, men det är fortfarande ~4.8 MB binärt
// och varje request konsumerar lika mycket OpenAI-Vision-tokens.
// Sänker till 2.5 MB base64 (~1.8 MB binärt) vilket täcker normala
// telefonfoton men stoppar uppladdning av RAW/4K-fotos.
const MAX_IMAGE_CHARS = 2_500_000;
const VALID_MIME_PREFIXES = [
  "data:image/jpeg",
  "data:image/png",
  "data:image/webp",
  "data:image/jpg",
];

function isValidImageDataUrl(s: string): boolean {
  if (!s.startsWith("data:")) return true; // raw base64 without prefix is allowed
  return VALID_MIME_PREFIXES.some((p) => s.startsWith(p));
}

/**
 * MASTERPLAN_01 KC5.1: strukturerad fallback som matchar samma JSON-form
 * som AI-svaret. Wizard:en kan rendera den utan att krascha; supportern
 * får i värsta fall en generisk men hjälpsam Roots-rekommendation
 * istället för en blank 502-skärm.
 */
function buildFallbackAnalysis(
  reason: "ai-off" | "ai-error",
  locale: UiLocale = "sv"
): string {
  const t = hairAnalysisTexts[locale].fallback;
  return JSON.stringify({
    summary: reason === "ai-off" ? t.notConfigured : t.failed,
    observationsFromImages: [],
    hairProfile: { texture: "—", shine: "—", scalpNotes: "—" },
    lifestyleTips: t.lifestyleTips,
    nutritionGeneralTips: t.nutritionTips,
    rootsProductRecommendation: {
      packageName: hairPackNames.maintenance[locale],
      description: t.recommendation,
    },
    disclaimer: t.disclaimer,
  });
}

hairAnalysis.post("/hair-analysis", async (c) => {
  let body: {
    consentAccepted?: boolean;
    consentVersion?: string;
    email?: string;
    newsletterConsent?: boolean;
    ageConfirmed?: boolean;
    backImage?: string;
    topImage?: string;
    answers?: Partial<HairAnswers>;
    idempotencyKey?: string;
    locale?: string;
  };
  // Funktionen är gömd i webbens UI via en konstant. Utan samma spärr här
  // ligger endpointen öppen för den som hittar den — och varje anrop är
  // vision-tokens vi betalar för.
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: hairAnalysisTexts[pageLocale(c) ?? "sv"].invalidJson }, 400);
  }

  const locale = isLocale(body.locale) ? body.locale : "sv";
  const copy = hairAnalysisTexts[locale];

  if (!flags.hairAnalysisEnabled()) {
    return c.json({ error: copy.unavailable }, 404);
  }

  if (!body.consentAccepted) {
    return c.json({ error: copy.consentRequired }, 400);
  }

  // Åldersgrind. Klienten skickade tidigare alltid ageConfirmed: true utan
  // att någon kryssruta fanns, och servern sparade vad klienten sa. Det
  // innebar att porträtt av minderåriga kunde skickas till OpenAI Vision.
  // Nu krävs ett aktivt ja, och kryssrutan finns i dialogen.
  if (body.ageConfirmed !== true) {
    return c.json(
      {
        error: copy.ageRequired,
        requiresAgeConfirmation: true,
      },
      400
    );
  }

  if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    return c.json({ error: copy.emailRequired }, 400);
  }

  const back = body.backImage?.trim();
  const top = body.topImage?.trim();
  if (!back || !top) {
    return c.json({ error: copy.bothImages }, 400);
  }
  if (back.length > MAX_IMAGE_CHARS || top.length > MAX_IMAGE_CHARS) {
    return c.json({ error: copy.imagesTooLarge }, 413);
  }
  if (!isValidImageDataUrl(back) || !isValidImageDataUrl(top)) {
    return c.json({ error: copy.invalidImage }, 400);
  }

  const answers: HairAnswers = {
    washFrequency: body.answers?.washFrequency || "okänt",
    heatTools: body.answers?.heatTools || "okänt",
    chemicalTreatment: body.answers?.chemicalTreatment || "okänt",
    swimFrequency: body.answers?.swimFrequency || "okänt",
    stressSleep: body.answers?.stressSleep || "okänt",
    hairType: body.answers?.hairType || "okänt",
    scalpCondition: body.answers?.scalpCondition || "okänt",
    notes: scrubPii(sanitizeNotes(body.answers?.notes || "")),
  };

  const ip = getClientIp(c);
  // MASTERPLAN_01 KC5.2: rate-limit hanterar nu Redis-fel internt
  // (fail-closed i prod, fail-open i dev). Vi behöver bara honorera
  // resultatet — tidigare svalde routen rate-limit-error och släppte
  // ALLT igenom även i prod.
  const rl = await hairAnalysisIpRateLimit(ip);
  if (!rl.allowed) {
    return c.json(
      {
        error: rl.degraded ? copy.overloaded : copy.dailyLimit,
        retryAfter: rl.resetInSeconds,
      },
      429
    );
  }

  const idempotencyKey =
    c.req.header("idempotency-key") || body.idempotencyKey || null;

  // P2.32 (audit 2026-05-26): kolla cache först — om samma
  // idempotencyKey har returnerat ett vision-svar inom senaste
  // timmen, returnera det istället för en ny dyr OpenAI-Vision-
  // anrop. Hjälper också mot dubbla klick / nätverks-retries.
  if (idempotencyKey) {
    try {
      const cached = await visionResultCache.get(idempotencyKey);
      if (cached) {
        return c.json({ ...cached, cached: true });
      }
    } catch (cacheErr) {
      log.warn({ err: cacheErr }, "Vision cache lookup failed");
    }
  }

  // Scout fix 2026-05-26 (AI-CRIT-01): globalt dygnstak utöver per-IP.
  // Måste köras EFTER cache-hit-checken så vi inte räknar cached
  // resultat mot budgeten. Default 2000 vision-calls/dygn ≈ kostnads-
  // tak; justera via AI_GLOBAL_VISION_DAILY_CAP i env.
  const globalCap = await aiGlobalVisionDailyCap();
  if (!globalCap.allowed) {
    recordAiIncident({
      surface: "hair_analysis",
      kind: "rate_limited",
      meta: { reason: "global_daily_cap" },
    });
    return c.json(
      {
        error: copy.globalCap,
        retryAfter: globalCap.resetInSeconds,
      },
      429
    );
  }

  // Save lead to database (best-effort — don't block on failure)
  try {
    const { db, hairAnalysisLeads } = await import("@roots/db");
    await db.insert(hairAnalysisLeads).values({
      email: body.email!,
      consentVersion: body.consentVersion || "2026-04-02",
      newsletterConsent: body.newsletterConsent ?? false,
      ageConfirmed: true,
      ipAddress: ip,
      idempotencyKey: idempotencyKey ?? undefined,
    });
  } catch (dbErr) {
    // Idempotency-key conflict or DB issue — log but continue
    log.warn({ err: dbErr }, "Lead save failed");
  }

  // Connection-audit P1 #10: respect the master AI kill-switch. Vision
  // tokens are the most expensive AI call we make, so a flipped
  // AI_ENABLED=false must stop them — not just the chat endpoints.
  if (!flags.aiEnabled() || !isAiConfigured()) {
    return c.json({
      fallback: true,
      analysis: buildFallbackAnalysis("ai-off", locale),
      model: "none",
      disclaimer: copy.disclaimerIndicative,
    });
  }

  try {
    const result = await runHairAnalysisVision({
      backDataUrl: back.startsWith("data:") ? back : `data:image/jpeg;base64,${back}`,
      topDataUrl: top.startsWith("data:") ? top : `data:image/jpeg;base64,${top}`,
      answers,
      locale,
    });
    recordAiUsage({
      surface: "hair_analysis",
      model: result.model,
      promptTokens: result.usage?.promptTokens,
      completionTokens: result.usage?.completionTokens,
    });
    const payload: CachedVisionResult = {
      analysis: result.raw,
      model: result.model,
      disclaimer: copy.disclaimerAi,
    };
    if (idempotencyKey) {
      void visionResultCache.set(idempotencyKey, payload);
    }
    return c.json(payload);
  } catch (e) {
    // MASTERPLAN_01 KC5.1: tidigare returnerade vi 502 med råa
    // OpenAI-felmeddelanden — wizard:en kraschade och supportern såg
    // en blank skärm. Nu loggar vi felet server-side (för ops/Sentry)
    // och returnerar samma JSON-form som ett lyckat svar, med
    // fallback=true så frontenden kan visa "vi kunde inte göra full
    // analys" istället för "OpenAI 503: …".
    log.error({ err: e }, "hair-analysis vision call failed");
    recordAiIncident({
      surface: "hair_analysis",
      kind: "upstream_error",
      meta: { message: (e as Error)?.message },
    });
    return c.json({
      fallback: true,
      analysis: buildFallbackAnalysis("ai-error", locale),
      model: "fallback",
      disclaimer: copy.disclaimerIndicative,
    });
  }
});
