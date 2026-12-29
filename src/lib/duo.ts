// iPhone Duo : la capsule devient une barre, du côté de l'heure et à l'opposé de la caméra (src/duo.css).
// index.html pose html.duo-plie (fermé), html.duowide (fermé en portrait, la page passe sous la colonne) et html.duo-ouvert.
// Ici : html.duo-rail quand la barre s'applique, debout sur la ligne de la caméra ; html.rail-left si cette colonne est à gauche.
// Ouvert en paysage : html.duo-livre, la double page de part et d'autre du pli. Jamais de barre couchée en haut, à côté de l'île :
// iOS garde la bande de l'heure pour lui, les boutons n'y répondent pas (simulateur, iOS 27.3).
// Fermé en portrait sans duowide (la page n'a pas pu passer sous la colonne), la capsule habituelle reste : rien ne serait touchable dessous.
import { placeActuelle, revenirA } from "./defilement";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";

// Où est la barre : "" (pas de barre, la capsule habituelle), ou debout à "droite" ou à "gauche". Les écrans s'y abonnent pour y poser leurs boutons.
export type CoteBarre = "" | "droite" | "gauche";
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
  const tourne = matchMedia("(orientation: landscape)");
  function cote() {
    const paysage = tourne.matches; // jamais innerHeight : le clavier peut la réduire
    const cs = getComputedStyle(sonde), g = parseFloat(cs.paddingLeft) || 0, d = parseFloat(cs.paddingRight) || 0;
    const a = (nom: string) => racine.classList.contains(nom);
    const ouvert = a("duo-ouvert");
    const debout = ouvert || (a("duo-plie") && (paysage ? innerHeight <= 480 : a("duowide")));
    const livre = ouvert && paysage;
    racine.classList.toggle("duo-rail", debout);
    racine.classList.toggle("rail-left", debout && paysage && g > d + 10);
    racine.classList.toggle("duo-livre", livre);
    const c: CoteBarre = debout ? (a("rail-left") ? "gauche" : "droite") : "";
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
  // Fermé, en tournant vers le paysage, Safari garde les hauteurs calculées pour une colonne plus étroite : les lignes restent étirées.
  // Changer un instant la mise en page des deux volets les fait recalculer ; la page garde sa place et rien ne se voit.
  // Un doigt posé ou un défilement en cours : on attend qu'il finisse, le recalcul le couperait.
  let doigt = false, defile = 0, attente = 0;
  const lever = (e: TouchEvent) => { doigt = e.touches.length > 0; };
  addEventListener("touchstart", () => { doigt = true; }, { passive: true, capture: true });
  addEventListener("touchmove", () => { doigt = true; }, { passive: true, capture: true });
  addEventListener("touchend", lever, { passive: true, capture: true });
  addEventListener("touchcancel", lever, { passive: true, capture: true });
  addEventListener("scroll", (e) => { if ((e.target as Element).closest?.(".defile, .volet")) defile = Date.now(); }, { passive: true, capture: true });
  const relire = () => {
    if (!racine.classList.contains("duo-plie") || !tourne.matches) return;
    if (doigt || Date.now() - defile < 250) { clearTimeout(attente); attente = window.setTimeout(relire, 400); return; }
    const place = placeActuelle(), volets = document.querySelectorAll<HTMLElement>(".volet.deux");
    volets.forEach((v) => { v.style.display = "block"; });
    void document.body.offsetHeight;
    volets.forEach((v) => { v.style.display = ""; });
    if (placeActuelle().some((y, i) => y !== place[i])) revenirA(place);
  };
  tourne.addEventListener?.("change", () => { doigt = false; plusTard(); [400, 1000, 1900].forEach((t) => setTimeout(relire, t)); });
}
