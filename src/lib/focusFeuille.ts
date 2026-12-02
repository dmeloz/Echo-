// Le focus dans les feuilles du bas (Vaul).
// Vaul 1.x ne déplace pas le focus à l'ouverture (son option autoFocus vaut false) : le piège à focus ne prenait
// jamais, et Tab partait dans la page cachée derrière la feuille (aria-hidden), ce qui perd un lecteur d'écran.
// À l'ouverture, la feuille elle-même prend le focus : pas son premier champ, pour ne pas sortir le clavier de l'iPhone
// (une nouvelle tâche garde son champ titre en autoFocus). À la fermeture, le focus revient à ce qu'on avait touché.

let dernier: HTMLElement | null = null; // le dernier bouton ou champ touché hors d'une feuille

// Un champ où l'on écrit (une case à cocher ou un curseur ne sortent pas le clavier : le focus peut y revenir).
const estChamp = (e: HTMLElement) => e.matches("input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=button], [type=submit], [type=reset], [type=color]), textarea, [contenteditable='true']");
function noter(e: Event) {
  const t = e.target instanceof Element ? e.target.closest<HTMLElement>("button, a[href], input, textarea, select, [role='button'], [tabindex]") : null;
  if (t && !t.closest(".feuille")) dernier = t;
}
// Le clic compte aussi : Safari ne donne pas le focus à un bouton touché, mais c'est bien lui qu'on a « quitté ».
if (typeof document !== "undefined") { document.addEventListener("focusin", noter, true); document.addEventListener("click", noter, true); }

export const focusFeuille = {
  onOpenAutoFocus(e: Event) {
    e.preventDefault();
    const feuille = e.target;
    if (feuille instanceof HTMLElement && !feuille.contains(document.activeElement)) feuille.focus({ preventScroll: true });
  },
  onCloseAutoFocus(e: Event) {
    e.preventDefault();
    const a = dernier;
    // Jamais un champ : le focus y ferait sortir le clavier de l'iPhone sans qu'on l'ait demandé.
    if (a?.isConnected && !estChamp(a)) a.focus({ preventScroll: true });
  },
};
