import { useLiveQuery } from "dexie-react-hooks";
import { Camera, ChevronLeft } from "pulsoicon-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { libelleJour } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import { Coche } from "../../components/Coche";
import { db } from "../../data/db";
import { LIEUX, montant, type LectureTicket, type Rangement } from "./donnees";
import { ErreurTicket, dejaRange, formatsConnus, jourDuTicket, lireTicket, rangerTicket } from "./ticket";
import { enHaut } from "../../lib/defilement";

// Le bouton du ticket : ouvre l'appareil photo, envoie la photo à Echo, rend la lecture. Petit dans le Stock, un lien sous les courses.
export function PhotoTicket({ onLu, forme = "grand" }: { onLu: (lu: LectureTicket) => void; forme?: "grand" | "petit" | "lien" }) {
  const [lit, setLit] = useState(false);
  // Un long ticket se lit en une minute ou plus : au bout de 15 secondes, on le dit, pour ne pas laisser croire à une panne.
  const [longue, setLongue] = useState(false);
  useEffect(() => {
    if (!lit) return;
    const t = setTimeout(() => setLongue(true), 15_000);
    return () => { clearTimeout(t); setLongue(false); };
  }, [lit]);
  const attente = longue ? "Encore un instant, le ticket est long…" : "Echo lit le ticket…";
  const champ = useRef<HTMLInputElement>(null);
  const lire = async (fichier: File | undefined) => {
    if (!fichier) return;
    setLit(true);
    try { onLu(await lireTicket(fichier)); }
    catch (e) { toast(e instanceof ErreurTicket ? e.message : "La lecture n'a pas abouti. Réessaie.", { duration: 7000 }); }
    finally { setLit(false); if (champ.current) champ.current.value = ""; }
  };
  return (
    <>
      {forme === "petit" ? (
        <button type="button" className="puce" disabled={lit} aria-label={lit ? attente : "Prendre le ticket en photo"} onClick={() => champ.current?.click()}>
          <Camera size={18} strokeWidth={1.9} play={lit} /><span aria-live="polite">{lit ? (longue ? "Encore un instant…" : "Echo lit…") : "Ticket"}</span>
        </button>
      ) : forme === "lien" ? (
        <button type="button" className="bouton-texte lien-ticket" disabled={lit} onClick={() => champ.current?.click()}>
          <Camera size={17} strokeWidth={2} play={lit} />{lit ? attente : "Cocher avec le ticket de caisse"}
        </button>
      ) : (
        <button type="button" className={`bouton-photo${lit ? " lit" : ""}`} disabled={lit} onClick={() => champ.current?.click()}>
          <Camera size={22} strokeWidth={1.9} play={lit} />
          <span><b>{lit ? attente : "Prendre le ticket en photo"}</b>
            <small>{lit ? (longue ? "Jusqu'à une minute et demie pour un grand ticket. Garde Echo ouvert." : "Ça prend quelques secondes.") : "Echo remplit le stock et coche les courses."}</small></span>
        </button>
      )}
      <input ref={champ} type="file" accept="image/*" capture="environment" hidden onChange={(e) => lire(e.target.files?.[0])} />
    </>
  );
}

const RANGEMENTS: Array<{ id: Rangement; nom: string }> = [...LIEUX, { id: "aucun", nom: "Pas au stock" }];

// Ce qu'Echo a lu : on décoche ce qui est faux, on corrige l'endroit d'un toucher, puis « Ranger ».
// finir : le ticket pris quand tout était coché finit aussi les courses (un seul Annuler pour les deux).
export function ApercuTicket({ lu, now, onFini, finir = false }: { lu: LectureTicket; now: Date; onFini: () => void; finir?: boolean }) {
  // demande : le ticket n'écrit pas la quantité de cette ligne, Echo la demandera (« Combien ? ») avant de ranger.
  const [lignes, setLignes] = useState(() => lu.lignes.map((l, i) => ({ ...l, id: i, garde: true, demande: !l.qte })));
  const [envoi, setEnvoi] = useState(false);
  const parti = useRef(false); // deux touches rapides ne rangent pas deux fois
  const [etape, setEtape] = useState<"liste" | "combien">("liste");
  // Ce que tu as répondu la dernière fois pour ces produits est déjà rempli (tant que tu n'as rien écrit toi-même).
  useEffect(() => {
    let vivant = true;
    void formatsConnus(lu.lignes).then((f) => { if (vivant) setLignes((ls) => ls.map((l) => (l.demande && !l.qte && f[l.id] ? { ...l, qte: f[l.id], dit: true } : l))); });
    return () => { vivant = false; };
  }, [lu]);
  const deja = useLiveQuery(() => dejaRange(lu), [lu], false);
  // Le retour : de « Combien ? » vers la liste, de la liste vers la Cuisine.
  const retour = useCallback(() => { if (etape === "combien") setEtape("liste"); else onFini(); }, [etape, onFini]);
  useEffect(() => {
    addEventListener("echo-retour", retour);
    return () => removeEventListener("echo-retour", retour);
  }, [retour]);
  useEffect(() => { enHaut(); }, [etape]);

  const gardees = lignes.filter((l) => l.garde);
  // Ce qu'Echo demande : ce qui va au stock et dont le ticket ne dit pas la quantité.
  const aDemander = gardees.filter((l) => l.demande && l.lieu !== "aucun");
  // Ce qui reste à cocher : un article déjà coché au magasin ne se coche pas une deuxième fois.
  const aCocher = useLiveQuery(async () => new Set((await db.cuisine_courses.toArray()).filter((a) => !a.fait).map((a) => a.nom.replace(/\s+/g, " ").trim())), [], new Set<string>());
  const auStock = gardees.filter((l) => l.lieu !== "aucun").length, coches = gardees.filter((l) => l.course && aCocher.has(l.course)).length;
  const changer = (id: number, x: Partial<(typeof lignes)[number]>) => setLignes((ls) => ls.map((l) => (l.id === id ? { ...l, ...x } : l)));
  const suivant = (r: Rangement) => RANGEMENTS[(RANGEMENTS.findIndex((x) => x.id === r) + 1) % RANGEMENTS.length].id;
  const ranger = async () => {
    if (parti.current) return;
    parti.current = true;
    setEnvoi(true);
    try { await rangerTicket(lu, gardees.map((l) => ({ ...l, qte: l.qte.replace(/\s+/g, " ").trim() })), now, finir); vibrer(12); onFini(); }
    catch { parti.current = false; setEnvoi(false); toast("Pas enregistré. Libère un peu de place sur le téléphone, puis réessaie."); }
  };
  const tete = [lu.magasin, libelleJour(jourDuTicket(lu, now), now).toLowerCase(), lu.total ? montant(lu.total, lu.monnaie) : ""].filter(Boolean).join(", ");

  const libelleRanger = `Ranger${auStock ? ` ${auStock} au stock` : ""}${coches ? `, cocher ${coches}` : ""}`;

  if (etape === "combien") return (
    <div className="reglage-page ticket">
      <button type="button" className="retour" onClick={retour}><ChevronLeft size={20} strokeWidth={2.2} />Ton ticket</button>
      <h2 className="reglage-titre" id="titre-combien">Combien ?</h2>
      <p className="ticket-tete">Le ticket ne le dit pas pour {aDemander.length === 1 ? "ce produit" : `ces ${aDemander.length} produits`}. Echo retient ta réponse pour la prochaine fois.</p>
      <form className="g liste-ticket liste-combien" aria-labelledby="titre-combien" onSubmit={(e) => e.preventDefault()}>
        {aDemander.map((l, i) => (
          <div key={l.id} className="ligne-combien">
            <label htmlFor={`combien-${l.id}`}>{l.nom}</label>
            <input id={`combien-${l.id}`} type="text" value={l.qte} maxLength={20} placeholder="6, 1 kg, 500 g…" autoComplete="off" autoCapitalize="none" enterKeyHint={i < aDemander.length - 1 ? "next" : "done"}
              onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); const suite = aDemander[i + 1]; if (suite) document.getElementById(`combien-${suite.id}`)?.focus(); else e.currentTarget.blur(); }}
              onChange={(e) => changer(l.id, { qte: e.target.value, dit: true })} />
          </div>
        ))}
      </form>
      <p className="note-donnees">Un nombre pour ce qui se compte (6, 10), un poids ou une taille pour le reste (1 kg, 500 g). Laisse vide ce que tu ne veux pas compter.</p>
      <div className="ticket-pied">
        <button type="button" className="bouton" disabled={envoi || !gardees.length} onClick={ranger}>{libelleRanger}</button>
      </div>
    </div>
  );

  return (
    <div className="reglage-page ticket">
      <button type="button" className="retour" onClick={retour}><ChevronLeft size={20} strokeWidth={2.2} />Cuisine</button>
      <h2 className="reglage-titre">Ton ticket</h2>
      <p className="ticket-tete">{tete}</p>
      {deja && <p className="ticket-note alerte" role="status">Ce ticket a déjà été rangé (même magasin, même jour, même total).</p>}
      {lu.remarque && <p className="ticket-note" role="status">{lu.remarque}</p>}
      <ul className="g liste-ticket">
        {lignes.map((l) => (
          <li key={l.id} className={l.garde ? "" : "non"}>
            <button type="button" className={`case${l.garde ? " cochee" : ""}`} role="checkbox" aria-checked={l.garde} aria-label={`Garder ${l.nom}`} onClick={() => changer(l.id, { garde: !l.garde })}>{l.garde && <Coche />}</button>
            <div className="ticket-nom">
              <b>{l.nom}{l.qte.trim() && <i> {l.qte.trim()}</i>}</b>
              <span>{[l.lu ? `lu « ${l.lu} »` : "", l.prix ? montant(l.prix, lu.monnaie) : "", l.course && l.garde && aCocher.has(l.course) ? "coche « " + l.course + " »" : "", l.sur ? "" : "à vérifier"].filter(Boolean).join(", ")}</span>
            </div>
            <button type="button" className={`puce lieu-ticket${l.lieu === "aucun" ? " aucun" : ""}`} disabled={!l.garde} aria-label={`Rangement de ${l.nom} : ${RANGEMENTS.find((r) => r.id === l.lieu)!.nom}. Toucher pour changer.`} onClick={() => changer(l.id, { lieu: suivant(l.lieu), place: true })}>
              {RANGEMENTS.find((r) => r.id === l.lieu)!.nom}
            </button>
          </li>
        ))}
      </ul>
      <p className="note-donnees">Décoche ce qui n'est pas à toi, touche l'endroit pour le changer. Pour le frais, Echo estime la date à manger avant. La photo n'est pas gardée.</p>
      <div className="ticket-pied">
        {aDemander.length
          ? <button type="button" className="bouton" disabled={envoi} onClick={() => setEtape("combien")}>Tout y est, continuer</button>
          : <button type="button" className="bouton" disabled={envoi || !gardees.length} onClick={ranger}>{libelleRanger}</button>}
      </div>
    </div>
  );
}
