import { sansAccents } from "./dates";

// Tâche ou événement ? Décidé seul pendant qu'on tape, comme dans l'ajout en une ligne (on peut toujours changer d'un toucher).
// Un événement : un moment où l'on est quelque part (dentiste, resto, réunion), pas une chose à cocher.
// - une phrase qui commence par un geste à faire reste une tâche (« Appeler la banque à 10 h », « Prendre rendez-vous chez le dentiste ») ;
// - sinon un mot de rendez-vous suffit (« Dentiste jeudi 14 h », « Anniversaire de Léa samedi »), ou une heure (« Paul et Julie à 19 h »).
const RDV = /\b(rdv|rendez[- ]vous|medecin|docteur|dentiste|orthodontiste|ophtalmo|gyneco|pediatre|kine|osteo|physio|coiffeur|veterinaire|veto|reunion|entretien|anniversaire|mariage|bapteme|diner|dejeuner|souper|brunch|resto|restaurant|apero|cinema|cine|concert|spectacle|theatre|match|soiree|fete|vol|train|visite|seance|consultation|cours de)\b/;
// Les repas sont des moments, même s'ils finissent en -er.
const MOMENTS = new Set(["diner", "dejeuner", "souper", "gouter", "bruncher"]);
// Un premier mot à l'infinitif (appeler, finir, prendre…) : c'est une chose à faire.
const GESTE = /^(?:aller |penser a |ne pas oublier (?:de |d'))?([a-z]+(?:er|ir|re))\b/;

export function estEvenement(titre: string, heure: string): boolean {
  const t = sansAccents(titre).trim();
  const m = GESTE.exec(t);
  if (m && !MOMENTS.has(m[1]) && !RDV.test(m[1])) return false; // « anniversaire », « cinéma » ne sont pas des verbes
  return RDV.test(t) || !!heure;
}
