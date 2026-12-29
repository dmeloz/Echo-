import { CalendarDays, Camera, Check, Clock, Flag, Info, Repeat, User, X } from "pulsoicon-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { ajouter, type Brouillon } from "../data/actions";
import { ChoixNatif } from "./ChoixNatif";
import { comprendre, sansLus } from "../lib/comprendre";
import { auJour, heureFr, joursProposes, libelleJour } from "../lib/dates";
import { estEvenement } from "../lib/genre";
import { reduirePhoto } from "../lib/photos";
import { REPETES, type Noms, type Personne, type Qui, type Repete } from "../lib/types";

// L'id du champ : le bouton « Ajouter une tâche » de la barre du Duo le met en avant (focus pendant le toucher, sinon pas de clavier sur iPhone).
export const ID_AJOUT_RAPIDE = "ajout-rapide";

interface Props { noms: Noms; proprio: Personne; now: Date; onDetails: (pre: Brouillon, photos: Blob[]) => void }
type Panneau = "" | "jour" | "heure" | "qui" | "repete";
const HEURES = ["09:00", "12:00", "18:00"];
const majuscule = (x: string) => x[0].toUpperCase() + x.slice(1);

// Ajouter en une ligne, comme dans Rappels sur l'iPhone (iOS 27) : on touche, on tape, Entrée, c'est ajouté, et le champ reste ouvert pour la suivante.
// Le cadre autour de la ligne porte les précisions courantes (date, heure, pour qui, répéter, important, photo) ; le « i » ouvre la fiche complète.
// L'app lit seule le jour, l'heure, pour qui, et si c'est une tâche ou un événement (lib/genre.ts). Ce qui est choisi au doigt passe devant ce qui est lu.
export function AjoutRapide({ noms, proprio, now, onDetails }: Props) {
  const cadre = useRef<HTMLFormElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const choixPhoto = useRef<HTMLInputElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState("");
  const [note, setNote] = useState("");
  const [choisi, setChoisi] = useState<Partial<Brouillon>>({});
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [panneau, setPanneau] = useState<Panneau>("");
  const enPreparation = useRef<Array<Promise<Blob[]>>>([]); // les photos de ce brouillon encore en train d'être réduites
  const vignettes = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => vignettes.forEach((u) => URL.revokeObjectURL(u)), [vignettes]);

  const compris = comprendre(texte, noms, now, proprio);
  const lu = sansLus(compris);
  const reuni: Brouillon = { ...lu, note: note.trim(), ...choisi };
  // Un événement ne se répète pas dans Echo : une phrase qui se répète reste une tâche.
  const evt = choisi.evt ?? (!reuni.repete && estEvenement(reuni.titre, reuni.heure, reuni.jour === auJour(0, now)));
  const brouillon: Brouillon = { ...reuni, evt, repete: evt ? "" : reuni.repete, niveau: evt ? null : reuni.niveau, soir: !evt && !reuni.heure && reuni.jour === auJour(0, now) && reuni.soir ? true : undefined };

  const vider = () => { setTexte(""); setNote(""); setChoisi({}); setPhotos([]); setPanneau(""); enPreparation.current = []; };
  const fermer = () => { vider(); setOuvert(false); champ.current?.blur(); };
  const enregistrer = async () => {
    if (!texte.trim()) return;
    const garde = { texte, note, choisi, photos }, attendues = enPreparation.current;
    vider();
    try {
      // Une photo encore en préparation part avec sa tâche, jamais avec la suivante.
      if (attendues.length) garde.photos = [...photos, ...(await Promise.all(attendues)).flat()];
      await ajouter(brouillon, garde.photos);
    } catch {
      // Rien n'est perdu : ce qui était écrit revient dans la ligne.
      setTexte(garde.texte); setNote(garde.note); setChoisi(garde.choisi); setPhotos(garde.photos); setOuvert(true);
      toast("Pas enregistré. Le téléphone manque peut-être de place : libère un peu de stockage, puis réessaie.", { duration: 7000 });
    }
  };
  // Toucher ailleurs enregistre ce qui est écrit et referme la ligne (faire défiler la page ne compte pas : le toucher est alors annulé).
  const finir = useRef(() => {});
  useEffect(() => { finir.current = () => { void enregistrer(); setOuvert(false); setPanneau(""); champ.current?.blur(); }; });
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => { if (!cadre.current?.contains(e.target as Node)) finir.current(); };
    document.addEventListener("pointerup", dehors);
    return () => document.removeEventListener("pointerup", dehors);
  }, [ouvert]);

  // Les choix s'ouvrent sous la ligne : on la remonte, pour qu'ils ne soient pas sous le clavier.
  useEffect(() => { if (panneau) cadre.current?.scrollIntoView({ block: "start" }); }, [panneau]);

  const choisir = (x: Partial<Brouillon>, garder = false) => { setChoisi((c) => ({ ...c, ...x })); if (!garder) setPanneau(""); };
  const outil = (id: Panneau, icone: ReactNode, nom: string, valeur: string) => (
    <button type="button" className="ar-outil" aria-expanded={panneau === id} data-pose={!!valeur} aria-label={valeur ? `${nom} : ${valeur}` : nom} onClick={() => setPanneau(panneau === id ? "" : id)}>{icone}</button>
  );
  const puce = (actif: boolean, nom: string, onClick: () => void) => <button key={nom} type="button" className="puce" aria-pressed={actif} onClick={onClick}>{nom}</button>;
  const pourQui = (q: Qui) => (q === "nous" ? "Nous deux" : noms[q]);
  const outils: Panneau[] = evt ? ["jour", "heure", "qui"] : ["jour", "heure", "qui", "repete"];
  const autreJour = !joursProposes(now).some((j) => j.jour === brouillon.jour), autreHeure = !!brouillon.heure && !HEURES.includes(brouillon.heure);
  const taille = { size: 20, strokeWidth: 1.9 };

  return (
    <form ref={cadre} className={`ajout-rapide${ouvert ? " g ouvert" : ""}`} autoComplete="off"
      onSubmit={(e) => { e.preventDefault(); if (texte.trim()) { void enregistrer(); champ.current?.focus(); } else if (note.trim() || photos.length || enPreparation.current.length || Object.keys(choisi).length) champ.current?.focus(); else fermer(); }}
      onFocus={() => setOuvert(true)}
      // Un bouton du cadre ne prend pas le curseur : le clavier reste levé.
      onMouseDown={(e) => { if ((e.target as Element).closest("button")) e.preventDefault(); }}
      onKeyDown={(e) => { if (e.key === "Escape") fermer(); }}>
      <div className="ar-ligne">
        <span className="ar-rond" aria-hidden="true" />
        <label className="vh" htmlFor={ID_AJOUT_RAPIDE}>Ajouter une tâche ou un événement</label>
        <input id={ID_AJOUT_RAPIDE} ref={champ} className="saisie" maxLength={140} enterKeyHint="done"
          placeholder={ouvert ? "Dentiste jeudi 14 h" : "Ajouter une tâche"} value={texte} onChange={(e) => setTexte(e.target.value)} />
        {ouvert && <button type="button" className="rond-champ ar-details" aria-label="Tous les détails" onClick={async () => { const pre = texte.trim() ? brouillon : { ...brouillon, titre: "" }, attendues = enPreparation.current; fermer(); onDetails(pre, attendues.length ? [...photos, ...(await Promise.all(attendues)).flat()] : photos); }}><Info size={22} strokeWidth={1.9} /></button>}
      </div>
      {ouvert && <>
        <div className="ar-ligne ar-note">
          <label className="vh" htmlFor="ajout-note">Note</label>
          <input id="ajout-note" className="saisie" maxLength={1000} enterKeyHint="done" placeholder="Ajouter une note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {vignettes.length > 0 && <div className="photos">{vignettes.map((u, i) => (
          <span key={u} className="photo"><img src={u} alt="Nouvelle photo" />
            <button type="button" className="retirer" aria-label="Retirer la photo" onClick={() => setPhotos((l) => l.filter((_, k) => k !== i))}><X size={14} strokeWidth={2.4} /></button></span>
        ))}</div>}
        {texte.trim() && <div className="ar-lu">
          <button type="button" className="puce ar-genre" aria-label={evt ? "Événement. Toucher pour en faire une tâche" : "Tâche. Toucher pour en faire un événement"} onClick={() => choisir({ evt: !evt }, true)}>{evt ? "Événement" : "Tâche"}</button>
          <span>{[brouillon.soir ? "Ce soir" : libelleJour(brouillon.jour, now), brouillon.heure && heureFr(brouillon.heure), brouillon.qui !== proprio && pourQui(brouillon.qui), brouillon.repete && REPETES[brouillon.repete]].filter(Boolean).join(", ")}</span>
        </div>}
        {/* Une seule barre de verre ; la goutte glisse sous l'outil ouvert, comme dans les vues de l'Agenda. */}
        <div className="ar-pied">
          <div className="ar-outils" role="group" aria-label="Préciser" style={{ "--n": outils.length + (evt ? 1 : 2), "--i": Math.max(0, outils.indexOf(panneau)) } as CSSProperties}>
            {panneau && <i className="vues-goutte" aria-hidden="true" />}
            {outil("jour", <CalendarDays {...taille} />, "Date", choisi.jour || compris.lus?.jour ? libelleJour(brouillon.jour, now) : "")}
            {outil("heure", <Clock {...taille} />, "Heure", brouillon.heure ? heureFr(brouillon.heure) : "")}
            {outil("qui", <User {...taille} />, "Pour qui", brouillon.qui === proprio ? "" : pourQui(brouillon.qui))}
            {!evt && outil("repete", <Repeat {...taille} />, "Répéter", brouillon.repete ? majuscule(REPETES[brouillon.repete]) : "")}
            {!evt && <button type="button" className="ar-outil" aria-label="Important" aria-pressed={brouillon.niveau === 2} data-pose={brouillon.niveau === 2} onClick={() => choisir(brouillon.niveau === 2 ? { niveau: null } : { niveau: 2, evt: false }, true)}><Flag {...taille} /></button>}
            <button type="button" className="ar-outil" aria-label="Ajouter une photo" data-pose={photos.length > 0} onClick={() => choixPhoto.current?.click()}><Camera {...taille} /></button>
          </div>
          <input ref={choixPhoto} type="file" accept="image/*" multiple hidden aria-label="Choisir une photo" onChange={async (e) => {
            const fichiers = [...(e.target.files || [])];
            e.target.value = "";
            const lot = enPreparation.current, travail = Promise.all(fichiers.map((f) => reduirePhoto(f)));
            lot.push(travail);
            const reduites = await travail;
            if (enPreparation.current !== lot) return; // déjà parties avec leur tâche
            lot.splice(lot.indexOf(travail), 1);
            setPhotos((l) => [...l, ...reduites]);
          }} />
          <button type="submit" className="rond-champ plein" disabled={!texte.trim()} aria-label={texte.trim() ? `Ajouter « ${brouillon.titre} »` : "Ajouter"}><Check size={20} strokeWidth={2.4} animated={false} /></button>
        </div>
        {panneau && <div className="puces ar-panneau" data-choix={panneau}>
          {panneau === "jour" && <>
            {joursProposes(now).map((j) => puce(brouillon.jour === j.jour && !brouillon.soir, j.nom, () => choisir({ jour: j.jour, soir: undefined })))}
            <ChoixNatif id="ajout-date" type="date" nom="Autre date" valeur={brouillon.jour} texte={autreJour ? libelleJour(brouillon.jour, now) : "Autre date"} choisie={autreJour} onChange={(v) => v && choisir({ jour: v, soir: undefined }, true)} />
          </>}
          {panneau === "heure" && <>
            {puce(!brouillon.heure, "Sans heure", () => choisir({ heure: "" }))}
            {HEURES.map((h) => puce(brouillon.heure === h, heureFr(h), () => choisir({ heure: h, soir: undefined })))}
            <ChoixNatif id="ajout-heure" type="time" nom="Autre heure" valeur={brouillon.heure} texte={autreHeure ? heureFr(brouillon.heure) : "Autre heure"} choisie={autreHeure} onChange={(v) => choisir({ heure: v, soir: undefined }, true)} />
          </>}
          {panneau === "qui" && (["moi", "elle", "nous"] as Qui[]).map((q) => puce(brouillon.qui === q, pourQui(q), () => choisir({ qui: q })))}
          {panneau === "repete" && <>
            {puce(!brouillon.repete, "Jamais", () => choisir({ repete: "" }))}
            {(Object.keys(REPETES) as Array<Exclude<Repete, "">>).map((r) => puce(brouillon.repete === r, majuscule(REPETES[r]), () => choisir({ repete: r, evt: false })))}
          </>}
        </div>}
      </>}
    </form>
  );
}
