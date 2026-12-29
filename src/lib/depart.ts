// Le « Nouveau départ » de la bêta 1 : le jour où Dany et Sarah commencent à vraiment utiliser Echo.
// Chaque téléphone passe une fois par le parcours (src/components/NouveauDepart.tsx), puis le réglage « depart » vaut DEPART.
// Pour un autre départ un jour (bêta 2…), changer DEPART : le parcours revient une fois sur chaque téléphone.
export const DEPART = "beta1";

// undefined : pas encore lu (on n'affiche rien) ; sinon, le parcours est à faire tant que le réglage n'est pas DEPART.
export const departAFaire = (valeur: unknown): boolean | undefined => (valeur === undefined ? undefined : valeur !== DEPART);

// Ce qui tourne une fois le parcours fini, d'après les réglages de ce téléphone : la dernière page le dit en phrases.
export interface EtatRoutines {
  rappels: { actif: boolean; aLHeure: boolean; matin: string | null };
  soleil: boolean;          // le résumé du matin sur l'accueil
  habituels: boolean | null; // null : Cuisine éteint
  budget: { mois: string; jusquA: string } | null; // null : Budget éteint
  echo: { actif: boolean; seul: boolean };
}
const heure = (h: string) => h.replace(/^0/, "").replace(":", " h ").replace(/ h 00$/, " h");

export function routines(e: EtatRoutines): string[] {
  const r = e.rappels, l: string[] = [];
  if (r.actif && r.matin) l.push(`Chaque matin à ${heure(r.matin)}, ta journée en notification.`);
  else if (e.soleil) l.push("Chaque matin, ta journée en haut de l'accueil.");
  if (r.actif && r.aLHeure) l.push("Un rappel à l'heure de chaque tâche qui en a une.");
  if (!r.actif) l.push("Les notifications sont éteintes sur ce téléphone : tu peux les allumer dans Réglages, Notifications.");
  if (e.habituels) l.push("Echo remet dans les courses ce que vous achetez souvent.");
  if (e.budget) l.push(`Le budget de ${e.budget.mois} : chaque dépense notée compte, jusqu'au ${e.budget.jusquA}.`);
  if (e.echo.actif) l.push(e.echo.seul ? "Echo fait seul les petites choses, et tu peux toujours annuler." : "Echo te demande avant de changer quoi que ce soit.");
  return l;
}
