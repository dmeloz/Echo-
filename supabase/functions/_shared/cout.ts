// Ce que coûte une réponse de Claude. À part d'echo-outils.ts : les fonctions qui lisent une photo n'ont pas besoin des outils d'Echo.
// Prix en dollars par million de jetons (entrée, cache relu, sortie ; relevés en décembre 2026). Le cache écrit coûte 1,25 fois l'entrée.
// Opus lit les photos de tickets et d'horaires.
const PRIX: Record<string, { entree: number; cache: number; sortie: number }> = {
  "claude-haiku-5-5": { entree: 0.1, cache: 0.01, sortie: 0.5 },
  "claude-sonnet-5-5": { entree: 2, cache: 0.1, sortie: 10 },
  "claude-opus-5-5": { entree: 4, cache: 0.2, sortie: 20 },
};
// L'API peut répondre avec un nom daté (« claude-haiku-5-5-2026… ») : on compare le début.
// Un modèle inconnu (repli après un refus) est compté au prix le plus haut possible.
export const prixDe = (modele: string) =>
  Object.entries(PRIX).find(([nom]) => modele.startsWith(nom))?.[1] ?? { entree: 5, cache: 0.5, sortie: 25 };
// Le coût d'un tour en micro-dollars (dollars le million = micro-dollars le jeton). Le même calcul sert au serveur et aux essais.
export function coutMicro(modele: string, u: { input_tokens?: number | null; output_tokens?: number | null; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }) {
  const p = prixDe(modele);
  return Math.ceil(((u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25) * p.entree + (u.cache_read_input_tokens ?? 0) * p.cache + (u.output_tokens ?? 0) * p.sortie);
}
