import { auJour, minutes } from "./dates";
import type { Tache } from "./types";

// Ce qui arrive après aujourd'hui, pour une journée sans rien à faire (components/Prochain).
const parOrdre = (a: Tache, b: Tache) => a.jour.localeCompare(b.jour) || (a.heure ? minutes(a.heure) : 9999) - (b.heure ? minutes(b.heure) : 9999) || a.cree - b.cree;

export function prochainAVenir(taches: Tache[], now: Date): Tache | undefined {
  const today = auJour(0, now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Un rendez-vous encore à venir aujourd'hui compte aussi : c'est lui, le prochain.
  const plusTardAujourdhui = (t: Tache) => t.jour === today && t.evt && !!t.heure && minutes(t.fin || t.heure) >= nowMin;
  const futur = taches.filter((t) => !t.fait && (t.jour > today || plusTardAujourdhui(t))).sort(parOrdre);
  // Le prochain rendez-vous (sinon la prochaine chose), même au-delà de la semaine.
  return futur.find((t) => t.evt) ?? futur[0];
}
