import { Plus } from "pulsoicon-react";
import { useEffect, useState, type ReactNode } from "react";
import { Drawer } from "vaul";
import { focusFeuille } from "../../lib/focusFeuille";
import { useSensFeuille } from "../../lib/largeur";
import { auJour, plusJours } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import type { Noms, Personne } from "../../lib/types";
import { ajouterCategorie, ajouterDepense, ajouterTreizieme, demarrerMois, renommerCategorie, retirerCategorie, ajouterPoste, modifierDepense, retirerDepense, arreterPoste, changerPoste, changerValeur, noterSolde, recalculerVirements, retirerDerniereValeur } from "./actions";
import {
  AVANCE_MAX, CANAUX, CATS_BASE, DEBUT, JOURS_MIN, RETARD_MAX, aUnCanal, aUnPartage, chf, debutAccepte, debutDuMois, periode, ecrire, effets, estTicket, jourLong, historique, lireMontant, nomMois, plusMoisB, proposerVirements, toutesCategories, valeurDe,
  type Categorie, type ChoixTreizieme, type Compte, type Frequente, type CompteSolde, type Depense, type Effet, type Payeur, type Poste, type Rythme, type Sorte,
} from "./donnees";

// Les feuilles du Budget (elles montent du bas, comme la feuille d'une tâche).

function Feuille({ titre, onFermer, onValider, children }: { titre: string; onFermer: () => void; onValider?: () => void; children: ReactNode }) {
  const sens = useSensFeuille();
  return (
    <Drawer.Root open onOpenChange={(o) => { if (!o) onFermer(); }} repositionInputs direction={sens}>
      <Drawer.Portal>
        <Drawer.Overlay className="feuille-fond" />
        <Drawer.Content className="feuille" aria-describedby={undefined} {...focusFeuille}>
          <div className="feuille-defile">
            <div className="poignee" aria-hidden="true" />
            <form className="budget-feuille" autoComplete="off" onSubmit={(e) => { e.preventDefault(); onValider?.(); }}>
              <Drawer.Title asChild><h2>{titre}</h2></Drawer.Title>
              {children}
            </form>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// Le grand champ du montant, au milieu de la feuille.
// refus : la phrase qui dit pourquoi ce qui est écrit n'est pas pris (sinon « Ajouter » reste bloqué sans qu'on sache pourquoi).
// Elle attend une courte pause dans la frappe, ou la sortie du champ, pour ne pas être lue à chaque chiffre ; elle s'efface dès que le montant est bon.
const PAUSE_REFUS = 600;
function ChampMontant({ id, valeur, onChange, unite = "CHF", focus, refus }: { id: string; valeur: string; onChange: (v: string) => void; unite?: string; focus?: boolean; refus?: string | null }) {
  const [dite, setDite] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDite(refus ?? null), refus ? PAUSE_REFUS : 0);
    return () => clearTimeout(t);
  }, [refus]);
  const dit = refus && dite === refus ? refus : null;
  return (
    <>
      <div className="budget-montant">
        <label className="vh" htmlFor={id}>Montant</label>
        <input id={id} inputMode="decimal" enterKeyHint="done" maxLength={10} placeholder="0" style={{ width: `${Math.max(1, valeur.length) + 0.4}ch` }} value={valeur} onChange={(e) => onChange(e.target.value)} onBlur={() => setDite(refus ?? null)} autoFocus={focus}
          aria-invalid={!!dit} aria-describedby={dit ? `${id}-refus` : undefined} />
        <span>{unite}</span>
      </div>
      {/* Toujours là, vide quand tout va bien : une zone « status » qui apparaît avec son texte n'est souvent pas lue par VoiceOver. */}
      <p className={dit ? "aide-champ danger centre" : "vh"} id={`${id}-refus`} role="status">{dit ?? ""}</p>
    </>
  );
}
// Rien d'écrit : pas de reproche. Sinon, la phrase qui dit pourquoi (trop de centimes, pas un montant, ou zéro quand zéro ne veut rien dire).
function refusMontant(texte: string, c: number | null, zeroPermis = true) {
  const t = texte.trim();
  if (!t) return null;
  if (c === null) {
    const n = t.replace(/[\s'’  ]/g, "").replace(/(chf|fr\.?|francs?)$/i, ""); // comme lireMontant
    if (/\d[.,]\d{3,}$/.test(n)) return "Deux chiffres au plus après la virgule, par exemple 12,50.";
    // Un nombre bien écrit mais refusé : il dépasse le plafond de lireMontant (un million de francs).
    return /^\d+([.,]\d{0,2})?$/.test(n) ? "C'est trop : un million de francs au plus." : "Ce n'est pas un montant : écris par exemple 12,50.";
  }
  return !zeroPermis && c <= 0 ? "Écris un montant plus grand que zéro." : null;
}
const Pied = ({ onFermer, libelle, pret }: { onFermer: () => void; libelle: string; pret: boolean }) => (
  <div className="actions"><div className="droite">
    <button type="button" className="bouton second" onClick={onFermer}>Annuler</button>
    <button type="submit" className="bouton" disabled={!pret}>{libelle}</button>
  </div></div>
);

/* ---------- Changer une valeur ---------- */

const NOM_EFFET = (e: Effet["quoi"], noms: Noms, proprio: Personne) =>
  e === "commun" ? "Reste du commun" : e === "plaisir" ? "Plaisir" : e === "epargne" ? "Épargne"
    : (e === "reste-moi") === (proprio === "moi") ? "Il te reste" : `Il reste à ${noms[e === "reste-moi" ? "moi" : "elle"]}`;

type Quand = "ce-mois" | "suivant" | "une-fois";
export function FeuilleChanger({ poste, postes, mois, noms, proprio, onFermer }: { poste: Poste; postes: Poste[]; mois: string; noms: Noms; proprio: Personne; onFermer: () => void }) {
  const part = poste.sorte === "part";
  const actuel = valeurDe(poste, mois) ?? 0;
  const [texte, setTexte] = useState(actuel ? (part ? String(actuel) : chf(actuel).replace(/\s/g, "")) : "");
  const [quand, setQuand] = useState<Quand>("ce-mois");
  const [sur, setSur] = useState(false);
  const lu = part ? (/^\d{1,3}$/.test(texte.trim()) && Number(texte) <= 100 ? Number(texte) : null) : lireMontant(texte);
  const des = quand === "suivant" ? plusMoisB(mois, 1) : mois;
  const x = lu === null ? null : { c: lu, des, une: quand === "une-fois", par: proprio };
  const change = x ? effets(postes, poste.id, x) : [];
  // Rien à valider si le mois visé a déjà ce montant (« seulement ce mois » avec le même montant ne change rien non plus).
  const pareil = lu === null || lu === (valeurDe(poste, des) ?? -1);
  const histo = historique(poste);
  const calcule = poste.sorte === "virement" ? proposerVirements(postes, mois) : null;
  const titre = poste.sorte === "virement" || poste.sorte === "revenu" ? `${poste.nom}, ${poste.qui === proprio ? "toi" : noms[poste.qui ?? "moi"]}` : poste.nom;

  return (
    <Feuille titre={titre} onFermer={onFermer} onValider={async () => { if (!x || pareil) return; await changerValeur(poste.id, x); onFermer(); }}>
      <ChampMontant id="b-montant" valeur={texte} onChange={setTexte} refus={part ? (texte.trim() && lu === null ? "Écris un nombre de 0 à 100." : null) : refusMontant(texte, lu)} unite={part ? "% du reste commun" : poste.rythme === "an" ? "CHF par an" : "CHF par mois"} />
      {poste.rythme === "an" && lu !== null && <p className="aide-champ centre">Soit {chf(Math.round(lu / 12))} CHF mis de côté chaque mois.</p>}

      <div className="champ"><span className="lab">À partir de</span>
        <div className="puces" role="group" aria-label="À partir de quand">
          {([["ce-mois", nomMois(mois)], ["suivant", nomMois(plusMoisB(mois, 1))], ["une-fois", `Seulement ${nomMois(mois).toLowerCase()}`]] as const).map(([id, nom]) =>
            <button key={id} type="button" className="puce" aria-pressed={quand === id} onClick={() => { vibrer(4); setQuand(id); }}>{nom}</button>)}
        </div>
        <p className="aide-champ">Les mois d'avant ne bougent pas.</p>
      </div>

      {x && !pareil && (
        <div className="champ"><span className="lab">Ce que ça change en {nomMois(des).toLowerCase()}</span>
          {change.length ? (
            <ul className="budget-effets">
              {change.map((e) => <li key={e.quoi}><span>{NOM_EFFET(e.quoi, noms, proprio)}</span><s>{chf(e.avant)}</s><b className={e.apres < e.avant ? "moins" : "plus"}>{chf(e.apres)}</b></li>)}
            </ul>
          ) : <p className="aide-champ">Aucun total ne bouge.</p>}
        </div>
      )}

      {calcule && poste.qui && calcule[poste.qui] !== actuel && (
        <div className="champ"><span className="lab">Le calcul d'Echo</span>
          <p className="aide-champ">{aUnPartage(postes, mois) ? "Selon vos deux salaires, et le partage choisi pour chaque charge" : "Selon vos deux salaires"}, ce serait {chf(calcule[poste.qui])} pour {poste.qui === proprio ? "toi" : noms[poste.qui]} et {chf(calcule[poste.qui === "moi" ? "elle" : "moi"])} pour {poste.qui === proprio ? noms[proprio === "moi" ? "elle" : "moi"] : "toi"}. Le total versé au commun reste le même.</p>
          <button type="button" className="bouton-texte gauche" onClick={async () => { await recalculerVirements(mois, proprio); onFermer(); }}>Prendre ce calcul pour vous deux</button>
        </div>
      )}

      {poste.sorte === "foyer" && (
        <div className="champ"><span className="lab">Payé par</span>
          <div className="puces" role="group" aria-label="Le compte qui paie">
            {([["commun", "Compte commun"], ["facture", "Compte facture"]] as const).map(([id, nom]) =>
              <button key={id} type="button" className="puce" aria-pressed={(poste.compte ?? "commun") === id} onClick={() => { vibrer(4); changerPoste(poste.id, { compte: id }); }}>{nom}</button>)}
          </div>
        </div>
      )}
      {aUnCanal(poste) && (
        <div className="champ"><span className="lab">Comment ça se paie</span>
          <div className="puces" role="group" aria-label="Comment ça se paie">
            {CANAUX.map(([id, nom]) =>
              <button key={id} type="button" className="puce" aria-pressed={poste.canal === id} onClick={() => { vibrer(4); changerPoste(poste.id, { canal: poste.canal === id ? undefined : id }); }}>{nom}</button>)}
          </div>
          <p className="aide-champ">C'est noté dès que tu touches.</p>
        </div>
      )}
      {poste.sorte === "foyer" && <Partage poste={poste} noms={noms} />}
      {poste.rythme === "an" && (
        <div className="champ"><label htmlFor="b-echeance">La facture tombe le</label>
          <input id="b-echeance" className="saisie" type="date" value={poste.echeance ? `${mois.slice(0, 4)}-${poste.echeance}` : ""} onChange={(e) => changerPoste(poste.id, { echeance: e.target.value ? e.target.value.slice(5) : undefined })} />
        </div>
      )}

      {histo.length > 1 && (
        <div className="champ"><span className="lab">Historique</span>
          <ul className="budget-histo">
            {histo.slice(0, 5).map((v) => <li key={`${v.des}-${v.quand}-${v.une ? 1 : 0}`}><b>{ecrire(poste, v.c)}</b><span>{v.une ? `seulement ${nomMois(v.des).toLowerCase()}` : `à partir de ${nomMois(v.des).toLowerCase()} ${v.des.slice(0, 4)}`}{v.par ? `, ${v.par === proprio ? "toi" : noms[v.par]}` : ""}</span></li>)}
          </ul>
          <button type="button" className="bouton-texte gauche" onClick={async () => { if (await retirerDerniereValeur(poste.id)) onFermer(); }}>Revenir à la valeur d'avant</button>
        </div>
      )}

      <div className="actions">
        {(poste.sorte === "foyer" || poste.sorte === "perso") && <button type="button" className={`bouton danger${sur ? " sur" : ""}`} onClick={() => { if (!sur) { setSur(true); return; } onFermer(); arreterPoste(poste, mois); }}>{sur ? "Touche encore" : "Arrêter"}</button>}
        <div className="droite">
          <button type="button" className="bouton second" onClick={onFermer}>Annuler</button>
          <button type="submit" className="bouton" disabled={pareil}>Enregistrer</button>
        </div>
      </div>
    </Feuille>
  );
}

/* ---------- Une nouvelle charge ---------- */

// cat : une enveloppe (une catégorie de dépenses qui reçoit un budget) ; nom : le nom proposé.
// une : une entrée de ce mois seulement (13e salaire, extra), qui s'arrête le mois suivant.
export interface Nouveau { sorte: Sorte; qui?: Personne; groupe?: string; cat?: string; nom?: string; une?: boolean }
// Comment une charge du foyer se partage entre vous deux (V2, BU1) : selon les salaires (rien à régler), moitié-moitié, ou une part choisie.
// Ça ne déplace pas d'argent : ça sert au calcul des virements (« Prendre ce calcul pour vous deux », sur la ligne d'un virement).
function Partage({ poste, noms }: { poste: Poste; noms: Noms }) {
  const p = poste.partage;
  const [libre, setLibre] = useState(typeof p === "number" && p !== 50);
  const poser = (v: number | undefined) => { vibrer(4); void changerPoste(poste.id, { partage: v }); };
  return (
    <div className="champ"><span className="lab">Partagée entre vous</span>
      <div className="puces" role="group" aria-label="Comment cette charge se partage">
        <button type="button" className="puce" aria-pressed={p === undefined && !libre} onClick={() => { setLibre(false); poser(undefined); }}>Selon les salaires</button>
        <button type="button" className="puce" aria-pressed={p === 50 && !libre} onClick={() => { setLibre(false); poser(50); }}>Moitié-moitié</button>
        <button type="button" className="puce" aria-pressed={libre} onClick={() => { setLibre(true); if (p === undefined) poser(60); }}>Autrement</button>
      </div>
      {libre && (
        <>
          <label className="vh" htmlFor="b-partage">La part de {noms.moi}, en pour cent</label>
          <input id="b-partage" type="range" min={0} max={100} step={5} value={p ?? 60} onChange={(e) => void changerPoste(poste.id, { partage: Number(e.target.value) })} />
          <p className="aide-champ">{noms.moi} {p ?? 60} %, {noms.elle} {100 - (p ?? 60)} %.</p>
        </>
      )}
      <p className="aide-champ">Sert au calcul de vos virements au compte commun. Rien ne bouge tant que tu ne prends pas le calcul.</p>
    </div>
  );
}

export function FeuillePoste({ nouveau, mois, proprio, onFermer }: { nouveau: Nouveau; mois: string; proprio: Personne; onFermer: () => void }) {
  const [nom, setNom] = useState(nouveau.nom ?? "");
  const [texte, setTexte] = useState("");
  const [rythme, setRythme] = useState<Rythme>(nouveau.groupe ? "an" : "mois");
  const [compte, setCompte] = useState<Compte>(nouveau.groupe ? "facture" : "commun");
  const c = lireMontant(texte);
  const pret = !!nom.trim() && c !== null;
  const titre = nouveau.une ? "Une entrée ce mois-ci" : nouveau.cat ? `Un budget pour ${nouveau.nom ?? "cette catégorie"}` : nouveau.sorte === "foyer" ? "Nouvelle charge du foyer" : nouveau.sorte === "perso" ? "Nouvelle charge perso" : "Nouvelle ligne";
  return (
    <Feuille titre={titre} onFermer={onFermer} onValider={async () => { if (!pret) return; if (await ajouterPoste({ ...nouveau, nom, c: c!, des: mois, rythme: nouveau.une ? "mois" : rythme, compte, par: proprio, ...(nouveau.une ? { fin: plusMoisB(mois, 1) } : {}) })) onFermer(); }}>
      <ChampMontant id="b-nv-montant" valeur={texte} onChange={setTexte} refus={refusMontant(texte, c)} unite={nouveau.une ? "CHF" : rythme === "an" ? "CHF par an" : "CHF par mois"} />
      <div className="champ"><label htmlFor="b-nv-nom">C'est quoi</label>
        <input id="b-nv-nom" className="saisie" maxLength={60} enterKeyHint="done" value={nom} onChange={(e) => setNom(e.target.value)} autoFocus /></div>
      {nouveau.une ? <p className="aide-champ">Compté seulement en {nomMois(mois).toLowerCase()} : ce qui te reste ce mois-ci monte d'autant.</p> : (
        <div className="champ"><span className="lab">Ça revient</span>
          <div className="puces" role="group" aria-label="Le rythme">
            {([["mois", "Chaque mois"], ["an", "Une fois par an"]] as const).map(([id, n]) => <button key={id} type="button" className="puce" aria-pressed={rythme === id} onClick={() => setRythme(id)}>{n}</button>)}
          </div>
          {rythme === "an" && <p className="aide-champ">Echo met un douzième de côté chaque mois.</p>}
        </div>
      )}
      {nouveau.sorte === "foyer" && (
        <div className="champ"><span className="lab">Payé par</span>
          <div className="puces" role="group" aria-label="Le compte qui paie">
            {([["commun", "Compte commun"], ["facture", "Compte facture"]] as const).map(([id, n]) => <button key={id} type="button" className="puce" aria-pressed={compte === id} onClick={() => setCompte(id)}>{n}</button>)}
          </div>
        </div>
      )}
      <Pied onFermer={onFermer} libelle="Ajouter" pret={pret} />
    </Feuille>
  );
}

/* ---------- Une dépense ---------- */

// Une dépense : nouvelle (avec une catégorie de départ, quand on vient d'une enveloppe) ou déjà notée (depense), à modifier ou retirer.
// Un ticket de Cuisine garde son montant, son nom et son jour : on change seulement sa catégorie et qui l'a payé.
export function FeuilleDepense({ categories, noms, proprio, depense, cat: catDepart = "courses", frequentes = [], onFermer }: {
  categories: Categorie[]; noms: Noms; proprio: Personne; depense?: Depense; cat?: string; frequentes?: Frequente[]; onFermer: () => void;
}) {
  const ticket = !!depense && estTicket(depense);
  const aujourdhui = auJour(0), hier = auJour(-1);
  const [texte, setTexte] = useState(depense ? chf(depense.c).replace(/\s/g, "") : "");
  const [quoi, setQuoi] = useState(depense?.quoi ?? "");
  const [cat, setCat] = useState(depense?.cat ?? catDepart);
  const [qui, setQui] = useState<Payeur>(depense?.qui ?? "commun");
  const [pour, setPour] = useState<Personne | undefined>(depense?.pour);
  const [jour, setJour] = useState(depense?.jour ?? aujourdhui);
  const [nouvelle, setNouvelle] = useState<string | null>(null);
  const c = ticket ? depense!.c : lireMontant(texte);
  // Une dépense déjà notée garde son jour même s'il est après aujourd'hui (un ticket daté de demain, par exemple).
  const pret = c !== null && c > 0 && /^\d{4}-\d{2}-\d{2}$/.test(jour) && (jour <= aujourdhui || jour === depense?.jour);
  const toutes = toutesCategories(categories);
  // Une catégorie qui n'existe plus dans la liste (venue de l'autre téléphone) reste montrée, pour ne pas la perdre en modifiant.
  if (!toutes.some((k) => k.id === cat)) toutes.push({ id: cat, nom: cat, cree: 0 });
  const autre: Personne = proprio === "moi" ? "elle" : "moi";
  const valider = async () => {
    if (!pret) return;
    const creee = nouvelle?.trim() ? await ajouterCategorie(nouvelle) : null;
    const x = { c: c!, quoi, cat: creee?.id ?? cat, qui, jour };
    if (depense ? await modifierDepense(depense, { ...x, pour: pour ?? null }) : await ajouterDepense({ ...x, pour })) onFermer();
  };
  return (
    <Feuille titre={depense ? (ticket ? depense.quoi || "Ticket de caisse" : "Modifier la dépense") : "Nouvelle dépense"} onFermer={onFermer} onValider={valider}>
      {ticket ? (
        <p className="aide-champ">Ticket de caisse du {jourLong(depense!.jour)}, {chf(depense!.c)} CHF. Il vient de Cuisine : son montant et son jour se changent là-bas.</p>
      ) : (
        <>
          {/* Les dépenses qui reviennent : un geste remplit le nom, la catégorie et le montant de la dernière fois (le montant se change). */}
          {!depense && frequentes.length > 0 && (
            <div className="champ"><span className="lab">Souvent</span>
              <div className="puces" role="group" aria-label="Les dépenses qui reviennent">
                {frequentes.map((f) => <button key={`${f.quoi}|${f.cat}`} type="button" className="puce" aria-pressed={quoi === f.quoi && cat === f.cat} onClick={() => { vibrer(4); setQuoi(f.quoi); setCat(f.cat); setNouvelle(null); setTexte(chf(f.c).replace(/\s/g, "")); }}>{f.quoi}, {chf(f.c)}</button>)}
              </div>
            </div>
          )}
          <ChampMontant id="b-dep-montant" valeur={texte} onChange={setTexte} focus={!depense && !frequentes.length} refus={refusMontant(texte, c, false)} />
          <div className="champ"><label htmlFor="b-dep-quoi">C'est quoi</label>
            <input id="b-dep-quoi" className="saisie" maxLength={80} enterKeyHint="done" value={quoi} onChange={(e) => setQuoi(e.target.value)} /></div>
          <div className="champ"><span className="lab">Quand</span>
            <div className="puces" role="group" aria-label="Le jour de la dépense">
              <button type="button" className="puce" aria-pressed={jour === aujourdhui} onClick={() => { vibrer(4); setJour(aujourdhui); }}>Aujourd'hui</button>
              <button type="button" className="puce" aria-pressed={jour === hier} onClick={() => { vibrer(4); setJour(hier); }}>Hier</button>
              <label className={`puce${jour !== aujourdhui && jour !== hier ? " choisie" : ""}`}>{jour !== aujourdhui && jour !== hier ? jourLong(jour) : "Un autre jour"}
                <input type="date" className="vh-date" max={aujourdhui} value={jour} aria-label="Choisir le jour" onChange={(e) => e.target.value && setJour(e.target.value)} />
              </label>
            </div>
          </div>
        </>
      )}
      <div className="champ"><span className="lab">Catégorie</span>
        <div className="puces" role="group" aria-label="Catégorie">
          {toutes.map((k) => <button key={k.id} type="button" className="puce" aria-pressed={cat === k.id && nouvelle === null} onClick={() => { vibrer(4); setCat(k.id); setNouvelle(null); }}>{k.nom}</button>)}
          {nouvelle === null && <button type="button" className="puce puce-plus" onClick={() => setNouvelle("")}><Plus size={14} strokeWidth={2.6} animated={false} />Nouvelle</button>}
        </div>
        {nouvelle !== null && (
          <>
            <label className="vh" htmlFor="b-dep-cat">Nom de la nouvelle catégorie</label>
            <input id="b-dep-cat" className="saisie" maxLength={30} placeholder="Nom de la catégorie" enterKeyHint="done" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} autoFocus />
            <p className="aide-champ">Elle est gardée pour vous deux.</p>
          </>
        )}
      </div>
      <div className="champ"><span className="lab">Qui a payé</span>
        <div className="puces" role="group" aria-label="Qui a payé">
          {([["commun", "Compte commun"], [proprio, noms[proprio]], [autre, noms[autre]]] as Array<[Payeur, string]>).map(([id, n]) =>
            <button key={id} type="button" className={`puce${id === "elle" ? " p-elle" : ""}`} aria-pressed={qui === id} onClick={() => { vibrer(4); setQui(id); }}>{n}</button>)}
        </div>
        {qui !== "commun" && <p className="aide-champ">Payé avec {qui === proprio ? "ton argent" : `l'argent de ${noms[qui]}`} : c'est noté dans Entre nous, pour que le compte commun le rende.</p>}
      </div>
      {/* Pour qui (V2, BU6) : à part de qui a payé. Le budget reste commun ; ça sert à filtrer le point du mois et la recherche. */}
      <div className="champ"><span className="lab">Pour qui</span>
        <div className="puces" role="group" aria-label="Pour qui">
          {([[undefined, "Nous deux"], [proprio, noms[proprio]], [autre, noms[autre]]] as Array<[Personne | undefined, string]>).map(([id, n]) =>
            <button key={id ?? "nous"} type="button" className={`puce${id === "elle" ? " p-elle" : ""}`} aria-pressed={pour === id} onClick={() => { vibrer(4); setPour(id); }}>{n}</button>)}
        </div>
      </div>
      {depense && !ticket && <button type="button" className="bouton-texte danger gauche" onClick={() => { onFermer(); retirerDepense(depense); }}>Retirer cette dépense</button>}
      <Pied onFermer={onFermer} libelle={depense ? "Enregistrer" : "Ajouter"} pret={pret} />
    </Feuille>
  );
}

/* ---------- Noter un vrai solde ---------- */

export function FeuilleSolde({ compte, onFermer }: { compte: CompteSolde; onFermer: () => void }) {
  const [texte, setTexte] = useState("");
  const c = lireMontant(texte);
  return (
    <Feuille titre={compte === "epargne" ? "Le solde de l'épargne" : compte === "commun" ? "Le solde du compte commun" : "Le solde du compte facture"} onFermer={onFermer} onValider={async () => { if (c === null) return; await noterSolde(compte, c); onFermer(); }}>
      <ChampMontant id="b-solde" valeur={texte} onChange={setTexte} focus refus={refusMontant(texte, c)} />
      <p className="aide-champ centre">Le chiffre que tu vois dans ta banque aujourd'hui.</p>
      <Pied onFermer={onFermer} libelle="Noter" pret={c !== null} />
    </Feuille>
  );
}

/* ---------- Le début d'un mois ---------- */

// Démarrer un mois un autre jour que le 25 (le salaire est arrivé plus tôt), ou le remettre au 25. Le jour proposé : aujourd'hui s'il est possible.
export function FeuilleDebut({ mois, today, onFermer }: { mois: string; today: string; onFermer: () => void }) {
  const d = debutDuMois(mois);
  const [jour, setJour] = useState(() => (!d.change && debutAccepte(mois, today) ? today : d.jour));
  const [refus, setRefus] = useState(false);
  const accepte = debutAccepte(mois, jour), pret = accepte && jour !== d.jour;
  return (
    <Feuille titre={`Début de ${nomMois(mois).toLowerCase()}`} onFermer={onFermer} onValider={async () => { if (!pret) return; vibrer(8); if (await demarrerMois(mois, jour)) onFermer(); else setRefus(true); }}>
      <p className="aide-champ">{nomMois(mois)} commence {d.change ? `le ${jourLong(d.jour)}, choisi à la main` : `le ${jourLong(d.jour)}, jour des salaires`}. Le salaire arrive un autre jour ? Choisis le jour où il est arrivé : le mois d'avant finira la veille, pour vous deux.</p>
      <div className="champ"><label className="lab" htmlFor="b-debut">Le premier jour</label>
        <input id="b-debut" className="saisie" type="date" value={jour} min={plusJours(d.habituel, -AVANCE_MAX)} max={plusJours(d.habituel, RETARD_MAX)} onChange={(e) => { setRefus(false); if (e.target.value) setJour(e.target.value); }} />
      </div>
      {(refus || (!accepte && jour !== d.jour)) && <p className="aide-champ" role="alert">Ce jour ne va pas : chaque mois garde au moins {JOURS_MIN} jours, entre {AVANCE_MAX} jours avant le {DEBUT} et {RETARD_MAX} jours après. Choisis un jour plus proche du {DEBUT}.</p>}
      {d.change && <button type="button" className="bouton-texte gauche" onClick={async () => { vibrer(8); if (await demarrerMois(mois, null)) onFermer(); else setRefus(true); }}>Revenir au {DEBUT}, comme d'habitude</button>}
      <Pied onFermer={onFermer} libelle="Démarrer ce jour-là" pret={pret} />
    </Feuille>
  );
}

/* ---------- Le demi 13e salaire ---------- */

const CHOIX_13: Array<[ChoixTreizieme, string, string]> = [
  ["mois", "Dans le mois", "Il s'ajoute à ce qui reste ce mois-ci."],
  ["epargne", "À l'épargne", "Il est mis de côté : ce qui reste ne bouge pas."],
  ["partage", "Moitié au commun", "La moitié part au compte commun (épargne et plaisir), l'autre moitié reste."],
];
// Le demi 13e salaire de l'un de vous : rien n'est ajouté tant que vous n'avez pas choisi quoi en faire.
export function FeuilleTreizieme({ qui, mois, nom, proprio, onFermer }: { qui: Personne; mois: string; nom: string; proprio: Personne; onFermer: () => void }) {
  const [texte, setTexte] = useState("");
  const [choix, setChoix] = useState<ChoixTreizieme | null>(null);
  const c = lireMontant(texte);
  const pret = c !== null && c > 0 && choix !== null;
  return (
    <Feuille titre={qui === proprio ? "Ton demi 13e salaire" : `Le demi 13e salaire de ${nom}`} onFermer={onFermer} onValider={async () => { if (!pret) return; vibrer(8); if (await ajouterTreizieme(qui, c, mois, choix, proprio)) onFermer(); }}>
      <ChampMontant id="b-13e" valeur={texte} onChange={setTexte} focus refus={refusMontant(texte, c, false)} />
      <p className="aide-champ centre">Le montant reçu, pour {nomMois(mois).toLowerCase()} seulement ({periode(mois)}).</p>
      <div className="champ"><span className="lab">Qu'en faire ?</span>
        <div className="puces" role="group" aria-label="Qu'en faire">
          {CHOIX_13.map(([k, libelle]) => <button key={k} type="button" className="puce" aria-pressed={choix === k} onClick={() => { vibrer(4); setChoix(k); }}>{libelle}</button>)}
        </div>
        <p className="aide-champ">{choix ? CHOIX_13.find(([k]) => k === choix)![2] : "Vous choisissez : rien n'est ajouté avant."}{choix === "partage" && c ? ` ${chf(Math.round(c / 2))} CHF au commun.` : ""}</p>
      </div>
      <Pied onFermer={onFermer} libelle="Ajouter" pret={pret} />
    </Feuille>
  );
}

/* ---------- Les catégories ---------- */

// Les catégories créées : les renommer (le nom d'une autre catégorie les fond ensemble) ou les retirer (leurs dépenses vont dans Frais divers).
export function FeuilleCategories({ categories, onFermer }: { categories: Categorie[]; onFermer: () => void }) {
  const creees = categories.filter((k) => !CATS_BASE.some((b) => b.id === k.id)).sort((a, b) => a.cree - b.cree);
  const [noms, setNoms] = useState<Record<string, string>>({});
  return (
    <Feuille titre="Les catégories" onFermer={onFermer}>
      <p className="aide-champ">Courses, Plaisir et Frais divers restent toujours. Écris le nom d'une autre catégorie pour fondre les deux ensemble.</p>
      {creees.length === 0 ? <p className="aide-champ">Pas encore de catégorie à vous. Elles se créent en notant une dépense, avec « Nouvelle ».</p> : (
        <ul className="budget-categories">{creees.map((k) => {
          const nom = noms[k.id] ?? k.nom, change = nom.trim() && nom.trim() !== k.nom;
          return (
            <li key={k.id}>
              <label className="vh" htmlFor={`b-cat-${k.id}`}>Nom de {k.nom}</label>
              <input id={`b-cat-${k.id}`} className="saisie" maxLength={30} enterKeyHint="done" value={nom} onChange={(e) => setNoms({ ...noms, [k.id]: e.target.value })} />
              <div className="budget-categories-boutons">
                {change && <button type="button" className="bouton petit" onClick={async () => { vibrer(8); if (await renommerCategorie(k.id, nom)) setNoms((x) => { const { [k.id]: _fait, ...reste } = x; return reste; }); }}>Renommer</button>}
                <button type="button" className="bouton-texte danger" onClick={() => { vibrer(8); retirerCategorie(k.id); }}>Retirer</button>
              </div>
            </li>
          );
        })}</ul>
      )}
      <div className="actions"><div className="droite"><button type="button" className="bouton" onClick={onFermer}>Fermer</button></div></div>
    </Feuille>
  );
}
