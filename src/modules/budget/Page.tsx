import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight, FileUp, Plus, QrCode, Users } from "pulsoicon-react";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DansLaBarre } from "../../components/DansLaBarre";
import { useEnteteModule } from "../../lib/duo";
import { db } from "../../data/db";
import { lirePostes } from "./calendrier";
import { poserReglage, useReglage } from "../../data/hooks";
import { auJour, plusJours } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import { autre, type Noms, type Personne } from "../../lib/types";
import type { ContexteModule } from "../contrat";
import { PhotoPourEcho } from "../../components/PhotoPourEcho";
import { PastilleEtat } from "../../components/Etat";
import { Pastilles } from "../../components/Pastille";
import { etatEcheance, etatEnveloppe, joursEntre } from "../../lib/etat";
import { changerCompteAPayer, changerValeur, choisirFin, cocherCharge, commencer, payer, rembourser, retirerFacture, voirPoint } from "./actions";
import { ScanFacture } from "./ScanFacture";
import { Releve } from "./Releve";
import { FeuilleCategories, FeuilleChanger, FeuilleDebut, FeuilleDepense, FeuillePoste, FeuilleSolde, FeuilleTreizieme, type Nouveau } from "./Feuilles";
import { FIN_LSV, aUnCanal, nomCanal, parCanal,
  PART_PLAISIR, questionsDuPoint, type Pour, aRemplir, chfRond, parJour, resteDuMois, autresAVenir, clotureAnnee, debutAccepte, debutDuMois, estTreizieme, avances, avancee, avecTickets, bilan, bornes, chf, debutBudget, duA, estTicket, dernierSolde, duMois, enveloppes, jourLong, moisDe, nomMois, parMois, periode, plusMoisB, pointDuMois, resteAPayer, chargesFixes, chercher, frequentes, OUVRIR_DEPENSE, type Payeur, finsAChoisir, soldeEstime, estPayee, toutesCategories, tropVite, enveloppesTropPetites, valeurDe, vivants,
  type APayer, type Avenir, type Bilan, type Categorie, type CompteSolde, type Depense, type Enveloppe, type Poste, type Solde,
} from "./donnees";

type Partie = "mois" | "charges" | "comptes";
const PARTIES: Partie[] = ["mois", "charges", "comptes"];
const NOM_PARTIE: Record<Partie, string> = { mois: "Mois", charges: "Charges", comptes: "Comptes" };
const NOM_COMPTE: Record<string, string> = { commun: "compte commun", facture: "compte facture" };
// Un grand chiffre est en francs ronds (les centimes sont dans le détail) ; les autres restent exacts.
// exact : ce qu'on va virer pour de vrai (Entre nous) garde ses centimes, même en grand.
// Un petit négatif qu'on arrondirait à « 0 » garde ses centimes : un dépassement de 40 centimes se voit, en rouge.
const Chf = ({ c, grand, exact }: { c: number; grand?: boolean; exact?: boolean }) => {
  const rond = grand && !exact && !(c < 0 && c > -50), texte = rond ? chfRond(c) : chf(c);
  return <span className={`budget-chiffre${grand ? " grand" : ""}${texte.startsWith("−") ? " negatif" : ""}`}>{texte}</span>;
};
// Une entrée d'un seul mois (13e salaire) : elle commence et s'arrête ce mois-là.
const unSeulMois = (p: Poste, mois: string) => p.fin === plusMoisB(mois, 1) && p.valeurs.every((v) => v.des === mois);
// La coche qui se dessine (gardée à la main, comme dans Cuisine : les modules ne s'importent pas entre eux).
const Coche = () => <svg className="coche-trait" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>;
// La largeur d'une part dans une barre à 100 % : une part vide n'est pas dessinée, une toute petite garde de quoi se voir.
const largeur = (pct: number) => (pct <= 0 ? 0 : Math.max(4, pct));
const part = (a: number, total: number) => (total > 0 ? Math.min(100, Math.max(0, Math.round((a / total) * 100))) : 0);

interface Vue { postes: Poste[]; b: Bilan; mois: string; noms: Noms; proprio: Personne; ouvrir: (id: string) => void }
// La feuille d'une dépense : nouvelle (avec sa catégorie de départ) ou déjà notée.
export type FeuilleDep = { depense?: Depense; cat?: string };

// Une dépense dans une liste : la toucher ouvre sa feuille (modifier, changer qui a payé, retirer).
function LigneDepense({ d, cats, noms, proprio, sansCat, onOuvrir }: { d: Depense; cats: Map<string, string>; noms: Noms; proprio: Personne; sansCat?: boolean; onOuvrir: (d: Depense) => void }) {
  const qui = d.qui === "commun" ? "compte commun" : `payé par ${d.qui === proprio ? "toi" : noms[d.qui]}${d.rembourse ? ", rendu" : ""}`;
  const pour = d.pour ? `pour ${d.pour === proprio ? "toi" : noms[d.pour]}` : "";
  return (
    <li><button type="button" className="stock-ligne" onClick={() => { vibrer(4); onOuvrir(d); }}>
      <b>{d.quoi || cats.get(d.cat) || "Dépense"}<small>{[jourLong(d.jour), estTicket(d) ? "ticket de caisse" : sansCat ? "" : cats.get(d.cat) ?? d.cat, qui, pour].filter(Boolean).join(", ")}</small></b>
      <span className="compte">{chf(d.c)}</span>
    </button></li>
  );
}

// Le nom d'une enveloppe : celui de sa ligne du foyer quand elle en a une, sinon celui de la catégorie.
const nomEnveloppe = (e: Enveloppe, cats: Map<string, string>) => (e.sansBudget ? cats.get(e.cat) ?? e.nom : e.nom);

// Une enveloppe (Courses, Plaisir, Frais divers, ou une catégorie sans budget). La toucher ouvre son détail.
// rythme (V2, BU9) : la part du mois déjà passée (0 à 1), seulement pour le mois en cours. Un petit trait sur la barre dit
// où l'on devrait en être aujourd'hui pour finir pile au budget (le mois va du 25 au 24).
function CarteEnveloppe({ e, nom, enCours, restants, rythme, vite, onOuvrir }: { e: Enveloppe; nom: string; enCours: boolean; restants: number; rythme?: number; vite?: number | null; onOuvrir?: () => void }) {
  const pj = enCours ? parJour(e, restants) : null;
  const etat = e.sansBudget ? "va" : etatEnveloppe(e.depense, e.budget);
  // V2 (BU8) : au-delà du prévu, la barre continue en rayures après le repère du budget (la barre entière = ce qui est dépensé).
  const dedans = e.reste < 0 ? part(e.budget, e.depense) : part(e.depense, e.budget);
  const corps = (
    <>
      <div className="budget-tete"><b>{nom}</b>{etat !== "va" && <PastilleEtat e={etat} />}<span className={!e.sansBudget && e.reste < 0 ? "depasse" : ""}>{e.sansBudget ? <>dépensé <b>{chf(e.depense)}</b></> : e.reste < 0 ? `${chf(-e.reste)} de plus que prévu` : <>reste <b>{chf(e.reste)}</b></>}</span></div>
      {/* La barre redit le texte (dépensé sur budget) : VoiceOver lit le texte, pas la barre. */}
      {!e.sansBudget && <div className="barre" aria-hidden="true"><i style={{ width: `${dedans}%` }} />
        {e.reste < 0 && <><i className="au-dela" style={{ width: `${100 - dedans}%` }} /><span className="repere-budget" style={{ left: `${dedans}%` }} /></>}
        {enCours && e.reste >= 0 && rythme !== undefined && rythme > 0 && rythme < 1 && <span className="repere-rythme" style={{ left: `${rythme * 100}%` }} />}</div>}
      {/* Echo prévient avant le dépassement : la fin de mois prévue, si le rythme continue. */}
      {vite != null && <small className="budget-rythme">À ce rythme, environ {chf(vite)} à la fin du mois</small>}
      <small>{e.sansBudget ? "Pas de budget pour cette catégorie" : `${chf(e.depense)} sur ${chf(e.budget)}${pj !== null ? `, environ ${chf(pj)} par jour pendant ${restants} jours` : ""}`}</small>
    </>
  );
  return onOuvrir ? <button type="button" className="g budget-enveloppe" onClick={() => { vibrer(4); onOuvrir(); }}>{corps}</button> : <section className="g budget-enveloppe">{corps}</section>;
}

/* ---------- Le premier jour ---------- */

function Depart() {
  return (
    <section className="g vide">
      <h2>Votre budget à deux</h2>
      <p>Echo pose les lignes de départ : vos salaires, vos virements au compte commun, le loyer, les courses. Tu touches chaque ligne pour mettre son montant.</p>
      <button type="button" className="bouton" onClick={() => { vibrer(8); commencer(); }}>Commencer</button>
    </section>
  );
}

// Combien de jours avant la fin du mois la carte « Le salaire est arrivé ? » se montre.
const JOURS_DEMARRER = 12;

/* ---------- Mois : ce qui reste à chacun, puis le commun ---------- */

function Mois({ postes, b, mois, noms, proprio, ouvrir, depenses, categories, apayer, today, onChacun, onPartie, onPoint, onEnveloppe, onDepense, onChercher, onDebut, onCloture, onScanner, onReleve }: Vue & {
  depenses: Depense[]; categories: Categorie[]; apayer: APayer[]; today: string; onChacun: (p: Personne) => void; onPartie: (p: Partie) => void; onPoint: () => void;
  onEnveloppe: (cat: string) => void; onDepense: (f: FeuilleDep) => void; onChercher: () => void; onDebut: (mois: string) => void; onCloture: (annee: string) => void; onScanner: () => void; onReleve: () => void;
}) {
  const [facture, setFacture] = useState<string | null>(null);
  const [toutes, setToutes] = useState(false);
  const l_autre = autre(proprio);
  const envs = enveloppes(postes, depenses, mois, categories);
  const { restants, passes, total } = avancee(mois, today);
  const enCours = mois === moisDe(today);
  const rythme = total ? passes / total : undefined;
  const ds = duMois(depenses, mois);
  const vides = vivants(postes, mois).filter((p) => aRemplir(p, mois)).length;
  const dus = resteAPayer(apayer);
  const cats = new Map(toutesCategories(categories).map((c) => [c.id, c.nom]));
  // Le reste des enveloppes du mois fini attend votre choix (montré seulement sur le mois en cours).
  const aChoisir = enCours ? finsAChoisir(postes, depenses, mois, categories) : [];
  const fini = plusMoisB(mois, -1);
  // Les derniers jours du mois : le salaire arrive parfois plus tôt (avant Noël). On peut alors démarrer le mois suivant aujourd'hui.
  const suivant = plusMoisB(mois, 1);
  const demarrer = enCours && today >= plusJours(bornes(mois).au, -(JOURS_DEMARRER - 1)) && !debutDuMois(suivant).change && debutAccepte(suivant, today);
  // Janvier ouvre l'année : la clôture de l'année d'avant est à côté, s'il y a eu un budget cette année-là.
  const anneeFinie = mois.endsWith("-01") && bornes(mois).du <= today ? String(Number(mois.slice(0, 4)) - 1) : null;
  const cloture = useMemo(() => anneeFinie ? clotureAnnee(postes, depenses, anneeFinie, today, categories) : null, [anneeFinie, postes, depenses, today, categories]);
  // Le chiffre qui compte, en haut : ce qu'il reste à dépenser ce mois (mois en cours seulement).
  const resteM = enCours ? resteDuMois(postes, depenses, mois, today, categories) : null;
  // Un seul bandeau à la fois (« une seule chose forte par écran ») : les montants à remplir d'abord, sans eux rien n'est juste ;
  // puis la clôture de l'année, puis le mois suivant. Les autres attendent leur tour.
  // Un seul bandeau à la fois (V2, UN2). Ceux qui n'ont qu'un temps (la clôture en janvier, démarrer le mois en fin de mois)
  // passent avant les montants à remplir, qui attendent : sinon une ligne restée à 0 les cacherait pour de bon.
  const bandeau = cloture ? "cloture" : demarrer ? "demarrer" : vides > 0 ? "vides" : null;
  // Ce qui vient : les factures à payer, et (sur le mois en cours) les charges à l'année datées et le prochain salaire, par date.
  const autres = enCours ? autresAVenir(postes, apayer, today) : [];
  const venir: Array<{ jour: string; l: APayer; a?: undefined } | { jour: string; a: Avenir }> = [...dus.map((l) => ({ jour: l.echeance, l })), ...autres.map((a) => ({ jour: a.jour, a }))].sort((x, y) => x.jour.localeCompare(y.jour));
  const ligneFacture = (l: APayer) => (
            <li key={l.id} className={facture === l.id ? "ouvert" : ""}><div className="corvee">
              <button type="button" className="coche" aria-label={`${l.titre} : c'est payé`} onClick={() => { vibrer(12); payer(l); }} />
              <button type="button" className="stock-ligne" aria-expanded={facture === l.id} onClick={() => setFacture(facture === l.id ? null : l.id)}>
                <b>{l.titre}<small>{[l.emetteur, `pour le ${jourLong(l.echeance)}`, l.compte ? NOM_COMPTE[l.compte] ?? (l.compte === proprio ? "par toi" : `par ${noms[l.compte as Personne]}`) : ""].filter(Boolean).join(", ")}</small>
                  {etatEcheance(joursEntre(today, l.echeance)) !== "va" && <PastilleEtat e={etatEcheance(joursEntre(today, l.echeance))} />}</b>
                <span className="compte">{chf(l.c)}</span>
              </button>
            </div>
            {facture === l.id && (
              <div className="stock-plus">
                <span className="lab">Qui la paie</span>
                <div className="stock-restes" role="group" aria-label={`Qui paie ${l.titre}`}>
                  {([["commun", "Compte commun"], ["facture", "Compte facture"], [proprio, noms[proprio]], [l_autre, noms[l_autre]]] as Array<[NonNullable<APayer["compte"]>, string]>).map(([q, nom]) =>
                    <button key={q} type="button" className="puce" aria-pressed={l.compte === q} onClick={() => { vibrer(4); changerCompteAPayer(l.id, q); }}>{nom}</button>)}
                </div>
                {l.papier ? <p className="aide-champ">Cette facture vient de Maison, Papiers : son montant et sa date se changent là-bas.</p>
                  : <button type="button" className="bouton-texte gauche danger" onClick={() => { setFacture(null); void retirerFacture(l); }}>Retirer de la liste</button>}
              </div>
            )}</li>
  );
  return (
    <>
      <div className="volet v-g">
      {/* Une seule chose forte en haut du mois en cours : ce qu'il reste à dépenser, tout réuni (V2, BU3). */}
      {resteM && (
        <section className="g budget-mois-reste">
          <span className="lab">Il reste ce mois</span>
          <Chf c={resteM.reste} grand />
          <small>{resteM.reste < 0 ? `Le quotidien a coûté ${chf(-resteM.reste)} de plus que prévu` : "Pour les courses, le plaisir et le reste du quotidien"}, jusqu'au {jourLong(resteM.au)}{resteM.parJour !== null ? ` : environ ${chf(resteM.parJour)} par jour` : ""}.</small>
          {resteM.fin !== null && resteM.reste >= 0 && <small>{resteM.fin >= 0 ? `À ce rythme, il restera ${chf(resteM.fin)} à la fin du mois.` : `À ce rythme, il manquera ${chf(-resteM.fin)} à la fin du mois.`}</small>}
        </section>
      )}
      {bandeau === "cloture" && cloture && (
        <button type="button" className="budget-a-remplir" onClick={() => { vibrer(4); onCloture(cloture.annee); }}>
          <b>{mois.slice(0, 4)} commence : clôture {cloture.annee}</b><span>Ce que l'année a donné : dépensé, mis de côté, les enveloppes.</span>
        </button>
      )}
      {bandeau === "demarrer" && (
        <button type="button" className="budget-a-remplir" onClick={() => { vibrer(4); onDebut(suivant); }}>
          <b>Le salaire est arrivé ?</b><span>Démarrer {nomMois(suivant).toLowerCase()} aujourd'hui : {nomMois(mois).toLowerCase()} finira hier.</span>
        </button>
      )}
      {aChoisir.length > 0 && (
        <section className="g liste-stock budget-liste budget-fin">
          <span className="lab">{nomMois(fini)} est fini</span>
          <p className="aide-champ">Que faire de ce qui reste dans les enveloppes ? Vous choisissez pour chacune.</p>
          <ul>{aChoisir.map((x) => (
            <li key={x.cat}><div className="budget-fin-ligne">
              <b>{nomEnveloppe({ cat: x.cat, nom: x.nom, budget: 1, depense: 0, reste: 0 }, cats)}<small>{x.reste > 0 ? `reste ${chf(x.reste)}` : `${chf(-x.reste)} de plus que prévu`}</small></b>
              <div className="puces" role="group" aria-label={`Le reste de ${x.nom}`}>
                <button type="button" className="puce" onClick={() => { vibrer(6); choisirFin(x.poste, fini, "epargne", x.reste, proprio); }}>{x.reste > 0 ? "À l'épargne" : "Pris sur l'épargne"}</button>
                <button type="button" className="puce" onClick={() => { vibrer(6); choisirFin(x.poste, fini, "report", x.reste, proprio); }}>{x.reste > 0 ? "Au mois suivant" : "Repris ce mois"}</button>
              </div>
            </div></li>
          ))}</ul>
        </section>
      )}
      {bandeau === "vides" && (
        <button type="button" className="budget-a-remplir" onClick={() => onPartie("charges")}>
          <b>{vides > 1 ? `${vides} montants à remplir` : "1 montant à remplir"}</b><span>Touche les lignes à zéro pour mettre vos vrais chiffres.</span>
        </button>
      )}
      <div className="budget-duo">
        {([proprio, l_autre] as const).map((q) => (
          <button key={q} type="button" className={`g budget-reste ${q}`} onClick={() => onChacun(q)}>
            <span className="lab budget-qui"><Pastilles qui={q} noms={noms} deco />{q === proprio ? "Il te reste" : `Il reste à ${noms[q]}`}</span>
            {/* Sans salaire noté, « 0 » se lirait comme un vrai chiffre : la carte dit ce qui manque. */}
            {b.revenu[q] > 0 ? <>
              <Chf c={b.reste[q]} grand />
              <small>sur {chf(b.revenu[q])}, dont {chf(b.virement[q])} versés au commun</small>
            </> : <>
              <span className="budget-chiffre grand a-remplir">À remplir</span>
              <small>{q === proprio ? "Touche pour mettre ton salaire" : `Le salaire de ${noms[q]} n'est pas noté`}</small>
            </>}
          </button>
        ))}
      </div>

      <section className="g budget-commun">
        <span className="lab">Il reste au commun</span>
        {b.entree > 0 || b.foyer > 0 ? <Chf c={b.resteCommun} grand /> : <span className="budget-chiffre grand a-remplir">À remplir</span>}
        <button type="button" className="bouton-texte gauche budget-lien" onClick={() => onPartie("charges")}>{b.entree > 0 || b.foyer > 0 ? `${chf(b.entree)} versés au compte commun, ${chf(b.foyer)} de charges` : "Mettre les virements et les charges"}</button>
        {b.resteCommun > 0 && (
          <>
            {/* Une barre à 100 % en deux parts : la légende juste dessous redit chaque part en mots, en % et en francs (c'est elle que VoiceOver lit) ;
                la 2e part est rayée et son point est carré, pour ne pas compter sur la couleur seule. */}
            <div className="budget-partage" aria-hidden="true">
              {b.pctPlaisir < 100 && <i style={{ flexGrow: largeur(100 - b.pctPlaisir) }} />}{b.pctPlaisir > 0 && <i className="deuxieme" style={{ flexGrow: largeur(b.pctPlaisir) }} />}
            </div>
            <div className="budget-legende">
              <button type="button" onClick={() => onPartie("comptes")}><i className="pt epargne" aria-hidden="true" />Épargne {100 - b.pctPlaisir} % <b>{chf(b.epargne)}</b></button>
              <button type="button" onClick={() => onEnveloppe("plaisir")}><i className="pt plaisir" aria-hidden="true" />Plaisir {b.pctPlaisir} % <b>{chf(b.plaisir)}</b></button>
            </div>
          </>
        )}
        {postes.some((p) => p.id === PART_PLAISIR) && <button type="button" className="bouton-texte gauche" onClick={() => ouvrir(PART_PLAISIR)}>Partage du reste : {b.pctPlaisir} % plaisir, {100 - b.pctPlaisir} % épargne</button>}
        {b.resteCommun < 0 && <p className="aide-champ">Les charges du foyer dépassent ce qui est versé au commun.</p>}
      </section>

      </div>
      <div className="volet v-d">
      {envs.filter((e) => e.budget > 0 || e.depense > 0).map((e) => (
        <CarteEnveloppe key={e.cat} e={e} nom={nomEnveloppe(e, cats)} enCours={enCours} restants={restants} rythme={rythme} vite={enCours ? tropVite(e, mois, today) : null} onOuvrir={() => onEnveloppe(e.cat)} />
      ))}
      {enCours && envs.some((e) => !e.sansBudget && e.budget > 0) && <p className="aide-champ">Le petit trait sur chaque barre : où tu en serais aujourd'hui en dépensant au rythme prévu.</p>}

      {venir.length > 0 && (
        <section className="g liste-stock budget-liste"><span className="lab">{autres.length ? "À venir, sur 30 jours" : "À payer"}</span>
          <ul>{venir.map((v) => v.a ? (
            // Une charge à l'année ou le prochain salaire : pour voir venir, rien à cocher (V2, BU2).
            <li key={v.a.cle}><div className="stock-ligne budget-avenir"><b>{v.a.titre}<small>{v.a.entree ? (v.a.titre.startsWith("Les ") ? "arrivent" : "arrive") : "tombe"} le {jourLong(v.a.jour)}</small></b><span className="compte">{v.a.entree ? "+ " : ""}{chf(v.a.c)}</span></div></li>
          ) : ligneFacture(v.l))}</ul>
        </section>
      )}
      {/* Entrer une facture ou une dépense sans la taper (V2, BU4, AS1) : le code QR du bulletin, ou une photo montrée à Echo. */}
      {enCours && (
        <div className="budget-entrees">
          <button type="button" className="bouton-texte gauche photo-module" onClick={() => { vibrer(4); onScanner(); }}><QrCode size={17} strokeWidth={1.9} animated={false} />Scanner une QR-facture</button>
          <PhotoPourEcho>Ajouter depuis une photo (ticket, capture TWINT, facture)</PhotoPourEcho>
          <button type="button" className="bouton-texte gauche photo-module" onClick={() => { vibrer(4); onReleve(); }}><FileUp size={17} strokeWidth={1.9} animated={false} />Importer le relevé de la banque</button>
        </div>
      )}

      <section className="g liste-stock budget-liste">
        <div className="budget-tete"><span className="lab">Dépenses de {nomMois(mois).toLowerCase()}</span><button type="button" className="bouton-texte" aria-label="Chercher dans les dépenses" onClick={onChercher}>Chercher</button></div>
        {ds.length === 0 ? <p className="aide-champ">Aucune dépense notée. Le bouton « Dépense » est en haut de l'écran.</p> : (
          <>
            <ul>{(toutes ? ds : ds.slice(0, 30)).map((d) => <LigneDepense key={d.id} d={d} cats={cats} noms={noms} proprio={proprio} onOuvrir={(x) => onDepense({ depense: x })} />)}</ul>
            {ds.length > 30 && !toutes && <button type="button" className="bouton-texte gauche" onClick={() => setToutes(true)}>Voir les {ds.length - 30} autres</button>}
          </>
        )}
      </section>

      <button type="button" className="budget-a-remplir budget-vers-point" onClick={() => { vibrer(4); onPoint(); }}>
        <b>Le point de {nomMois(mois).toLowerCase()}</b><span>Ce qui a été dépensé, ce qui reste, ce qui a changé.</span>
      </button>
      </div>
    </>
  );
}

/* ---------- Une enveloppe : ses dépenses du mois, en ajouter une, changer son budget ---------- */

function DetailEnveloppe({ postes, mois, noms, proprio, ouvrir, cat, depenses, categories, today, onRetour, onDepense, onNouveau }: Vue & {
  cat: string; depenses: Depense[]; categories: Categorie[]; today: string; onRetour: () => void; onDepense: (f: FeuilleDep) => void; onNouveau: (n: Nouveau) => void;
}) {
  const cats = new Map(toutesCategories(categories).map((c) => [c.id, c.nom]));
  const e = enveloppes(postes, depenses, mois, categories).find((x) => x.cat === cat) ?? { cat, nom: cats.get(cat) ?? cat, budget: 0, depense: 0, reste: 0, sansBudget: true as const };
  const nom = nomEnveloppe(e, cats);
  const ds = duMois(depenses, mois).filter((d) => d.cat === cat);
  const { restants, passes, total } = avancee(mois, today);
  // Le budget de l'enveloppe : sa ligne du foyer, ou (pour le Plaisir sans ligne) la part du reste du commun.
  const ligne = vivants(postes, mois).find((p) => p.sorte === "foyer" && p.cat === cat);
  const parPart = !ligne && cat === "plaisir" && postes.some((p) => p.id === PART_PLAISIR);
  // Le conseil ne vaut que pour le mois en cours : « Passer à … » écrit à partir de ce mois, jamais sur un mois passé.
  const conseil = mois === moisDe(today) ? enveloppesTropPetites(postes, depenses, mois, categories).find((x) => x.cat === cat) : undefined;
  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Budget</button>
      <CarteEnveloppe e={e} nom={nom} enCours={mois === moisDe(today)} restants={restants} rythme={total ? passes / total : undefined} vite={mois === moisDe(today) ? tropVite(e, mois, today) : null} />
      {conseil && (
        <section className="g budget-conseil">
          <p><b>Dépassé 3 mois de suite</b>, de {chf(conseil.moyenne)} en moyenne. Un budget de {chf(conseil.propose)} serait plus proche de la réalité.</p>
          <button type="button" className="bouton petit" onClick={() => { vibrer(8); changerValeur(conseil.poste, { c: conseil.propose, des: mois, par: proprio }); }}>Passer à {chf(conseil.propose)}</button>
        </section>
      )}
      <div className="budget-actions">
        <button type="button" className="bouton" onClick={() => { vibrer(8); onDepense({ cat }); }}><Plus size={17} strokeWidth={2.4} animated={false} />Ajouter une dépense</button>
        {ligne ? <button type="button" className="bouton-texte" onClick={() => ouvrir(ligne.id)}>Changer le budget</button>
          : parPart ? <button type="button" className="bouton-texte" onClick={() => ouvrir(PART_PLAISIR)}>Changer la part du plaisir</button>
          : <button type="button" className="bouton-texte" onClick={() => onNouveau({ sorte: "foyer", cat, nom })}>Lui donner un budget</button>}
      </div>
      {parPart && <p className="aide-champ">Le plaisir reçoit une part de ce qui reste au compte commun après les charges : changer les charges ou la part change aussi ce chiffre.</p>}
      <section className="g liste-stock budget-liste"><span className="lab">Dépenses de {nomMois(mois).toLowerCase()}</span>
        {ds.length === 0 ? <p className="aide-champ">Rien de noté dans {nom.toLowerCase()} ce mois-ci.</p>
          : <ul>{ds.map((d) => <LigneDepense key={d.id} d={d} cats={cats} noms={noms} proprio={proprio} sansCat onOuvrir={(x) => onDepense({ depense: x })} />)}</ul>}
      </section>
    </>
  );
}

/* ---------- Chercher dans toutes les dépenses ---------- */

function Recherche({ depenses, categories, noms, proprio, onRetour, onDepense, onCategories }: {
  depenses: Depense[]; categories: Categorie[]; noms: Noms; proprio: Personne; onRetour: () => void; onDepense: (d: Depense) => void; onCategories: () => void;
}) {
  const [mot, setMot] = useState("");
  const [cat, setCat] = useState<string | undefined>();
  const [qui, setQui] = useState<Payeur | undefined>();
  const [pour, setPour] = useState<Pour | undefined>();
  const toutes = toutesCategories(categories), cats = new Map(toutes.map((c) => [c.id, c.nom]));
  // Seulement les catégories où il y a des dépenses, pour des puces utiles.
  const utilisees = toutes.filter((k) => depenses.some((d) => d.cat === k.id));
  // Une catégorie retirée ou fondue depuis (feuille des catégories) ne filtre plus.
  const catVue = cat && toutes.some((k) => k.id === cat) ? cat : undefined;
  const trouvees = chercher(depenses, { mot, cat: catVue, qui, pour }), total = trouvees.reduce((x, d) => x + d.c, 0);
  const l_autre = autre(proprio);
  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Budget</button>
      <search className="g budget-chercher">
        <label className="vh" htmlFor="b-chercher">Chercher une dépense</label>
        {/* Sans correction automatique : l'iPhone changerait « Migros » ou le nom d'un magasin pendant la frappe. */}
        <input id="b-chercher" className="saisie" type="search" placeholder="Migros, essence, pizza…" enterKeyHint="search" autoCorrect="off" autoCapitalize="none" spellCheck={false} value={mot} onChange={(e) => setMot(e.target.value)} />
        <div className="puces" role="group" aria-label="Catégorie">
          <button type="button" className="puce" aria-pressed={!catVue} onClick={() => setCat(undefined)}>Toutes</button>
          {utilisees.map((k) => <button key={k.id} type="button" className="puce" aria-pressed={catVue === k.id} onClick={() => { vibrer(4); setCat(catVue === k.id ? undefined : k.id); }}>{k.nom}</button>)}
        </div>
        <div className="puces" role="group" aria-label="Qui a payé">
          {([[undefined, "Tout le monde"], ["commun", "Compte commun"], [proprio, noms[proprio]], [l_autre, noms[l_autre]]] as Array<[Payeur | undefined, string]>).map(([q, n]) =>
            <button key={q ?? "tous"} type="button" className="puce" aria-pressed={qui === q} onClick={() => { vibrer(4); setQui(q); }}>{n}</button>)}
        </div>
        <FiltrePour valeur={pour} noms={noms} proprio={proprio} onChoisir={setPour} />
        <button type="button" className="bouton-texte gauche" onClick={onCategories}>Renommer ou retirer une catégorie</button>
      </search>
      <section className="g liste-stock budget-liste">
        <div className="budget-tete"><span className="lab">{trouvees.length > 1 ? `${trouvees.length} dépenses` : trouvees.length ? "1 dépense" : "Rien trouvé"}</span>{trouvees.length > 0 && <small>{chf(total)} en tout</small>}</div>
        {trouvees.length > 0 && <ul>{trouvees.slice(0, 100).map((d) => <LigneDepense key={d.id} d={d} cats={cats} noms={noms} proprio={proprio} onOuvrir={onDepense} />)}</ul>}
        {trouvees.length > 100 && <p className="aide-champ">Les 100 plus récentes sont montrées : précise la recherche pour voir les autres.</p>}
      </section>
    </>
  );
}

// Le filtre « Pour qui » (V2, BU6) : vous deux, toi, l'autre ; « Tout » l'enlève.
function FiltrePour({ valeur, noms, proprio, onChoisir }: { valeur: Pour | undefined; noms: Noms; proprio: Personne; onChoisir: (p: Pour | undefined) => void }) {
  const l_autre = autre(proprio);
  return (
    <div className="puces" role="group" aria-label="Pour qui">
      {([[undefined, "Pour tout"], ["nous", "Pour nous deux"], [proprio, `Pour ${noms[proprio]}`], [l_autre, `Pour ${noms[l_autre]}`]] as Array<[Pour | undefined, string]>).map(([q, n]) =>
        <button key={q ?? "tout"} type="button" className="puce" aria-pressed={valeur === q} onClick={() => { vibrer(4); onChoisir(q); }}>{n}</button>)}
    </div>
  );
}

/* ---------- Le point du mois : le résumé, tout recalculé ---------- */

function PointDuMois({ postes, mois, noms, proprio, depenses, categories, apayer, today, onRetour, onCategorie }: Pick<Vue, "postes" | "mois" | "noms" | "proprio"> & { depenses: Depense[]; categories: Categorie[]; apayer: APayer[]; today: string; onRetour: () => void; onCategorie: (cat: string) => void }) {
  const p = pointDuMois(postes, depenses, apayer, mois, today, categories);
  // « Pour qui » (V2, BU6) : seulement la partie « Dépensé » suit le filtre ; les enveloppes et ce qui reste sont ceux du foyer.
  const [pour, setPour] = useState<Pour | undefined>();
  const pd = pour ? pointDuMois(postes, chercher(depenses, { pour }), apayer, mois, today, categories) : p;
  const cats = new Map(toutesCategories(categories).map((c) => [c.id, c.nom]));
  const avant = nomMois(plusMoisB(mois, -1)).toLowerCase(), ecart = pd.avant === null ? 0 : pd.depense - pd.avant;
  // Le point fait à deux (V2, BU5) : deux questions tirées des chiffres, et un « vu » pour chacun.
  const vu = useLiveQuery(() => db.budget_points.get(mois), [mois]);
  const suivant = bornes(plusMoisB(mois, 1));
  const prochain = [
    ...autresAVenir(postes, apayer, today, 62).filter((a) => !a.entree && a.jour >= suivant.du && a.jour <= suivant.au),
    ...resteAPayer(apayer).filter((l) => l.echeance >= suivant.du && l.echeance <= suivant.au),
  ].sort((a, b) => b.c - a.c)[0];
  const questions = questionsDuPoint(p, cats, avant, prochain ? `${prochain.titre} (${chf(prochain.c)})` : null);
  const l_autre = autre(proprio);
  // Une catégorie sans budget ne « tient » ni ne « dépasse » : on ne compte que les vraies enveloppes.
  const vraies = p.enveloppes.filter((e) => !e.sansBudget), depassees = vraies.filter((e) => e.reste < 0).length;
  const ecrit = (sorte: string, c: number) => (sorte === "part" ? `${c} %` : chf(c));
  const aQui = (q?: Personne) => (!q ? "" : q === proprio ? " (toi)" : ` (${noms[q]})`);
  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Budget</button>
      <p className="phrase">
        <b>Le point de {nomMois(mois).toLowerCase()}.</b> {periode(mois)}, {p.fini ? "mois terminé." : today < bornes(mois).du ? "pas encore commencé." : p.restants > 1 ? `encore ${p.restants} jours.` : "dernier jour."}
        {vraies.length > 0 && (depassees ? ` ${depassees > 1 ? `${depassees} enveloppes dépassées` : "1 enveloppe dépassée"}.` : " Toutes les enveloppes tiennent.")}
      </p>

      <section className="g liste-stock budget-liste">
        <div className="budget-tete colonne"><small>Dépensé {pd.fini ? "ce mois-là" : "jusqu'ici"}{pour ? (pour === "nous" ? ", pour vous deux" : pour === proprio ? ", pour toi" : `, pour ${noms[pour]}`) : ""}</small><Chf c={pd.depense} grand />
          {/* Un mois en cours ne se compare pas à un mois entier : on donne seulement le chiffre du mois d'avant. */}
          {pd.avant !== null && <small>{!pd.fini ? `${chf(pd.avant)} sur tout ${avant}` : ecart === 0 ? `comme en ${avant}` : `${chf(Math.abs(ecart))} de ${ecart > 0 ? "plus" : "moins"} qu'en ${avant} (${chf(pd.avant)})`}</small>}
        </div>
        {depenses.some((d) => d.pour) && <FiltrePour valeur={pour} noms={noms} proprio={proprio} onChoisir={setPour} />}
        {pd.cats.length === 0 ? <p className="aide-champ">Aucune dépense notée.</p> : (
          <ul>{pd.cats.map((c) => (
            <li key={c.cat}><button type="button" className="stock-ligne" onClick={() => onCategorie(c.cat)}><b>{cats.get(c.cat) ?? c.cat}{pd.avant !== null && <small>{chf(c.avant)} en {avant}</small>}</b><span className="compte">{chf(c.c)}</span></button></li>
          ))}</ul>
        )}
      </section>

      {p.enveloppes.length > 0 && (
        <section className="g liste-stock budget-liste"><span className="lab">Les enveloppes</span>
          <ul>{p.enveloppes.map((e) => (
            <li key={e.cat}><button type="button" className="stock-ligne" onClick={() => onCategorie(e.cat)}><b>{nomEnveloppe(e, cats)}<small>{e.sansBudget ? "pas de budget" : `${chf(e.depense)} sur ${chf(e.budget)}`}</small></b>
              <span className="compte">{e.sansBudget ? chf(e.depense) : e.reste < 0 ? `${chf(-e.reste)} de plus que prévu` : `reste ${chf(e.reste)}`}</span></button></li>
          ))}</ul>
        </section>
      )}

      <section className="g liste-stock budget-liste"><span className="lab">Ce qui reste</span>
        <ul>
          {([proprio, autre(proprio)] as const).map((q) => <li key={q}><div className="stock-ligne"><b>{q === proprio ? "À toi" : `À ${noms[q]}`}</b><span className="compte">{chf(p.reste[q])}</span></div></li>)}
          <li><div className="stock-ligne"><b>Pour l'épargne<small>la part du compte commun mise de côté</small></b><span className="compte">{chf(p.epargne)}</span></div></li>
          <li><div className="stock-ligne"><b>Pour le plaisir</b><span className="compte">{chf(p.plaisir)}</span></div></li>
        </ul>
        {p.resteCommun < 0 && <p className="aide-champ">Les charges du foyer dépassent ce qui est versé au commun de {chf(-p.resteCommun)}.</p>}
      </section>

      <section className="g liste-stock budget-liste"><span className="lab">Les factures</span>
        <ul>
          <li><div className="stock-ligne"><b>Encore à payer{p.aPayer.retard > 0 && <small>{p.aPayer.retard > 1 ? `${p.aPayer.retard} en retard` : "1 en retard"}</small>}</b><span className={`compte${p.aPayer.retard ? " attend" : ""}`}>{p.aPayer.nombre ? `${p.aPayer.nombre}, ${chf(p.aPayer.c)}` : "rien"}</span></div></li>
          <li><div className="stock-ligne"><b>Payées ce mois</b><span className="compte">{p.payees}</span></div></li>
        </ul>
      </section>

      {p.changements.length > 0 && (
        <section className="g liste-stock budget-liste"><span className="lab">Ce qui a changé depuis {avant}</span>
          <ul>{p.changements.map((c) => (
            <li key={c.id}><div className="stock-ligne"><b>{c.nom}{aQui(c.qui)}<small>{c.avant === null ? "nouvelle ligne" : `avant ${ecrit(c.sorte, c.avant)}`}</small></b><span className="compte">{c.apres === null ? "arrêtée" : ecrit(c.sorte, c.apres)}</span></div></li>
          ))}</ul>
        </section>
      )}

      {p.aRendre.moi + p.aRendre.elle > 0 && (
        <p className="aide-champ">{([proprio, autre(proprio)] as const).filter((q) => p.aRendre[q] > 0).map((q) => `Le compte commun ${q === proprio ? "te doit" : `doit à ${noms[q]}`} ${chf(p.aRendre[q])}`).join(". ")}. À régler dans « Entre nous ».</p>
      )}

      {/* À en parler à deux (V2, BU5) : deux questions, puis chacun dit « vu ». Pas de note, pas de rappel. */}
      <section className="g point-a-deux" aria-labelledby="lab-a-deux">
        <span className="lab" id="lab-a-deux">À en parler à deux</span>
        <ol>{questions.map((q, k) => <li key={k}>{q}</li>)}</ol>
        <p className="aide-champ">{vu?.[proprio] ? `Vu pour toi le ${jourLong(vu[proprio]!)}.` : "Pas encore vu pour toi."} {vu?.[l_autre] ? `${noms[l_autre]} l'a vu le ${jourLong(vu[l_autre]!)}.` : `${noms[l_autre]} ne l'a pas encore vu.`}</p>
        {!vu?.[proprio] && <button type="button" className="bouton second petit" onClick={() => { vibrer(8); voirPoint(mois, proprio); }}>C'est vu pour moi</button>}
      </section>
    </>
  );
}

/* ---------- La clôture d'une année ---------- */

const jourAn = (jour: string) => new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function ClotureAnnee({ postes, depenses, categories, annee, today, onRetour }: { postes: Poste[]; depenses: Depense[]; categories: Categorie[]; annee: string; today: string; onRetour: () => void }) {
  const c = clotureAnnee(postes, depenses, annee, today, categories);
  const cats = new Map(toutesCategories(categories).map((k) => [k.id, k.nom]));
  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Budget</button>
      {!c ? <p className="phrase">Pas de budget en {annee}.</p> : (
        <>
          <p className="phrase">
            <b>Clôture {annee}.</b> {c.mois.length > 1 ? `${c.mois.length} mois de budget, de ${nomMois(c.mois[0]).toLowerCase()} à ${nomMois(c.mois[c.mois.length - 1]).toLowerCase()}` : `1 mois de budget, ${nomMois(c.mois[0]).toLowerCase()}`} ({jourAn(c.du)} – {jourAn(c.au)}){c.fini ? "." : ", pas encore fini."}
          </p>
          <section className="g liste-stock budget-liste">
            <div className="budget-tete colonne"><small>Dépensé sur l'année</small><Chf c={c.depense} grand />
              {c.plusCher && <small>Le mois le plus cher : {nomMois(c.plusCher.mois).toLowerCase()}, {chf(c.plusCher.c)}</small>}
            </div>
            {c.cats.length === 0 ? <p className="aide-champ">Aucune dépense notée.</p> : (
              <ul>{c.cats.map((x) => (
                <li key={x.cat}><div className="stock-ligne"><b>{cats.get(x.cat) ?? x.cat}</b><span className="compte">{chf(x.c)}</span></div></li>
              ))}</ul>
            )}
          </section>
          <section className="g liste-stock budget-liste"><span className="lab">L'argent de l'année</span>
            <ul>
              <li><div className="stock-ligne"><b>Salaires et entrées<small>vous deux</small></b><span className="compte">{chf(c.revenu)}</span></div></li>
              <li><div className="stock-ligne"><b>Mis de côté<small>la part du commun et les restes envoyés à l'épargne</small></b><span className="compte">{chf(c.epargne)}</span></div></li>
              <li><div className="stock-ligne"><b>Pour le plaisir</b><span className="compte">{chf(c.plaisir)}</span></div></li>
            </ul>
          </section>
          {c.enveloppes.length > 0 && (
            <section className="g liste-stock budget-liste"><span className="lab">Les enveloppes</span>
              <ul>{c.enveloppes.map((e) => (
                <li key={e.cat}><div className="stock-ligne"><b>{nomEnveloppe({ cat: e.cat, nom: e.nom, budget: 1, depense: 0, reste: 0 }, cats)}</b><span className={`compte${e.tenus < e.mois ? " attend" : ""}`}>{e.tenus === e.mois ? (e.mois > 1 ? `a tenu les ${e.mois} mois` : "a tenu") : `a tenu ${e.tenus} mois sur ${e.mois}`}</span></div></li>
              ))}</ul>
            </section>
          )}
          <p className="aide-champ">Tout est recalculé à partir de vos dépenses et de vos montants : rien n'est figé, une correction d'un mois de {annee} se voit ici.</p>
        </>
      )}
    </>
  );
}

/* ---------- Charges : la fiche du foyer, en bulles ---------- */

// compte : celui de toutes ses lignes ; « mixte » quand un groupe (Véhicules) a des lignes sur les deux comptes.
interface Bulle { cle: string; nom: string; c: number; compte: "commun" | "facture" | "mixte"; postes: Poste[] }
function bulles(postes: Poste[], mois: string): Bulle[] {
  const liste: Bulle[] = [];
  for (const p of postes) {
    const c = p.sorte === "foyer" ? parMois(p, mois) : null;
    if (c === null) continue;
    const deja = p.groupe ? liste.find((x) => x.cle === "g:" + p.groupe) : undefined;
    if (deja) { deja.c += c; deja.postes.push(p); if (deja.compte !== (p.compte ?? "commun")) deja.compte = "mixte"; }
    else liste.push({ cle: p.groupe ? "g:" + p.groupe : p.id, nom: p.groupe ?? p.nom, c, compte: p.compte ?? "commun", postes: [p] });
  }
  return liste.sort((a, b) => b.c - a.c || a.nom.localeCompare(b.nom));
}

function Charges({ postes, b, mois, noms, proprio, ouvrir, onChacun, onNouveau, onGroupe, onCanaux, today }: Vue & { onChacun: (p: Personne) => void; onNouveau: (n: Nouveau) => void; onGroupe: (g: string) => void; onCanaux: () => void; today: string }) {
  const liste = bulles(postes, mois);
  // Les charges fixes du mois en cours, à cocher quand elles sont payées (le solde estimé des comptes en tient compte).
  const fixes = mois === moisDe(today) ? [...chargesFixes(postes, mois, "commun"), ...chargesFixes(postes, mois, "facture")] : [];
  const payees = fixes.filter((p) => estPayee(p, mois)).length;
  return (
    <>
      <div className="volet v-g">
      <section className="g budget-commun">
        <div className="budget-tete"><span className="lab">Charges du foyer</span><small>par mois</small></div>
        <Chf c={b.foyer} grand />
        {b.foyer > 0 && (
          <>
            <div className="budget-partage comptes" aria-hidden="true">
              {b.parCompte.commun > 0 && <i style={{ flexGrow: largeur(part(b.parCompte.commun, b.foyer)) }} />}{b.parCompte.facture > 0 && <i className="deuxieme" style={{ flexGrow: largeur(100 - part(b.parCompte.commun, b.foyer)) }} />}
            </div>
            <div className="budget-legende">
              <span><i className="pt commun" aria-hidden="true" />Compte commun {part(b.parCompte.commun, b.foyer)} % <b>{chf(b.parCompte.commun)}</b></span>
              <span><i className="pt facture" aria-hidden="true" />Compte facture {100 - part(b.parCompte.commun, b.foyer)} % <b>{chf(b.parCompte.facture)}</b></span>
            </div>
          </>
        )}
      </section>

      {/* La taille d'une bulle suit son poids dans le total. Le point dit le compte (rond : commun, carré : facture, comme la légende du dessus) ;
          VoiceOver lit le tout en une phrase : nom, montant, compte, part des charges. */}
      <div className="budget-mosaique">
        {liste.map((x, i) => {
          const poids = part(x.c, b.foyer);
          const taille = poids >= 40 ? "large" : poids >= 8 ? "moyenne" : "petite";
          const seul = x.postes.length === 1 && !x.postes[0].groupe ? x.postes[0] : null;
          const vide = x.postes.every((p) => aRemplir(p, mois));
          return (
            // Pas d'aria-label : le nom lu suit ce qu'on voit (Contrôle vocal, WCAG 2.5.3) ; ce que disent la couleur et la taille est ajouté en texte caché.
            <button key={x.cle} type="button" className={`g budget-bulle ${taille}`} style={{ "--rang": i } as React.CSSProperties} onClick={() => { vibrer(4); if (seul) ouvrir(seul.id); else onGroupe(x.nom); }}>
              <span className="budget-bulle-tete"><i className={`pt ${x.compte}`} aria-hidden="true" /><b>{x.nom}</b></span>
              <span className="budget-bulle-pied">{vide ? <em>À remplir</em> : <><Chf c={x.c} /><span className="vh"> francs par mois</span></>}{seul?.rythme === "an" && x.c > 0 && <small>{chf(valeurDe(seul, mois) ?? 0)} par an</small>}{!seul && <small>{x.postes.length} lignes</small>}</span>
              <span className="vh">, {x.compte === "mixte" ? "comptes commun et facture" : `compte ${x.compte}`}{vide ? "" : `, ${poids} % des charges`}</span>
            </button>
          );
        })}
        <button type="button" className="budget-bulle ajouter petite" onClick={() => onNouveau({ sorte: "foyer" })}><Plus size={18} strokeWidth={2.4} animated={false} /><span>Ajouter</span></button>
      </div>

      </div>
      <div className="volet v-d">
      {fixes.length > 0 && (
        <section className="g liste-stock budget-liste">
          <div className="budget-tete"><span className="lab">Payé ce mois</span><small>{payees} sur {fixes.length}</small></div>
          <ul className="corvees">{fixes.map((p) => {
            const ok = estPayee(p, mois);
            return (
              <li key={p.id} className={ok ? "fait" : ""}><div className="corvee">
                <button type="button" className="coche" aria-pressed={ok} aria-label={`${p.nom} : payé`} onClick={() => { vibrer(ok ? 4 : 12); cocherCharge(p.id, mois, !ok); }}>{ok && <Coche />}</button>
                <button type="button" className="stock-ligne" onClick={() => ouvrir(p.id)}><b>{p.nom}<small>{NOM_COMPTE[p.compte ?? "commun"]}{p.canal ? `, ${nomCanal(p.canal)}` : ""}</small></b><span className="compte">{chf(parMois(p, mois) ?? 0)}</span></button>
              </div></li>
            );
          })}</ul>
        </section>
      )}

      <span className="lab budget-sous-titre">Chacun de son côté</span>
      <div className="budget-duo">
        {([proprio, autre(proprio)] as const).map((q) => (
          <button key={q} type="button" className={`g budget-reste ${q}`} onClick={() => onChacun(q)}>
            <span className="lab budget-qui"><Pastilles qui={q} noms={noms} deco />{q === proprio ? "Toi" : noms[q]}</span>
            <Chf c={b.perso[q]} />
            <small>de charges perso, voir le détail</small>
          </button>
        ))}
      </div>
      {postes.some((p) => aUnCanal(p) && (parMois(p, mois) ?? 0) > 0) && <button type="button" className="bouton-texte" onClick={onCanaux}>Comment chaque charge se paie</button>}
      </div>
    </>
  );
}

/* ---------- Le détail de chacun ---------- */

function Chacun({ postes, b, mois, noms, proprio, ouvrir, qui, onRetour, onNouveau, onTreizieme }: Vue & { qui: Personne; onRetour: () => void; onNouveau: (n: Nouveau) => void; onTreizieme: () => void }) {
  const siens = vivants(postes, mois).filter((p) => p.qui === qui);
  const ligne = (p: Poste, signe: string) => (
    <li key={p.id}><button type="button" className="stock-ligne" onClick={() => ouvrir(p.id)}>
      <b>{p.nom}{(p.note || unSeulMois(p, mois)) && <small>{p.note || "ce mois seulement"}</small>}</b><span className="compte">{aRemplir(p, mois) ? "À remplir" : `${signe}${chf(parMois(p, mois) ?? 0)}`}</span>
    </button></li>
  );
  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Budget</button>
      <section className={`g budget-reste ${qui} fixe`}>
        <span className="lab budget-qui"><Pastilles qui={qui} noms={noms} deco />{qui === proprio ? "Il te reste" : `Il reste à ${noms[qui]}`}</span>
        <Chf c={b.reste[qui]} grand />
        <small>salaire − charges perso − virement au commun</small>
      </section>
      <section className="g liste-stock budget-liste"><span className="lab">Ce qui entre</span><ul>{siens.filter((p) => p.sorte === "revenu").map((p) => ligne(p, ""))}</ul>
        {!siens.some((p) => p.sorte === "revenu" && estTreizieme(p)) && <button type="button" className="bouton-texte gauche" onClick={onTreizieme}>{qui === proprio ? "Ton" : "Son"} demi 13e salaire est arrivé</button>}
        <button type="button" className="bouton-texte gauche" onClick={() => onNouveau({ sorte: "revenu", qui, une: true })}>Ajouter une autre entrée ce mois-ci (extra…)</button>
      </section>
      <section className="g liste-stock budget-liste"><span className="lab">{qui === proprio ? "Tes" : "Ses"} charges perso : {chf(b.perso[qui])}</span>
        <ul>{siens.filter((p) => p.sorte === "perso").sort((x, y) => (parMois(y, mois) ?? 0) - (parMois(x, mois) ?? 0)).map((p) => ligne(p, "− "))}</ul>
        <button type="button" className="bouton-texte gauche" onClick={() => onNouveau({ sorte: "perso", qui })}>Ajouter une charge perso</button>
      </section>
      <section className="g liste-stock budget-liste"><span className="lab">Pour le foyer</span><ul>{siens.filter((p) => p.sorte === "virement").map((p) => ligne(p, "− "))}</ul></section>
    </>
  );
}

/* ---------- Comment chaque charge se paie (eBill, prélèvement, QR…), à la demande ---------- */

function Canaux({ postes, mois, noms, proprio, ouvrir, today, onRetour }: Pick<Vue, "postes" | "mois" | "noms" | "proprio" | "ouvrir"> & { today: string; onRetour: () => void }) {
  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Charges</button>
      <p className="phrase"><b>Comment chaque charge se paie.</b> Touche une ligne pour le noter ou le changer.</p>
      {parCanal(postes, mois).map((g) => (
        <section key={g.canal ?? "rien"} className="g liste-stock budget-liste">
          <span className="lab">{g.canal ? nomCanal(g.canal) : "Pas encore noté"}</span>
          <ul>{g.postes.map((p) => (
            <li key={p.id}><button type="button" className="stock-ligne" onClick={() => ouvrir(p.id)}>
              <b>{p.nom}<small>{p.qui ? (p.qui === proprio ? "Ta charge perso" : `Charge perso de ${noms[p.qui]}`) : p.compte === "facture" ? "Compte facture" : "Compte commun"}</small></b>
              <span className="compte">{chf(valeurDe(p, mois) ?? 0)}{p.rythme === "an" ? " par an" : ""}</span>
            </button></li>
          ))}</ul>
          {g.canal === "lsv" && <p className="aide-champ">{today <= FIN_LSV ? "Les banques suisses arrêtent le prélèvement LSV le 30 septembre 2028. D'ici là, demande à chaque entreprise de passer à eBill ou à une QR-facture." : "Les banques suisses ont arrêté le prélèvement LSV le 30 septembre 2028 : vérifie comment ces charges se paient maintenant."} Le prélèvement de PostFinance (CH-DD) continue.</p>}
        </section>
      ))}
    </>
  );
}

/* ---------- Entre nous : ce que chacun a avancé pour le foyer ---------- */

function EntreNous({ depenses, categories, noms, proprio, onRetour, onDepense }: { depenses: Depense[]; categories: Categorie[]; noms: Noms; proprio: Personne; onRetour: () => void; onDepense: (d: Depense) => void }) {
  const du = duA(depenses);
  const cats = new Map(toutesCategories(categories).map((c) => [c.id, c.nom]));
  const qui = ([proprio, autre(proprio)] as const).filter((q) => du[q] > 0);
  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Budget</button>
      <p className="phrase">{qui.length ? "Ce que l'un de vous a payé pour le foyer avec son argent. Le compte commun le lui doit." : <><b>Tout est à jour entre vous.</b> Quand l'un de vous paie une dépense du foyer avec son argent, elle arrive ici.</>}</p>
      {qui.map((q) => (
        <section className={`g liste-stock budget-liste`} key={q}>
          <div className="budget-tete colonne"><small>{q === proprio ? "Le compte commun te doit" : `Le compte commun doit à ${noms[q]}`}</small><Chf c={du[q]} grand exact /></div>
          <ul>{avances(depenses, q).map((d) => <LigneDepense key={d.id} d={d} cats={cats} noms={noms} proprio={proprio} onOuvrir={onDepense} />)}</ul>
          <button type="button" className="bouton petit budget-rendu" onClick={() => { vibrer(8); rembourser(q, depenses); }}>C'est rendu</button>
          <p className="aide-champ">À toucher quand le virement du compte commun vers {q === proprio ? "ton compte" : `le compte de ${noms[q]}`} est fait.</p>
        </section>
      ))}
    </>
  );
}

/* ---------- Comptes : les vrais soldes, et ce qui est mis de côté ---------- */

function Comptes({ postes, mois, ouvrir, soldes, depenses, apayer, today, onSolde, onNouveau, onGroupe }: Vue & {
  soldes: Solde[]; depenses: Depense[]; apayer: APayer[]; today: string; onSolde: (c: CompteSolde) => void; onNouveau: (n: Nouveau) => void; onGroupe: (g: string) => void;
}) {
  const annuels = vivants(postes, mois).filter((p) => p.sorte === "foyer" && p.rythme === "an");
  const groupes = [...new Set(annuels.map((p) => p.groupe ?? ""))].sort();
  // Chaque compte : le solde estimé aujourd'hui (depuis le dernier solde noté), puis le vrai chiffre noté.
  const duFacture = bulles(postes.filter((p) => p.sorte === "foyer" && p.compte === "facture"), mois);
  const groupesMixtes = new Set(bulles(postes, mois).filter((x) => x.compte === "mixte").map((x) => x.nom));
  const carte = (compte: CompteSolde, nom: string) => {
    const s = dernierSolde(soldes, compte), e = soldeEstime(compte, soldes, postes, depenses, apayer, today);
    const ecart = e && s ? e.c - s.c : 0;
    return (
      <section className="g budget-compte">
        <div className="budget-tete"><b>{nom}</b>{e ? <span className="budget-estime"><small>environ</small> <Chf c={e.c} /></span> : <span className="budget-vide">Pas encore noté</span>}</div>
        {s && <small>Noté {chf(s.c)} le {jourLong(s.jour)}{ecart !== 0 ? `, ${ecart > 0 ? "+" : "−"} ${chf(Math.abs(ecart))} depuis, d'après ce qui est noté dans Budget` : ""}</small>}
        {/* Seulement les lignes du compte facture (un groupe sur les deux comptes n'y montre que sa part facture). */}
        {compte === "facture" && duFacture.length > 0 && <div className="budget-puces">{duFacture.map((x) => {
          // Une seule ligne facture (même dans un groupe) : elle s'ouvre directement. Un groupe sur les deux comptes dit que c'est sa part facture.
          const seul = x.postes.length === 1 ? x.postes[0] : null, mixte = groupesMixtes.has(x.nom);
          return <button key={x.cle} type="button" onClick={() => { vibrer(4); if (seul) ouvrir(seul.id); else onGroupe(x.nom); }}>{seul && mixte ? seul.nom : x.nom}{mixte && !seul ? " (part facture)" : ""} {chf(x.c)}</button>;
        })}</div>}
        <button type="button" className="bouton-texte gauche" onClick={() => onSolde(compte)}>{s ? "Noter le solde d'aujourd'hui" : "Noter le solde"}</button>
      </section>
    );
  };
  return (
    <>
      <div className="volet v-g">
      <p className="phrase">Echo estime chaque solde à partir du dernier chiffre noté : les virements et les charges fixes passent le 25, puis les dépenses, les factures payées et les charges à l'année à leur date. Notez le vrai solde de temps en temps pour le recaler.</p>
      {carte("commun", "Compte commun")}
      </div>
      <div className="volet v-d">
      {carte("epargne", "Épargne")}
      {carte("facture", "Compte facture")}
      {groupes.map((g) => {
        const lignes = annuels.filter((p) => (p.groupe ?? "") === g);
        const an = lignes.reduce((s, p) => s + (valeurDe(p, mois) ?? 0), 0), parM = lignes.reduce((s, p) => s + (parMois(p, mois) ?? 0), 0);
        return (
          <section className="g liste-stock budget-liste" key={g || "seuls"}>
            <div className="budget-tete colonne"><b>{g ? `Provision ${g.toLowerCase()}` : "Payé une fois par an"}</b><small>{chf(parM)} mis de côté par mois, {chf(an)} par an</small></div>
            <ul>{lignes.map((p) => (
              <li key={p.id}><button type="button" className="stock-ligne" onClick={() => ouvrir(p.id)}>
                <b>{p.nom}<small className={p.note ? "note" : ""}>{p.note || (p.echeance ? `Tombe le ${jourLong(`${mois.slice(0, 4)}-${p.echeance}`)}` : "Date à noter")}</small></b>
                <span className="compte">{chf(valeurDe(p, mois) ?? 0)}</span>
              </button></li>
            ))}</ul>
            {g && <button type="button" className="bouton-texte gauche" onClick={() => onNouveau({ sorte: "foyer", groupe: g })}>Ajouter une ligne</button>}
          </section>
        );
      })}
      </div>
    </>
  );
}

/* ---------- La page ---------- */

export function PageBudget({ noms, proprio, now }: ContexteModule) {
  const entete = useEnteteModule();
  const today = auJour(0, now);
  const donnees = useLiveQuery(async () => ({
    postes: await lirePostes(), depenses: await db.budget_depenses.toArray(), categories: await db.budget_categories.toArray() as Categorie[],
    soldes: await db.budget_soldes.toArray(), apayer: await db.budget_apayer.toArray(),
    // Les tickets de caisse gardés par Cuisine : le Budget les lit (rien n'est copié) pour les compter dans les Courses.
    tickets: await db.cuisine_tickets.toArray(),
  }), [], undefined);
  const [entreNous, setEntreNous] = useState(false);
  const [point, setPoint] = useState(false);
  const [cloture, setCloture] = useState<string | null>(null);
  const partie = useReglage<Partie>("budgetPartie", "mois");
  const [decalage, setDecalage] = useState(0);
  const [chacun, setChacun] = useState<Personne | null>(null);
  const [changer, setChanger] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState<Nouveau | null>(null);
  // Le rond « + » de la tuile de l'accueil ouvre la feuille d'une dépense dès l'arrivée ici.
  const [feuilleDep, setFeuilleDep] = useState<FeuilleDep | null>(() => { try { return sessionStorage.getItem(OUVRIR_DEPENSE) ? {} : null; } catch { return null; } });
  const [enveloppe, setEnveloppe] = useState<string | null>(null);
  const [recherche, setRecherche] = useState(false);
  const [releve, setReleve] = useState(false);
  const [canaux, setCanaux] = useState(false);
  const [gererCats, setGererCats] = useState(false);
  const [debut, setDebut] = useState<string | null>(null);
  const [treizieme, setTreizieme] = useState<Personne | null>(null);
  // La demande de la tuile est lue à l'arrivée (état de départ), puis effacée.
  useEffect(() => { try { sessionStorage.removeItem(OUVRIR_DEPENSE); } catch { /* rien */ } }, []);
  const [solde, setSolde] = useState<CompteSolde | null>(null);
  const [groupe, setGroupe] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const hautAvantScan = useRef(0);
  const ouvrirScan = () => { hautAvantScan.current = document.querySelector(".defile")?.scrollTop ?? 0; setScan(true); };
  // Le relevé et « Comment chaque charge se paie » s'ouvrent en haut ; au retour, le Budget revient où il était (comme le scan).
  const hautAvantReleve = useRef(0);
  const ouvrirCanaux = () => { hautAvantReleve.current = document.querySelector(".defile")?.scrollTop ?? 0; setCanaux(true); };
  const ouvrirReleve = () => { hautAvantReleve.current = document.querySelector(".defile")?.scrollTop ?? 0; setReleve(true); };
  useLayoutEffect(() => {
    const page = document.querySelector(".defile");
    if (releve || canaux) page?.scrollTo(0, 0);
    else if (hautAvantReleve.current) { page?.scrollTo(0, hautAvantReleve.current); hautAvantReleve.current = 0; }
  }, [releve, canaux]);
  useEffect(() => { document.querySelector(".defile")?.scrollTo(0, 0); }, [partie, chacun, entreNous, point, cloture, decalage, enveloppe, recherche]);
  // Le scan s'ouvre en haut ; quand on le quitte, le Budget revient où il était.
  useLayoutEffect(() => {
    const page = document.querySelector(".defile");
    if (scan) page?.scrollTo(0, 0);
    else if (hautAvantScan.current) { page?.scrollTo(0, hautAvantScan.current); hautAvantScan.current = 0; }
  }, [scan]);
  // Le geste « retour » de l'app (glisser vers la droite) ferme le détail de chacun.
  useEffect(() => { const retour = () => { setChacun(null); setGroupe(null); setEntreNous(false); setCanaux(false); setPoint(false); setCloture(null); setEnveloppe(null); setRecherche(false); }; window.addEventListener("echo-retour", retour); return () => window.removeEventListener("echo-retour", retour); }, []);

  // Le même tableau tant que la base n'a pas changé (les calculs gardés en mémoire, comme la clôture, en dépendent).
  const depenses = useMemo(() => donnees ? avecTickets(donnees.depenses, donnees.tickets, debutBudget(donnees.postes)) : [], [donnees]);
  if (!donnees) return null;
  const { postes, categories, soldes, apayer } = donnees;
  const du = duA(depenses), aRendre = du.moi + du.elle;
  if (!postes.length) return <Depart />;

  const mois = plusMoisB(moisDe(today), decalage);
  const b = bilan(postes, mois);
  const vue: Vue = { postes, b, mois, noms, proprio, ouvrir: setChanger };
  const aChanger = changer ? postes.find((p) => p.id === changer) : undefined;
  const duGroupe = groupe ? vivants(postes, mois).filter((p) => p.sorte === "foyer" && p.groupe === groupe) : [];
  const feuilles = (
    <>
      {aChanger && <FeuilleChanger key={aChanger.id} poste={aChanger} postes={postes} mois={mois} noms={noms} proprio={proprio} onFermer={() => setChanger(null)} />}
      {nouveau && <FeuillePoste nouveau={nouveau} mois={mois} proprio={proprio} onFermer={() => setNouveau(null)} />}
      {feuilleDep && <FeuilleDepense key={feuilleDep.depense?.id ?? feuilleDep.cat ?? "nouvelle"} categories={categories} noms={noms} proprio={proprio} depense={feuilleDep.depense} cat={feuilleDep.cat} frequentes={feuilleDep.depense ? [] : frequentes(depenses, today)} onFermer={() => setFeuilleDep(null)} />}
      {gererCats && <FeuilleCategories categories={categories} onFermer={() => setGererCats(false)} />}
      {solde && <FeuilleSolde compte={solde} onFermer={() => setSolde(null)} />}
      {debut && <FeuilleDebut key={debut} mois={debut} today={today} onFermer={() => setDebut(null)} />}
      {treizieme && <FeuilleTreizieme qui={treizieme} mois={mois} nom={noms[treizieme]} proprio={proprio} onFermer={() => setTreizieme(null)} />}
    </>
  );

  if (scan) return <ScanFacture onQuitter={() => setScan(false)} />;
  if (releve) return <Releve postes={postes} depenses={depenses} categories={categories} apayer={apayer} today={today} onRetour={() => setReleve(false)} />;
  if (recherche) return <><Recherche depenses={depenses} categories={categories} noms={noms} proprio={proprio} onRetour={() => setRecherche(false)} onDepense={(d) => setFeuilleDep({ depense: d })} onCategories={() => setGererCats(true)} />{feuilles}</>;
  if (enveloppe) return <><DetailEnveloppe {...vue} cat={enveloppe} depenses={depenses} categories={categories} today={today} onRetour={() => setEnveloppe(null)} onDepense={setFeuilleDep} onNouveau={setNouveau} />{feuilles}</>;
  if (cloture) return <><ClotureAnnee postes={postes} depenses={depenses} categories={categories} annee={cloture} today={today} onRetour={() => setCloture(null)} />{feuilles}</>;
  if (point) return <><PointDuMois postes={postes} mois={mois} noms={noms} proprio={proprio} depenses={depenses} categories={categories} apayer={apayer} today={today} onRetour={() => setPoint(false)} onCategorie={setEnveloppe} />{feuilles}</>;
  if (canaux) return <><Canaux {...vue} today={today} onRetour={() => setCanaux(false)} />{feuilles}</>;
  if (entreNous) return <><EntreNous depenses={depenses} categories={categories} noms={noms} proprio={proprio} onRetour={() => setEntreNous(false)} onDepense={(d) => setFeuilleDep({ depense: d })} />{feuilles}</>;
  if (chacun) return <><Chacun {...vue} qui={chacun} onRetour={() => setChacun(null)} onNouveau={setNouveau} onTreizieme={() => setTreizieme(chacun)} />{feuilles}</>;
  if (groupe) return (
    <>
      <button type="button" className="retour-agenda" onClick={() => setGroupe(null)}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Charges</button>
      <section className="g liste-stock budget-liste">
        <div className="budget-tete"><b>{groupe}</b><small>{chf(duGroupe.reduce((s, p) => s + (parMois(p, mois) ?? 0), 0))} par mois</small></div>
        <ul>{duGroupe.map((p) => (
          <li key={p.id}><button type="button" className="stock-ligne" onClick={() => setChanger(p.id)}>
            <b>{p.nom}{p.note && <small>{p.note}</small>}</b><span className="compte">{chf(valeurDe(p, mois) ?? 0)}{p.rythme === "an" ? " par an" : ""}</span>
          </button></li>
        ))}</ul>
        <button type="button" className="bouton-texte gauche" onClick={() => setNouveau({ sorte: "foyer", groupe })}>Ajouter une ligne</button>
      </section>
      {feuilles}
    </>
  );

  return (
    <>
      {entete && createPortal(<button type="button" className="pilule-entete" onClick={() => setFeuilleDep({})}><Plus size={17} strokeWidth={2.4} />Dépense</button>, entete)}
      <div className="budget-mois" role="group" aria-label="Choisir le mois">
        <button type="button" aria-label="Mois d'avant" data-va="avant" onClick={() => { vibrer(4); setDecalage(decalage - 1); }}><ChevronLeft size={18} strokeWidth={2.4} animated={false} /></button>
        {/* Le nom lu reprend ce qu'on voit, puis l'action (Contrôle vocal, WCAG 2.5.3). */}
        <button type="button" className="budget-mois-titre" onClick={() => { vibrer(4); setDebut(mois); }}>
          <b>{nomMois(mois)}{mois.endsWith("-01") ? ` ${mois.slice(0, 4)}` : ""}</b><small>{periode(mois)}{debutDuMois(mois).change ? ", début choisi" : ""}</small><span className="vh"> : changer le premier jour</span>
        </button>
        <button type="button" aria-label="Mois suivant" data-va="apres" disabled={decalage >= 1} onClick={() => { vibrer(4); setDecalage(decalage + 1); }}><ChevronRight size={18} strokeWidth={2.4} animated={false} /></button>
        {decalage !== 0 && <button type="button" className="bouton-texte" onClick={() => setDecalage(0)}>Revenir à ce mois</button>}
      </div>
      {/* Les parties : trois mots et une goutte de verre, comme dans l'Agenda (règle de Dany pour toute l'app). */}
      <div className="agenda-barre">
        <div className="vues" role="tablist" aria-label="Partie du budget" style={{ "--i": PARTIES.indexOf(partie) } as React.CSSProperties}>
          <span className="vues-goutte" aria-hidden="true" />
          {PARTIES.map((p) => <button key={p} type="button" role="tab" aria-selected={partie === p} onClick={() => { vibrer(4); poserReglage("budgetPartie", p); }}>{NOM_PARTIE[p]}</button>)}
        </div>
        <DansLaBarre>
        <button type="button" className="rond-horaires budget-nous" aria-label={aRendre ? `Entre nous : ${chf(aRendre)} francs à rendre` : "Entre nous"} onClick={() => setEntreNous(true)}>
          <Users size={19} strokeWidth={1.8} />{aRendre > 0 && <i key={aRendre} aria-hidden="true" />}
        </button>
        </DansLaBarre>
      </div>
      {/* key : la partie se redessine au changement de mois (le lot « Mouvement » la fait alors glisser du bon côté).
          Un Fragment, pour que ses blocs restent des enfants directs de la page (l'arrivée en cascade). Les feuilles restent en dehors. */}
      <Fragment key={mois}>
      {partie === "charges" ? <Charges {...vue} today={today} onChacun={setChacun} onNouveau={setNouveau} onGroupe={setGroupe} onCanaux={ouvrirCanaux} />
        : partie === "comptes" ? <Comptes {...vue} soldes={soldes} depenses={depenses} apayer={apayer} today={today} onSolde={setSolde} onNouveau={setNouveau} onGroupe={setGroupe} />
        : <Mois {...vue} depenses={depenses} categories={categories} apayer={apayer} today={today} onChacun={setChacun} onPartie={(p) => poserReglage("budgetPartie", p)} onPoint={() => setPoint(true)} onEnveloppe={setEnveloppe} onDepense={setFeuilleDep} onChercher={() => setRecherche(true)} onScanner={ouvrirScan} onReleve={ouvrirReleve} onDebut={setDebut} onCloture={setCloture} />}
      </Fragment>
      {feuilles}
    </>
  );
}
