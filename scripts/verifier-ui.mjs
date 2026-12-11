// Vérification automatique avant chaque version (lancée par la mise en ligne).
// Tient les règles d'interface et de modules qui se vérifient sans jugement (voir CLAUDE.md) :
// rien sous 13 px, pas d'emoji, -webkit-backdrop-filter avant backdrop-filter, pas de courbe à rebond écrite à la main,
// un appui jamais sous 0,95, et les modules qui ne s'importent pas entre eux.
// Usage : node scripts/verifier-ui.mjs [dossier] (src par défaut ; un autre dossier sert à prouver qu'une faute est vue).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const RACINE = process.argv[2] ?? "src";

const fautes = [];
const fichiers = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? fichiers(p) : [p]; });

// Toutes les feuilles de style, et aussi le raccourci « font: 700 11px/1 … » (la taille est le premier nombre en px).
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css"))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    const tailles = [...l.matchAll(/font-size:\s*([\d.]+)px/g), ...l.matchAll(/font:\s*[^;{}]*?\b([\d.]+)px/g)].map((m) => Number(m[1]));
    for (const t of tailles) if (t < 13 && !l.includes("exception")) fautes.push(`${f}:${i + 1} texte de ${t} px (minimum 13 px)`);
  });
}

for (const f of fichiers(RACINE).filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith(".test.ts"))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    if (/\p{Extended_Pictographic}/u.test(l)) fautes.push(`${f}:${i + 1} emoji dans l'interface`);
  });
}

// Le verre : lightningcss ne garde que la dernière des deux déclarations ; la forme -webkit- doit venir avant, sur la même ligne.
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css"))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    for (const m of l.matchAll(/(?<!-webkit-)backdrop-filter\s*:/g)) {
      const avant = l.slice(0, m.index);
      if (!avant.includes("-webkit-backdrop-filter")) fautes.push(`${f}:${i + 1} backdrop-filter sans -webkit-backdrop-filter avant lui`);
    }
  });
}

// Le mouvement : pas de cubic-bezier à rebond (une ordonnée hors de 0..1) ailleurs que dans les jetons --ressort* ;
// les ressorts viennent de src/lib/ressorts.ts.
for (const f of fichiers(RACINE).filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith(".test.ts"))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    for (const m of l.matchAll(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/g)) {
      const [y1, y2] = [Number(m[2]), Number(m[4])];
      const jeton = /--ressort[\w-]*\s*:\s*$/.test(l.slice(0, m.index)); // la valeur de secours des jetons --ressort (sans linear())
      if (!jeton && (y1 < 0 || y1 > 1 || y2 < 0 || y2 > 1)) fautes.push(`${f}:${i + 1} ${m[0]} : courbe à rebond écrite à la main (prendre var(--ressort) ou var(--ressort-doux))`);
    }
  });
}

// L'appui : jamais sous 0,95 (jetons --presse*, et toute règle :active qui écrit une échelle en chiffres).
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css"))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    const valeurs = [
      ...[...l.matchAll(/--presse[\w-]*\s*:\s*([\d.]+)/g)].map((m) => m[1]),
      ...(l.includes(":active") ? [...l.matchAll(/(?:scale\s*:\s*|scale\(\s*)([\d.]+)/g)].map((m) => m[1]) : []),
    ].map(Number);
    for (const v of valeurs) if (v < 0.95) fautes.push(`${f}:${i + 1} appui à l'échelle ${v} (minimum 0,95)`);
  });
}

// Les modules ne s'importent pas entre eux : ce qu'ils partagent passe par la base.
// Exceptions connues (à ne pas allonger sans raison) : l'Agenda et ses horaires sont une seule page,
// et la Maison écrit les papiers à payer dans le Budget (src/modules/maison/lienBudget.ts).
const PERMIS = new Set(["planning>horaires", "horaires>planning", "maison>budget"]);
const dossierModules = join(RACINE, "modules");
let modules = [];
try { modules = readdirSync(dossierModules).filter((d) => statSync(join(dossierModules, d)).isDirectory()); } catch { /* pas de modules ici */ }
for (const de of modules) {
  for (const f of fichiers(join(dossierModules, de)).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))) {
    readFileSync(f, "utf8").split("\n").forEach((l, i) => {
      for (const m of l.matchAll(/(?:from\s+|import\s*\(\s*)["'](\.[^"']+)["']/g)) {
        const cible = relative(dossierModules, join(f, "..", m[1])).split(sep);
        const vers = cible[0];
        if (cible.length > 1 && vers !== de && vers !== ".." && modules.includes(vers) && !PERMIS.has(`${de}>${vers}`))
          fautes.push(`${f}:${i + 1} le module ${de} importe le module ${vers} (passer par la base)`);
      }
    });
  }
}

if (fautes.length) { console.error("Règles UI non tenues :\n- " + fautes.join("\n- ")); process.exit(1); }
console.log("Règles UI : tout est bon.");
