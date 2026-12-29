import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useBarreDuo, useEnteteModule } from "../lib/duo";

// Le rond d'un module (Mes horaires, Livre de recettes, Entre nous) : à côté des onglets d'habitude,
// avec les autres boutons dans la barre sur l'iPhone Duo plié (src/duo.css).
export function DansLaBarre({ children }: { children: ReactNode }) {
  const barre = useBarreDuo();
  const entete = useEnteteModule();
  return barre && entete ? createPortal(children, entete) : children;
}
