import { useLiveQuery } from "dexie-react-hooks";
import { House } from "pulsoicon-react";
import { CarteVivante } from "../../components/CarteVivante";
import { db } from "../../data/db";
import { auJour } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import { autre } from "../../lib/types";
import type { ContexteModule } from "../contrat";
import { cocherCorvee } from "./actions";
import { aFaire, deborde, minutesDe, papiersDu, pourMoi } from "./donnees";

// La carte vivante de Maison : ta prochaine corvée avec « C'est fait », et les papiers qui tombent aujourd'hui.
export function CarteMaison({ noms, proprio, now, aller }: ContexteModule) {
  const d = useLiveQuery(async () => {
    const masques = ((await db.reglages.get("modulesMasques"))?.valeur as string[] | undefined) ?? [];
    const auBudget = masques.includes("budget") ? [] : (await db.budget_apayer.toArray()).filter((l) => !l.paye).map((l) => l.id);
    return { corvees: await db.maison_corvees.toArray(), papiers: await db.maison_papiers.toArray(), auBudget: new Set(auBudget) };
  }, [], undefined);
  if (!d) return null;
  const today = auJour(0, now);
  const dues = d.corvees.filter((c) => aFaire(c, now));
  // La plus en retard d'abord : c'est celle qui « attend ».
  const miennes = dues.filter((c) => pourMoi(c, proprio, now)).sort((a, b) => Number(deborde(b, now)) - Number(deborde(a, now)) || minutesDe(a.taille) - minutesDe(b.taille));
  const siennes = dues.length - miennes.length;
  const papiers = papiersDu(d.papiers, today, today, d.auBudget);
  const retard = papiers.some((p) => p.echeance! < today);
  if (!d.corvees.length && !papiers.length) return null;
  const c = miennes[0];
  return (
    <CarteVivante id="maison" titre="Maison" Icone={House} urgent={retard || (!!c && deborde(c, now))} aller={aller}>
      {c ? <>
        <p className="cv-grand">{c.nom}<small> · {minutesDe(c.taille)} min</small></p>
        <p className="cv-petit">{miennes.length > 1 ? `Puis ${miennes.length - 1} autre${miennes.length > 2 ? "s" : ""} pour toi` : "La dernière pour toi aujourd'hui"}</p>
        <button type="button" className="cv-action pleine" onClick={() => { vibrer(10); cocherCorvee(c, proprio); }}>C'est fait</button>
      </> : <p className="cv-grand">{siennes ? `Rien pour toi. ${noms[autre(proprio)]} en a ${siennes}.` : "Tout est fait pour aujourd'hui"}</p>}
      {papiers.length > 0 && <p className={retard ? "cv-alerte" : "cv-petit"}>{papiers.length === 1 ? `Papier : ${papiers[0].titre}` : `${papiers.length} papiers à régler`}{retard ? ", en retard" : ""}</p>}
    </CarteVivante>
  );
}
