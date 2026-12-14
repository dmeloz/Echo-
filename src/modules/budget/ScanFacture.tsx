import { X } from "pulsoicon-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { auJour, nouvelId, plusJours } from "../../lib/dates";
import { useEcranAllume, vibrer } from "../../lib/gestes";
import { ouvrirLecteur } from "../../lib/lecteurCodes";
import { ajouterAPayer, retirerAPayer } from "./actions";
import { chf, lireMontant, lireQrFacture, type QrFacture } from "./donnees";

// Scanner une QR-facture (V2, BU4) : la caméra lit le code QR, Echo pré-remplit le créancier et le montant, on vérifie,
// et la facture entre dans « À payer ». Echo la rappelle, il ne paie jamais. L'image ne quitte pas le téléphone.
export function ScanFacture({ onQuitter }: { onQuitter: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<"attend" | "ok" | "non">("attend");
  const [lue, setLue] = useState<QrFacture | null>(null);
  const [autre, setAutre] = useState(false); // un code QR qui n'est pas une QR-facture
  const [refus, setRefus] = useState("");
  const pause = useRef(false);
  useEcranAllume();
  useEffect(() => {
    addEventListener("echo-retour", onQuitter);
    return () => removeEventListener("echo-retour", onQuitter);
  }, [onQuitter]);

  useEffect(() => {
    let flux: MediaStream | null = null, parti = false, minuteur = 0;
    const couper = () => { flux?.getTracks().forEach((t) => t.stop()); flux = null; };
    (async () => {
      try {
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (parti) { couper(); return; }
        const lecteur = await ouvrirLecteur(["qr_code"]);
        const v = video.current;
        if (parti || !v) { couper(); return; }
        v.srcObject = flux;
        await v.play();
        setCamera("ok");
        let rates = 0;
        const lire = async () => {
          if (parti) return;
          if (!pause.current && v.readyState >= 2) {
            let texte = "";
            try { texte = (await lecteur.detect(v))[0]?.rawValue ?? ""; rates = 0; }
            catch { if (++rates >= 6) { couper(); setCamera("non"); return; } }
            const f = texte ? lireQrFacture(texte) : null;
            if (f) { pause.current = true; vibrer(12); setAutre(false); setLue(f); }
            else if (texte) setAutre(true);
          }
          minuteur = window.setTimeout(lire, 330);
        };
        void lire();
      } catch { couper(); if (!parti) setCamera("non"); }
    })();
    return () => { parti = true; clearTimeout(minuteur); couper(); };
  }, []);

  const today = auJour(0);
  const reprendre = () => { setLue(null); setRefus(""); pause.current = false; };
  const enregistrer = async (f: HTMLFormControlsCollection) => {
    const val = (n: string) => (f.namedItem(n) as HTMLInputElement).value;
    const c = lireMontant(val("montant")), titre = val("titre").trim(), echeance = val("echeance");
    if (!titre) { setRefus("Écris de qui vient la facture."); return; }
    if (c === null || c <= 0) { setRefus("Écris le montant de la facture."); return; }
    const ligne = await ajouterAPayer({ id: `qr:${nouvelId()}`, titre, emetteur: lue?.message ?? "", c, echeance: echeance || plusJours(today, 30), repete: "", dossier: "autre" }).catch(() => null);
    if (!ligne) { setRefus("Pas enregistré. Vérifie le montant et la date, puis réessaie."); return; }
    toast(`${ligne.titre} : à payer, ${chf(ligne.c)}`, { duration: 8000, action: { label: "Annuler", onClick: () => { void retirerAPayer(ligne.id); } } });
    onQuitter();
  };

  return (
    <div className="magasin scanner">
      <div className="magasin-tete">
        <button type="button" className="loupe-ouvrir" aria-label="Fermer le scanner" onClick={onQuitter}><X size={20} strokeWidth={2.2} /></button>
        <div><b>Scanner une QR-facture</b><span>{camera === "non" ? "Caméra indisponible" : lue ? "Facture lue" : "Vise le code QR du bulletin"}</span></div>
      </div>

      <div className={`viseur${camera === "ok" && !lue ? " actif" : ""}`} hidden={camera === "non" || !!lue}>
        <video ref={video} playsInline muted aria-label="Caméra" />
        <i aria-hidden="true" />
      </div>
      {camera === "ok" && !lue && autre && <p className="aide-champ" role="status">Ce code QR n'est pas celui d'une QR-facture suisse. Vise le grand code avec la croix au milieu.</p>}
      {camera === "non" && !lue && <p className="aide-champ">La caméra n'a pas pu démarrer. Autorise la caméra pour Echo dans les réglages du téléphone, puis rouvre le scanner.</p>}

      {lue && (
        <form className="g fiche-scan" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void enregistrer(e.currentTarget.elements); }}>
          <span className="lab">Facture trouvée : vérifie avant d'enregistrer</span>
          <label className="lab" htmlFor="qr-titre">De qui</label>
          <input id="qr-titre" name="titre" className="saisie" defaultValue={lue.creancier} maxLength={80} enterKeyHint="next" />
          <label className="lab" htmlFor="qr-montant">Montant (CHF)</label>
          <input id="qr-montant" name="montant" className="saisie" inputMode="decimal" defaultValue={lue.c !== null ? (lue.c / 100).toFixed(2) : ""} placeholder={lue.monnaie === "EUR" ? "Facture en euros : écris le montant en francs" : "Montant libre : écris-le"} maxLength={12} enterKeyHint="next" aria-invalid={!!refus} aria-describedby={refus ? "qr-refus" : undefined} />
          <label className="lab" htmlFor="qr-echeance">À payer pour le</label>
          <input id="qr-echeance" name="echeance" className="saisie" type="date" defaultValue={plusJours(today, 30)} min={today} />
          {lue.message && <p className="aide-champ">Message de la facture : {lue.message}</p>}
          <p className="aide-champ">La date n'est pas dans le code : 30 jours par défaut, change-la si la facture en dit une autre. Echo te la rappelle ; il ne paie rien.</p>
          {refus && <p className="aide-champ danger" id="qr-refus" role="alert">{refus}</p>}
          <div className="rangee">
            <button type="submit" className="bouton">Ajouter à payer</button>
            <button type="button" className="bouton-texte" onClick={reprendre}>Scanner une autre</button>
          </div>
        </form>
      )}
    </div>
  );
}
