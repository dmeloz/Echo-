// Ouvrir Echo à un endroit précis depuis une notification : « cuisine/semaine » = le module Cuisine, partie Semaine.
// L'adresse ne garde que le module (#cuisine) ; la partie attend que la page du module la prenne.
// Rien n'est écrit dans l'historique du navigateur (replaceState seulement).

const FORME = /^[a-z]{1,20}\/[a-z]{1,20}$/; // la même forme que dans public/push.js
// Une ouverture que sa page ne prend pas (module éteint, parcours en cours) s'oublie au bout d'une demi-minute.
export const DUREE = 30_000;
let attente: { module: string; partie: string; quand: number } | null = null;

// Note « module/partie » (lu dans l'adresse au chargement, ou reçu du service worker). Rend le module, ou null si ce n'en est pas un.
export function noterOuverture(endroit: string): string | null {
  if (!FORME.test(endroit)) return null;
  const [module, partie] = endroit.split("/");
  attente = { module, partie, quand: Date.now() };
  history.replaceState(null, "", "#" + module);
  return module;
}

// La page d'un module lit la partie qui l'attend (sans l'effacer : son premier rendu peut être rejoué), puis dit qu'elle l'a prise.
export function lireOuverture(module: string): string | null {
  if (attente && Date.now() - attente.quand > DUREE) attente = null;
  return attente?.module === module ? attente.partie : null;
}
export function finirOuverture(module: string) { if (attente?.module === module) attente = null; }

// Au chargement : l'adresse d'une notification (#cuisine/semaine), lue avant le premier rendu.
if (typeof location !== "undefined") noterOuverture(location.hash.slice(1));

// Tant qu'Echo est ouvert, toucher une notification dit où aller : le service worker l'envoie (anciens iPhone), ou l'iPhone
// change lui-même l'adresse en #module/partie (notifications « déclaratives »). L'adresse redevient #module sans trace,
// App suit (« hashchange ») et la page déjà affichée est prévenue (« echo-ouvrir »).
// Aller à « module/partie » depuis l'app elle-même (« d'après : … » sous une réponse d'Echo mène à Réglages → Echo).
export function allerA(endroit: unknown) {
  if (typeof endroit !== "string" || !noterOuverture(endroit)) return;
  dispatchEvent(new Event("hashchange"));
  dispatchEvent(new Event("echo-ouvrir"));
}
export function suivreOuvertures() {
  const aller = allerA;
  const recu = (e: MessageEvent) => {
    const d = e.data as { echo?: unknown; ouvrir?: unknown } | null;
    if (d?.echo === "ouvrir") aller(d.ouvrir);
  };
  const adresse = () => aller(location.hash.slice(1)); // #cuisine seul ne passe pas la forme : rien ne se répète
  navigator.serviceWorker?.addEventListener("message", recu);
  addEventListener("hashchange", adresse);
  return () => { navigator.serviceWorker?.removeEventListener("message", recu); removeEventListener("hashchange", adresse); };
}
