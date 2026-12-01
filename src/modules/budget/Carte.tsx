import { useLiveQuery } from "dexie-react-hooks";
import { Wallet } from "pulsoicon-react";
import { CarteVivante } from "../../components/CarteVivante";
import { Chiffre } from "../../components/Chiffre";
import { db } from "../../data/db";
import { lirePostes } from "./calendrier";
import { auJour } from "../../lib/dates";
import type { ContexteModule } from "../contrat";
import { aRemplir, bilan, chf, chfRond, echeancesDu, moisDe } from "./donnees";

// La carte vivante du Budget : ce qui te reste ce mois-ci (une barre qui se vide doucement), et ce qui est à payer aujourd'hui.
// Pas de bouton « payer » ici : ce qui coûte de l'argent se fait dans le Budget.
export function CarteBudget({ proprio, now, aller }: ContexteModule) {
  const d = useLiveQuery(async () => ({ postes: await lirePostes(), apayer: await db.budget_apayer.toArray() }), [], undefined);
  if (!d?.postes.length) return null;
  const today = auJour(0, now), mois = moisDe(today), b = bilan(d.postes, mois);
  const dues = echeancesDu(today, today, d.apayer, d.postes);
  const total = dues.reduce((s, e) => s + e.c, 0);
  const retard = dues.some((e) => e.retard);
  const pret = b.revenu[proprio] > 0 && !d.postes.some((p) => aRemplir(p, mois));
  const part = pret ? Math.max(0, Math.min(1, b.reste[proprio] / b.revenu[proprio])) : 0;
  return (
    <CarteVivante id="budget" titre="Budget" Icone={Wallet} urgent={dues.length > 0} aller={aller}>
      {pret ? <>
        <p className="cv-grand cv-chiffre">Il te reste <Chiffre valeur={b.reste[proprio]} format={chfRond} /></p>
        <div className="cv-barre" role="img" aria-label={`${Math.round(part * 100)} % de ton revenu reste ce mois-ci`}><i style={{ width: `${part * 100}%` }} /></div>
        <p className="cv-petit">Commun : {chfRond(b.resteCommun)}</p>
      </> : <p className="cv-grand">Des montants à remplir</p>}
      {dues.length > 0 && <p className="cv-alerte">{retard ? "En retard" : "À payer aujourd'hui"} : {dues.length === 1 ? `${dues[0].titre}, ${chf(total)}` : `${dues.length} choses, ${chf(total)}`}</p>}
    </CarteVivante>
  );
}
