import { Check } from "pulsoicon-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ajouter } from "../data/actions";
import { nomDe } from "../data/hooks";
import { comprendre, sansLus, type Compris } from "../lib/comprendre";
import { auJour, heureFr, libelleJour } from "../lib/dates";
import { estEvenement } from "../lib/genre";
import type { Noms, Personne } from "../lib/types";

// L'id du champ : le bouton « Ajouter une tâche » de la barre du Duo le met en avant (focus pendant le toucher, sinon pas de clavier sur iPhone).
export const ID_AJOUT_RAPIDE = "ajout-rapide";

interface Props { noms: Noms; proprio: Personne; now: Date; onPlusOptions: (pre: Compris) => void }

// Ajouter en une ligne, comme dans Rappels sur l'iPhone : on touche, on tape, Entrée, c'est ajouté, et le champ reste ouvert pour la suivante.
// L'app lit seule le jour, l'heure, pour qui, et si c'est une tâche ou un événement (lib/genre.ts) ; un toucher sur le mot le change.
// Tout le reste (étapes, note, photos, répétition à la main) est derrière « Plus d'options », dans la feuille habituelle.
export function AjoutRapide({ noms, proprio, now, onPlusOptions }: Props) {
  const champ = useRef<HTMLInputElement>(null);
  const [texte, setTexte] = useState("");
  const [actif, setActif] = useState(false);
  // Le genre choisi à la main pour cette phrase (null : celui que l'app propose).
  const [genre, setGenre] = useState<boolean | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const lu = texte.trim() ? comprendre(texte, noms, now, proprio) : null;
  const evt = lu ? genre ?? estEvenement(lu.titre, lu.heure) : false;

  const brouillon = (): Compris | null => lu && { ...sansLus(lu), evt, repete: evt ? "" : lu.repete, soir: evt ? undefined : lu.soir };
  const enregistrer = async () => {
    const d = brouillon();
    if (!d?.titre || envoi) return;
    setEnvoi(true);
    try {
      await ajouter({ ...d, note: "" });
      setTexte(""); setGenre(null);
      champ.current?.focus(); // le clavier reste là pour la suivante
    } catch {
      toast("Pas enregistré. Le téléphone manque peut-être de place : libère un peu de stockage, puis réessaie.", { duration: 7000 });
    } finally { setEnvoi(false); }
  };
  const plus = () => {
    const d = brouillon() ?? { titre: "", jour: auJour(0, now), heure: "", qui: proprio, repete: "", niveau: null };
    setTexte(""); setGenre(null); champ.current?.blur();
    onPlusOptions(d);
  };

  const quand = lu ? [libelleJour(lu.jour, now), lu.heure ? heureFr(lu.heure) : lu.soir && !evt ? "ce soir" : "", lu.qui !== proprio ? (lu.qui === "nous" ? "à deux" : "pour " + nomDe(noms, lu.qui)) : ""].filter(Boolean).join(", ") : "";
  return (
    <form className={`ajout-rapide${actif || texte ? " g ouvert" : ""}`} autoComplete="off"
      onSubmit={(e) => { e.preventDefault(); void enregistrer(); }}
      onFocus={() => setActif(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setActif(false); }}>
      <label className="vh" htmlFor={ID_AJOUT_RAPIDE}>Ajouter une tâche ou un événement</label>
      <span className="ar-plus" aria-hidden="true" />
      <input id={ID_AJOUT_RAPIDE} ref={champ} className="saisie" maxLength={140} enterKeyHint="done"
        placeholder={actif ? "Dentiste jeudi 14 h, lait, appeler maman…" : "Ajouter une tâche"} value={texte}
        onChange={(e) => { setTexte(e.target.value); if (!e.target.value.trim()) setGenre(null); }}
        onKeyDown={(e) => { if (e.key === "Escape") { setTexte(""); champ.current?.blur(); } }} />
      {texte.trim() && (
        <button type="submit" className="rond-champ plein" disabled={!lu?.titre || envoi}
          aria-label={lu ? `Ajouter « ${lu.titre} », ${evt ? "événement" : "tâche"}, ${quand.toLowerCase()}` : "Ajouter"}>
          <Check size={20} strokeWidth={2.4} animated={false} />
        </button>
      )}
      {(actif || texte) && (
        <div className="ar-lu" aria-live="polite">
          {lu && <>
            <button type="button" className="puce" aria-pressed={evt} onClick={() => setGenre(!evt)}
              aria-label={evt ? "C'est un événement. Toucher pour en faire une tâche" : "C'est une tâche. Toucher pour en faire un événement"}>
              {evt ? "Événement" : "Tâche"}
            </button>
            <span className="ar-quand">{quand}</span>
          </>}
          <button type="button" className="bouton-texte ar-options" onClick={plus}>Plus d'options</button>
        </div>
      )}
    </form>
  );
}
