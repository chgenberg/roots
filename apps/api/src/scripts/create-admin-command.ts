/**
 * Logiken bakom `pnpm admin:create`, skild från startfilen så att den går
 * att testa. Returnerar raderna som ska skrivas ut. Lösenord och hashar
 * finns aldrig bland dem: kontot skapas utan lösenord, och det enda känsliga
 * som skrivs ut är engångslänken.
 */

import { resolveCanonicalSiteUrl } from "@roots/contracts";
import { sql } from "drizzle-orm";
import { db } from "@roots/db";
import { users } from "@roots/db/schema";
import {
  ADMIN_SCRIPT_LINK_TTL_S,
  AdminAccountError,
  createInternalAdminInvite,
  normalizeAdminEmail,
  normalizeAdminName,
  reissueInternalAdminInvite,
  type AdminAccountErrorCode,
  type AdminInvite,
} from "../lib/admin-accounts";
import { auditLog } from "../lib/audit";

export interface CreateAdminResult {
  exitCode: 0 | 1 | 2;
  lines: string[];
}

type Env = Record<string, string | undefined>;

const USAGE = [
  "Användning:",
  '  pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn"            (torrkörning)',
  '  pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn" --apply    (skapar kontot)',
  "  pnpm admin:create --email fornamn@roots.nu --ny-lank --apply                     (ny länk till ett konto som inte valt lösenord)",
];

const ERROR_TEXT: Record<AdminAccountErrorCode, string> = {
  invalid_email: "E-postadressen är inte giltig.",
  invalid_name: "Namn saknas eller är för långt.",
  email_not_allowed: "Den e-postadressen kan inte få ett adminkonto (demo- eller systemadress).",
  account_exists: "Det finns redan ett konto med den e-postadressen. Inget ändrades.",
  not_found: "Det finns inget adminkonto med den e-postadressen.",
  already_active: "Kontot har redan ett lösenord. Använd Glömt lösenord på inloggningssidan. Inget ändrades.",
  account_disabled: "Kontot är avstängt. Slå på det igen från portalen under Inställningar. Inget ändrades.",
  demo_account: "Det där är ett demokonto. Inget ändrades.",
  cannot_disable_self: "Inget ändrades.",
  last_admin: "Inget ändrades.",
  actor_not_active: "Inget ändrades.",
  deletion_pending: "Inget ändrades.",
};

function readFlag(argv: string[], name: string): string | null {
  const i = argv.indexOf(name);
  if (i < 0) return null;
  const value = argv[i + 1];
  return value && !value.startsWith("--") ? value : "";
}

function describeDatabase(env: Env): { label: string; local: boolean } | null {
  try {
    const url = new URL(env.DATABASE_URL ?? "");
    const local = ["localhost", "127.0.0.1", "::1", "[::1]", ""].includes(url.hostname);
    return { label: `${url.hostname || "lokal socket"}${url.pathname}`, local };
  } catch {
    return null;
  }
}

function hasSigningSecret(env: Env): boolean {
  const secret = env.PASSWORD_RESET_TOKEN_SECRET || env.SESSION_SECRET;
  return !!secret && secret.length >= 16;
}

function linkLines(invite: AdminInvite): string[] {
  const until = invite.expiresAt.toLocaleTimeString("sv-SE", {
    timeZone: "Europe/Stockholm",
    hour: "2-digit",
    minute: "2-digit",
  });
  return [
    `Engångslänk (gäller till kl. ${until}, ${Math.round(ADMIN_SCRIPT_LINK_TTL_S / 60)} minuter, en gång):`,
    "",
    `  ${invite.inviteUrl}`,
    "",
    "Nästa steg: öppna länken, välj lösenord och logga in. Tvåfaktor går att slå på under Inställningar.",
    "Hinner länken gå ut: kör samma kommando igen med --ny-lank i stället för --name.",
  ];
}

export async function runCreateAdminCommand(
  argv: string[],
  env: Env = process.env
): Promise<CreateAdminResult> {
  const email = normalizeAdminEmail(readFlag(argv, "--email"));
  const name = normalizeAdminName(readFlag(argv, "--name"));
  const site = readFlag(argv, "--site");
  const newLink = argv.includes("--ny-lank");
  const apply = argv.includes("--apply");

  if (argv.includes("--help") || !email || (!newLink && !name)) {
    return { exitCode: 2, lines: USAGE };
  }

  const database = describeDatabase(env);
  if (!database) {
    return { exitCode: 2, lines: ["DATABASE_URL saknas eller går inte att tolka."] };
  }
  const lines = [`Databas: ${database.label}`];

  // Länken signeras med samma hemlighet som API:t använder. Utan den skulle
  // kontot skapas men länken inte gå att lösa in.
  if (!database.local && !hasSigningSecret(env)) {
    return {
      exitCode: 2,
      lines: [
        ...lines,
        "Databasen är inte lokal, och varken PASSWORD_RESET_TOKEN_SECRET eller SESSION_SECRET finns i miljön.",
        "Länken måste signeras med samma hemlighet som API:t har. Se docs/runbooks/adminkonton.md. Inget ändrades.",
      ],
    };
  }

  const siteUrl =
    site || resolveCanonicalSiteUrl(database.local ? env : { ...env, NODE_ENV: "production" });

  if (!apply) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1);
    lines.push(
      newLink
        ? existing
          ? `Torrkörning: ${email} skulle få en ny engångslänk om kontot är ett adminkonto som inte valt lösenord.`
          : `Torrkörning: det finns inget konto för ${email}.`
        : existing
          ? `Torrkörning: det finns redan ett konto för ${email}. Inget skulle skapas.`
          : `Torrkörning: ${email} (${name}) skulle skapas som INTERNAL_ADMIN utan lösenord.`,
      `Länken skulle peka på ${siteUrl}.`,
      "Inget ändrades. Kör igen med --apply."
    );
    return { exitCode: 0, lines };
  }

  try {
    if (newLink) {
      const invite = await reissueInternalAdminInvite({
        email,
        ttlSeconds: ADMIN_SCRIPT_LINK_TTL_S,
        reviveDisabled: false,
        siteUrl,
      });
      await auditLog({
        action: "admin.account.link_reissued_by_script",
        entityType: "user",
        entityId: invite.account.id,
        meta: { email: invite.account.email, source: "script" },
      });
      lines.push(`Ny länk till ${invite.account.email}. Den gamla länken gäller inte längre.`, ...linkLines(invite));
      return { exitCode: 0, lines };
    }

    const invite = await createInternalAdminInvite({
      email,
      name,
      ttlSeconds: ADMIN_SCRIPT_LINK_TTL_S,
      siteUrl,
    });
    await auditLog({
      action: "admin.account.created_by_script",
      entityType: "user",
      entityId: invite.account.id,
      meta: { email: invite.account.email, source: "script" },
    });
    lines.push(
      `Konto skapat: ${invite.account.email} (${invite.account.name}), roll INTERNAL_ADMIN, utan lösenord.`,
      ...linkLines(invite)
    );
    return { exitCode: 0, lines };
  } catch (err) {
    if (err instanceof AdminAccountError) {
      return { exitCode: 1, lines: [...lines, ERROR_TEXT[err.code]] };
    }
    throw err;
  }
}
