// Vérification automatique avant chaque version (lancée par la mise en ligne).
// Tient les règles d'interface et de modules qui se vérifient sans jugement (voir CLAUDE.md) :
// rien sous 13 px, pas d'emoji, les arrondis en crans, -webkit-backdrop-filter avant backdrop-filter, pas de courbe à rebond écrite à la main,
// un appui jamais sous 0,95, pas de « ! » ni de bouton « OK » ou « Valider », et les modules qui ne s'importent pas entre eux.
// Usage : node scripts/verifier-ui.mjs [dossier] (src par défaut ; un autre dossier sert à prouver qu'une faute est vue).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const RACINE = process.argv[2] ?? "src";

const fautes = [];
const fichiers = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? fichiers(p) : [p]; });

// Toutes les feuilles de style, et aussi le raccourci « font: 700 11px/1 … » (la taille est le premier nombre en px).
// Une taille qui suit le texte de l'iPhone s'écrit « calc(13 * var(--px)) » (V2, PL5) : son nombre compte pareil.
const TAILLE = String.raw`(?:([\d.]+)px|calc\(\s*([\d.]+)\s*\*\s*var\(--px\)\s*\))`;
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css"))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    const tailles = [...l.matchAll(new RegExp(String.raw`font-size:\s*` + TAILLE, "g")), ...l.matchAll(new RegExp(String.raw`font:\s*[^;{}]*?` + TAILLE, "g")), ...l.matchAll(new RegExp(String.raw`--t-[a-z]+:\s*` + TAILLE, "g"))]
      .map((m) => Number(m[1] ?? m[2]));
    for (const t of tailles) if (t < 13 && !l.includes("exception")) fautes.push(`${f}:${i + 1} texte de ${t} px (minimum 13 px)`);
  });
}

for (const f of fichiers(RACINE).filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    if (/\p{Extended_Pictographic}/u.test(l)) fautes.push(`${f}:${i + 1} emoji dans l'interface`);
  });
}

// Les commentaires /* */ sont effacés avant de lire le CSS (les numéros de ligne restent justes).
const sansCommentaires = (texte) => texte.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
const numero = (texte, i) => texte.slice(0, i).split("\n").length;
// Chaque règle « sélecteur { déclarations } » (les blocs @media / @supports sont traversés, leurs conditions ignorées).
const regles = (css) => [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((r) => ({ selecteur: r[1], corps: r[2], debut: r.index + r[1].length + 1 }));

// Le verre : lightningcss ne garde que la dernière des deux déclarations ; la forme -webkit- doit venir juste avant, dans la même règle.
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css"))) {
  const css = sansCommentaires(readFileSync(f, "utf8"));
  for (const r of regles(css)) {
    let i = 0, avant = "";
    for (const decl of r.corps.split(";")) {
      const prop = decl.split(":")[0].trim();
      if (prop === "backdrop-filter" && avant !== "-webkit-backdrop-filter")
        fautes.push(`${f}:${numero(css, r.debut + i + decl.search(/\S|$/))} backdrop-filter sans -webkit-backdrop-filter juste avant lui`);
      if (prop) avant = prop;
      i += decl.length + 1;
    }
  }
}

// Le mouvement : pas de courbe à rebond (cubic-bezier ou ease: [..] de Motion avec une ordonnée hors de 0..1) ailleurs que dans
// les jetons --ressort* ; les ressorts viennent de src/lib/ressorts.ts.
for (const f of fichiers(RACINE).filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))) {
  const texte = sansCommentaires(readFileSync(f, "utf8"));
  const courbes = [
    ...[...texte.matchAll(/cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/g)],
    ...(f.endsWith(".css") ? [] : [...texte.matchAll(/ease\s*:\s*\[\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\]/g)]),
  ];
  for (const m of courbes) {
    const [y1, y2] = [Number(m[2]), Number(m[4])];
    const jeton = /--ressort[\w-]*\s*:\s*$/.test(texte.slice(texte.lastIndexOf("\n", m.index) + 1, m.index)); // la valeur de secours des jetons --ressort (sans linear())
    if (!jeton && (y1 < 0 || y1 > 1 || y2 < 0 || y2 > 1)) fautes.push(`${f}:${numero(texte, m.index)} ${m[0]} : courbe à rebond écrite à la main (prendre var(--ressort) ou var(--ressort-doux))`);
  }
}

// Les arrondis (V2, UN7) : les quatre crans --r1 à --r4, le rond (999px ou 50 %), ou --r-ecran (les coins de l'iPhone).
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css") && !f.includes(`${sep}atelier${sep}`))) { // l'atelier : l'outil de Dany, pas l'app
  const css = sansCommentaires(readFileSync(f, "utf8"));
  for (const m of css.matchAll(/border(?:-[a-z]+)*-radius\s*:\s*([^;{}]+)/g))
    for (const v of m[1].replace(/!important/, "").trim().split(/\s+/))
      if (!/^(0|999px|50%|inherit|var\(--r[1-4]\)|var\(--r-ecran\))$/.test(v)) fautes.push(`${f}:${numero(css, m.index)} arrondi « ${v} » écrit à la main (prendre var(--r1) à var(--r4), 999px ou 50 %)`);
}

// Le flou du verre (V2, PL7) : 20 px au plus. Au-delà, l'œil ne voit plus de différence et chaque image coûte plus cher.
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css") && !f.includes(`${sep}atelier${sep}`))) {
  const css = sansCommentaires(readFileSync(f, "utf8"));
  for (const m of css.matchAll(/backdrop-filter\s*:[^;{}]*?blur\((\d+(?:\.\d+)?)px\)/g))
    if (Number(m[1]) > 20) fautes.push(`${f}:${numero(css, m.index)} flou de ${m[1]} px (20 px au plus)`);
}

// L'appui : jamais sous 0,95 (jetons --presse*, toute règle :active qui écrit une échelle en chiffres, et whileTap de Motion).
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".css"))) {
  const css = sansCommentaires(readFileSync(f, "utf8"));
  for (const m of css.matchAll(/--presse[\w-]*\s*:\s*(?:calc\(\s*)?([\d.]+)/g))
    if (Number(m[1]) < 0.95) fautes.push(`${f}:${numero(css, m.index)} appui à l'échelle ${m[1]} (minimum 0,95)`);
  for (const r of regles(css)) {
    if (!r.selecteur.includes(":active")) continue;
    for (const m of r.corps.matchAll(/(?:scale\s*:\s*|scale\(\s*)(?:calc\(\s*)?([\d.]+)/g))
      if (Number(m[1]) < 0.95) fautes.push(`${f}:${numero(css, r.debut + m.index)} appui à l'échelle ${m[1]} (minimum 0,95)`);
  }
}
for (const f of fichiers(RACINE).filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$/.test(f))) {
  const texte = readFileSync(f, "utf8");
  for (const m of texte.matchAll(/whileTap\s*=\s*\{\{[^}]*?scale\s*:\s*([\d.]+)/g))
    if (Number(m[1]) < 0.95) fautes.push(`${f}:${numero(texte, m.index)} appui à l'échelle ${m[1]} (minimum 0,95)`);
}

// Les mots (V2, LI2, LI4) : pas de point d'exclamation dans ce qu'on lit, et un bouton dit ce qu'il fait (jamais « OK » ou « Valider » seul).
// Seul le texte entre guillemets ou dans le JSX compte : « !x » ou « !== » dans le code ne sont pas vus.
for (const f of fichiers(RACINE).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.includes(`${sep}atelier${sep}`))) {
  readFileSync(f, "utf8").split("\n").forEach((l, i) => {
    if (/^\s*\/\//.test(l)) return;
    if (/[\p{L}}][\s\u00a0\u202f]?!(?=["'`<]|\s+\p{Lu})/u.test(l)) fautes.push(`${f}:${i + 1} point d'exclamation dans un texte (une phrase calme suffit)`);
    if (/>\s*(?:OK|Ok|Valider)\s*<|label:\s*"(?:OK|Ok|Valider)"/.test(l)) fautes.push(`${f}:${i + 1} bouton « OK » ou « Valider » : dire ce qu'il fait (un verbe et son objet)`);
    // V2, VD3 : Echo remarque pour le foyer, il ne reproche rien à l'un des deux (« Le lait sera fini demain », pas « Tu as oublié le lait »).
    if (/\b[Tt]u (?:as|avais) (?:encore )?oublié|\b[Tt]u aurais dû|\b[Tt]u n'as (?:pas|toujours pas|rien) (?:fait|payé|rangé|coché|sorti|pris)|\b[Tt]u devais\b/.test(l)) fautes.push(`${f}:${i + 1} reproche (« tu as oublié », « tu aurais dû ») : dire la chose, adressée au foyer`);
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
  for (const f of fichiers(join(dossierModules, de)).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))) {
    const texte = readFileSync(f, "utf8");
    for (const m of texte.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*|\brequire\s*\(\s*)["'](\.[^"']+)["']/g)) {
      const vers = relative(dossierModules, join(f, "..", m[1])).split(sep)[0];
      if (vers !== de && modules.includes(vers) && !PERMIS.has(`${de}>${vers}`))
        fautes.push(`${f}:${numero(texte, m.index)} le module ${de} importe le module ${vers} (passer par la base)`);
    }
  }
}

if (fautes.length) { console.error("Règles UI non tenues :\n- " + fautes.join("\n- ")); process.exit(1); }
console.log("Règles UI : tout est bon.");
