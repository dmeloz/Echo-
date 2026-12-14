import { ChevronLeft, ChevronRight } from "pulsoicon-react";
import { useState } from "react";
import { plusJours } from "../../lib/dates";
import type { Tache } from "../../lib/types";
import { CODES, decalageLundi, joursDuMois, moisDe, moisVoisin, type Code } from "../../lib/horaires";
import type { usePorter } from "../../lib/porter";

const NOMS_JOURS = ["L", "M", "M", "J", "V", "S", "D"];
const nomMois = (mois: string) => new Date(mois + "-01T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

// Le mois en grille : ton code de travail et un point par chose prévue. Toucher un jour l'ouvre en vue Jour.
// Garder le doigt sur un jour, puis le glisser sur un autre : ce qui y était prévu y passe, avec Annuler (V2, AG6).
// de : le prénom de l'autre quand les codes montrés sont les siens (Sarah voit ceux de Dany).
export function VueMois({ taches, travail, de, today, onJour, porte }: { taches: Tache[]; travail: Map<string, Code>; de?: string; today: string; onJour: (j: string) => void; porte: ReturnType<typeof usePorter>["porte"] }) {
  const [mois, setMois] = useState(() => moisDe(today));
  const duMois = joursDuMois(mois);
  // La dernière semaine ne s'arrête pas au 30 ou au 31 : elle continue avec les premiers jours du mois suivant, en plus clair.
  const reste = (7 - ((decalageLundi(mois) + duMois.length) % 7)) % 7;
  const jours = [...duMois, ...Array.from({ length: reste }, (_, i) => plusJours(duMois[duMois.length - 1], i + 1))];
  const montres = new Set(jours);
  const parJour = new Map<string, Tache[]>();
  for (const t of taches) if (!t.fait && montres.has(t.jour)) parJour.set(t.jour, [...(parJour.get(t.jour) ?? []), t]);

  return (
    <section className="g vue-mois" aria-label={`Mois de ${nomMois(mois)}`}>
      <div className="mois-tete">
        <button type="button" className="rond-petit" aria-label="Mois précédent" data-va="avant" onClick={() => setMois(moisVoisin(mois, -1))}><ChevronLeft size={18} strokeWidth={2} animated={false} /></button>
        <b>{nomMois(mois)}</b>
        <button type="button" className="rond-petit" aria-label="Mois suivant" data-va="apres" onClick={() => setMois(moisVoisin(mois, 1))}><ChevronRight size={18} strokeWidth={2} animated={false} /></button>
      </div>
      <div className="mois-grille" key={mois}>
        {NOMS_JOURS.map((n, i) => <span key={i} className="mg-nom" aria-hidden="true">{n}</span>)}
        {Array.from({ length: decalageLundi(mois) }, (_, i) => <span key={"v" + i} />)}
        {jours.map((j) => {
          const liste = parJour.get(j) ?? [];
          const code = travail.get(j);
          const mobiles = liste.filter((t) => !t.ical?.serie);
          return (
            <button key={j} type="button" className={`mg-jour${j === today ? " auj" : ""}${j < today ? " passe" : ""}${j.startsWith(mois) ? "" : " suivant"}`} onClick={() => onJour(j)} data-jour={j}
              {...(mobiles.length ? porte("jour:" + j, mobiles.length === 1 ? mobiles[0].titre : `${mobiles.length} choses du ${Number(j.slice(8))}`, j) : {})}
              aria-label={`${new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}${code ? ", " + (de ? de + " : " : "") + CODES[code].libelle : ""} : ${liste.length ? liste.map((t) => t.titre).join(", ") : "rien de prévu"}`}>
              <b>{Number(j.slice(8))}</b>
              {code && CODES[code].court && <em className={`code-mini code-${code.toLowerCase()}`}>{CODES[code].court}</em>}
              <span className="points" aria-hidden="true">{liste.slice(0, 3).map((t) => <i key={t.id} className={t.qui === "elle" ? "elle" : t.evt ? "evt" : ""} />)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
