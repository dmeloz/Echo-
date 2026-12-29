// Un doigt est-il posé sur l'écran ? Recaler la page ou recalculer un volet pendant un geste le couperait.
let pose = false;
export const doigtPose = () => pose;
/** Après une rotation : un toucher dont la fin s'est perdue (l'élément a disparu) ne bloque rien ; un doigt encore posé le redit en bougeant. */
export const oublierDoigt = () => { pose = false; };

if (typeof addEventListener === "function") {
  const o = { passive: true, capture: true } as const;
  const la = () => { pose = true; }, lever = (e: TouchEvent) => { pose = e.touches.length > 0; };
  addEventListener("touchstart", la, o);
  addEventListener("touchmove", la, o);
  addEventListener("touchend", lever, o);
  addEventListener("touchcancel", lever, o);
}
