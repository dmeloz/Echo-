import { useSyncExternalStore } from "react";

// V2 (IP2) : un grand écran (iPad en paysage, grande fenêtre). Le menu devient une barre fixe à gauche,
// et le détail d'un élément s'ouvre dans un panneau à droite au lieu d'une feuille qui monte.
// La même limite que « @media (min-width: 980px) » dans finitions.css. Au-dessus de 951 : l'iPhone Duo ouvert a sa propre mise en page (src/duo.css).
export const GRAND_ECRAN = "(min-width: 980px)";

const requete = () => (typeof matchMedia === "function" ? matchMedia(GRAND_ECRAN) : null);
export const estGrandEcran = () => requete()?.matches ?? false;

function suivre(changer: () => void) {
  const m = requete();
  m?.addEventListener("change", changer);
  return () => m?.removeEventListener("change", changer);
}

export const useGrandEcran = () => useSyncExternalStore(suivre, estGrandEcran, () => false);

// Le sens d'une feuille Vaul : du bas sur iPhone, de la droite sur grand écran.
export const useSensFeuille = () => (useGrandEcran() ? "right" : "bottom") as "right" | "bottom";
