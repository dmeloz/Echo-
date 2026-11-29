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
export type ResultatMaj = "recharge" | "a-jour" | "hors-ligne" | "erreur";
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

// Attend que la version en train de se télécharger soit prête (ou abandonnée), 30 s au plus.
function installee(sw: ServiceWorker): Promise<void> {
  return new Promise((ok) => {
    if (sw.state !== "installing") { ok(); return; }
    const fin = () => { sw.removeEventListener("statechange", suivre); clearTimeout(minuterie); ok(); };
    const suivre = () => { if (sw.state !== "installing") fin(); };
    const minuterie = setTimeout(fin, 30_000);
    sw.addEventListener("statechange", suivre);
  });
}

// Fait passer la version qui attend devant, puis recharge la page dès qu'elle a la main (4 s au plus).
function activer(attente: ServiceWorker) {
  majEtat({ enCours: true });
  let fait = false;
  const recharger = () => { if (fait) return; fait = true; location.reload(); };
  navigator.serviceWorker.addEventListener("controllerchange", recharger, { once: true });
  attente.postMessage({ type: "SKIP_WAITING" });
  setTimeout(recharger, 4000);
}

export async function mettreAJour(): Promise<ResultatMaj> {
  const reg = etat.reg ?? (await navigator.serviceWorker?.getRegistration().catch(() => undefined)) ?? null;
  // Pas de service worker (navigateur, atelier) : recharger suffit à prendre la dernière version.
  if (!reg) { location.reload(); return "recharge"; }
  if (reg.waiting) { activer(reg.waiting); return "recharge"; }
  if (!navigator.onLine) return "hors-ligne";
  try { await reg.update(); } catch { return navigator.onLine ? "erreur" : "hors-ligne"; }
  // update() rend la main dès que le serveur a répondu ; la nouvelle version peut encore se télécharger.
  await attendre(300);
  if (reg.installing) await installee(reg.installing);
  if (reg.waiting) { activer(reg.waiting); return "recharge"; }
  return "a-jour";
}

// Le numéro de version : la date de construction et le code du changement.
export const VERSION = `${__DATE_VERSION__}${__CODE_VERSION__ ? " · " + __CODE_VERSION__ : ""}`;
