import { ChevronLeft } from "pulsoicon-react";
import { useEffect } from "react";
import { auJour, plusJours } from "../lib/dates";
import { phraseDe, type Horaire } from "../lib/horaires";
import { aHorairesFixes } from "../lib/fixes";
import { REGLAGE_SEMAINE_VUE, lundiQuiVient, momentsLibres, phraseMoments } from "../lib/momentsLibres";
import { poserReglage, nomDe } from "../data/hooks";
import type { Module } from "../modules/contrat";
import type { Noms, Personne, Tache } from "../lib/types";

// « La semaine à venir » (V2, VD4) : le rituel facultatif du dimanche. Cinq minutes à deux pour regarder la semaine
// qui vient (le travail, nos moments libres, ce qui coince, puis ce que chaque module a à dire), et c'est tout :
// rien à remplir, et « Passer » sur l'accueil le range jusqu'au dimanche suivant sans rien demander.
const court = (jour: string) => new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }).replace(".", "");
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

interface Props { taches: Tache[]; horaires: Horaire[]; noms: Noms; proprio: Personne; now: Date; modules: Module[]; onFermer: () => void; onAller: (id: string) => void; onOuvrir: (t: Tache) => void }

export function SemaineAVenir({ taches, horaires, noms, proprio, now, modules, onFermer, onAller, onOuvrir }: Props) {
  const today = auJour(0, now), du = lundiQuiVient(now);
  const jours = Array.from({ length: 7 }, (_, i) => plusJours(du, i));
  const au = jours[6];
  useEffect(() => {
    addEventListener("echo-retour", onFermer);
    return () => removeEventListener("echo-retour", onFermer);
  }, [onFermer]);
  const finir = () => { poserReglage(REGLAGE_SEMAINE_VUE, today); onFermer(); };

  // Le travail : jour par jour pour qui a des horaires qui changent ; une phrase pour des horaires fixes.
  const personnes = ["moi", "elle"] as Personne[];
  const changeants = personnes.filter((p) => !aHorairesFixes(noms, p));
  const fixes = personnes.filter((p) => aHorairesFixes(noms, p));
  const code = (p: Personne, j: string) => horaires.find((h) => h.qui === p && h.jour === j)?.code;
  const manquants = changeants.filter((p) => jours.some((j) => !code(p, j)));
  const libres = phraseMoments(momentsLibres(horaires, taches, jours, now), now, 7);

  // Ce qui coince : ce qui est en retard (pas un rendez-vous), le plus ancien d'abord.
  const enRetard = taches.filter((t) => !t.fait && !t.ex && !t.evt && t.jour < today).sort((a, b) => a.jour.localeCompare(b.jour));
  // La charge de la semaine : combien de choses pour chacun (ce qui est à deux compte pour les deux).
  const semaine = taches.filter((t) => !t.fait && !t.ex && t.jour >= du && t.jour <= au);
  const pour = (p: Personne) => semaine.filter((t) => t.qui === p).length;
  const aDeux = semaine.filter((t) => t.qui === "nous").length;
  const blocs = modules.filter((m) => m.Semaine && m.etat === "construit");

  return (
    <div className="reglage-page semaine-a-venir">
      <button type="button" className="retour" onClick={onFermer}><ChevronLeft size={20} strokeWidth={2.2} />Aujourd'hui</button>
      <h2 className="reglage-titre">La semaine à venir</h2>
      <p className="sav-chapeau">Du {court(du)} au {court(au)}. Cinq minutes à deux, si vous voulez : rien à remplir.</p>

      <section className="sav-bloc" aria-labelledby="sav-travail">
        <span className="lab" id="sav-travail">Le travail</span>
        {changeants.length > 0 && (
          <ul className="sav-jours">
            {jours.map((j) => (
              <li key={j}>
                <b>{court(j)}</b>
                <span>{changeants.map((p) => {
                  const c = code(p, j), nomme = changeants.length > 1 || p !== proprio;
                  const texte = c ? phraseDe(c) : "Pas encore noté";
                  return <span key={p} className={c ? `jr-travail${p === proprio ? "" : " de-lautre"} code-${c.toLowerCase()}` : "jr-travail sav-manque"}>{nomme ? `${noms[p]}, ${texte.replace(/^./, (x) => x.toLowerCase())}` : texte}</span>;
                })}</span>
              </li>
            ))}
          </ul>
        )}
        {fixes.map((p) => {
          const feries = jours.filter((j) => code(p, j) === "FER");
          return <p key={p}>{p === proprio ? "Tes horaires habituels" : `${noms[p]} : ses horaires habituels`}{feries.length ? `, sauf ${feries.map((j) => court(j)).join(" et ")} (férié)` : ""}.</p>;
        })}
        {manquants.length > 0 && <p className="aide-champ">{manquants.map((p) => (p === proprio ? "Tes horaires" : `Les horaires de ${noms[p]}`)).join(" et ")} ne sont pas encore tous notés (Agenda, Mes horaires).</p>}
      </section>

      <section className="sav-bloc" aria-labelledby="sav-libres">
        <span className="lab" id="sav-libres">Nos moments libres</span>
        <p>{libres ? `Libres tous les deux : ${libres}.` : manquants.length ? "Il manque des horaires pour le dire." : "Pas de moment libre à deux cette semaine, d'après vos horaires et vos rendez-vous."}</p>
      </section>

      <section className="sav-bloc" aria-labelledby="sav-coince">
        <span className="lab" id="sav-coince">Ce qui coince</span>
        <p>{semaine.length ? `Cette semaine : ${pluriel(pour(proprio), "chose")} pour toi, ${pour(proprio === "moi" ? "elle" : "moi")} pour ${noms[proprio === "moi" ? "elle" : "moi"]}${aDeux ? `, ${aDeux} à deux` : ""}.` : "Rien de prévu pour l'instant cette semaine."}</p>
        {enRetard.length > 0 ? (
          <>
            <p>{enRetard.length > 1 ? `${enRetard.length} choses sont en retard :` : "Une chose est en retard :"}</p>
            <ul className="sav-retards">
              {enRetard.slice(0, 3).map((t) => <li key={t.id}><button type="button" className="bouton-texte" onClick={() => onOuvrir(t)}>{t.titre}</button><small>{nomDe(noms, t.qui)}</small></li>)}
            </ul>
            {enRetard.length > 3 && <p className="aide-champ">Et {enRetard.length - 3} autre{enRetard.length > 4 ? "s" : ""}.</p>}
          </>
        ) : <p>Rien en retard.</p>}
      </section>

      {blocs.map((m) => { const S = m.Semaine!; return <S key={m.id} noms={noms} proprio={proprio} now={now} jour={du} aller={onAller} ouvrir={onOuvrir} />; })}

      <div className="sav-pied">
        <button type="button" className="bouton" onClick={finir}>C'est bon pour cette semaine</button>
      </div>
    </div>
  );
}
