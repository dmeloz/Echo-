import { BellOff } from "pulsoicon-react";
import { useState } from "react";
import { toast } from "sonner";
import { poserReglage, useMaintenant, useReglage } from "../data/hooks";
import { COUPES, RAPPELS_DEFAUT, reglerRappels, type Rappels } from "../data/rappels";
import { confirmer } from "../lib/messages";

const PLUS_TARD = "rappelsCoupesPlusTard"; // jusqu'à quand ne plus le dire (3 jours après « Plus tard »)

// Sur l'accueil, quand les rappels allumés ici ne peuvent plus arriver : l'iPhone a retiré l'abonnement, ou l'autorisation.
// Rallumer demande un toucher (l'iPhone n'inscrit qu'après un geste) ; « Plus tard » le tait trois jours.
export function RappelsCoupes() {
  const r = useReglage<Rappels>("rappels", RAPPELS_DEFAUT);
  const coupes = useReglage<string | null>(COUPES, null);
  const plusTard = useReglage<number>(PLUS_TARD, 0);
  const [occupe, setOccupe] = useState(false);
  const maintenant = useMaintenant().getTime(); // l'horloge partagée : « Plus tard » finit même si Echo reste ouvert des jours
  if (!r.actif || (coupes !== "coupees" && coupes !== "refusees") || plusTard > maintenant) return null;
  const refusees = coupes === "refusees";
  const plusTard3Jours = () => {
    poserReglage(PLUS_TARD, Date.now() + 3 * 86400_000);
    toast("On t'en reparle dans trois jours", { action: { label: "Annuler", onClick: () => poserReglage(PLUS_TARD, 0) } });
  };
  const rallumer = async () => {
    if (occupe) return;
    setOccupe(true);
    try { await reglerRappels({ ...r, actif: true }); confirmer("Notifications rallumées"); }
    catch (e) { toast(e instanceof Error ? e.message : "Ça n'a pas marché. Réessaie.", { duration: 7000 }); }
    setOccupe(false);
  };
  return (
    <div className="g rappels-coupes" role="status">
      <span className="bm-icone" aria-hidden="true"><BellOff size={18} strokeWidth={2.2} autoAnimated={false} /></span>
      <span className="bm-texte">
        <b>{refusees ? "Notifications refusées pour Echo" : "Notifications coupées sur cet iPhone"}</b>
        <small>{refusees ? "Dans les Réglages de l'iPhone : Notifications, Echo, puis autorise-les." : "L'iPhone les a retirées. Un toucher pour les rallumer."}</small>
        <span className="rc-actions">
          {!refusees && <button type="button" className="bouton-texte" disabled={occupe} onClick={rallumer}>{occupe ? "Un instant…" : "Rallumer"}</button>}
          <button type="button" className="bouton-texte discret" onClick={plusTard3Jours}>Plus tard</button>
        </span>
      </span>
    </div>
  );
}
