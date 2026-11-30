import { CalendarDays } from "pulsoicon-react";
import { CarteVivante } from "../../components/CarteVivante";
import { useHoraires, useTaches } from "../../data/hooks";
import { CODES, heuresDe } from "../../lib/horaires";
import { sansDoublons } from "../../lib/doublons";
import { auJour, heureFr, minutes } from "../../lib/dates";
import type { ContexteModule } from "../contrat";
import { dansCombien } from "./semaine";

// La carte vivante de l'Agenda : la prochaine chose à heure fixe aujourd'hui, avec un compte à rebours qui avance.
export function CarteAgenda({ proprio, now, aller, ouvrir }: ContexteModule) {
  const { taches, horaires } = sansDoublons(useTaches() ?? [], useHoraires());
  const today = auJour(0, now), demain = auJour(1, now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const miennes = taches.filter((t) => !t.fait && (t.qui === proprio || t.qui === "nous"));
  // Un rendez-vous en cours compte encore jusqu'à sa fin ; une tâche, jusqu'à 15 minutes après son heure.
  const suivante = miennes
    .filter((t) => t.jour === today && t.heure && (t.evt && t.fin ? minutes(t.fin) : minutes(t.heure) + 15) > nowMin)
    .sort((a, b) => minutes(a.heure) - minutes(b.heure))[0];
  const nbDemain = miennes.filter((t) => t.jour === demain).length;
  // Demain n'est pas « libre » un jour de travail : l'horaire passe devant le compte des choses.
  const codeDemain = horaires.find((h) => h.qui === proprio && h.jour === demain)?.code;
  const choses = nbDemain ? `${nbDemain} chose${nbDemain > 1 ? "s" : ""}` : "";
  const travailDemain = codeDemain && CODES[codeDemain].travail ? `travail ${heuresDe(codeDemain) || CODES[codeDemain].libelle.toLowerCase()}` : "";
  const ligneDemain = travailDemain ? `Demain : ${[travailDemain, choses].filter(Boolean).join(" · ")}` : choses ? `Demain : ${choses}` : "Demain est libre";
  const ecart = suivante ? minutes(suivante.heure) - nowMin : Infinity;
  return (
    <CarteVivante id="planning" titre="Agenda" Icone={CalendarDays} urgent={ecart <= 60} aller={aller}>
      {suivante ? (
        <button type="button" className="cv-corps" onClick={() => ouvrir(suivante)}>
          <span className="cv-grand">{suivante.titre}</span>
          <span className="cv-petit cv-chiffre">{heureFr(suivante.heure)} · <b className={ecart <= 60 ? "cv-bientot" : ""}>{ecart < 0 && suivante.evt ? "en cours" : dansCombien(ecart)}</b></span>
        </button>
      ) : <p className="cv-grand">Plus rien à heure fixe aujourd'hui</p>}
      <p className="cv-petit">{ligneDemain}</p>
    </CarteVivante>
  );
}
