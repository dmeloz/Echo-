import { CalendarClock, Moon, Wallet, X } from "pulsoicon-react";
import { toast } from "sonner";
import { Chiffre } from "./Chiffre";
import { toutADemain } from "../data/actions";
import { echecEcriture } from "../lib/messages";
import { poserReglage } from "../data/hooks";
import type { ReactNode } from "react";
import type { Tache } from "../lib/types";

// Le point du soir (à l'heure du soir des Réglages, 20 h 30 par défaut) : ce qui est fait aujourd'hui,
// ce qui reste avec « Tout à demain » en un geste, et la dépense du jour (la feuille du Budget). Fermée, elle revient le lendemain soir.
// children : le panier « Ce soir » de la journée (V2, AU3), à cocher ici.
interface Props { today: string; faites: number; reste: Tache[]; avecBudget: boolean; onDepense: () => void; onFermer?: () => void; children?: ReactNode }

export function PointDuSoir({ today, faites, reste, avecBudget, onDepense, onFermer, children }: Props) {
  const fermer = () => { onFermer?.(); poserReglage("soirVu", today); };
  return (
    <section className="g point-soir" aria-labelledby="lab-soir">
      <div className="taches-tete">
        <span className="lab" id="lab-soir"><Moon size={15} strokeWidth={1.6} animated={false} /> Le point du soir</span>
        <button type="button" className="ps-fermer" onClick={fermer} aria-label="Fermer le point du soir"><X size={18} strokeWidth={2} animated={false} /></button>
      </div>
      <p className="ps-bilan">{faites ? <><Chiffre valeur={faites} /> chose{faites > 1 ? "s" : ""} faite{faites > 1 ? "s" : ""} aujourd'hui.</> : "Rien de coché aujourd'hui, ça arrive."}{reste.length ? ` Il t'en reste ${reste.length}.` : " Plus rien d'ouvert pour aujourd'hui."}</p>
      {children && <div className="ps-panier"><span className="lab">Pour ce soir</span>{children}</div>}
      <div className="ps-actions">
        {reste.length > 0 && (
          <button type="button" className="ps-bouton" onClick={() => toutADemain(reste).catch((e) => toast(echecEcriture(e), { duration: 7000 }))}>
            <CalendarClock size={17} strokeWidth={1.8} animated={false} />Tout à demain
          </button>
        )}
        {avecBudget && (
          <button type="button" className="ps-bouton" onClick={onDepense}>
            <Wallet size={17} strokeWidth={1.8} animated={false} />Une dépense aujourd'hui ?
          </button>
        )}
      </div>
    </section>
  );
}
