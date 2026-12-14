import { useEffect, useRef, useState, type PointerEvent as PE } from "react";
import { vibrer } from "./gestes";

// Porter au doigt (V2, AG6, CU9) : garder le doigt sur une chose (de la semaine, un jour du mois, un article des courses),
// puis la glisser vers un autre jour, ou un autre rayon. cible : l'attribut data-… de ce qui reçoit (data-jour, data-rayon).
// Le geste ne démarre qu'après l'appui long : avant, le doigt fait défiler la page, ouvre le menu ou revient en arrière comme d'habitude.
// Pendant le geste, la page ne défile plus (écouteur non passif), le menu glissant attend (classe « porte » sur la racine),
// et ce qui est sous le doigt (un élément avec data-<cible>) s'allume. Lâcher ailleurs que sur une autre cible ne change rien.
const ATTENTE = 350, BOUGE = 8;
interface Geste { x: number; y: number; id: string; texte: string; jour: string; minuteur?: ReturnType<typeof setTimeout>; actif: boolean; cible: HTMLElement | null }

export function usePorter(onPoser: (id: string, vers: string) => void, cible = "jour") {
  const g = useRef<Geste | null>(null);
  const [fantome, setFantome] = useState<{ texte: string; x: number; y: number } | null>(null);
  const refFantome = useRef<HTMLDivElement>(null);
  const poser = useRef(onPoser);
  poser.current = onPoser;

  useEffect(() => {
    const retenir = (e: TouchEvent) => { if (g.current?.actif && e.cancelable) e.preventDefault(); };
    addEventListener("touchmove", retenir, { passive: false });
    return () => { removeEventListener("touchmove", retenir); fin(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allumer = (el: HTMLElement | null) => {
    const x = g.current;
    if (!x || el === x.cible) return;
    x.cible?.classList.remove("cible-porte");
    x.cible = el && el.dataset[cible] !== x.jour ? el : null;
    if (x.cible) { x.cible.classList.add("cible-porte"); vibrer(4); }
  };
  function fin() {
    const x = g.current;
    if (!x) return;
    clearTimeout(x.minuteur);
    x.cible?.classList.remove("cible-porte");
    document.documentElement.classList.remove("porte");
    g.current = null;
    setFantome(null);
  }

  // Ce qu'on pose sur une chose qui se porte : son id, ce que montre le fantôme, et d'où elle part (un jour, un rayon).
  const porte = (id: string, texte: string, jour: string) => ({
    "data-porte": id,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onPointerDown: (e: PE) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      fin();
      const x: Geste = { x: e.clientX, y: e.clientY, id, texte, jour, actif: false, cible: null };
      x.minuteur = setTimeout(() => {
        x.actif = true;
        document.documentElement.classList.add("porte");
        vibrer(8);
        setFantome({ texte, x: x.x, y: x.y });
      }, ATTENTE);
      g.current = x;
    },
    onPointerMove: (e: PE) => {
      const x = g.current;
      if (!x) return;
      if (!x.actif) { if (Math.hypot(e.clientX - x.x, e.clientY - x.y) > BOUGE) fin(); return; }
      if (refFantome.current) refFantome.current.style.translate = `${e.clientX}px ${e.clientY}px`;
      allumer((document.elementFromPoint(e.clientX, e.clientY)?.closest(`[data-${cible}]`) as HTMLElement | null) ?? null);
    },
    onPointerUp: () => {
      const x = g.current;
      if (!x) return;
      if (x.actif) {
        // Le toucher qui suit (le clic du lâcher) n'ouvre pas le jour.
        const bloquer = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
        addEventListener("click", bloquer, { capture: true, once: true });
        setTimeout(() => removeEventListener("click", bloquer, { capture: true }), 50);
        const vers = x.cible?.dataset[cible];
        if (vers) poser.current(x.id, vers);
      }
      fin();
    },
    onPointerCancel: () => fin(),
  });

  const vue = fantome && (
    <div ref={refFantome} className="porte-fantome" aria-hidden="true" style={{ translate: `${fantome.x}px ${fantome.y}px` }}><span>{fantome.texte}</span></div>
  );
  return { porte, fantome: vue };
}
