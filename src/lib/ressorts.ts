// Les ressorts d'Echo, tenus à un seul endroit (comme l'iPhone : une réponse et un amorti, pas une durée).
// - panneau : le menu glissant (calculé image par image dans MenuGlissant, il garde l'élan du doigt) ;
// - details : les petites choses qui rebondissent un peu (interrupteur, coche, point du menu, goutte, appui relâché) ;
// - doux : les grandes choses qui arrivent sans faire de vague (barre d'écriture, loupe, bandeau de mise à jour).
// Les deux derniers deviennent des courbes CSS linear() (--ressort, --ressort-doux) avec leur durée
// (--ressort-duree, --ressort-doux-duree). Sans linear() (iPhone d'avant iOS 17.2), styles.css garde une courbe proche.

export type Ressort = { reponse: number; amorti: number };

export const RESSORTS = {
  panneau: { reponse: 0.52, amorti: 0.88 },
  details: { reponse: 0.5, amorti: 0.62 },
  doux: { reponse: 0.45, amorti: 0.8 },
} satisfies Record<string, Ressort>;

export const raideur = (r: Ressort) => (2 * Math.PI / r.reponse) ** 2;
export const frottement = (r: Ressort) => 4 * Math.PI * r.amorti / r.reponse;

// La course d'un ressort de 0 à 1, une valeur toutes les 1/60 s, jusqu'à ce qu'il soit posé.
export function courbe(r: Ressort): { points: number[]; duree: number } {
  const k = raideur(r), c = frottement(r), h = 1 / 600;
  let x = 0, v = 0, t = 0;
  const points = [0];
  while (t < 2) {
    for (let i = 0; i < 10; i++) { v += (-k * (x - 1) - c * v) * h; x += v * h; t += h; }
    points.push(x);
    if (Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.05) break;
  }
  points[points.length - 1] = 1;
  return { points, duree: t };
}

export function poserRessorts() {
  if (typeof CSS === "undefined" || !CSS.supports("transition-timing-function", "linear(0, 1)")) return;
  const racine = document.documentElement.style;
  for (const [nom, r] of [["ressort", RESSORTS.details], ["ressort-doux", RESSORTS.doux]] as const) {
    const { points, duree } = courbe(r);
    racine.setProperty(`--${nom}`, `linear(${points.map((p) => +p.toFixed(4)).join(", ")})`);
    racine.setProperty(`--${nom}-duree`, `${duree.toFixed(2)}s`);
  }
}
