import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../data/db";
import { auJour, plusJours } from "../../lib/dates";
import { noterOuverture } from "../../lib/ouverture";
import type { ContexteModule } from "../contrat";

const court = (jour: string) => new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");

// Les repas de la semaine qui vient, dans « La semaine à venir » du dimanche (V2, VD4). ctx.jour : le lundi.
export function SemaineCuisine({ now, jour, aller }: ContexteModule) {
  const du = jour ?? auJour(1, now), au = plusJours(du, 6);
  const repas = useLiveQuery(async () => (await db.cuisine_repas.where("jour").between(du, au, true, true).toArray()).filter((r) => !r.propose).sort((a, b) => a.jour.localeCompare(b.jour)), [du, au], undefined);
  if (!repas) return null;
  const prevoir = () => { noterOuverture("cuisine/semaine"); aller("cuisine"); };
  return (
    <section className="sav-bloc" aria-labelledby="sav-cuisine">
      <span className="lab" id="sav-cuisine">Les repas</span>
      {repas.length ? (
        <>
          <p>{repas.length === 7 ? "Les sept soirs sont prévus." : `${repas.length} soir${repas.length > 1 ? "s" : ""} prévu${repas.length > 1 ? "s" : ""} sur sept.`}</p>
          <ul className="sav-repas">{repas.map((r) => <li key={r.jour}><b>{court(r.jour)}</b><span>{r.plat}</span></li>)}</ul>
        </>
      ) : <p>Rien de prévu pour l'instant. Echo peut proposer la semaine en partant du stock.</p>}
      {repas.length < 7 && <button type="button" className="bouton second petit" onClick={prevoir}>Prévoir les repas</button>}
    </section>
  );
}
