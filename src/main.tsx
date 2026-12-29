import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import "@fontsource-variable/figtree"; // la police est dans l'app : rien n'est demandé à un autre site, et elle marche hors ligne
import App from "./App";
import { suivreClavier } from "./lib/clavier";
import { suivreMouvement } from "./lib/mouvement";
import { poserRessorts } from "./lib/ressorts";
import { appliquerVerre } from "./lib/verre";
import { suivreTypo } from "./lib/typo";
import { suivreDuo } from "./lib/duo";
import "./styles.css";
import "./finitions.css";
import "./duo.css";

// Filet de sécurité : un enregistrement qui rate ne reste jamais muet.
addEventListener("unhandledrejection", (e) => {
  console.error("[Echo]", e.reason);
  toast("Ça n'a pas marché. Rien n'est perdu : réessaie. Si ça continue, libère un peu de stockage sur le téléphone.", { id: "erreur", duration: 7000 });
});

suivreClavier();
suivreMouvement();
poserRessorts();
appliquerVerre();
suivreDuo();
// Pas dans l'Atelier (l'app y tourne dans un cadre) : il relève les textes de l'écran pour les retrouver dans le code, tels quels.
if (window.top === window.self) suivreTypo();

const demarrer = () => createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
// La maquette interne : ses données d'essai d'abord, puis elle s'ouvre sur la Cuisine.
if (import.meta.env.VITE_LABO) {
  if (!location.hash) history.replaceState(null, "", "#cuisine");
  import("./labo/labo").then((m) => m.preparer()).finally(demarrer);
} else demarrer();
