// Ce que Claude a lu sur un document, vérifié case par case avant de partir vers l'app : un document est une donnée, jamais un ordre.
// Une date qui n'existe pas ou trop lointaine est écartée (et comptée) ; un jour de la semaine qui contredit la date rend la ligne incertaine.
export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;
export const GENRES = ["rendez_vous", "a_faire"] as const;
export const MAX_LIGNES = 60;

export interface LigneLue {
  titre: string; genre: (typeof GENRES)[number]; jour: string; heure: string; fin: string;
  jusquau: string; // dernier jour quand ça dure plusieurs jours, sinon vide
  lieu: string; note: string; sur: boolean;
}
export interface DocumentLu { lignes: LigneLue[]; ecartees: number; fiche_horaires: boolean; remarque: string }

const texte = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const heure = (x: unknown) => (typeof x === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? x : "");
// Une vraie date du calendrier (« 2026-11-31 » n'en est pas une).
function jourVrai(x: unknown): Date | null {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return null;
  const d = new Date(x + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x ? d : null;
}
const AN = 366 * 86400_000;

export function nettoyer(lu: unknown, aujourdhui: string): DocumentLu {
  const o = (lu && typeof lu === "object" ? lu : {}) as Record<string, unknown>;
  const ici = new Date(aujourdhui + "T12:00:00Z").getTime();
  const lignes = new Map<string, LigneLue>();
  let ecartees = 0;
  for (const l of Array.isArray(o.lignes) ? o.lignes : []) {
    const x = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
    const titre = texte(x.titre, 80), d = jourVrai(x.jour);
    if (!titre || !d || d.getTime() < ici - AN || d.getTime() > ici + 2 * AN) { ecartees++; continue; }
    const jour = x.jour as string, debut = heure(x.heure), finLue = heure(x.fin), dernier = jourVrai(x.jusquau);
    const cle = `${jour}|${debut}|${titre.toLowerCase()}`;
    if (lignes.has(cle)) continue;
    if (lignes.size >= MAX_LIGNES) { ecartees++; continue; }
    const ecrit = JOURS.findIndex((j) => j === x.jour_ecrit);
    const contredit = ecrit >= 0 && ecrit !== (d.getUTCDay() + 6) % 7;
    lignes.set(cle, {
      titre, genre: GENRES.find((g) => g === x.genre) ?? "rendez_vous", jour, heure: debut,
      fin: debut && finLue > debut ? finLue : "",
      jusquau: dernier && dernier > d && dernier.getTime() - d.getTime() < AN ? x.jusquau as string : "",
      lieu: texte(x.lieu, 120), note: texte(x.note, 200), sur: x.sur === true && !contredit,
    });
  }
  return {
    lignes: [...lignes.values()].sort((a, b) => (a.jour + a.heure).localeCompare(b.jour + b.heure)),
    ecartees, fiche_horaires: o.fiche_horaires === true, remarque: texte(o.remarque, 200),
  };
}
