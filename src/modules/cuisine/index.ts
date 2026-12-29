import { lazy } from "react";
import { CarteCuisine } from "./Carte";
import type { Module } from "../contrat";
import { ajouterArticles } from "./actions";
import { lireDemande } from "./donnees";
import { ReglagesCuisine } from "./ReglagesCuisine";
import { TuileCuisine } from "./Tuile";
import { JourneeCuisine } from "./Journee";
import { OUTILS_CUISINE } from "./outilsEcho";
import { SemaineCuisine } from "./AVenir";

export const cuisine: Module = {
  id: "cuisine",
  libelle: "Cuisine",
  resume: "Courses, repas de la semaine, stock",
  etat: "construit",
  prevu: [],
  Page: lazy(() => import("./Page").then((m) => ({ default: m.PageCuisine }))), // chargée à la première ouverture
  Tuile: TuileCuisine,
  Journee: JourneeCuisine,
  Semaine: SemaineCuisine,
  Carte: CarteCuisine,
  Reglages: ReglagesCuisine,
  outils: OUTILS_CUISINE,
  // « plus de lait », « des œufs aux courses » : la phrase va à la liste de courses, pas dans les tâches.
  comprendre: (texte) => {
    const lus = lireDemande(texte);
    if (!lus) return null;
    return { titre: lus.map((l) => (l.qte ? `${l.nom} (${l.qte})` : l.nom)).join(", "), ou: "Courses", faire: () => ajouterArticles(lus) };
  },
};
