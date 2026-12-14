import { useEffect, useRef, useState } from "react";

// Un chiffre qui roule quand il change (geste « chiffre », 550 ms, la courbe douce).
// Au premier affichage il ne bouge pas ; avec « Réduire les animations », il change d'un coup.
const DUREE = 550;
const douce = (x: number) => 1 - Math.pow(1 - x, 3);
const calme = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Chiffre({ valeur, format = String }: { valeur: number; format?: (n: number) => string }) {
  const [vu, setVu] = useState(valeur);
  // Le chiffre affiché à l'instant : un nouveau changement repart de là, sans saut.
  const affiche = useRef(valeur);
  useEffect(() => {
    const de = affiche.current;
    const montrer = (n: number) => { affiche.current = n; setVu(n); };
    if (de === valeur || calme()) { montrer(valeur); return; }
    let image = 0;
    const debut = performance.now();
    const pas = (t: number) => {
      const x = Math.min(1, (t - debut) / DUREE);
      montrer(x < 1 ? de + (valeur - de) * douce(x) : valeur);
      if (x < 1) image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(image);
  }, [valeur]);
  // Pendant le roulement on arrondit au pas du chiffre final (entier, ou centimes pour un montant).
  return <span className="chiffre">{format(Number.isInteger(valeur) ? Math.round(vu) : vu)}</span>;
}
