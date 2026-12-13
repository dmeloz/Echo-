// L'état de la synchro, pour la page « État d'Echo » : la dernière fois que ce téléphone a bien reçu ce que le foyer a de nouveau,
// et la dernière fois qu'un échange a échoué. Gardé dans ce navigateur (une heure, pas un secret).
const CLE = "echo-etat-synchro";
export interface EtatSynchro { recu: number | null; echec: number | null }
const VIDE: EtatSynchro = { recu: null, echec: null };
const abonnes = new Set<() => void>();
let lu: EtatSynchro | null = null;

export function lireEtatSynchro(): EtatSynchro {
  if (lu) return lu;
  try {
    const o = JSON.parse(localStorage.getItem(CLE) || "null") as Partial<EtatSynchro> | null;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
    lu = o && typeof o === "object" ? { recu: n(o.recu), echec: n(o.echec) } : VIDE;
  } catch { lu = VIDE; }
  return lu;
}
function poser(x: Partial<EtatSynchro>) {
  lu = { ...lireEtatSynchro(), ...x };
  try { localStorage.setItem(CLE, JSON.stringify(lu)); } catch { /* stockage plein : l'état reste en mémoire */ }
  abonnes.forEach((fn) => fn());
}
export const noterRecu = (quand = Date.now()) => poser({ recu: quand });
export const noterEchec = (quand = Date.now()) => poser({ echec: quand });
export const surEtatSynchro = (fn: () => void) => { abonnes.add(fn); return () => { abonnes.delete(fn); }; };
// Pour les tests : relire depuis le stockage.
export const oublierEtatLu = () => { lu = null; };
