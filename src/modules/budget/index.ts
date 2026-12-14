import { lazy } from "react";
import { CarteBudget } from "./Carte";
import type { Module } from "../contrat";
import { JourneeBudget } from "./Journee";
import { NOMS_DEFAUT, db } from "../../data/db";
import { lirePostes, suivreCalendrier } from "./calendrier";
import { nettoyerNoms } from "../../lib/valider";
import type { Personne } from "../../lib/types";
import { plusJours } from "../../lib/dates";
import { alertesBudget, avecTickets, debutBudget, matinBudget, type Alerte, type Categorie } from "./donnees";
import { OUTILS_BUDGET } from "./outilsEcho";
import { TuileBudget } from "./Tuile";
import { SemaineBudget } from "./AVenir";

// Le budget partagé du foyer  : ce qui reste à chacun, les charges, les comptes.
// Le module Maison lui passe les factures à payer par ajouterAPayer / estPaye (actions.ts).
// Ce que le résumé de ce téléphone a déjà dit (clé → jour), gardé dans ce navigateur : une alerte n'est pas redite un autre jour,
// mais reste visible si le résumé est rouvert le même jour. Les clés de plus de deux mois sont oubliées.
const DITS = "echo-budget-dits";
function ditsBudget(alertes: Alerte[], jour: string, places: number): string[] {
  let dits: Record<string, string> = {};
  try { dits = JSON.parse(localStorage.getItem(DITS) ?? "{}") ?? {}; } catch { /* rien de gardé */ }
  const montrees = alertes.filter((a) => !dits[a.cle] || dits[a.cle] === jour);
  const garde = Object.fromEntries(Object.entries(dits).filter(([, j]) => typeof j === "string" && j >= plusJours(jour, -62)));
  for (const a of montrees.slice(0, places)) garde[a.cle] = jour; // seulement celles que le résumé montre vraiment
  try { localStorage.setItem(DITS, JSON.stringify(garde)); } catch { /* pas de stockage : l'alerte sera redite */ }
  return montrees.map((a) => a.texte);
}

suivreCalendrier(); // les débuts de mois choisis à la main suivent partout, même Budget fermé

export const budget: Module = {
  id: "budget",
  libelle: "Budget",
  resume: "Ce qui reste, charges, comptes",
  etat: "construit",
  prevu: [],
  Page: lazy(() => import("./Page").then((m) => ({ default: m.PageBudget }))), // chargée à la première ouverture
  Tuile: TuileBudget,
  Journee: JourneeBudget,
  Semaine: SemaineBudget,
  Carte: CarteBudget,
  outils: OUTILS_BUDGET,
  // Le résumé du matin : les charges à l'année et les factures qui tombent ce jour-là (celles des Papiers seulement si la Maison est masquée).
  // Maison masquée : elle ne parle pas, le Budget dit alors aussi les factures des Papiers.
  // Puis, le matin seulement, ce qu'Echo voit venir (alertesBudget) : le point du 25, une enveloppe qui va trop vite, Entre nous qui traîne.
  matin: async ({ jour, demain }) => {
    const masques = ((await db.reglages.get("modulesMasques"))?.valeur as string[] | undefined) ?? [];
    const postes = await lirePostes();
    const factures = matinBudget(await db.budget_apayer.toArray(), postes, jour, demain, masques.includes("maison"));
    if (demain) return factures;
    const depenses = avecTickets(await db.budget_depenses.toArray(), await db.cuisine_tickets.toArray(), debutBudget(postes));
    const noms = nettoyerNoms((await db.reglages.get("noms"))?.valeur, NOMS_DEFAUT);
    const proprio = ((await db.reglages.get("proprio"))?.valeur as Personne | undefined) ?? "moi";
    const alertes = ditsBudget(alertesBudget(postes, depenses, await db.budget_categories.toArray() as Categorie[], jour, { noms, proprio }), jour, factures.length ? 1 : 2);
    // Le résumé garde 2 phrases par module : une facture et une alerte quand il y a les deux.
    return [...factures.slice(0, 1), ...alertes.slice(0, 1), ...factures.slice(1), ...alertes.slice(1)];
  },
};
