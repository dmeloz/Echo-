import type { Transaction } from "dexie";
import { useSyncExternalStore } from "react";
import { db } from "../data/db";
import { GENRES } from "./genres";

// La file d'envoi : la liste de ce qui a changé sur ce téléphone et n'est pas encore parti au foyer.
// Elle ne garde que des clés (« tache:abc », « horaire:moi|2026-11-26 ») : au moment d'envoyer,
// on relit l'état actuel dans la base. Absent = supprimé.

const CLE = "echo-a-envoyer";
type File = Record<string, number>; // clé → numéro du dernier changement
let compteur = Date.now();
const abonnes = new Set<() => void>();
// Ceux qui montrent combien de changements attendent (l'état d'Echo, le bandeau hors ligne) : prévenus aussi quand la file se vide.
// À part des abonnés ci-dessus, qui envoient : leur dire « c'est parti » relancerait un envoi.
const vues = new Set<() => void>();
const direAuxVues = () => vues.forEach((fn) => fn());

export function lireFile(): File {
  try { return JSON.parse(localStorage.getItem(CLE) || "{}") as File; } catch { return {}; }
}
const ecrire = (f: File) => { try { localStorage.setItem(CLE, JSON.stringify(f)); } catch { /* stockage plein : on renverra tout à la prochaine connexion */ } };

// « La base » : la ligne telle que le foyer la connaissait, gardée au premier changement fait ici.
// Elle sert à fusionner champ par champ si l'autre change la même ligne avant que ce changement soit parti (voir fusion.ts).
const BASES = "echo-bases";
type Bases = Record<string, unknown>;
export function lireBases(): Bases {
  try { return JSON.parse(localStorage.getItem(BASES) || "{}") as Bases; } catch { return {}; }
}
// Les genres fusionnés champ par champ : les tâches, et les modules qui le demandent (genres.ts).
export const fusionnable = (cle: string) => { const g = cle.slice(0, cle.indexOf(":")); return g === "tache" || !!GENRES[g]?.fusion; };
// Les bases ne sont gardées que si ce téléphone est dans un foyer (le moteur le dit) : seul, il n'y a personne avec qui fusionner,
// et elles s'entasseraient sans jamais être retirées.
let avecBases = false;
export const garderBases = (oui: boolean) => { avecBases = oui; };
// base absente : on l'oublie. Sans base (ou stockage plein), la ligne part comme avant : la dernière arrivée gagne.
// Rend true si les bases ont changé.
function placerBase(b: Bases, cle: string, base?: unknown) {
  if (base === undefined || base === null || !avecBases || !fusionnable(cle)) { if (!(cle in b)) return false; delete b[cle]; }
  else b[cle] = base;
  return true;
}
const ecrireBases = (b: Bases) => { try { localStorage.setItem(BASES, JSON.stringify(b)); } catch { /* rien */ } };
export function poserBase(cle: string, base?: unknown) {
  const b = lireBases();
  if (placerBase(b, cle, base)) ecrireBases(b);
}

// base : la ligne juste avant ce changement. Elle n'est gardée que pour le premier changement depuis le dernier envoi.
export function noter(cle: string, base?: unknown) {
  const f = lireFile();
  if (!(cle in f)) poserBase(cle, base);
  f[cle] = ++compteur;
  ecrire(f);
  abonnes.forEach((fn) => fn());
  direAuxVues();
}
// Beaucoup de changements d'un coup (récupérer une sauvegarde, écrite dans une transaction marquée « en lot ») : notés une
// fois la transaction réussie, en lisant et en écrivant la file une seule fois (une écriture par ligne figerait l'iPhone).
export function noterTout(changements: Array<[cle: string, base?: unknown]>) {
  if (!changements.length) return;
  const f = lireFile(), b = lireBases();
  let bases = false;
  for (const [cle, base] of changements) {
    if (!(cle in f) && placerBase(b, cle, base)) bases = true;
    f[cle] = ++compteur;
  }
  if (bases) ecrireBases(b);
  ecrire(f);
  abonnes.forEach((fn) => fn());
  direAuxVues();
}
// Retire ce qui est bien parti, sauf si ça a encore changé pendant l'envoi.
export function retirer(envoyes: File) {
  const f = lireFile();
  for (const [c, n] of Object.entries(envoyes)) if (f[c] === n) { delete f[c]; poserBase(c); }
  ecrire(f);
  direAuxVues();
}
// En entrant dans un autre foyer : ce qui attendait ne vaut plus rien (les clés peuvent même avoir changé de place),
// c'est « partager » qui décide de ce qui part.
export function viderFile() {
  try { localStorage.removeItem(CLE); localStorage.removeItem(BASES); } catch { /* rien */ }
  direAuxVues();
}
export const surChangement = (fn: () => void) => { abonnes.add(fn); return () => abonnes.delete(fn); };
// Combien de changements faits ici ne sont pas encore partis au foyer, et qui veut le savoir.
export const enAttente = () => Object.keys(lireFile()).length;
export const surFile = (fn: () => void) => { vues.add(fn); return () => { vues.delete(fn); }; };
export const useEnAttente = () => useSyncExternalStore(surFile, enAttente, () => 0);
export const changements = (n: number) => `${n} changement${n > 1 ? "s" : ""} pas encore envoyé${n > 1 ? "s" : ""}`;

export const cleHoraire = (qui: string, jour: string) => `horaire:${qui}|${jour}`;

// Un changement qui vient de l'autre téléphone est appliqué dans une transaction marquée : il ne repart pas.
const distantes = new WeakSet<Transaction>();
export const marquerDistante = (tx: Transaction) => distantes.add(tx);
export const locale = (tx: Transaction) => !distantes.has(tx);
// Une récupération de sauvegarde : ses écritures sont bien d'ici (iCloud les voit comme avant), mais ce qui part au foyer est
// noté en une fois, après la réussite (noterTout), pas ligne par ligne.
const enLot = new WeakSet<Transaction>();
export const marquerEnLot = (tx: Transaction) => enLot.add(tx);
const aNoter = (tx: Transaction) => locale(tx) && !enLot.has(tx);

db.taches.hook("creating", (_pk, obj, tx) => { if (aNoter(tx)) noter("tache:" + obj.id); });
db.taches.hook("updating", (_m, pk, obj, tx) => { if (aNoter(tx)) noter("tache:" + pk, obj); });
db.taches.hook("deleting", (pk, obj, tx) => { if (aNoter(tx)) noter("tache:" + pk, obj); });
db.horaires.hook("creating", (_pk, o, tx) => { if (aNoter(tx)) noter(cleHoraire(o.qui, o.jour)); });
db.horaires.hook("updating", (_m, _pk, o, tx) => { if (aNoter(tx)) noter(cleHoraire(o.qui, o.jour)); });
db.horaires.hook("deleting", (_pk, o, tx) => { if (aNoter(tx)) noter(cleHoraire(o.qui, o.jour)); });

// Les tables des modules : même règle, une clé « genre:clé ».
for (const [genre, { table }] of Object.entries(GENRES)) {
  table.hook("creating", (pk, _o, tx) => { if (aNoter(tx)) noter(`${genre}:${pk}`); });
  table.hook("updating", (_m, pk, o, tx) => { if (aNoter(tx)) noter(`${genre}:${pk}`, o); });
  table.hook("deleting", (pk, o, tx) => { if (aNoter(tx)) noter(`${genre}:${pk}`, o); });
}
