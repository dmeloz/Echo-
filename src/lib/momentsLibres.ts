import { auJour, minutes, plusJours } from "./dates";
import { CODES, type Horaire } from "./horaires";
import type { Personne, Tache } from "./types";

// « Nos moments libres » (V2, AG3) : les matins, après-midi et soirs où vous êtes libres tous les deux, d'après les
// horaires de travail et ce qui a une heure. Echo évite d'y placer des tâches. Une idée à essayer : un réglage l'éteint
// (Réglages → Agenda), et elle se tait quand un horaire manque (on ne devine pas).

export type Moment = "matin" | "apresmidi" | "soir";
export const MOMENTS: Record<Moment, { de: string; a: string }> = {
  matin: { de: "08:00", a: "12:00" },
  apresmidi: { de: "13:00", a: "18:00" },
  soir: { de: "18:30", a: "22:00" },
};
const ORDRE: Moment[] = ["matin", "apresmidi", "soir"];
// Libre = au moins deux heures d'affilée sans travail (après un service coupé, l'après-midi compte), et aucun rendez-vous dans le moment.
export const LIBRE_MIN = 120;
// Une chose avec une heure mais sans fin occupe une heure.
const DUREE_PAR_DEFAUT = 60;

export interface MomentLibre { jour: string; moment: Moment }
export const REGLAGE_MOMENTS = "momentsLibres";

type Plage = [number, number];
// Le travail des deux ce jour-là, en minutes, trié ; null si un horaire manque (on ne sait pas).
function travail(jour: string, horaires: Horaire[]): Plage[] | null {
  const plages: Plage[] = [];
  for (const p of ["moi", "elle"] as Personne[]) {
    const h = horaires.find((x) => x.qui === p && x.jour === jour);
    if (!h || !(h.code in CODES)) return null;
    for (const [a, b] of CODES[h.code].plages) plages.push([minutes(a), minutes(b)]);
  }
  return plages.sort((x, y) => x[0] - y[0]);
}
// Ce qui a une heure ce jour-là (pas fait) : un rendez-vous dans un moment le prend tout entier.
const rendezVous = (jour: string, taches: Tache[]): Plage[] => taches.filter((t) => t.jour === jour && t.heure && !t.fait && !t.ex)
  .map((t) => { const d = minutes(t.heure); return [d, t.fin && t.fin > t.heure ? minutes(t.fin) : d + DUREE_PAR_DEFAUT]; });

// Le plus long moment sans rien entre de et a.
function plusLongTrou(plages: Plage[], de: number, a: number): number {
  let curseur = de, max = 0;
  for (const [x, y] of plages) {
    if (y <= curseur) continue;
    if (x >= a) break;
    max = Math.max(max, Math.min(x, a) - curseur);
    curseur = Math.max(curseur, y);
    if (curseur >= a) return max;
  }
  return Math.max(max, a - curseur);
}

// Les moments libres des deux sur les jours donnés. Aujourd'hui, seulement ce qui reste à vivre.
// horaires : déjà complétés (completer) ; taches : sans doublons d'iCloud (sansDoublons).
export function momentsLibres(horaires: Horaire[], taches: Tache[], jours: string[], now: Date): MomentLibre[] {
  const today = auJour(0, now), maintenant = now.getHours() * 60 + now.getMinutes();
  const res: MomentLibre[] = [];
  for (const jour of jours) {
    if (jour < today) continue;
    const boulot = travail(jour, horaires);
    if (!boulot) continue;
    const rdv = rendezVous(jour, taches);
    for (const m of ORDRE) {
      const debut = minutes(MOMENTS[m].de), a = minutes(MOMENTS[m].a), de = Math.max(debut, jour === today ? maintenant : 0);
      if (rdv.some(([x, y]) => x < a && y > de)) continue; // un rendez-vous déjà passé ne bloque plus ce qui reste
      if (a - de >= LIBRE_MIN && plusLongTrou(boulot, de, a) >= LIBRE_MIN) res.push({ jour, moment: m });
    }
  }
  return res;
}

const NOM: Record<Moment, string> = { matin: "matin", apresmidi: "après-midi", soir: "soir" };
const CE: Record<Moment, string> = { matin: "ce matin", apresmidi: "cet après-midi", soir: "ce soir" };
const liste = (mots: string[]) => (mots.length < 2 ? mots.join("") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`);

// « mercredi soir et samedi toute la journée », « ce soir et demain après-midi ». Rien : "".
export function phraseMoments(libres: MomentLibre[], now: Date, maxJours = 4): string {
  const today = auJour(0, now), demain = auJour(1, now);
  const parJour = new Map<string, Moment[]>();
  for (const l of libres) parJour.set(l.jour, [...(parJour.get(l.jour) ?? []), l.moment]);
  const morceaux = [...parJour].map(([jour, ms]) => {
    const tout = ms.length === ORDRE.length;
    if (jour === today) return tout ? "aujourd'hui toute la journée" : liste(ms.map((m) => CE[m]));
    const nom = jour === demain ? "demain" : new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" });
    return tout ? `${nom} toute la journée` : `${nom} ${liste(ms.map((m) => NOM[m]))}`;
  });
  if (morceaux.length > maxJours) return `${morceaux.slice(0, maxJours).join(", ")} et ${morceaux.length - maxJours} autre${morceaux.length - maxJours > 1 ? "s" : ""} jour${morceaux.length - maxJours > 1 ? "s" : ""}`;
  return liste(morceaux);
}

// « La semaine à venir » (V2, VD4) : le dimanche où on l'a regardée ou passée (réglage de ce téléphone), et le lundi qui vient.
export const REGLAGE_SEMAINE_VUE = "semaineVue";
export const lundiQuiVient = (now: Date) => plusJours(auJour(0, now), ((8 - now.getDay()) % 7) || 7);
