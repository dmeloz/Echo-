import { heureFr, minutes } from "./dates";
import type { Tache } from "./types";

// La page suit l'heure : le matin on regarde la journée, le soir on fait le bilan et on regarde demain.
export type Moment = "matin" | "journee" | "soir";
export const momentDe = (heure: number): Moment => (heure < 12 ? "matin" : heure < 18 ? "journee" : "soir");

const choses = (n: number) => `${n} chose${n > 1 ? "s" : ""}`;
const hh = (h: string) => heureFr(h).replace(/^0/, "");
const dans = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`);

export interface Jour {
  ouvertes: number;
  faites: number;
  // Ce qui est à heure fixe aujourd'hui et pas fini (tâches et rendez-vous), et la première chose de demain.
  aHeure: Tache[];
  demain?: Tache;
  nowMin: number;
}

// La phrase du haut de l'accueil. Une chose qui approche (moins d'une heure) se met à compter.
export function phraseDuJour(j: Jour, moment: Moment): string {
  const { ouvertes, faites, nowMin } = j;
  const enCours = j.aHeure.find((t) => t.evt && t.fin && minutes(t.heure) <= nowMin && minutes(t.fin) > nowMin);
  // Une tâche reste « la suivante » jusqu'à 15 minutes après son heure ; un rendez-vous, jusqu'à son début.
  const suivante = j.aHeure.filter((t) => minutes(t.heure) >= nowMin - (t.evt ? 0 : 15)).sort((a, b) => minutes(a.heure) - minutes(b.heure))[0];
  const ecart = suivante ? minutes(suivante.heure) - nowMin : Infinity;
  const bientot = enCours ? `${enCours.titre} en ce moment.` : ecart <= 60 ? (ecart <= 0 ? `${suivante!.titre} maintenant.` : `${suivante!.titre} dans ${dans(ecart)}.`) : "";

  let base: string;
  if (moment === "soir") {
    if (!ouvertes) base = faites ? `Tu as fait ${choses(faites)} aujourd'hui.` : "Soirée libre.";
    else base = faites ? `Tu as fait ${choses(faites)}, il en reste ${ouvertes}.` : `Encore ${choses(ouvertes)} ce soir.`;
    const d = j.demain;
    if (!bientot && d) base += d.heure ? ` Demain commence par ${d.titre} à ${hh(d.heure)}.` : ` Demain : ${d.titre}.`;
  } else if (!ouvertes) base = faites ? `Tu as fait ${choses(faites)} aujourd'hui.` : "Rien de prévu, rien ne presse.";
  else base = `${choses(ouvertes)} à faire${!bientot && suivante && !suivante.evt ? `, la prochaine à ${hh(suivante.heure)}` : ""}.`;
  // Un rendez-vous plus tard dans la journée est dit à la fin (s'il ne compte pas déjà).
  const rdv = !bientot && suivante?.evt ? ` ${suivante.titre} à ${hh(suivante.heure)}.` : "";
  return [bientot, base + rdv].filter(Boolean).join(" ");
}
