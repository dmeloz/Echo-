import { toast } from "sonner";
import { confirmer } from "../lib/messages";
import type { Tache } from "../lib/types";
import { nettoyerNoms, nettoyerTache } from "../lib/valider";
import { NOMS_DEFAUT, db, type Photo } from "./db";
import { CODES, type Horaire } from "../lib/horaires";
import type { IndexableType, Table } from "dexie";
import { GENRES } from "../sync/genres";
import { cleHoraire, marquerDistante, noterTout } from "../sync/file";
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

// Récupérer AJOUTE ce qui manque et ne remplace rien de ce qui est déjà sur ce téléphone. Sur un téléphone du foyer, tout ce qui
// est écrit ici part chez l'autre : une vieille sauvegarde ferait sinon revenir d'anciennes valeurs (montants, dates, listes) chez
// les deux. Seule exception, la règle garderLocal de la synchro (src/sync/genres.ts) : une ligne de départ du Budget encore vide
// ici prend celle, remplie, du fichier. Les réglages repris (prénoms, modules éteints, basiques) sont, eux, remis tels quels.
export async function importer(fichier: File) {
  const refus = () => toast("Ce fichier n'est pas une sauvegarde Echo. Choisis un fichier « echo-sauvegarde ».", { duration: 6000 });
  let f: Partial<Fichier>;
  try { f = JSON.parse(await fichier.text()); } catch { return refus(); }
  if (f?.app !== "echo" || !Array.isArray(f.taches)) return refus();
  // Tout ce qui vient du fichier est nettoyé : une ligne abîmée est laissée de côté, pas le reste.
  const taches = uniques(f.taches.map((t) => nettoyerTache(t)).filter((t): t is Tache => !!t), (t) => t.id);
  let illisibles = f.taches.length - taches.length;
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
  // Elles ne suivent qu'une tâche ou un papier ajouté ici (clé « papier:<id> », src/modules/maison/donnees.ts).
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
    !!h && (h.qui === "moi" || h.qui === "elle") && typeof h.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(h.jour) && typeof h.code === "string" && h.code in CODES)
    .map(({ qui, jour, code }) => ({ qui, jour, code })), (h) => `${h.qui}|${h.jour}`);
  const codes = uniques((Array.isArray(f.codes) ? f.codes : []).map(nettoyerCode).filter((c): c is CodeConnu => !!c), (c) => c.code);

  // Ce qui part au foyer : noté seulement une fois la transaction réussie (elle est marquée distante, ses écritures ne se notent pas
  // une à une). Si elle échoue, rien n'a changé, ni ici ni dans ce qui attend d'être envoyé.
  const changements: Array<[string, unknown?]> = [];
  let nTaches = 0, nModules = 0, deja = 0, enTrop = 0;
  try {
    await db.transaction("rw", [db.taches, db.photos, db.reglages, db.horaires, db.cuisine_codes, ...modules.map((m) => GENRES[m.genre].table)], async (tx) => {
      marquerDistante(tx);
      const absentes = async <T>(table: Pick<Table, "bulkGet">, lignes: T[], cle: (x: T) => IndexableType) => {
        const ici = await table.bulkGet(lignes.map(cle));
        return lignes.filter((_, i) => !ici[i]);
      };
      const neuves = await absentes(db.taches, taches, (t) => t.id);
      nTaches = neuves.length; deja += taches.length - neuves.length;
      await db.taches.bulkPut(neuves);
      changements.push(...neuves.map((t): [string] => [`tache:${t.id}`]));
      const hNeufs = await absentes(db.horaires, horaires, (h) => [h.qui, h.jour]);
      await db.horaires.bulkPut(hNeufs);
      changements.push(...hNeufs.map((h): [string] => [cleHoraire(h.qui, h.jour)]));
      const proprios = new Set(neuves.map((t) => t.id));
      for (const { genre, lignes } of modules) {
        const g = GENRES[genre];
        const ici = await g.table.bulkGet(lignes.map((x) => x[g.cle] as IndexableType));
        let ajout: Array<[Record<string, unknown>, unknown?]> = [];
        lignes.forEach((x, i) => { if (!ici[i]) ajout.push([x]); else if (g.garderLocal?.(x, ici[i])) ajout.push([x, ici[i]]); else deja++; });
        // Echo retient MAX_SOUVENIRS choses au plus (src/lib/echo/memoire.ts) : on garde les plus récentes du fichier qui y tiennent.
        if (genre === "memoire") {
          const place = Math.max(0, MAX_SOUVENIRS - (await g.table.count()));
          const triees = [...ajout].sort((a, b) => Number(b[0].quand) - Number(a[0].quand));
          enTrop += Math.max(0, triees.length - place);
          ajout = triees.slice(0, place);
        }
        await g.table.bulkPut(ajout.map(([x]) => x));
        changements.push(...ajout.map(([x, avant]): [string, unknown?] => [`${genre}:${String(x[g.cle])}`, avant]));
        nModules += ajout.length;
        if (genre === "papier") for (const [x] of ajout) proprios.add(`papier:${String(x.id)}`);
      }
      await db.photos.bulkPut(await absentes(db.photos, photos.filter((p) => proprios.has(p.tacheId)), (p) => p.id));
      await db.cuisine_codes.bulkPut(await absentes(db.cuisine_codes, codes, (c) => c.code)); // les codes-barres déjà scannés
      await db.reglages.bulkPut(reglages);
    });
  } catch {
    toast("La sauvegarde n'a pas pu être récupérée. Rien n'a changé. Libère un peu de stockage, puis réessaie.", { duration: 7000 });
    return;
  }
  noterTout(changements);

  const details = [
    illisibles && `${pluriel(illisibles, "ligne")} illisible${illisibles > 1 ? "s" : ""} laissée${illisibles > 1 ? "s" : ""} de côté`,
    deja && `${deja} déjà sur ce téléphone, gardé${deja > 1 ? "s" : ""} tel${deja > 1 ? "s" : ""} quel${deja > 1 ? "s" : ""}`,
    enTrop && `${pluriel(enTrop, "souvenir")} d'Echo en trop`,
  ].filter(Boolean).join(", ");
  const quoi = !nTaches && !nModules && deja ? "Rien de nouveau : tout était déjà sur ce téléphone"
    : nModules ? `${pluriel(nTaches, "tâche")} et ${pluriel(nModules, "élément")} des modules récupérés`
    : `${pluriel(nTaches, "tâche")} récupérée${nTaches > 1 ? "s" : ""}`;
  toast(`${quoi}${details && !quoi.startsWith("Rien") ? ` (${details})` : ""}`);
}
