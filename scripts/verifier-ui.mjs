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

for (const f of fichiers(RACINE).filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))) {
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
for (const f of fichiers(RACINE).filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    for (const m of l.matchAll(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/g)) {
      const [y1, y2] = [Number(m[2]), Number(m[4])];
      const jeton = /--ressort[\w-]*\s*:\s*$/.test(l.slice(0, m.index)); // la valeur de secours des jetons --ressort (sans linear())
      if (!jeton && (y1 < 0 || y1 > 1 || y2 < 0 || y2 > 1)) fautes.push(`${f}:${i + 1} ${m[0]} : courbe à rebond écrite à la main (prendre var(--ressort) ou var(--ressort-doux))`);
    }
  });
}

// L'appui : jamais sous 0,95 (jetons --presse*, et toute règle :active qui écrit une échelle en chiffres, même sur plusieurs lignes).
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css"))) {
  const css = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const ligne = (i) => css.slice(0, i).split("\n").length;
  for (const m of css.matchAll(/--presse[\w-]*\s*:\s*(?:calc\(\s*)?([\d.]+)/g))
    if (Number(m[1]) < 0.95) fautes.push(`${f}:${ligne(m.index)} appui à l'échelle ${m[1]} (minimum 0,95)`);
  for (const r of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!r[1].includes(":active")) continue;
    const debut = r.index + r[1].length + 1;
    for (const m of r[2].matchAll(/(?:scale\s*:\s*|scale\(\s*)(?:calc\(\s*)?([\d.]+)/g))
      if (Number(m[1]) < 0.95) fautes.push(`${f}:${ligne(debut + m.index)} appui à l'échelle ${m[1]} (minimum 0,95)`);
  }
}

// Les modules ne s'importent pas entre eux : ce qu'ils partagent passe par la base.
// Exceptions connues (à ne pas allonger sans raison) : l'Agenda et ses horaires sont une seule page,
// et la Maison écrit les papiers à payer dans le Budget (src/modules/maison/lienBudget.ts).
const PERMIS = new Set(["planning>horaires", "horaires>planning", "maison>budget"]);
const dossierModules = join(RACINE, "modules");
let modules = [];
try { modules = readdirSync(dossierModules).filter((d) => statSync(join(dossierModules, d)).isDirectory()); } catch { /* pas de modules ici */ }
for (const de of modules) {
  for (const f of fichiers(join(dossierModules, de)).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))) {
    readFileSync(f, "utf8").split("\n").forEach((l, i) => {
      for (const m of l.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["'](\.[^"']+)["']/g)) {
        const cible = relative(dossierModules, join(f, "..", m[1])).split(sep);
        const vers = cible[0];
        if (vers !== de && modules.includes(vers) && !PERMIS.has(`${de}>${vers}`))
          fautes.push(`${f}:${i + 1} le module ${de} importe le module ${vers} (passer par la base)`);
      }
    });
  }
}

if (fautes.length) { console.error("Règles UI non tenues :\n- " + fautes.join("\n- ")); process.exit(1); }
console.log("Règles UI : tout est bon.");
