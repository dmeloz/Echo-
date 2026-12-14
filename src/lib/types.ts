export type Qui = "moi" | "elle" | "nous";
export type Niveau = 0 | 1 | 2; // 0 = plus tard, 1 = normal, 2 = important
export type Repete = "" | "jour" | "semaine" | "2semaines" | "mois" | "an";
// Les mêmes mots partout (feuille, lignes, aperçu).
export const REPETES: Record<Exclude<Repete, "">, string> = { jour: "chaque jour", semaine: "chaque semaine", "2semaines": "toutes les 2 semaines", mois: "chaque mois", an: "chaque année" };

export interface Tache {
  id: string;
  titre: string;
  qui: Qui;
  jour: string; // AAAA-MM-JJ
  heure: string; // HH:MM ou ""
  soir?: boolean; // V2 (AU3) : pour ce soir, sans heure précise (le panier « Ce soir » d'Aujourd'hui et la carte du soir)
  niveau: Niveau | null; // null = proposé par l'app
  repete: Repete;
  note: string;
  fait: number | null;
  faitLe: string | null;
  faitPar?: Personne; // qui l'a cochée (pour « Sarah a fait… »)
  par?: Personne; // V2 (LI5) : qui l'a ajoutée, montré dans le détail (« Ajouté par Sarah ») ; jamais compté ni comparé
  merci?: Personne; // V2 (VD5) : l'autre a dit merci pour cette chose faite (vu une fois sur l'accueil de qui l'a faite ; ni compteur ni historique)
  propose?: Personne; // donnée à l'autre par cette personne, qui n'a pas encore répondu (lib/proposer.ts)
  rendue?: boolean; // l'autre a répondu « Pas moi » : elle est revenue chez qui l'avait donnée, qui ne l'a pas encore vu
  ordre?: number; // rang choisi à la main, parmi les tâches de même importance
  suite?: string | null; // id de la prochaine occurrence créée en cochant
  cree: number;
  ex?: boolean; // tâche d'exemple
  etapes?: Etape[]; // sous-tâches
  evt?: boolean; // un événement (rendez-vous) : pas de case à cocher
  fin?: string; // heure de fin d'un événement, HH:MM
  ical?: Ical; // le lien avec le calendrier iCloud
}

// Où se trouve l'événement dans iCloud. serie = occurrence d'une série ou d'un événement sur plusieurs jours (lecture seule).
export interface Ical { uid: string; href: string; serie?: boolean }

export interface Noms { moi: string; elle: string }

// « moi » et « elle » sont deux places dans le foyer (les prénoms viennent du foyer), quel que soit le téléphone.
// Le propriétaire du téléphone est choisi au premier lancement.
export type Personne = "moi" | "elle";
export const autre = (p: Personne): Personne => (p === "moi" ? "elle" : "moi");

export interface Etape { id: string; texte: string; fait: boolean }

// Le prénom de l'autre tant qu'il n'a pas rejoint le foyer (Echo est l'app de Dany et Sarah).
export const autrePrenom = (prenom: string) => (prenom.trim().toLowerCase() === "sarah" ? "Dany" : "Sarah");
