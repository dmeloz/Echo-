import { auJour, minutes, plusJours } from "./dates";
import type { Personne, Tache } from "./types";

// Ce qui arrive après aujourd'hui, pour une journée libre (components/JourLibre).
const parOrdre = (a: Tache, b: Tache) => a.jour.localeCompare(b.jour) || (a.heure ? minutes(a.heure) : 9999) - (b.heure ? minutes(b.heure) : 9999) || a.cree - b.cree;

export function aVenir(taches: Tache[], now: Date, proprio: Personne) {
  const today = auJour(0, now);
  const fin = plusJours(today, 6);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Un rendez-vous encore à venir aujourd'hui compte aussi : c'est lui, le prochain.
  const plusTardAujourdhui = (t: Tache) => t.jour === today && t.evt && !!t.heure && minutes(t.fin || t.heure) >= nowMin;
  const futur = taches.filter((t) => !t.fait && (t.jour > today || plusTardAujourdhui(t))).sort(parOrdre);
  // Le prochain rendez-vous (sinon la prochaine chose), même au-delà de la semaine.
  const prochain = futur.find((t) => t.evt) ?? futur[0];
  // Ramener à aujourd'hui : seulement les tâches à soi (ou à deux) de la semaine ; pas un rendez-vous, pas une copie d'iCloud, pas celles de l'autre.
  const avance = futur.filter((t) => !t.evt && !t.ical && t.jour > today && t.jour <= fin && (t.qui === proprio || t.qui === "nous") && t.id !== prochain?.id).slice(0, 3);
  return { prochain, avance };
}

