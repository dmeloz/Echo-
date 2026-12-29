import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Camera, ChevronLeft, Download, Plus, Snowflake } from "pulsoicon-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "../../data/db";
import { useReglage } from "../../data/hooks";
import { libelleJour } from "../../lib/dates";
import { preparerPhoto } from "../../lib/echo/photo";
import type { ContexteModule } from "../contrat";
import { ajouterRecette, oublierRecette } from "./actions";
import { lienRecette, lireArticles, type Recette, type RecetteLue } from "./donnees";
import { ErreurSemaine, importerRecette, lienSeul, prevoirRecette } from "./semaineEcho";
import { Cuisiner } from "./Cuisiner";
import { enHaut } from "../../lib/defilement";

// Le livre de recettes : les plats qu'on a aimés (pouce en haut après le repas). On en remet un dans la semaine d'un toucher.
// En bas, ce qu'Echo ne propose plus (pouce en bas), pour pouvoir changer d'avis.
export function Livre({ now, onQuitter }: ContexteModule & { onQuitter: () => void }) {
  const toutes = useLiveQuery(() => db.cuisine_recettes.toArray(), [], undefined);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [ajout, setAjout] = useState(false);
  const [lienFaux, setLienFaux] = useState(false);
  // Importer une recette (V2, CU1) : un lien, un texte collé ou la photo d'une page. Echo la lit, on la relit, puis on l'ajoute.
  // Seulement si Echo peut répondre (c'est lui qui lit).
  const code = useReglage<string>("codeEcho", "").trim();
  const allume = useReglage("assistantEcho", true), foyer = useReglage<unknown>("foyer", null);
  const peutLire = allume && (!!code || !!foyer);
  const [imp, setImp] = useState<null | { etat: "saisie" | "lit"; texte: string; erreur?: string } | { etat: "lue"; lue: RecetteLue; plat: string }>(null);
  const choixPhoto = useRef<HTMLInputElement>(null);
  const lire = async (source: { texte?: string; photo?: string }, texte: string) => {
    setImp({ etat: "lit", texte });
    try {
      const lue = await importerRecette(source);
      setImp({ etat: "lue", lue, plat: lue.plat });
    } catch (e) {
      setImp({ etat: "saisie", texte, erreur: e instanceof ErreurSemaine ? e.message : "Echo ne répond pas pour l'instant. Réessaie." });
    }
  };
  const lirePhoto = async (f: File | undefined, texte: string) => {
    if (!f) return;
    setImp({ etat: "lit", texte });
    const photo = await preparerPhoto(f).catch(() => null);
    if (!photo) { setImp({ etat: "saisie", texte, erreur: "Je n'ai pas pu ouvrir cette photo. Prends-en une autre, ou choisis-la dans Photos." }); return; }
    await lire({ photo }, texte);
  };
  // Le mode Cuisiner (V2, CU6) : une sous-page du livre ; le retour la ferme d'abord, puis le livre.
  const [cuisine, setCuisine] = useState<string | null>(null);
  const fermerCuisine = useCallback(() => setCuisine(null), []);
  // La recette peut disparaître pendant qu'on cuisine (retirée sur l'autre téléphone) : le livre revient, et son retour aussi.
  const aCuisiner = cuisine ? toutes?.find((r) => r.cle === cuisine) : undefined;
  const enCuisine = !!aCuisiner?.etapes?.length;
  useEffect(() => {
    if (enCuisine) return;
    addEventListener("echo-retour", onQuitter);
    return () => removeEventListener("echo-retour", onQuitter);
  }, [onQuitter, enCuisine]);
  const aimees = (toutes ?? []).filter((r) => r.avis === 1).sort((a, b) => b.dernier.localeCompare(a.dernier) || a.plat.localeCompare(b.plat));
  const refusees = (toutes ?? []).filter((r) => r.avis === -1).sort((a, b) => a.plat.localeCompare(b.plat));
  const sous = (r: Recette) => [r.fois > 1 ? `fait ${r.fois} fois` : "", r.dernier ? `dernier : ${libelleJour(r.dernier, now).toLowerCase()}` : ""].filter(Boolean).join(", ");

  if (enCuisine) return <Cuisiner recette={aCuisiner!} onQuitter={fermerCuisine} />;
  return (
    <div className="reglage-page">
      <button type="button" className="retour" onClick={onQuitter}><ChevronLeft size={20} strokeWidth={2.2} />Cuisine</button>
      <h2 className="reglage-titre">Livre de recettes</h2>
      {/* Ajouter une recette à la main : le nom, ce qu'il faut acheter, et le lien de la recette si on l'a trouvée en ligne. */}
      {ajout ? (
        <form className="g ajout-recette" autoComplete="off" onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget), brut = String(f.get("lien") ?? ""), lien = lienRecette(brut);
          if (brut.trim() && !lien) { setLienFaux(true); return; }
          if (await ajouterRecette(String(f.get("plat") ?? ""), lireArticles(String(f.get("ingredients") ?? "")), lien)) { setAjout(false); setLienFaux(false); }
        }}>
          <label className="lab" htmlFor="recette-plat">Le plat</label>
          <input id="recette-plat" name="plat" className="saisie" required maxLength={80} placeholder="Lasagnes aux légumes" enterKeyHint="next" autoFocus />
          <label className="lab" htmlFor="recette-ing">Ce qu'il faut (facultatif)</label>
          <textarea id="recette-ing" name="ingredients" className="saisie" rows={2} maxLength={600} placeholder="« 6 feuilles de lasagne, 2 courgettes, de la mozzarella »" />
          <label className="lab" htmlFor="recette-lien">Lien de la recette (facultatif)</label>
          <input id="recette-lien" name="lien" className="saisie" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={300} placeholder="Colle le lien ici" aria-invalid={lienFaux} aria-describedby={lienFaux ? "recette-lien-faux" : undefined} onChange={() => setLienFaux(false)} />
          {lienFaux && <p className="aide-champ danger" id="recette-lien-faux">Ce lien ne ressemble pas à une adresse de page web.</p>}
          <div className="rangee">
            <button type="submit" className="bouton">Ajouter au livre</button>
            <button type="button" className="bouton-texte" onClick={() => { setAjout(false); setLienFaux(false); }}>Annuler</button>
          </div>
        </form>
      ) : imp?.etat === "lue" ? (
        // La recette lue, à relire : rien n'est dans le livre avant « Ajouter au livre ».
        <form className="g ajout-recette" autoComplete="off" onSubmit={async (e) => {
          e.preventDefault();
          if (await ajouterRecette(imp.plat, imp.lue.ingredients, imp.lue.lien, { etapes: imp.lue.etapes, portions: imp.lue.portions })) setImp(null);
        }}>
          <label className="lab" htmlFor="import-plat">Le plat</label>
          <input id="import-plat" className="saisie" required maxLength={80} value={imp.plat} enterKeyHint="done" onChange={(e) => setImp({ ...imp, plat: e.target.value })} />
          <span className="lab">Ce qu'il faut{imp.lue.portions ? `, pour ${imp.lue.portions}` : ""}</span>
          <ul className="recette-lue">{imp.lue.ingredients.map((i, k) => <li key={k}>{i.qte ? `${i.nom} (${i.qte})` : i.nom}</li>)}</ul>
          {imp.lue.etapes.length > 0 && (
            <>
              <span className="lab">Les étapes</span>
              <ol className="recette-lue">{imp.lue.etapes.map((x, k) => <li key={k}>{x}</li>)}</ol>
            </>
          )}
          <p className="aide-champ">Lu par Echo : vérifie les quantités avant de cuisiner.</p>
          <div className="rangee">
            <button type="submit" className="bouton">Ajouter au livre</button>
            <button type="button" className="bouton-texte" onClick={() => setImp(null)}>Annuler</button>
          </div>
        </form>
      ) : imp ? (
        <form className="g ajout-recette" autoComplete="off" aria-busy={imp.etat === "lit"} onSubmit={(e) => { e.preventDefault(); if (imp.etat === "saisie") void lire({ texte: imp.texte }, imp.texte); }}>
          <label className="lab" htmlFor="import-texte">Un lien, ou le texte de la recette</label>
          <textarea id="import-texte" className="saisie" rows={3} maxLength={12000} autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={imp.etat === "lit"} placeholder="Colle ici le lien de la page, ou la recette copiée" value={imp.texte}
            aria-invalid={!!imp.erreur} aria-describedby={imp.erreur ? "import-erreur" : undefined} onChange={(e) => setImp({ etat: "saisie", texte: e.target.value })} />
          {imp.erreur && <p className="aide-champ danger" id="import-erreur" role="alert">{imp.erreur}</p>}
          {imp.etat === "lit" ? <p className="aide-champ" role="status">Echo lit la recette… Ça peut prendre une demi-minute.</p> : (
            <>
              <div className="rangee">
                <button type="submit" className="bouton" disabled={!imp.texte.trim()}>{lienSeul(imp.texte) ? "Lire la page" : "Lire la recette"}</button>
                <button type="button" className="bouton-texte" onClick={() => setImp(null)}>Annuler</button>
              </div>
              <button type="button" className="bouton-texte gauche photo-module" onClick={() => choixPhoto.current?.click()}><Camera size={17} strokeWidth={1.9} autoAnimated={false} />Ou prendre la page d'un livre en photo</button>
              <input ref={choixPhoto} type="file" accept="image/*" hidden tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void lirePhoto(f, imp.texte); }} />
            </>
          )}
        </form>
      ) : (
        <>
          <button type="button" className="lt-ajout" onClick={() => setAjout(true)}><Plus size={18} strokeWidth={2.4} />Ajouter une recette</button>
          {peutLire && <button type="button" className="lt-ajout" onClick={() => setImp({ etat: "saisie", texte: "" })}><Download size={18} strokeWidth={2.2} />Importer une recette (lien, texte ou photo)</button>}
        </>
      )}
      {toutes && aimees.length === 0 && (
        <section className="g vide">
          <span className="vide-icone" aria-hidden="true"><BookOpen size={24} strokeWidth={1.8} animated={false} /></span>
          <h2>Le livre est vide</h2>
          <p>Ajoute une recette ci-dessus, ou touche le pouce en haut après un repas dans la semaine : le plat se range ici, et Echo sait que vous l'aimez.</p>
        </section>
      )}
      {aimees.length > 0 && (
        <ul className="g liste-stock">
          {aimees.map((r) => (
            <li key={r.cle} className={ouvert === r.cle ? "ouvert" : ""}>
              <button type="button" className="stock-ligne" aria-expanded={ouvert === r.cle} onClick={() => setOuvert(ouvert === r.cle ? null : r.cle)}>
                <b>{r.plat}</b>
                {r.congele && <Snowflake size={16} strokeWidth={2.2} role="img" aria-label="Se congèle" animated={false} />}
                {r.fois > 1 && <span className="compte">×{r.fois}</span>}
              </button>
              {ouvert === r.cle && (
                <div className="stock-plus">
                  {sous(r) && <p className="aide-champ">{sous(r).charAt(0).toUpperCase() + sous(r).slice(1)}.</p>}
                  {r.ingredients && <p className="aide-champ">{r.portions ? `Pour ${r.portions} : ` : ""}{r.ingredients.map((i) => (i.qte ? `${i.nom} (${i.qte})` : i.nom)).join(", ")}</p>}
                  {r.etapes && <ol className="recette-lue">{r.etapes.map((x, k) => <li key={k}>{x}</li>)}</ol>}
                  {r.lien && <a className="bouton-texte" href={r.lien} target="_blank" rel="noopener noreferrer">Ouvrir la recette ({new URL(r.lien).hostname.replace(/^www\./, "")})</a>}
                  <div className="rangee">
                    {(r.etapes?.length ?? 0) > 0 && <button type="button" className="bouton petit" onClick={() => { setCuisine(r.cle); enHaut(); }}>Cuisiner</button>}
                    <button type="button" className={`bouton petit${r.etapes?.length ? " second" : ""}`} onClick={() => { setOuvert(null); prevoirRecette(r, now); }}>Prévoir</button>
                    <button type="button" className="bouton-texte danger" onClick={() => { setOuvert(null); oublierRecette(r.cle); }}>Retirer du livre</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {refusees.length > 0 && (
        <>
          <span className="lab magasin-lab">Echo ne propose plus</span>
          <ul className="g liste-stock">
            {refusees.map((r) => (
              <li key={r.cle}><div className="stock-ligne"><b>{r.plat}</b><button type="button" className="bouton-texte" onClick={() => oublierRecette(r.cle)}>Remettre</button></div></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
