import { ChevronLeft, Minus, Plus, Timer, X } from "pulsoicon-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { useEcranAllume, vibrer } from "../../lib/gestes";
import { adapterQte, dureesEtape, morceauxEtape, nomDuree, type Lu, type Recette } from "./donnees";

// Le mode Cuisiner (V2, CU6 et CU7) : une étape à la fois, en gros ; les autres atténuées, à un toucher. Les portions changent
// les quantités ; toucher un ingrédient dans la phrase montre sa quantité ; chaque durée (« 10 min ») lance un minuteur.
// L'écran reste allumé tant qu'on est là (iPhone : dès iOS 18.4, dans l'app installée).
interface Minuteur { id: number; nom: string; etape: number; fin: number }
const DEUX = (n: number) => String(n).padStart(2, "0");
const reste = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${DEUX(Math.floor((s % 3600) / 60))}:${DEUX(s % 60)}` : `${Math.floor(s / 60)}:${DEUX(s % 60)}`; };

export function Cuisiner({ recette, onQuitter }: { recette: Recette; onQuitter: () => void }) {
  useEcranAllume();
  const etapes = recette.etapes ?? [];
  const base = recette.portions ?? 0;
  const [portions, setPortions] = useState(base || 2);
  const ratio = base ? portions / base : 1;
  const [i, setI] = useState(0);
  const [montre, setMontre] = useState<Lu | null>(null);
  const [minuteurs, setMinuteurs] = useState<Minuteur[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const enCours = useRef<HTMLLIElement>(null);
  const qte = (l: Lu) => (l.qte ? adapterQte(l.qte, ratio) : "");

  useEffect(() => {
    addEventListener("echo-retour", onQuitter);
    return () => removeEventListener("echo-retour", onQuitter);
  }, [onQuitter]);
  // L'horloge ne tourne que s'il y a un minuteur.
  useEffect(() => {
    if (!minuteurs.length) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [minuteurs.length]);
  // Un minuteur fini : une vibration, et surtout le mot « C'est prêt » à l'écran (la vibration ne suffit pas).
  const finis = minuteurs.filter((m) => m.fin <= now).map((m) => m.id).join(",");
  useEffect(() => { if (finis) vibrer(200); }, [finis]);
  // L'étape en cours reste à l'écran.
  useEffect(() => {
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    enCours.current?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "center" });
  }, [i]);
  const allerA = (k: number) => { setI(Math.max(0, Math.min(etapes.length - 1, k))); setMontre(null); };

  const lancer = (secondes: number, etape: number) => {
    vibrer(8);
    const t = Date.now();
    setNow(t);
    setMinuteurs((ms) => [...ms, { id: t, nom: nomDuree(secondes), etape, fin: t + secondes * 1000 }]);
  };
  const arreter = (id: number) => setMinuteurs((ms) => ms.filter((m) => m.id !== id));

  // Une étape : ses ingrédients deviennent des boutons, ses durées des boutons minuteur (après le texte).
  const phrase = (texte: string, k: number) => (
    <>
      {morceauxEtape(texte, recette.ingredients ?? []).map((m, j) => m.ingredient && k === i
        ? <button key={j} type="button" className="cuisiner-ing" aria-pressed={montre === m.ingredient} onClick={() => setMontre(montre === m.ingredient ? null : m.ingredient!)}>{m.texte}</button>
        : <Fragment key={j}>{m.texte}</Fragment>)}
    </>
  );

  return (
    <div className="reglage-page cuisiner">
      <button type="button" className="retour" onClick={onQuitter}><ChevronLeft size={20} strokeWidth={2.2} />Livre de recettes</button>
      <h2 className="reglage-titre">{recette.plat}</h2>

      {/* Les minuteurs en cours restent en haut, par-dessus la recette. */}
      {minuteurs.length > 0 && (
        <ul className="minuteurs" aria-live="polite">
          {minuteurs.map((m) => (
            <li key={m.id} className={m.fin <= now ? "pret" : ""}>
              <Timer size={18} strokeWidth={1.8} animated={false} aria-hidden="true" />
              <span>{m.fin <= now ? <b>C'est prêt : {m.nom} (étape {m.etape + 1})</b> : <><b className="chiffre">{reste(m.fin - now)}</b> {m.nom}, étape {m.etape + 1}</>}</span>
              <button type="button" className="rond-champ" aria-label={m.fin <= now ? "Fermer" : `Arrêter le minuteur de ${m.nom}`} onClick={() => arreter(m.id)}><X size={18} strokeWidth={2.2} animated={false} /></button>
            </li>
          ))}
        </ul>
      )}

      <div className="volet v-g deux">
      {(recette.ingredients?.length ?? 0) > 0 && (
        <section className="g cuisiner-ce-quil-faut" aria-labelledby="lab-ingredients">
          <div className="taches-tete">
            <span className="lab" id="lab-ingredients">Pour {portions} {portions > 1 ? "personnes" : "personne"}</span>
            {base > 0 && (
              <div className="compteur" role="group" aria-label="Portions">
                <button type="button" aria-label="Une portion de moins" disabled={portions <= 1} onClick={() => setPortions((p) => Math.max(1, p - 1))}><Minus size={18} strokeWidth={2.4} /></button>
                <output aria-live="polite">{portions}</output>
                <button type="button" aria-label="Une portion de plus" disabled={portions >= 12} onClick={() => setPortions((p) => Math.min(12, p + 1))}><Plus size={18} strokeWidth={2.4} /></button>
              </div>
            )}
          </div>
          <ul className="cuisiner-liste">{recette.ingredients!.map((l, k) => <li key={k}><span>{l.nom}</span>{l.qte && <b>{qte(l)}</b>}</li>)}</ul>
          {!base && <p className="aide-champ">La recette ne dit pas pour combien : les quantités sont celles du livre.</p>}
        </section>
      )}

      </div>
      <div className="volet v-d deux">
      <ol className="cuisiner-etapes">
        {etapes.map((texte, k) => {
          const durees = k === i ? dureesEtape(texte) : [];
          return (
            <li key={k} ref={k === i ? enCours : undefined} className={k === i ? "en-cours" : k < i ? "faite" : ""} aria-current={k === i ? "step" : undefined}>
              {k === i ? (
                <>
                  <span className="lab">Étape {k + 1} sur {etapes.length}</span>
                  <p>{phrase(texte, k)}</p>
                  {montre && <p className="cuisiner-qte" aria-live="polite">{montre.nom} : {qte(montre) || "la quantité n'est pas dite"}</p>}
                  {durees.length > 0 && (
                    <div className="puces">
                      {durees.map((d, j) => <button key={j} type="button" className="puce" onClick={() => lancer(d.secondes, k)}><Timer size={16} strokeWidth={2} animated={false} aria-hidden="true" />Minuteur {nomDuree(d.secondes)}</button>)}
                    </div>
                  )}
                </>
              ) : (
                <button type="button" className="cuisiner-autre" onClick={() => allerA(k)}><span className="vh">Aller à l'étape {k + 1} : </span>{texte}</button>
              )}
            </li>
          );
        })}
      </ol>

      <div className="cuisiner-pied">
        {i > 0 && <button type="button" className="bouton second" onClick={() => allerA(i - 1)}>Précédente</button>}
        {i < etapes.length - 1
          ? <button type="button" className="bouton" onClick={() => { vibrer(6); allerA(i + 1); }}>Étape suivante</button>
          : <button type="button" className="bouton" onClick={onQuitter}>C'est prêt</button>}
      </div>
      </div>
    </div>
  );
}
