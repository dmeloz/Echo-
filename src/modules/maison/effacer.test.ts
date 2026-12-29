import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Le serveur du foyer est simulé : un dossier « F » qui contient deux photos, dont une qu'aucun papier ne porte plus.
const etat = { horsLigne: false, retraitRate: false };
const retirees: string[][] = [];
vi.mock("../../sync/moteur", () => ({ lireFoyer: async () => ({ id: "F" }) }));
vi.mock("../../sync/client", () => ({
  serveur: async () => {
    if (etat.horsLigne) throw new Error("pas d'internet");
    return { storage: { from: () => ({
      list: async (_d: string, o: { offset: number }) => ({ data: o.offset ? [] : [{ name: "loin1111.jpg" }, { name: "orph2222.jpg" }], error: null }),
      remove: async (chemins: string[]) => {
        if (etat.retraitRate) return { data: null, error: { message: "non" } };
        retirees.push(chemins); return { data: [], error: null };
      },
    }) } };
  },
}));

async function preparer() {
  const { db } = await import("../../data/db");
  await db.photos.clear(); await db.maison_papiers.clear(); await db.reglages.clear();
  await db.maison_papiers.put({ id: "p", titre: "Bail", dossier: "logement", emetteur: "", note: "", quoi: "", repete: "", photos: ["ici0000.jpg", "loin1111.jpg"], cree: 1 });
  const blob = new Blob(["x"]);
  await db.photos.bulkPut([{ id: "ici0000.jpg", tacheId: "papier:p", blob, cree: 1 }, { id: "photo-tache", tacheId: "t1", blob, cree: 1 }]);
  await db.reglages.put({ cle: "maisonPhotosEnvoyees", valeur: ["ici0000.jpg"] });
  return db;
}

describe("Maison : Tout effacer retire les photos des papiers", () => {
  beforeEach(() => { etat.horsLigne = false; etat.retraitRate = false; retirees.length = 0; });

  it("rien n'est retiré avant l'effacement ; après, tout le dossier du foyer part, même les photos pas téléchargées ou orphelines", async () => {
    const db = await preparer();
    const { preparerToutEffacer } = await import("./photosPapiers");
    const ensuite = await preparerToutEffacer();
    expect(retirees).toEqual([]);
    expect(await db.photos.count()).toBe(2);
    await ensuite();
    expect(retirees.flat().sort()).toEqual(["F/ici0000.jpg", "F/loin1111.jpg", "F/orph2222.jpg"]);
    expect(await db.reglages.get("maisonPhotosEnvoyees")).toBeUndefined();
    expect(await db.reglages.get("maisonPhotosAEffacer")).toBeUndefined();
  });

  it("sans internet : l'effacement n'est pas bloqué, et les photos connues partent du serveur à la prochaine ouverture de Papiers", async () => {
    const db = await preparer();
    const { preparerToutEffacer, envoyerEnAttente } = await import("./photosPapiers");
    etat.horsLigne = true;
    const ensuite = await preparerToutEffacer();
    await db.photos.clear(); await db.maison_papiers.clear(); // ce que fait toutEffacer
    await ensuite();
    expect(retirees).toEqual([]);
    expect(((await db.reglages.get("maisonPhotosAEffacer"))?.valeur as string[]).sort()).toEqual(["ici0000.jpg", "loin1111.jpg"]);
    etat.horsLigne = false;
    await envoyerEnAttente();
    expect(retirees.flat().sort()).toEqual(["F/ici0000.jpg", "F/loin1111.jpg"]);
    expect(await db.reglages.get("maisonPhotosAEffacer")).toBeUndefined();
  });

  it("un retrait refusé par le serveur est gardé pour plus tard", async () => {
    const db = await preparer();
    const { preparerToutEffacer } = await import("./photosPapiers");
    etat.retraitRate = true;
    await (await preparerToutEffacer())();
    expect(((await db.reglages.get("maisonPhotosAEffacer"))?.valeur as string[]).length).toBe(3);
  });
});
