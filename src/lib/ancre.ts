// V2 (PL7) : une liste ne saute pas quand une ligne arrive au-dessus de ce qu'on regarde (l'ajout de l'autre, reçu par la synchro).
// Safari ne tient pas la place tout seul (pas d'« ancrage du défilement ») : on retient la ligne en haut de l'écran,
// et si des lignes apparaissent ou partent AU-DESSUS d'elle, on décale le défilement d'autant. Rien ne bouge en haut de page.
// Ce qui défile est la page, ou chacun de ses volets sur l'iPhone Duo ouvert : chacun garde sa propre place.
interface Place { ancre: Element | null; haut: number; image: number }

export function garderLaPlace(page: HTMLElement): () => void {
  const places = new Map<HTMLElement, Place>();
  const viser = (defile: HTMLElement, p: Place) => {
    p.image = 0;
    p.ancre = null;
    if (defile.scrollTop < 1) return;
    const b = defile.getBoundingClientRect();
    const el = document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(80, b.height / 3));
    if (!el || !defile.contains(el)) return;
    p.ancre = el.closest("li, section, .g") ?? el;
    p.haut = p.ancre.getBoundingClientRect().top;
  };
  const planifier = (defile: HTMLElement, p: Place) => { if (!p.image) p.image = requestAnimationFrame(() => viser(defile, p)); };
  const suivre = (e: Event) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || (el !== page && !el.matches(".volet"))) return;
    let p = places.get(el);
    if (!p) places.set(el, p = { ancre: null, haut: 0, image: 0 });
    planifier(el, p);
  };
  const observateur = new MutationObserver((changements) => {
    for (const [defile, p] of places) {
      if (!defile.isConnected) { cancelAnimationFrame(p.image); places.delete(defile); continue; }
      const ancre = p.ancre;
      if (!ancre || !ancre.isConnected || defile.scrollTop < 1) { planifier(defile, p); continue; }
      // Ce nœud est-il placé avant l'ancre (et ne la contient pas) ?
      const avant = (n: Node | null): boolean => !!n && n !== ancre && !n.contains(ancre) && !!(n.compareDocumentPosition(ancre) & Node.DOCUMENT_POSITION_FOLLOWING);
      const touche = changements.some((m) => m.type === "childList" && defile.contains(m.target) && (
        [...m.addedNodes].some(avant)
        // Une ligne partie : elle était avant l'ancre si ce qui la suivait l'est aussi (ou est l'ancre elle-même).
        || (m.removedNodes.length > 0 && (m.nextSibling ? m.nextSibling === ancre || m.nextSibling.contains(ancre) || avant(m.nextSibling) : avant(m.target)))));
      if (touche) {
        const ecart = ancre.getBoundingClientRect().top - p.haut;
        if (Math.abs(ecart) >= 1) defile.scrollTop += ecart;
      }
      planifier(defile, p);
    }
  });
  observateur.observe(page, { childList: true, subtree: true });
  page.addEventListener("scroll", suivre, { capture: true, passive: true });
  return () => { observateur.disconnect(); page.removeEventListener("scroll", suivre, { capture: true }); for (const p of places.values()) cancelAnimationFrame(p.image); };
}
