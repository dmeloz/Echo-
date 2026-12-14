import { auJour, heureFr, libelleJour, minutes, plusJours } from "./dates";
import { CODES, heuresDe, type Horaire } from "./horaires";
import type { Noms, Personne, Tache } from "./types";

// Un horaire qui change, expliqué en une phrase (V2, AG2) : sur l'accueil des deux téléphones, une fois, avec ce que ça touche.
// « L'horaire de Dany change jeudi 18 déc. : travail de 12 h à 21 h. « Dentiste » (15 h) tombe pendant le travail. »
// Seulement un horaire corrigé après coup (« Mon horaire a changé »), d'aujourd'hui à dans deux semaines, pas encore vu ici.
export interface Changement { cle: string; texte: string }
export const cleChangement = (h: Horaire) => `${h.qui}|${h.jour}|${h.code}`;

export function changementHoraire(horaires: Horaire[], taches: Tache[], noms: Noms, proprio: Personne, vus: string[], now = new Date()): Changement | null {
  const today = auJour(0, now), fin = plusJours(today, 14);
  const h = horaires.filter((x) => x.change && x.jour >= today && x.jour <= fin && CODES[x.code] && !vus.includes(cleChangement(x)))
    .sort((a, b) => a.jour.localeCompare(b.jour) || (a.qui === proprio ? -1 : 1))[0];
  if (!h) return null;
  const c = CODES[h.code], moi = h.qui === proprio;
  const quand = libelleJour(h.jour, now).toLowerCase();
  const quoi = c.travail ? (heuresDe(h.code) ? `travail de ${heuresDe(h.code).replace(/ – /g, " à ")}` : "travail") : c.libelle.toLowerCase();
  const tete = `${moi ? "Ton horaire change" : `L'horaire de ${noms[h.qui]} change`} ${quand} : ${quoi}.`;
  if (!c.travail || !c.plages.length) return { cle: cleChangement(h), texte: tete };
  // Ce qui tombe pendant le travail : les choses à heure de ce jour-là, pour cette personne ou pour vous deux.
  const dedans = taches.filter((t) => !t.fait && t.jour === h.jour && t.heure && (t.qui === h.qui || t.qui === "nous")
    && c.plages.some(([a, b]) => minutes(t.heure) >= minutes(a) && minutes(t.heure) < minutes(b)))
    .sort((a, b) => a.heure.localeCompare(b.heure));
  const dire = (t: Tache) => `« ${t.titre} » (${heureFr(t.heure)})`;
  const suite = !dedans.length ? "Rien de prévu ne tombe dessus."
    : dedans.length === 1 ? `${dire(dedans[0])} tombe pendant le travail.`
    : `${dedans.length} choses tombent pendant le travail : ${dedans.slice(0, 2).map(dire).join(", ")}${dedans.length > 2 ? "…" : ""}.`;
  return { cle: cleChangement(h), texte: `${tete} ${suite}` };
}
