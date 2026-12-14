import { useSyncExternalStore } from "react";

// L'état des mises à jour, partagé entre le bandeau et les Réglages.
interface Etat { disponible: boolean; enCours: boolean; reg: ServiceWorkerRegistration | null; installer: (() => Promise<void>) | null }
let etat: Etat = { disponible: false, enCours: false, reg: null, installer: null };
const abonnes = new Set<() => void>();
export const majEtat = (x: Partial<Etat>) => { etat = { ...etat, ...x }; abonnes.forEach((f) => f()); };
export const useMiseAJour = () => useSyncExternalStore((f) => { abonnes.add(f); return () => abonnes.delete(f); }, () => etat);

export async function installer() {
  if (!etat.installer) { location.reload(); return; }
  majEtat({ enCours: true });
  await etat.installer();
  setTimeout(() => location.reload(), 1500); // filet de sécurité si la page ne s'est pas rechargée
}

// Le bouton « Mettre à jour » des Réglages : va chercher la nouvelle version, l'active et recharge, en un toucher.
// Sans attendre que l'app soit fermée et rouverte (sur iPhone, il fallait parfois le faire deux fois).
// « telecharge » : une version arrive mais n'a pas fini de se télécharger (réseau lent) ; le bandeau la proposera.
export type ResultatMaj = "recharge" | "a-jour" | "telecharge" | "hors-ligne" | "erreur";

// Attend que la version en train de se télécharger soit prête ou abandonnée, 60 s au plus.
function installee(sw: ServiceWorker): Promise<void> {
  return new Promise((ok) => {
    if (sw.state !== "installing") { ok(); return; }
    const fin = () => { sw.removeEventListener("statechange", suivre); clearTimeout(minuterie); ok(); };
    const suivre = () => { if (sw.state !== "installing") fin(); };
    const minuterie = setTimeout(fin, 60_000);
    sw.addEventListener("statechange", suivre);
  });
}

// update() peut rendre la main avant que la nouvelle version ait commencé à se télécharger (WebKit) :
// on attend « updatefound » quelques secondes plutôt qu'un délai fixe.
function trouvee(reg: ServiceWorkerRegistration): Promise<ServiceWorker | null> {
  if (reg.installing || reg.waiting) return Promise.resolve(reg.installing ?? reg.waiting);
  return new Promise((ok) => {
    const fin = () => { reg.removeEventListener("updatefound", fin); clearTimeout(minuterie); ok(reg.installing ?? reg.waiting); };
    const minuterie = setTimeout(fin, 3000);
    reg.addEventListener("updatefound", fin);
  });
}

// Fait passer la version qui attend devant, puis recharge dès qu'elle a la main.
// Si elle ne l'a pas prise au bout de 15 s, on ne recharge pas sur l'ancienne version : on le dit.
function activer(reg: ServiceWorkerRegistration, attente: ServiceWorker): Promise<ResultatMaj> {
  majEtat({ enCours: true });
  return new Promise((ok) => {
    const sw = navigator.serviceWorker;
    const avant = sw.controller;
    const recharger = () => { clearTimeout(minuterie); location.reload(); ok("recharge"); };
    const minuterie = setTimeout(() => {
      sw.removeEventListener("controllerchange", recharger);
      if (sw.controller !== avant && !reg.waiting) { location.reload(); ok("recharge"); return; }
      majEtat({ enCours: false });
      ok("erreur");
    }, 15_000);
    sw.addEventListener("controllerchange", recharger, { once: true });
    attente.postMessage({ type: "SKIP_WAITING" });
  });
}

export async function mettreAJour(): Promise<ResultatMaj> {
  if (!navigator.onLine) return "hors-ligne";
  const reg = etat.reg ?? (await navigator.serviceWorker?.getRegistration().catch(() => undefined)) ?? null;
  // Pas de service worker (navigateur, atelier) : recharger suffit à prendre la dernière version.
  if (!reg) { location.reload(); return "recharge"; }
  if (reg.waiting) return activer(reg, reg.waiting);
  try { await reg.update(); } catch { return navigator.onLine ? "erreur" : "hors-ligne"; }
  const nouvelle = await trouvee(reg);
  if (!nouvelle) return "a-jour";
  await installee(nouvelle);
  if (reg.waiting) return activer(reg, reg.waiting);
  return nouvelle.state === "installing" ? "telecharge" : "erreur"; // abandonnée (« redundant ») : le téléchargement a échoué
}

// Echo est « au repos » : rien en train de s'écrire, aucune feuille ni fenêtre ouverte, la barre d'Echo rangée, pas de mode magasin,
// et rien qui fait quitter l'app pour un moment seulement (feuille de partage, récupération d'une sauvegarde, choix d'un fichier ou
// d'une photo dans les 2 dernières minutes). C'est seulement là qu'une nouvelle version s'installe d'elle-même.
const ECRIT = "input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable=true]";
const OUVERT = "[data-vaul-drawer], [role=dialog], dialog[open], #barre-ecriture:not(.ferme), .magasin";
let occupations = 0, fichierOuvert = -Infinity;
export async function pendant<T>(travail: () => Promise<T>): Promise<T> {
  occupations++;
  try { return await travail(); } finally { occupations--; }
}
export const fichierChoisi = (quand = Date.now()) => { fichierOuvert = quand; };
export function auRepos(d: Pick<Document, "activeElement" | "querySelector"> = document, now = Date.now()): boolean {
  return !occupations && now - fichierOuvert > 120_000 && !d.activeElement?.matches(ECRIT) && !d.querySelector(OUVERT);
}

// Après une mise à jour faite seule (en quittant l'app), Echo le dit une fois au retour.
const FAITE_SEULE = "echo-maj-seule";
export function noterMajSeule() { try { sessionStorage.setItem(FAITE_SEULE, "1"); } catch { /* rien : pas de message au retour */ } }
export function majFaiteSeule(): boolean {
  try { const oui = sessionStorage.getItem(FAITE_SEULE) === "1"; sessionStorage.removeItem(FAITE_SEULE); return oui; } catch { return false; }
}

// Le numéro de version : la date de construction et le code du changement.
export const VERSION = `${__DATE_VERSION__}${__CODE_VERSION__ ? " · " + __CODE_VERSION__ : ""}`;
