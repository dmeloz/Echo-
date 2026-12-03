import { sansAccents } from "./dates";
import { CODES, type Code, type Horaire } from "./horaires";
import type { Personne, Tache } from "./types";

// Le travail et le repos sont souvent écrits deux fois : dans Mes horaires, et dans le calendrier iCloud (« Travail — C5 », « Repos »).
// Une seule règle, pour l'Agenda, l'accueil et le résumé du matin :
// 1. un jour qui a un horaire cache les événements iCloud de ce jour nommés « Travail », « Travail — C5 » ou « Repos » ;
// 2. un événement iCloud d'une journée entière nommé « Repos » ou « Congé » devient la pastille du jour au lieu d'une ligne à faire.
//    Il passe devant un horaire calculé (les horaires fixes). Si un horaire saisi à la main dit qu'on travaille ce jour-là,
//    les deux se contredisent : la ligne iCloud reste visible.
// Rien n'est effacé : les événements restent dans iCloud et sur le téléphone, ils ne sont simplement pas montrés.
// Seules ces formes courtes sont reconnues : « Travail — réunion parents » ou « Repos chez mamie » restent des lignes.

const nom = (t: Tache) => sansAccents(t.titre).trim();
const DIT_HORAIRE = /^(travail|repos)(\s*[-–—:]?\s*[a-z]{0,3}\d{0,2})?$/;
const DIT_REPOS = /^repos$/;
const DIT_CONGE = /^conges?$/;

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
  const parCle = new Map(horaires.map((h) => [h.qui + "|" + h.jour, h]));
  const ajoutes = new Map<string, Horaire>();
  const montrees = taches.filter((t) => {
    if (!dIcloud(t)) return true;
    const cles = concernes(t).map((qui) => ({ qui, cle: qui + "|" + t.jour }));
    const code = pastilleIcloud(t);
    if (code) {
      // Un horaire saisi à la main qui dit « travail » contredit le repos d'iCloud : on laisse voir la ligne.
      if (cles.some(({ cle }) => { const h = parCle.get(cle); return h && !CODES[h.code].auto && CODES[h.code].travail; })) return true;
      for (const { qui, cle } of cles) {
        const h = parCle.get(cle);
        if ((!h || CODES[h.code].auto) && !ajoutes.has(cle)) ajoutes.set(cle, { qui, jour: t.jour, code });
      }
      return false;
    }
    return !(DIT_HORAIRE.test(nom(t)) && cles.some(({ cle }) => parCle.has(cle)));
  });
  if (!ajoutes.size) return { taches: montrees, horaires };
  // La pastille remplace l'horaire calculé du même jour.
  return { taches: montrees, horaires: [...horaires.filter((h) => !ajoutes.has(h.qui + "|" + h.jour)), ...ajoutes.values()] };
}

// Les jours où la pastille d'une personne vient d'iCloud et non de Mes horaires : on ne propose pas de la « changer ».
export function joursIcloud(avant: Horaire[], apres: Horaire[], qui: Personne): Set<string> {
  const deja = new Set(avant);
  return new Set(apres.filter((h) => h.qui === qui && !deja.has(h)).map((h) => h.jour));
}
