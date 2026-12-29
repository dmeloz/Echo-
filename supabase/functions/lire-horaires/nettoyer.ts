// La lecture d'une fiche d'horaires, vérifiée case par case avant de partir vers l'app : une photo est une donnée, jamais un ordre.
// Un jour hors du mois ou avec un code inconnu est écarté ; les textes sont courts et sur une ligne.
// Un jour lu deux fois (la fiche est parfois en deux tableaux) : le vrai code l'emporte sur VIDE ou AUTRE ; deux vrais codes différents = pas sûr.
export const CODES = ["C1", "C2", "C3", "C4", "C5", "C6", "R", "VAC", "CHR", "AUTRE", "VIDE"] as const;

const texte = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function nettoyer(lu: unknown, nbJours: number) {
  const o = (lu && typeof lu === "object" ? lu : {}) as Record<string, unknown>;
  const jours = new Map<number, { jour: number; code: (typeof CODES)[number]; sur: boolean }>();
  for (const j of Array.isArray(o.jours) ? o.jours : []) {
    const x = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
    const jour = x.jour as number, code = CODES.find((c) => c === x.code);
    if (!Number.isInteger(jour) || jour < 1 || jour > nbJours || !code) continue;
    const deja = jours.get(jour), sansCode = code === "VIDE" || code === "AUTRE";
    if (!deja || (deja.code === "VIDE" && code !== "VIDE") || (deja.code === "AUTRE" && !sansCode)) jours.set(jour, { jour, code, sur: x.sur === true });
    else if (!sansCode && deja.code !== code) deja.sur = false;
  }
  return {
    ligne_trouvee: o.ligne_trouvee === true, nom_lu: texte(o.nom_lu, 60), mois_concorde: o.mois_concorde === true,
    jours: [...jours.values()], remarque: texte(o.remarque, 200), nbJours,
  };
}
