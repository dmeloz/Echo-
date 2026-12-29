// Le clavier de l'iPhone se pose par-dessus la page sans la raccourcir : la barre d'écriture serait cachée dessous.
// On mesure la place qu'il prend (la partie visible de l'écran rétrécit) et on remonte la barre et la capsule d'autant.
const CHAMP = "input, textarea, select, [contenteditable]";

export function suivreClavier() {
  const vv = window.visualViewport;
  if (!vv) return;
  const racine = document.documentElement;
  const duo = () => racine.classList.contains("duo-rail");
  let image = 0, essais = 0;
  const mesurer = () => {
    image = 0;
    // Sur l'iPhone Duo, innerHeight peut rétrécir avec le clavier : la hauteur de la page, elle, ne bouge pas.
    const haut = duo() ? Math.max(innerHeight, racine.clientHeight) : innerHeight;
    // En pliant ou en dépliant l'iPhone Duo, iOS annonce un moment une page visible de 0 : ce n'est pas le clavier.
    const cache = vv.height < 60 ? 0 : Math.max(0, Math.round(haut - vv.height - vv.offsetTop));
    // Moins de 80 px : c'est la barre d'outils de Safari, pas le clavier.
    racine.style.setProperty("--clavier", cache > 80 ? `${cache}px` : "0px");
    racine.classList.toggle("clavier-ouvert", cache > 80);
  };
  const planifier = () => { if (!image) image = requestAnimationFrame(mesurer); };
  // L'iPhone Duo garde parfois la page décalée après une rotation, un pliage ou un toucher dans la barre d'écriture : l'affichage paraît juste,
  // mais les touchers tombent à côté. La page elle-même ne défile jamais (c'est .defile qui défile) : on la remet à zéro.
  const recaler = () => {
    if (!duo()) return;
    const actif = document.activeElement;
    // Un champ de la page, clavier ouvert : iOS l'a peut-être remonté exprès pour le montrer.
    if (actif?.matches(CHAMP) && !actif.closest(".barre-bas")) return;
    if (scrollY < 1 && vv.offsetTop < 1) { essais = 0; return; }
    scrollTo(0, 0);
    // Le décalage reste sans défilement à annuler : faire relire le réglage de la page à iOS, trois fois au plus.
    if (vv.offsetTop >= 1 && !actif?.matches(CHAMP) && essais < 3) {
      essais++;
      const vp = document.querySelector<HTMLMetaElement>("#vp"), avant = vp?.content;
      if (vp && avant) { vp.content = `${avant}, minimum-scale=1`; requestAnimationFrame(() => { if (vp.content === `${avant}, minimum-scale=1`) vp.content = avant; }); }
    }
    planifier();
  };
  const bientot = () => [0, 300, 1000, 1800].forEach((t) => setTimeout(() => { planifier(); if (t) recaler(); }, t));
  vv.addEventListener("resize", planifier);
  vv.addEventListener("scroll", planifier);
  // La fenêtre peut finir de changer sans que la partie visible le redise : on remesure.
  addEventListener("resize", bientot);
  addEventListener("orientationchange", bientot);
  addEventListener("focusout", () => setTimeout(recaler, 400));
  // iOS fait parfois défiler toute la page pour montrer le champ : on la remet en place.
  addEventListener("focusin", (e) => {
    if (!(e.target as Element).closest?.(".barre-bas")) return;
    setTimeout(() => { scrollTo(0, 0); planifier(); }, 50);
    if (duo()) [300, 700].forEach((t) => setTimeout(recaler, t));
  });
  mesurer();
}
