import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxServeur } from "./faux-serveur";

// L'état de la synchro et la file d'envoi, tels que la page « État d'Echo » et le bandeau hors ligne les montrent.
vi.mock("sonner", () => ({ toast: vi.fn() }));
const reseau = { onLine: true };
vi.stubGlobal("navigator", reseau);
const stock = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => stock.get(k) ?? null, setItem: (k: string, v: string) => stock.set(k, v), removeItem: (k: string) => stock.delete(k) });
const { etat, supa } = fauxServeur();
vi.mock("./client", () => ({ serveur: async () => supa }));
vi.mock("../lib/echo/discussions", () => ({ annoncer: () => undefined, motDeLAutre: () => "" }));

import { db } from "../data/db";
import { auJour } from "../lib/dates";
import { echecEnCours, lireEtatSynchro, oublierEtatLu, surEtatSynchro } from "./etat";
import { enAttente, surFile } from "./file";
import { demarrer, synchroFinie, synchroniserMaintenant } from "./moteur";

const calme = async () => { await new Promise((r) => setTimeout(r, 20)); await synchroFinie(); };
const tache = (id: string) => ({ id, titre: "Pain", qui: "moi" as const, jour: auJour(), heure: "", niveau: null, repete: "" as const, note: "", fait: null, faitLe: null, cree: 1 });

beforeEach(async () => {
  await calme();
  await Promise.all(db.tables.map((t) => t.clear()));
  stock.clear(); oublierEtatLu(); reseau.onLine = true;
  etat.elements.length = 0; etat.membres.length = 0; etat.appels.length = 0; etat.panne = false; etat.refuser = () => false; etat.user = "moi-1"; etat.rpc = {};
  await db.reglages.bulkPut([{ cle: "foyer", valeur: { id: "F", userId: "moi-1" } }, { cle: "proprio", valeur: "moi" }]);
});

describe("l'état de la synchro", () => {
  it("note la dernière réception réussie, puis un échec quand le serveur est en panne", async () => {
    const vus: number[] = [];
    const fin = surEtatSynchro(() => vus.push(1));
    await demarrer(); await calme();
    const apres = lireEtatSynchro();
    expect(apres.recu).toBeTypeOf("number");
    expect(echecEnCours(apres)).toBeNull();
    etat.panne = true;
    await synchroniserMaintenant(); await calme();
    const rate = lireEtatSynchro();
    expect(rate.echecReception).toBeGreaterThanOrEqual(apres.recu!);
    expect(rate.recu).toBe(apres.recu); // la réussite d'avant reste affichée
    expect(vus.length).toBeGreaterThanOrEqual(2);
    etat.panne = false;
    await synchroniserMaintenant(); await calme();
    expect(echecEnCours(lireEtatSynchro())).toBeNull(); // un succès efface l'échec
    fin();
  });

  it("un envoi refusé reste visible même si la réception d'après réussit", async () => {
    await demarrer(); await calme();
    etat.panne = (quoi) => quoi === "ecrire:elements";
    await db.taches.put(tache("a"));
    await synchroniserMaintenant(); await calme();
    const e = lireEtatSynchro();
    expect(e.echecEnvoi).toBeTypeOf("number");
    expect(e.recu).toBeGreaterThanOrEqual(e.echecEnvoi!); // la réception d'après a marché…
    expect(echecEnCours(e)).toBe(e.echecEnvoi); // …mais l'échec de l'envoi est toujours dit
    etat.panne = false;
    await synchroniserMaintenant(); await calme();
    expect(echecEnCours(lireEtatSynchro())).toBeNull();
  });

  it("se relit après un redémarrage, et ignore ce qui est abîmé", () => {
    stock.set("echo-etat-synchro", JSON.stringify({ recu: 1700, echecEnvoi: "hier", echecReception: 1800 }));
    oublierEtatLu();
    expect(lireEtatSynchro()).toEqual({ recu: 1700, echecEnvoi: null, echecReception: 1800 });
    stock.set("echo-etat-synchro", "{pas du json");
    oublierEtatLu();
    expect(lireEtatSynchro()).toEqual({ recu: null, echecEnvoi: null, echecReception: null });
  });
});

describe("les changements pas encore envoyés", () => {
  it("se comptent, et la page est prévenue quand ils partent", async () => {
    await demarrer(); await calme();
    let vus = 0;
    const fin = surFile(() => vus++);
    reseau.onLine = false;
    await db.taches.bulkPut([tache("a"), tache("b")]);
    expect(enAttente()).toBe(2);
    expect(vus).toBeGreaterThanOrEqual(1);
    const avant = vus;
    reseau.onLine = true;
    await synchroniserMaintenant(); await calme();
    expect(enAttente()).toBe(0);
    expect(vus).toBeGreaterThan(avant); // vidée : la page le sait sans relancer d'envoi
    fin();
  });
});
