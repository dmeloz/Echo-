import { lazy } from "react";
import type { Module } from "../contrat";
import { JourneeBudget } from "./Journee";
import { NOMS_DEFAUT, db } from "../../data/db";
import { nettoyerNoms } from "../../lib/valider";
import type { Personne } from "../../lib/types";
import { alertesBudget, avecTickets, debutBudget, matinBudget, type Categorie } from "./donnees";
import { OUTILS_BUDGET } from "./outilsEcho";
import { TuileBudget } from "./Tuile";

// Le budget partagé du foyer  : ce qui reste à chacun, les charges, les comptes.
// Le module Maison lui passe les factures à payer par ajouterAPayer / estPaye (actions.ts).
export const budget: Module = {
  id: "budget",
  libelle: "Budget",
  resume: "Ce qui reste, charges, comptes",
  etat: "construit",
  prevu: [],
  Page: lazy(() => import("./Page").then((m) => ({ default: m.PageBudget }))), // chargée à la première ouverture
  Tuile: TuileBudget,
  Journee: JourneeBudget,
  outils: OUTILS_BUDGET,
  // Le résumé du matin : les charges à l'année et les factures qui tombent ce jour-là (celles des Papiers seulement si la Maison est masquée).
  // Maison masquée : elle ne parle pas, le Budget dit alors aussi les factures des Papiers.
  // Puis, le matin seulement, ce qu'Echo voit venir (alertesBudget) : le point du 25, une enveloppe qui va trop vite, Entre nous qui traîne.
  matin: async ({ jour, demain }) => {
    const masques = ((await db.reglages.get("modulesMasques"))?.valeur as string[] | undefined) ?? [];
    const postes = await db.budget_postes.toArray();
    const factures = matinBudget(await db.budget_apayer.toArray(), postes, jour, demain, masques.includes("maison"));
    if (demain) return factures;
    const depenses = avecTickets(await db.budget_depenses.toArray(), await db.cuisine_tickets.toArray(), debutBudget(postes));
    const noms = nettoyerNoms((await db.reglages.get("noms"))?.valeur, NOMS_DEFAUT);
    const proprio = ((await db.reglages.get("proprio"))?.valeur as Personne | undefined) ?? "moi";
    return [...factures, ...alertesBudget(postes, depenses, await db.budget_categories.toArray() as Categorie[], jour, { noms, proprio })];
  },
};
