// V2 (PL7) : une liste ne saute pas quand une ligne arrive au-dessus de ce qu'on regarde (l'ajout de l'autre, reçu par la synchro).
// Safari ne tient pas la place tout seul (pas d'« ancrage du défilement ») : on retient la ligne en haut de l'écran,
// et si des lignes apparaissent ou partent AU-DESSUS d'elle, on décale le défilement d'autant. Rien ne bouge en haut de page.
export function garderLaPlace(defile: HTMLElement): () => void {
  let ancre: Element | null = null, haut = 0, image = 0;
  const viser = () => {
    image = 0;
    ancre = null;
    if (defile.scrollTop < 1) return;
    const b = defile.getBoundingClientRect();
    const el = document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(80, b.height / 3));
    if (!el || !defile.contains(el)) return;
    ancre = el.closest("li, section, .g") ?? el;
    haut = ancre.getBoundingClientRect().top;
  };
  const planifier = () => { if (!image) image = requestAnimationFrame(viser); };
  // Ce nœud est-il placé avant l'ancre (et ne la contient pas) ?
  const avant = (n: Node | null): boolean => !!n && !!ancre && n !== ancre && !n.contains(ancre) && !!(n.compareDocumentPosition(ancre) & Node.DOCUMENT_POSITION_FOLLOWING);
  const observateur = new MutationObserver((changements) => {
    if (!ancre || !ancre.isConnected || defile.scrollTop < 1) { planifier(); return; }
    const touche = changements.some((m) => m.type === "childList" && (
      [...m.addedNodes].some(avant)
      // Une ligne partie : elle était avant l'ancre si ce qui la suivait l'est aussi (ou est l'ancre elle-même).
      || (m.removedNodes.length > 0 && (m.nextSibling ? m.nextSibling === ancre || m.nextSibling.contains(ancre) || avant(m.nextSibling) : avant(m.target)))));
    if (touche) {
      const ecart = ancre.getBoundingClientRect().top - haut;
      if (Math.abs(ecart) >= 1) defile.scrollTop += ecart;
    }
    planifier();
  });
  observateur.observe(defile, { childList: true, subtree: true });
  defile.addEventListener("scroll", planifier, { passive: true });
  return () => { observateur.disconnect(); defile.removeEventListener("scroll", planifier); cancelAnimationFrame(image); };
}
