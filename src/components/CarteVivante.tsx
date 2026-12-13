import { ChevronRight } from "pulsoicon-react";
import { useEffect, useRef, type ReactNode } from "react";

// Une carte du « Foyer en direct » (accueil) : ce qui compte maintenant dans un module, avec un geste sur place.
// Le haut de la carte ouvre le module ; le reste (cocher, « C'est fait ») agit sans quitter l'accueil.
// Les cartes gardent toujours la même place (V2, AU1) : une carte urgente prend le liseré bleu, sans passer devant.
// Pour qu'on la voie quand même, la bande s'ouvre sur elle, une seule fois, et seulement si personne ne l'a encore fait glisser.
// Le haut = le titre seul, sans icône (choix de Dany du 1/12 : moins d'icônes).
interface Props { id: string; titre: string; urgent?: boolean; aller: (id: string) => void; children: ReactNode }

export function CarteVivante({ id, titre, urgent, aller, children }: Props) {
  const carte = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = carte.current, bande = el?.parentElement;
    if (!urgent || !el || !bande || bande.scrollLeft > 0 || bande.dataset.ouverte) return;
    bande.dataset.ouverte = "1";
    // Seulement la bande, de côté : la page ne bouge pas.
    const ecart = el.getBoundingClientRect().left - bande.getBoundingClientRect().left;
    const marge = parseFloat(getComputedStyle(bande).scrollPaddingInlineStart) || 0;
    if (ecart > marge + 1) bande.scrollLeft = ecart - marge;
  }, [urgent]);
  return (
    <article ref={carte} className={`carte-vivante${urgent ? " urgente" : ""}`} aria-label={titre}>
      <a className="cv-tete" href={"#" + id} onClick={(e) => { e.preventDefault(); aller(id); }}>
        <b>{titre}</b>
        <ChevronRight size={16} strokeWidth={2.2} animated={false} aria-hidden="true" />
      </a>
      {children}
    </article>
  );
}
