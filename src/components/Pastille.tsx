import { initialeDe } from "../data/hooks";
import type { Noms, Personne } from "../lib/types";

// L'initiale de la personne (ou les deux, à deux) : la même pastille partout dans l'app (V2, AG7, LI5, UN5).
// Dany à l'encre, Sarah en turquoise : le turquoise ne veut plus dire que « la deuxième personne ».
// deco : le nom est déjà écrit à côté, la pastille n'est qu'un repère (VoiceOver ne la lit pas deux fois).
export function Pastilles({ qui, noms, label, deco }: { qui: Personne | "nous"; noms: Noms; label?: string; deco?: boolean }) {
  const nom = deco ? { "aria-hidden": true as const } : { role: "img", "aria-label": label ?? (qui === "nous" ? "À deux" : noms[qui]) };
  if (qui === "nous") return <span className="avs" {...nom}><i className="av moi" aria-hidden="true">{initialeDe(noms, "moi")}</i><i className="av elle" aria-hidden="true">{initialeDe(noms, "elle")}</i></span>;
  return <i className={`av ${qui}`} {...nom}>{initialeDe(noms, qui)}</i>;
}
