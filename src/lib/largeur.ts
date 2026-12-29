import { useSyncExternalStore } from "react";

// V2 (IP2) : un grand écran (iPad en paysage, grande fenêtre). Le menu devient une barre fixe à gauche,
// et le détail d'un élément s'ouvre dans un panneau à droite au lieu d'une feuille qui monte.
// La même limite que « @media (min-width: 900px) » dans finitions.css. L'iPhone Duo ouvert (951 pt) n'en est pas un : il a sa double page (src/duo.css).
export const GRAND_ECRAN = "(min-width: 900px)";

const requete = () => (typeof matchMedia === "function" ? matchMedia(GRAND_ECRAN) : null);
const duo = () => /\bduo-(plie|ouvert)\b/.test(document.documentElement.className);
export const estGrandEcran = () => (requete()?.matches ?? false) && !duo();

function suivre(changer: () => void) {
  const m = requete();
  m?.addEventListener("change", changer);
  return () => m?.removeEventListener("change", changer);
}

export const useGrandEcran = () => useSyncExternalStore(suivre, estGrandEcran, () => false);

// Le sens d'une feuille Vaul : du bas sur iPhone, de la droite sur grand écran.
export const useSensFeuille = () => (useGrandEcran() ? "right" : "bottom") as "right" | "bottom";
