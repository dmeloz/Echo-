import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight, House, ScanBarcode, Minus, Package, Plus, Refrigerator, Snowflake } from "pulsoicon-react";
import { useEffect, useState } from "react";
import { db } from "../../data/db";
import { auJour, libelleJour } from "../../lib/dates";
import type { ContexteModule } from "../contrat";
import { vibrer } from "../../lib/gestes";
import { ajouterProduit, compterProduit, noterReste, retirerProduit, suivreNouveau, suivreProduit } from "./actions";
import { LIEUX, RESTES, SUIVIS_PROPOSES, cleDe, montant, type LectureTicket, type Lieu, type Produit, type Reste } from "./donnees";
import { PhotoTicket } from "./Ticket";

const ICONES: Record<Lieu, typeof House> = { frigo: Refrigerator, congelateur: Snowflake, placard: Package, maison: House };

// La petite jauge d'un produit : trois traits, pleins selon ce qu'il reste.
function Jauge({ reste }: { reste?: Reste }) {
  const n = reste === "peu" ? 1 : reste === "moitie" ? 2 : 3;
  return <i className={`jauge n${n}`} role="img" aria-label={reste === "peu" ? "Presque fini" : reste === "moitie" ? "À moitié" : "Plein"}><i /><i /><i /></i>;
}

// Le stock : ce qu'il faut manger vite, puis quatre endroits. On le remplit avec la photo du ticket de caisse, ou à la main.
// (Le code-barres arrive plus tard.)
export function Stock({ now, lieu, setLieu, onTicket, onScanner }: ContexteModule & { lieu: Lieu | null; setLieu: (l: Lieu | null) => void; onTicket: (lu: LectureTicket) => void; onScanner: () => void }) {
  const lus = useLiveQuery(() => db.cuisine_stock.toArray(), []); // undefined tant que la base n'a pas répondu
  const produits: Produit[] = lus ?? [];
  const dernier = useLiveQuery(async () => (await db.cuisine_tickets.toArray()).sort((a, b) => b.cree - a.cree)[0], [], undefined);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const today = auJour(0, now), limite = auJour(3, now);
  const vite = produits.filter((p) => p.avant && p.avant <= limite).sort((a, b) => a.avant!.localeCompare(b.avant!));
  const suivis = produits.filter((p) => p.suivi).sort((a, b) => Number(!!b.vide) - Number(!!a.vide) || a.nom.localeCompare(b.nom));
  const proposes = SUIVIS_PROPOSES.filter((s) => !suivis.some((p) => cleDe(p.nom) === cleDe(s.nom)));
  const quand = (p: Produit) => (p.avant! < today ? "dépassé" : libelleJour(p.avant!, now).toLowerCase());
  // Une boîte du batch dit pour quel repas elle est là (ce n'est pas une date limite).
  const pour = (p: Produit) => (p.repas! < today ? "reste d'hier" : p.repas === today ? "pour ce soir" : `pour ${new Date(p.repas + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" })}`);
  useEffect(() => {
    if (!lieu) return;
    const retour = () => setLieu(null);
    addEventListener("echo-retour", retour);
    return () => removeEventListener("echo-retour", retour);
  }, [lieu, setLieu]);

  if (lieu) {
    const ici = produits.filter((p) => p.lieu === lieu).sort((a, b) => (a.repas ?? a.avant ?? "9").localeCompare(b.repas ?? b.avant ?? "9") || a.nom.localeCompare(b.nom));
    return (
      <div className="reglage-page" key={lieu}>
        <button type="button" className="retour" onClick={() => setLieu(null)}><ChevronLeft size={20} strokeWidth={2.2} />Stock</button>
        <h2 className="reglage-titre">{LIEUX.find((l) => l.id === lieu)!.nom}</h2>
        <form className="g ajout-stock" autoComplete="off" onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget, nom = f.elements.namedItem("nom") as HTMLInputElement, avant = f.elements.namedItem("avant") as HTMLInputElement;
          if (!nom.value.trim()) return;
          ajouterProduit(nom.value, lieu, avant.value); f.reset(); nom.focus();
        }}>
          <label className="vh" htmlFor="stock-nom">Produit</label>
          <input id="stock-nom" name="nom" className="saisie" placeholder="Ajouter : « 6 crèmes », « beurre »" maxLength={60} enterKeyHint="done" />
          <label className="puce">À manger avant <input type="date" name="avant" min={today} /></label>
          <button type="submit" className="rond-champ plein" aria-label="Ajouter au stock"><Plus size={20} strokeWidth={2.4} /></button>
        </form>
        {ici.length > 0 ? (
          <ul className="g liste-stock">
            {ici.map((p) => (
              <li key={p.id} className={ouvert === p.id ? "ouvert" : ""}>
                <button type="button" className="stock-ligne" aria-expanded={ouvert === p.id} onClick={() => setOuvert(ouvert === p.id ? null : p.id)}>
                  <b>{p.nom}{p.qte && <i> {p.qte}</i>}</b>
                  {p.repas ? <span>{pour(p)}</span> : p.avant && <span className={p.avant <= limite ? "vite" : ""}>{quand(p)}</span>}
                  {p.vide ? <span className="a-racheter">à racheter</span> : p.nb ? <span className={`compte${p.nb === 1 ? " dernier" : ""}`} aria-label={`Il en reste ${p.nb}`}>×{p.nb}</span> : <Jauge reste={p.reste} />}
                </button>
                {ouvert === p.id && (
                  <div className="stock-plus">
                    {p.vide ? (
                      <div className="stock-restes"><button type="button" className="puce" onClick={() => { vibrer(); setOuvert(null); noterReste(p.id, "plein"); }}>Racheté</button></div>
                    ) : <span className="lab">Il en reste</span>}
                    {p.vide ? null : p.nb ? (
                      <div className="stock-restes" role="group" aria-label={`Ce qu'il reste de ${p.nom}`}>
                        <div className="compteur">
                          <button type="button" aria-label="Un de moins" onClick={() => { vibrer(); if (p.nb === 1) setOuvert(null); compterProduit(p.id, -1); }}><Minus size={18} strokeWidth={2.4} /></button>
                          <output aria-live="polite">{p.nb}</output>
                          <button type="button" aria-label="Un de plus" onClick={() => { vibrer(); compterProduit(p.id, 1); }}><Plus size={18} strokeWidth={2.4} /></button>
                        </div>
                        <button type="button" className="puce" onClick={() => { vibrer(12); setOuvert(null); noterReste(p.id, "fini"); }}>Fini</button>
                      </div>
                    ) : (
                      <div className="stock-restes" role="group" aria-label={`Ce qu'il reste de ${p.nom}`}>
                        {!p.repas && RESTES.map((r) => <button key={r.id} type="button" className="puce" aria-pressed={(p.reste ?? "plein") === r.id} onClick={() => { vibrer(); noterReste(p.id, r.id); }}>{r.nom}</button>)}
                        <button type="button" className="puce" onClick={() => { vibrer(12); setOuvert(null); noterReste(p.id, "fini"); }}>Fini</button>
                      </div>
                    )}
                    <p className="aide-champ">{p.repas ? "Une boîte du batch : elle sort du stock toute seule après son repas." : p.vide ? "Il est dans les courses. Coché aux courses, Echo propose de le remettre ici." : p.suivi ? "Toujours à la maison : fini, il reste ici à racheter, et Echo le remet dans les courses." : p.nb ? "Au dernier, Echo le remet dans les courses." : "Presque fini ou fini : Echo le remet dans les courses."}</p>
                    {!p.nb && !p.repas && !p.vide && <button type="button" className="bouton-texte" onClick={() => compterProduit(p.id, 1)}>J'en ai plusieurs</button>}
                    {!p.repas && <button type="button" className="bouton-texte" onClick={() => suivreProduit(p.id, !p.suivi)}>{p.suivi ? "Ne plus le suivre" : "Toujours à la maison"}</button>}
                    {!p.repas && <button type="button" className="bouton-texte danger" onClick={() => { setOuvert(null); retirerProduit(p.id); }}>Retirer sans racheter</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="note-donnees">Rien ici pour l'instant.</p>}
      </div>
    );
  }

  return (
    <>
      <div className="volet v-g">
      <PhotoTicket onLu={onTicket} />
      <button type="button" className="g ligne-lien" onClick={onScanner}>
        <span className="tuile-icone" aria-hidden="true"><ScanBarcode size={18} strokeWidth={1.8} animated={false} /></span>
        <span><b>Scanner un code-barres</b><span>Pour ajouter un produit sans ticket</span></span>
        <ChevronRight size={18} strokeWidth={2.2} className="signe" animated={false} />
      </button>
      {vite.length > 0 && (
        <section className="g manger-vite">
          <span className="lab">À manger vite</span>
          <ul>{vite.map((p) => <li key={p.id}><b>{p.nom}</b><span className={p.avant! <= today ? "retard" : ""}>{quand(p)}</span></li>)}</ul>
        </section>
      )}
      {/* Toujours à la maison (V2, CU5) : une courte liste suivie en paquets, pas en grammes. */}
      {lus !== undefined && (
        <section className="g suivis" aria-labelledby="lab-suivis">
          <span className="lab" id="lab-suivis">Toujours à la maison</span>
          {suivis.length ? (
            <ul>
              {suivis.map((p) => (
                <li key={p.id}>
                  <b>{p.nom}</b>
                  <span className={p.vide ? "a-racheter" : ""}>{p.vide ? "à racheter" : p.reste === "peu" ? "presque fini" : p.reste === "moitie" ? "à moitié" : "à la maison"}</span>
                  <button type="button" className="puce" aria-label={p.vide ? `${p.nom} : racheté` : `${p.nom} : fini`} onClick={() => { vibrer(p.vide ? 8 : 12); noterReste(p.id, p.vide ? "plein" : "fini"); }}>{p.vide ? "Racheté" : "Fini"}</button>
                </li>
              ))}
            </ul>
          ) : <p className="aide-champ">Ce qui ne doit jamais manquer, suivi en paquets : « Fini » le remet aux courses, et cocher aux courses propose de le remettre ici.</p>}
          {proposes.length > 0 && (
            <div className="puces" role="group" aria-label="Suivre aussi">
              {proposes.map((s) => <button key={s.nom} type="button" className="puce" onClick={() => suivreNouveau(s.nom, s.lieu)}>+ {s.nom}</button>)}
            </div>
          )}
        </section>
      )}
      </div>
      <div className="volet v-d">
      {/* V2 (UN4) : un stock tout vide a un seul état vide, pas quatre tuiles « Vide ». Les lieux restent là pour ajouter à la main. */}
      {lus === undefined ? null : !produits.length ? (
        <section className="g vide">
          <span className="vide-icone" aria-hidden="true"><Refrigerator size={24} strokeWidth={1.8} animated={false} /></span>
          <h2>Le stock est vide</h2>
          <p>Pas besoin de tout noter : la photo du prochain ticket le remplit. Pour suivre un produit à la main, choisis où il est rangé.</p>
          <div className="puces centre" role="group" aria-label="Ajouter dans">
            {LIEUX.map(({ id, nom }) => <button key={id} type="button" className="puce" onClick={() => setLieu(id)}>{nom}</button>)}
          </div>
        </section>
      ) : <div className="lieux">
        {LIEUX.map(({ id, nom }) => {
          const Icone = ICONES[id], n = produits.filter((p) => p.lieu === id).length;
          return (
            <button key={id} type="button" className="tuile" onClick={() => setLieu(id)}>
              <span className="tuile-icone" aria-hidden="true"><Icone size={18} strokeWidth={1.8} animated={false} /></span>
              <b>{nom}</b><span>{n ? `${n} produit${n > 1 ? "s" : ""}` : "Vide"}</span>
            </button>
          );
        })}
      </div>}
      {(dernier || produits.length > 0) && <p className="note-donnees">{dernier ? `Dernier ticket : ${[dernier.magasin, libelleJour(dernier.date, now).toLowerCase(), dernier.total ? montant(dernier.total, dernier.monnaie) : ""].filter(Boolean).join(", ")}.` : "Pas besoin de tout noter : la photo du ticket remplit le stock, et tu peux ajouter à la main ce que tu veux suivre."}</p>}
      </div>
    </>
  );
}
