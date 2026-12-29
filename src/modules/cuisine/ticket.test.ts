import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.fn();
vi.mock("sonner", () => ({ toast: (...a: unknown[]) => toast(...a) }));
vi.stubGlobal("navigator", { onLine: false });
const memoire = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => memoire.get(k) ?? null, setItem: (k: string, v: string) => memoire.set(k, v), removeItem: (k: string) => memoire.delete(k) });

import { db } from "../../data/db";
import { lireFile } from "../../sync/file";
import { ajouterArticles, ajouterProduit, compterProduit, noterReste } from "./actions";
import { lireQuantite, nettoyerLecture, nettoyerTicket } from "./donnees";
import { dejaRange, jourDuTicket, rangerTicket } from "./ticket";

const NOW = new Date("2026-11-27T18:00:00");
const brut = {
  lisible: true, magasin: "Migros", date: "2026-11-27", total: 23.4, monnaie: "CHF", remarque: "",
  lignes: [
    { nom: "Lait demi-écrémé", qte: "1 L", prix: 1.6, lieu: "frigo", jours: 7, course: "Lait", sur: true },
    { nom: "Blanc de poulet", qte: "500 g", prix: 9.8, lieu: "frigo", jours: 2, course: "", sur: true },
    { nom: "Riz basmati", qte: "1 kg", prix: 3.2, lieu: "placard", jours: 9, course: "Riz", sur: false },
    { nom: "Sac en papier", qte: "", prix: 0.3, lieu: "poubelle", jours: 0, course: "Lait", sur: true },
    { nom: "", qte: "", prix: 1, lieu: "frigo", jours: 0, course: "", sur: true },
  ],
};

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  memoire.clear(); toast.mockClear();
});

describe("ce qu'Echo a lu sur le ticket", () => {
  it("garde les lignes valides, borne les lieux et ne coche un article qu'une fois", () => {
    const lu = nettoyerLecture(brut, ["Lait", "Riz"]);
    expect(lu.lignes.map((l) => l.nom)).toEqual(["Lait", "Blanc de poulet", "Riz", "Sac en papier"]); // relié à un article : le nom de la liste
    expect(lu.lignes[3]).toMatchObject({ lieu: "aucun", course: "" }); // lieu inconnu, « Lait » déjà pris par la première ligne
    expect(lu.lignes[2].jours).toBe(0); // pas de date estimée hors du frigo
    expect(lu.lignes[2].sur).toBe(false);
  });
  it("refuse un article qui n'est pas dans la liste, et un ticket sans ligne", () => {
    expect(nettoyerLecture(brut, []).lignes.every((l) => !l.course)).toBe(true);
    expect(nettoyerLecture({ lisible: true, lignes: [] }, []).lisible).toBe(false);
    expect(nettoyerLecture("n'importe quoi", []).lisible).toBe(false);
  });
  it("prend le jour écrit sur le ticket seulement s'il est plausible", () => {
    const lu = nettoyerLecture(brut, []);
    expect(jourDuTicket(lu, NOW)).toBe("2026-11-27");
    expect(jourDuTicket({ ...lu, date: "2027-01-01" }, NOW)).toBe("2026-11-27");
    expect(jourDuTicket({ ...lu, date: "2024-01-01" }, NOW)).toBe("2026-11-27");
    expect(jourDuTicket({ ...lu, date: "2026-11-25" }, NOW)).toBe("2026-11-25");
    expect(nettoyerLecture({ ...brut, date: "2026-11-31" }, []).date).toBe("");
    expect(nettoyerLecture({ ...brut, date: "2026-13-45" }, []).date).toBe("");
    expect(nettoyerLecture({ ...brut, lignes: Array.from({ length: 90 }, (_, i) => ({ nom: "Produit " + i, lieu: "placard" })) }, []).remarque).toMatch(/80 premières/);
  });
});

describe("ranger le ticket", () => {
  it("la réponse à « Combien ? » s'écrit aussi sur un produit déjà au stock, et Annuler remet l'ancien", async () => {
    await db.cuisine_stock.bulkAdd([{ id: "f", nom: "Farine", lieu: "placard", cree: 1 }, { id: "s", nom: "Sucre", lieu: "placard", qte: "500 g", cree: 2 }]);
    const ligne = { prix: 2, lieu: "placard" as const, jours: 0, course: "", sur: true, dit: true };
    const lignes = [{ ...ligne, nom: "Farine", qte: "1 kg" }, { ...ligne, nom: "Sucre", qte: "2 kg" }];
    await rangerTicket({ lisible: true, magasin: "Migros", date: "", total: 4, monnaie: "CHF", lignes, remarque: "" }, lignes, NOW);
    expect((await db.cuisine_stock.get("f"))?.qte).toBe("1 kg");
    expect((await db.cuisine_stock.get("s"))?.qte).toBe("2 kg");
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect((await db.cuisine_stock.get("f"))?.qte).toBeUndefined();
    expect((await db.cuisine_stock.get("s"))?.qte).toBe("500 g");
  });
  it("pris quand tout est coché, il finit aussi les courses, et un seul Annuler remet la liste comme avant", async () => {
    await ajouterArticles([{ nom: "Lait", qte: "" }, { nom: "Riz", qte: "" }, { nom: "Pommes", qte: "" }], true);
    // Lait et Pommes cochés au magasin ; Riz pas encore.
    for (const a of await db.cuisine_courses.toArray()) if (a.nom !== "Riz") await db.cuisine_courses.update(a.id, { fait: NOW.getTime() - 60_000 });
    const avant = (await db.cuisine_courses.toArray()).sort((a, b) => a.nom.localeCompare(b.nom));
    const habitudesAvant = await db.cuisine_habitudes.toArray();
    const lu = nettoyerLecture(brut, ["Riz", "Lait", "Pommes"]);
    await rangerTicket(lu, lu.lignes, NOW, true);
    expect(await db.cuisine_courses.count()).toBe(0);
    expect((await db.cuisine_habitudes.get("lait"))?.achats.length).toBeGreaterThan(0);
    expect(toast.mock.calls.at(-1)![0]).toMatch(/courses finies/);

    await toast.mock.calls.at(-1)![1].action.onClick();
    expect((await db.cuisine_courses.toArray()).sort((a, b) => a.nom.localeCompare(b.nom))).toEqual(avant);
    expect(await db.cuisine_habitudes.toArray()).toEqual(habitudesAvant);
  });
  it("remplit le stock, coche les courses, garde le ticket, et Annuler remet tout", async () => {
    await ajouterArticles([{ nom: "Lait", qte: "" }, { nom: "Riz", qte: "" }, { nom: "Pommes", qte: "" }], true);
    const lu = nettoyerLecture(brut, ["Lait", "Riz", "Pommes"]);
    const bilan = await rangerTicket(lu, lu.lignes, NOW);
    expect(bilan).toEqual({ stock: 3, coches: 2 });
    const stock = await db.cuisine_stock.toArray();
    expect(stock.map((p) => p.nom).sort()).toEqual(["Blanc de poulet", "Lait", "Riz"]);
    expect(stock.find((p) => p.nom === "Blanc de poulet")).toMatchObject({ lieu: "frigo", avant: "2026-11-29" });
    expect(stock.find((p) => p.nom === "Riz")!.avant).toBeUndefined();
    const courses = await db.cuisine_courses.toArray();
    expect(courses.filter((a) => a.fait).map((a) => a.nom).sort()).toEqual(["Lait", "Riz"]);
    const [t] = await db.cuisine_tickets.toArray();
    expect(t).toMatchObject({ magasin: "Migros", date: "2026-11-27", total: 23.4, monnaie: "CHF" });
    expect(t.lignes).toHaveLength(4);
    expect(await dejaRange(lu, NOW)).toBe(true);
    // Le ticket part au foyer comme le reste.
    expect(Object.keys(lireFile())).toContain("ticket:" + t.id);

    await toast.mock.calls.at(-1)![1].action.onClick();
    expect(await db.cuisine_stock.count()).toBe(0);
    expect(await db.cuisine_tickets.count()).toBe(0);
    expect((await db.cuisine_courses.toArray()).some((a) => a.fait)).toBe(false);
  });
  it("ne double pas un produit déjà au même endroit : sa date est rafraîchie", async () => {
    await db.cuisine_stock.add({ id: "p1", nom: "Blanc de poulet", lieu: "frigo", avant: "2026-11-20", cree: 1 });
    const lu = nettoyerLecture(brut, []);
    const bilan = await rangerTicket(lu, lu.lignes.slice(1, 2), NOW);
    expect(bilan.stock).toBe(0);
    expect(await db.cuisine_stock.toArray()).toEqual([{ id: "p1", nom: "Blanc de poulet", lieu: "frigo", avant: "2026-11-29", qte: "500 g", cree: 1 }]);
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect((await db.cuisine_stock.get("p1"))!.avant).toBe("2026-11-20");
  });
  it("rangé ailleurs qu'au frigo, le produit n'a pas de date ; racheté sans estimation, l'ancienne date part", async () => {
    await db.cuisine_stock.add({ id: "p1", nom: "Lait demi-écrémé", lieu: "frigo", avant: "2026-11-20", cree: 1 });
    const lu = nettoyerLecture(brut, []);
    await rangerTicket(lu, [{ ...lu.lignes[1], lieu: "congelateur" }, { ...lu.lignes[0], jours: 0 }], NOW);
    const stock = await db.cuisine_stock.toArray();
    expect(stock.find((p) => p.lieu === "congelateur")!.avant).toBeUndefined();
    expect(stock.find((p) => p.id === "p1")!.avant).toBeUndefined();
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect(await db.cuisine_stock.toArray()).toEqual([{ id: "p1", nom: "Lait demi-écrémé", lieu: "frigo", avant: "2026-11-20", cree: 1 }]);
  });
  it("reconnaît un ticket déjà rangé même quand le total était illisible", async () => {
    const lu = { ...nettoyerLecture(brut, []), total: 0 };
    expect(await dejaRange(lu, NOW)).toBe(false);
    await rangerTicket(lu, lu.lignes.slice(0, 2), NOW);
    expect(await dejaRange(lu, NOW)).toBe(true);
  });
  it("une ligne décochée ou « pas au stock » ne va pas au stock", async () => {
    const lu = nettoyerLecture(brut, []);
    await rangerTicket(lu, [{ ...lu.lignes[0], lieu: "aucun" }], NOW);
    expect(await db.cuisine_stock.count()).toBe(0);
    expect((await db.cuisine_tickets.toArray())[0].lignes).toHaveLength(1);
  });
  it("nettoie un ticket reçu de l'autre téléphone", () => {
    expect(nettoyerTicket({ id: "t", date: "hier", par: "moi" })).toBeNull();
    expect(nettoyerTicket({ id: "t", date: "2026-11-27", par: "elle", total: "12", lignes: [{ nom: "Lait", prix: 1.6 }, { prix: 3 }] }))
      .toMatchObject({ total: 0, monnaie: "CHF", lignes: [{ nom: "Lait", qte: "", prix: 1.6 }] });
  });
});

describe("ce qu'il reste d'un produit", () => {
  const lait = { id: "p1", nom: "Lait", lieu: "frigo" as const, cree: 1 };
  it("à moitié ne touche pas aux courses ; presque fini le remet aux courses, Annuler défait", async () => {
    await db.cuisine_stock.add(lait);
    await noterReste("p1", "moitie");
    expect((await db.cuisine_stock.get("p1"))!.reste).toBe("moitie");
    expect(await db.cuisine_courses.count()).toBe(0);
    expect(toast).not.toHaveBeenCalled();
    await noterReste("p1", "peu");
    expect((await db.cuisine_courses.toArray()).map((a) => a.nom)).toEqual(["Lait"]);
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect((await db.cuisine_stock.get("p1"))!.reste).toBe("moitie");
    expect(await db.cuisine_courses.count()).toBe(0);
    await noterReste("p1", "plein");
    expect((await db.cuisine_stock.get("p1"))!.reste).toBeUndefined();
  });
  it("fini sort le produit du stock et le remet aux courses sans doubler", async () => {
    await db.cuisine_stock.add(lait);
    await ajouterArticles([{ nom: "Lait", qte: "" }], true);
    await noterReste("p1", "fini");
    expect(await db.cuisine_stock.count()).toBe(0);
    expect(await db.cuisine_courses.count()).toBe(1);
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect(await db.cuisine_stock.get("p1")).toEqual(lait);
    expect(await db.cuisine_courses.count()).toBe(1); // l'article était déjà là avant : il reste
  });
  it("racheté (ticket), un produit presque fini redevient plein", async () => {
    await db.cuisine_stock.add({ id: "p2", nom: "Riz basmati", lieu: "placard", reste: "peu", cree: 1 });
    const lu = nettoyerLecture(brut, []);
    await rangerTicket(lu, lu.lignes.slice(2, 3), NOW);
    expect(await db.cuisine_stock.toArray()).toEqual([{ id: "p2", nom: "Riz basmati", lieu: "placard", qte: "1 kg", cree: 1 }]);
  });
});

describe("compter les unités d'un produit", () => {
  it("lit le nombre d'unités dans la quantité", () => {
    expect(lireQuantite("6 x 25 cl")).toEqual({ nb: 6, qte: "25 cl" });
    expect(lireQuantite("6×25cl")).toEqual({ nb: 6, qte: "25cl" });
    expect(lireQuantite("4")).toEqual({ nb: 4 });
    expect(lireQuantite("1")).toEqual({});
    expect(lireQuantite("500 g")).toEqual({ qte: "500 g" });
    expect(lireQuantite("")).toEqual({});
  });
  it("un de moins à chaque fois ; au dernier il part aux courses, à zéro il sort du stock", async () => {
    await ajouterProduit("6 crèmes", "frigo");
    const [p] = await db.cuisine_stock.toArray();
    expect(p).toMatchObject({ nom: "Crèmes", nb: 6 });
    for (let i = 0; i < 4; i++) await compterProduit(p.id, -1);
    expect((await db.cuisine_stock.get(p.id))!.nb).toBe(2);
    expect(await db.cuisine_courses.count()).toBe(0);
    await compterProduit(p.id, -1);
    expect((await db.cuisine_stock.get(p.id))!.nb).toBe(1);
    expect((await db.cuisine_courses.toArray()).map((a) => a.nom)).toEqual(["Crèmes"]);
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect((await db.cuisine_stock.get(p.id))!.nb).toBe(2);
    expect(await db.cuisine_courses.count()).toBe(0);
    await compterProduit(p.id, -1); await compterProduit(p.id, -1);
    expect(await db.cuisine_stock.count()).toBe(0);
    expect(await db.cuisine_courses.count()).toBe(1);
  });
  it("le ticket garde le nombre, et un rachat s'ajoute à ce qu'il reste", async () => {
    const lu = nettoyerLecture({ ...brut, lignes: [{ nom: "Crème demi-écrémée", qte: "6 x 25 cl", prix: 5.4, lieu: "frigo", jours: 0, course: "", sur: true }] }, []);
    await rangerTicket(lu, lu.lignes, NOW);
    const [p] = await db.cuisine_stock.toArray();
    expect(p).toMatchObject({ nb: 6, qte: "25 cl" });
    await db.cuisine_stock.update(p.id, { nb: 1 });
    await rangerTicket({ ...lu, total: 9 }, lu.lignes, NOW);
    expect((await db.cuisine_stock.toArray()).map((x) => x.nb)).toEqual([7]);
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect((await db.cuisine_stock.get(p.id))!.nb).toBe(1);
  });
  it("deux lignes du même produit sur un ticket s'additionnent, et Annuler revient au départ", async () => {
    await db.cuisine_stock.add({ id: "c", nom: "Crème demi-écrémée", lieu: "frigo", nb: 1, cree: 1 });
    const l = { nom: "Crème demi-écrémée", qte: "6 x 25 cl", prix: 5.4, lieu: "frigo", jours: 0, course: "", sur: true };
    const lu = nettoyerLecture({ ...brut, lignes: [l, l, { ...l, nom: "Yaourts" }, { ...l, nom: "Yaourts" }] }, []);
    await rangerTicket(lu, lu.lignes, NOW);
    expect((await db.cuisine_stock.toArray()).map((x) => [x.nom, x.nb]).sort()).toEqual([["Crème demi-écrémée", 13], ["Yaourts", 12]]);
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect(await db.cuisine_stock.toArray()).toEqual([{ id: "c", nom: "Crème demi-écrémée", lieu: "frigo", nb: 1, cree: 1 }]);
  });
  it("ajoute plusieurs produits d'un coup à la main", async () => {
    await ajouterProduit("sel, poivre, 4 yaourts", "placard");
    expect((await db.cuisine_stock.toArray()).map((x) => [x.nom, x.nb ?? 0])).toEqual(expect.arrayContaining([["Sel", 0], ["Poivre", 0], ["Yaourts", 4]]));
  });
});

// Le ticket Migros du 28/12/2026 : le lait rangé sous un autre nom a fait un doublon, et rien ne disait « 6 », « 10 » ou « 1 kg ».
describe("un seul nom, et la quantité qu'on a dite", () => {
  const ligne = (nom: string, x: Partial<{ qte: string; lieu: string; course: string; dit: boolean; jours: number; place: boolean }> = {}) =>
    ({ nom, qte: "", prix: 1, lieu: "placard" as const, jours: 0, course: "", sur: true, ...x }) as never;
  const lu = { lisible: true, magasin: "Migros", date: "2026-11-27", total: 5, monnaie: "CHF" as const, lignes: [], remarque: "" };

  it("le produit suivi au frigo n'est pas doublé au placard : il est rempli", async () => {
    await db.cuisine_stock.add({ id: "lait", nom: "Lait", lieu: "frigo", suivi: true, vide: true, cree: 1 });
    await rangerTicket(lu, [ligne("Lait", { qte: "6 x 1 L", dit: true })], NOW);
    expect(await db.cuisine_stock.toArray()).toEqual([{ id: "lait", nom: "Lait", lieu: "frigo", suivi: true, nb: 6, qte: "1 L", cree: 1 }]);
  });
  it("un produit du frigo lu « placard » n'est pas doublé non plus : il gagne les unités achetées", async () => {
    await db.cuisine_stock.add({ id: "l", nom: "Lait", lieu: "frigo", nb: 2, cree: 1 });
    await rangerTicket(lu, [ligne("Lait", { qte: "6" })], NOW);
    expect((await db.cuisine_stock.toArray()).map((x) => [x.lieu, x.nb])).toEqual([["frigo", 8]]);
  });
  it("une date à manger ne se perd pas : le frais et la conserve restent séparés", async () => {
    await db.cuisine_stock.bulkAdd([{ id: "t", nom: "Tomates", lieu: "placard", cree: 1 }, { id: "l", nom: "Lait", lieu: "frigo", avant: "2026-11-28", reste: "moitie", cree: 2 }]);
    await rangerTicket(lu, [ligne("Tomates", { lieu: "frigo", jours: 6 }), ligne("Lait", { qte: "6" })], NOW);
    const s = await db.cuisine_stock.toArray();
    expect(s).toHaveLength(4);
    expect(s.find((x) => x.nom === "Tomates" && x.lieu === "frigo")!.avant).toBeTruthy();
    expect(s.find((x) => x.id === "l")).toMatchObject({ avant: "2026-11-28", reste: "moitie" });
  });
  it("avec le même nom à deux endroits, il ne choisit pas à ta place", async () => {
    await db.cuisine_stock.bulkAdd([{ id: "a", nom: "Beurre", lieu: "frigo", suivi: true, cree: 1 }, { id: "b", nom: "Beurre", lieu: "maison", suivi: true, cree: 2 }]);
    await rangerTicket(lu, [ligne("Beurre")], NOW);
    expect(await db.cuisine_stock.count()).toBe(3);
  });
  it("le frais ne se mélange pas au congelé, ni la cuisine au ménage", async () => {
    await db.cuisine_stock.bulkAdd([{ id: "p", nom: "Poulet", lieu: "congelateur", suivi: true, cree: 1 }, { id: "q", nom: "Pain", lieu: "placard", cree: 2 }]);
    await rangerTicket(lu, [ligne("Poulet", { lieu: "frigo", jours: 2 }), ligne("Pain", { lieu: "maison" })], NOW);
    const s = await db.cuisine_stock.toArray();
    expect(s).toHaveLength(4);
    expect(s.find((x) => x.nom === "Poulet" && x.lieu === "frigo")!.avant).toBeTruthy();
  });
  it("l'endroit choisi à la main est respecté", async () => {
    await db.cuisine_stock.add({ id: "l", nom: "Lait", lieu: "frigo", suivi: true, cree: 1 });
    await rangerTicket(lu, [ligne("Lait", { place: true })], NOW);
    expect((await db.cuisine_stock.toArray()).map((x) => x.lieu).sort()).toEqual(["frigo", "placard"]);
  });
  it("une quantité effacée à la main est oubliée, et Annuler la remet", async () => {
    const { formatsConnus } = await import("./ticket");
    const carottes = [{ nom: "Carottes", course: "" }];
    await rangerTicket(lu, [ligne("Carottes", { qte: "1 kg", dit: true })], NOW);
    await rangerTicket(lu, [ligne("Carottes", { dit: true })], NOW);
    expect(await formatsConnus(carottes)).toEqual([""]);
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect(await formatsConnus(carottes)).toEqual(["1 kg"]);
  });
  it("le stock prend le nom de la liste, le ticket gardé montre ce qui a été lu", async () => {
    const { nettoyerLecture } = await import("./donnees");
    const l = nettoyerLecture({ lisible: true, magasin: "Migros", date: "2026-11-27", total: 5, monnaie: "CHF", remarque: "", lignes: [{ nom: "Boisson lactée UHT", qte: "", prix: 5, lieu: "frigo", jours: 0, course: "lait", sur: true }] }, ["lait"]);
    await rangerTicket(l, l.lignes, NOW);
    expect((await db.cuisine_stock.toArray())[0].nom).toBe("Lait");
    expect((await db.cuisine_tickets.toArray())[0].lignes[0].nom).toBe("Boisson lactée UHT");
  });
  it("retient la quantité dite, la propose au ticket suivant, et Annuler l'oublie", async () => {
    const { formatsConnus } = await import("./ticket");
    expect(await formatsConnus([{ nom: "Œufs", course: "" }])).toEqual([""]);
    await rangerTicket(lu, [ligne("Œufs", { qte: "10", dit: true, lieu: "frigo" }), ligne("Carottes", { qte: "1 kg", dit: true }), ligne("Farine", { qte: "1 kg" })], NOW);
    expect(await formatsConnus([{ nom: "Oeuf", course: "" }, { nom: "Carottes", course: "" }, { nom: "Farine", course: "" }])).toEqual(["10", "1 kg", ""]); // la farine : lue sur le ticket, pas dite
    expect((await db.cuisine_stock.toArray()).find((p) => p.nom === "Œufs")).toMatchObject({ nb: 10 });
    await toast.mock.calls.at(-1)![1].action.onClick();
    expect(await formatsConnus([{ nom: "Œufs", course: "" }])).toEqual([""]);
  });
  it("le format survit à un achat coché dans la liste", async () => {
    const { apresAchat, nettoyerHabitude } = await import("./donnees");
    const h = nettoyerHabitude({ cle: "lait", nom: "Lait", qte: "", rayon: "frais", achats: [], refus: 0, format: "6 x 1 L" })!;
    expect(h.format).toBe("6 x 1 L");
    expect(apresAchat(h, { id: "x", nom: "Lait", qte: "", rayon: "frais", fait: 5, par: "moi", cree: 1 } as never).format).toBe("6 x 1 L");
  });
});

