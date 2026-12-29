import { useLivre } from "../../lib/duo";
import { useLiveQuery } from "dexie-react-hooks";
import { Broom, Check, ChevronRight, Plus } from "pulsoicon-react";
import { useCallback, useEffect, useState } from "react";
import { db } from "../../data/db";
import { poserReglage, useReglage } from "../../data/hooks";
import { libelleJour } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import { autre, type Personne } from "../../lib/types";
import type { ContexteModule } from "../contrat";
import { ajouterCorvees, ajouterPacks, rangerFaits, rangerReparations } from "./actions";
import { LigneCorvee } from "./Corvee";
import { Domaines } from "./Domaines";
import { Entretien } from "./Entretien";
import { Papiers } from "./Papiers";
import { Repartir } from "./Repartir";
import { Pastilles } from "../../components/Pastille";
import { MOTS_BESOIN, NIVEAUX, PACK_PAPIERS, PACK_SAISON, PIECES_PACK, TOUT_LE_PACK, modeleDuPack, modelesDu, type Niveau, aFaire, depuis, enPause, autourDe, equilibre, jourDu, lireCorvee, minutesDe, parts, pieces, pour, pourMoi, textePause, type Corvee, type Equilibre as Parts, type Modele } from "./donnees";
import { enHaut } from "../../lib/defilement";

// Le premier jour (et « Ajouter depuis les packs ») : un niveau, puis on touche ce qui existe chez soi (V2, MA2).
// Ce qui est déjà dans la liste n'est pas doublé. Les deux packs en plus sont à part : rien n'est ajouté sans qu'on les touche.
function Depart({ existantes, onFini }: { existantes: string[]; onFini: () => void }) {
  const [niveau, setNiveau] = useState<Niveau>("standard");
  const pour = (n: Niveau) => modelesDu(n).map((m) => m.nom).filter((nom) => !existantes.includes(nom));
  const [choisis, setChoisis] = useState<string[]>(() => pour("standard"));
  const [saison, setSaison] = useState(false);
  const [papiers, setPapiers] = useState(false);
  const basculer = (nom: string) => setChoisis((c) => (c.includes(nom) ? c.filter((x) => x !== nom) : [...c, nom]));
  const n = choisis.length + (saison ? PACK_SAISON.length : 0);
  const commencer = () => {
    const modeles = choisis.map((nom) => modeleDuPack(nom, niveau)).filter((m): m is Modele => !!m);
    return ajouterPacks([...modeles, ...(saison ? PACK_SAISON : [])], papiers ? PACK_PAPIERS : []).then(onFini);
  };
  return (
    <div className="reglage-page maison-depart">
      <h2 className="reglage-titre">Chez vous, qu'est-ce qui revient ?</h2>
      <p className="phrase">Choisis un rythme, puis touche ce que vous faites déjà. Tout se change ensuite.</p>
      <div className="niveaux" role="radiogroup" aria-label="Le rythme de la maison">
        {NIVEAUX.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={niveau === x.id} className="niveau" onClick={() => { vibrer(); setNiveau(x.id); setChoisis(pour(x.id)); }}>
            <b>{x.nom}</b><span>{x.phrase}</span>
          </button>
        ))}
      </div>
      {PIECES_PACK.map((piece) => {
        const ici = TOUT_LE_PACK.filter((m) => m.piece === piece && !existantes.includes(m.nom));
        if (!ici.length) return null;
        return (
          <div className="champ" key={piece || "partout"}>
            <span className="lab">{piece || "Partout"}</span>
            <div className="rangee">{ici.map((m) => <button key={m.nom} type="button" className="puce" aria-pressed={choisis.includes(m.nom)} onClick={() => { vibrer(); basculer(m.nom); }}>{m.nom}</button>)}</div>
          </div>
        );
      })}
      <div className="champ">
        <span className="lab">En plus, si vous voulez</span>
        <div className="rangee">
          <button type="button" className="puce" aria-pressed={saison} onClick={() => { vibrer(); setSaison(!saison); }}>Saisons : radiateurs, balcon, détecteur de fumée</button>
          <button type="button" className="puce" aria-pressed={papiers} onClick={() => { vibrer(); setPapiers(!papiers); }}>Papiers : impôts, assurances, bail, pièces d'identité</button>
        </div>
      </div>
      <div className="rangee gouts-pied">
        <button type="button" className="bouton-texte" onClick={onFini}>Plus tard</button>
        <button type="button" className="bouton" disabled={!n && !papiers} onClick={commencer}>{n > 1 ? `Ajouter ${n} corvées` : n ? "Ajouter 1 corvée" : papiers ? "Ajouter les papiers" : "Choisis une corvée"}</button>
      </div>
    </div>
  );
}

const PARTIES = [["corvees", "Corvées"], ["entretien", "Entretien"], ["papiers", "Papiers"]] as const;

// La page Maison : les corvées, l'entretien et les papiers.
export function PageMaison(ctx: ContexteModule) {
  const { noms, proprio, now } = ctx;
  const livre = useLivre(); // iPhone Duo ouvert en paysage : deux pages côte à côte
  const toutes = useLiveQuery(() => db.maison_corvees.toArray(), [], undefined);
  const partie = useReglage<"corvees" | "entretien" | "papiers">("maisonPartie", "corvees");
  const faits = useLiveQuery(() => db.maison_faits.toArray(), [], []);
  const departVu = useReglage("maisonDepartVu", false);
  const montrerEquilibre = useReglage("maisonEquilibre", true);
  const objectif = useReglage<number>("maisonObjectif", 50);
  const [choisir, setChoisir] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [voirAutres, setVoirAutres] = useState(false);
  const [repartirOuvert, setRepartir] = useState(false);
  const fermerRepartir = useCallback(() => setRepartir(false), []);
  const [texte, setTexte] = useState("");
  useEffect(() => { rangerFaits().then(() => rangerReparations()).catch(() => {}); }, []);
  useEffect(() => { enHaut(); }, [partie]);

  if (toutes === undefined) return null;
  const corvees = toutes.filter((c) => !c.entretien);
  // Les parties : les mots posés sur la page, une goutte de verre glisse sous le mot choisi (comme l'Agenda).
  const choix = (
    <div className="agenda-barre">
      <div className="vues" role="tablist" aria-label="Partie de la maison" style={{ "--i": PARTIES.findIndex(([id]) => id === partie), "--n": PARTIES.length } as React.CSSProperties}>
        <span className="vues-goutte" aria-hidden="true" />
        {PARTIES.map(([id, nom]) => <button key={id} type="button" role="tab" aria-selected={partie === id} onClick={() => { vibrer(4); poserReglage("maisonPartie", id); }}>{nom}</button>)}
      </div>
    </div>
  );
  if (partie === "entretien") return <Entretien {...ctx} corvees={toutes} choix={choix} />;
  if (partie === "papiers") return <Papiers {...ctx} choix={choix} />;
  if (choisir || (!corvees.length && !departVu)) return <Depart existantes={toutes.map((c) => c.nom)} onFini={() => { poserReglage("maisonDepartVu", true); setChoisir(false); }} />;

  if (repartirOuvert) return <Repartir corvees={corvees} noms={noms} proprio={proprio} now={now} onQuitter={fermerRepartir} />;
  const e = equilibre(faits, now.getTime());
  const l_autre = autre(proprio);
  const dues = corvees.filter((c) => aFaire(c, now)).sort((a, b) => jourDu(a, now).localeCompare(jourDu(b, now)) || a.nom.localeCompare(b.nom));
  // « À faire » : ce qui est libre et ce qui est à moi. À part : ce qui est donné à l'autre.
  const miennes = dues.filter((c) => pourMoi(c, proprio, now)), siennes = dues.filter((c) => pour(c, now) === l_autre);
  const autres = corvees.filter((c) => !aFaire(c, now)).sort((a, b) => jourDu(a, now).localeCompare(jourDu(b, now)) || a.nom.localeCompare(b.nom));
  const min = miennes.reduce((s, c) => s + minutesDe(c.taille), 0);
  const p = parts(e);

  const ligne = (c: Corvee, sous: string) => <LigneCorvee key={c.id} c={c} sous={sous} ouvert={ouvert === c.id} onOuvrir={setOuvert} noms={noms} proprio={proprio} now={now} />;
  // L'app retient qui l'a faite : « il y a 8 jours par Sarah ». Une corvée donnée à moi le dit.
  const qui = (p?: Personne) => (p ? (p === proprio ? "toi" : noms[p]) : "");
  const sousDue = (c: Corvee) => [pour(c, now) === proprio ? "pour toi" : c.piece, [depuis(c, now), c.fait && c.par ? `par ${qui(c.par)}` : ""].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const ajouter = () => { const lu = lireCorvee(texte); if (!lu) return; ajouterCorvees([lu]); setTexte(""); };
  // Plus tard : le jour où elle revient, ou « en pause jusqu'en avril » hors de sa saison.
  const plusTard = (c: Corvee) => (enPause(c, now) ? textePause(c, now) : libelleJour(jourDu(c, now), now).toLowerCase());
  // La fraîcheur pièce par pièce (V2, MA1) : une barre qui se vide doucement, jamais un compteur de retard.
  const parPiece = pieces(corvees, now);

  // L'ajout, les domaines et l'équilibre : sous les corvées ; sur l'iPhone Duo ouvert en paysage, au bas de la page de gauche.
  const bas = <>
      {corvees.length > 0 && (
        <form className="g ajout-courses" autoComplete="off" onSubmit={(ev) => { ev.preventDefault(); ajouter(); }}>
          <label className="vh" htmlFor="ajout-corvee">Ajouter une corvée</label>
          <input id="ajout-corvee" enterKeyHint="done" maxLength={80} placeholder="Ajouter : « litière tous les 2 jours »" value={texte} onChange={(ev) => setTexte(ev.target.value)} />
          {texte.trim() && <button type="submit" className="rond-champ plein" aria-label="Ajouter la corvée"><Plus size={20} strokeWidth={2.4} /></button>}
        </form>
      )}
      {corvees.length > 0 && (
        <div className="rangee repartir-pied">
          {corvees.some((c) => c.qui !== "moi" && c.qui !== "elle") && <button type="button" className="bouton second" onClick={() => { vibrer(); setRepartir(true); }}>Répartir la semaine</button>}
          <button type="button" className="bouton-texte" onClick={() => setChoisir(true)}>Ajouter depuis les packs</button>
        </div>
      )}
      {corvees.length > 0 && <Domaines noms={noms} proprio={proprio} />}
      {montrerEquilibre && e.moi + e.elle > 0 && <Equilibre e={e} p={p} objectif={objectif} noms={noms} proprio={proprio} />}
  </>;

  return (
    <>
      {choix}
      <div className="volet v-g">
      {corvees.length === 0 ? (
        <section className="g vide">
          <span className="vide-icone" aria-hidden="true"><Broom size={24} strokeWidth={1.8} animated={false} /></span>
          <h2>Pas encore de corvées</h2>
          <p>Choisis celles qui reviennent chez vous : l'app montre quand c'est le moment de les refaire.</p>
          <button type="button" className="bouton" onClick={() => setChoisir(true)}>Choisir dans la liste</button>
        </section>
      ) : (
        <p className="phrase">
          {miennes.length ? <><b>{miennes.length > 1 ? `${miennes.length} choses à faire` : "1 chose à faire"}</b> aujourd'hui, {min} minutes en tout.</> : <><b>Rien à faire</b> aujourd'hui.</>}
          {siennes.length > 0 && ` ${noms[l_autre]} en a ${siennes.length}.`}
        </p>
      )}
      {parPiece.length > 1 && (
        <section className="g fraicheur" aria-labelledby="lab-fraicheur">
          <span className="lab" id="lab-fraicheur">Pièce par pièce</span>
          <ul>
            {parPiece.map((x) => (
              <li key={x.piece} className={`b${x.besoin}`}>
                <span>{x.piece}</span>
                <span className="fraicheur-barre" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0.04, x.f)})` }} /></span>
                <small>{MOTS_BESOIN[x.besoin]}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {livre && bas}
      </div>
      <div className="volet v-d">
      {miennes.length > 0 && <section className="g liste-stock corvees"><span className="lab">C'est le moment</span><ul>{miennes.map((c) => ligne(c, sousDue(c)))}</ul></section>}
      {siennes.length > 0 && <section className="g liste-stock corvees"><span className="lab">Pour {noms[l_autre]}</span><ul>{siennes.map((c) => ligne(c, sousDue(c)))}</ul></section>}
      {autres.length > 0 && (
        <section className="g liste-stock corvees">
          <button type="button" className="stock-ligne corvees-autres" aria-expanded={voirAutres} onClick={() => setVoirAutres(!voirAutres)}>
            <span className="tuile-icone" aria-hidden="true"><Check size={18} strokeWidth={2} animated={false} /></span>
            <b>{autres.length > 1 ? `${autres.length} autres peuvent attendre` : "1 autre peut attendre"}<small>{autres.slice(0, 2).map((c) => `${c.nom} ${plusTard(c)}`).join(", ")}{autres.length > 2 ? "…" : ""}</small></b>
            <ChevronRight size={18} strokeWidth={2} animated={false} />
          </button>
          {voirAutres && <ul>{autres.map((c) => ligne(c, plusTard(c)))}</ul>}
        </section>
      )}
      {!livre && bas}
      </div>
    </>
  );
}

// L'équilibre autour de ce que vous avez convenu (V2, MA6) : une seule barre, le repère au milieu = votre objectif,
// le point = où vous en êtes sur 4 semaines. Une phrase neutre ; les minutes de chacun seulement à un toucher.
function Equilibre({ e, p, objectif, noms, proprio }: { e: Parts; p: Parts; objectif: number; noms: ContexteModule["noms"]; proprio: Personne }) {
  const [detail, setDetail] = useState(false);
  const l_autre = autre(proprio);
  const { ecart, equilibre: tient } = autourDe(e, objectif, proprio);
  const vise = proprio === "moi" ? objectif : 100 - objectif;
  const heures = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}` : `${min} min`);
  // Le point part du milieu : vers la personne qui en a fait plus que convenu. Jamais collé au bord.
  const pos = Math.max(6, Math.min(94, 50 - ecart));
  const phrase = tient ? "Ces 4 semaines, c'est équilibré, comme convenu." : `Ces 4 semaines, ça penche vers ${ecart > 0 ? "toi" : noms[l_autre]}.`;
  return (
    <button type="button" className="equilibre" aria-expanded={detail} onClick={() => setDetail((d) => !d)}>
      <span className="equilibre-phrase">{phrase}</span>
      <span className="equilibre-ligne" aria-hidden="true">
        <Pastilles qui={proprio} noms={noms} deco />
        <span className="equilibre-barre"><span className="equilibre-repere" /><i style={{ left: `${pos}%` }} className={tient ? "" : "penche"} /></span>
        <Pastilles qui={l_autre} noms={noms} deco />
      </span>
      {detail && <small>Objectif : {vise} % pour toi, {100 - vise} % pour {noms[l_autre]}. Fait : {heures(e[proprio])} pour toi, {heures(e[l_autre])} pour {noms[l_autre]} ({p[proprio]} % et {p[l_autre]} %). Les corvées faites à deux comptent pour chacun.</small>}
    </button>
  );
}
