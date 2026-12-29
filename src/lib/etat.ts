// Une seule échelle d'état pour tout Echo (V2, LI1) : les mêmes quatre mots dans chaque module
// (corvées, papiers, enveloppes, factures, stock). Chacun a sa couleur douce ET sa forme (src/components/Etat.tsx),
// jamais la couleur seule ; « dépassé » se dit sans rouge vif (BU8).
export type Etat = "va" | "bientot" | "moment" | "depasse";

export const MOTS_ETAT: Record<Etat, string> = { va: "Ça va", bientot: "Bientôt", moment: "C'est le moment", depasse: "Dépassé" };

// Une échéance (papier, facture, produit à finir) : n = jours d'ici là (négatif = passée).
// Bientôt dans la semaine ; le jour même, c'est le moment ; après, dépassé.
export function etatEcheance(n: number, bientot = 7): Etat {
  if (n < 0) return "depasse";
  if (n === 0) return "moment";
  return n <= bientot ? "bientot" : "va";
}

// Une enveloppe du Budget : ce qui est dépensé sur ce qui est prévu. Bientôt dès les trois quarts, dépassé au-delà.
export function etatEnveloppe(depense: number, budget: number): Etat {
  if (budget <= 0) return depense > 0 ? "depasse" : "va"; // rien de prévu et déjà dépensé : dépassé, comme la barre et la phrase
  if (depense > budget) return "depasse";
  return depense >= budget * 0.75 ? "bientot" : "va";
}

// Les jours entre deux dates AAAA-MM-JJ (b - a), sans souci d'heure d'été.
export function joursEntre(a: string, b: string) {
  const t = (j: string) => Date.UTC(+j.slice(0, 4), +j.slice(5, 7) - 1, +j.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86_400_000);
}
