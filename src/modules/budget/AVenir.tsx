import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../data/db";
import { auJour, plusJours } from "../../lib/dates";
import type { ContexteModule } from "../contrat";
import { lirePostes } from "./calendrier";
import { avecTickets, chf, debutBudget, jourLong, moisDe, resteAPayer, resteDuMois, type Categorie } from "./donnees";

// Une phrase sur l'argent dans « La semaine à venir » du dimanche (V2, VD4) : ce qui reste au quotidien ce mois,
// et ce qui est à payer d'ici la fin de la semaine. ctx.jour : le lundi.
export function SemaineBudget({ now, jour, aller }: ContexteModule) {
  const du = jour ?? auJour(1, now), au = plusJours(du, 6), today = auJour(0, now);
  const d = useLiveQuery(async () => {
    const postes = await lirePostes();
    const depenses = avecTickets(await db.budget_depenses.toArray(), await db.cuisine_tickets.toArray(), debutBudget(postes));
    return { reste: resteDuMois(postes, depenses, moisDe(today), today, await db.budget_categories.toArray() as Categorie[]), dus: resteAPayer(await db.budget_apayer.toArray()).filter((l) => l.echeance <= au) };
  }, [today, au], undefined);
  if (!d || (!d.reste && !d.dus.length)) return null;
  const [premier, ...autres] = d.dus;
  return (
    <section className="sav-bloc" aria-labelledby="sav-budget">
      <span className="lab" id="sav-budget">L'argent</span>
      {d.reste && <p>{d.reste.reste < 0 ? `Le quotidien a coûté ${chf(-d.reste.reste)} de plus que prévu` : `Il reste ${chf(d.reste.reste)} pour le quotidien`}, jusqu'au {jourLong(d.reste.au)}{d.reste.parJour !== null ? ` (environ ${chf(d.reste.parJour)} par jour)` : ""}.</p>}
      {premier && <p>À payer d'ici dimanche : {premier.titre}, {chf(premier.c)}{premier.echeance < today ? " (déjà en retard)" : ""}{autres.length ? `, et ${autres.length} autre${autres.length > 1 ? "s" : ""}` : ""}.</p>}
      <button type="button" className="bouton second petit" onClick={() => aller("budget")}>Ouvrir le Budget</button>
    </section>
  );
}
