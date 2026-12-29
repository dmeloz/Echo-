import { CalendarClock, ChevronRight } from "pulsoicon-react";
import { heureFr, libelleJour } from "../lib/dates";
import type { Tache } from "../lib/types";

// Rien à faire aujourd'hui : pas de grande carte vide, une seule ligne avec ce qui arrive (retour de Dany, 28/12).
export function Prochain({ t, now, onOuvrir }: { t: Tache; now: Date; onOuvrir: (t: Tache) => void }) {
  const quand = `${libelleJour(t.jour, now)}${t.heure ? ` à ${heureFr(t.heure).replace(/^0/, "")}` : ""}`;
  return (
    <button type="button" className="ligne-journee prochain" onClick={() => onOuvrir(t)}>
      <CalendarClock size={20} strokeWidth={1.6} animated={false} />
      <span>Prochain : <b>{t.titre}</b><small>{quand}</small></span>
      <ChevronRight size={18} strokeWidth={1.6} animated={false} />
    </button>
  );
}
