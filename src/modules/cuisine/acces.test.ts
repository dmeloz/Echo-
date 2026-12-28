import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Un téléphone ni relié au foyer ni muni du code : le serveur refuserait la photo.
// Le 28/12/2026, ce refus a fait attendre l'app 160 secondes : maintenant, Echo le dit sans rien envoyer.
vi.stubGlobal("navigator", { onLine: true });
const envoi = vi.fn((): Promise<Response> => Promise.reject(new Error("rien ne doit partir")));
vi.stubGlobal("fetch", envoi);

import { db } from "../../data/db";
import { lireTicket, ErreurTicket } from "./ticket";
import { lireDocument } from "../planning/document";
import { ErreurLecture } from "../../lib/lecture";

const photo = new File([new Uint8Array([1, 2, 3])], "ticket.jpg", { type: "image/jpeg" });

describe("photo lue par Echo, téléphone sans accès", () => {
  beforeEach(async () => { await db.reglages.clear(); envoi.mockClear(); });

  it("le ticket dit tout de suite de relier le téléphone, sans envoyer la photo", async () => {
    await expect(lireTicket(photo)).rejects.toThrow(ErreurTicket);
    await expect(lireTicket(photo)).rejects.toThrow(/Relie ce téléphone au foyer/);
    expect(envoi).not.toHaveBeenCalled();
  });

  it("le document de l'Agenda aussi", async () => {
    await expect(lireDocument("Rendez-vous jeudi 9 h")).rejects.toThrow(ErreurLecture);
    await expect(lireDocument("Rendez-vous jeudi 9 h")).rejects.toThrow(/Relie ce téléphone au foyer/);
    expect(envoi).not.toHaveBeenCalled();
  });

  it("avec le code du foyer, la lecture part bien", async () => {
    await db.reglages.put({ cle: "codeEcho", valeur: "abc" });
    await expect(lireDocument("Rendez-vous jeudi 9 h")).rejects.toThrow(/Pas de connexion avec Echo/);
    expect(envoi).toHaveBeenCalledTimes(1);
  });
});

// Echo quitté pendant la lecture : le serveur finit seul, et le téléphone revient chercher le résultat avec sa clé.
describe("ticket repris après avoir quitté Echo", () => {
  const lu = { lisible: true, magasin: "Migros", date: "", total: 0.65, monnaie: "CHF", remarque: "", lignes: [{ nom: "Bananes", qte: "260 g", prix: 0.65, lieu: "placard", jours: 0, course: "", sur: true }] };
  const rep = (statut: number, corps: unknown) => Promise.resolve(new Response(JSON.stringify(corps), { status: statut }));
  beforeEach(async () => { await db.reglages.clear(); await db.reglages.put({ cle: "codeEcho", valeur: "abc" }); envoi.mockClear(); });

  it("attend que le serveur ait fini, rend la lecture et oublie la clé", async () => {
    const { reprendreTicket, ticketEnAttente } = await import("./ticket");
    await db.reglages.put({ cle: "ticketEnCours", valeur: { cle: "cle12345", quand: Date.now(), courses: [] } });
    const en = (await ticketEnAttente())!;
    expect(en.cle).toBe("cle12345");
    envoi.mockImplementationOnce(() => rep(202, { encours: true })).mockImplementationOnce(() => rep(200, lu));
    const r = await reprendreTicket(en, 1);
    expect(r.lignes[0]).toMatchObject({ nom: "Bananes", qte: "260 g", prix: 0.65 });
    expect(JSON.parse((envoi.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toEqual({ reprendre: "cle12345" });
    expect(await db.reglages.get("ticketEnCours")).toBeUndefined();
  });

  it("dit de reprendre la photo si le serveur n'a plus rien", async () => {
    const { reprendreTicket } = await import("./ticket");
    envoi.mockImplementationOnce(() => rep(404, { erreur: "perdu" }));
    await expect(reprendreTicket({ cle: "cle99999", quand: Date.now(), courses: [] }, 1)).rejects.toThrow(/Reprends le ticket en photo/);
  });

  it("une lecture trop vieille n'est plus proposée", async () => {
    const { ticketEnAttente } = await import("./ticket");
    await db.reglages.put({ cle: "ticketEnCours", valeur: { cle: "vieille12", quand: Date.now() - 50 * 60_000, courses: [] } });
    expect(await ticketEnAttente()).toBeNull();
    expect(await db.reglages.get("ticketEnCours")).toBeUndefined();
  });
});
