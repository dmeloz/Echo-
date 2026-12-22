// Ce que toutes les fonctions d'IA font d'une réponse de Claude : dire si elle est utilisable, et noter ce qu'elle a coûté.
import { coutMicro } from "./echo-outils.ts";

// L'erreur à rendre à l'app, ou null si la réponse est entière. « schema_enforcement_failed » (modèles à partir de 5.6) : la réponse
// ne suit pas la forme demandée ; comme une réponse coupée, elle ne se lit pas et aucun de ses outils ne se lance.
export function arret(raison: string | null | undefined): "refus" | "lecture" | null {
  if (raison === "refusal") return "refus";
  if (raison === "max_tokens" || raison === "schema_enforcement_failed") return "lecture";
  return null;
}

type Usage = Parameters<typeof coutMicro>[1];
// Une ligne par appel dans les journaux de la fonction : le modèle, les jetons (dont ceux relus du cache) et le prix en dollars.
// Rien de ce que la personne a écrit ou photographié.
export function journalCout(quoi: string, modele: string, u: Usage) {
  console.log("[cout]", JSON.stringify({
    quoi, modele, entree: u.input_tokens ?? 0, cache_ecrit: u.cache_creation_input_tokens ?? 0, cache_lu: u.cache_read_input_tokens ?? 0,
    sortie: u.output_tokens ?? 0, dollars: coutMicro(modele, u) / 1e6,
  }));
}
