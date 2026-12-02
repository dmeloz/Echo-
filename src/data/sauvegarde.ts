import { toast } from "sonner";
import { confirmer } from "../lib/messages";
import type { Tache } from "../lib/types";
import { nettoyerNoms, nettoyerTache } from "../lib/valider";
import { NOMS_DEFAUT, db, type Photo } from "./db";
import { CODES, type Horaire } from "../lib/horaires";
import { GENRES } from "../sync/genres";

// Sauvegarde en un fichier : les tâches, les photos, les horaires, les réglages, et (version 2) les données de tous les modules :
// Cuisine, Maison, Budget, et ce qu'Echo retient. C'est le moyen de garder ses données ou de les copier sur un autre téléphone.
// Version 1 (avant le 2 décembre 2026) : seulement les tâches, les photos des tâches, les horaires et les réglages. Elle se lit toujours.

interface Fichier {
  app: "echo"; version: 1 | 2; exporteLe: string; taches: Tache[]; photos: Array<Omit<Photo, "blob"> & { data: string }>; reglages: Array<{ cle: string; valeur: unknown }>; horaires?: Horaire[];
  modules?: Record<string, unknown[]>; // version 2 : une liste par genre de src/sync/genres.ts (« course », « budget_poste »…)
}

const versTexte = (b: Blob) => new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = ko; r.readAsDataURL(b); });
const versBlob = async (data: string) => (await fetch(data)).blob();

// Le contenu du fichier, tel qu'il sera écrit (à part pour les tests : sauvegarder puis récupérer sur un téléphone neuf).
export async function contenuSauvegarde(): Promise<Fichier> {
  const [taches, photos, reglages, horaires, modules] = await Promise.all([db.taches.toArray(), db.photos.toArray(), db.reglages.toArray(), db.horaires.toArray(), lireModules()]);
  return {
    app: "echo", version: 2, exporteLe: new Date().toISOString(), taches, horaires, modules,
    photos: await Promise.all(photos.map(async ({ blob, ...p }) => ({ ...p, data: await versTexte(blob) }))),
    // Le choix « téléphone de qui » reste propre à chaque téléphone.
    reglages: reglages.filter((r) => !["proprio", "guideVu", "codeEcho", "nomFiche", "trajets", "echoRetours"].includes(r.cle)),
  };
}

export async function exporter() {
  const f = await contenuSauvegarde();
  const nom = `echo-sauvegarde-${f.exporteLe.slice(0, 10)}.json`;
  const fichier = new File([JSON.stringify(f)], nom, { type: "application/json" });
  // Sur iPhone : la feuille de partage (Enregistrer dans Fichiers, AirDrop, Messages…).
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: "Sauvegarde Echo" }); confirmer("Sauvegarde prête"); return; }
    catch (e) { if ((e as Error).name === "AbortError") return; } // autre souci : on passe au téléchargement
  }
  const url = URL.createObjectURL(fichier);
  const a = Object.assign(document.createElement("a"), { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  confirmer("Sauvegarde téléchargée");
}

const REGLAGES_PARTAGES = ["noms", "modulesMasques"]; // le reste est propre à chaque téléphone

// Les données des modules, table par table (un genre de la synchro = une table).
async function lireModules(): Promise<Record<string, unknown[]>> {
  const listes = await Promise.all(Object.entries(GENRES).map(async ([genre, g]) => [genre, await g.table.toArray()] as const));
  return Object.fromEntries(listes);
}

export async function importer(fichier: File) {
  const refus = () => toast("Ce fichier n'est pas une sauvegarde Echo. Choisis un fichier « echo-sauvegarde ».", { duration: 6000 });
  let f: Partial<Fichier>;
  try { f = JSON.parse(await fichier.text()); } catch { return refus(); }
  if (f?.app !== "echo" || !Array.isArray(f.taches)) return refus();
  // Tout ce qui vient du fichier est nettoyé : une ligne abîmée est laissée de côté, pas le reste.
  const taches = f.taches.map((t) => nettoyerTache(t)).filter((t): t is Tache => !!t);
  // Version 2 : chaque module passe par le même nettoyage que ce qui arrive du foyer (src/sync/genres.ts). Un genre inconnu est ignoré.
  const modules: Array<{ genre: string; lignes: unknown[]; lues: number }> = [];
  const bruts = f.modules && typeof f.modules === "object" && !Array.isArray(f.modules) ? f.modules : {};
  for (const [genre, g] of Object.entries(GENRES)) {
    const brut = (bruts as Record<string, unknown>)[genre];
    if (!Array.isArray(brut)) continue;
    modules.push({ genre, lignes: brut.map((x) => g.nettoyer(x)).filter((x) => x !== null && x !== undefined), lues: brut.length });
  }
  // Les photos suivent leur tâche, ou leur papier (clé « papier:<id> », src/modules/maison/donnees.ts).
  const papiers = (modules.find((m) => m.genre === "papier")?.lignes ?? []) as Array<{ id: string }>;
  const connues = new Set([...taches.map((t) => t.id), ...papiers.map((p) => `papier:${p.id}`)]);
  const photos: Photo[] = [];
  for (const p of Array.isArray(f.photos) ? f.photos : []) {
    if (!p || typeof p.id !== "string" || !connues.has(p.tacheId) || typeof p.data !== "string" || !p.data.startsWith("data:image/")) continue;
    try { photos.push({ id: p.id, tacheId: p.tacheId, cree: Number(p.cree) || Date.now(), blob: await versBlob(p.data) }); } catch { /* photo illisible : on continue */ }
  }
  const reglages = (Array.isArray(f.reglages) ? f.reglages : [])
    .filter((r) => r && REGLAGES_PARTAGES.includes(r.cle))
    .map((r) => r.cle === "noms" ? { cle: r.cle, valeur: nettoyerNoms(r.valeur, NOMS_DEFAUT) } : { cle: r.cle, valeur: Array.isArray(r.valeur) ? r.valeur.filter((x) => typeof x === "string") : [] });
  const horaires = (Array.isArray(f.horaires) ? f.horaires : []).filter((h): h is Horaire =>
    !!h && (h.qui === "moi" || h.qui === "elle") && typeof h.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(h.jour) && typeof h.code === "string" && h.code in CODES)
    .map(({ qui, jour, code }) => ({ qui, jour, code }));
  try {
    await db.transaction("rw", [db.taches, db.photos, db.reglages, db.horaires, ...modules.map((m) => GENRES[m.genre].table)], async () => {
      await db.horaires.bulkPut(horaires);
      await db.taches.bulkPut(taches);     // même tâche = remplacée, nouvelle = ajoutée
      await db.photos.bulkPut(photos);
      await db.reglages.bulkPut(reglages);
      for (const m of modules) await GENRES[m.genre].table.bulkPut(m.lignes); // pareil, ligne par ligne (même clé = remplacée)
    });
  } catch {
    toast("La sauvegarde n'a pas pu être récupérée. Rien n'a changé. Libère un peu de stockage, puis réessaie.", { duration: 7000 });
    return;
  }
  const autres = modules.reduce((n, m) => n + m.lignes.length, 0);
  const ecartees = f.taches.length - taches.length + modules.reduce((n, m) => n + m.lues - m.lignes.length, 0);
  const lesTaches = `${taches.length} tâche${taches.length > 1 ? "s" : ""}`;
  const quoi = autres ? `${lesTaches} et ${autres} élément${autres > 1 ? "s" : ""} des modules récupérés` : `${lesTaches} récupérée${taches.length > 1 ? "s" : ""}`;
  toast(`${quoi}${ecartees ? ` (${ecartees} ligne${ecartees > 1 ? "s" : ""} illisible${ecartees > 1 ? "s" : ""} laissée${ecartees > 1 ? "s" : ""} de côté)` : ""}`);
}
