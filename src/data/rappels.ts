import { serveur } from "../sync/client";
import { db } from "./db";

// Les rappels : le téléphone donne son accord, puis le serveur d'Echo envoie la notification à l'heure.
// (Sur iPhone, ça marche seulement quand Echo est installé sur l'écran d'accueil.)

// repas : le jour du rappel « On prévoit les repas ? » (0 = dimanche … 6 = samedi), null = jamais.
// Absent (réglages d'avant ce rappel) : dimanche, comme sur le serveur.
// soir : l'heure du point du soir (notification) ; null = pas de notification du soir. Absent : 20 h 30, comme sur le serveur.
// soirChoisi : la dernière heure choisie, gardée quand la notification du soir est coupée (elle revient à cette heure-là).
export interface Rappels { actif: boolean; aLHeure: boolean; matin: string | null; repas?: number | null; soir?: string | null; soirChoisi?: string }
export const SOIR_DEFAUT = "20:30";
export const RAPPELS_DEFAUT: Rappels = { actif: false, aLHeure: true, matin: "07:30", repas: 0, soir: SOIR_DEFAUT };
export const soirDe = (r: Rappels) => (r.soir === undefined ? SOIR_DEFAUT : r.soir);
// L'heure du soir, notification coupée ou non (pour la carte de l'accueil et pour la rallumer).
export const heureSoir = (r: Rappels) => soirDe(r) ?? r.soirChoisi ?? SOIR_DEFAUT;
export const jourRepas = (r: Rappels): number | null => (r.repas === undefined ? 0 : r.repas);

export const rappelsPossibles = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const enOctets = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const ranger = (r: Rappels) => db.reglages.put({ cle: "rappels", valeur: r });

async function abonnement(creer: boolean) {
  const reg = await navigator.serviceWorker.ready;
  const deja = await reg.pushManager.getSubscription();
  if (deja || !creer) return deja;
  const cle = await cleServeur();
  if (!cle) throw new Error("clé absente");
  return sAbonner(reg, cle);
}
// La clé publique vient du serveur d'Echo (il a fabriqué la paire lui-même). null : le serveur ne répond pas.
async function cleServeur(): Promise<string | null> {
  const { data: cle, error } = await (await serveur()).rpc("cle_rappels");
  return !error && typeof cle === "string" && cle ? cle : null;
}
const sAbonner = (reg: ServiceWorkerRegistration, cle: string) => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: enOctets(cle) });

// Allumer ou régler les rappels. Lance une erreur avec une phrase à montrer si ça ne peut pas marcher.
export async function reglerRappels(r: Rappels) {
  if (!r.actif) return couperRappels(r);
  if (!rappelsPossibles()) throw new Error("Ce téléphone ne permet pas les notifications ici. Sur iPhone, ouvre Echo depuis l'écran d'accueil.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Les notifications sont refusées pour Echo. Autorise-les dans les Réglages du téléphone, puis réessaie.");
  let a: PushSubscriptionJSON;
  try { a = (await abonnement(true))!.toJSON(); }
  catch { throw new Error(navigator.onLine ? "Le téléphone n'a pas pu s'inscrire aux notifications. Ferme Echo, rouvre-le, puis réessaie." : "Pas de réseau. Réessaie quand tu as une connexion."); }
  try { await inscrire(a, r); }
  catch { throw new Error(navigator.onLine ? "Le serveur d'Echo n'a pas pu noter les rappels. Réessaie dans un instant." : "Pas de réseau. Réessaie quand tu as une connexion."); }
  await ranger(r);
  await db.reglages.delete(COUPES);
  const compte = (await (await serveur()).auth.getSession()).data.session?.user.id;
  if (compte) await db.reglages.put({ cle: COMPTE, valeur: compte });
}

// Note l'abonnement de ce téléphone sur le serveur, au nom du compte connecté.
// Si la ligne existe déjà au nom d'un ancien compte de ce téléphone, le serveur la lui redonne d'abord
// (il vérifie les clés de l'abonnement, que seul ce téléphone connaît) : sans ça, l'écriture serait refusée.
async function inscrire(a: PushSubscriptionJSON, r: Rappels) {
  const repris = await (await serveur()).rpc("reprendre_abonnement", { p_endpoint: a.endpoint, p_p256dh: a.keys?.p256dh, p_auth: a.keys?.auth });
  if (repris.error) console.warn("[Echo rappels]", repris.error.message);
  const ligne = {
    endpoint: a.endpoint, p256dh: a.keys?.p256dh, auth: a.keys?.auth,
    fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Zurich",
    a_l_heure: r.aLHeure, matin: r.matin, maj: new Date().toISOString(),
  };
  const repas = await repasVoulu(r);
  const ecrire = async (x: object) => (await (await serveur()).from("abonnements").upsert(x, { onConflict: "endpoint" })).error;
  // Un serveur qui ne connaît pas encore le point du soir ou le rappel des repas : on retire seulement la colonne que l'erreur nomme,
  // et les autres rappels s'inscrivent quand même (deux essais de plus au plus).
  const x: Record<string, unknown> = { ...ligne, repas, soir: soirDe(r) };
  let error = await ecrire(x);
  for (let i = 0; error && i < 2; i++) {
    if (colonneSoirAbsente(error) && "soir" in x) delete x.soir;
    else if (colonneAbsente(error) && "repas" in x) delete x.repas;
    else break;
    error = await ecrire(x);
  }
  if (!error && "repas" in x) await db.reglages.put({ cle: REPAS, valeur: repas });
  if (error) throw error;
}

// Le jour du rappel des repas à noter sur le serveur : aucun quand Cuisine est éteinte sur ce téléphone.
const REPAS = "rappelsRepas"; // ce que le serveur sait déjà (le dernier jour noté, null = aucun ; absent = jamais noté)
async function repasVoulu(r: Rappels): Promise<number | null> {
  const sansCuisine = (((await db.reglages.get("modulesMasques"))?.valeur as string[] | undefined) ?? []).includes("cuisine");
  return sansCuisine ? null : jourRepas(r);
}
const colonneAbsente = (e: { code?: string; message: string }) => e.code === "PGRST204" || /Could not find the 'repas' column/.test(e.message);
const colonneSoirAbsente = (e: { code?: string; message: string }) => /Could not find the 'soir' column/.test(e.message);

// Le serveur doit connaître le jour du rappel des repas : après avoir allumé ou masqué Cuisine, et à chaque démarrage
// (un téléphone inscrit avant ce rappel reçoit ainsi son dimanche sans rien toucher). Ne fait rien si le serveur le sait déjà.
export async function suivreRepas() {
  const r = (await db.reglages.get("rappels"))?.valeur as Rappels | undefined;
  if (!r?.actif || !rappelsPossibles()) return;
  const voulu = await repasVoulu(r), note = await db.reglages.get(REPAS);
  if (note && note.valeur === voulu) return;
  const a = (await abonnement(false))?.toJSON();
  if (!a?.endpoint) return;
  const { error } = await (await serveur()).from("abonnements").update({ repas: voulu, maj: new Date().toISOString() }).eq("endpoint", a.endpoint);
  if (error) { if (!colonneAbsente(error)) console.warn("[Echo rappels] repas", error.message); return; } // refait au prochain lancement
  await db.reglages.put({ cle: REPAS, valeur: voulu });
}

// Après une reconnexion au foyer, le téléphone a un nouveau compte : ses rappels doivent le suivre,
// sinon le serveur continue de chercher les tâches de l'ancien compte (qui n'est plus dans le foyer) et n'envoie plus rien.
// Appelé à chaque démarrage de la synchro ; tant que le compte n'a pas changé, il vérifie seulement le jour du rappel des repas.
const COMPTE = "rappelsCompte";
export async function rattacherRappels(compte: string) {
  const r = (await db.reglages.get("rappels"))?.valeur as Rappels | undefined;
  if (!r?.actif || !rappelsPossibles()) return;
  if ((await db.reglages.get(COMPTE))?.valeur === compte) await suivreRepas();
  else {
    const a = (await abonnement(false))?.toJSON();
    if (a?.endpoint) { await inscrire(a, r); await db.reglages.put({ cle: COMPTE, valeur: compte }); }
  }
  await verifierRappels();
}

// À l'ouverture d'Echo (et au retour sur l'app, toutes les 6 heures au plus) : les rappels allumés ici marchent-ils encore ?
// L'iPhone retire parfois l'abonnement de lui-même, et le serveur oublie celui que le service d'Apple dit disparu.
// On réinscrit sans rien demander quand c'est possible ; sinon on le note (COUPES) pour que l'accueil propose de les rallumer.
// Sans réseau, ou si le serveur ne répond pas, on ne conclut rien.
export const COUPES = "rappelsCoupes"; // "coupees" (l'iPhone n'a plus d'abonnement) ou "refusees" (autorisation retirée)
let derniere = 0;
export async function verifierRappels(): Promise<void> {
  derniere = Date.now();
  const r = (await db.reglages.get("rappels"))?.valeur as Rappels | undefined;
  if (!r?.actif || !rappelsPossibles()) { await db.reglages.delete(COUPES); return; }
  if (Notification.permission !== "granted") { await db.reglages.put({ cle: COUPES, valeur: Notification.permission === "denied" ? "refusees" : "coupees" }); return; }
  if (!navigator.onLine) return;
  const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  if (!reg) return; // pas de service worker (navigateur de bureau, atelier) : rien à vérifier
  let a = await reg.pushManager.getSubscription().catch(() => null);
  if (!a) {
    const cle = await cleServeur();
    if (!cle) return; // le serveur ne répond pas : on ne conclut rien
    // Sans toucher : l'iPhone accepte de réinscrire quand l'autorisation est déjà donnée. Sinon, c'est le bouton « Rallumer ».
    try { a = await sAbonner(reg, cle); } catch { await db.reglages.put({ cle: COUPES, valeur: "coupees" }); return; }
  }
  const { data, error } = await (await serveur()).from("abonnements").select("id").eq("endpoint", a.endpoint).maybeSingle();
  if (error) return;
  if (!data) await inscrire(a.toJSON(), r).catch((e) => console.warn("[Echo rappels]", e));
  await db.reglages.delete(COUPES);
}
export const verifierSiLongtemps = () => { if (Date.now() - derniere > 6 * 3600_000) void verifierRappels().catch(() => {}); };

// L'abonnement de ce téléphone, sans attendre le service worker s'il n'y en a pas (navigateur de bureau, atelier).
async function abonnementActuel() {
  const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  return (await reg?.pushManager.getSubscription().catch(() => null)) ?? null;
}

// Les nouvelles de ce téléphone (V2, TE4) : après une synchro réussie, au plus une fois par heure, le serveur note l'heure.
// S'il n'a plus de nouvelles depuis 48 h, il prévient ce téléphone une fois (« ouvre Echo »). Un serveur sans la colonne : rien.
// Noté par abonnement : un nouvel abonnement (nouvelle adresse) est noté tout de suite. Une erreur (serveur sans la colonne,
// réseau) fait attendre une heure aussi ; une ligne pas encore créée, non : on réessaie à la synchro suivante.
const VU = "echo-vu";
export async function noterVu(now = Date.now()): Promise<void> {
  const a = await abonnementActuel();
  if (!a) return;
  let dernier: { e?: string; t?: number } = {};
  try { dernier = JSON.parse(localStorage.getItem(VU) ?? "{}") ?? {}; } catch { /* rien de noté */ }
  if (dernier.e === a.endpoint && now - Number(dernier.t ?? 0) < 3600_000) return;
  const { data, error } = await (await serveur()).from("abonnements").update({ vu: new Date(now).toISOString() }).eq("endpoint", a.endpoint).select("id");
  if (!error && !data?.length) return;
  try { localStorage.setItem(VU, JSON.stringify({ e: a.endpoint, t: now })); } catch { /* stockage fermé : on réessaiera */ }
}

// La notification test de Réglages → Notifications : le serveur l'envoie à ce téléphone. Rend une phrase à montrer.
export async function envoyerTest(): Promise<string> {
  if (!navigator.onLine) return "Pas de réseau. Réessaie quand le téléphone est connecté.";
  const a = await abonnementActuel();
  if (!a) { await verifierRappels(); return "Ce téléphone n'était plus inscrit. Réessaie dans un instant ; s'il le faut, rallume les notifications."; }
  const { data, error } = await (await serveur()).functions.invoke("rappels", { body: { test: true, endpoint: a.endpoint } });
  if (!error && (data as { ok?: boolean } | null)?.ok) return "Envoyée : elle arrive dans quelques secondes.";
  const code = await (error as { context?: Response } | null)?.context?.json?.().then((x: { erreur?: string }) => x.erreur).catch(() => undefined);
  if (code === "attends") return "Une notification test vient de partir. Attends une minute avant d'en redemander une.";
  if (code === "pas_inscrit") {
    const r = (await db.reglages.get("rappels"))?.valeur as Rappels | undefined;
    if (r) await inscrire(a.toJSON(), r).catch(() => {});
    return "Ce téléphone vient d'être réinscrit. Refais un test.";
  }
  if (code === "coupe") {
    // Le service d'Apple dit que cet abonnement n'existe plus : on l'oublie ici aussi, et on en refait un.
    await a.unsubscribe().catch(() => false);
    await verifierRappels();
    return (await db.reglages.get(COUPES))
      ? "L'iPhone a coupé les notifications. Touche « Rallumer sur ce téléphone », puis refais un test."
      : "L'abonnement de ce téléphone avait expiré : il vient d'être refait. Refais un test.";
  }
  return "Le serveur d'Echo n'a pas pu l'envoyer. Réessaie dans un moment.";
}

// L'état des notifications sur ce téléphone, pour la page « État d'Echo ».
// coupees : allumées dans Echo, mais l'iPhone n'a plus d'abonnement (il le retire parfois de lui-même) ou plus l'autorisation.
export type EtatNotif = "impossible" | "eteintes" | "refusees" | "coupees" | "allumees";
export async function etatNotifications(): Promise<EtatNotif> {
  if (!rappelsPossibles()) return "impossible";
  const r = (await db.reglages.get("rappels"))?.valeur as Rappels | undefined;
  if (!r?.actif) return "eteintes";
  if (Notification.permission === "denied") return "refusees";
  if (Notification.permission !== "granted") return "coupees";
  return (await abonnementActuel()) ? "allumees" : "coupees";
}

async function couperRappels(r: Rappels) {
  await ranger({ ...r, actif: false });
  if (!rappelsPossibles()) return;
  const a = await abonnement(false);
  if (!a) return;
  await (await serveur()).from("abonnements").delete().eq("endpoint", a.endpoint);
  await a.unsubscribe();
}
