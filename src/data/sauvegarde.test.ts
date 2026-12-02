import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toasts: string[] = [];
vi.mock("sonner", () => ({ toast: vi.fn((m: string) => { toasts.push(m); }) }));
vi.stubGlobal("navigator", {});

import type { Tache } from "../lib/types";
import { GENRES } from "../sync/genres";
import { db } from "./db";
import { contenuSauvegarde, importer } from "./sauvegarde";

const tache: Tache = { id: "t1", titre: "Appeler le plombier", qui: "moi", jour: "2026-12-02", heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1 };
const article = { id: "a1", nom: "Citrons", qte: "2", rayon: "fruits", par: "moi", cree: 1 };
const corvee = { id: "c1", nom: "Litière", piece: "", tous: 2, taille: 2, qui: "libre", fait: null, cree: 1 };
const depense = { id: "d1", jour: "2026-12-02", c: 1250, quoi: "Pizza", cat: "plaisir", qui: "commun", cree: 1 };
const papier = { id: "p1", titre: "Assurance", dossier: "assurances", photos: ["ph1.jpg"], cree: 1 };

const toutVider = () => Promise.all([db.taches, db.photos, db.reglages, db.horaires, ...Object.values(GENRES).map((g) => g.table)].map((t) => t.clear()));
const fichier = (contenu: unknown) => new File([JSON.stringify(contenu)], "echo-sauvegarde.json", { type: "application/json" });

beforeEach(async () => { await toutVider(); toasts.length = 0; });

describe("la sauvegarde garde tout (version 2)", () => {
  it("contient les modules : courses, corvées, dépenses, papiers", async () => {
    await db.taches.put(tache);
    await db.cuisine_courses.put(article as never);
    await db.maison_corvees.put(corvee as never);
    await db.budget_depenses.put(depense as never);
    const f = await contenuSauvegarde();
    expect(f.version).toBe(2);
    expect(f.modules?.course).toHaveLength(1);
    expect(f.modules?.corvee).toHaveLength(1);
    expect(f.modules?.budget_depense).toHaveLength(1);
    expect(Object.keys(f.modules ?? {})).toEqual(Object.keys(GENRES));
  });

  it("sauvegarder puis récupérer sur un téléphone neuf rend les mêmes lignes", async () => {
    await db.taches.put(tache);
    await db.cuisine_courses.put(article as never);
    await db.maison_corvees.put(corvee as never);
    await db.budget_depenses.put(depense as never);
    const contenu = await contenuSauvegarde();
    await toutVider();
    await importer(fichier(contenu));
    expect((await db.taches.get("t1"))?.titre).toBe("Appeler le plombier");
    expect((await db.cuisine_courses.get("a1"))?.nom).toBe("Citrons");
    expect((await db.maison_corvees.get("c1"))?.tous).toBe(2);
    expect((await db.budget_depenses.get("d1"))?.c).toBe(1250);
    expect(toasts.at(-1)).toBe("1 tâche et 3 éléments des modules récupérés");
  });

  it("les lignes abîmées d'un module sont laissées de côté, pas le reste", async () => {
    await importer(fichier({ app: "echo", version: 2, taches: [tache], modules: {
      course: [article, { id: "", nom: "sans id" }, "rien", null],
      budget_depense: [{ ...depense, c: "beaucoup" }],
      inconnu: [{ id: "x" }],
    } }));
    expect(await db.cuisine_courses.count()).toBe(1);
    expect(await db.budget_depenses.count()).toBe(0);
    expect(toasts.at(-1)).toBe("1 tâche et 1 élément des modules récupérés (4 lignes illisibles laissées de côté)");
  });

  it("une photo suit son papier, une photo sans tâche ni papier est ignorée", async () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    await importer(fichier({ app: "echo", version: 2, taches: [], modules: { papier: [papier] }, photos: [
      { id: "ph1.jpg", tacheId: "papier:p1", data: png, cree: 1 },
      { id: "ph2.jpg", tacheId: "papier:inconnu", data: png, cree: 1 },
    ] }));
    expect((await db.photos.toArray()).map((p) => p.id)).toEqual(["ph1.jpg"]);
  });

  it("un fichier version 1 (sans modules) se lit toujours, comme avant", async () => {
    await importer(fichier({ app: "echo", version: 1, taches: [tache], photos: [], reglages: [] }));
    expect(await db.taches.count()).toBe(1);
    expect(toasts.at(-1)).toBe("1 tâche récupérée");
  });

  it("« modules » qui n'est pas une liste par genre est ignoré sans casser l'import", async () => {
    await importer(fichier({ app: "echo", version: 2, taches: [tache], modules: ["course"] }));
    expect(await db.taches.count()).toBe(1);
    expect(await db.cuisine_courses.count()).toBe(0);
  });
});
