import { ChevronRight } from "pulsoicon-react";
import { useEffect, useRef, type ReactNode } from "react";

// Une carte du « Foyer en direct » (accueil) : ce qui compte maintenant dans un module, avec un geste sur place.
// Le haut de la carte ouvre le module ; le reste (cocher, « C'est fait ») agit sans quitter l'accueil.
// Les cartes gardent toujours la même place (V2, AU1) : une carte urgente prend le liseré bleu, sans passer devant.
// Pour qu'on la voie quand même, la bande s'ouvre sur la première carte urgente, et s'y tient pendant que les autres cartes
// arrivent (elles se chargent chacune à leur rythme), jusqu'à ce qu'on touche la bande : ensuite elle ne bouge plus seule.
// Le haut = le titre seul, sans icône (choix de Dany du 1/12 : moins d'icônes).
interface Props { id: string; titre: string; urgent?: boolean; aller: (id: string) => void; children: ReactNode }

export function CarteVivante({ id, titre, urgent, aller, children }: Props) {
  const carte = useRef<HTMLElement>(null);
  useEffect(() => {
    const bande = carte.current?.parentElement;
    if (!urgent || !bande || bande.dataset.touchee) return;
    const aligner = () => {
      if (bande.dataset.touchee) return;
      const premiere = bande.querySelector<HTMLElement>(":scope > .carte-vivante.urgente");
      if (!premiere) return;
      // Seulement la bande, de côté : la page ne bouge pas.
      const ecart = premiere.getBoundingClientRect().left - bande.getBoundingClientRect().left + bande.scrollLeft;
      const marge = parseFloat(getComputedStyle(bande).scrollPaddingInlineStart) || 0;
      bande.scrollLeft = Math.max(0, ecart - marge);
    };
    aligner();
    const suivre = new MutationObserver(aligner);
    suivre.observe(bande, { childList: true });
    const touchee = () => { bande.dataset.touchee = "1"; suivre.disconnect(); };
    bande.addEventListener("pointerdown", touchee, { passive: true });
    bande.addEventListener("wheel", touchee, { passive: true });
    return () => { suivre.disconnect(); bande.removeEventListener("pointerdown", touchee); bande.removeEventListener("wheel", touchee); };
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
