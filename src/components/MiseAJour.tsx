import { Download } from "pulsoicon-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useRegisterSW } from "virtual:pwa-register/react";
import { auRepos, fichierChoisi, installer, majEtat, majFaiteSeule, noterMajSeule, useMiseAJour } from "../data/miseAJour";
import { NOUVEAUTES } from "../lib/echo/nouveautes";

let lancee = false; // une seule installation par page : la page se recharge juste après

// Le bandeau en haut de l'écran : « Nouvelle version d'Echo » avec le bouton Mettre à jour.
export function MiseAJour() {
  const { needRefresh: [aMettreAJour], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      majEtat({ reg });
      // On regarde s'il y a du nouveau au retour sur l'app, et toutes les heures.
      const verifier = () => { if (!document.hidden && navigator.onLine) reg.update().catch(() => {}); };
      document.addEventListener("visibilitychange", verifier);
      setInterval(verifier, 60 * 60 * 1000);
    },
  });
  // Seul « il y a du nouveau » relance l'effet : sans mise en cache (atelier de design), la fonction change à chaque rendu.
  const installerMaj = useRef(updateServiceWorker);
  useEffect(() => { installerMaj.current = updateServiceWorker; });
  useEffect(() => { majEtat({ disponible: aMettreAJour, installer: () => installerMaj.current(true) }); }, [aMettreAJour]);
  // Une version attend : elle s'installe quand on quitte Echo, s'il est au repos. Au retour, l'app est déjà la nouvelle
  // (sur iPhone, une app de l'écran d'accueil peut rester ouverte en arrière-plan des jours entiers sans jamais se recharger).
  useEffect(() => {
    if (!aMettreAJour) return;
    const quitter = () => {
      if (!document.hidden || lancee || !auRepos()) return;
      lancee = true;
      noterMajSeule();
      installerMaj.current(true).catch(() => { lancee = false; });
    };
    document.addEventListener("visibilitychange", quitter);
    return () => document.removeEventListener("visibilitychange", quitter);
  }, [aMettreAJour]);
  // Choisir un fichier ou prendre une photo fait quitter Echo un moment : pas d'installation pendant ce temps-là.
  useEffect(() => {
    const choix = (e: Event) => { if ((e.target as Element | null)?.matches?.("input[type=file]")) fichierChoisi(); };
    addEventListener("click", choix, true);
    return () => removeEventListener("click", choix, true);
  }, []);
  // Juste après une installation faite seule : on le dit une fois, avec la dernière nouveauté.
  useEffect(() => {
    if (majFaiteSeule()) toast("Echo s'est mis à jour", { description: NOUVEAUTES[0] ? `Nouveau : ${NOUVEAUTES[0].titre}. Le détail est dans Réglages, Echo.` : undefined, duration: 7000 });
  }, []);

  const { disponible, enCours } = useMiseAJour();
  if (!disponible) return null;
  return (
    <div className="bandeau-maj" role="status">
      <span className="bm-icone" aria-hidden="true"><Download size={18} strokeWidth={2.4} autoAnimated={false} play /></span>
      <span className="bm-texte"><b>Nouvelle version d'Echo</b><small>Tes tâches ne bougent pas.</small></span>
      <button className="bouton petit" onClick={() => installer()} disabled={enCours}>{enCours ? "Un instant…" : "Mettre à jour"}</button>
    </div>
  );
}
