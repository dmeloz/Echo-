import { Camera, FileUp } from "pulsoicon-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ajouterTout } from "../../data/actions";
import { nomDe, useReglage, useTaches } from "../../data/hooks";
import { auJour, heureFr, libelleJour } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import { ErreurLecture } from "../../lib/lecture";
import { autre, type Noms, type Personne, type Qui } from "../../lib/types";
import type { DocumentLu } from "../../../supabase/functions/lire-agenda/nettoyer";
import { Coche } from "../../components/Coche";
import { MAX_TEXTE, brouillonDe, corriger, dejaLa, lignesDe, lireDocument, type Ligne } from "./lireDocument";
import { enHaut } from "../../lib/defilement";

// Le bouton de l'Agenda. Il n'existe que si Echo peut lire (téléphone relié au foyer, ou code écrit).
export function BoutonDocument({ onOuvrir }: { onOuvrir: () => void }) {
  const code = useReglage<string>("codeEcho", "").trim();
  const actif = useReglage("assistantEcho", true);
  const relie = !!useReglage<unknown>("foyer", null);
  if (!actif || (!code && !relie)) return null;
  return (
    <button type="button" className="bouton-texte gauche photo-module" onClick={onOuvrir}>
      <FileUp size={17} strokeWidth={1.9} autoAnimated={false} />Ajouter depuis un document (photo, PDF, texte)
    </button>
  );
}

interface Props { noms: Noms; proprio: Personne; now: Date; onHoraires: () => void; onFini: (jour?: string) => void; retour: { current: (() => boolean) | null } }

// Sous-page de l'Agenda, en deux temps : choisir le document, puis vérifier ce qu'Echo y a lu. Rien n'est ajouté avant le bouton du bas.
// retour : l'Agenda y lit « un pas en arrière » ; pendant la vérification, ce pas revient au choix du document.
export function PageDocument({ noms, proprio, now, onHoraires, onFini, retour }: Props) {
  const [lu, setLu] = useState<DocumentLu | null>(null);
  const [lit, setLit] = useState(false);
  const [erreur, setErreur] = useState("");
  const [texte, setTexte] = useState("");
  const photo = useRef<HTMLInputElement>(null), fichier = useRef<HTMLInputElement>(null);
  const present = useRef(true);
  useEffect(() => { present.current = true; return () => { present.current = false; }; }, []);
  useEffect(() => {
    retour.current = () => { if (!lu) return false; setLu(null); return true; };
    return () => { retour.current = null; };
  }, [retour, lu]);

  const lire = async (source: File | string | undefined) => {
    if (!source || lit) return;
    setLit(true); setErreur("");
    try {
      const d = await lireDocument(source);
      if (!present.current) return;
      if (d.lignes.length || d.fiche_horaires) { vibrer(12); setLu(d); }
      else setErreur(d.remarque || "Je n'ai trouvé aucune date dans ce document.");
    } catch (e) {
      if (present.current) setErreur(e instanceof ErreurLecture ? e.message : "La lecture n'a pas abouti. Réessaie.");
    } finally { if (present.current) setLit(false); }
  };
  const recu = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; void lire(f); };

  if (lu?.fiche_horaires && !lu.lignes.length) return (
    <div className="reglage-page">
      <h2 className="reglage-titre">C'est une fiche d'horaires</h2>
      <p className="ticket-note" role="status">Echo la lit dans Mes horaires : il trouve ta ligne et remplit le mois avec tes codes.</p>
      <button type="button" className="bouton" onClick={onHoraires}>Ouvrir Mes horaires</button>
    </div>
  );
  if (lu) return <Verifier lu={lu} noms={noms} proprio={proprio} now={now} onFini={onFini} />;
  return (
    <div className="reglage-page">
      <h2 className="reglage-titre">Ajouter depuis un document</h2>
      <p className="ticket-tete">Une convocation, un programme, une lettre de l'école : Echo relève les dates, tu vérifies, puis tu ajoutes.</p>
      <button type="button" className={`bouton-photo${lit ? " lit" : ""}`} disabled={lit} onClick={() => photo.current?.click()}>
        <Camera size={22} strokeWidth={1.9} play={lit} />
        <span><b>{lit ? "Echo lit le document…" : "Prendre en photo"}</b><small>{lit ? "Ça peut prendre une demi-minute." : "Bien à plat, avec toute la page."}</small></span>
      </button>
      <button type="button" className="bouton-texte gauche photo-module" disabled={lit} onClick={() => fichier.current?.click()}>
        <FileUp size={17} strokeWidth={1.9} autoAnimated={false} />Choisir une photo ou un PDF
      </button>
      <input ref={photo} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} onChange={recu} />
      <input ref={fichier} type="file" accept="image/*,application/pdf" hidden tabIndex={-1} onChange={recu} />
      <p className={erreur ? "ticket-note alerte" : "vh"} role="status">{erreur || (lit ? "Echo lit le document." : "")}</p>
      <form className="g doc-texte" onSubmit={(e) => { e.preventDefault(); void lire(texte.trim()); }}>
        <div className="champ">
          <label htmlFor="doc-texte">Ou colle le texte d'un mail</label>
          <textarea id="doc-texte" name="texte" className="saisie" rows={4} maxLength={MAX_TEXTE} value={texte} onChange={(e) => setTexte(e.target.value)} />
        </div>
        <button type="submit" className="bouton petit" disabled={lit || !texte.trim()}>Lire ce texte</button>
      </form>
      <p className="note-donnees">Le document part à l'IA d'Echo pour être lu. Echo ne le garde pas.</p>
    </div>
  );
}

// Les champs qui s'ouvrent en bas de la liste remontent au-dessus du bouton collé.
const montrer = (e: HTMLElement | null) => e?.scrollIntoView({ block: "nearest" });

function Verifier({ lu, noms, proprio, now, onFini }: { lu: DocumentLu; noms: Noms; proprio: Personne; now: Date; onFini: (jour?: string) => void }) {
  const today = auJour(0, now);
  const taches = useTaches();
  const [choix, setLignes] = useState<Ligne[] | null>(null);
  const [ouverte, setOuverte] = useState<number | null>(null);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => { enHaut(); }, []);
  if (!taches) return null;
  const lignes = choix ?? lignesDe(lu, taches, today, proprio);
  const changer = (id: number, f: (l: Ligne) => Ligne) => setLignes(lignes.map((l) => (l.id === id ? f(l) : l)));
  const gardees = lignes.filter((l) => l.garde && l.titre.trim());
  const aVerifier = gardees.filter((l) => !l.sur).length;
  const quis: Qui[] = [proprio, autre(proprio), "nous"];
  const enregistrer = async () => {
    setEnvoi(true);
    try {
      const ds = gardees.map((l) => brouillonDe(l, today));
      await ajouterTout(ds);
      vibrer(12);
      onFini(ds.map((d) => d.jour).filter((j) => j >= today).sort()[0]);
    } catch {
      setEnvoi(false);
      toast("Pas enregistré. Libère un peu de place sur le téléphone, puis réessaie.", { duration: 7000 });
    }
  };
  const quand = (l: Ligne) => libelleJour(l.jour, now) + (l.jour.slice(0, 4) !== today.slice(0, 4) ? ` ${l.jour.slice(0, 4)}` : "")
    + (l.jusquau ? ` au ${libelleJour(l.jusquau, now).toLowerCase()}` : "") + (l.heure ? `, ${heureFr(l.heure)}${l.fin ? ` à ${heureFr(l.fin)}` : ""}` : "");

  return (
    <div className="reglage-page ticket">
      <h2 className="reglage-titre">Ce qu'Echo a lu</h2>
      <p className="ticket-tete">{aVerifier ? `${aVerifier} date${aVerifier > 1 ? "s" : ""} à vérifier. ` : ""}Touche une ligne pour la corriger.</p>
      {lu.remarque && <p className="ticket-note" role="status">{lu.remarque}</p>}
      {lu.ecartees > 0 && <p className="ticket-note" role="status">{lu.ecartees === 1 ? "Une ligne n'a pas été reprise" : `${lu.ecartees} lignes n'ont pas été reprises`} : pas de date claire, ou document trop long. Regarde l'original.</p>}
      <ul className="g liste-ticket">
        {lignes.map((l) => {
          const etat = [(l.jusquau || l.jour) < today ? "déjà passé" : "", dejaLa(l, taches) ? "déjà dans l'Agenda" : "", l.sur ? "" : "à vérifier"].filter(Boolean).join(", ");
          return (
            <li key={l.id} className={`doc-ligne${l.garde ? "" : " non"}`}>
              <button type="button" className={`case${l.garde ? " cochee" : ""}`} role="checkbox" aria-checked={l.garde} aria-label={`Garder ${l.titre}`} onClick={() => changer(l.id, (x) => ({ ...x, garde: !x.garde }))}>{l.garde && <Coche />}</button>
              <button type="button" className="ticket-nom doc-nom" aria-expanded={ouverte === l.id} onClick={() => setOuverte(ouverte === l.id ? null : l.id)}>
                <b>{l.titre || "Sans titre"}</b>
                <span>{quand(l)}</span>
                {etat && <span className={l.sur ? undefined : "doc-doute"}>{etat.charAt(0).toUpperCase() + etat.slice(1)}</span>}
              </button>
              <button type="button" className="puce doc-qui" disabled={!l.garde} aria-label={`${l.titre} : ${nomDe(noms, l.qui)}. Toucher pour changer.`} onClick={() => changer(l.id, (x) => ({ ...x, qui: quis[(quis.indexOf(x.qui) + 1) % quis.length] }))}>{l.qui === "nous" ? "Nous" : noms[l.qui]}</button>
              {ouverte === l.id && (
                <div className="doc-champs" ref={montrer}>
                  <input className="saisie" aria-label="Titre" maxLength={80} value={l.titre} onChange={(e) => changer(l.id, (x) => corriger(x, { titre: e.target.value }))} />
                  <div className="echo-retouches">
                    <label className="puce">Le <input type="date" max="2099-12-31" value={l.jour} onChange={(e) => { const jour = e.target.value; if (jour) changer(l.id, (x) => corriger(x, { jour })); }} /></label>
                    <label className="puce">À <input type="time" value={l.heure} onChange={(e) => changer(l.id, (x) => corriger(x, { heure: e.target.value }))} /></label>
                  </div>
                  {(l.lieu || l.note) && <p>{[l.lieu, l.note].filter(Boolean).join(". ")}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="ticket-pied">
        <button type="button" className="bouton" disabled={envoi || !gardees.length} onClick={enregistrer}>
          {gardees.length ? `Ajouter ${gardees.length} à l'Agenda` : "Coche au moins une ligne"}
        </button>
      </div>
    </div>
  );
}
