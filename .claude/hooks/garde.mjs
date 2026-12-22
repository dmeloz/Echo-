// Les interdits des agents qui travaillent sur Echo, vérifiés avant chaque outil (branché dans .claude/settings.json).
// « deny » : jamais. « ask » : seulement avec le oui de la personne, même en mode automatique.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const KORAHOME = "ffnmyfrzqvhvafnxvyxx"; // une autre app, avec de vraies données
const PERMIS = join(dirname(fileURLToPath(import.meta.url)), "../../scripts/paquets-permis.json");

export function juger(outil, entree, permis) {
  if (/^mcp__.*supabase.*__/i.test(outil)) {
    if (JSON.stringify(entree).includes(KORAHOME)) return ["deny", "Le projet Supabase « korahome » est une autre app avec de vraies données : on n'y touche jamais."];
    if (/__pause_project$/.test(outil)) return ["deny", "Mettre la base en pause couperait Echo pour Dany et Sarah."];
    const sql = String(entree.query ?? "").replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/'(?:[^']|'')*'/g, "''");
    if (/\bdrop\s+(table|schema|database)\b|(^|;|\bbegin\b|\bthen\b|\bas\b)\s*truncate\b/i.test(sql)) return ["ask", "Cette demande efface une table entière de la vraie base d'Echo."];
    if (sql.split(";").some((d) => /\b(delete\s+from|update\s+[\w."]+\s+set)\b/i.test(d) && !/\bwhere\b/i.test(d))) return ["ask", "Cette demande touche toutes les lignes d'une table de la vraie base d'Echo."];
    return null;
  }
  if (outil !== "Bash") return null;
  for (const c of String(entree.command ?? "").split(/&&|\|\||[;|\n]/).map((x) => x.trim())) {
    if (/^(\w+=\S+\s+)*git\b.*\spush\b/.test(c) && /[\s:](refs\/heads\/)?(main|base-app-aujourdhui)(\s|$)/.test(c)) return ["deny", "Pousser sur cette branche met l'app en ligne sans contrôle : passer par une proposition (pull request)."];
    const m = /^(?:\w+=\S+\s+)*npm\s+(?:install|i|add)\s+(.*)$/.exec(c);
    if (!m || /(^|\s)(-g|--global|--prefix)\b/.test(m[1])) continue;
    const inconnus = m[1].split(/\s+/).filter((a) => a && !/^(-|\d?>|\/|\.)/.test(a)).map((a) => a.replace(/^["']|["']$/g, "").replace(/(.)@.*$/, "$1")).filter((nom) => !permis[nom]);
    if (inconnus.length) return ["deny", `Paquet inconnu d'Echo : ${inconnus.join(", ")}. Vérifier sur npmjs.com que c'est le bon (auteur, âge, téléchargements), l'écrire avec sa raison dans scripts/paquets-permis.json, puis l'installer.`];
  }
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { tool_name, tool_input } = JSON.parse(readFileSync(0, "utf8"));
  const v = juger(tool_name ?? "", tool_input ?? {}, JSON.parse(readFileSync(PERMIS, "utf8")));
  if (v) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: v[0], permissionDecisionReason: v[1] } }));
}
