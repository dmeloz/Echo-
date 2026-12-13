import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useMaintenant, useReglage } from "../data/hooks";
import { depuis } from "../lib/dates";
import { VERSION, useMiseAJour } from "../data/miseAJour";
import { etatNotifications, RAPPELS_DEFAUT, type EtatNotif, type Rappels } from "../data/rappels";
import { echecEnCours, lireEtatSynchro, surEtatSynchro } from "../sync/etat";
import { changements, enAttente, useEnAttente } from "../sync/file";
import { synchroniserMaintenant, type Foyer } from "../sync/moteur";

const useEtatSynchro = () => useSyncExternalStore(surEtatSynchro, lireEtatSynchro, lireEtatSynchro);
const useEnLigne = () => useSyncExternalStore(
  (f) => { addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; },
  () => navigator.onLine, () => true,
);

const NOTIFS: Record<EtatNotif, string> = {
  impossible: "Pas possible ici : sur iPhone, ouvre Echo depuis l'écran d'accueil.",
  eteintes: "Éteintes sur ce téléphone (Réglages, Notifications).",
  refusees: "Refusées pour Echo dans les Réglages de l'iPhone.",
  coupees: "Coupées par l'iPhone : touche « Rallumer » dans Réglages, Notifications.",
  allumees: "Allumées : ce téléphone est bien inscrit.",
};

// L'état d'Echo sur ce téléphone, en quelques lignes : synchro, envois en attente, notifications, données, version.
// Pour voir d'un coup d'œil si tout marche, et le dire à Claude sinon.
export function EtatEcho() {
  const foyer = useReglage<Foyer | null>("foyer", null);
  const rappels = useReglage<Rappels>("rappels", RAPPELS_DEFAUT);
  const now = useMaintenant();
  const n = useEnAttente();
  const synchro = useEtatSynchro();
  const { recu } = synchro, rate = echecEnCours(synchro);
  const enLigne = useEnLigne();
  const maj = useMiseAJour();
  const [notif, setNotif] = useState<EtatNotif | null>(null);
  const [protegees, setProtegees] = useState<boolean | null>(null);
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    let vivant = true;
    etatNotifications().then((e) => { if (vivant) setNotif(e); }).catch(() => {});
    navigator.storage?.persisted?.().then((p) => { if (vivant) setProtegees(p); }).catch(() => {});
    return () => { vivant = false; };
  }, [rappels, now]);
  const reessayer = async () => {
    if (occupe) return;
    setOccupe(true);
    await synchroniserMaintenant();
    setOccupe(false);
    if (echecEnCours(lireEtatSynchro())) toast("La synchro n'a pas abouti. Réessaie dans un moment.");
    else if (!enAttente()) toast("Tout est parti au foyer.");
  };
  return (
    <section className="g reglages">
      <span className="lab">État d'Echo</span>
      <ul className="corbeille etat-echo">
        <li><span><b>Synchro avec le foyer</b><small>{!foyer ? "Echo est seulement sur ce téléphone : rien à synchroniser."
          : rate ? `${synchro.echecEnvoi ? "Le dernier envoi au foyer" : "La dernière réception"} n'a pas abouti${enLigne ? "" : " (pas de réseau)"}, ${depuis(rate, now)}.${recu ? ` Dernière réception réussie ${depuis(recu, now)}.` : ""}`
          : recu ? `Dernière réussie ${depuis(recu, now)}.` : "Pas encore faite depuis cette version."}</small></span></li>
        {foyer && (
          <li>
            <span><b>Envois</b><small>{n ? `${changements(n)}. ${enLigne ? "Ils partent dans un instant." : "Ils partiront dès que le réseau revient."}` : "Tout ce que tu as fait ici est parti au foyer."}</small></span>
            {n > 0 && enLigne && <button type="button" className="bouton-texte" disabled={occupe} onClick={reessayer}>{occupe ? "Un instant…" : "Réessayer"}</button>}
          </li>
        )}
        {notif && <li><span><b>Notifications</b><small>{NOTIFS[notif]}</small></span></li>}
        {protegees !== null && <li><span><b>Données sur ce téléphone</b><small>{protegees ? "Protégées : l'iPhone ne les efface pas pour faire de la place." : "Pas encore protégées : l'iPhone pourrait les effacer si Echo reste longtemps fermé. Une sauvegarde de temps en temps évite toute perte."}</small></span></li>}
        <li><span><b>Version</b><small>Du {VERSION}{maj.disponible ? ". Une nouvelle version est prête : elle s'installe quand tu quittes Echo." : "."}</small></span></li>
      </ul>
    </section>
  );
}
