import { NOMS_DEFAUT, db } from "../../data/db";
import { iso } from "../../lib/dates";
import { nettoyerNoms } from "../../lib/valider";
import type { Noms } from "../../lib/types";
import { lirePostes } from "./calendrier";
import { avecTickets, debutBudget, moisDe, nomMois, parMois, toutesCategories, type Categorie, type Depense, type Payeur, type Poste, type Sorte } from "./donnees";

// Le Budget en tableur (CSV), pour l'ouvrir dans Numbers ou Excel : les dépenses (tickets de Cuisine compris),
// et les postes avec ce qu'ils pèsent ce mois-ci. Séparateur « ; » et point décimal, comme Excel en Suisse ;
// le BOM au début pour que les accents s'affichent bien. C'est une copie à lire : la sauvegarde reste le fichier qui se récupère.

const cellule = (x: string | number) => {
  const t = String(x);
  // Un texte qui commence par = + - @ (ou une tabulation, un retour) serait lu comme une formule : on le garde en texte.
  // Un montant négatif reste un nombre.
  const sur = /^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t) ? `'${t}` : t;
  return /[;"\n\r]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
};
const ligne = (xs: Array<string | number>) => xs.map(cellule).join(";");
const francs = (c: number) => (c / 100).toFixed(2);
const SORTES: Record<Sorte, string> = { revenu: "Revenu", perso: "Charge perso", virement: "Virement", foyer: "Charge du foyer", part: "Part" };

export function csvDepenses(depenses: Depense[], categories: Categorie[], noms: Noms): string {
  const cats = new Map(toutesCategories(categories).map((c) => [c.id, c.nom]));
  const payeur = (q: Payeur) => (q === "commun" ? "Compte commun" : noms[q]);
  const tri = [...depenses].sort((a, b) => a.jour.localeCompare(b.jour) || a.cree - b.cree);
  return [
    ligne(["Date", "Quoi", "Catégorie", "Montant (CHF)", "Payé par", "Rendu le"]),
    ...tri.map((d) => ligne([d.jour, d.quoi, cats.get(d.cat) ?? d.cat, francs(d.c), payeur(d.qui), d.rembourse ?? ""])),
  ].join("\r\n");
}

export function csvPostes(postes: Poste[], mois: string, noms: Noms): string {
  const tri = [...postes].sort((a, b) => a.sorte.localeCompare(b.sorte) || a.nom.localeCompare(b.nom, "fr"));
  return [
    ligne(["Poste", "Genre", "Pour", "Rythme", `Par mois, ${nomMois(mois).toLowerCase()} ${mois.slice(0, 4)} (CHF)`]),
    ...tri.flatMap((p) => {
      const c = parMois(p, mois);
      return c === null ? [] : [ligne([p.nom, SORTES[p.sorte], p.qui ? noms[p.qui] : "Foyer", p.rythme === "an" ? "À l'année (un douzième)" : "Chaque mois", francs(c)])];
    }),
  ].join("\r\n");
}

// Les deux fichiers, prêts à partager.
export async function fichiersBudget(now = new Date()): Promise<File[]> {
  const postes = await lirePostes();
  const depenses = avecTickets(await db.budget_depenses.toArray(), await db.cuisine_tickets.toArray(), debutBudget(postes));
  const categories = (await db.budget_categories.toArray()) as Categorie[];
  const noms = nettoyerNoms((await db.reglages.get("noms"))?.valeur, NOMS_DEFAUT);
  const jour = iso(now), csv = (texte: string, nom: string) => new File(["﻿" + texte], nom, { type: "text/csv" });
  return [
    csv(csvDepenses(depenses, categories, noms), `echo-depenses-${jour}.csv`),
    csv(csvPostes(postes, moisDe(jour), noms), `echo-postes-${jour}.csv`),
  ];
}
