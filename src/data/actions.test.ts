import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: vi.fn() }));
vi.stubGlobal("navigator", {});

import { auJour } from "../lib/dates";
import type { Tache } from "../lib/types";
import { DELAI_CORBEILLE, aDemain, ajouter, cocher, decocher, direMerci, donnerA, modifier, prendre, premierLancement, remettre, rendre, supprimer, viderVieilleCorbeille, vuRendue } from "./actions";
import { db } from "./db";
import { nettoyerTache } from "../lib/valider";

// La tâche qui vient d'être ajoutée : les id sont tirés au hasard, la dernière de la table n'est pas forcément la nouvelle.
const nouvelle = async (x: Partial<Tache> = {}) => {
  const avant = new Set(await db.taches.toCollection().primaryKeys());
  await ajouter({ titre: "Test", qui: "moi", jour: auJour(), heure: "", niveau: null, repete: "", note: "", ...x });
  return (await db.taches.toArray()).find((t) => !avant.has(t.id))!;
};

beforeEach(async () => { await db.taches.clear(); await db.photos.clear(); await db.reglages.clear(); await db.corbeille.clear(); });

describe("les données (vraie base, en mémoire)", () => {
  it("premier lancement : les exemples ne sont posés qu'une fois, même lancé deux fois en même temps", async () => {
    await Promise.all([premierLancement(), premierLancement()]);
    await premierLancement();
    expect(await db.taches.count()).toBe(6);
  });

  it("cocher puis annuler remet la tâche comme avant", async () => {
    const t = await nouvelle();
    await cocher(t);
    expect((await db.taches.get(t.id))!.faitLe).toBe(auJour());
    await decocher(t.id);
    expect(await db.taches.get(t.id)).toMatchObject({ fait: null, faitLe: null });
  });

  it("deux touchers rapides ne créent pas deux fois la tâche qui revient", async () => {
    const t = await nouvelle({ repete: "semaine" });
    await Promise.all([cocher(t), cocher(t)]);
    expect(await db.taches.count()).toBe(2);
    expect((await db.taches.get(t.id))!.fait).toBeTruthy();
  });

  it("annuler une tâche qui revient retire la suivante", async () => {
    const t = await nouvelle({ repete: "jour" });
    await cocher(t);
    expect(await db.taches.count()).toBe(2);
    await decocher(t.id);
    expect(await db.taches.count()).toBe(1);
  });

  it("à demain déplace la tâche sans la perdre", async () => {
    const t = await nouvelle();
    await aDemain(t);
    expect((await db.taches.get(t.id))!.jour).toBe(auJour(1));
  });

  it("supprimer garde les photos tant que la tâche est à la corbeille, puis les enlève", async () => {
    await ajouter({ titre: "Avec photo", qui: "moi", jour: auJour(), heure: "", niveau: null, repete: "", note: "" }, [new Blob(["x"])]);
    const t = (await db.taches.toArray())[0];
    expect(await db.photos.count()).toBe(1);
    await supprimer(t.id);
    expect(await db.taches.count()).toBe(0);
    expect(await db.photos.count()).toBe(1);
    await viderVieilleCorbeille(Date.now() + DELAI_CORBEILLE + 60_000);
    expect(await db.photos.count()).toBe(0);
  });

  it("corbeille : une tâche effacée se remet, et part pour de bon après 30 jours", async () => {
    const t = await nouvelle({ titre: "À garder" });
    await supprimer(t.id);
    expect(await db.taches.count()).toBe(0);
    expect((await db.corbeille.get(t.id))?.par).toBe("Dany");
    await remettre(t.id);
    expect((await db.taches.get(t.id))?.titre).toBe("À garder");
    expect(await db.corbeille.count()).toBe(0);
    await supprimer(t.id);
    await viderVieilleCorbeille(Date.now() + DELAI_CORBEILLE - 60_000);
    expect(await db.corbeille.count()).toBe(1);
    await viderVieilleCorbeille(Date.now() + DELAI_CORBEILLE + 60_000);
    expect(await db.corbeille.count()).toBe(0);
  });

  it("merci (V2, VD5) : seulement pour ce que l'autre a fait, une fois, et décocher l'efface", async () => {
    const t = await nouvelle();
    await db.taches.update(t.id, { fait: 1, faitLe: auJour(), faitPar: "elle" });
    const mienne = await nouvelle();
    await db.taches.update(mienne.id, { fait: 1, faitLe: auJour(), faitPar: "moi" });
    await direMerci([(await db.taches.get(t.id))!, (await db.taches.get(mienne.id))!], "Sarah");
    expect((await db.taches.get(t.id))?.merci).toBe("moi");
    expect((await db.taches.get(mienne.id))?.merci).toBeUndefined();
    expect(nettoyerTache({ ...(await db.taches.get(t.id)), merci: "elle" })?.merci).toBeUndefined(); // pas de merci à soi-même
    expect(nettoyerTache({ ...(await db.taches.get(t.id)), fait: null })?.merci).toBeUndefined();
    await decocher(t.id);
    expect((await db.taches.get(t.id))?.merci).toBeUndefined();
  });

  it("cocher note qui l'a fait", async () => {
    await db.reglages.put({ cle: "proprio", valeur: "elle" });
    const t = await nouvelle();
    await cocher(t);
    expect((await db.taches.get(t.id))?.faitPar).toBe("elle");
  });
  // V2, VD2 : proposer plutôt qu'attribuer. Le téléphone est celui de « moi » (rien n'est choisi), l'autre est « elle ».
  it("une tâche ajoutée pour l'autre part comme une question ; pour soi ou à deux, non", async () => {
    expect((await nouvelle({ qui: "elle" })).propose).toBe("moi");
    expect((await nouvelle({ qui: "moi" })).propose).toBeUndefined();
    expect((await nouvelle({ qui: "nous" })).propose).toBeUndefined();
    expect((await nouvelle({ qui: "elle", heure: "10:00", evt: true })).propose).toBeUndefined();
  });

  it("donner une tâche à l'autre la propose ; la reprendre retire la question", async () => {
    const t = await nouvelle();
    await donnerA(t, "elle", "Sarah");
    expect(await db.taches.get(t.id)).toMatchObject({ qui: "elle", propose: "moi" });
    await donnerA((await db.taches.get(t.id))!, "moi", "toi");
    const apres = (await db.taches.get(t.id))!;
    expect(apres.qui).toBe("moi");
    expect(apres.propose).toBeUndefined();
  });

  it("celui ou celle qui reçoit répond : « Je prends » la garde, « Pas moi » la rend comme une question", async () => {
    // Le téléphone de Sarah (« elle ») : Dany (« moi ») lui a proposé deux choses.
    await db.reglages.put({ cle: "proprio", valeur: "elle" });
    await db.taches.bulkAdd([
      { id: "a", titre: "Poubelles", qui: "elle", propose: "moi", jour: auJour(), heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1 },
      { id: "b", titre: "Garage", qui: "elle", propose: "moi", jour: auJour(), heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 2 },
    ]);
    await prendre((await db.taches.get("a"))!);
    const prise = (await db.taches.get("a"))!;
    expect(prise.qui).toBe("elle");
    expect(prise.propose).toBeUndefined();
    // « Pas moi » : elle redevient la tâche de Dany (plus de question), marquée « rendue » pour qu'il le lise une fois.
    await rendre((await db.taches.get("b"))!, "Dany");
    const rendue = (await db.taches.get("b"))!;
    expect(rendue).toMatchObject({ qui: "moi", rendue: true });
    expect(rendue.propose).toBeUndefined();
    await vuRendue(rendue);
    expect((await db.taches.get("b"))!.rendue).toBeUndefined();
  });

  it("cochée puis décochée par celui qui l'a donnée, la question revient telle qu'elle était", async () => {
    const t = await nouvelle({ qui: "elle" });
    await cocher(t);
    await decocher(t.id);
    expect(await db.taches.get(t.id)).toMatchObject({ qui: "elle", propose: "moi", fait: null });
  });

  it("la changer, c'est répondre ; faite par celui ou celle qui la reçoit, la suivante n'est plus une question", async () => {
    await db.reglages.put({ cle: "proprio", valeur: "elle" });
    const base = { titre: "Poubelles", qui: "elle" as const, propose: "moi" as const, jour: auJour(), heure: "", niveau: null, note: "", fait: null, faitLe: null };
    await db.taches.bulkAdd([{ ...base, id: "a", repete: "", cree: 1 }, { ...base, id: "b", repete: "semaine", cree: 2 }]);
    await modifier("a", { titre: "Poubelles et verre", qui: "elle", jour: auJour(), heure: "", niveau: null, repete: "", note: "" });
    expect((await db.taches.get("a"))!.propose).toBeUndefined();
    await cocher((await db.taches.get("b"))!);
    const toutes = await db.taches.toArray();
    expect(toutes.find((x) => x.titre === "Poubelles" && !x.fait)?.propose).toBeUndefined();
  });

  it("celui qui l'a donnée la change sans répondre à la place de l'autre", async () => {
    const t = await nouvelle({ qui: "elle" });
    await modifier(t.id, { titre: "Test, avant midi", qui: "elle", jour: auJour(), heure: "", niveau: null, repete: "", note: "" });
    expect((await db.taches.get(t.id))!.propose).toBe("moi");
  });
});
