import { useLiveQuery } from "dexie-react-hooks";
import { Camera, X } from "pulsoicon-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { focusFeuille } from "../lib/focusFeuille";
import { useSensFeuille } from "../lib/largeur";
import { trembler } from "../lib/gestes";
import { comprendre, type Compris, type Lecture } from "../lib/comprendre";
import { auJour, iso, libelleJour, nouvelId } from "../lib/dates";
import { Pastilles } from "./Pastille";
import { reduirePhoto } from "../lib/photos";
import { db, type Photo } from "../data/db";

const AUCUNE: Photo[] = [];
import { NIVEAUX, niveauPropose } from "../lib/importance";
import { REPETES, type Niveau, type Noms, type Personne, type Qui, type Repete, type Tache } from "../lib/types";
import { ajouter, modifier, supprimer, type Brouillon } from "../data/actions";

interface Props { ouverte: boolean; tache: Tache | null; pre: Compris | null; noms: Noms; proprio: Personne; onFermer: () => void }

// La feuille du bas pour ajouter ou modifier une tâche (Vaul : on peut la tirer vers le bas pour la fermer).
// Qui y a pensé, qui l'a faite (V2, LI5) : la pastille et une phrase au passé neutre. Rien n'est compté ni comparé.
function QuiAFait({ t, noms, proprio }: { t: Tache; noms: Noms; proprio: Personne }) {
  const today = auJour();
  const quand = (jour: string) => (jour === today ? "aujourd'hui" : libelleJour(jour).toLowerCase());
  // Sur son propre téléphone : « Tu l'as… » (jamais « par toi »). Une tâche qui revient garde l'auteur de la série,
  // mais pas de date : la copie est créée en cochant la précédente, sa date ne dit pas quand l'idée est venue.
  const e = t.evt ? "" : "e";
  const quandAjout = t.repete ? "" : ` ${quand(iso(new Date(t.cree)))}`;
  const lignes: Array<[Personne, string]> = [];
  if (t.par) lignes.push([t.par, t.par === proprio ? `Tu l'as ajouté${e}${quandAjout}` : `Ajouté${e} par ${noms[t.par]}${quandAjout ? "," + quandAjout : ""}`]);
  if (t.fait && t.faitPar) lignes.push([t.faitPar, t.faitPar === proprio ? `Tu l'as fait${e} ${quand(t.faitLe ?? today)}` : `Fait${e} par ${noms[t.faitPar]}, ${quand(t.faitLe ?? today)}`]);
  if (!lignes.length) return null;
  return <ul className="qui-a-fait">{lignes.map(([p, texte]) => <li key={texte}><Pastilles qui={p} noms={noms} deco />{texte}</li>)}</ul>;
}

export function FeuilleTache({ ouverte, tache, pre, noms, proprio, onFermer }: Props) {
  const sens = useSensFeuille();
  const vide: Brouillon = { titre: "", jour: auJour(), heure: "", qui: proprio, niveau: null, repete: "", note: "" };
  const [b, setB] = useState<Brouillon>(vide);
  const [sur, setSur] = useState(false);
  const [nouvelleEtape, setNouvelleEtape] = useState("");
  const [photosAjoutees, setPhotosAjoutees] = useState<Blob[]>([]);
  const [photosRetirees, setPhotosRetirees] = useState<string[]>([]); // retirées pour de bon seulement à « Enregistrer »
  const [envoi, setEnvoi] = useState(false);
  // V2 (AU4) : en écrivant une nouvelle tâche, le jour, l'heure et pour qui se lisent dans le titre, au fil de la frappe.
  // ignorer : les morceaux touchés (« mardi » redevient du texte) ; aLaMain : les champs choisis au doigt, que la lecture ne change plus ;
  // depart : ce que la feuille montrait à l'ouverture, où un champ revient quand son mot disparaît du titre.
  const [ignorer, setIgnorer] = useState<ReadonlySet<Lecture>>(new Set());
  const [aLaMain, setALaMain] = useState<ReadonlySet<keyof Brouillon>>(new Set());
  const [depart, setDepart] = useState<Brouillon>(vide);
  const photosEnregistrees = useLiveQuery(() => (tache ? db.photos.where("tacheId").equals(tache.id).sortBy("cree") : []), [tache?.id]) ?? AUCUNE;
  const urls = useMemo(() => ({
    anciennes: photosEnregistrees.map((p) => ({ id: p.id, url: URL.createObjectURL(p.blob) })),
    nouvelles: photosAjoutees.map((b) => URL.createObjectURL(b)),
  }), [photosEnregistrees, photosAjoutees]);
  useEffect(() => () => { urls.anciennes.forEach((u) => URL.revokeObjectURL(u.url)); urls.nouvelles.forEach((u) => URL.revokeObjectURL(u)); }, [urls]);

  useEffect(() => {
    if (!ouverte) return;
    const base = tache ?? { ...vide, ...(pre || {}) };
    const debut: Brouillon = { titre: base.titre, jour: base.jour, heure: base.heure || "", qui: base.qui, niveau: base.niveau ?? null, repete: base.repete || "", note: base.note || "", etapes: base.etapes ? [...base.etapes] : [], evt: !!base.evt, fin: base.fin ?? "", soir: !!base.soir && !base.heure && !base.evt };
    setB(debut); setDepart(debut); setIgnorer(new Set()); setALaMain(new Set());
    setSur(false); setNouvelleEtape(""); setPhotosAjoutees([]); setPhotosRetirees([]); setEnvoi(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouverte, tache, pre]);

  const maj = (x: Partial<Brouillon>) => setB((d) => ({ ...d, ...x }));
  // Un choix fait au doigt reste : la lecture du titre ne le change plus.
  const majMain = (x: Partial<Brouillon>) => { setALaMain((m) => new Set([...m, ...(Object.keys(x) as Array<keyof Brouillon>)])); maj(x); };
  const lire = (titre: string, ign: ReadonlySet<Lecture>) => (!tache && titre.trim() ? comprendre(titre, noms, undefined, proprio, ign) : null);
  const lu0 = lire(b.titre, ignorer);
  // Seuls les mots dont la valeur est vraiment dans la feuille quittent le titre : un champ choisi au doigt (ou un titre
  // pré-rempli jamais réécrit) garde son mot dans le texte, et il n'est pas montré comme lu.
  const pasPris = lu0?.lus ? (Object.keys(lu0.lus) as Lecture[]).filter((q) =>
    q === "jour" ? b.jour !== lu0.jour : q === "heure" ? (lu0.heure ? b.heure !== lu0.heure : !!b.heure || !b.soir)
      : q === "qui" ? b.qui !== lu0.qui : q === "repete" ? b.repete !== lu0.repete : b.niveau !== lu0.niveau) : [];
  const lu = pasPris.length ? lire(b.titre, new Set([...ignorer, ...pasPris])) : lu0;
  const ecrireTitre = (titre: string, ign = ignorer) => {
    const l = lire(titre, ign), lus = l?.lus ?? {};
    setB((d) => {
      const n: Brouillon = { ...d, titre };
      if (tache) return n;
      const poser = <K extends keyof Brouillon>(k: K, v: Brouillon[K]) => { if (!aLaMain.has(k)) n[k] = v; };
      poser("jour", lus.jour ? l!.jour : depart.jour);
      poser("heure", lus.heure ? l!.heure : depart.heure);
      poser("soir", lus.heure ? !!l!.soir : depart.soir);
      poser("qui", lus.qui ? l!.qui : depart.qui);
      poser("repete", lus.repete || (lus.jour && l!.repete) ? l!.repete : depart.repete);
      poser("niveau", lus.niveau ? l!.niveau : depart.niveau);
      return n;
    });
  };
  const today = auJour(), demain = auJour(1);
  const autreJour = b.jour !== today && b.jour !== demain;
  const propose = niveauPropose({ titre: b.titre, jour: b.jour, heure: b.heure });
  const puce = (actif: boolean, onClick: () => void, texte: string, extra = "") => (
    <button type="button" className={`puce ${extra}`} aria-pressed={actif} onClick={onClick}>{texte}</button>
  );

  return (
    <Drawer.Root open={ouverte} onOpenChange={(o) => { if (!o) onFermer(); }} repositionInputs direction={sens}>
      <Drawer.Portal>
        <Drawer.Overlay className="feuille-fond" />
        <Drawer.Content className="feuille" aria-describedby={undefined} {...focusFeuille}>
          <div className="feuille-defile">
            <div className="poignee" aria-hidden="true" />
            <form className={b.evt ? "feuille-evt" : undefined} onSubmit={async (e) => {
              e.preventDefault();
              const formulaire = e.currentTarget;
              const etapes = [...(b.etapes || []), ...(nouvelleEtape.trim() ? [{ id: nouvelId(), texte: nouvelleEtape.trim(), fait: false }] : [])];
              // Les mots lus (« mardi », « 9 h ») quittent le titre : ils sont devenus le jour et l'heure.
              const titre = lu?.lus ? lu.titre : b.titre.trim();
              const d = { ...b, titre, note: b.note.trim(), etapes, evt: !!b.evt, fin: b.evt && b.heure && (b.fin ?? "") > b.heure ? b.fin : "", soir: !b.evt && !b.heure && b.soir ? true : undefined };
              if (!d.titre || envoi) return;
              setEnvoi(true);
              try {
                if (tache) await modifier(tache.id, d, photosAjoutees, photosRetirees); else await ajouter(d, photosAjoutees);
                onFermer();
              } catch {
                // Rien n'est perdu : la feuille reste ouverte avec ce qui a été écrit.
                setEnvoi(false);
                trembler(formulaire);
                toast("Pas enregistré. Le téléphone manque peut-être de place : libère un peu de stockage (ou retire une photo), puis réessaie.", { duration: 7000 });
              }
            }}>
              <Drawer.Title asChild><h2>{b.evt ? (tache ? "Modifier l'événement" : "Nouvel événement") : (tache ? "Modifier la tâche" : "Nouvelle tâche")}</h2></Drawer.Title>
              {tache?.ical?.serie && <p className="aide-champ">Cet événement se répète dans iCloud : change-le dans l'app Calendrier, il suivra ici.</p>}
              {tache && <QuiAFait t={tache} noms={noms} proprio={proprio} />}
              <div className="champ"><label htmlFor="f-titre">Quoi</label>
                <input className="saisie" id="f-titre" required maxLength={140} enterKeyHint="done" value={b.titre} onChange={(e) => ecrireTitre(e.target.value)} autoFocus={!tache && !pre} />
                {/* Ce que la feuille a lu dans le titre, mot pour mot : le toucher le laisse dans le texte (V2, AU4). */}
                {lu?.lus && (
                  <div className="lus" aria-live="polite"><span>Lu :</span>
                    {(Object.entries(lu.lus) as Array<[Lecture, string]>).map(([q, mot]) => (
                      <button key={q} type="button" className="lu" aria-label={`« ${mot} » : le laisser dans le titre`} onClick={() => { const ign = new Set([...ignorer, q]); setIgnorer(ign); ecrireTitre(b.titre, ign); }}>
                        {mot}<X size={12} strokeWidth={2.6} animated={false} />
                      </button>
                    ))}
                  </div>
                )}</div>

              <div className="champ"><span className="lab">C'est</span>
                <div className="puces">
                  {puce(!b.evt, () => maj({ evt: false }), "Une tâche")}
                  {puce(!!b.evt, () => maj({ evt: true, repete: "", soir: false }), "Un événement")}
                </div></div>

              <div className="champ"><span className="lab">Quand</span>
                <div className="puces">
                  {puce(b.jour === today && !b.soir, () => majMain({ jour: today, soir: false }), "Aujourd'hui")}
                  {/* V2 (AU3) : « Ce soir », le panier du soir d'Aujourd'hui (pas d'heure inventée). */}
                  {!b.evt && puce(b.jour === today && !!b.soir, () => majMain({ jour: today, soir: true, heure: "" }), "Ce soir")}
                  {puce(b.jour === demain, () => majMain({ jour: demain, soir: false }), "Demain")}
                  <span className="puce" data-choisie={autreJour}><label className="vh" htmlFor="f-date">Autre jour</label>
                    <input type="date" id="f-date" value={b.jour} onChange={(e) => e.target.value && majMain({ jour: e.target.value, soir: false })} /></span>
                </div></div>

              <div className="champ"><span className="lab">Heure</span>
                <div className="puces">
                  {puce(!b.heure, () => majMain({ heure: "" }), "Sans heure")}
                  <span className="puce" data-choisie={!!b.heure}><label className="vh" htmlFor="f-time">Choisir l'heure</label>
                    <input type="time" id="f-time" value={b.heure} onChange={(e) => majMain({ heure: e.target.value || "", ...(e.target.value ? { soir: false } : {}) })} /></span>
                  {b.evt && b.heure && <span className="puce" data-choisie={!!b.fin}><label htmlFor="f-fin">Fin</label>
                    <input type="time" id="f-fin" value={b.fin ?? ""} onChange={(e) => maj({ fin: e.target.value || "" })} /></span>}
                </div></div>

              <div className="champ"><span className="lab">Pour qui</span>
                <div className="puces">
                  {(["moi", "elle", "nous"] as Qui[]).map((q) => puce(b.qui === q, () => majMain({ qui: q }), q === "nous" ? "Nous deux" : noms[q], q === "elle" ? "p-elle" : ""))}
                </div></div>

              <div className="champ seul-tache"><span className="lab">Importance</span>
                <div className="puces">
                  {puce(b.niveau === null, () => majMain({ niveau: null }), `Proposée : ${NIVEAUX[propose].toLowerCase()}`)}
                  {([2, 1, 0] as Niveau[]).map((n) => puce(b.niveau === n, () => majMain({ niveau: n }), NIVEAUX[n], n === 2 ? "p-imp" : ""))}
                </div>
                <p className="aide-champ">« Proposée » : l'app choisit avec une règle simple (heure proche, facture, rendez-vous…). L'assistant IA prendra le relais plus tard.</p>
              </div>

              <div className="champ seul-tache"><span className="lab">Répéter</span>
                <div className="puces">
                  {puce(b.repete === "", () => majMain({ repete: "" }), "Non")}
                  {(Object.keys(REPETES) as Array<Exclude<Repete, "">>).map((v) => puce(b.repete === v, () => majMain({ repete: v }), REPETES[v][0].toUpperCase() + REPETES[v].slice(1)))}
                </div></div>

              <div className="champ seul-tache"><span className="lab">Étapes</span>
                {(b.etapes || []).length > 0 && (
                  <ul className="etapes">
                    {(b.etapes || []).map((e) => (
                      <li key={e.id} className={e.fait ? "fait" : undefined}>
                        <label><input type="checkbox" checked={e.fait} onChange={() => maj({ etapes: b.etapes!.map((x) => (x.id === e.id ? { ...x, fait: !x.fait } : x)) })} /><span>{e.texte}</span></label>
                        <button type="button" className="retirer" aria-label={`Retirer l'étape ${e.texte}`} onClick={() => maj({ etapes: b.etapes!.filter((x) => x.id !== e.id) })}><X size={16} strokeWidth={2.2} /></button>
                      </li>
                    ))}
                  </ul>
                )}
                <input className="saisie" id="f-etape" placeholder="Ajouter une étape, puis Entrée" enterKeyHint="enter" value={nouvelleEtape} onChange={(e) => setNouvelleEtape(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    const texte = nouvelleEtape.trim();
                    if (texte) { maj({ etapes: [...(b.etapes || []), { id: nouvelId(), texte, fait: false }] }); setNouvelleEtape(""); }
                  }} />
              </div>

              <div className="champ"><span className="lab">Photos</span>
                <div className="photos">
                  {urls.anciennes.filter((p) => !photosRetirees.includes(p.id)).map((p) => (
                    <span key={p.id} className="photo"><a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt="Photo de la tâche" /></a>
                      <button type="button" className="retirer" aria-label="Retirer la photo" onClick={() => setPhotosRetirees((l) => [...l, p.id])}><X size={14} strokeWidth={2.4} /></button></span>
                  ))}
                  {urls.nouvelles.map((u, i) => (
                    <span key={u} className="photo"><img src={u} alt="Nouvelle photo" />
                      <button type="button" className="retirer" aria-label="Retirer la photo" onClick={() => setPhotosAjoutees((l) => l.filter((_, k) => k !== i))}><X size={14} strokeWidth={2.4} /></button></span>
                  ))}
                  <label className="ajout-photo"><Camera size={22} strokeWidth={2} /><span>Ajouter</span>
                    <input type="file" accept="image/*" multiple className="vh" onChange={async (e) => {
                      const fichiers = [...(e.target.files || [])];
                      e.target.value = "";
                      const reduites = await Promise.all(fichiers.map((f) => reduirePhoto(f)));
                      setPhotosAjoutees((l) => [...l, ...reduites]);
                    }} /></label>
                </div>
              </div>

              <div className="champ"><label htmlFor="f-note">Note</label>
                <textarea className="saisie" id="f-note" maxLength={1000} placeholder="Un détail, un numéro, une adresse…" value={b.note} onChange={(e) => maj({ note: e.target.value })} /></div>

              <div className="actions">
                {tache && <button type="button" className={`bouton danger${sur ? " sur" : ""}`} onClick={() => {
                  if (!sur) { setSur(true); return; }
                  onFermer(); supprimer(tache.id);
                }}>{sur ? "Touche encore" : "Supprimer"}</button>}
                <div className="droite">
                  <button type="button" className="bouton second" onClick={onFermer}>Annuler</button>
                  <button type="submit" className="bouton" disabled={envoi}>{tache ? "Enregistrer" : "Ajouter"}</button>
                </div>
              </div>
            </form>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
