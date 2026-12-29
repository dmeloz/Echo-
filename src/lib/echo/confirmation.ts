import { sansAccents } from "../dates";
import type { Action } from "./outils";

// Ce que montre la barre de confirmation d'Echo (V2, EC1 à EC3) et le reçu qui suit (EC5).
// Les petites choses se confirment ensemble, d'un seul bouton ; chaque grosse (argent, suppression, ce qui touche l'autre)
// a sa ligne et son bouton : elle ne part jamais dans un lot.

// Une action en une ligne : « Ajouter : Dentiste (jeudi, 15 h, Dany) ». Pour la discussion, le journal et les notes à Echo.
export const ligneDe = (a: Pick<Action, "libelle" | "details">) => (a.details.length ? `${a.libelle} (${a.details.join(", ")})` : a.libelle);

export interface Groupe { ks: number[]; gros: boolean }

// Les groupes à montrer, parmi les propositions qui attendent encore (leurs places dans la liste) :
// une ligne par grosse, puis les petites ensemble.
// unParUn : chaque chose a sa ligne, dans l'ordre (ce qu'Echo a lu sur une photo se choisit élément par élément).
export function groupes(actions: Action[], restent: number[], unParUn = false): Groupe[] {
  if (unParUn) return restent.filter((k) => actions[k]).map((k) => ({ ks: [k], gros: actions[k].genre === "gros" }));
  const gros = restent.filter((k) => actions[k]?.genre === "gros").map((k) => ({ ks: [k], gros: true }));
  const petits = restent.filter((k) => actions[k] && actions[k].genre !== "gros");
  return [...gros, ...(petits.length ? [{ ks: petits, gros: false }] : [])];
}

// Pourquoi une grosse action se confirme seule, en un mot.
export const raisonDe = (a: Action, autre: string) => (a.genre === "gros" ? a.raison ?? `Pour ${autre}` : undefined);

// Le verbe du bouton : celui de l'action, ou pour plusieurs « Ajouter les 3 » (le même verbe) ou « Faire les 3 ».
export function boutonDe(actions: Action[], ks: number[]): string {
  const les = ks.map((k) => actions[k]).filter(Boolean);
  if (les.length === 1) return les[0].bouton ?? "Faire";
  const mots = new Set(les.map((a) => (a.bouton ?? "Faire").split(" ")[0]));
  return `${mots.size === 1 ? [...mots][0] : "Faire"} les ${les.length}`;
}

// Le reçu de ce qui vient d'être fait : « Ajouté : Dentiste », « Ajouté : Dentiste, Garage » (même verbe),
// sinon les reçus à la suite, ou le nombre quand ce serait trop long à lire.
export function recuDe(faites: Action[]): string {
  const recus = faites.map((a) => a.recu ?? a.libelle);
  if (recus.length <= 1) return recus[0] ?? "";
  const [tete] = recus[0].split(" : ");
  const objets = recus.map((r) => (r.startsWith(`${tete} : `) ? r.slice(tete.length + 3) : null));
  const texte = objets.every((o) => o !== null) ? `${tete} : ${objets.join(", ")}` : recus.join(". ");
  return texte.length <= 140 ? texte : `${faites.length} choses faites`;
}

// Les valeurs qu'Echo a devinées : un détail qui n'est dans aucune phrase de la personne (un jour calculé, une catégorie,
// un montant lu sur une photo). Ce qui a été dit reste neutre ; le prénom de la personne qui écrit n'est pas compté
// (c'est le choix par défaut, pas une devinette). Ce n'est qu'un repère : pas de pourcentage, pas de promesse.
const NE_COMPTE_PAS = new Set(["revient", "important", "devient important", "n'est plus important"]);
const chiffres = (t: string) => (t.match(/\d+/g) ?? []).map((n) => String(Number(n)));
const mots = (t: string) => sansAccents(t.toLowerCase()).split(/[^a-z]+/).filter((m) => m.length >= 4);

export function deduits(a: Action, phrases: string[], moi: string): string[] {
  if (a.sansDeduits) return [];
  const dit = phrases.join(" ");
  const ditChiffres = new Set(chiffres(dit));
  const ditMots = new Set(mots(dit));
  return a.details.filter((d) => {
    // Un changement « avant → après » : seul l'après a pu être deviné.
    const v = d.includes("→") ? d.slice(d.lastIndexOf("→") + 1).trim() : d;
    // Un détail qui nomme celui qui écrit (« Dany », « payé par Dany ») : c'est lui, pas une devinette.
    if (!v || NE_COMPTE_PAS.has(v) || /^\d+ étapes?$/.test(v) || mots(v).includes(sansAccents(moi.toLowerCase()))) return false;
    const m = mots(v);
    const c = chiffres(v);
    // « Jeudi 18 déc. » : dit si le jour (« jeudi ») ou la date (« le 18 ») l'a été ; un montant : ses chiffres.
    if (c.length) return !(c.every((n) => ditChiffres.has(n)) || m.some((x) => ditMots.has(x)));
    return m.length > 0 && !m.some((x) => ditMots.has(x));
  });
}
