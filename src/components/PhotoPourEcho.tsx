import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera } from "pulsoicon-react";
import { useReglage } from "../data/hooks";
import { EVT_PHOTO } from "../lib/echo/discussions";
import { preparerPhoto } from "../lib/echo/photo";

// Montrer une photo à Echo depuis un module, sans passer par l'étoile (V2, AS1) : une lettre, un flyer, une carte de rendez-vous,
// une facture. La photo est réduite ici, puis posée dans la barre d'Echo qui s'ouvre : Echo liste ce qu'il y trouve, et rien
// n'est écrit sans un oui. Le bouton n'existe que si Echo peut répondre (lui seul sait regarder une photo).
export function PhotoPourEcho({ children }: { children: string }) {
  const code = useReglage<string>("codeEcho", "").trim();
  const actif = useReglage("assistantEcho", true);
  const relie = !!useReglage<unknown>("foyer", null);
  const choix = useRef<HTMLInputElement>(null);
  const [arrive, setArrive] = useState(false);
  if (!actif || (!code && !relie)) return null;
  const choisir = async (f: File | undefined) => {
    if (!f || arrive) return;
    if (!navigator.onLine) { toast("Pas de connexion : Echo ne peut pas regarder la photo pour l'instant."); return; }
    setArrive(true);
    const donnee = await preparerPhoto(f).catch(() => null);
    setArrive(false);
    if (!donnee) { toast("Je n'ai pas pu ouvrir cette photo. Rien n'est parti à Echo. Prends-en une autre, ou choisis-la dans Photos.", { duration: 6000 }); return; }
    window.dispatchEvent(new CustomEvent<string>(EVT_PHOTO, { detail: donnee }));
  };
  return (
    <>
      <button type="button" className="bouton-texte gauche photo-module" disabled={arrive} onClick={() => choix.current?.click()}>
        <Camera size={17} strokeWidth={1.9} autoAnimated={false} />{arrive ? "La photo arrive…" : children}
      </button>
      <input ref={choix} type="file" accept="image/*" hidden tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void choisir(f); }} />
    </>
  );
}
