// « Verre plus opaque » (Réglages → Données et app), pour ce téléphone seulement.
// Safari sur iPhone ne dit pas aux pages que « Réduire la transparence » est activé : ce réglage le remplace.
// Le choix est lu avant le premier dessin (main.tsx), sans attendre la base, pour que la page ne clignote pas.
const CLE = "echo-verre-opaque";

export function verreOpaque(): boolean {
  try { return localStorage.getItem(CLE) === "1"; } catch { return false; }
}

export function poserVerre(opaque: boolean) {
  try { if (opaque) localStorage.setItem(CLE, "1"); else localStorage.removeItem(CLE); } catch { /* stockage refusé : le choix vaut jusqu'à la fermeture */ }
  appliquerVerre(opaque);
}

export function appliquerVerre(opaque = verreOpaque()) {
  if (opaque) document.documentElement.dataset.verre = "opaque";
  else delete document.documentElement.dataset.verre;
}
