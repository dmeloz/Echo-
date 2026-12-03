import { ChevronLeft, ChevronRight } from "pulsoicon-react";
import { useState } from "react";
import { changerHoraire } from "../../data/actions";
import { useHoraires } from "../../data/hooks";
import { auJour } from "../../lib/dates";
import { vibrer } from "../../lib/gestes";
import { bilanMois, classeCode, CODES, ENTETES, nomMois, CODES_COURANTS, CODES_RARES, decalageLundi, heuresDe, joursDuMois, moisVoisin, phraseDe, type Code } from "../../lib/horaires";
import type { Personne } from "../../lib/types";

// Changer le code d'un jour après coup (un imprévu) : les codes en petites pastilles, celui du jour est marqué.
export function ChoixCode({ actuel, onChoisir }: { actuel?: Code; onChoisir: (c: Code) => void }) {
  return (
    <div className="choix-code" role="group" aria-label="Nouvel horaire">
      {[...CODES_COURANTS, ...CODES_RARES].map((c) => (
        <button key={c} type="button" className={classeCode(c)} aria-pressed={actuel === c} title={heuresDe(c) || CODES[c].libelle} onClick={() => { vibrer(6); onChoisir(c); }}>{CODES[c].court}</button>
      ))}
    </div>
  );
}

// Mon mois : la feuille figée, pour regarder. On ne peut rien changer par erreur : toucher un jour montre ses heures,
// et « Mon horaire a changé » corrige ce jour-là seulement. La saisie du mois entier est sur un écran à part.
export function FeuilleMois({ proprio, now, mois, onMois, onEntrer }: { proprio: Personne; now: Date; mois: string; onMois: (mois: string) => void; onEntrer: () => void }) {
  const today = auJour(0, now);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [change, setChange] = useState(false);
  const miens = useHoraires().filter((h) => h.qui === proprio);
  const parJour = new Map(miens.map((h) => [h.jour, h]));
  const jours = joursDuMois(mois);
  const b = bilanMois(miens, mois);
  const rempli = b.saisis > 0;
  const leMois = nomMois(mois).split(" ")[0].toLowerCase();
  const aller = (n: number) => { onMois(moisVoisin(mois, n)); setChoisi(null); setChange(false); };
  const vu = choisi ? parJour.get(choisi) : undefined;
  const dateVue = choisi ? new Date(choisi + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : "";

  return (
    <section className="g horaires feuille-mois" aria-labelledby="lab-feuille">
      <div className="mois-tete">
        <button type="button" className="rond-petit" aria-label="Mois précédent" onClick={() => aller(-1)}><ChevronLeft size={20} strokeWidth={2} /></button>
        <h2 id="lab-feuille">{nomMois(mois)}</h2>
        <button type="button" className="rond-petit" aria-label="Mois suivant" onClick={() => aller(1)}><ChevronRight size={20} strokeWidth={2} /></button>
      </div>
      <p className="bilan-mois">
        {rempli
          ? <>{b.travail} jour{b.travail > 1 ? "s" : ""} de travail{b.heures ? ` (${String(b.heures).replace(".", ",")} h)` : ""}{b.repos ? `, ${b.repos} de repos` : ""}{b.vacances ? `, ${b.vacances} de vacances` : ""}{b.conges ? `, ${b.conges} de congé` : ""}.</>
          : `Tes horaires de ${leMois} ne sont pas encore entrés.`}
      </p>

      <div key={mois} className="grille-mois" role="group" aria-label={`Mes horaires de ${nomMois(mois)}`}>
        {ENTETES.map((e, i) => <span key={i} className="gm-entete" aria-hidden="true">{e}</span>)}
        {Array.from({ length: decalageLundi(mois) }).map((_, i) => <span key={"v" + i} aria-hidden="true" />)}
        {jours.map((j) => {
          const h = parJour.get(j);
          const c = h?.code;
          const libelle = new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" });
          return (
            <button key={j} type="button" aria-pressed={choisi === j}
              className={`gm-jour${c ? " " + classeCode(c) : ""}${j === today ? " auj" : ""}${h?.change ? " change" : ""}${j < today ? " passe" : ""}`}
              onClick={() => { vibrer(4); setChange(false); setChoisi(choisi === j ? null : j); }}
              aria-label={`${libelle} : ${c ? phraseDe(c) : "rien"}${h?.change ? ", changé" : ""}`}>
              <span>{Number(j.slice(8))}</span>{c && <b>{CODES[c].court}</b>}
            </button>
          );
        })}
      </div>

      {choisi && (
        <div className="jour-vu">
          <p role="status">
            <b>{dateVue.charAt(0).toUpperCase() + dateVue.slice(1)}</b>
            <span>{vu ? phraseDe(vu.code) : "Rien d'entré ce jour-là."}{vu?.change ? " · changé" : ""}</span>
          </p>
          {change
            ? <ChoixCode actuel={vu?.code} onChoisir={(c) => { void changerHoraire(proprio, choisi, c); setChange(false); }} />
            : <button type="button" className="bouton-texte" onClick={() => setChange(true)}>{vu ? "Mon horaire a changé" : "Mettre un horaire"}</button>}
        </div>
      )}

      <button type="button" className={rempli ? "bouton-texte" : "bouton"} onClick={onEntrer}>
        {rempli ? `Refaire tout ${leMois}` : `Entrer ${leMois}`}
      </button>
    </section>
  );
}
