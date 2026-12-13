import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useMaintenant, useReglage } from "../data/hooks";
import { VERSION, useMiseAJour } from "../data/miseAJour";
import { etatNotifications, RAPPELS_DEFAUT, type EtatNotif, type Rappels } from "../data/rappels";
import { lireEtatSynchro, surEtatSynchro } from "../sync/etat";
import { enAttente, surFile } from "../sync/file";
import { synchroniserMaintenant, type Foyer } from "../sync/moteur";

// Combien de changements faits ici attendent de partir au foyer (0 quand tout est parti).
export const useEnAttente = () => useSyncExternalStore(surFile, enAttente, () => 0);
const useEtatSynchro = () => useSyncExternalStore(surEtatSynchro, lireEtatSynchro, lireEtatSynchro);
const useEnLigne = () => useSyncExternalStore(
  (f) => { addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; },
  () => navigator.onLine, () => true,
);

export const changements = (n: number) => `${n} changement${n > 1 ? "s" : ""} pas encore envoyé${n > 1 ? "s" : ""}`;

// « à l'instant », « il y a 5 min », « il y a 2 h », « hier à 18 h 05 », « le 3 déc. à 9 h 10 ».
export function depuis(t: number, now: Date): string {
  const min = Math.floor((now.getTime() - t) / 60_000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 6 * 60) return `il y a ${Math.floor(min / 60)} h`;
  const d = new Date(t), heure = d.toLocaleTimeString("fr-FR", { hour: "numeric", minute: "2-digit" }).replace(":", " h ");
  const jour = (x: Date) => x.toDateString();
  if (jour(d) === jour(now)) return `aujourd'hui à ${heure}`;
  if (jour(d) === jour(new Date(now.getTime() - 86400_000))) return `hier à ${heure}`;
  return `le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} à ${heure}`;
}

const NOTIFS: Record<EtatNotif, string> = {
  impossible: "Pas possible ici : sur iPhone, ouvre Echo depuis l'écran d'accueil.",
  eteintes: "Éteintes sur ce téléphone (Réglages, Notifications).",
  refusees: "Refusées pour Echo dans les Réglages de l'iPhone.",
  coupees: "Coupées par l'iPhone : éteins puis rallume les notifications dans Réglages, Notifications.",
  allumees: "Allumées : ce téléphone est bien inscrit.",
};

// L'état d'Echo sur ce téléphone, en quelques lignes : synchro, envois en attente, notifications, données, version.
// Pour voir d'un coup d'œil si tout marche, et le dire à Claude sinon.
export function EtatEcho() {
  const foyer = useReglage<Foyer | null>("foyer", null);
  const rappels = useReglage<Rappels>("rappels", RAPPELS_DEFAUT);
  const now = useMaintenant();
  const n = useEnAttente();
  const { recu, echec } = useEtatSynchro();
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
  const rate = !!echec && (!recu || echec > recu);
  const reessayer = async () => {
    if (occupe) return;
    setOccupe(true);
    await synchroniserMaintenant();
    setOccupe(false);
    const apres = lireEtatSynchro();
    if (apres.echec && (!apres.recu || apres.echec > apres.recu)) toast("La synchro n'a pas abouti. Réessaie dans un moment.");
    else if (!enAttente()) toast("Tout est parti au foyer.");
  };
  return (
    <section className="g reglages">
      <span className="lab">État d'Echo</span>
      <ul className="corbeille etat-echo">
        <li><span><b>Synchro avec le foyer</b><small>{!foyer ? "Echo est seulement sur ce téléphone : rien à synchroniser."
          : rate ? `La dernière n'a pas abouti${enLigne ? "" : " (pas de réseau)"}.${recu ? ` Dernière réussie ${depuis(recu, now)}.` : ""}`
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
