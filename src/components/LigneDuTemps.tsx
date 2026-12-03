import { minutes, heureFr } from "../lib/dates";
import { CODES, type Code } from "../lib/horaires";
import type { Tache } from "../lib/types";

// La ligne du temps du jour : une fine frise de 6 h à 23 h, le travail en bandes, les rendez-vous et les tâches à heure fixe
// en points (un toucher ouvre la tâche), le trajet (aller et retour) en pointillés de part et d'autre du travail, et « maintenant » qui avance. Rien à heure fixe et pas de travail, ou tout est passé : rien ne s'affiche.
// Un trajet : [départ, arrivée] en minutes depuis minuit.
export type Trajet = [number, number];
interface Props { aHeure: Tache[]; travail?: Code; trajets?: Trajet[]; nowMin: number; onOuvrir: (t: Tache) => void }

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function LigneDuTemps({ aHeure, travail, trajets = [], nowMin, onOuvrir }: Props) {
  const plages = travail ? CODES[travail].plages : [];
  // Tout est passé (le soir, la journée finie) : la frise s'efface.
  const finJournee = Math.max(-1, ...aHeure.map((t) => minutes(t.fin || t.heure)), ...plages.map(([, b]) => minutes(b)), ...trajets.map(([, b]) => b));
  if (finJournee < nowMin) return null;
  const tous = [...aHeure.map((t) => minutes(t.heure)), ...plages.flat().map(minutes), ...trajets.flat(), nowMin];
  const debut = Math.min(6 * 60, Math.floor(Math.min(...tous) / 60) * 60), fin = Math.max(23 * 60, Math.ceil(Math.max(...aHeure.map((t) => minutes(t.fin || t.heure)), ...plages.flat().map(minutes), ...trajets.flat()) / 60) * 60);
  const pos = (m: number) => `${((Math.min(fin, Math.max(debut, m)) - debut) / (fin - debut)) * 100}%`;
  // Deux points trop proches pour deux doigts (moins de 44 px sur une frise d'environ 340 px) n'en font qu'un : il ouvre le premier,
  // et les suivants restent dans la liste de la journée (le point le dit).
  const seuil = ((fin - debut) * 44) / 340;
  const groupes: Tache[][] = [];
  for (const t of [...aHeure].sort((x, y) => minutes(x.heure) - minutes(y.heure))) {
    const g = groupes.at(-1);
    if (g && minutes(t.heure) - minutes(g[0].heure) < seuil) g.push(t); else groupes.push([t]);
  }
  const reperes = [debut, 12 * 60, 18 * 60, fin].filter((m, i, l) => l.indexOf(m) === i);
  return (
    <div className="frise" aria-label="Ta journée heure par heure">
      <div className="fr-rail">
        {plages.map(([a, b]) => <span key={a} className="fr-travail" style={{ left: pos(minutes(a)), width: `calc(${pos(minutes(b))} - ${pos(minutes(a))})` }} title={`Travail ${heureFr(a)} – ${heureFr(b)}`} />)}
        {trajets.map(([a, b]) => <span key={"t" + a} className="fr-trajet" style={{ left: pos(a), width: `calc(${pos(b)} - ${pos(a)})` }} title={`Trajet ${heureFr(hm(a))} – ${heureFr(hm(b))}`} />)}
        <span className="fr-maintenant" style={{ left: pos(nowMin) }} aria-hidden="true" />
        {groupes.map((g) => (
          <button key={g[0].id} type="button" className={`fr-point${g.some((t) => t.evt) ? " evt" : ""}${g.every((t) => minutes(t.fin || t.heure) < nowMin) ? " passe" : ""}${g.length > 1 ? " groupe" : ""}`} style={{ left: pos(minutes(g[0].heure)) }}
            aria-label={`${g[0].titre}, ${heureFr(g[0].heure)}${g.length > 1 ? ` (et ${g.length - 1} autre${g.length > 2 ? "s" : ""} juste après, dans la liste)` : ""}`} onClick={() => onOuvrir(g[0])} />
        ))}
      </div>
      <div className="fr-reperes" aria-hidden="true">
        {reperes.map((m) => <span key={m} style={{ left: pos(m) }}>{Math.floor(m / 60)} h</span>)}
      </div>
    </div>
  );
}
