import { useLiveQuery } from "dexie-react-hooks";
import { Check, ShoppingBasket } from "pulsoicon-react";
import { useState } from "react";
import { CarteVivante } from "../../components/CarteVivante";
import { Chiffre } from "../../components/Chiffre";
import { db } from "../../data/db";
import { auJour } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import type { ContexteModule } from "../contrat";
import { cocherArticle } from "./actions";

const MONTRES = 6;

// La carte vivante de Cuisine : le repas de ce soir, les courses (dépliables, à cocher sur place),
// et après 17 h la boîte de demain à sortir du congélateur.
export function CarteCuisine({ now, aller }: ContexteModule) {
  const today = auJour(0, now), demain = auJour(1, now);
  const d = useLiveQuery(async () => ({
    courses: (await db.cuisine_courses.toArray()).sort((a, b) => a.cree - b.cree),
    soir: await db.cuisine_repas.get(today).then((r) => (r && !r.propose ? r.plat : "")),
    sortir: await db.cuisine_stock.get(`boite-${demain}`).then((b) => (b?.lieu === "congelateur" ? b.nom : "")),
  }), [today, demain], undefined);
  const [ouverte, setOuverte] = useState(false);
  // Une case cochée ici reste visible le temps de la session (on voit qu'elle est faite), puis la liste se range.
  const [vus, setVus] = useState<Set<string>>(() => new Set());
  if (!d) return null;
  const reste = d.courses.filter((a) => !a.fait);
  const liste = d.courses.filter((a) => !a.fait || vus.has(a.id)).slice(0, MONTRES);
  const sortir = now.getHours() >= 17 && d.sortir;
  const jourDeCourses = [5, 6].includes(now.getDay()) && reste.length > 0;
  return (
    <CarteVivante id="cuisine" titre="Cuisine" Icone={ShoppingBasket} urgent={!!sortir || jourDeCourses} aller={aller}>
      <p className="cv-grand">{d.soir ? <>Ce soir : {d.soir}</> : "Rien de prévu ce soir"}</p>
      {sortir && <p className="cv-alerte">À sortir du congélateur : {d.sortir}</p>}
      {d.courses.length > 0 && (
        <button type="button" className="cv-action" aria-expanded={ouverte} onClick={() => setOuverte((o) => !o)}>
          {reste.length ? <span>Courses : <Chiffre valeur={reste.length} /> article{reste.length > 1 ? "s" : ""}</span> : "Courses : tout est pris"}
          <span className="cv-plus" aria-hidden="true">{ouverte ? "Fermer" : "Voir"}</span>
        </button>
      )}
      {ouverte && (
        <ul className="cv-liste">
          {liste.map((a) => (
            <li key={a.id}>
              <button type="button" className={a.fait ? "fait" : ""} aria-pressed={!!a.fait} onClick={() => { vibrer(8); setVus((v) => new Set(v).add(a.id)); cocherArticle(a.id); }}>
                <span className="cv-coche" aria-hidden="true"><Check size={12} strokeWidth={3.2} autoAnimated={false} play={!!a.fait} /></span>
                <span>{a.nom}{a.qte ? <small> · {a.qte}</small> : null}</span>
              </button>
            </li>
          ))}
          {reste.length > MONTRES && <li className="cv-encore">et {reste.length - MONTRES} de plus dans Cuisine</li>}
        </ul>
      )}
    </CarteVivante>
  );
}
