import { toast } from "sonner";
import { confirmer } from "../lib/messages";
import type { Tache } from "../lib/types";
import { nettoyerNoms, nettoyerTache } from "../lib/valider";
import { NOMS_DEFAUT, db, type Photo } from "./db";
import { CODES, type Horaire } from "../lib/horaires";
import type { IndexableType, Table } from "dexie";
import { GENRES } from "../sync/genres";
import { cleHoraire, marquerEnLot, noterTout } from "../sync/file";
import { codeValide, nettoyerBasiques, type CodeConnu } from "../modules/cuisine/donnees";
import type { Papier } from "../modules/maison/donnees";
import { MAX_SOUVENIRS } from "../../supabase/functions/_shared/echo-outils";

// Sauvegarde en un fichier : les tâches, les photos, les horaires, les réglages, et (version 2) les données de tous les modules :
// Cuisine, Maison, Budget, et ce qu'Echo retient. C'est le moyen de garder ses données ou de les copier sur un autre téléphone.
// Version 1 (avant le 2 décembre 2026) : seulement les tâches, les photos des tâches, les horaires et les réglages. Elle se lit toujours.

interface Fichier {
  app: "echo"; version: 1 | 2; exporteLe: string; taches: Tache[]; photos: Array<Omit<Photo, "blob"> & { data: string }>; reglages: Array<{ cle: string; valeur: unknown }>; horaires?: Horaire[];
  modules?: Record<string, unknown[]>; // version 2 : une liste par genre de src/sync/genres.ts (« course », « budget_poste »…)
  codes?: CodeConnu[]; // version 2 : les codes-barres déjà scannés (Cuisine, gardés sur ce téléphone)
}

const versTexte = (b: Blob) => new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = ko; r.readAsDataURL(b); });
const versBlob = async (data: string) => (await fetch(data)).blob();
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

// Le contenu du fichier, tel qu'il sera écrit (à part pour les tests : sauvegarder puis récupérer sur un téléphone neuf).
export async function contenuSauvegarde(): Promise<Fichier> {
  const [taches, photos, reglages, horaires, modules, codes] = await Promise.all([db.taches.toArray(), db.photos.toArray(), db.reglages.toArray(), db.horaires.toArray(), lireModules(), db.cuisine_codes.toArray()]);
  return {
    app: "echo", version: 2, exporteLe: new Date().toISOString(), taches, horaires, modules, codes,
    photos: await Promise.all(photos.map(async ({ blob, ...p }) => ({ ...p, data: await versTexte(blob) }))),
    // Le choix « téléphone de qui » reste propre à chaque téléphone.
    reglages: reglages.filter((r) => !["proprio", "guideVu", "codeEcho", "nomFiche", "trajets", "echoRetours"].includes(r.cle)),
  };
}

// Les photos des papiers prises par l'autre téléphone n'arrivent ici qu'à l'ouverture du papier (photosDe). La page des données
// les fait venir dès qu'elle s'ouvre, pour que la sauvegarde les contienne : pas pendant l'appui sur le bouton, car la feuille
// de partage de l'iPhone doit s'ouvrir juste après le toucher.
export async function preparerSauvegarde() {
  const ici = new Set(await db.photos.toCollection().primaryKeys());
  const incomplets = (await db.maison_papiers.toArray()).filter((p) => p.photos.some((n) => !ici.has(n)));
  if (!incomplets.length) return;
  const { photosDe } = await import("../modules/maison/photosPapiers");
  for (const p of incomplets) await photosDe(p).catch(() => []);
}
// Les photos que des papiers du fichier portent sans les avoir sur ce téléphone (pas encore venues du foyer).
export function photosAbsentes(f: Fichier) {
  const eues = new Set(f.photos.map((p) => p.id));
  return (f.modules?.papier ?? []).flatMap((p) => (p as Papier).photos).filter((n) => !eues.has(n)).length;
}

export async function exporter() {
  const f = await contenuSauvegarde();
  const manque = photosAbsentes(f);
  const pret = (texte: string) => manque
    ? toast(`${texte}, sans ${pluriel(manque, "photo")} de papiers pas encore venue${manque > 1 ? "s" : ""} du foyer. Avec internet, rouvre cette page, puis refais la sauvegarde.`, { duration: 9000 })
    : confirmer(texte);
  const nom = `echo-sauvegarde-${f.exporteLe.slice(0, 10)}.json`;
  const fichier = new File([JSON.stringify(f)], nom, { type: "application/json" });
  // Sur iPhone : la feuille de partage (Enregistrer dans Fichiers, AirDrop, Messages…).
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: "Sauvegarde Echo" }); pret("Sauvegarde prête"); return; }
    catch (e) { if ((e as Error).name === "AbortError") return; } // autre souci : on passe au téléchargement
  }
  const url = URL.createObjectURL(fichier);
  const a = Object.assign(document.createElement("a"), { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  pret("Sauvegarde téléchargée");
}

// Ce qui est remis depuis le fichier parmi les réglages (le reste est propre à chaque téléphone), chacun avec son nettoyage.
const REGLAGES_REPRIS: Record<string, (v: unknown) => unknown> = {
  noms: (v) => nettoyerNoms(v, NOMS_DEFAUT),
  modulesMasques: (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []),
  cuisineBasiques: (v) => (Array.isArray(v) ? nettoyerBasiques(v) : undefined), // la liste « Vos basiques » du foyer
};

// Les données des modules, table par table (un genre de la synchro = une table).
async function lireModules(): Promise<Record<string, unknown[]>> {
  const listes = await Promise.all(Object.entries(GENRES).map(async ([genre, g]) => [genre, await g.table.toArray()] as const));
  return Object.fromEntries(listes);
}

const nettoyerCode = (x: unknown): CodeConnu | null => {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const code = typeof o.code === "string" ? o.code : "", nom = typeof o.nom === "string" ? o.nom.trim().slice(0, 60) : "";
  return codeValide(code) && nom ? { code, nom, qte: typeof o.qte === "string" ? o.qte.trim().slice(0, 20) : "" } : null;
};
// Une ligne par clé : si le fichier en porte deux, la dernière compte.
const uniques = <T>(lignes: T[], cle: (x: T) => string) => [...new Map(lignes.map((x) => [cle(x), x])).values()];

// Récupérer AJOUTE ce qui manque et ne remplace rien de ce qui est déjà sur ce téléphone, réglages compris. Sur un téléphone du
// foyer, tout ce qui est écrit ici part chez l'autre : une vieille sauvegarde ferait sinon revenir d'anciennes valeurs (montants,
// dates, listes) chez les deux. Seule exception, la règle garderLocal de la synchro (src/sync/genres.ts) : une ligne de départ du
// Budget encore vide ici prend celle, remplie, du fichier. Ce qui a été effacé depuis la sauvegarde revient, lui : le message
// propose « Annuler », qui retire tout ce qui vient d'être ajouté (et remet les lignes de départ remplacées).
export async function importer(fichier: File) {
  const refus = () => toast("Ce fichier n'est pas une sauvegarde Echo. Choisis un fichier « echo-sauvegarde ».", { duration: 6000 });
  let f: Partial<Fichier>;
  try { f = JSON.parse(await fichier.text()); } catch { return refus(); }
  if (f?.app !== "echo" || !Array.isArray(f.taches)) return refus();
  // Tout ce qui vient du fichier est nettoyé : une ligne abîmée est laissée de côté, pas le reste.
  const tachesLues = f.taches.map((t) => nettoyerTache(t)).filter((t): t is Tache => !!t);
  let illisibles = f.taches.length - tachesLues.length;
  const taches = uniques(tachesLues, (t) => t.id);
  // Version 2 : chaque module passe par le même nettoyage que ce qui arrive du foyer (src/sync/genres.ts). Un genre inconnu est ignoré.
  const modules: Array<{ genre: string; lignes: Record<string, unknown>[] }> = [];
  const bruts = (f.modules && typeof f.modules === "object" && !Array.isArray(f.modules) ? f.modules : {}) as Record<string, unknown>;
  for (const [genre, g] of Object.entries(GENRES)) {
    const brut = bruts[genre];
    if (!Array.isArray(brut)) continue;
    const propres = brut.map((x) => g.nettoyer(x)).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
    illisibles += brut.length - propres.length;
    modules.push({ genre, lignes: uniques(propres, (x) => String(x[g.cle])) });
  }
  // Les photos, prêtes avant la transaction (lire une image n'est pas une écriture de la base : la transaction se fermerait).
  const photos: Photo[] = [];
  for (const p of Array.isArray(f.photos) ? f.photos : []) {
    if (!p || typeof p.id !== "string" || typeof p.tacheId !== "string" || typeof p.data !== "string" || !p.data.startsWith("data:image/")) continue;
    try { photos.push({ id: p.id, tacheId: p.tacheId, cree: Number(p.cree) || Date.now(), blob: await versBlob(p.data) }); } catch { /* photo illisible : on continue */ }
  }
  const reglages = (Array.isArray(f.reglages) ? f.reglages : []).flatMap((r) => {
    const nettoyer = r && typeof r.cle === "string" && Object.hasOwn(REGLAGES_REPRIS, r.cle) ? REGLAGES_REPRIS[r.cle] : null;
    const valeur = nettoyer?.(r.valeur);
    return valeur === undefined ? [] : [{ cle: r.cle, valeur }];
  });
  const horaires = uniques((Array.isArray(f.horaires) ? f.horaires : []).filter((h): h is Horaire =>
    !!h && (h.qui === "moi" || h.qui === "elle") && typeof h.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(h.jour) && typeof h.code === "string" && Object.hasOwn(CODES, h.code))
    .map(({ qui, jour, code }) => ({ qui, jour, code })), (h) => `${h.qui}|${h.jour}`);
  const codes = uniques((Array.isArray(f.codes) ? f.codes : []).map(nettoyerCode).filter((c): c is CodeConnu => !!c), (c) => c.code);

  // Ce qui part au foyer : noté seulement une fois la transaction réussie (elle est marquée « en lot » : ses écritures ne se notent
  // pas une à une). Si elle échoue, rien n'a changé, ni ici ni dans ce qui attend d'être envoyé.
  const tables = [...new Set([db.taches, db.photos, db.reglages, db.horaires, db.cuisine_codes, db.maison_papiers, ...modules.map((m) => GENRES[m.genre].table)])];
  const fait: Fait = { ajouts: [], avant: [], cles: [] };
  let nTaches = 0, nModules = 0, nAutres = 0, deja = 0, enTrop = 0;
  try {
    await db.transaction("rw", tables, async (tx) => {
      marquerEnLot(tx);
      const absentes = async <T>(table: Pick<Table, "bulkGet">, lignes: T[], cle: (x: T) => IndexableType) => {
        const ici = await table.bulkGet(lignes.map(cle));
        return lignes.filter((_, i) => !ici[i]);
      };
      const ajouter = async <T>(table: Table, lignes: T[], cle: (x: T) => IndexableType, file?: (x: T) => string) => {
        await table.bulkPut(lignes);
        fait.ajouts.push([table, lignes.map(cle)]);
        if (file) fait.cles.push(...lignes.map(file));
        return lignes.length;
      };
      const neuves = await absentes(db.taches, taches, (t) => t.id);
      deja += taches.length - neuves.length;
      nTaches = await ajouter(db.taches, neuves, (t) => t.id, (t) => `tache:${t.id}`);
      nAutres += await ajouter(db.horaires, await absentes(db.horaires, horaires, (h) => [h.qui, h.jour]), (h) => [h.qui, h.jour], (h) => cleHoraire(h.qui, h.jour));
      for (const { genre, lignes } of modules) {
        const g = GENRES[genre], cle = (x: Record<string, unknown>) => x[g.cle] as IndexableType, file = (x: Record<string, unknown>) => `${genre}:${String(x[g.cle])}`;
        const ici = await g.table.bulkGet(lignes.map(cle));
        let ajout: Record<string, unknown>[] = [];
        const remplacees: Record<string, unknown>[] = [];
        lignes.forEach((x, i) => {
          if (!ici[i]) ajout.push(x);
          else if (g.garderLocal?.(x, ici[i])) { remplacees.push(x); fait.avant.push([g.table, [ici[i]]]); }
          else deja++;
        });
        // Echo retient MAX_SOUVENIRS choses au plus (src/lib/echo/memoire.ts) : on garde les plus récentes du fichier qui y tiennent.
        if (genre === "memoire") {
          const place = Math.max(0, MAX_SOUVENIRS - (await g.table.count()));
          const triees = [...ajout].sort((a, b) => Number(b.quand) - Number(a.quand));
          enTrop += Math.max(0, triees.length - place);
          ajout = triees.slice(0, place);
        }
        nModules += await ajouter(g.table, ajout, cle, file);
        await g.table.bulkPut(remplacees);
        fait.cles.push(...remplacees.map(file));
        nModules += remplacees.length;
      }
      // Une photo revient si elle manque ici et que son propriétaire est là après l'import : une tâche (les photos des tâches
      // restent sur chaque téléphone, la synchro ne les apporte pas), ou un papier qui la porte.
      const manquent = await absentes(db.photos, photos, (p) => p.id);
      const ids = (pre: boolean) => [...new Set(manquent.filter((p) => p.tacheId.startsWith("papier:") === pre).map((p) => pre ? p.tacheId.slice(7) : p.tacheId))];
      const tachesIci = new Set((await db.taches.bulkGet(ids(false))).flatMap((t) => (t ? [t.id] : [])));
      const portees = new Set((await db.maison_papiers.bulkGet(ids(true))).flatMap((p) => p?.photos ?? []));
      nAutres += await ajouter(db.photos, manquent.filter((p) => p.tacheId.startsWith("papier:") ? portees.has(p.id) : tachesIci.has(p.tacheId)), (p) => p.id);
      nAutres += await ajouter(db.cuisine_codes, await absentes(db.cuisine_codes, codes, (c) => c.code), (c) => c.code); // les codes-barres déjà scannés
      nAutres += await ajouter(db.reglages, await absentes(db.reglages, reglages, (r) => r.cle), (r) => r.cle);
    });
  } catch {
    toast("La sauvegarde n'a pas pu être récupérée. Rien n'a changé. Libère un peu de stockage, puis réessaie.", { duration: 7000 });
    return;
  }
  noterTout(fait.cles.map((c) => [c]));

  const rien = !nTaches && !nModules && !nAutres;
  const quoi = rien ? (deja ? "Rien de nouveau : tout était déjà sur ce téléphone" : "Rien à récupérer dans ce fichier")
    : nTaches && nModules ? `${pluriel(nTaches, "tâche")} et ${pluriel(nModules, "élément")} des modules récupérés`
    : nTaches ? `${pluriel(nTaches, "tâche")} récupérée${nTaches > 1 ? "s" : ""}`
    : nModules ? `${pluriel(nModules, "élément")} des modules récupéré${nModules > 1 ? "s" : ""}`
    : "Photos, horaires ou réglages récupérés";
  const details = [
    illisibles && `${pluriel(illisibles, "ligne")} illisible${illisibles > 1 ? "s" : ""} laissée${illisibles > 1 ? "s" : ""} de côté`,
    !rien && deja && `${deja} déjà sur ce téléphone, gardé${deja > 1 ? "s" : ""} tel${deja > 1 ? "s" : ""} quel${deja > 1 ? "s" : ""}`,
    enTrop && `${pluriel(enTrop, "souvenir")} d'Echo en trop`,
  ].filter(Boolean).join(", ");
  const texte = details ? `${quoi} (${details})` : quoi;
  if (rien) { toast(texte, { duration: 6000 }); return; }
  toast(texte, { duration: 12_000, action: { label: "Annuler", onClick: () => annuler(fait).catch(() => toast("Pas annulé : ce qui a été récupéré reste là.", { duration: 7000 })) } });
}

// Ce qu'une récupération a écrit, pour pouvoir l'annuler.
interface Fait { ajouts: Array<[Table, IndexableType[]]>; avant: Array<[Table, unknown[]]>; cles: string[] }
async function annuler(fait: Fait) {
  await db.transaction("rw", [...new Set([...fait.ajouts, ...fait.avant].map(([t]) => t))], async (tx) => {
    marquerEnLot(tx);
    for (const [table, cles] of fait.ajouts) await table.bulkDelete(cles);
    for (const [table, lignes] of fait.avant) await table.bulkPut(lignes);
  });
  noterTout(fait.cles.map((c) => [c])); // ce qui a été retiré part au foyer comme un effacement, ce qui a été remis comme un changement
  confirmer("Récupération annulée");
}
