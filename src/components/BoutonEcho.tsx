import { Sparkles, Square, X } from "pulsoicon-react";
import { useEffect, useRef, useState } from "react";
import { placeEtoile } from "../lib/duo";
import { EVT_ARRETER, EVT_NON_LU, EVT_PENSE, nonLu } from "../lib/echo/discussions";


interface Props {
  ouverte: boolean; ecoute: boolean; onToucher: () => void; onMaintenir: () => void;
  // V2 (EC8) : pendant qu'on parle, le doigt encore sur l'étoile glisse vers le haut (bloquer) ou la gauche (annuler), puis se lève.
  // Sur l'iPhone Duo l'étoile change de place : le sens suit (src/lib/duo.ts, placeEtoile), le nom du geste reste.
  onGlisser?: (sens: "haut" | "gauche") => void; onLacher?: () => void;
}

const APPUI_LONG = 450; // ms : un anneau se remplit sous le doigt, puis Echo écoute

// L'étoile Echo, en bas de la capsule. Toucher : la barre d'écriture s'ouvre ou se range.
// Maintenir : on parle tout de suite (seulement quand la barre est rangée).
export function BoutonEcho({ ouverte, ecoute, onToucher, onMaintenir, onGlisser, onLacher }: Props) {
  const [appui, setAppui] = useState(false);
  const minuteur = useRef(0);
  const long = useRef(false);
  const depart = useRef<{ x: number; y: number; fait: boolean } | null>(null);
  useEffect(() => () => clearTimeout(minuteur.current), []);
  // Un point quand Echo a écrit de lui-même (un mot le matin, ce que l'autre a fait) et que ce n'est pas encore lu.
  const [nouveau, setNouveau] = useState(nonLu);
  useEffect(() => {
    const suivre = (e: Event) => setNouveau((e as CustomEvent<boolean>).detail);
    window.addEventListener(EVT_NON_LU, suivre);
    return () => window.removeEventListener(EVT_NON_LU, suivre);
  }, []);

  const [pense, setPense] = useState(false);
  useEffect(() => {
    const suivre = (e: Event) => setPense(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(EVT_PENSE, suivre);
    return () => window.removeEventListener(EVT_PENSE, suivre);
  }, []);
  const arreter = ouverte && pense;

  const lacher = () => { clearTimeout(minuteur.current); setAppui(false); if (long.current) onLacher?.(); depart.current = null; };

  return (
    <button type="button" className={`echo-btn${ouverte ? " actif" : ""}${appui ? " appui" : ""}${ecoute ? " ecoute" : ""}`}
      aria-label={arreter ? "Arrêter Echo" : ouverte ? "Ranger la barre d'écriture" : nouveau ? "Echo a un message pour toi (maintenir pour parler)" : "Écrire une chose (maintenir pour parler)"} aria-expanded={ouverte} aria-controls="barre-ecriture"
      onPointerDown={(e) => {
        long.current = false;
        depart.current = { x: e.clientX, y: e.clientY, fait: false };
        if (ouverte) return;
        setAppui(true);
        minuteur.current = window.setTimeout(() => { long.current = true; setAppui(false); onMaintenir(); }, APPUI_LONG);
      }}
      onPointerMove={(e) => {
        const d = depart.current;
        if (!d || d.fait || !long.current || !onGlisser) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        const { enHaut, aGauche } = placeEtoile(e.currentTarget);
        const monte = enHaut ? dy : -dy;
        if (monte > 48 && monte > Math.abs(dx)) { d.fait = true; onGlisser("haut"); }
        else {
          // Annuler : on s'éloigne du bord. Quand l'étoile est à gauche de l'écran, on glisse vers la droite.
          const loin = aGauche ? dx : -dx;
          if (loin > 56 && loin > Math.abs(dy)) { d.fait = true; onGlisser("gauche"); }
        }
      }}
      onPointerUp={lacher} onPointerLeave={lacher} onPointerCancel={lacher}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (long.current) { long.current = false; return; } if (arreter) window.dispatchEvent(new Event(EVT_ARRETER)); else onToucher(); }}>
      {arreter ? <Square size={16} strokeWidth={2.4} fill="currentColor" /> : ouverte ? <X size={22} strokeWidth={2.2} /> : <Sparkles size={22} strokeWidth={1.9} play={ecoute} />}
      {nouveau && !ouverte && <span className="echo-point" aria-hidden="true" />}
    </button>
  );
}
