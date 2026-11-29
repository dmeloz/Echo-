import { minutes, heureFr } from "../lib/dates";
import { CODES, type Code } from "../lib/horaires";
import type { Tache } from "../lib/types";

// La ligne du temps du jour : une fine frise de 6 h à 23 h, le travail en bandes, les rendez-vous et les tâches à heure fixe
// en points (un toucher ouvre la tâche), et « maintenant » qui avance. Rien à heure fixe et pas de travail, ou tout est passé : rien ne s'affiche.
interface Props { aHeure: Tache[]; travail?: Code; nowMin: number; onOuvrir: (t: Tache) => void }

export function LigneDuTemps({ aHeure, travail, nowMin, onOuvrir }: Props) {
  const plages = travail ? CODES[travail].plages : [];
  // Tout est passé (le soir, la journée finie) : la frise s'efface.
  const finJournee = Math.max(-1, ...aHeure.map((t) => minutes(t.fin || t.heure)), ...plages.map(([, b]) => minutes(b)));
  if (finJournee < nowMin) return null;
  const tous = [...aHeure.map((t) => minutes(t.heure)), ...plages.flat().map(minutes), nowMin];
  const debut = Math.min(6 * 60, Math.floor(Math.min(...tous) / 60) * 60), fin = Math.max(23 * 60, Math.ceil(Math.max(...aHeure.map((t) => minutes(t.fin || t.heure)), ...plages.flat().map(minutes)) / 60) * 60);
  const pos = (m: number) => `${((Math.min(fin, Math.max(debut, m)) - debut) / (fin - debut)) * 100}%`;
  const reperes = [debut, 12 * 60, 18 * 60, fin].filter((m, i, l) => l.indexOf(m) === i);
  return (
    <div className="frise" aria-label="Ta journée heure par heure">
      <div className="fr-rail">
        {plages.map(([a, b]) => <span key={a} className="fr-travail" style={{ left: pos(minutes(a)), width: `calc(${pos(minutes(b))} - ${pos(minutes(a))})` }} title={`Travail ${heureFr(a)} – ${heureFr(b)}`} />)}
        <span className="fr-maintenant" style={{ left: pos(nowMin) }} aria-hidden="true" />
        {aHeure.map((t) => (
          <button key={t.id} type="button" className={`fr-point${t.evt ? " evt" : ""}${minutes(t.fin || t.heure) < nowMin ? " passe" : ""}`} style={{ left: pos(minutes(t.heure)) }}
            aria-label={`${t.titre}, ${heureFr(t.heure)}`} onClick={() => onOuvrir(t)} />
        ))}
      </div>
      <div className="fr-reperes" aria-hidden="true">
        {reperes.map((m) => <span key={m} style={{ left: pos(m) }}>{Math.floor(m / 60)} h</span>)}
      </div>
    </div>
  );
}
