/**
 * Skapar ett personligt adminkonto (INTERNAL_ADMIN) utan lösenord och skriver
 * ut en engångslänk där personen väljer sitt lösenord. Tvåfaktor slås på vid
 * första inloggningen. Skriver aldrig över ett konto som redan finns.
 *
 *   pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn"
 *   pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn" --apply
 *   pnpm admin:create --email fornamn@roots.nu --ny-lank --apply
 *
 * Utan --apply ändras ingenting. Körning mot produktion: docs/runbooks/adminkonton.md.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

// @roots/db kastar vid import utan DATABASE_URL. Lokalt läses rot-.env; en
// DATABASE_URL som redan finns i miljön gäller alltid före filen.
if (!process.env.DATABASE_URL && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(resolve(REPO_ROOT, ".env"));
  } catch {
    // Ingen .env: felet nedan säger vad som saknas.
  }
}

async function main(): Promise<number> {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL saknas.");
    return 2;
  }
  const { runCreateAdminCommand } = await import("./create-admin-command");
  const result = await runCreateAdminCommand(process.argv.slice(2));
  for (const line of result.lines) console.log(line);
  return result.exitCode;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
