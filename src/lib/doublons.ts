import { sansAccents } from "./dates";
import type { Code, Horaire } from "./horaires";
import type { Personne, Tache } from "./types";

// Le travail et le repos sont souvent écrits deux fois : dans Mes horaires, et dans le calendrier iCloud (« Travail — C5 », « Repos »).
// Une seule règle, pour l'Agenda, l'accueil et le résumé du matin :
// 1. un jour qui a un horaire cache les événements iCloud de ce jour nommés « Travail… » ou « Repos… » ;
// 2. un événement iCloud d'une journée entière nommé « Repos » ou « Congé » n'est jamais une ligne à faire :
//    il devient la pastille du jour (Repos ou Congé), sauf si Mes horaires dit déjà autre chose.
// Rien n'est effacé : les événements restent dans iCloud et sur le téléphone, ils ne sont simplement pas montrés.

const nom = (t: Tache) => sansAccents(t.titre).trim();
const DIT_HORAIRE = /^(travail|repos)(?![a-z])/;
const DIT_REPOS = /^repos(?![a-z])/;
const DIT_CONGE = /^conges?(?![a-z])/;

const concernes = (t: Tache): Personne[] => (t.qui === "nous" ? ["moi", "elle"] : [t.qui]);
const dIcloud = (t: Tache) => !!t.evt && !!t.ical;

// La pastille que vaut un événement iCloud d'une journée entière : Repos, Congé, ou rien.
export function pastilleIcloud(t: Tache): Code | null {
  if (!dIcloud(t) || t.heure) return null;
  const n = nom(t);
  return DIT_REPOS.test(n) ? "R" : DIT_CONGE.test(n) ? "CHR" : null;
}

// Les tâches à montrer, et les horaires complétés par les pastilles venues d'iCloud.
export function sansDoublons(taches: Tache[], horaires: Horaire[]): { taches: Tache[]; horaires: Horaire[] } {
  const poses = new Set(horaires.map((h) => h.qui + "|" + h.jour));
  const ajoutes = new Map<string, Horaire>();
  const montrees = taches.filter((t) => {
    if (!dIcloud(t)) return true;
    const code = pastilleIcloud(t);
    if (code) {
      for (const qui of concernes(t)) {
        const cle = qui + "|" + t.jour;
        if (!poses.has(cle) && !ajoutes.has(cle)) ajoutes.set(cle, { qui, jour: t.jour, code });
      }
      return false;
    }
    return !(DIT_HORAIRE.test(nom(t)) && concernes(t).some((qui) => poses.has(qui + "|" + t.jour)));
  });
  return { taches: montrees, horaires: ajoutes.size ? [...horaires, ...ajoutes.values()] : horaires };
}
