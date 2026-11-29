import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";

// Le serveur du foyer est simulé : un dossier « F » qui contient deux photos, dont une qu'aucun papier ne porte plus.
const retirees: string[][] = [];
vi.mock("../../sync/moteur", () => ({ lireFoyer: async () => ({ id: "F" }) }));
vi.mock("../../sync/client", () => ({
  serveur: async () => ({
    storage: { from: () => ({
      list: async (_d: string, o: { offset: number }) => ({ data: o.offset ? [] : [{ name: "loin1111.jpg" }, { name: "orph2222.jpg" }], error: null }),
      remove: async (chemins: string[]) => { retirees.push(chemins); return { data: [], error: null }; },
    }) },
  }),
}));

describe("Maison : Tout effacer retire les photos des papiers", () => {
  it("sur le téléphone et dans le dossier du foyer, même celles pas encore téléchargées ou orphelines", async () => {
    const { db } = await import("../../data/db");
    const { oublierToutesLesPhotos } = await import("./photosPapiers");
    await db.maison_papiers.put({ id: "p", titre: "Bail", dossier: "logement", emetteur: "", note: "", quoi: "", repete: "", photos: ["ici0000.jpg", "loin1111.jpg"], cree: 1 });
    const blob = new Blob(["x"]);
    await db.photos.bulkPut([{ id: "ici0000.jpg", tacheId: "papier:p", blob, cree: 1 }, { id: "photo-tache", tacheId: "t1", blob, cree: 1 }]);
    await db.reglages.put({ cle: "maisonPhotosEnvoyees", valeur: ["ici0000.jpg"] });
    await oublierToutesLesPhotos();
    expect(retirees.flat().sort()).toEqual(["F/ici0000.jpg", "F/loin1111.jpg", "F/orph2222.jpg"]);
    expect((await db.photos.toArray()).map((x) => x.id)).toEqual(["photo-tache"]); // les photos des tâches ne sont pas à Maison
    expect(await db.reglages.get("maisonPhotosEnvoyees")).toBeUndefined();
  });
});
