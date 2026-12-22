// Les interdits des agents qui travaillent sur Echo, vérifiés avant chaque outil (branché dans .claude/settings.json).
// « deny » : jamais. « ask » : seulement avec le oui de la personne, même en mode automatique.
// Un garde-fou contre l'erreur, pas une prison : un script peut toujours le contourner. Les contrôles des propositions restent derrière.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const KORAHOME = "ffnmyfrzqvhvafnxvyxx"; // une autre app, avec de vraies données
const PERMIS = join(dirname(fileURLToPath(import.meta.url)), "../../scripts/paquets-permis.json");
const EN_LIGNE = new Set(["main", "base-app-aujourdhui"]);
const lirePermis = () => JSON.parse(readFileSync(PERMIS, "utf8"));
const brancheDe = (dossier) => execFileSync("git", ["branch", "--show-current"], { cwd: dossier, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

// Le SQL sans ses textes ni ses commentaires, lus ensemble de gauche à droite (un « -- » dans un texte n'est pas un commentaire).
const sqlNu = (q) => q.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === "'" ? "''" : m[0] === '"' ? m : " "));
// Ce qui suit un « delete » ou un « update », jusqu'à la fin de la demande ou de sa parenthèse.
function suite(s, i) {
  let p = 0, j = i;
  for (; j < s.length; j++) { if (s[j] === "(") p++; else if (s[j] === ")" && --p < 0) break; else if (s[j] === ";") break; }
  return s.slice(i, j);
}
const sansParentheses = (s) => { let avant; do { avant = s; s = s.replace(/\([^()]*\)/g, " "); } while (s !== avant); return s; };
function jugerSql(q) {
  const s = sqlNu(q);
  if (/\bdrop\s+(table|schema|database)\b|(^|;|\bbegin\b|\bthen\b|\bas\b|\$\w*\$)\s*truncate\b/i.test(s)) return ["ask", "Cette demande efface une table entière de la vraie base d'Echo."];
  // « for update to », « on update cascade », « do update set », « or update on » : des règles ou des déclencheurs, pas une demande.
  for (const m of s.matchAll(/\bdelete\s+from\b|(?<!\b(?:for|on|or|before|after|do|instead\s+of)\s+)\bupdate\s+(?=[\w".]+[\s\S]*?\bset\b)/gi))
    if (!/\bwhere\b/i.test(sansParentheses(suite(s, m.index)))) return ["ask", "Cette demande touche toutes les lignes d'une table de la vraie base d'Echo."];
  return null;
}

// Les mots d'une commande, sans guillemets ni parenthèses autour.
const mots = (c) => c.split(/\s+/).map((m) => m.replace(/^[("'{]+|["')}]+$/g, "")).filter(Boolean);
const INSTALLER = new Set(["install", "i", "in", "ins", "inst", "insta", "instal", "isnt", "isnta", "isntal", "isntall", "add", "a"]);
const AVEC_VALEUR = new Set(["-C", "-c", "--git-dir", "--work-tree", "-o", "--push-option", "--repo", "--prefix", "-w", "--workspace", "--registry", "--tag"]);
const EXECUTER = new Set(["npx", "bunx", "pnpx"]);
const OUTILS_NPX = new Set(["modern-web-guidance", "tsc", "oxlint", "vite", "vitest", "playwright", "axe"]); // déjà installés, ou permis par CLAUDE.md

function jugerPush(m, branche) {
  const args = [];
  for (let i = m.indexOf("push") + 1; i < m.length; i++) {
    if (/^(--all|--mirror|--branches)$/.test(m[i])) return true;
    if (/^\d?>|^</.test(m[i])) break;
    if (AVEC_VALEUR.has(m[i])) i++; else if (!m[i].startsWith("-")) args.push(m[i]);
  }
  const cibles = args.slice(1).map((r) => r.replace(/^\+/, "").split(":").pop().replace(/^refs\/heads\//, ""));
  return (cibles.length ? cibles : ["HEAD"]).some((b) => EN_LIGNE.has(b === "HEAD" || b === "@" ? branche() : b));
}
function inconnusDe(specs, permis) {
  return specs.filter((a) => !/^(\.|\/|~|file:)/.test(a)).filter((a) => {
    const nom = a.replace(/(.)@.*$/, "$1");
    return /@npm:|^(https?|git|github|npm)\b.*[:/]/.test(a) || !Object.hasOwn(permis, nom);
  });
}

// Lancer un paquet sans l'installer, et « npm create x » qui télécharge et lance create-x.
const LANCER = new Set(["exec", "x", "dlx"]);
const CREER = new Set(["create", "init", "innit"]);
const paquetCree = (nom) => {
  const [, portee, reste = ""] = /^(@[^/@]+)\/?(.*)$/.exec(nom) ?? [];
  if (!portee) return `create-${nom}`;
  return !reste || reste.startsWith("@") ? `${portee}/create${reste}` : `${portee}/create-${reste}`;
};

export function juger(outil, entree, { permis = lirePermis, branche = brancheDe, dossier = process.cwd() } = {}) {
  const supabase = /^mcp__.*supabase.*__/i.test(outil);
  if ((supabase || outil === "Bash") && JSON.stringify(supabase ? entree : entree.command ?? "").includes(KORAHOME) && (supabase || /supabase|psql|curl|wget|fetch|postgres/i.test(entree.command)))
    return ["deny", "Le projet Supabase « korahome » est une autre app avec de vraies données : on n'y touche jamais."];
  if (supabase) {
    if (/__pause_project$/.test(outil)) return ["deny", "Mettre la base en pause couperait Echo pour Dany et Sarah."];
    return jugerSql(String(entree.query ?? ""));
  }
  if (outil !== "Bash") return null;
  let ici = dossier;
  for (const c of String(entree.command ?? "").replace(/\\\n/g, " ").split(/&&|\|\||[;|\n]/)) {
    const m = mots(c);
    if (m[0] === "cd" && m[1]) { ici = join(m[1].startsWith("/") ? "/" : ici, m[1]); continue; }
    const git = m.findIndex((x) => /(^|\/)git$/.test(x));
    // La sous-commande de git : le premier mot qui n'est pas une option (« git commit -m push » n'est pas un push).
    let sous = git + 1;
    while (git >= 0 && sous < m.length && m[sous].startsWith("-")) sous += AVEC_VALEUR.has(m[sous]) ? 2 : 1;
    if (git >= 0 && git <= 4 && m[sous] === "push") {
      const c2 = m.indexOf("-C", git);
      const ou = c2 > 0 && c2 < sous ? join(m[c2 + 1].startsWith("/") ? "/" : ici, m[c2 + 1]) : ici;
      if (jugerPush(m.slice(sous), () => { try { return branche(ou); } catch { return ""; } })) return ["deny", "Pousser sur cette branche met l'app en ligne sans contrôle : passer par une proposition (pull request)."];
    }
    const npm = m.findIndex((x) => /(^|\/)(npm|pnpm|yarn|bun)$/.test(x));
    let specs = null;
    if (npm >= 0 && npm <= 4) {
      const reste = [];
      for (let i = npm + 1; i < m.length; i++) {
        if (/^\d?>|^</.test(m[i]) || (m[i] === "--" && !LANCER.has(reste[0]))) break;
        if (AVEC_VALEUR.has(m[i])) i++; else if (!m[i].startsWith("-")) reste.push(m[i]);
      }
      const global = m.some((x) => x === "-g" || x === "--global");
      if (INSTALLER.has(reste[0]) && !global) specs = reste.slice(1);
      else if (CREER.has(reste[0]) && reste[1]) specs = [paquetCree(reste[1])];
      else if (LANCER.has(reste[0]) && reste[1]) specs = OUTILS_NPX.has(reste[1].replace(/(.)@.*$/, "$1")) ? [] : [reste[1]];
    }
    const npx = m.findIndex((x) => EXECUTER.has(x));
    if (npx >= 0 && npx <= 4) {
      const nom = m.slice(npx + 1).find((x) => !x.startsWith("-"));
      if (nom && !OUTILS_NPX.has(nom.replace(/(.)@.*$/, "$1"))) specs = [nom];
    }
    if (specs?.length) {
      const inconnus = inconnusDe(specs, permis());
      if (inconnus.length) return ["deny", `Paquet inconnu d'Echo : ${inconnus.join(", ")}. Vérifier sur npmjs.com que c'est le bon (auteur, âge, téléchargements), l'écrire avec sa raison dans scripts/paquets-permis.json, puis l'installer.`];
    }
  }
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let v;
  try {
    const { tool_name, tool_input, cwd } = JSON.parse(readFileSync(0, "utf8"));
    v = juger(tool_name ?? "", tool_input ?? {}, { dossier: cwd || process.cwd() });
  } catch (e) {
    // Un garde-fou cassé ne laisse pas passer en silence : la personne décide.
    v = ["ask", `Le garde-fou d'Echo n'a pas pu vérifier cette demande (${e instanceof Error ? e.message : e}).`];
  }
  if (v) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: v[0], permissionDecisionReason: v[1] } }));
}
