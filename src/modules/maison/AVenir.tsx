import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../data/db";
import { auJour } from "../../lib/dates";
import type { Personne } from "../../lib/types";
import type { ContexteModule } from "../contrat";
import { echangerSemaine } from "./actions";
import { aFaire } from "./donnees";

// Les corvées dans « La semaine à venir » du dimanche (V2, VD4) : qui prend quoi cette semaine, avec « Échanger cette semaine »
// (ce qu'on a pris passe à l'autre), ou « Répartir la semaine » si rien n'est encore réparti. ctx.jour : le lundi.
export function SemaineMaison({ noms, proprio, now, jour, aller }: ContexteModule) {
  const du = jour ?? auJour(1, now);
  const corvees = useLiveQuery(() => db.maison_corvees.toArray(), [], undefined);
  if (!corvees?.length) return null;
  const prises = corvees.filter((c) => c.qui !== "moi" && c.qui !== "elle" && c.pris && c.prisJusqu && c.prisJusqu >= du);
  const combien = (p: Personne) => prises.filter((c) => c.pris === p).length;
  const lautre: Personne = proprio === "moi" ? "elle" : "moi";
  const attendent = corvees.filter((c) => aFaire(c, now)).length;
  const corv = (n: number) => `${n} corvée${n > 1 ? "s" : ""}`;
  return (
    <section className="sav-bloc" aria-labelledby="sav-maison">
      <span className="lab" id="sav-maison">Les corvées</span>
      <p>{prises.length ? `Cette semaine, tu prends ${corv(combien(proprio))} et ${noms[lautre]} ${combien(lautre)}.` : "La semaine n'est pas encore répartie."}{attendent ? ` ${corv(attendent)} ${attendent > 1 ? "attendent" : "attend"} déjà.` : ""}</p>
      {prises.length
        ? <button type="button" className="bouton second petit" onClick={() => void echangerSemaine(du)}>Échanger cette semaine</button>
        : <button type="button" className="bouton second petit" onClick={() => aller("maison")}>Répartir la semaine</button>}
    </section>
  );
}
