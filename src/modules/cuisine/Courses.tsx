import { Mic, Plus, ShoppingBasket, ShoppingCart, X } from "pulsoicon-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEnteteModule } from "../../lib/duo";
import { toast } from "sonner";
import { initialeDe, poserReglage, useReglage } from "../../data/hooks";
import { Coche } from "../../components/Coche";
import { trembler, vibrer } from "../../lib/gestes";
import { usePorter } from "../../lib/porter";
import type { Noms } from "../../lib/types";
import { ecouterVoix, voixPossible } from "../../lib/voix";
import type { ContexteModule } from "../contrat";
import { ajouterArticles, ajouterBasiques, changerArticle, cocherArticle, rangerArticle, rangerFaits, retirerArticle } from "./actions";
import { MAX_BASIQUES, RAYONS, cleDe, lireArticles, listeEnTexte, nettoyerBasiques, parRayon, type Article, type LectureTicket, type Rayon } from "./donnees";
import { PhotoTicket } from "./Ticket";


// Qui a ajouté l'article : l'initiale de la personne, ou E quand Echo a remis un achat habituel.
export function Auteur({ a, noms }: { a: Article; noms: Noms }) {
  const qui = a.fait && a.faitPar ? a.faitPar : a.par; // une personne, ou « echo »
  const nom = qui === "echo" ? "Echo, achat habituel" : noms[qui];
  return <i className={`av ${qui}`} role="img" aria-label={`${a.fait && a.faitPar ? "Coché" : "Ajouté"} par ${nom}`}>{qui === "echo" ? "E" : initialeDe(noms, qui)}</i>;
}

interface Props extends ContexteModule { courses: Article[] | undefined; onMagasin: () => void; onTicket: (lu: LectureTicket) => void; onTicketFinal: (lu: LectureTicket) => void }

// Les courses : un champ pour écrire, puis une seule liste qui défile, rangée par rayon. Un rayon terminé sort de la liste.
// Les pastilles en haut sautent au rayon (pratique au magasin, sans faire glisser des cartes).
export function Courses({ noms, courses, onMagasin, onTicket, onTicketFinal }: Props) {
  const [texte, setTexte] = useState("");
  const [ecoute, setEcoute] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [voirPris, setVoirPris] = useState(false);
  const arret = useRef<(() => void) | null>(null);
  const boite = useRef<HTMLFormElement>(null);
  const entete = useEnteteModule();
  useEffect(() => () => arret.current?.(), []);

  // V2 (CU9) : garder le doigt sur un article, puis le glisser sur un autre rayon. Echo le retient pour vous deux (les habitudes se partagent).
  const { porte, fantome } = usePorter((id, vers) => {
    const a = courses?.find((x) => x.id === id);
    if (!a || a.rayon === vers) return;
    const avant = a.rayon, nom = RAYONS.find((r) => r.id === vers)?.nom ?? vers;
    void rangerArticle(a, vers as Rayon).then(() => toast(`${a.nom} : rangé dans ${nom}. Echo s'en souviendra pour vous deux.`, { action: { label: "Annuler", onClick: () => void rangerArticle({ ...a, rayon: vers as Rayon }, avant) } }));
  }, "rayon");
  const groupes = parRayon(courses ?? []);
  const ouverts = groupes.filter((g) => g.reste > 0);
  const pris = groupes.filter((g) => g.reste === 0).flatMap((g) => g.articles);
  const reste = ouverts.reduce((n, g) => n + g.reste, 0);

  const envoyer = () => {
    const lus = lireArticles(texte);
    if (!lus.length) { trembler(boite.current); return; }
    const garde = texte;
    setTexte("");
    ajouterArticles(lus).catch(() => { setTexte(garde); trembler(boite.current); toast("Pas enregistré. Libère un peu de place sur le téléphone, puis réessaie. Ta phrase est gardée."); });
  };
  const dicter = () => {
    if (ecoute) { arret.current?.(); return; }
    vibrer(12); setEcoute(true);
    arret.current = ecouterVoix({ onTexte: setTexte, onErreur: (m) => toast(m, { duration: 6000 }), onFin: () => { arret.current = null; setEcoute(false); } }).arreter;
  };
  const copier = () => navigator.clipboard.writeText(listeEnTexte(courses ?? [])).then(
    () => toast("Liste copiée. Colle-la où tu veux."),
    () => toast("Je n'ai pas pu copier la liste. Réessaie en touchant « Copier la liste »."),
  );
  const allerA = (rayon: string) => {
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("rayon-" + rayon)?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
  };

  return (
    <>
      {entete && reste > 0 && createPortal(
        <button type="button" className="pilule-entete" onClick={onMagasin}><ShoppingCart size={17} strokeWidth={2} />Au magasin</button>, entete)}

      <div className="volet v-g">
      <form className="g ajout-courses" ref={boite} autoComplete="off" onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
        <label className="vh" htmlFor="ajout-courses">Ajouter des articles</label>
        <input id="ajout-courses" enterKeyHint="done" placeholder={ecoute ? "Je t'écoute…" : "Ajouter : « 2 citrons, du lait »"} value={texte} onChange={(e) => setTexte(e.target.value)} />
        {voixPossible() && <button type="button" className={`rond-champ${ecoute ? " ecoute" : ""}`} aria-label={ecoute ? "Arrêter la dictée" : "Dicter"} aria-pressed={ecoute} onClick={dicter}><Mic size={19} strokeWidth={2} play={ecoute} /></button>}
        {texte.trim() && <button type="submit" className="rond-champ plein" aria-label="Ajouter à la liste"><Plus size={20} strokeWidth={2.4} /></button>}
      </form>

      {courses !== undefined && !groupes.length && (
        <section className="g vide">
          <span className="vide-icone" aria-hidden="true"><ShoppingBasket size={24} strokeWidth={1.8} animated={false} /></span>
          <h2>La liste est vide</h2>
          <p>Écris ce qu'il manque, à plusieurs d'un coup. Echo range chaque article dans son rayon.</p>
        </section>
      )}
      {courses !== undefined && ouverts.length > 1 && (
        <nav className="rayons" aria-label="Aller au rayon">
          {ouverts.map((g) => <button key={g.rayon} type="button" className="ray" onClick={() => allerA(g.rayon)}>{g.nom} <b>{g.reste}</b></button>)}
        </nav>
      )}
      </div>
      <div className="volet v-d">
      {courses === undefined ? null : !groupes.length ? <Basiques /> : (
        <>
          {ouverts.length > 0 ? (
            <>
              {/* V2 (UN4) : une seule liste, avec le nom du rayon en titre, au lieu d'une carte par rayon. */}
              {fantome}
              <section className="g liste-courses">
                {ouverts.map((g) => (
                  <div key={g.rayon} id={"rayon-" + g.rayon} className="rayon-groupe" data-rayon={g.rayon} role="group" aria-label={`${g.nom}, reste ${g.reste}`}>
                    <h2 className="rayon-titre">{g.nom}<span>reste {g.reste}</span></h2>
                    <ul>
                      {g.articles.map((a) => <LigneArticle key={a.id} a={a} noms={noms} ouvert={ouvert === a.id} onOuvrir={() => setOuvert(ouvert === a.id ? null : a.id)} porte={a.fait ? undefined : porte(a.id, a.nom, a.rayon)} />)}
                    </ul>
                  </div>
                ))}
              </section>
              {ouverts.length > 1 && <p className="aide-champ">Garde le doigt sur un article pour le glisser dans un autre rayon.</p>}
              <div className="rangee centre">
                <PhotoTicket onLu={onTicket} discret />
                {/* Pour une commande en ligne ou un message : la liste, rayon par rayon (V2, CU3). */}
                <button type="button" className="bouton-texte" onClick={copier}>Copier la liste</button>
              </div>
            </>
          ) : (
            <section className="g vide">
              <svg className="sceau" width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true"><circle cx="28" cy="28" r="24" pathLength={1} /><path d="M18 28.5l7 7 13-14" pathLength={1} /></svg>
              <h2>Tout est pris</h2>
              <p>Range les courses : Echo retient ce que vous achetez pour le remettre tout seul la prochaine fois.</p>
              {/* Le ticket là où les courses finissent (audit du 28/12) : sans passer par le Stock. */}
              <PhotoTicket onLu={onTicketFinal} />
              <div className="rangee centre"><button type="button" className="bouton second" onClick={() => rangerFaits(true)}>Courses finies</button></div>
            </section>
          )}

          {pris.length > 0 && ouverts.length > 0 && (
            <section className="g deja-pris">
              <button type="button" className="deja-tete" aria-expanded={voirPris} onClick={() => setVoirPris(!voirPris)}>
                <span className="case cochee" aria-hidden="true"><Coche /></span>
                <b>Déjà pris</b><span>{pris.length} article{pris.length > 1 ? "s" : ""}</span>
              </button>
              {voirPris && <ul>{pris.map((a) => <LigneArticle key={a.id} a={a} noms={noms} ouvert={false} onOuvrir={() => {}} />)}</ul>}
            </section>
          )}
        </>
      )}
      </div>
    </>
  );
}

// « Vos basiques », quand la liste est vide : on coche ce qu'il faut, un bouton les met dans la liste.
// Ils comptent tout de suite comme achats habituels. « Modifier » change la liste proposée (gardée sur ce téléphone).
function Basiques() {
  const liste = nettoyerBasiques(useReglage<unknown>("cuisineBasiques", null));
  const [choisis, setChoisis] = useState<string[]>([]);
  const [modifier, setModifier] = useState(false);
  const [nouveau, setNouveau] = useState("");
  const champ = useRef<HTMLFormElement>(null);
  const coches = liste.filter((n) => choisis.includes(n));
  const basculer = (nom: string) => { vibrer(4); setChoisis((c) => (c.includes(nom) ? c.filter((x) => x !== nom) : [...c, nom])); };
  const retirer = (nom: string) => {
    poserReglage("cuisineBasiques", liste.filter((x) => x !== nom));
    toast(`${nom} n'est plus dans vos basiques`, { action: { label: "Annuler", onClick: () => poserReglage("cuisineBasiques", liste) } });
  };
  const ajouter = () => {
    const suite = nettoyerBasiques([...liste, nouveau]);
    if (!cleDe(nouveau) || suite.length === liste.length) { trembler(champ.current); return; }
    poserReglage("cuisineBasiques", suite);
    setChoisis((c) => [...c, suite[suite.length - 1]]);
    setNouveau("");
  };
  const envoyer = () => { ajouterBasiques(coches).catch(() => toast("Pas enregistré. Libère un peu de place sur le téléphone, puis réessaie.")); };
  return (
    <section className="g basiques">
      <header><h2>Vos basiques</h2><button type="button" className="bouton-texte" aria-pressed={modifier} onClick={() => setModifier(!modifier)}>{modifier ? "Terminé" : "Modifier"}</button></header>
      <p>{modifier ? "Touche un basique pour le retirer de cette liste, ou ajoutes-en un." : "Coche ce qu'il vous faut cette semaine. Echo les remettra ensuite tout seul, une semaine après l'achat."}</p>
      <div className="puces" role="group" aria-label="Vos basiques">
        {liste.map((nom) => modifier
          ? <button key={nom} type="button" className="puce retirable" aria-label={`Retirer ${nom} des basiques`} onClick={() => retirer(nom)}>{nom}<X size={14} strokeWidth={2.4} animated={false} aria-hidden="true" /></button>
          : <button key={nom} type="button" className="puce" aria-pressed={choisis.includes(nom)} onClick={() => basculer(nom)}>{nom}</button>)}
      </div>
      {modifier ? (liste.length < MAX_BASIQUES && (
        <form className="basiques-ajout" ref={champ} autoComplete="off" onSubmit={(e) => { e.preventDefault(); ajouter(); }}>
          <label className="vh" htmlFor="basique-nouveau">Ajouter un basique</label>
          <input id="basique-nouveau" className="saisie" enterKeyHint="done" maxLength={40} placeholder="Ajouter un basique" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
          <button type="submit" className="bouton-texte" disabled={!nouveau.trim()}>Ajouter</button>
        </form>
      )) : (
        <div className="rangee centre"><button type="button" className="bouton" disabled={!coches.length} onClick={envoyer}>{coches.length ? `Ajouter ${coches.length} à la liste` : "Ajouter à la liste"}</button></div>
      )}
    </section>
  );
}

// Une ligne : la case coche, le nom ouvre les détails (quantité, rayon, retirer).
function LigneArticle({ a, noms, ouvert, onOuvrir, porte }: { a: Article; noms: Noms; ouvert: boolean; onOuvrir: () => void; porte?: object }) {
  return (
    <li className={`art${a.fait ? " fait" : ""}`} {...porte}>
      <div className="art-ligne">
        <button type="button" className={`case${a.fait ? " cochee" : ""}`} role="checkbox" aria-checked={!!a.fait} aria-label={a.nom} onClick={() => { vibrer(); cocherArticle(a.id); }}>{a.fait && <Coche />}</button>
        <button type="button" className="art-nom" aria-expanded={ouvert} disabled={!!a.fait} onClick={onOuvrir}>{a.nom}</button>
        {a.qte && <span className="qte">{a.qte}</span>}
        <Auteur a={a} noms={noms} />
      </div>
      {ouvert && !a.fait && (
        <div className="art-plus">
          <label><span>Quantité</span><input className="saisie" defaultValue={a.qte} placeholder="2, 500 g, 1 botte…" maxLength={20} onBlur={(e) => { if (e.target.value.trim() !== a.qte) changerArticle(a.id, { qte: e.target.value.trim() }); }} /></label>
          <label><span>Rayon</span>
            <select className="saisie" value={a.rayon} onChange={(e) => rangerArticle(a, e.target.value as Rayon)}>{RAYONS.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}</select>
          </label>
          <button type="button" className="bouton-texte danger" onClick={() => retirerArticle(a)}>Retirer</button>
        </div>
      )}
    </li>
  );
}
