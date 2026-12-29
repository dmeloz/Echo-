// iPhone Duo : la capsule devient une barre, du côté de l'heure et à l'opposé de la caméra (src/duo.css).
// index.html pose html.duo-plie (fermé), html.duowide (fermé en portrait, la page passe sous la colonne) et html.duo-ouvert.
// Ici : html.duo-barre quand la barre s'applique, debout (html.duo-rail, dans la colonne de l'heure ; html.rail-left si elle est à gauche)
// ou couchée en haut (html.duo-haut). Ouvert en paysage : html.duo-livre, la double page de part et d'autre du pli.
// Fermé en portrait sans duowide (la page n'a pas pu passer sous la colonne), la capsule habituelle reste : rien ne serait touchable dessous.
import { useLayoutEffect, useState, useSyncExternalStore } from "react";

// Où est la barre : "" (pas de barre, la capsule habituelle), debout à "droite" ou à "gauche", ou couchée en "haut". Les écrans s'y abonnent pour y poser leurs boutons.
export type CoteBarre = "" | "droite" | "gauche" | "haut";
let cote_: CoteBarre = "";
let livre_ = false;
let fente_: HTMLElement | null = null;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());
const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };

/** La place des boutons de la page dans la barre (posée par MenuGlissant). */
export function poserFente(el: HTMLElement | null) { if (fente_ !== el) { fente_ = el; prevenir(); } }
export const useBarreDuo = (): CoteBarre => useSyncExternalStore(abonner, () => cote_, () => "");
/** Ouvert en paysage : deux pages, une de chaque côté du pli. */
export const useLivre = (): boolean => useSyncExternalStore(abonner, () => livre_, () => false);
/** Où est l'étoile Echo à l'écran : pour parler longtemps on la glisse vers le milieu de l'écran, pour annuler on s'éloigne du bord le plus proche. */
export function placeEtoile(etoile: Element | null = document.querySelector(".echo-btn")) {
  const b = etoile?.getBoundingClientRect();
  return { enHaut: !!b && b.top + b.height / 2 < innerHeight / 2, aGauche: !!b && b.left + b.width / 2 < innerWidth / 2 };
}
/** L'endroit où poser les boutons du haut de page quand la barre est là ; null sinon (ils restent dans l'en-tête). */
export const useFente = (): HTMLElement | null => useSyncExternalStore(abonner, () => (cote_ ? fente_ : null), () => null);
/** La place d'un module dans l'en-tête (#entete-module) : elle suit les boutons quand ils passent dans la barre. */
export function useEnteteModule(): HTMLElement | null {
  const fente = useFente();
  const [el, setEl] = useState<HTMLElement | null>(() => (typeof document === "undefined" ? null : document.getElementById("entete-module")));
  useLayoutEffect(() => { setEl(document.getElementById("entete-module")); }, [fente]);
  return el?.isConnected ? el : null;
}

export function suivreDuo() {
  const racine = document.documentElement;
  const sonde = document.createElement("div");
  sonde.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)";
  document.body.appendChild(sonde);
  function cote() {
    const paysage = innerWidth > innerHeight;
    const cs = getComputedStyle(sonde), g = parseFloat(cs.paddingLeft) || 0, d = parseFloat(cs.paddingRight) || 0;
    const a = (nom: string) => racine.classList.contains(nom);
    const ouvert = a("duo-ouvert");
    // Ouvert, la colonne de l'heure n'existe qu'en paysage, et pas toujours : sans elle, la barre se couche en haut.
    const debout = ouvert ? paysage && Math.max(g, d) >= 50 : a("duo-plie") && (paysage ? innerHeight <= 480 : a("duowide"));
    const livre = ouvert && paysage;
    racine.classList.toggle("duo-rail", debout);
    racine.classList.toggle("rail-left", debout && paysage && g > d + 10);
    racine.classList.toggle("duo-haut", ouvert && !debout);
    racine.classList.toggle("duo-barre", debout || ouvert);
    racine.classList.toggle("duo-livre", livre);
    const c: CoteBarre = debout ? (a("rail-left") ? "gauche" : "droite") : ouvert ? "haut" : "";
    if (c !== cote_ || livre !== livre_) { cote_ = c; livre_ = livre; prevenir(); }
  }
  // L'iPhone met ses zones sûres à jour avec du retard après une rotation : on revérifie plusieurs fois.
  const plusTard = () => [60, 300, 700, 1300, 2500].forEach((t) => setTimeout(cote, t));
  cote(); plusTard();
  // index.html peut poser ses classes tard (au chargement), sans qu'aucun « resize » ne suive : on les regarde changer.
  new MutationObserver(cote).observe(racine, { attributes: true, attributeFilter: ["class"] });
  addEventListener("resize", plusTard);
  addEventListener("orientationchange", plusTard);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) plusTard(); });
  matchMedia("(orientation: landscape)").addEventListener?.("change", plusTard);
}
