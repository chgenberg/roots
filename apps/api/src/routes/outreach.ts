/**
 * Lead-mejlagenten: import, mall, godkännande, utskick och export.
 *
 * Behörighet: intern admin och säljadmin ser alla avsändare; en säljare ser
 * bara avsändare som är kopplade till hens konto. Utskicket är en grind
 * (email): mejl går bara ut för rader som en människa godkänt, först när
 * någon uttryckligen trycker Skicka, och aldrig medan mejl är pausade.
 */

import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import { and, asc, count, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@roots/db";
import { outreachLeads, outreachSenders, users } from "@roots/db/schema";
import { resolveCanonicalSiteUrl, isLocale } from "@roots/contracts";
import { isDemoSession, type SessionData } from "../lib/session";
import { requireSession } from "../lib/http-session";
import { getEmailSender, isRealEmailSend, type SendEmailResult } from "../lib/email";
import { childLogger } from "../lib/logger";
import { resolveUiLocale, type UiLocale } from "../lib/ui-locale";
import {
  SEND_INTERRUPTED,
  SEND_PAUSED_REASON,
  SEND_UNKNOWN_REASON,
  lastErrorText,
  missingText,
  outreachText,
  statusLabels,
} from "../lib/outreach/messages";
import { redis } from "../lib/redis";
import {
  DEFAULT_BODY_TEMPLATE,
  DEFAULT_SUBJECT_TEMPLATE,
  calculateLead,
  renderLeadMail,
} from "../lib/outreach/template";
import {
  LEAD_FIELDS,
  buildExport,
  loadWorkbook,
  parseLeads,
  parseWebsite,
  previewWorkbook,
  type ColumnMapping,
} from "../lib/outreach/excel";

const log = childLogger("outreach");

export const outreach = new Hono();

type Sender = typeof outreachSenders.$inferSelect;
type Lead = typeof outreachLeads.$inferSelect;

const ROLES = new Set(["INTERNAL_ADMIN", "SALES_ADMIN", "SALES_REP"]);
const MANAGER_ROLES = new Set(["INTERNAL_ADMIN", "SALES_ADMIN"]);
const MANUAL_STATUSES = ["draft", "replied", "meeting", "declined"] as const;
const SEND_BATCH = 12;
/** Webbens proxy avbryter efter 25 s. */
const SEND_BUDGET_MS = 15_000;
/** Längre än en omgång kan ta (budget + ett sista mejl), så låset inte löper ut mitt i. */
const SEND_LOCK_TTL_S = 120;

type Guard =
  | { ok: true; session: SessionData }
  | { ok: false; res: Response };

async function guard(c: Context): Promise<Guard> {
  const session = await requireSession(c);
  if (!session) return { ok: false, res: c.json({ error: outreachText(resolveUiLocale(c), "notLoggedIn") }, 401) };
  if (!ROLES.has(session.role)) {
    return { ok: false, res: c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403) };
  }
  return { ok: true, session };
}

function canSee(session: SessionData, sender: Sender): boolean {
  return MANAGER_ROLES.has(session.role) || sender.userId === session.userId;
}

async function loadSender(c: Context, session: SessionData, id: string): Promise<Sender | Response> {
  if (!z.string().uuid().safeParse(id).success) return c.json({ error: outreachText(resolveUiLocale(c), "unknownSender") }, 404);
  const [sender] = await db.select().from(outreachSenders).where(eq(outreachSenders.id, id)).limit(1);
  if (!sender || !canSee(session, sender)) return c.json({ error: outreachText(resolveUiLocale(c), "unknownSender") }, 404);
  return sender;
}

async function loadLeads(c: Context, session: SessionData, ids: string[]) {
  const valid = ids.filter((id) => z.string().uuid().safeParse(id).success);
  if (valid.length === 0) return [];
  const rows = await db
    .select({ lead: outreachLeads, sender: outreachSenders })
    .from(outreachLeads)
    .innerJoin(outreachSenders, eq(outreachLeads.senderId, outreachSenders.id))
    .where(inArray(outreachLeads.id, valid));
  return rows.filter((r) => canSee(session, r.sender));
}

function emailEnabled(): boolean {
  const paused = process.env.FEATURE_EMAIL_DISABLED?.trim().toLowerCase() === "true";
  return !paused && Boolean(process.env.RESEND_API_KEY);
}

function proposalUrl(token: string): string {
  return `${resolveCanonicalSiteUrl()}/f/${token}`;
}

function newToken(): string {
  return randomBytes(12).toString("base64url").slice(0, 12);
}

function render(sender: Sender, lead: Lead) {
  return renderLeadMail({
    subjectTemplate: lead.subjectOverride ?? sender.subjectTemplate,
    bodyTemplate: lead.bodyOverride ?? sender.bodyTemplate,
    sender,
    lead,
    proposalUrl: proposalUrl(lead.token),
  });
}

function serializeLead(sender: Sender, lead: Lead, locale: UiLocale) {
  const calc = calculateLead(lead);
  return {
    id: lead.id,
    orgName: lead.orgName,
    contactName: lead.contactName,
    email: lead.email,
    website: lead.website,
    memberCount: lead.memberCount,
    packagesPerMember: lead.packagesPerMember,
    packagePriceKr: lead.packagePriceKr,
    totalKr: calc?.totalKr ?? null,
    associationKr: calc?.associationKr ?? null,
    status: lead.status,
    hasOverride: Boolean(lead.subjectOverride || lead.bodyOverride),
    note: lead.note,
    missing: missingText(locale, render(sender, lead).missing),
    proposalUrl: proposalUrl(lead.token),
    sentAt: lead.sentAt?.toISOString() ?? null,
    approvedAt: lead.approvedAt?.toISOString() ?? null,
    lastError: lastErrorText(locale, lead.lastError),
    proposalOpenCount: lead.proposalOpenCount,
    proposalOpenedAt: lead.proposalOpenedAt?.toISOString() ?? null,
  };
}

function serializeSender(s: Sender) {
  return {
    id: s.id,
    name: s.name,
    title: s.title,
    phone: s.phone,
    email: s.email,
    subjectTemplate: s.subjectTemplate,
    bodyTemplate: s.bodyTemplate,
    dailyCap: s.dailyCap,
    userId: s.userId,
  };
}

const startOfStockholmDay = sql`((date_trunc('day', now() AT TIME ZONE 'Europe/Stockholm') AT TIME ZONE 'Europe/Stockholm') AT TIME ZONE 'UTC')`;

async function sentToday(senderId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(outreachLeads)
    .where(and(eq(outreachLeads.senderId, senderId), gte(outreachLeads.sentAt, startOfStockholmDay)));
  return row?.n ?? 0;
}

// ── Avsändare ────────────────────────────────────────────────────

outreach.get("/senders", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  const all = await db.select().from(outreachSenders).orderBy(asc(outreachSenders.createdAt));
  const senders = all.filter((s) => canSee(g.session, s));
  const counts = senders.length
    ? await db
        .select({ senderId: outreachLeads.senderId, status: outreachLeads.status, n: count() })
        .from(outreachLeads)
        .where(inArray(outreachLeads.senderId, senders.map((s) => s.id)))
        .groupBy(outreachLeads.senderId, outreachLeads.status)
    : [];
  const today = await Promise.all(senders.map((s) => sentToday(s.id)));
  const everSent = senders.length
    ? await db
        .select({ senderId: outreachLeads.senderId, n: count() })
        .from(outreachLeads)
        .where(and(inArray(outreachLeads.senderId, senders.map((s) => s.id)), isNotNull(outreachLeads.sentAt)))
        .groupBy(outreachLeads.senderId)
    : [];
  const demo = isDemoSession(g.session);
  return c.json({
    emailEnabled: emailEnabled(),
    canManage: MANAGER_ROLES.has(g.session.role),
    statusLabels: statusLabels(resolveUiLocale(c)),
    senders: senders.map((s, i) => ({
      ...serializeSender(s),
      ...(demo ? { name: outreachText(resolveUiLocale(c), "demoSender", { n: i + 1 }), email: "", phone: null, userId: null } : {}),
      sentToday: today[i],
      // Ett nej kan sparas före utskicket, så status räcker inte för att räkna skickade.
      sentTotal: everSent.find((r) => r.senderId === s.id)?.n ?? 0,
      counts: Object.fromEntries(counts.filter((r) => r.senderId === s.id).map((r) => [r.status, r.n])),
    })),
  });
});

/** Domänen som Resend är verifierad för, t.ex. roots.nu ur "Roots <hej@roots.nu>". */
export function sendingDomain(): string {
  const from = process.env.RESEND_FROM_ADDRESS || "Roots <hej@roots.nu>";
  return (from.match(/@([^>\s]+)/)?.[1] ?? "roots.nu").toLowerCase();
}

const DISPLAY_NAME = /^[^<>"\r\n,;@]+$/;

const SenderSchema = z.object({
  name: z.string().trim().min(2).max(120).regex(DISPLAY_NAME),
  title: z.string().trim().min(2).max(120).regex(/^[^\r\n]+$/).default("Föreningsrepresentant"),
  phone: z.string().trim().max(40).regex(/^[^\r\n]*$/).optional().nullable(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .max(255)
    .refine((e) => e.endsWith(`@${sendingDomain()}`)),
  subjectTemplate: z.string().trim().min(3).max(300).optional(),
  bodyTemplate: z.string().trim().min(20).max(20_000).optional(),
  dailyCap: z.number().int().min(1).max(200).optional(),
  userEmail: z.string().trim().toLowerCase().email().optional().nullable(),
});

function senderError(c: Context): string {
  return outreachText(resolveUiLocale(c), "senderInvalid", { domain: sendingDomain() });
}

async function userIdFor(email: string | null | undefined): Promise<string | null | "missing"> {
  if (!email) return null;
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  return u?.id ?? "missing";
}

outreach.post("/senders", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (!MANAGER_ROLES.has(g.session.role) || isDemoSession(g.session)) {
    return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
  }
  const parsed = SenderSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: senderError(c) }, 400);
  const userId = await userIdFor(parsed.data.userEmail);
  if (userId === "missing") return c.json({ error: outreachText(resolveUiLocale(c), "noAccount") }, 400);
  const [row] = await db
    .insert(outreachSenders)
    .values({
      name: parsed.data.name,
      title: parsed.data.title,
      phone: parsed.data.phone || null,
      email: parsed.data.email,
      subjectTemplate: parsed.data.subjectTemplate ?? DEFAULT_SUBJECT_TEMPLATE,
      bodyTemplate: parsed.data.bodyTemplate ?? DEFAULT_BODY_TEMPLATE,
      dailyCap: parsed.data.dailyCap ?? 40,
      userId,
    })
    .returning();
  return c.json({ sender: serializeSender(row!) }, 201);
});

outreach.patch("/senders/:id", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
  const sender = await loadSender(c, g.session, c.req.param("id"));
  if (sender instanceof Response) return sender;
  const parsed = SenderSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: senderError(c) }, 400);
  const { userEmail, ...rest } = parsed.data;
  if (rest.email !== undefined && rest.email !== sender.email && !MANAGER_ROLES.has(g.session.role)) {
    return c.json({ error: outreachText(resolveUiLocale(c), "adminOnlyAddress") }, 403);
  }
  // Dagstaket skyddar avsändardomänen. Den som skickar får inte höja sitt eget.
  if (rest.dailyCap !== undefined && rest.dailyCap !== sender.dailyCap && !MANAGER_ROLES.has(g.session.role)) {
    return c.json({ error: outreachText(resolveUiLocale(c), "adminOnlyCap") }, 403);
  }
  let userId: string | null | undefined;
  if (userEmail !== undefined) {
    if (!MANAGER_ROLES.has(g.session.role)) return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
    const found = await userIdFor(userEmail);
    if (found === "missing") return c.json({ error: outreachText(resolveUiLocale(c), "noAccount") }, 400);
    userId = found;
  }
  const [row] = await db
    .update(outreachSenders)
    .set({
      ...rest,
      ...(rest.phone !== undefined ? { phone: rest.phone || null } : {}),
      ...(userId !== undefined ? { userId } : {}),
      updatedAt: new Date(),
    })
    .where(eq(outreachSenders.id, sender.id))
    .returning();

  // Godkännandet gällde den gamla texten.
  const textChanged =
    (rest.subjectTemplate !== undefined && rest.subjectTemplate !== sender.subjectTemplate) ||
    (rest.bodyTemplate !== undefined && rest.bodyTemplate !== sender.bodyTemplate) ||
    (rest.name !== undefined && rest.name !== sender.name) ||
    (rest.title !== undefined && rest.title !== sender.title) ||
    (rest.email !== undefined && rest.email !== sender.email) ||
    (rest.phone !== undefined && (rest.phone || null) !== sender.phone);
  if (textChanged) {
    await db
      .update(outreachLeads)
      .set({ status: "draft", approvedAt: null, approvedBy: null, updatedAt: new Date() })
      .where(and(eq(outreachLeads.senderId, sender.id), eq(outreachLeads.status, "approved")));
  }
  return c.json({ sender: serializeSender(row!) });
});

// ── Leads ────────────────────────────────────────────────────────

outreach.get("/senders/:id/leads", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "demoDenied") }, 403);
  const sender = await loadSender(c, g.session, c.req.param("id"));
  if (sender instanceof Response) return sender;

  const onlyOpened = c.req.query("opened") === "1";
  const status = c.req.query("status");
  const q = (c.req.query("q") ?? "").trim().slice(0, 80);
  const conds = [eq(outreachLeads.senderId, sender.id)];
  if (status && statusLabels("sv")[status]) conds.push(eq(outreachLeads.status, status));
  if (onlyOpened) conds.push(gt(outreachLeads.proposalOpenCount, 0));
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    conds.push(
      or(
        ilike(outreachLeads.orgName, pattern),
        ilike(outreachLeads.email, pattern),
        ilike(outreachLeads.contactName, pattern)
      )!
    );
  }
  const rows = await db
    .select()
    .from(outreachLeads)
    .where(and(...conds))
    .orderBy(
      ...(onlyOpened
        ? [desc(outreachLeads.proposalOpenedAt)]
        : [sql`${outreachLeads.memberCount} is null`, desc(outreachLeads.updatedAt), asc(outreachLeads.orgName)])
    )
    .limit(500);
  const [total] = await db.select({ n: count() }).from(outreachLeads).where(and(...conds));
  // Gäller hela avsändarens lista, oavsett filter och sökning.
  const [opened] = await db
    .select({ n: count() })
    .from(outreachLeads)
    .where(and(eq(outreachLeads.senderId, sender.id), gt(outreachLeads.proposalOpenCount, 0)));
  return c.json({ leads: rows.map((l) => serializeLead(sender, l, resolveUiLocale(c))), total: total?.n ?? 0, opened: opened?.n ?? 0 });
});

/** Adresser som tackat nej, oavsett vilken avsändare de sa det till. */
async function declinedEmails(emails: string[]): Promise<Set<string>> {
  if (emails.length === 0) return new Set();
  const rows = await db
    .select({ email: sql<string>`lower(${outreachLeads.email})` })
    .from(outreachLeads)
    .where(
      and(
        eq(outreachLeads.status, "declined"),
        inArray(sql`lower(${outreachLeads.email})`, emails.map((e) => e.toLowerCase()))
      )
    );
  return new Set(rows.map((r) => r.email));
}

const ImportSchema = z.object({
  fileBase64: z.string().min(10).max(14_000_000),
  sheet: z.string().max(100).optional(),
  mapping: z.record(z.enum(LEAD_FIELDS), z.number().int().min(0).max(200).nullable()).optional(),
});

outreach.post("/senders/:id/import", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
  const sender = await loadSender(c, g.session, c.req.param("id"));
  if (sender instanceof Response) return sender;
  const parsed = ImportSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: outreachText(resolveUiLocale(c), "fileUnreadable") }, 400);

  let wb;
  try {
    wb = await loadWorkbook(Buffer.from(parsed.data.fileBase64, "base64"));
  } catch {
    return c.json({ error: outreachText(resolveUiLocale(c), "notExcel") }, 400);
  }

  const dryRun = c.req.query("preview") === "1";
  if (dryRun || !parsed.data.sheet || !parsed.data.mapping) {
    return c.json({ sheets: previewWorkbook(wb) });
  }

  const mapping = parsed.data.mapping as ColumnMapping;
  if (mapping.orgName == null || mapping.email == null) {
    return c.json({ error: outreachText(resolveUiLocale(c), "chooseColumns") }, 400);
  }
  let result;
  try {
    result = parseLeads(wb, parsed.data.sheet, mapping);
  } catch {
    return c.json({ error: outreachText(resolveUiLocale(c), "sheetMissing") }, 400);
  }

  let created = 0;
  let updated = 0;
  let skippedDeclined = 0;
  for (let i = 0; i < result.leads.length; i += 500) {
    const all = result.leads.slice(i, i + 500);
    const declined = await declinedEmails(all.map((l) => l.email));
    const chunk = all.filter((l) => !declined.has(l.email.toLowerCase()));
    skippedDeclined += all.length - chunk.length;
    if (chunk.length === 0) continue;
    const rows = await db
      .insert(outreachLeads)
      .values(chunk.map((l) => ({ ...l, senderId: sender.id, token: newToken() })))
      .onConflictDoUpdate({
        target: [outreachLeads.senderId, outreachLeads.email],
        set: {
          orgName: sql`excluded.org_name`,
          contactName: sql`coalesce(excluded.contact_name, ${outreachLeads.contactName})`,
          website: sql`coalesce(excluded.website, ${outreachLeads.website})`,
          memberCount: sql`coalesce(excluded.member_count, ${outreachLeads.memberCount})`,
          status: "draft",
          approvedAt: null,
          approvedBy: null,
          updatedAt: new Date(),
        },
        setWhere: sql`${outreachLeads.status} in ('draft', 'approved')`,
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    for (const r of rows) (r.inserted ? created++ : updated++);
  }

  return c.json({
    created,
    updated,
    unchanged: result.leads.length - created - updated - skippedDeclined,
    skippedDeclined,
    skippedNoEmail: result.skippedNoEmail,
    skippedNoName: result.skippedNoName,
    duplicatesInFile: result.duplicatesInFile,
  });
});

const LeadPatchSchema = z.object({
  orgName: z.string().trim().min(1).max(200).optional(),
  contactName: z.string().trim().max(160).nullable().optional(),
  email: z.string().trim().toLowerCase().email().max(255).optional(),
  website: z.string().trim().max(300).nullable().optional(),
  memberCount: z.number().int().min(1).max(999_999).nullable().optional(),
  packagesPerMember: z.number().int().min(1).max(100).optional(),
  packagePriceKr: z.number().int().min(1).max(100_000).optional(),
  subjectOverride: z.string().trim().max(300).nullable().optional(),
  bodyOverride: z.string().trim().max(20_000).nullable().optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(MANUAL_STATUSES).optional(),
});

outreach.patch("/leads/:id", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
  const [found] = await loadLeads(c, g.session, [c.req.param("id")]);
  if (!found) return c.json({ error: outreachText(resolveUiLocale(c), "unknownLead") }, 404);
  const parsed = LeadPatchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: outreachText(resolveUiLocale(c), "invalidDetails") }, 400);
  const patch = parsed.data;

  const contentChanged = Object.keys(patch).some((k) => k !== "note" && k !== "status");
  const locked = ["sent", "sending", "replied", "meeting", "declined"].includes(found.lead.status);
  if (contentChanged && locked) {
    return c.json({ error: outreachText(resolveUiLocale(c), "alreadySent") }, 409);
  }
  // Ett nej kan komma per telefon före utskicket, och ett felklick går att ångra då.
  const unsentDeclined = found.lead.status === "declined" && !found.lead.sentAt;
  if (patch.status === "draft" && found.lead.status !== "approved" && found.lead.status !== "failed" && !unsentDeclined) {
    return c.json({ error: outreachText(resolveUiLocale(c), "onlyApprovedToDraft") }, 409);
  }
  // Nejet stoppade adressen hos alla avsändare. Att ångra det släpper den hos
  // alla, så det får inte ta bort ett nej som någon annan har fått.
  const undoesDecline = patch.status === "draft" && unsentDeclined;
  if (undoesDecline) {
    const sameAddress = await db
      .select({
        senderId: outreachLeads.senderId,
        status: outreachLeads.status,
        sentAt: outreachLeads.sentAt,
      })
      .from(outreachLeads)
      .where(sql`lower(${outreachLeads.email}) = ${found.lead.email.toLowerCase()}`);
    if (sameAddress.some((r) => r.sentAt && ["declined", "replied", "meeting"].includes(r.status))) {
      return c.json({ error: outreachText(resolveUiLocale(c), "alreadyReplied") }, 409);
    }
    const others = sameAddress.some((r) => r.senderId !== found.lead.senderId && r.status === "declined");
    if (others && !MANAGER_ROLES.has(g.session.role)) {
      return c.json(
        { error: outreachText(resolveUiLocale(c), "severalSenders") },
        409
      );
    }
  }
  if (patch.status === "declined" && found.lead.status === "sending") {
    return c.json({ error: outreachText(resolveUiLocale(c), "beingSent") }, 409);
  }
  if (patch.status && patch.status !== "draft" && patch.status !== "declined" && !found.lead.sentAt) {
    return c.json({ error: outreachText(resolveUiLocale(c), "notSentYet") }, 409);
  }

  if (patch.website) {
    const website = parseWebsite(patch.website);
    if (!website) return c.json({ error: outreachText(resolveUiLocale(c), "badWebsite") }, 400);
    patch.website = website;
  }

  const restoredStatus = sql<string>`case when ${outreachLeads.lastError} is null then 'draft' else 'failed' end`;
  const [row] = await db
    .update(outreachLeads)
    .set({
      ...patch,
      ...(patch.website === "" ? { website: null } : {}),
      ...(patch.subjectOverride === "" ? { subjectOverride: null } : {}),
      ...(patch.bodyOverride === "" ? { bodyOverride: null } : {}),
      // Ändrat innehåll måste godkännas igen.
      ...(contentChanged && found.lead.status === "approved"
        ? { status: "draft", approvedAt: null, approvedBy: null }
        : {}),
      ...(patch.status === "draft" || patch.status === "declined" ? { approvedAt: null, approvedBy: null } : {}),
      // Ett mejl som inte gick fram innan nejet ska kontrolleras igen.
      ...(undoesDecline ? { status: restoredStatus } : {}),
      updatedAt: new Date(),
    })
    // Utskicket kan ha tagit raden sedan den lästes.
    .where(and(eq(outreachLeads.id, found.lead.id), eq(outreachLeads.status, found.lead.status)))
    .returning();
  if (!row) return c.json({ error: outreachText(resolveUiLocale(c), "rowChanged") }, 409);
  // Nejet gäller adressen: väntande mejl till den stoppas hos alla avsändare.
  if (patch.status === "declined") {
    await db
      .update(outreachLeads)
      .set({ status: "declined", approvedAt: null, approvedBy: null, updatedAt: new Date() })
      .where(
        and(
          sql`lower(${outreachLeads.email}) = ${found.lead.email.toLowerCase()}`,
          isNull(outreachLeads.sentAt),
          inArray(outreachLeads.status, ["draft", "approved", "failed"])
        )
      );
  } else if (undoesDecline) {
    await db
      .update(outreachLeads)
      .set({ status: restoredStatus, updatedAt: new Date() })
      .where(
        and(
          sql`lower(${outreachLeads.email}) = ${found.lead.email.toLowerCase()}`,
          isNull(outreachLeads.sentAt),
          eq(outreachLeads.status, "declined")
        )
      );
  }
  return c.json({ lead: serializeLead(found.sender, row, resolveUiLocale(c)) });
});

outreach.delete("/leads/:id", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
  const [found] = await loadLeads(c, g.session, [c.req.param("id")]);
  if (!found) return c.json({ error: outreachText(resolveUiLocale(c), "unknownLead") }, 404);
  if (found.lead.sentAt) return c.json({ error: outreachText(resolveUiLocale(c), "sentNotRemoved") }, 409);
  if (found.lead.status === "declined") {
    return c.json({ error: outreachText(resolveUiLocale(c), "declinedKept") }, 409);
  }
  await db.delete(outreachLeads).where(eq(outreachLeads.id, found.lead.id));
  return c.json({ ok: true });
});

outreach.get("/leads/:id/preview", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "demoDenied") }, 403);
  const [found] = await loadLeads(c, g.session, [c.req.param("id")]);
  if (!found) return c.json({ error: outreachText(resolveUiLocale(c), "unknownLead") }, 404);
  const mail = render(found.sender, found.lead);
  return c.json({
    from: `${found.sender.name} <${found.sender.email}>`,
    to: found.lead.email,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    missing: missingText(resolveUiLocale(c), mail.missing),
    subjectTemplate: found.lead.subjectOverride ?? found.sender.subjectTemplate,
    bodyTemplate: found.lead.bodyOverride ?? found.sender.bodyTemplate,
    hasOverride: Boolean(found.lead.subjectOverride || found.lead.bodyOverride),
  });
});

const IdsSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(2000) });

outreach.post("/leads/approve", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
  const parsed = IdsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: outreachText(resolveUiLocale(c), "noneSelected") }, 400);
  const found = await loadLeads(c, g.session, parsed.data.ids);
  const declined = await declinedEmails(found.map((r) => r.lead.email));
  const ready = found
    .filter((r) => !declined.has(r.lead.email.toLowerCase()))
    .filter((r) => (r.lead.status === "draft" || r.lead.status === "failed") && render(r.sender, r.lead).missing.length === 0)
    .map((r) => r.lead.id);
  if (ready.length) {
    await db
      .update(outreachLeads)
      .set({ status: "approved", approvedAt: new Date(), approvedBy: g.session.userId, lastError: null, updatedAt: new Date() })
      .where(inArray(outreachLeads.id, ready));
  }
  return c.json({ approved: ready.length, skipped: parsed.data.ids.length - ready.length });
});

// ── Utskick ──────────────────────────────────────────────────────

/** Tar nästa godkända rad. Två samtidiga utskick kan aldrig få samma rad. */
export async function claimNextApproved(senderId: string): Promise<Lead | null> {
  const [lead] = await db
    .update(outreachLeads)
    .set({ status: "sending", updatedAt: new Date() })
    .where(
      and(
        eq(outreachLeads.status, "approved"),
        eq(
          outreachLeads.id,
          sql`(select ${outreachLeads.id} from ${outreachLeads}
               where ${outreachLeads.senderId} = ${senderId} and ${outreachLeads.status} = 'approved'
               order by ${outreachLeads.approvedAt} asc
               limit 1 for update skip locked)`
        )
      )
    )
    .returning();
  return lead ?? null;
}

outreach.post("/senders/:id/send", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "forbidden") }, 403);
  const sender = await loadSender(c, g.session, c.req.param("id"));
  if (sender instanceof Response) return sender;
  if (!emailEnabled()) {
    return c.json({ error: outreachText(resolveUiLocale(c), "emailPaused"), code: "EMAIL_PAUSED" }, 409);
  }

  // Ett utskick i taget per avsändare. Dagstaket räknas en gång per körning,
  // så två samtidiga körningar (två flikar, ett dubbelklick) kunde annars
  // skicka en hel omgång var över taket.
  const lockKey = `outreach:send:${sender.id}`;
  const lockToken = randomBytes(12).toString("hex");
  let locked: "OK" | null = "OK";
  try {
    locked = (await redis.set(lockKey, lockToken, "EX", SEND_LOCK_TTL_S, "NX")) as "OK" | null;
  } catch (err) {
    log.error({ err, senderId: sender.id }, "outreach send lock unavailable (redis)");
    if (process.env.NODE_ENV === "production") {
      return c.json({ error: outreachText(resolveUiLocale(c), "sendUnavailable") }, 503);
    }
  }
  if (locked === null) {
    return c.json(
      { error: outreachText(resolveUiLocale(c), "sendInProgress"), code: "SEND_IN_PROGRESS" },
      409
    );
  }
  try {
    return await sendBatch(c, sender);
  } finally {
    // Släpp bara vårt eget lås. Har det hunnit löpa ut och tagits av en annan
    // körning ska den få behålla det.
    await redis
      .get(lockKey)
      .then((held) => (held === lockToken ? redis.del(lockKey) : 0))
      .catch(() => {});
  }
});

/** Skickar nästa omgång godkända rader, upp till dagstaket. Anropas med avsändarens lås taget. */
async function sendBatch(c: Context, sender: Sender): Promise<Response> {
  const remaining = Math.max(0, sender.dailyCap - (await sentToday(sender.id)));
  if (remaining === 0) {
    return c.json({ sent: 0, failed: 0, remainingToday: 0, more: false, capReached: true });
  }

  // Rader som fastnat i "sending" (processen dog mitt i) skickas inte om
  // automatiskt — mejlet kan ha gått iväg. En människa får kolla och godkänna igen.
  await db
    .update(outreachLeads)
    .set({
      status: "failed",
      lastError: SEND_INTERRUPTED,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(outreachLeads.senderId, sender.id),
        eq(outreachLeads.status, "sending"),
        sql`${outreachLeads.updatedAt} < now() - interval '10 minutes'`
      )
    );

  const take = Math.min(SEND_BATCH, remaining);
  const startedAt = Date.now();
  const emailSender = getEmailSender();
  let sent = 0;
  let failed = 0;
  let claimedAny = false;
  for (let i = 0; i < take && Date.now() - startedAt < SEND_BUDGET_MS; i++) {
    const lead = await claimNextApproved(sender.id);
    if (!lead) break;
    claimedAny = true;
    if ((await declinedEmails([lead.email])).size > 0) {
      await db
        .update(outreachLeads)
        .set({ status: "declined", approvedAt: null, approvedBy: null, updatedAt: new Date() })
        .where(eq(outreachLeads.id, lead.id));
      continue;
    }
    const mail = render(sender, lead);
    if (mail.missing.length) {
      await db
        .update(outreachLeads)
        .set({ status: "failed", lastError: mail.missing.join(", "), updatedAt: new Date() })
        .where(eq(outreachLeads.id, lead.id));
      failed++;
      continue;
    }
    const result: SendEmailResult = await emailSender
      .sendEmail({
        to: lead.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        from: `${sender.name} <${sender.email}>`,
        replyTo: sender.email,
      })
      .catch((err: unknown) => ({ success: false, error: (err as Error)?.message }));

    if (isRealEmailSend(result)) {
      await db
        .update(outreachLeads)
        .set({ status: "sent", sentAt: new Date(), providerId: result.id ?? null, lastError: null, updatedAt: new Date() })
        .where(eq(outreachLeads.id, lead.id));
      sent++;
    } else {
      const reason =
        result.mocked ? SEND_PAUSED_REASON : (result.error ?? SEND_UNKNOWN_REASON).slice(0, 500);
      await db
        .update(outreachLeads)
        .set({ status: "failed", lastError: reason, updatedAt: new Date() })
        .where(eq(outreachLeads.id, lead.id));
      failed++;
      log.warn({ leadId: lead.id, reason }, "Outreach mail not sent");
    }
    await new Promise((r) => setTimeout(r, 600));
  }

  const [left] = await db
    .select({ n: count() })
    .from(outreachLeads)
    .where(and(eq(outreachLeads.senderId, sender.id), eq(outreachLeads.status, "approved")));
  const remainingToday = Math.max(0, remaining - sent);
  return c.json({
    sent,
    failed,
    remainingToday,
    more: (left?.n ?? 0) > 0 && remainingToday > 0 && claimedAny,
    capReached: remainingToday === 0,
  });
}

// ── Export ───────────────────────────────────────────────────────

outreach.get("/senders/:id/export", async (c) => {
  const g = await guard(c);
  if (!g.ok) return g.res;
  if (isDemoSession(g.session)) return c.json({ error: outreachText(resolveUiLocale(c), "demoDenied") }, 403);
  const sender = await loadSender(c, g.session, c.req.param("id"));
  if (sender instanceof Response) return sender;
  const rows = await db
    .select()
    .from(outreachLeads)
    .where(eq(outreachLeads.senderId, sender.id))
    .orderBy(asc(outreachLeads.orgName));
  // Länken öppnas utan språkhuvud, så språket följer med i adressen.
  const queryLocale = c.req.query("locale");
  const locale: UiLocale = isLocale(queryLocale) ? queryLocale : "sv";
  const buf = await buildExport(
    sender.name,
    rows.map((l) => {
      const calc = calculateLead(l);
      return {
        orgName: l.orgName,
        contactName: l.contactName,
        email: l.email,
        website: l.website,
        memberCount: l.memberCount,
        totalKr: calc?.totalKr ?? null,
        associationKr: calc?.associationKr ?? null,
        proposalUrl: proposalUrl(l.token),
        status: statusLabels(locale)[l.status] ?? l.status,
        sentAt: l.sentAt,
        proposalOpenCount: l.proposalOpenCount,
        proposalOpenedAt: l.proposalOpenedAt,
        note: l.note,
      };
    }),
    locale
  );
  const file = `leads-${sender.name.toLowerCase().replace(/[^a-z0-9åäö]+/g, "-")}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(file)}"`,
      "Cache-Control": "no-store",
    },
  });
});

// ── Förslagslänken (publik) ──────────────────────────────────────

const BOT_UA =
  /bot|crawl|spider|slurp|headless|preview|scanner|safelinks|proofpoint|mimecast|barracuda|curl|wget|python|node-fetch|axios|go-http|java\//i;

outreach.get("/p/:token", async (c) => {
  const token = c.req.param("token");
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(token)) return c.json({ error: "NOT_FOUND" }, 404);
  const [lead] = await db.select().from(outreachLeads).where(eq(outreachLeads.token, token)).limit(1);
  if (!lead) return c.json({ error: "NOT_FOUND" }, 404);

  const ua = c.req.header("user-agent") ?? "";
  if (ua && !BOT_UA.test(ua)) {
    await db
      .update(outreachLeads)
      .set({ proposalOpenCount: sql`${outreachLeads.proposalOpenCount} + 1`, proposalOpenedAt: new Date() })
      .where(eq(outreachLeads.id, lead.id))
      .catch((err) => log.warn({ err }, "Failed to record proposal open"));
  }

  const calc = calculateLead(lead);
  let host: string | null = null;
  try {
    host = lead.website ? new URL(lead.website).host.replace(/^www\./, "") : null;
  } catch {
    host = null;
  }
  return c.json({ orgName: lead.orgName, website: host, goalKr: calc?.associationKr ?? null });
});
