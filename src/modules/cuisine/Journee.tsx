import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight, Snowflake } from "pulsoicon-react";
import { db } from "../../data/db";
import { auJour } from "../../lib/dates";
import type { ContexteModule } from "../contrat";

// La ligne de la journée : à partir de 17 h, la boîte de demain qui est au congélateur est à sortir ce soir.
// Seulement pour aujourd'hui. Rien à dire : rien ne s'affiche.
export function JourneeCuisine({ now, aller, jour }: ContexteModule) {
  const today = auJour(0, now), demain = auJour(1, now);
  const sortir = useLiveQuery(() => db.cuisine_stock.get(`boite-${demain}`).then((b) => (b?.lieu === "congelateur" ? b.nom : "")), [demain], "");
  if (!sortir || now.getHours() < 17 || (jour ?? today) !== today) return null;
  return (
    <a className="ligne-journee" href="#cuisine" onClick={(e) => { e.preventDefault(); aller("cuisine"); }}>
      <span className="tuile-icone" aria-hidden="true"><Snowflake size={16} strokeWidth={1.8} animated={false} /></span>
      <span><b>Cuisine</b> · À sortir du congélateur : {sortir}</span>
      <ChevronRight size={16} strokeWidth={2.2} animated={false} aria-hidden="true" />
    </a>
  );
}
