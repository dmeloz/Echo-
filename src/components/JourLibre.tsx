import { auJour, heureFr, libelleJour } from "../lib/dates";
import { aVenir } from "../lib/aVenir";
import type { Personne, Tache } from "../lib/types";
import { deplacer } from "../data/actions";
import { toast } from "sonner";
import { echecEcriture } from "../lib/messages";

// Une journée sans rien d'ouvert n'est pas une page vide : on montre ce qui arrive (le prochain rendez-vous)
// et, si on a de l'élan, de quoi prendre de l'avance (trois choses de la semaine, ramenées à aujourd'hui d'un toucher).
interface Props { taches: Tache[]; now: Date; proprio: Personne; onOuvrir: (t: Tache) => void }

export function JourLibre({ taches, now, proprio, onOuvrir }: Props) {
  const { prochain, avance } = aVenir(taches, now, proprio);
  const quand = (t: Tache) => `${libelleJour(t.jour, now)}${t.heure ? ` à ${heureFr(t.heure).replace(/^0/, "")}` : ""}`;
  if (!prochain && !avance.length) return null;
  return (
    <div className="jour-libre">
      {prochain && (
        <button type="button" className="jl-prochain" onClick={() => onOuvrir(prochain)}>
          <span className="lab">Prochain</span>
          <b>{prochain.titre}</b>
          <small>{quand(prochain)}</small>
        </button>
      )}
      {avance.length > 0 && (
        <>
          <span className="lab jl-lab">Prendre de l'avance</span>
          <ul className="jl-liste">
            {avance.map((t) => (
              <li key={t.id}>
                <button type="button" className="jl-titre" onClick={() => onOuvrir(t)}><span>{t.titre}</span><small>{quand(t)}</small></button>
                <button type="button" className="jl-ramener" onClick={() => deplacer(t, auJour(0, now)).catch((e) => toast(echecEcriture(e), { duration: 7000 }))} aria-label={`Faire « ${t.titre} » aujourd'hui`}>Aujourd'hui</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
