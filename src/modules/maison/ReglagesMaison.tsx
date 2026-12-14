import { poserReglage, useReglage } from "../../data/hooks";
import { INTERRUPTEUR, vibrer } from "../../lib/gestes";
import type { ContexteModule } from "../contrat";
import { OBJECTIFS } from "./donnees";

// La sous-page « Maison » des Réglages.
export function ReglagesMaison({ noms }: Pick<ContexteModule, "noms">) {
  const equilibre = useReglage("maisonEquilibre", true);
  // L'objectif convenu à deux (V2, MA6) : la part de Dany (la place « moi »), en pour cent.
  const objectif = useReglage<number>("maisonObjectif", 50);
  const nomObjectif = (o: number) => (o === 50 ? "Moitié-moitié" : `${noms.moi} ${o} %, ${noms.elle} ${100 - o} %`);
  return (
    <section className="g reglages">
      <span className="lab">Corvées</span>
      <label className="module-ligne">
        <span><b>Montrer l'équilibre</b><small>Une barre sous les corvées : où vous en êtes sur 4 semaines, autour de ce que vous avez convenu. Ce réglage vaut pour ce téléphone.</small></span>
        <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={equilibre} onChange={() => poserReglage("maisonEquilibre", !equilibre)} />
      </label>
      {equilibre && (
        <>
          <span className="lab" id="lab-objectif">Ce que vous avez convenu</span>
          <div className="puces" role="group" aria-labelledby="lab-objectif">
            {OBJECTIFS.map((o) => <button key={o} type="button" className="puce" aria-pressed={objectif === o} onClick={() => { vibrer(); poserReglage("maisonObjectif", o); }}>{nomObjectif(o)}</button>)}
          </div>
          <p className="aide-champ">Par exemple 60/40 pendant un mois chargé pour l'un des deux. Choisissez-le ensemble : il se règle sur chaque téléphone.</p>
        </>
      )}
    </section>
  );
}
