import { auJour, nouvelId, plusJours, plusMois } from "./dates";
import { REPETES, type Etape, type Noms, type Qui, type Repete, type Tache } from "./types";

// Ce qui vient de l'extérieur (un fichier de sauvegarde) est nettoyé avant d'entrer dans l'app :
// une tâche abîmée ne doit jamais pouvoir faire planter l'accueil.

const texte = (x: unknown, max: number, defaut = "") => (typeof x === "string" ? x.slice(0, max) : defaut);
const JOUR = /^\d{4}-\d{2}-\d{2}$/, HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function nettoyerTache(x: unknown, today = auJour()): Tache | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const titre = texte(o.titre, 140).trim();
  if (!titre) return null;
  const fait = typeof o.fait === "number" && Number.isFinite(o.fait) ? o.fait : null;
  const jour = typeof o.jour === "string" && JOUR.test(o.jour) ? o.jour : today;
  const etapes: Etape[] = Array.isArray(o.etapes)
    ? o.etapes.flatMap((e) => {
        const t = e && typeof e === "object" ? texte((e as Record<string, unknown>).texte, 200).trim() : "";
        return t ? [{ id: texte((e as Record<string, unknown>).id, 40) || nouvelId(), texte: t, fait: !!(e as Record<string, unknown>).fait }] : [];
      }).slice(0, 50)
    : [];
  const ic = o.ical && typeof o.ical === "object" ? (o.ical as Record<string, unknown>) : null;
  const ical = ic && typeof ic.uid === "string" && typeof ic.href === "string" && /^https:\/\/[\w.-]+\.icloud\.com(:\d+)?\//.test(ic.href)
    ? { uid: ic.uid.slice(0, 200), href: ic.href.slice(0, 500), ...(ic.serie === true ? { serie: true } : {}) } : null;
  const qui: Qui = o.qui === "elle" || o.qui === "nous" ? o.qui : "moi";
  const propose = o.evt !== true && (o.propose === "moi" || o.propose === "elle") && qui !== "nous" && qui !== o.propose ? o.propose : undefined;
  return {
    id: texte(o.id, 40) || nouvelId(),
    titre,
    qui,
    jour,
    heure: typeof o.heure === "string" && HEURE.test(o.heure) ? o.heure : "",
    niveau: o.niveau === 0 || o.niveau === 1 || o.niveau === 2 ? o.niveau : null,
    repete: typeof o.repete === "string" && o.repete in REPETES ? (o.repete as Repete) : "",
    note: texte(o.note, 1000),
    fait,
    faitLe: fait && typeof o.faitLe === "string" && JOUR.test(o.faitLe) ? o.faitLe : fait ? today : null,
    suite: typeof o.suite === "string" ? o.suite.slice(0, 40) : null,
    cree: typeof o.cree === "number" && Number.isFinite(o.cree) ? o.cree : Date.now(),
    ...(fait && (o.faitPar === "moi" || o.faitPar === "elle") ? { faitPar: o.faitPar } : {}),
    ...(o.par === "moi" || o.par === "elle" ? { par: o.par } : {}),
    // Un merci : seulement de l'autre, sur une chose faite.
    ...(fait && (o.faitPar === "moi" || o.faitPar === "elle") && (o.merci === "moi" || o.merci === "elle") && o.merci !== o.faitPar ? { merci: o.merci } : {}),
    // Une question en attente (lib/proposer.ts) : donnée par l'un à l'autre. Elle reste sur une tâche cochée, pour revenir si on la décoche.
    ...(propose ? { propose } : {}),
    // Rendue (« Pas moi ») : seulement une tâche ouverte, revenue chez l'un des deux, sans question en cours.
    ...(!fait && !propose && o.evt !== true && qui !== "nous" && o.rendue === true ? { rendue: true } : {}),
    ...(typeof o.ordre === "number" && Number.isFinite(o.ordre) ? { ordre: o.ordre } : {}),
    ...(o.ex === true ? { ex: true } : {}),
    ...(etapes.length ? { etapes } : {}),
    ...(o.evt === true ? { evt: true } : {}),
    // « Ce soir » : seulement une tâche sans heure (une heure dit déjà quand).
    ...(o.soir === true && o.evt !== true && !(typeof o.heure === "string" && HEURE.test(o.heure)) ? { soir: true } : {}),
    ...(o.evt === true && typeof o.fin === "string" && HEURE.test(o.fin) ? { fin: o.fin } : {}),
    ...(ical ? { ical } : {}),
  };
}

export function nettoyerNoms(x: unknown, defaut: Noms): Noms {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  return { moi: texte(o.moi, 24).trim() || defaut.moi, elle: texte(o.elle, 24).trim() || defaut.elle };
}

// Une tâche qui revient : le prochain jour, toujours après aujourd'hui.
// Chaque mois ou chaque année : le même numéro de jour (le 31 devient le dernier jour d'un mois plus court).
export function prochainJour(jour: string, repete: Exclude<Repete, "">, today = auJour()): string {
  const mois = repete === "mois" ? 1 : repete === "an" ? 12 : 0;
  const pas = repete === "jour" ? 1 : repete === "semaine" ? 7 : 14;
  for (let k = 1; ; k++) {
    const suiv = mois ? plusMois(jour, k * mois) : plusJours(jour, k * pas);
    if (suiv > today) return suiv;
  }
}
