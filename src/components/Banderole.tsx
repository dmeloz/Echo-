import { useEffect, useRef, type PointerEvent } from "react";
import { heureFr } from "../lib/dates";
import type { Tache } from "../lib/types";

// Ce qui vient, sur une seule ligne qui défile toute seule (demande de Dany, 28/12) : « Demain », puis « Cette semaine ».
// Poser le doigt l'arrête, glisser la fait avancer ou reculer, toucher une chose l'ouvre ; elle repart quelques secondes après.
// Elle ne bouge que si tout ne tient pas à l'écran. Avec « Réduire les animations », elle ne part pas seule : on la fait glisser.
const VITESSE = 28; // points par seconde : assez lent pour lire et toucher
const REPRISE = 4000;

interface Props { demain: Tache[]; semaine: Tache[]; onOuvrir: (t: Tache) => void }
const nomJour = (j: string) => new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" });

export function Banderole({ demain, semaine, onOuvrir }: Props) {
  const cadre = useRef<HTMLElement>(null);
  const piste = useRef<HTMLDivElement>(null);
  const defile = useRef<Animation | null>(null);
  const reprise = useRef(0);
  const doigt = useRef<{ x: number; temps: number; bouge: boolean } | null>(null);
  const glisse = useRef(false);
  const arretee = useRef(false);
  const clavier = useRef(false);

  useEffect(() => {
    const c = cadre.current, p = piste.current;
    if (!c || !p) return;
    const calme = matchMedia("(prefers-reduced-motion: reduce)");
    let largeur = 0;
    const regler = () => {
      const suite = p.children[0] as HTMLElement;
      const l = suite.offsetWidth > c.clientWidth ? suite.offsetWidth : 0;
      c.classList.toggle("en-marche", l > 0);
      if (l === largeur) return;
      // Une tâche ajoutée ou l'écran tourné : elle continue d'où elle en est.
      const temps = Number(defile.current?.currentTime ?? 0);
      defile.current?.cancel();
      largeur = l;
      const duree = (l / VITESSE) * 1000;
      defile.current = l ? p.animate({ transform: ["translateX(0)", `translateX(${-l}px)`] }, { duration: duree, iterations: Infinity }) : null;
      if (defile.current) defile.current.currentTime = temps % duree;
      if (calme.matches || arretee.current) defile.current?.pause();
    };
    const tailles = new ResizeObserver(regler);
    tailles.observe(c); tailles.observe(p.children[0]);
    const auCalme = () => { if (calme.matches || arretee.current) defile.current?.pause(); else defile.current?.play(); };
    calme.addEventListener("change", auCalme);
    return () => { tailles.disconnect(); calme.removeEventListener("change", auCalme); clearTimeout(reprise.current); defile.current?.cancel(); defile.current = null; };
  }, []);

  const arreter = () => { arretee.current = true; clearTimeout(reprise.current); defile.current?.pause(); };
  const repartir = () => {
    clearTimeout(reprise.current);
    reprise.current = window.setTimeout(() => {
      arretee.current = false;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) defile.current?.play();
    }, REPRISE);
  };
  const poser = (e: PointerEvent) => {
    if (!defile.current) return;
    arreter();
    doigt.current = { x: e.clientX, temps: Number(defile.current.currentTime ?? 0), bouge: false };
  };
  const bouger = (e: PointerEvent<HTMLElement>) => {
    const d = doigt.current, a = defile.current;
    if (!d || !a) return;
    const dx = e.clientX - d.x;
    if (!d.bouge && Math.abs(dx) < 8) return;
    if (!d.bouge) { d.bouge = glisse.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
    const duree = Number(a.effect!.getTiming().duration);
    a.currentTime = (((d.temps - (dx / VITESSE) * 1000) % duree) + duree) % duree;
  };
  const lacher = () => { if (doigt.current) { doigt.current = null; repartir(); setTimeout(() => { glisse.current = false; }); } };

  // Le doigt (ou la souris) peut se lever hors de la ligne. Et seule la touche Tab compte comme « au clavier » :
  // une feuille qui se ferme rend aussi le focus à la chose touchée.
  const lever = useRef(lacher);
  useEffect(() => { lever.current = lacher; });
  useEffect(() => {
    const fin = () => lever.current();
    const touche = (e: KeyboardEvent) => { clavier.current = e.key === "Tab"; };
    const toucher = () => { clavier.current = false; };
    addEventListener("pointerup", fin); addEventListener("pointercancel", fin);
    addEventListener("keydown", touche, true); addEventListener("pointerdown", toucher, true);
    return () => { removeEventListener("pointerup", fin); removeEventListener("pointercancel", fin); removeEventListener("keydown", touche, true); removeEventListener("pointerdown", toucher, true); };
  }, []);

  const suite = (copie: boolean) => (
    <div className="bd-suite" aria-hidden={copie || undefined}>
      {([["Demain", demain], ["Cette semaine", semaine]] as const).map(([titre, liste]) => liste.length > 0 && (
        <div className="bd-groupe" role="group" aria-label={titre} key={titre}>
          <b>{titre}</b>
          {liste.map((t) => (
            <button type="button" key={t.id} tabIndex={copie ? -1 : undefined} onClick={() => { if (!glisse.current) onOuvrir(t); }}>
              {t.titre}<small>{[titre === "Demain" ? "" : nomJour(t.jour), t.heure && heureFr(t.heure)].filter(Boolean).join(", ")}</small>
            </button>
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <section
      ref={cadre} className="banderole" aria-label="Ce qui vient"
      onPointerDown={poser} onPointerMove={bouger}
      // Au clavier : la ligne revient au début et s'arrête, le navigateur montre la chose choisie.
      onFocus={() => { if (clavier.current && defile.current) { arreter(); defile.current.currentTime = 0; } }}
      onBlur={() => { if (cadre.current) cadre.current.scrollLeft = 0; if (arretee.current && !doigt.current) repartir(); }}
    >
      <div className="bd-piste" ref={piste}>{suite(false)}{suite(true)}</div>
    </section>
  );
}
