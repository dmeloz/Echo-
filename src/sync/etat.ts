// L'état de la synchro, pour la page « État d'Echo » : la dernière fois que ce téléphone a bien reçu ce que le foyer a de nouveau,
// et, à part, le dernier envoi raté et la dernière réception ratée (effacés au prochain succès du même sens) :
// un envoi refusé suivi d'une réception réussie ne doit pas passer pour une synchro qui marche.
// Gardé dans ce navigateur (des heures, pas un secret).
const CLE = "echo-etat-synchro";
export interface EtatSynchro { recu: number | null; echecEnvoi: number | null; echecReception: number | null }
const VIDE: EtatSynchro = { recu: null, echecEnvoi: null, echecReception: null };
const abonnes = new Set<() => void>();
let lu: EtatSynchro | null = null;

export function lireEtatSynchro(): EtatSynchro {
  if (lu) return lu;
  try {
    const o = JSON.parse(localStorage.getItem(CLE) || "null") as Partial<EtatSynchro> | null;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
    lu = o && typeof o === "object" ? { recu: n(o.recu), echecEnvoi: n(o.echecEnvoi), echecReception: n(o.echecReception) } : VIDE;
  } catch { lu = VIDE; }
  return lu;
}
function poser(x: Partial<EtatSynchro>) {
  const avant = lireEtatSynchro(), apres = { ...avant, ...x };
  if (apres.recu === avant.recu && apres.echecEnvoi === avant.echecEnvoi && apres.echecReception === avant.echecReception) return;
  lu = apres;
  try { localStorage.setItem(CLE, JSON.stringify(lu)); } catch { /* stockage plein : l'état reste en mémoire */ }
  abonnes.forEach((fn) => fn());
}
export const noterRecu = (quand = Date.now()) => poser({ recu: quand, echecReception: null });
export const noterEnvoye = () => poser({ echecEnvoi: null });
export const noterEchec = (sens: "envoi" | "reception", quand = Date.now()) => poser(sens === "envoi" ? { echecEnvoi: quand } : { echecReception: quand });
// Le dernier échec encore d'actualité (null si les deux sens marchent).
export const echecEnCours = (e: EtatSynchro) => (e.echecEnvoi || e.echecReception ? Math.max(e.echecEnvoi ?? 0, e.echecReception ?? 0) : null);
export const surEtatSynchro = (fn: () => void) => { abonnes.add(fn); return () => { abonnes.delete(fn); }; };
// Pour les tests : relire depuis le stockage.
export const oublierEtatLu = () => { lu = null; };
