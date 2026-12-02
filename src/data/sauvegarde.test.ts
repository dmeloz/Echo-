import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toasts: string[] = [];
let annuler: (() => unknown) | undefined; // le bouton « Annuler » du dernier message qui en a un
vi.mock("sonner", () => ({ toast: vi.fn((m: string, o?: { action?: { onClick: () => unknown } }) => { toasts.push(m); if (o?.action) annuler = o.action.onClick; }) }));
vi.stubGlobal("navigator", {});
const stock = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => stock.get(k) ?? null, setItem: (k: string, v: string) => stock.set(k, v), removeItem: (k: string) => stock.delete(k) });

import type { Tache } from "../lib/types";
import { lireFile } from "../sync/file";
import { GENRES } from "../sync/genres";
import { db } from "./db";
import { contenuSauvegarde, importer, photosAbsentes } from "./sauvegarde";

const tache: Tache = { id: "t1", titre: "Appeler le plombier", qui: "moi", jour: "2026-12-02", heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1 };
const article = { id: "a1", nom: "Citrons", qte: "2", rayon: "fruits", par: "moi", cree: 1 };
const corvee = { id: "c1", nom: "Litière", piece: "", tous: 2, taille: 2, qui: "libre", fait: null, cree: 1 };
const depense = { id: "d1", jour: "2026-12-02", c: 1250, quoi: "Pizza", cat: "plaisir", qui: "commun", cree: 1 };
const papier = { id: "p1", titre: "Assurance", dossier: "assurances", photos: ["abcd1234.jpg"], cree: 1 };
const salaire = (c: number) => ({ id: "revenu-moi", nom: "Salaire", sorte: "revenu", qui: "moi", rythme: "mois", valeurs: [{ des: "2026-12", c, quand: 1 }], cree: 1 });
const souvenir = (i: number) => ({ id: `s${i}`, quand: i, texte: `Souvenir ${i}`, par: "Dany" });

const toutVider = () => Promise.all([db.taches, db.photos, db.reglages, db.horaires, db.cuisine_codes, ...Object.values(GENRES).map((g) => g.table)].map((t) => t.clear()));
const fichier = (contenu: unknown) => new File([JSON.stringify(contenu)], "echo-sauvegarde.json", { type: "application/json" });

beforeEach(async () => { await toutVider(); toasts.length = 0; stock.clear(); annuler = undefined; });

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
      { id: "abcd1234.jpg", tacheId: "papier:p1", data: png, cree: 1 },
      { id: "efgh5678.jpg", tacheId: "papier:inconnu", data: png, cree: 1 },
    ] }));
    expect((await db.photos.toArray()).map((p) => p.id)).toEqual(["abcd1234.jpg"]);
    expect((await db.maison_papiers.get("p1"))?.photos).toEqual(["abcd1234.jpg"]); // le papier la porte toujours
  });

  it("une photo de papier pas encore venue du foyer est comptée comme absente du fichier", async () => {
    await db.maison_papiers.put(papier as never);
    expect(photosAbsentes(await contenuSauvegarde())).toBe(1);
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

describe("récupérer ajoute ce qui manque, sans rien remplacer", () => {
  it("une ligne déjà sur ce téléphone reste telle quelle (une vieille sauvegarde ne fait rien revenir)", async () => {
    await db.taches.put({ ...tache, titre: "Plombier appelé", fait: 5 });
    await db.cuisine_courses.put({ ...article, nom: "Citrons verts" } as never);
    await importer(fichier({ app: "echo", version: 2, taches: [tache, { ...tache, id: "t2" }], modules: { course: [article] } }));
    expect((await db.taches.get("t1"))?.titre).toBe("Plombier appelé");
    expect((await db.cuisine_courses.get("a1"))?.nom).toBe("Citrons verts");
    expect(await db.taches.count()).toBe(2);
    expect(toasts.at(-1)).toBe("1 tâche récupérée (2 déjà sur ce téléphone, gardés tels quels)");
  });

  it("tout déjà là : rien ne change, et le message le dit", async () => {
    await db.taches.put(tache); stock.clear(); // cette écriture-là est d'ici : seule la récupération compte
    await importer(fichier({ app: "echo", version: 2, taches: [tache], modules: {} }));
    expect(toasts.at(-1)).toBe("Rien de nouveau : tout était déjà sur ce téléphone");
    expect(lireFile()).toEqual({});
  });

  it("une ligne de départ du Budget encore vide ici prend celle, remplie, du fichier ; une remplie ici reste", async () => {
    await db.budget_postes.put(salaire(0) as never);
    await importer(fichier({ app: "echo", version: 2, taches: [], modules: { budget_poste: [salaire(650000)] } }));
    expect((await db.budget_postes.get("revenu-moi"))?.valeurs[0].c).toBe(650000);
    await importer(fichier({ app: "echo", version: 2, taches: [], modules: { budget_poste: [salaire(500000)] } }));
    expect((await db.budget_postes.get("revenu-moi"))?.valeurs[0].c).toBe(650000);
  });

  it("ce qui est ajouté part au foyer, noté une fois la récupération réussie", async () => {
    await importer(fichier({ app: "echo", version: 2, taches: [tache], horaires: [{ qui: "moi", jour: "2026-12-03", code: "C6" }], modules: { course: [article] } }));
    expect(Object.keys(lireFile()).sort()).toEqual(["course:a1", "horaire:moi|2026-12-03", "tache:t1"]);
  });

  it("la mémoire d'Echo ne dépasse pas 40 souvenirs : les plus récents du fichier qui tiennent", async () => {
    await db.echo_memoire.bulkPut(Array.from({ length: 39 }, (_, i) => souvenir(i)));
    await importer(fichier({ app: "echo", version: 2, taches: [], modules: { memoire: [souvenir(100), souvenir(101), souvenir(102)] } }));
    expect(await db.echo_memoire.count()).toBe(40);
    expect(await db.echo_memoire.get("s102")).toBeTruthy();
    expect(toasts.at(-1)).toBe("1 élément des modules récupéré (2 souvenirs d'Echo en trop)");
  });

  it("les basiques et les codes-barres déjà scannés reviennent aussi", async () => {
    await db.reglages.put({ cle: "cuisineBasiques", valeur: ["Lait", "Pain"] });
    await db.cuisine_codes.put({ code: "7610000000004", nom: "Lait entier", qte: "1 l" });
    const contenu = await contenuSauvegarde();
    await toutVider();
    await importer(fichier(contenu));
    expect((await db.reglages.get("cuisineBasiques"))?.valeur).toEqual(["Lait", "Pain"]);
    expect(await db.cuisine_codes.count()).toBe(1);
  });

  it("les photos d'une tâche déjà là reviennent (la synchro ne les apporte pas)", async () => {
    await db.taches.put(tache);
    await importer(fichier({ app: "echo", version: 2, taches: [tache], photos: [{ id: "f1", tacheId: "t1", data: "data:image/png;base64,iVBORw0KGgo=", cree: 1 }] }));
    expect(await db.photos.get("f1")).toBeTruthy();
  });

  it("un réglage déjà là n'est pas remplacé ; deux fois la même tâche dans le fichier n'est pas une ligne illisible", async () => {
    await db.reglages.put({ cle: "cuisineBasiques", valeur: ["Café"] });
    await importer(fichier({ app: "echo", version: 2, taches: [tache, tache], reglages: [{ cle: "cuisineBasiques", valeur: ["Lait"] }] }));
    expect((await db.reglages.get("cuisineBasiques"))?.valeur).toEqual(["Café"]);
    expect(toasts.at(-1)).toBe("1 tâche récupérée");
  });

  it("« Annuler » retire ce qui vient d'être ajouté, remet la ligne de départ d'avant, et le dit au foyer", async () => {
    await db.budget_postes.put(salaire(0) as never);
    await importer(fichier({ app: "echo", version: 2, taches: [tache], modules: { course: [article], budget_poste: [salaire(650000)] } }));
    stock.clear();
    await annuler?.();
    expect(await db.taches.count()).toBe(0);
    expect(await db.cuisine_courses.count()).toBe(0);
    expect((await db.budget_postes.get("revenu-moi"))?.valeurs[0].c).toBe(0);
    expect(Object.keys(lireFile()).sort()).toEqual(["budget_poste:revenu-moi", "course:a1", "tache:t1"]);
    expect(toasts.at(-1)).toBe("Récupération annulée");
  });

  it("un code de travail qui n'en est pas un (« toString ») est laissé de côté", async () => {
    await importer(fichier({ app: "echo", version: 2, taches: [], horaires: [{ qui: "moi", jour: "2026-12-03", code: "toString" }] }));
    expect(await db.horaires.count()).toBe(0);
  });
});
