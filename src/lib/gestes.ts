import { useEffect } from "react";
// Les quatre gestes d'Echo (respire, tremble, sceau). Durées tenues dans styles.css (--m-*).
export const DUREE_RESPIRE = 420;

// « Elle tremble » : c'est raté. Rejoue l'animation même si elle vient d'avoir lieu.
export function trembler(el: Element | null) {
  if (!el) return;
  el.classList.remove("tremble");
  void (el as HTMLElement).offsetWidth;
  el.classList.add("tremble");
  setTimeout(() => el.classList.remove("tremble"), 340);
}

// Les interrupteurs des réglages sont de vrais interrupteurs pour le téléphone (attribut « switch ») :
// Safari les annonce comme tels et fait son petit « tic » en les basculant. Le dessin reste celui de .interrupteur.
// (React ne connaît pas encore cet attribut : il passe par ce petit objet, à étaler sur l'input.)
export const INTERRUPTEUR = { switch: "" } as Record<string, string>;

// La vibration vient sous le doigt, au moment du toucher.
// Android vibre pour de bon. L'iPhone ne laisse pas vibrer une page : un interrupteur caché, basculé une fois,
// fait le petit « tic » d'iOS (de 17.4 à 26.4 ; Apple l'a retiré ensuite, et ailleurs il ne se passe rien).
// Jamais avec « Réduire les animations », et seulement sur un écran qu'on touche.
export function vibrer(ms = 8) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (navigator.vibrate) { navigator.vibrate(ms); return; }
  if (!matchMedia("(pointer: coarse)").matches) return;
  try {
    const etiquette = document.createElement("label");
    etiquette.ariaHidden = "true";
    etiquette.style.display = "none";
    const bascule = document.createElement("input");
    bascule.type = "checkbox";
    bascule.setAttribute("switch", "");
    etiquette.appendChild(bascule);
    document.head.appendChild(etiquette);
    etiquette.click();
    etiquette.remove();
  } catch { /* pas de vibration : rien d'autre ne change */ }
}

// Garder l'écran allumé tant que la page est ouverte (si le téléphone le permet), et repartir du haut.
export function useEcranAllume() {
  useEffect(() => {
    let verrou: { release: () => Promise<void> } | null = null, parti = false;
    const prendre = () => (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock
      ?.request("screen").then((v) => { if (parti) v.release(); else verrou = v; }).catch(() => {});
    const retour = () => { if (!document.hidden) prendre(); };
    prendre();
    document.addEventListener("visibilitychange", retour);
    document.querySelector(".defile")?.scrollTo(0, 0);
    return () => { parti = true; verrou?.release().catch(() => {}); document.removeEventListener("visibilitychange", retour); };
  }, []);
}

