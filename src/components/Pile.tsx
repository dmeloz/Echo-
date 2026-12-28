import { useEffect, useRef, useState, type ReactNode } from "react";
import { carteUtile } from "../lib/pile";

// La pile du foyer (demande de Dany, 28/12) : comme une pile de widgets d'iPhone au format large. Une carte à la fois,
// on glisse de haut en bas pour changer, les points à droite disent où on est. La carte la plus utile vient seule devant
// (lib/pile), jusqu'à ce qu'on touche la pile ; elle recommence quand on revient dans l'app.
// Arrivée à la première ou à la dernière carte, la pile rend le geste à la page.
export function Pile({ now, children }: { now: Date; children: ReactNode }) {
  const pile = useRef<HTMLDivElement>(null);
  const touchee = useRef(false);
  const heure = useRef(now);
  const placer = useRef(() => {});
  const [etat, setEtat] = useState({ nombre: 0, ici: 0 });

  useEffect(() => {
    const p = pile.current;
    if (!p) return;
    const cartes = () => [...p.querySelectorAll<HTMLElement>(".carte-vivante")];
    const ecart = (el: HTMLElement) => el.getBoundingClientRect().top - p.getBoundingClientRect().top;
    const lire = () => {
      const l = cartes();
      let ici = 0;
      l.forEach((c, i) => { if (Math.abs(ecart(c)) < Math.abs(ecart(l[ici]))) ici = i; });
      setEtat((e) => (e.nombre === l.length && e.ici === ici ? e : { nombre: l.length, ici }));
    };
    const debut = performance.now();
    placer.current = () => {
      // Une liste de courses ouverte sur place : on la laisse devant.
      if (!touchee.current && !p.querySelector(".cv-liste")) {
        const id = carteUtile(cartes().map((c) => ({ id: c.dataset.carte!, urgente: c.classList.contains("urgente") })), heure.current);
        const but = cartes().find((c) => c.dataset.carte === id);
        // Seulement la pile : la page ne bouge pas. Les cartes se chargent chacune à leur rythme : au début, sans glissement.
        const doux = performance.now() - debut > 1500 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (but && Math.abs(ecart(but)) > 1) p.scrollBy({ top: ecart(but), behavior: doux ? "smooth" : "instant" });
      }
      lire();
    };
    // Toutes les cartes ont la hauteur de la plus grande (styles.css) : la pile la prend, rien n'est coupé.
    const tailles = new ResizeObserver(() => { const c = cartes()[0]; if (c) p.style.height = `${c.offsetHeight}px`; });
    const mesurer = () => { tailles.disconnect(); const c = cartes()[0]; if (c) tailles.observe(c); };
    mesurer(); placer.current();
    const suivre = new MutationObserver((l) => { if (l.some((m) => m.target === p.firstElementChild)) mesurer(); placer.current(); });
    suivre.observe(p, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    let image = 0;
    const defile = () => { cancelAnimationFrame(image); image = requestAnimationFrame(lire); };
    const toucher = () => { touchee.current = true; };
    const retour = () => { if (document.visibilityState === "visible") { touchee.current = false; placer.current(); } };
    p.addEventListener("scroll", defile, { passive: true });
    for (const e of ["pointerdown", "wheel", "focusin"]) p.addEventListener(e, toucher, { passive: true });
    document.addEventListener("visibilitychange", retour);
    return () => {
      suivre.disconnect(); tailles.disconnect(); cancelAnimationFrame(image);
      p.removeEventListener("scroll", defile);
      for (const e of ["pointerdown", "wheel", "focusin"]) p.removeEventListener(e, toucher);
      document.removeEventListener("visibilitychange", retour);
    };
  }, []);

  // L'heure avance, ou une carte arrive (la pile cachée se montre) : une autre carte peut devenir la plus utile.
  const moment = `${now.toDateString()} ${now.getHours()}`;
  useEffect(() => { heure.current = now; });
  useEffect(() => { placer.current(); }, [moment, etat.nombre]);

  return (
    <section className="pile" aria-label="Le foyer en direct" hidden={!etat.nombre}>
      <div className="foyer-direct" ref={pile}><div className="pile-cartes">{children}</div></div>
      {etat.nombre > 1 && <div className="pile-points" aria-hidden="true">{Array.from({ length: etat.nombre }, (_, i) => <i key={i} className={i === etat.ici ? "ici" : undefined} />)}</div>}
    </section>
  );
}
