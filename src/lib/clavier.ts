import { doigtPose } from "./doigt";

// Le clavier de l'iPhone se pose par-dessus la page sans la raccourcir : la barre d'écriture serait cachée dessous.
// On mesure la place qu'il prend (la partie visible de l'écran rétrécit) et on remonte la barre et la capsule d'autant.
const CHAMP = "input, textarea, select, [contenteditable]";

export function suivreClavier() {
  const vv = window.visualViewport;
  if (!vv) return;
  const racine = document.documentElement;
  const duo = () => racine.classList.contains("duo-rail");
  // Page agrandie avec deux doigts : la partie visible rétrécit aussi, sans clavier ni décalage.
  const zoome = () => vv.scale > 1.01;
  let image = 0, essais = 0, relecture = false;
  let minuteurs: number[] = [], taille = "";
  // Ouvert en paysage, chaque page défile chez elle : la ligne d'ajout remonte en entier au-dessus du clavier, avec ses boutons (duo.css lui laisse la place).
  let choixVus = "", visible = innerHeight; // visible : la hauteur au-dessus du clavier, mesures impossibles écartées
  const montrerAjout = (decale = vv.offsetTop) => {
    const choix = document.querySelector<HTMLElement>(".ajout-rapide .ar-panneau")?.dataset.choix ?? "";
    if (!choix) choixVus = "";
    if (!racine.classList.contains("duo-livre") || !racine.classList.contains("clavier-ouvert")) return;
    const f = document.activeElement?.closest<HTMLElement>(".ajout-rapide"), volet = f?.closest<HTMLElement>(".volet");
    if (!f || !volet) return;
    const trop = f.getBoundingClientRect().bottom + 12 - (decale + visible);
    // Trop haute pour tenir : le champ où l'on tape reste en vue ; si des choix viennent de s'ouvrir en bas, ce sont eux qu'on montre.
    const nouveaux = choix !== "" && choix !== choixVus;
    if (trop > 0 || Math.abs(decale) < 1) choixVus = choix; // montrés, ou déjà en vue avec la page en place
    if (trop > 0 && nouveaux) { volet.scrollTop += trop; return; }
    const marge = document.activeElement!.getBoundingClientRect().top - volet.getBoundingClientRect().top - 12;
    if (trop > 0 && marge > 0) volet.scrollTop += Math.min(trop, marge);
  };
  // Elle grandit pendant qu'on tape (ce qu'Echo a compris, les photos) : on la suit tant qu'on y écrit.
  const suiviAjout = typeof ResizeObserver === "function" ? new ResizeObserver(() => montrerAjout()) : null;
  let dernier = "", remonter = 0;
  // iOS, lui, fait monter toute la page pour montrer le champ : le bas de la ligne reste coupé et le clavier ne se voit plus dans les mesures.
  // On remet la page en place et on fait défiler le volet à la place, d'un seul coup. Quatre fois au plus par champ : iOS a le dernier mot.
  const connus: Record<string, number> = {};
  let reprises = 0, reprendre = 0, calme = 0;
  const poserAjout = () => {
    if (vv.offsetTop < 1 || scrollY < 1 || zoome() || reprises >= 4 || !racine.classList.contains("duo-livre") || !document.activeElement?.closest(".ajout-rapide")) return;
    if (doigtPose()) { reprendre = window.setTimeout(poserAjout, 300); return; }
    reprises++;
    scrollTo(0, 0);
    if (scrollY >= 1) return; // iOS a refusé : on garde les vraies mesures
    clearTimeout(calme); calme = window.setTimeout(() => { if (vv.offsetTop < 1) reprises = 0; }, 1500); // restée en place : les essais repartent pour la tâche suivante
    mesurer(0);
    montrerAjout(0);
  };
  const mesurer = (decale = vv.offsetTop) => {
    image = 0;
    clearTimeout(reprendre); reprendre = window.setTimeout(poserAjout, 120);
    // Sur l'iPhone Duo, innerHeight peut rétrécir avec le clavier : la hauteur de la page, elle, ne bouge pas.
    const haut = duo() && !zoome() ? Math.max(innerHeight, racine.clientHeight) : innerHeight;
    // En pliant ou en dépliant l'iPhone Duo, iOS annonce un moment une page visible de 0 : ce n'est pas le clavier.
    // Après quelques rotations, il annonce aussi 94 au lieu de 451, sur un écran de 869 : un clavier n'en laisse jamais si peu.
    // On reprend alors sa dernière hauteur dans cette position, sinon la moitié de l'écran.
    const sens = `${racine.clientWidth}×${haut}`;
    let clavier = vv.height < 60 ? 0 : Math.max(0, haut - vv.height);
    if (duo() && clavier && vv.height < (haut >= 600 ? haut * 0.28 : 110)) clavier = connus[sens] ?? haut / 2;
    else if (duo() && clavier > 80 && !zoome()) connus[sens] = clavier;
    visible = haut - clavier;
    const cache = Math.max(0, Math.round(clavier - Math.max(0, decale)));
    // Un décalage négatif (la page restée trop bas après une rotation) n'est pas le clavier non plus.
    // Moins de 80 px : c'est la barre d'outils de Safari, pas le clavier.
    racine.style.setProperty("--clavier", cache > 80 ? `${cache}px` : "0px");
    racine.classList.toggle("clavier-ouvert", cache > 80);
    // La hauteur du clavier, et si la page est décalée ou non, pas de combien : faire défiler ne ramène pas à la ligne d'ajout.
    const place = `${cache > 80}${Math.round(visible)}${Math.abs(decale) < 1}${racine.classList.contains("duo-livre")}`;
    if (place !== dernier) { dernier = place; clearTimeout(remonter); remonter = window.setTimeout(() => montrerAjout(), 350); }
  };
  const planifier = () => { if (!image) image = requestAnimationFrame(() => mesurer()); };
  // L'iPhone Duo garde parfois la page décalée après une rotation, un pliage ou un toucher dans la barre d'écriture : l'affichage paraît juste,
  // mais les touchers tombent à côté. La page elle-même ne défile jamais (c'est .defile qui défile) : on la remet à zéro.
  const recaler = () => {
    if (!duo() || zoome()) return;
    const actif = document.activeElement;
    // Un champ de la page, clavier ouvert : iOS l'a peut-être remonté exprès pour le montrer.
    if (actif?.matches(CHAMP) && !actif.closest(".barre-bas")) return;
    if (Math.abs(scrollY) < 1 && Math.abs(vv.offsetTop) < 1) { essais = 0; return; }
    scrollTo(0, 1); // un décalage négatif ne s'annule que si la page bouge vraiment
    scrollTo(0, 0);
    // Le décalage reste sans défilement à annuler : faire relire le réglage de la page à iOS, trois fois au plus.
    if (Math.abs(vv.offsetTop) >= 1 && !actif?.matches(CHAMP) && essais < 3 && !relecture) {
      essais++;
      const vp = document.querySelector<HTMLMetaElement>("#vp"), avant = vp?.content;
      if (vp && avant) {
        relecture = true;
        const force = `${avant}, minimum-scale=1`;
        vp.content = force;
        // index.html peut l'avoir changé entre-temps (pliage) : on ne remet que le nôtre.
        requestAnimationFrame(() => { if (vp.content === force) vp.content = avant; relecture = false; });
      }
    }
    planifier();
  };
  // Une rotation envoie « resize » et « orientationchange » : une seule série de mesures, et trois nouveaux essais.
  const bientot = () => {
    minuteurs.forEach(clearTimeout);
    // Relire le réglage de la page peut envoyer « resize » : sans changement de taille, les essais ne repartent pas à zéro.
    const t = `${racine.clientWidth}×${racine.clientHeight}`;
    if (t !== taille) { taille = t; essais = 0; }
    minuteurs = [0, 300, 1000, 1800, 3200].map((t) => window.setTimeout(() => { planifier(); if (t) recaler(); }, t));
  };
  vv.addEventListener("resize", planifier);
  vv.addEventListener("scroll", planifier);
  // La fenêtre peut finir de changer sans que la partie visible le redise : on remesure.
  addEventListener("resize", bientot);
  addEventListener("orientationchange", () => { taille = ""; bientot(); }); // un demi-tour garde la même taille : les essais repartent quand même
  addEventListener("focusout", () => setTimeout(recaler, 400));
  // iOS fait parfois défiler toute la page pour montrer le champ : on la remet en place.
  addEventListener("focusin", (e) => {
    if (!(e.target as Element).closest?.(".barre-bas")) return;
    setTimeout(() => { scrollTo(0, 0); planifier(); }, 50);
    if (duo()) [300, 700].forEach((t) => setTimeout(recaler, t));
  });
  addEventListener("focusin", (e) => {
    const f = (e.target as Element).closest?.(".ajout-rapide");
    suiviAjout?.disconnect();
    reprises = 0;
    if (f) suiviAjout?.observe(f);
  });
  mesurer();
}
