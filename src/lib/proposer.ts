import { auJour, libelleJour } from "./dates";
import { autre, type Noms, type Personne, type Qui, type Tache } from "./types";

// V2, VD2 : proposer plutôt qu'attribuer. Une tâche donnée à l'autre lui arrive comme une question (« tu prends ? »)
// sur son accueil et dans son résumé, sans notification. `propose` = la place de celui ou celle qui la donne ;
// le champ s'en va dès que l'autre répond, la change ou la coche. Un rendez-vous ne se propose pas : il est dans l'agenda.

// Ce qu'on écrit dans `propose` quand `proprio` enregistre une tâche. avant : la tâche telle qu'elle était (rien pour une nouvelle).
export function proposePar(qui: Qui, proprio: Personne, evt?: boolean, avant?: Pick<Tache, "qui" | "propose">): Personne | undefined {
  if (evt || qui !== autre(proprio)) return undefined; // pour soi, à deux, ou un rendez-vous : rien à demander
  // Déjà chez l'autre : on ne repose pas la question, et on ne répond pas à sa place.
  return avant && avant.qui === qui ? avant.propose : proprio;
}

// Une question attend-elle la réponse de `proprio` ?
export const enAttente = (t: Tache, proprio: Personne) => !t.fait && !t.evt && !t.ex && t.qui === proprio && t.propose === autre(proprio);

// Les questions qui m'attendent, les plus proches d'abord.
export const propositionsPour = (taches: Tache[], proprio: Personne) =>
  taches.filter((t) => enAttente(t, proprio)).sort((a, b) => a.jour.localeCompare(b.jour) || a.cree - b.cree);

// « Sarah te propose « Sortir les poubelles », demain. » Le jour n'est dit que s'il est à venir.
export function phraseProposition(t: Tache, noms: Noms, now = new Date()): string {
  // « mercredi 16 déc. » finit déjà par un point : pas de deuxième.
  const quand = t.jour > auJour(0, now) ? `, ${libelleJour(t.jour, now).toLowerCase().replace(/\.$/, "")}` : "";
  return `${t.propose ? noms[t.propose] : "On"} te propose « ${t.titre} »${quand}.`;
}
