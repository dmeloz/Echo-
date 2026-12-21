// iPhone Duo plié : la capsule devient une barre dans la colonne de l'heure et de la caméra (src/duo.css).
// index.html pose html.duo-plie (écran extérieur) et html.duowide (portrait, la page passe sous la colonne).
// Ici : html.duo-rail quand la barre s'applique, et html.rail-left quand, en paysage, la colonne est à gauche (caméra en haut).
// Sans duowide en portrait (la page n'a pas pu passer sous la colonne), la capsule habituelle reste : rien ne serait touchable dessous.
import { useLayoutEffect, useState, useSyncExternalStore } from "react";

// Où est la barre : "" (pas de barre, la capsule habituelle), "droite" ou "gauche". Les écrans s'y abonnent pour y poser leurs boutons.
export type CoteBarre = "" | "droite" | "gauche";
let cote_: CoteBarre = "";
let fente_: HTMLElement | null = null;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());
const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };

/** La place des boutons de la page dans la barre (posée par MenuGlissant). */
export function poserFente(el: HTMLElement | null) { if (fente_ !== el) { fente_ = el; prevenir(); } }
export const useBarreDuo = (): CoteBarre => useSyncExternalStore(abonner, () => cote_, () => "");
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
    const duo = racine.classList.contains("duo-plie");
    racine.classList.toggle("duo-rail", duo && (paysage ? innerHeight <= 480 : racine.classList.contains("duowide")));
    racine.classList.toggle("rail-left", duo && paysage && g > d + 10);
    const c: CoteBarre = !racine.classList.contains("duo-rail") ? "" : racine.classList.contains("rail-left") ? "gauche" : "droite";
    if (c !== cote_) { cote_ = c; prevenir(); }
  }
  // L'iPhone met ses zones sûres à jour avec du retard après une rotation : on revérifie plusieurs fois.
  const plusTard = () => [60, 300, 700, 1300].forEach((t) => setTimeout(cote, t));
  cote(); plusTard();
  // index.html peut poser ses classes tard (au chargement), sans qu'aucun « resize » ne suive : on les regarde changer.
  new MutationObserver(cote).observe(racine, { attributes: true, attributeFilter: ["class"] });
  addEventListener("resize", plusTard);
  addEventListener("orientationchange", plusTard);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) plusTard(); });
  matchMedia("(orientation: landscape)").addEventListener?.("change", plusTard);
}
