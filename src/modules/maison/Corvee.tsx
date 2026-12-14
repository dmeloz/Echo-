import { useState } from "react";
import { PastilleEtat } from "../../components/Etat";
import { vibrer } from "../../lib/gestes";
import { autre } from "../../lib/types";
import type { ContexteModule } from "../contrat";
import { changerCorvee, cocherADeux, cocherCorvee, cocherMini, reporterCorvee, retirerCorvee } from "./actions";
import { RYTHMES, RYTHMES_ENTRETIEN, SAISONS, TAILLES, aFaire, besoin, deborde, nomRythme, prisPar, type Corvee, type QuiCorvee } from "./donnees";

// La ligne d'une corvée (ou d'un geste d'entretien) : le rond, le nom, son état, et ses réglages quand on la touche.

// L'état d'une corvée, sur l'échelle de toute l'app (V2, LI1) : rien tant qu'elle est fraîche, « Bientôt », puis « C'est le moment ».
// Une corvée qui déborde reste « C'est le moment » : jamais « dépassé », jamais de compteur de jours en retard (V2, MA1).
function Etat({ c, now }: { c: Corvee; now: Date }) {
  const n = besoin(c, now);
  if (n === 1) return null;
  return <PastilleEtat e={n === 3 || deborde(c, now) ? "moment" : "bientot"} />;
}

// La version mini, écrite à la main : gardée quand on quitte le champ.
function Mini({ c }: { c: Corvee }) {
  const [texte, setTexte] = useState(c.mini ?? "");
  const garder = () => { const t = texte.replace(/\s+/g, " ").trim().slice(0, 60); if (t !== (c.mini ?? "")) changerCorvee(c.id, { mini: t || undefined }); };
  return (
    <>
      <label className="lab" htmlFor={`mini-${c.id}`}>Sa version mini</label>
      <input id={`mini-${c.id}`} className="saisie" maxLength={60} enterKeyHint="done" placeholder="« 5 minutes de rangement »" value={texte}
        onChange={(e) => setTexte(e.target.value)} onBlur={garder} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <p className="aide-champ">Les jours chargés, la version mini compte comme faite : l'habitude tient sans le grand ménage.</p>
    </>
  );
}

// Les réglages d'une corvée, sous sa ligne : son rythme, sa taille, qui s'en occupe.
function Detail({ c, noms, proprio, now, onFermer }: Pick<ContexteModule, "noms" | "proprio" | "now"> & { c: Corvee; onFermer: () => void }) {
  const l_autre = autre(proprio);
  const base = c.entretien ? RYTHMES_ENTRETIEN : RYTHMES;
  const rythmes = base.some((r) => r.jours === c.tous) ? base : [...base, { jours: c.tous, nom: nomRythme(c.tous) }].sort((a, b) => a.jours - b.jours);
  const quis: Array<[QuiCorvee, string]> = [["libre", "Libre"], [proprio, noms[proprio]], [l_autre, noms[l_autre]]];
  // Ce qui est posé pour de bon (la répartition de la semaine n'en fait pas partie : elle s'arrête seule).
  const qui: QuiCorvee = c.qui === "moi" || c.qui === "elle" ? c.qui : "libre";
  const semaine = prisPar(c, now);
  const aide = qui === "libre" && semaine ? `Libre. Cette semaine, c'est ${semaine === proprio ? "toi" : noms[semaine]} (répartition de la semaine).`
    : qui === "libre" ? (c.par ? `Libre : celui qui la fait la coche. La dernière fois, c'était ${c.par === proprio ? "toi" : noms[c.par]}.` : "Libre : celui qui la fait la coche, l'app retient qui.") : "";
  return (
    <div className="stock-plus corvee-plus">
      <span className="lab">Ça revient</span>
      <div className="stock-restes" role="group" aria-label={`Le rythme de ${c.nom}`}>
        {rythmes.map((r) => <button key={r.jours} type="button" className="puce" aria-pressed={c.tous === r.jours} onClick={() => { vibrer(); changerCorvee(c.id, { tous: r.jours }); }}>{r.nom}</button>)}
      </div>
      <span className="lab">C'est…</span>
      <div className="stock-restes" role="group" aria-label={`La taille de ${c.nom}`}>
        {TAILLES.map((t) => <button key={t.id} type="button" className="puce" aria-pressed={c.taille === t.id} onClick={() => { vibrer(); changerCorvee(c.id, { taille: t.id }); }}>{t.nom}</button>)}
      </div>
      <span className="lab">Qui s'en occupe</span>
      <div className="stock-restes" role="group" aria-label={`Qui s'occupe de ${c.nom}`}>
        {quis.map(([q, nom]) => <button key={q} type="button" className="puce" aria-pressed={qui === q} onClick={() => { vibrer(); changerCorvee(c.id, { qui: q }); }}>{nom}</button>)}
      </div>
      {aide && <p className="aide-champ">{aide}</p>}
      {!c.entretien && (
        <>
          <span className="lab">Quand</span>
          <div className="stock-restes" role="group" aria-label={`La saison de ${c.nom}`}>
            {SAISONS.map((x) => <button key={x.id} type="button" className="puce" aria-pressed={(c.saison ?? "") === x.id} onClick={() => { vibrer(); changerCorvee(c.id, { saison: x.id || undefined }); }}>{x.nom}</button>)}
          </div>
          <Mini c={c} />
        </>
      )}
      <div className="rangee corvee-gestes">
        {c.mini && aFaire(c, now) && <button type="button" className="bouton-texte" onClick={() => { onFermer(); cocherMini(c, proprio); }}>Juste la version mini</button>}
        <button type="button" className="bouton-texte" onClick={() => { onFermer(); cocherCorvee(c, l_autre, noms[l_autre]); }}>{noms[l_autre]} l'a fait</button>
        <button type="button" className="bouton-texte" onClick={() => { onFermer(); cocherADeux(c, proprio); }}>Fait à deux</button>
        {aFaire(c, now) && <button type="button" className="bouton-texte" onClick={() => { onFermer(); reporterCorvee(c, now); }}>Pas cette fois</button>}
        <button type="button" className="bouton-texte danger" onClick={() => { onFermer(); retirerCorvee(c); }}>Retirer</button>
      </div>
    </div>
  );
}

type Ctx = Pick<ContexteModule, "noms" | "proprio" | "now">;
export function LigneCorvee({ c, sous, ouvert, onOuvrir, ...ctx }: Ctx & { c: Corvee; sous: string; ouvert: boolean; onOuvrir: (id: string | null) => void }) {
  return (
    <li className={ouvert ? "ouvert" : ""}>
      <div className="corvee">
        <button type="button" className="coche" aria-label={`${c.nom} : c'est fait`} onClick={() => { vibrer(12); onOuvrir(null); cocherCorvee(c, ctx.proprio); }} />
        <button type="button" className="stock-ligne" aria-expanded={ouvert} onClick={() => onOuvrir(ouvert ? null : c.id)}>
          <b>{c.nom}{sous && <small>{sous}</small>}</b>
          <Etat c={c} now={ctx.now} />
        </button>
      </div>
      {ouvert && <Detail c={c} {...ctx} onFermer={() => onOuvrir(null)} />}
    </li>
  );
}
