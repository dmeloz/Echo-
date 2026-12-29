import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight, Clock, House, ScanBarcode, Minus, Package, Plus, Refrigerator, Snowflake } from "pulsoicon-react";
import { useEffect, useState } from "react";
import { Drawer } from "vaul";
import { db } from "../../data/db";
import { auJour, libelleJour } from "../../lib/dates";
import type { ContexteModule } from "../contrat";
import { useSensFeuille } from "../../lib/largeur";
import { focusFeuille } from "../../lib/focusFeuille";
import { vibrer } from "../../lib/gestes";
import { ajouterProduit, compterProduit, mangerProduit, noterReste, retirerProduit } from "./actions";
import { LIEUX, RESTES, montant, type LectureTicket, type Lieu, type Produit, type Reste } from "./donnees";
import { PhotoTicket } from "./Ticket";

const ICONES: Record<Lieu, typeof House> = { frigo: Refrigerator, congelateur: Snowflake, placard: Package, maison: House };

// La petite jauge d'un produit : trois traits, pleins selon ce qu'il reste.
function Jauge({ reste }: { reste?: Reste }) {
  const n = reste === "peu" ? 1 : reste === "moitie" ? 2 : 3;
  return <i className={`jauge n${n}`} role="img" aria-label={reste === "peu" ? "Presque fini" : reste === "moitie" ? "À moitié" : "Plein"}><i /><i /><i /></i>;
}

// Le stock : ce qu'il faut manger vite, puis quatre endroits. On le remplit avec la photo du ticket de caisse, ou à la main.
export function Stock({ now, lieu, setLieu, onTicket, onScanner }: ContexteModule & { lieu: Lieu | null; setLieu: (l: Lieu | null) => void; onTicket: (lu: LectureTicket) => void; onScanner: () => void }) {
  const lus = useLiveQuery(() => db.cuisine_stock.toArray(), []); // undefined tant que la base n'a pas répondu
  const produits: Produit[] = lus ?? [];
  const dernier = useLiveQuery(async () => (await db.cuisine_tickets.toArray()).sort((a, b) => b.cree - a.cree)[0], [], undefined);
  const [voirVite, setVoirVite] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const today = auJour(0, now), limite = auJour(3, now);
  const vite = produits.filter((p) => p.avant && p.avant <= limite).sort((a, b) => a.avant!.localeCompare(b.avant!));
  // La liste vidée ferme la fenêtre pour de bon : « Annuler » ne la rouvre pas.
  if (voirVite && lus && !vite.length) setVoirVite(false);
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
                    <p className="aide-champ">{p.repas ? "Une boîte du batch : elle sort du stock toute seule après son repas." : p.vide ? "Il est dans les courses. Coché aux courses, Echo propose de le remettre ici." : p.nb ? "Au dernier, Echo le remet dans les courses." : "Presque fini ou fini : Echo le remet dans les courses."}</p>
                    {!p.nb && !p.repas && !p.vide && <button type="button" className="bouton-texte" onClick={() => compterProduit(p.id, 1)}>J'en ai plusieurs</button>}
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
      {/* D'abord les quatre endroits (Dany, 28/12) : un toucher, et on voit ce qu'il y a dedans. */}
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
              <span className="tuile-icone" aria-hidden="true"><Icone size={20} strokeWidth={1.8} animated={false} /></span>
              <b>{id === "maison" ? "Ménage" : nom}</b><span>{n ? `${n} produit${n > 1 ? "s" : ""}` : "Vide"}</span>
            </button>
          );
        })}
      </div>}
      </div>
      <div className="volet v-d">
      {vite.length > 0 && (
        <button type="button" className="ligne-vite" aria-haspopup="dialog" onClick={() => setVoirVite(true)}>
          <Clock size={18} strokeWidth={2} animated={false} aria-hidden="true" />
          <b>À manger vite</b><span>{vite.length}</span>
          <ChevronRight size={18} strokeWidth={2.2} animated={false} aria-hidden="true" />
        </button>
      )}
      {/* Ajouter au stock : deux petits boutons, sous ce qu'il y a déjà. */}
      <div className="ajouts-stock" role="group" aria-label="Ajouter au stock">
        <PhotoTicket onLu={onTicket} forme="petit" />
        <button type="button" className="puce" onClick={onScanner}><ScanBarcode size={18} strokeWidth={1.9} animated={false} />Code-barres</button>
      </div>
      {dernier && <p className="note-donnees">{`Dernier ticket : ${[dernier.magasin, libelleJour(dernier.date, now).toLowerCase(), dernier.total ? montant(dernier.total, dernier.monnaie) : ""].filter(Boolean).join(", ")}.`}</p>}
      </div>
      {voirVite && vite.length > 0 && <FeuilleVite produits={vite} quand={quand} today={today} onFermer={() => setVoirVite(false)} />}
    </>
  );
}

// La petite fenêtre « À manger vite » : la liste, et « Mangé » retire une unité (ou le produit) sans rien ajouter aux courses.
// Elle se ferme ensuite : le message « Annuler » passe sous une feuille ouverte, et ne se toucherait pas.
function FeuilleVite({ produits, quand, today, onFermer }: { produits: Produit[]; quand: (p: Produit) => string; today: string; onFermer: () => void }) {
  const sens = useSensFeuille();
  return (
    <Drawer.Root open onOpenChange={(o) => { if (!o) onFermer(); }} direction={sens}>
      <Drawer.Portal>
        <Drawer.Overlay className="feuille-fond" />
        <Drawer.Content className="feuille" aria-describedby={undefined} {...focusFeuille}>
          <div className="feuille-defile">
            <div className="poignee" aria-hidden="true" />
            <Drawer.Title asChild><h2 className="titre-vite">À manger vite</h2></Drawer.Title>
            <ul className="manger-vite">
              {produits.map((p) => (
                <li key={p.id}>
                  <b>{p.nom}{(p.nb ?? 1) > 1 && <i> ×{p.nb}</i>}</b><span className={p.avant! <= today ? "retard" : ""}>{quand(p)}</span>
                  <button type="button" className="puce" aria-label={`${p.nom} : mangé`} onClick={() => { vibrer(12); onFermer(); mangerProduit(p.id); }}>Mangé</button>
                </li>
              ))}
            </ul>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
