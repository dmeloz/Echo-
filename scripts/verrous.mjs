// Les verrous de la base (npm run verrous) : rejoue toutes les migrations sur un Postgres vide et jetable, puis essaie d'entrer
// chez les autres (supabase/essais/verrous.sql). Ne touche jamais la vraie base. Demande les programmes de PostgreSQL 15 ou plus
// (déjà là sur les machines de GitHub).
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const RACINE = "/usr/lib/postgresql";
const version = existsSync(RACINE) ? readdirSync(RACINE).map(Number).filter((v) => v >= 15).sort((a, b) => b - a)[0] : undefined;
if (!version) { console.error("PostgreSQL 15 ou plus est introuvable (dossier /usr/lib/postgresql)."); process.exit(1); }
const prog = (p) => join(RACINE, String(version), "bin", p);

// Postgres refuse de tourner en administrateur : dans ce cas, on passe par le compte « postgres ».
const racine = process.getuid?.() === 0;
const lancer = (p, args, input) => execFileSync(racine ? "runuser" : prog(p), racine ? ["-u", "postgres", "--", prog(p), ...args] : args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], cwd: "/tmp" });

const dossier = mkdtempSync("/tmp/echo-verrous-");
if (racine) execFileSync("chown", ["postgres", dossier]); else chmodSync(dossier, 0o700);
const base = join(dossier, "base");
const sql = (nom, texte) => {
  try { lancer("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-h", dossier, "-U", "postgres", "-d", "postgres", "-f", "-"], texte); }
  catch (e) { throw new Error(`${nom} : ${String(e.stderr || e.message).trim()}`); }
};

let code = 0;
try {
  lancer("initdb", ["-D", base, "-U", "postgres", "-A", "trust", "--no-sync"]);
  // Seulement un fichier local dans le dossier jetable : rien n'écoute sur le réseau.
  lancer("pg_ctl", ["-D", base, "-w", "-l", join(dossier, "journal"), "-o", `-k ${dossier} -c listen_addresses='' -c fsync=off`, "start"]);
  sql("socle.sql", readFileSync("supabase/essais/socle.sql", "utf8"));
  const migrations = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
  // pg_cron et pg_net n'existent que chez Supabase : le socle en tient lieu.
  for (const f of migrations) sql(f, readFileSync(join("supabase/migrations", f), "utf8").replace(/^create extension if not exists pg_(cron|net)\b.*;$/gm, ""));
  sql("verrous.sql", readFileSync("supabase/essais/verrous.sql", "utf8"));
  console.log(`Verrous de la base : tout est bon (${migrations.length} migrations rejouées).`);
} catch (e) {
  console.error(`Verrous de la base : ${e.message}`);
  code = 1;
} finally {
  try { lancer("pg_ctl", ["-D", base, "-m", "immediate", "stop"]); } catch { /* pas démarré */ }
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
