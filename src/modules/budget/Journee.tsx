import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight, Plus, Wallet } from "pulsoicon-react";
import { db } from "../../data/db";
import { lirePostes } from "./calendrier";
import { auJour } from "../../lib/dates";
import type { ContexteModule } from "../contrat";
import { OUVRIR_DEPENSE, chf, echeancesDu } from "./donnees";

// La ligne de la journée (accueil et vue Jour de l'Agenda) : ce qui est à payer ce jour-là. Elle ouvre le Budget. Rien à payer : rien ne s'affiche.
export function JourneeBudget({ now, aller, jour }: ContexteModule) {
  const today = auJour(0, now), vu = jour ?? today;
  const d = useLiveQuery(async () => ({ apayer: await db.budget_apayer.toArray(), postes: await lirePostes() }), [], undefined);
  const dues = d ? echeancesDu(vu, today, d.apayer, d.postes) : [];
  // Sur l'accueil (pas dans l'Agenda), une fois le budget commencé : noter une dépense en un geste, sans passer par Echo.
  // Le Budget s'ouvre avec la feuille ouverte (demande passée par sessionStorage, lue à l'arrivée).
  const noter = !jour && !!d?.postes.length;
  const ouvrirDepense = () => { try { sessionStorage.setItem(OUVRIR_DEPENSE, "1"); } catch { /* rien */ } aller("budget"); };
  if (!dues.length) return noter ? (
    <button type="button" className="ligne-journee budget-noter" onClick={ouvrirDepense}>
      <span className="tuile-icone" aria-hidden="true"><Wallet size={16} strokeWidth={1.8} animated={false} /></span>
      <span><b>Budget</b> · noter une dépense</span>
      <Plus size={16} strokeWidth={2.4} animated={false} aria-hidden="true" />
    </button>
  ) : null;
  const total = dues.reduce((s, e) => s + e.c, 0);
  const retards = dues.filter((e) => e.retard).length;
  const debut = retards === dues.length ? "en retard : " : "à payer : ";
  const quoi = dues.length === 1 ? `${dues[0].titre}, ${chf(total)}` : `${dues.length} choses, ${chf(total)} en tout${retards && retards < dues.length ? `, dont ${retards} en retard` : ""}`;
  const ligne = (
    <a className="ligne-journee" href="#budget" onClick={(ev) => { ev.preventDefault(); aller("budget"); }}>
      <span className="tuile-icone" aria-hidden="true"><Wallet size={16} strokeWidth={1.8} animated={false} /></span>
      <span><b>Budget</b> · {debut}{quoi}</span>
      <ChevronRight size={16} strokeWidth={2.2} animated={false} aria-hidden="true" />
    </a>
  );
  return noter ? (
    <div className="budget-journee">
      {ligne}
      <button type="button" className="budget-journee-plus" aria-label="Noter une dépense" onClick={ouvrirDepense}><Plus size={18} strokeWidth={2.4} animated={false} /></button>
    </div>
  ) : ligne;
}
