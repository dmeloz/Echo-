import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxServeur } from "../sync/faux-serveur";

const { etat, supa } = fauxServeur();
vi.mock("../sync/client", () => ({ serveur: async () => supa }));
// Ce téléphone a déjà un abonnement aux notifications (fait avec son ancien compte).
const abonnement = { endpoint: "https://web.push.apple.com/abc", keys: { p256dh: "cle-publique", auth: "secret" } };
vi.stubGlobal("window", { PushManager: {}, Notification: {} });
const telephone = { permission: "granted", abonne: true as boolean, peutSAbonner: true };
vi.stubGlobal("Notification", { get permission() { return telephone.permission; }, requestPermission: async () => telephone.permission });
const sub = { endpoint: abonnement.endpoint, toJSON: () => abonnement };
const pushManager = {
  getSubscription: async () => (telephone.abonne ? sub : null),
  subscribe: async () => { if (!telephone.peutSAbonner) throw new Error("NotAllowedError"); telephone.abonne = true; return sub; },
};
vi.stubGlobal("navigator", { onLine: true, serviceWorker: { ready: Promise.resolve({ pushManager }), getRegistration: async () => ({ pushManager }) } });
const memoire = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => memoire.get(k) ?? null, setItem: (k: string, v: string) => void memoire.set(k, v), removeItem: (k: string) => void memoire.delete(k) });

import { db } from "./db";
import { envoyerTest, noterVu, rattacherRappels, reglerRappels, suivreRepas, verifierRappels } from "./rappels";

beforeEach(async () => {
  await db.reglages.clear(); memoire.clear(); etat.appels.length = 0; etat.abonnements.length = 0; etat.panne = false; etat.fonctions = {};
  Object.assign(telephone, { permission: "granted", abonne: true, peutSAbonner: true });
});

describe("les rappels après une reconnexion", () => {
  it("3. l'abonnement suit le nouveau compte du téléphone (une fois), avec ses réglages", async () => {
    const repris: unknown[] = [];
    etat.rpc.reprendre_abonnement = (a) => { repris.push(a); return true; };
    await db.reglages.bulkPut([{ cle: "rappels", valeur: { actif: true, aLHeure: false, matin: "06:45" } }, { cle: "rappelsCompte", valeur: "ancien-compte" }]);

    await rattacherRappels("nouveau-compte");
    // Le serveur redonne la ligne à ce téléphone (il vérifie les deux clés), puis les réglages sont réécrits.
    expect(repris).toEqual([{ p_endpoint: abonnement.endpoint, p_p256dh: "cle-publique", p_auth: "secret" }]);
    // Des réglages d'avant le rappel des repas : dimanche (0), comme sur le serveur.
    expect(etat.abonnements).toMatchObject([{ endpoint: abonnement.endpoint, a_l_heure: false, matin: "06:45", repas: 0 }]);
    expect(etat.appels).toEqual(["rpc:reprendre_abonnement", "ecrire:abonnements", "lire:abonnements"]);
    expect((await db.reglages.get("rappelsCompte"))?.valeur).toBe("nouveau-compte");

    // Même compte au lancement suivant : rien à refaire, seulement vérifier que le serveur connaît toujours ce téléphone.
    etat.appels.length = 0;
    await rattacherRappels("nouveau-compte");
    expect(etat.appels).toEqual(["lire:abonnements"]);
  });

  it("ne fait rien si les rappels sont éteints ; réessaie plus tard si le serveur ne répond pas", async () => {
    await db.reglages.put({ cle: "rappels", valeur: { actif: false, aLHeure: true, matin: null } });
    await rattacherRappels("nouveau-compte");
    expect(etat.appels).toEqual([]);
    await db.reglages.put({ cle: "rappels", valeur: { actif: true, aLHeure: true, matin: null } });
    etat.panne = true;
    await expect(rattacherRappels("nouveau-compte")).rejects.toBeTruthy();
    expect(await db.reglages.get("rappelsCompte")).toBeUndefined(); // pas noté : ce sera refait au prochain lancement
    etat.panne = false;
    await rattacherRappels("nouveau-compte");
    expect((await db.reglages.get("rappelsCompte"))?.valeur).toBe("nouveau-compte");
  });
});

describe("le jour du rappel des repas suit ce téléphone", () => {
  const ligne = () => etat.abonnements[0];
  beforeEach(async () => {
    etat.abonnements.push({ endpoint: abonnement.endpoint, repas: null });
    await db.reglages.bulkPut([{ cle: "rappels", valeur: { actif: true, aLHeure: true, matin: "07:30" } }, { cle: "rappelsCompte", valeur: "compte" }]);
  });
  it("au démarrage, un téléphone inscrit avant ce rappel pose son dimanche, une seule fois", async () => {
    await rattacherRappels("compte");
    expect(ligne().repas).toBe(0);
    expect(etat.appels).toEqual(["changer:abonnements", "lire:abonnements"]);
    etat.appels.length = 0;
    await rattacherRappels("compte");
    expect(etat.appels).toEqual(["lire:abonnements"]);
  });
  it("masquer Cuisine retire le rappel, la rallumer le remet au jour choisi", async () => {
    await db.reglages.put({ cle: "rappels", valeur: { actif: true, aLHeure: true, matin: "07:30", repas: 5 } });
    await suivreRepas();
    expect(ligne().repas).toBe(5);
    await db.reglages.put({ cle: "modulesMasques", valeur: ["cuisine"] });
    await suivreRepas();
    expect(ligne().repas).toBeNull();
    await db.reglages.put({ cle: "modulesMasques", valeur: [] });
    await suivreRepas();
    expect(ligne().repas).toBe(5);
  });
  it("Cuisine masquée dès le départ : le serveur garde « aucun », et rien si les rappels sont éteints", async () => {
    await db.reglages.put({ cle: "modulesMasques", valeur: ["cuisine"] });
    await suivreRepas();
    expect(ligne().repas).toBeNull();
    await db.reglages.put({ cle: "rappels", valeur: { actif: false, aLHeure: true, matin: null } });
    await db.reglages.put({ cle: "modulesMasques", valeur: [] });
    etat.appels.length = 0;
    await suivreRepas();
    expect(etat.appels).toEqual([]);
  });
  it("le serveur en panne : rien n'est noté, ce sera refait au prochain lancement", async () => {
    etat.panne = true;
    await suivreRepas();
    etat.panne = false;
    expect(await db.reglages.get("rappelsRepas")).toBeUndefined();
    await suivreRepas();
    expect(ligne().repas).toBe(0);
  });
});

describe("les rappels vérifiés à chaque ouverture", () => {
  beforeEach(async () => {
    etat.rpc.cle_rappels = () => "QUJD"; // la clé publique du serveur (base64)
    await db.reglages.bulkPut([{ cle: "rappels", valeur: { actif: true, aLHeure: true, matin: "07:30" } }, { cle: "rappelsCompte", valeur: "compte" }]);
  });
  const coupes = async () => (await db.reglages.get("rappelsCoupes"))?.valeur;

  it("le serveur a oublié ce téléphone : il est réinscrit sans rien demander", async () => {
    await verifierRappels();
    expect(etat.abonnements).toMatchObject([{ endpoint: abonnement.endpoint }]);
    expect(await coupes()).toBeUndefined();
  });

  it("l'iPhone a retiré l'abonnement : réinscrit seul si possible, sinon l'accueil propose de rallumer", async () => {
    telephone.abonne = false;
    await verifierRappels();
    expect(telephone.abonne).toBe(true);
    expect(await coupes()).toBeUndefined();
    telephone.abonne = false; telephone.peutSAbonner = false;
    await verifierRappels();
    expect(await coupes()).toBe("coupees");
    // Rallumer (un toucher) : l'inscription repasse, et l'accueil ne le dit plus.
    telephone.peutSAbonner = true;
    await reglerRappels({ actif: true, aLHeure: true, matin: "07:30" });
    expect(await coupes()).toBeUndefined();
  });

  it("autorisation retirée dans les Réglages de l'iPhone : dit « refusées » ; sans réseau, ne conclut rien", async () => {
    telephone.permission = "denied";
    await verifierRappels();
    expect(await coupes()).toBe("refusees");
    telephone.permission = "granted"; telephone.abonne = false; telephone.peutSAbonner = false;
    (navigator as { onLine: boolean }).onLine = false;
    await db.reglages.delete("rappelsCoupes");
    await verifierRappels();
    expect(await coupes()).toBeUndefined();
    (navigator as { onLine: boolean }).onLine = true;
  });

  it("la notification test : envoyée, trop tôt, ou ce téléphone inconnu du serveur (réinscrit)", async () => {
    etat.abonnements.push({ endpoint: abonnement.endpoint });
    const demandes: unknown[] = [];
    etat.fonctions.rappels = (corps) => { demandes.push(corps); return { data: { ok: true } }; };
    expect(await envoyerTest()).toMatch(/^Envoyée/);
    expect(demandes).toEqual([{ test: true, endpoint: abonnement.endpoint }]);
    etat.fonctions.rappels = () => ({ data: null, erreur: "attends" });
    expect(await envoyerTest()).toMatch(/Attends une minute/);
    etat.abonnements.length = 0;
    etat.fonctions.rappels = () => ({ data: null, erreur: "pas_inscrit" });
    expect(await envoyerTest()).toMatch(/réinscrit/);
    expect(etat.abonnements).toMatchObject([{ endpoint: abonnement.endpoint }]);
  });
});

describe("les nouvelles de ce téléphone (V2, TE4)", () => {
  it("après une synchro, l'heure est notée sur son abonnement, au plus une fois par heure", async () => {
    etat.abonnements.push({ endpoint: abonnement.endpoint, vu: null }, { endpoint: "https://autre", vu: null });
    const t0 = Date.parse("2026-12-13T08:00:00Z");
    await noterVu(t0);
    expect(etat.abonnements.map((x) => x.vu)).toEqual(["2026-12-13T08:00:00.000Z", null]);
    await noterVu(t0 + 30 * 60_000);
    expect(etat.abonnements[0].vu).toBe("2026-12-13T08:00:00.000Z");
    await noterVu(t0 + 61 * 60_000);
    expect(etat.abonnements[0].vu).toBe("2026-12-13T09:01:00.000Z");
  });
  it("une ligne pas encore créée : rien n'est noté, on réessaie à la synchro suivante", async () => {
    const t0 = Date.parse("2026-12-13T08:00:00Z");
    await noterVu(t0);
    etat.abonnements.push({ endpoint: abonnement.endpoint, vu: null });
    await noterVu(t0 + 60_000);
    expect(etat.abonnements[0].vu).toBe("2026-12-13T08:01:00.000Z");
  });
});

