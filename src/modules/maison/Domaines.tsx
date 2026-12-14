import { useLiveQuery } from "dexie-react-hooks";
import { Plus } from "pulsoicon-react";
import { useState } from "react";
import { db } from "../../data/db";
import { initialeDe } from "../../data/hooks";
import { vibrer } from "../../lib/gestes";
import { autre, type Personne } from "../../lib/types";
import type { ContexteModule } from "../contrat";
import { ajouterDomaine, changerDomaine, memeNom, retirerDomaine } from "./actions";
import { DOMAINES_PROPOSES, type Domaine } from "./donnees";

// Qui s'occupe de quoi (V2, MA3) : pour chaque domaine, une personne remarque, prévoit et fait ; l'autre peut aider et voit où ça en est.
// Pas de points, pas de compte : seulement qui porte quoi, et ce que « fait » veut dire.

type Ctx = Pick<ContexteModule, "noms" | "proprio">;

// L'initiale de la personne (ou les deux, à deux) : la même pastille partout dans l'app.
export function Pastilles({ qui, noms }: { qui: Personne | "nous" } & Pick<Ctx, "noms">) {
  if (qui === "nous") return <span className="avs" role="img" aria-label="À deux"><i className="av moi" aria-hidden="true">{initialeDe(noms, "moi")}</i><i className="av elle" aria-hidden="true">{initialeDe(noms, "elle")}</i></span>;
  return <i className={`av ${qui}`} role="img" aria-label={noms[qui]}>{initialeDe(noms, qui)}</i>;
}

function FaitVeutDire({ d }: { d: Domaine }) {
  const [texte, setTexte] = useState(d.fait);
  const garder = () => { const t = texte.replace(/\s+/g, " ").trim().slice(0, 120); if (t !== d.fait) changerDomaine(d, { fait: t }); };
  return (
    <>
      <label className="lab" htmlFor={`fait-${d.id}`}>« Fait », ça veut dire…</label>
      <input id={`fait-${d.id}`} className="saisie" maxLength={120} enterKeyHint="done" placeholder="Facultatif : « plein fait et pneus contrôlés »" value={texte}
        onChange={(e) => setTexte(e.target.value)} onBlur={garder} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    </>
  );
}

function Detail({ d, noms, proprio, onFermer }: Ctx & { d: Domaine; onFermer: () => void }) {
  const l_autre = autre(proprio);
  const quis: Array<[Domaine["qui"], string]> = [[proprio, noms[proprio]], [l_autre, noms[l_autre]], ["nous", "À deux"]];
  const aide = d.qui === "nous" ? null : autre(d.qui);
  return (
    <div className="stock-plus">
      <span className="lab">Qui s'en occupe</span>
      <div className="stock-restes" role="group" aria-label={`Qui s'occupe de ${d.nom}`}>
        {quis.map(([q, nom]) => <button key={q} type="button" className="puce" aria-pressed={d.qui === q} onClick={() => { vibrer(); changerDomaine(d, { qui: q }); }}>{nom}</button>)}
      </div>
      {aide && (
        <>
          <span className="lab">Avec de l'aide ?</span>
          <div className="stock-restes" role="group" aria-label={`L'aide pour ${d.nom}`}>
            <button type="button" className="puce" aria-pressed={!d.aide} onClick={() => { vibrer(); changerDomaine(d, { aide: undefined }); }}>Non</button>
            <button type="button" className="puce" aria-pressed={d.aide === aide} onClick={() => { vibrer(); changerDomaine(d, { aide }); }}>{noms[aide]} aide</button>
          </div>
        </>
      )}
      <p className="aide-champ">{d.qui === "nous" ? "À deux : vous y pensez et le faites ensemble." : `${d.qui === proprio ? "Tu remarques, prévois et fais." : `${noms[d.qui]} remarque, prévoit et fait.`} ${d.aide ? `${d.aide === proprio ? "Tu donnes" : `${noms[d.aide]} donne`} un coup de main quand c'est demandé.` : "L'autre voit où ça en est."}`}</p>
      <FaitVeutDire d={d} />
      <div className="rangee corvee-gestes">
        <button type="button" className="bouton-texte danger" onClick={() => { onFermer(); retirerDomaine(d); }}>Retirer</button>
      </div>
    </div>
  );
}

export function Domaines({ noms, proprio }: Ctx) {
  const domaines = useLiveQuery(() => db.maison_domaines.toArray(), [], undefined);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [texte, setTexte] = useState("");
  if (!domaines) return null;
  const tries = [...domaines].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const proposes = DOMAINES_PROPOSES.filter((n) => !domaines.some((d) => memeNom(d.nom, n)));
  const qui = (d: Domaine) => (d.qui === "nous" ? "À deux" : `${d.qui === proprio ? "Toi" : noms[d.qui]}${d.aide ? `, avec l'aide de ${d.aide === proprio ? "toi" : noms[d.aide]}` : ""}`);
  const ajouter = (nom: string) => { vibrer(); ajouterDomaine(nom, proprio); };
  return (
    <section className="g liste-stock corvees domaines" aria-labelledby="lab-domaines">
      <span className="lab" id="lab-domaines">Qui s'occupe de quoi</span>
      {!tries.length && <p className="aide-champ">Pour chaque domaine, une personne y pense, prévoit et fait. L'autre peut aider, et voit où ça en est. Touche un domaine pour l'ajouter.</p>}
      {tries.length > 0 && (
        <ul>
          {tries.map((d) => (
            <li key={d.id} className={ouvert === d.id ? "ouvert" : ""}>
              <button type="button" className="stock-ligne" aria-expanded={ouvert === d.id} onClick={() => setOuvert(ouvert === d.id ? null : d.id)}>
                <b>{d.nom}<small>{[qui(d), d.fait].filter(Boolean).join(" · ")}</small></b>
                <Pastilles qui={d.qui} noms={noms} />
              </button>
              {ouvert === d.id && <Detail d={d} noms={noms} proprio={proprio} onFermer={() => setOuvert(null)} />}
            </li>
          ))}
        </ul>
      )}
      {proposes.length > 0 && (
        <div className="puces domaines-proposes" role="group" aria-label="Domaines à ajouter">
          {proposes.slice(0, tries.length ? 4 : 9).map((n) => <button key={n} type="button" className="puce" onClick={() => ajouter(n)}><Plus size={14} strokeWidth={2.4} animated={false} />{n}</button>)}
        </div>
      )}
      <form className="ajout-courses" autoComplete="off" onSubmit={(e) => { e.preventDefault(); if (!texte.trim()) return; ajouter(texte); setTexte(""); }}>
        <label className="vh" htmlFor="ajout-domaine">Ajouter un domaine</label>
        <input id="ajout-domaine" enterKeyHint="done" maxLength={40} placeholder="Un autre domaine : « animaux »" value={texte} onChange={(e) => setTexte(e.target.value)} />
        {texte.trim() && <button type="submit" className="rond-champ plein" aria-label="Ajouter le domaine"><Plus size={20} strokeWidth={2.4} /></button>}
      </form>
    </section>
  );
}
