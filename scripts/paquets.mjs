// Les paquets de code (npm run paquets). Les IA inventent parfois un nom de paquet, et des pirates enregistrent ces noms :
// un paquet n'entre dans Echo qu'avec sa ligne et sa raison dans scripts/paquets-permis.json.
// Sans réseau (--hors-ligne, à chaque mise en ligne) : la liste, les versions exactes des fonctions, la provenance du verrou.
// Avec le réseau (sur chaque proposition) : aussi l'âge de chaque paquet direct, et les failles connues (npm audit).
import { execFile } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const AGE_MIN = 90, VERSION_MIN = 7; // en jours
// Un paquet jeune, mais choisi exprès : permis tant que sa version est fixée dans package.json.
const JEUNES = new Set(["pulsoicon-react"]); // les icônes d'Echo (choix de Dany, 22/11/2026)
const lire = (f) => JSON.parse(readFileSync(f, "utf8"));
const permis = lire("scripts/paquets-permis.json"), projet = lire("package.json"), verrou = lire("package-lock.json").packages;
const fautes = [], avis = [];

const directs = new Map(); // nom → les versions qui servent (l'app et les fonctions peuvent différer)
const ajouter = (nom, version) => directs.set(nom, (directs.get(nom) ?? new Set()).add(version));
for (const [nom, demande] of Object.entries({ ...projet.dependencies, ...projet.devDependencies })) {
  const p = verrou[`node_modules/${nom}`];
  // « sonner » : « npm:autre-paquet@1 » installerait un autre paquet sous un nom permis.
  if (!/^[~^]?\d+\.\d+\.\d+$/.test(demande) || (p?.name && p.name !== nom)) fautes.push(`${nom} : « ${demande} » dans package.json (un numéro de version du registre, rien d'autre)`);
  if (!p?.version) fautes.push(`${nom} manque dans package-lock.json`); else ajouter(nom, p.version);
}
for (const f of readdirSync("supabase/functions", { recursive: true }).filter((f) => f.endsWith(".ts"))) {
  const chemin = join("supabase/functions", f);
  for (const m of readFileSync(chemin, "utf8").matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']((?:npm:|jsr:|https?:)[^"']+)["']/g)) {
    const [, nom, version] = /^npm:((?:@[^/@]+\/)?[^/@]+)(?:@([^/]+))?/.exec(m[1]) ?? [];
    if (!nom) { fautes.push(`${chemin} : ${m[1]} (prendre un paquet npm: de la liste)`); continue; }
    if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) fautes.push(`${chemin} : ${m[1]} sans version exacte (npm:${nom}@1.2.3)`);
    else ajouter(nom, version);
  }
}
for (const nom of directs.keys()) if (!permis[nom]) fautes.push(`${nom} n'est pas dans scripts/paquets-permis.json : vérifier que c'est le bon paquet, puis l'y écrire avec sa raison`);
for (const nom of Object.keys(permis)) if (!directs.has(nom)) fautes.push(`${nom} est dans scripts/paquets-permis.json mais ne sert plus`);
for (const [ou, p] of Object.entries(verrou)) {
  if (!ou || p.link) continue;
  if (!p.resolved?.startsWith("https://registry.npmjs.org/") || !p.integrity) fautes.push(`${ou} ne vient pas du registre npm, ou n'a pas d'empreinte (package-lock.json)`);
}

if (!process.argv.includes("--hors-ligne")) {
  const jours = (d) => (Date.now() - Date.parse(d)) / 86_400_000;
  await Promise.all([...directs].filter(([nom]) => permis[nom]).map(async ([nom, versions]) => {
    const r = await fetch(`https://registry.npmjs.org/${nom.replace("/", "%2f")}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (!r?.ok) { fautes.push(`${nom} : introuvable sur le registre npm (${r?.status ?? "pas de réponse"})`); return; }
    const { time } = await r.json();
    const fixe = /^\d+\.\d+\.\d+$/.test({ ...projet.dependencies, ...projet.devDependencies }[nom] ?? "");
    if (jours(time.created) < AGE_MIN && !(JEUNES.has(nom) && fixe)) fautes.push(`${nom} existe depuis moins de ${AGE_MIN} jours`);
    for (const v of versions) {
      if (!time[v]) fautes.push(`${nom} ${v} n'existe pas sur le registre npm`);
      else if (jours(time[v]) < VERSION_MIN) avis.push(`${nom} ${v} a moins de ${VERSION_MIN} jours`);
    }
  }));
  // Ce qui part dans l'app : dès une faille moyenne. Les outils de construction : les failles graves seulement.
  const audit = (args) => new Promise((ok) => execFile("npm", ["audit", "--json", ...args], { maxBuffer: 5e7 }, (_e, sortie) => { try { ok(JSON.parse(sortie)); } catch { ok({}); } }));
  const [app, tout] = await Promise.all([audit(["--omit=dev"]), audit([])]);
  if (!app.metadata || !tout.metadata) fautes.push("npm audit n'a pas répondu");
  else for (const [rapport, graves] of [[app, ["moderate", "high", "critical"]], [tout, ["high", "critical"]]])
    for (const v of Object.values(rapport.vulnerabilities)) if (graves.includes(v.severity)) fautes.push(`${v.name} : faille connue (${v.severity}), voir npm audit`);
}

for (const a of avis) console.warn(`Avis : ${a}`);
if (fautes.length) { console.error("Paquets :\n- " + [...new Set(fautes)].join("\n- ")); process.exit(1); }
console.log(`Paquets : tout est bon (${directs.size} paquets directs).`);
