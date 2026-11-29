import { ChevronRight } from "pulsoicon-react";
import type { ComponentType, ReactNode } from "react";

// Une carte du « Foyer en direct » (accueil) : ce qui compte maintenant dans un module, avec un geste sur place.
// Le haut de la carte ouvre le module ; le reste (cocher, « C'est fait ») agit sans quitter l'accueil.
// Une carte urgente passe devant les autres (order) et prend le liseré bleu.
interface Props { id: string; titre: string; Icone: ComponentType<{ size?: number; strokeWidth?: number; animated?: boolean }>; urgent?: boolean; aller: (id: string) => void; children: ReactNode }

export function CarteVivante({ id, titre, Icone, urgent, aller, children }: Props) {
  return (
    <article className={`carte-vivante${urgent ? " urgente" : ""}`} style={{ order: urgent ? 0 : 1 }} aria-label={titre}>
      <a className="cv-tete" href={"#" + id} onClick={(e) => { e.preventDefault(); aller(id); }}>
        <span className="tuile-icone" aria-hidden="true"><Icone size={16} strokeWidth={1.8} animated={false} /></span>
        <b>{titre}</b>
        <ChevronRight size={16} strokeWidth={2.2} animated={false} aria-hidden="true" />
      </a>
      {children}
    </article>
  );
}
