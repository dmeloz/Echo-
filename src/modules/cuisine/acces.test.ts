import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Un téléphone ni relié au foyer ni muni du code : le serveur refuserait la photo.
// Le 28/12/2026, ce refus a fait attendre l'app 160 secondes : maintenant, Echo le dit sans rien envoyer.
vi.stubGlobal("navigator", { onLine: true });
const envoi = vi.fn(() => Promise.reject(new Error("rien ne doit partir")));
vi.stubGlobal("fetch", envoi);

import { db } from "../../data/db";
import { lireTicket, ErreurTicket } from "./ticket";
import { lireDocument } from "../planning/lireDocument";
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
