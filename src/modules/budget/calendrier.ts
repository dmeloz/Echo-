import { liveQuery } from "dexie";
import { db } from "../../data/db";
import { poserDebuts, type Poste } from "./donnees";

// Les postes du budget, lus avec le calendrier des mois : les débuts choisis à la main sont posés avant tout calcul (moisDe, bornes).
// Toute lecture des postes du module passe par ici.
export async function lirePostes(): Promise<Poste[]> {
  const postes = await db.budget_postes.toArray();
  poserDebuts(postes);
  return postes;
}
// Et en plus, à chaque changement venu de l'autre téléphone, même si aucune page du Budget n'est ouverte.
let suivi = false;
export function suivreCalendrier(): void {
  if (suivi || typeof indexedDB === "undefined") return;
  suivi = true;
  // Une erreur passagère de la base : on se réabonne un peu plus tard.
  liveQuery(() => db.budget_postes.toArray()).subscribe({ next: poserDebuts, error: () => { suivi = false; setTimeout(suivreCalendrier, 5_000); } });
}
