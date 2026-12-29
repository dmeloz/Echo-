import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.fn();
vi.mock("sonner", () => ({ toast: (...a: unknown[]) => toast(...a) }));
vi.stubGlobal("navigator", { onLine: false });
const stock = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => stock.get(k) ?? null, setItem: (k: string, v: string) => stock.set(k, v), removeItem: (k: string) => stock.delete(k) });

import { db } from "../../data/db";
import { GENRES } from "../../sync/genres";
import { ajouterAPayer, ajouterCategorie, ajouterTreizieme, demarrerMois, ajouterDepense, ajouterPoste, arreterPoste, changerCompteAPayer, changerPoste, choisirFin, cocherCharge, renommerCategorie, retirerCategorie, changerValeur, modifierDepense, commencer, estPaye, marquerPaye, noterSolde, payer, recalculerVirements, rembourser, retirerDerniereValeur, voirPoint, noterReleve } from "./actions";
import {
  DEPART, aRemplir, aUnPartage, avancee, avances, avecTickets, bilan, debutBudget, depenseDuTicket, duA, echeancesDu, bornes, changer, chf, cleCategorie, dernierSolde, duMois, effets, enveloppes, historique, lireMontant, moisDe, nettoyerAPayer, nettoyerCategorie, nettoyerDepense, nettoyerPoste,
  nettoyerSolde, nettoyerPointVu, questionsDuPoint, nomMois, parMois, periode, plusMoisB, posteRempli, proposerVirements, toutesCategories, valeurDe, type Depense, type Poste,
} from "./donnees";
import { budget } from "./index";
import { OUTILS_BUDGET } from "./outilsEcho";
import { lirePostes } from "./calendrier";
import { PART_PLAISIR, parCanal, autresAVenir, chfRond, lireQrFacture, resteDuMois, clotureAnnee, poserDebuts, alertesBudget, chercher, frequentes, enveloppesTropPetites, finsAChoisir, matinBudget, pointDuMois, projection, soldeEstime, tropVite } from "./donnees";
import type { Action, ContexteEcho } from "../../lib/echo/outils";

// Un foyer d'essai (des chiffres ronds, pas ceux d'un vrai foyer).
const M = "2026-12";
const poste = (x: Partial<Poste> & Pick<Poste, "id" | "sorte">, c: number): Poste => ({ nom: x.id, rythme: "mois", valeurs: [{ des: "2026-11", c, quand: 1 }], cree: 1, ...x });
const FOYER: Poste[] = [
  poste({ id: "revenu-moi", sorte: "revenu", qui: "moi" }, 300_000),
  poste({ id: "revenu-elle", sorte: "revenu", qui: "elle" }, 500_000),
  poste({ id: "assurance", sorte: "perso", qui: "moi" }, 40_000),
  poste({ id: "leasing", sorte: "perso", qui: "elle" }, 60_000),
  poste({ id: "virement-moi", sorte: "virement", qui: "moi" }, 140_000),
  poste({ id: "virement-elle", sorte: "virement", qui: "elle" }, 260_000),
  poste({ id: "loyer", sorte: "foyer", compte: "commun" }, 200_000),
  poste({ id: "courses", sorte: "foyer", compte: "commun", cat: "courses" }, 50_000),
  poste({ id: "internet", sorte: "foyer", compte: "facture" }, 10_000),
  poste({ id: "assurance-voiture", sorte: "foyer", compte: "facture", rythme: "an", groupe: "Véhicules" }, 120_000),
  poste({ id: "part-plaisir", sorte: "part" }, 25),
];
const annuler = () => (toast.mock.calls.at(-1)![1] as { action: { onClick: () => Promise<unknown> } }).action.onClick();

beforeEach(async () => {
  await Promise.all([db.budget_postes.clear(), db.budget_depenses.clear(), db.budget_categories.clear(), db.budget_soldes.clear(), db.budget_apayer.clear(), db.budget_points.clear()]);
  stock.clear(); toast.mockClear();
});

describe("le mois de budget", () => {
  it("commence le 25 et porte le nom du mois où il finit", () => {
    expect(moisDe("2026-11-24")).toBe("2026-11");
    expect(moisDe("2026-11-25")).toBe("2026-12");
    expect(moisDe("2026-12-24")).toBe("2026-12");
    expect(moisDe("2026-12-25")).toBe("2027-01"); // passe l'année
    expect(bornes("2026-12")).toEqual({ du: "2026-11-25", au: "2026-12-24" });
    expect(bornes("2027-01")).toEqual({ du: "2026-12-25", au: "2027-01-24" });
    expect(nomMois("2026-12")).toBe("Décembre");
    expect(periode("2026-12")).toBe("25 nov. – 24 déc.");
    expect(plusMoisB("2026-12", 1)).toBe("2027-01");
    expect(plusMoisB("2027-01", -1)).toBe("2026-12");
  });
  it("sait où on en est dans le mois", () => {
    expect(avancee(M, "2026-11-25")).toEqual({ passes: 1, total: 30, restants: 30 });
    expect(avancee(M, "2026-12-24")).toEqual({ passes: 30, total: 30, restants: 1 });
    expect(avancee(M, "2026-12-30").restants).toBe(0);
    expect(avancee(M, "2026-11-01")).toEqual({ passes: 0, total: 30, restants: 30 });
  });
});

describe("les montants datés", () => {
  it("une valeur vaut à partir de son mois, pas avant", () => {
    const p = changer(FOYER[6], { c: 210_000, des: "2027-02", quand: 5 });
    expect(valeurDe(p, "2026-10")).toBeNull(); // le poste n'existait pas encore
    expect(valeurDe(p, "2026-12")).toBe(200_000);
    expect(valeurDe(p, "2027-01")).toBe(200_000);
    expect(valeurDe(p, "2027-02")).toBe(210_000);
    expect(valeurDe(p, "2027-09")).toBe(210_000);
  });
  it("« une seule fois » ne vaut que pour son mois", () => {
    const p = changer(FOYER[7], { c: 65_000, des: M, une: true, quand: 5 });
    expect(valeurDe(p, M)).toBe(65_000);
    expect(valeurDe(p, "2027-01")).toBe(50_000);
    expect(valeurDe(p, "2026-11")).toBe(50_000);
  });
  it("reposer une valeur pour le même mois : la plus récente gagne, l'ancienne reste dans l'historique", () => {
    let p = changer(FOYER[6], { c: 210_000, des: M, quand: 5 });
    p = changer(p, { c: 220_000, des: M, quand: 6 });
    expect(p.valeurs).toHaveLength(3);
    expect(valeurDe(p, M)).toBe(220_000);
    expect(historique(p).map((v) => v.c)).toEqual([220_000, 210_000, 200_000]);
  });
  it("une valeur durable reposée après un « une seule fois » du même mois passe devant", () => {
    let p = changer(FOYER[6], { c: 50_000, des: M, une: true, quand: 5 });
    expect(valeurDe(p, M)).toBe(50_000);
    p = changer(p, { c: 150_000, des: M, quand: 6 });
    expect(valeurDe(p, M)).toBe(150_000);
    expect(effets([FOYER[4], FOYER[5], changer(FOYER[6], { c: 50_000, des: M, une: true, quand: 5 })], "loyer", { c: 150_000, des: M })).not.toEqual([]);
    // Un « une seule fois » posé après garde la main sur son mois, pas sur le suivant.
    p = changer(p, { c: 70_000, des: M, une: true, quand: 7 });
    expect([valeurDe(p, M), valeurDe(p, "2027-01")]).toEqual([70_000, 150_000]);
  });
  it("zéro n'est « à remplir » que tant que personne ne l'a choisi", () => {
    const vide = poste({ id: "x", sorte: "foyer" }, 0);
    expect(aRemplir(vide, M)).toBe(true);
    expect(aRemplir(changer(vide, { c: 0, des: M, par: "moi" }), M)).toBe(false);
    expect(aRemplir(FOYER[6], M)).toBe(false);
    expect([posteRempli(vide), posteRempli(FOYER[6]), posteRempli(null)]).toEqual([false, true, false]);
    expect(GENRES.budget_poste.garderLocal!(FOYER[6], vide)).toBe(true);
    expect(GENRES.budget_poste.garderLocal!(vide, FOYER[6])).toBe(false);
    expect(GENRES.budget_poste.garderLocal!(FOYER[6], FOYER[6])).toBe(false); // deux lignes remplies : celle du foyer gagne
  });
  it("un poste arrêté reste dans les mois d'avant", () => {
    const p = { ...FOYER[8], fin: "2027-01" };
    expect(valeurDe(p, M)).toBe(10_000);
    expect(valeurDe(p, "2027-01")).toBeNull();
  });
  it("un poste à l'année met un douzième de côté chaque mois", () => {
    expect(parMois(FOYER[9], M)).toBe(10_000);
    expect(parMois(poste({ id: "x", sorte: "foyer", rythme: "an" }, 11_800), M)).toBe(983); // 118 par an : 9.83 par mois
  });
});

describe("le bilan du mois : tout est calculé", () => {
  const b = bilan(FOYER, M);
  it("ce qui reste à chacun = salaire − charges perso − virement", () => {
    expect(b.reste).toEqual({ moi: 120_000, elle: 180_000 });
  });
  it("le reste du commun = ce qui est versé − les charges du foyer, puis partagé", () => {
    expect(b.entree).toBe(400_000);
    expect(b.foyer).toBe(270_000);
    expect(b.parCompte).toEqual({ commun: 250_000, facture: 20_000 });
    expect(b.resteCommun).toBe(130_000);
    expect(b.plaisir).toBe(32_500);
    expect(b.epargne).toBe(97_500);
    expect(b.plaisir + b.epargne).toBe(b.resteCommun); // pas un centime perdu
  });
  it("un reste négatif n'est pas partagé", () => {
    const serre = bilan(FOYER.map((p) => (p.id === "loyer" ? changer(p, { c: 400_000, des: M }) : p)), M);
    expect(serre.resteCommun).toBe(-70_000);
    expect(serre.plaisir).toBe(0);
    expect(serre.epargne).toBe(0);
  });
  it("un mois d'avant ne bouge pas quand on change une valeur", () => {
    const apres = FOYER.map((p) => (p.id === "loyer" ? changer(p, { c: 230_000, des: "2027-01" }) : p));
    expect(bilan(apres, M)).toEqual(b);
    expect(bilan(apres, "2027-01").resteCommun).toBe(100_000);
  });
});

describe("ce que ça change, avant de valider", () => {
  it("une charge perso ne touche que le reste de la personne", () => {
    expect(effets(FOYER, "assurance", { c: 45_000, des: M })).toEqual([{ quoi: "reste-moi", avant: 120_000, apres: 115_000 }]);
  });
  it("une charge du foyer touche le commun, le plaisir et l'épargne", () => {
    expect(effets(FOYER, "loyer", { c: 210_000, des: M }).map((e) => [e.quoi, e.apres])).toEqual([["commun", 120_000], ["plaisir", 30_000], ["epargne", 90_000]]);
  });
  it("un virement touche la personne et le commun", () => {
    expect(effets(FOYER, "virement-moi", { c: 150_000, des: M }).map((e) => e.quoi)).toEqual(["reste-moi", "commun", "plaisir", "epargne"]);
  });
  it("rien ne bouge : aucune ligne", () => {
    expect(effets(FOYER, "loyer", { c: 200_000, des: M })).toEqual([]);
  });
});

describe("les virements calculés par Echo", () => {
  it("le même total, réparti selon les salaires", () => {
    expect(proposerVirements(FOYER, M)).toEqual({ moi: 150_000, elle: 250_000 });
  });
  it("sans salaire, pas de calcul", () => {
    expect(proposerVirements(FOYER.filter((p) => p.id !== "revenu-elle"), M)).toBeNull();
  });
  it("une charge peut avoir sa règle : le reste suit les salaires, le total ne change pas (V2, BU1)", () => {
    const loyer = FOYER.find((p) => p.id === "loyer")!, c = valeurDe(loyer, M)!;
    const avec = (partage: number) => FOYER.map((p) => (p.id === "loyer" ? { ...p, partage } : p));
    const base = proposerVirements(FOYER, M)!, total = base.moi + base.elle;
    const moitie = proposerVirements(avec(50), M)!;
    expect(moitie.moi + moitie.elle).toBe(total);
    // Le loyer à moitié-moitié : la moitié du loyer, plus la part selon les salaires de tout le reste.
    expect(moitie.moi).toBe(Math.round((c / 2 + ((total - c) * 150_000) / total) / 100) * 100);
    expect(proposerVirements(avec(100), M)!.moi).toBeGreaterThan(moitie.moi);
    expect(aUnPartage(avec(50), M)).toBe(true);
    expect(aUnPartage(FOYER, M)).toBe(false);
    // La règle ne se garde que sur une charge du foyer, entre 0 et 100.
    expect(nettoyerPoste({ ...loyer, partage: 60 })?.partage).toBe(60);
    expect(nettoyerPoste({ ...loyer, partage: 140 })?.partage).toBeUndefined();
    expect(nettoyerPoste({ ...FOYER.find((p) => p.id === "revenu-moi")!, partage: 60 })?.partage).toBeUndefined();
  });
  it("le calcul se pose comme un changement, et s'annule", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    expect(await recalculerVirements(M, "moi")).toBe(true);
    let b = bilan(await db.budget_postes.toArray(), M);
    expect(b.virement).toEqual({ moi: 150_000, elle: 250_000 });
    expect(bilan(await db.budget_postes.toArray(), "2026-11").virement.moi).toBe(140_000); // novembre n'a pas bougé
    await annuler();
    b = bilan(await db.budget_postes.toArray(), M);
    expect(b.virement).toEqual({ moi: 140_000, elle: 260_000 });
  });
});

describe("les dépenses et les enveloppes", () => {
  const dep = (x: Partial<Depense>): Depense => ({ id: "d" + Math.random(), jour: "2026-11-27", c: 1000, quoi: "", cat: "courses", qui: "commun", cree: 1, ...x });
  it("ne compte que les dépenses du mois de budget", () => {
    const ds = [dep({ jour: "2026-11-24" }), dep({ jour: "2026-11-25", c: 2000 }), dep({ jour: "2026-12-24", c: 3000 }), dep({ jour: "2026-12-25" })];
    expect(duMois(ds, M).map((d) => d.c)).toEqual([3000, 2000]);
  });
  it("Courses a son budget ; Plaisir reçoit sa part du reste commun", () => {
    const e = enveloppes(FOYER, [dep({ c: 8_500 }), dep({ c: 3_200, cat: "plaisir", qui: "moi" })], M);
    expect(e).toEqual([
      { cat: "courses", nom: "courses", budget: 50_000, depense: 8_500, reste: 41_500 },
      { cat: "plaisir", nom: "Plaisir", budget: 32_500, depense: 3_200, reste: 29_300 },
    ]);
  });
  it("garde une dépense, puis l'annule", async () => {
    const d = await ajouterDepense({ c: 3_200, quoi: "  Pizza  à emporter ", cat: "plaisir", qui: "moi" }, new Date("2026-11-27T12:00:00"));
    expect(d).toMatchObject({ jour: "2026-11-27", quoi: "Pizza à emporter", c: 3_200 });
    expect(await ajouterDepense({ c: 0, quoi: "rien", cat: "divers", qui: "commun" })).toBeNull();
    await annuler();
    expect(await db.budget_depenses.count()).toBe(0);
  });
  it("trois catégories de base, et celles qu'on crée sont gardées une seule fois", async () => {
    expect(toutesCategories([]).map((c) => c.nom)).toEqual(["Courses", "Plaisir", "Frais divers"]);
    expect((await ajouterCategorie("cadeaux de Noël"))!.id).toBe("cadeaux-de-noel");
    await ajouterCategorie("Cadeaux de noel");
    expect((await ajouterCategorie("courses"))!.nom).toBe("Courses"); // une catégorie de base n'est pas recréée
    const creees = await db.budget_categories.toArray();
    expect(creees).toHaveLength(1);
    expect(toutesCategories(creees).map((c) => c.nom)).toEqual(["Courses", "Plaisir", "Frais divers", "Cadeaux de Noël"]);
    expect(cleCategorie("  Été & vacances ")).toBe("ete-vacances");
  });
});

describe("les gestes sur les postes", () => {
  it("le premier jour pose les lignes de départ, sans rien doubler", async () => {
    expect(await commencer(new Date("2026-11-27T12:00:00"))).toBe(DEPART.length);
    expect(await commencer(new Date("2026-11-27T12:00:00"))).toBe(0);
    const b = bilan(await db.budget_postes.toArray(), M);
    expect(b.pctPlaisir).toBe(25);
    expect(b.foyer).toBe(0);
  });
  it("changer une valeur ajoute une ligne datée ; Annuler remet l'ancienne", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    expect(await changerValeur("assurance", { c: 45_000, des: "2027-01", par: "moi" })).toBe(true);
    let p = (await db.budget_postes.get("assurance"))!;
    expect([valeurDe(p, M), valeurDe(p, "2027-01")]).toEqual([40_000, 45_000]);
    await annuler();
    p = (await db.budget_postes.get("assurance"))!;
    expect(valeurDe(p, "2027-01")).toBe(40_000);
    expect(await changerValeur("inconnu", { c: 1, des: M })).toBe(false);
  });
  it("revenir à la valeur d'avant, sans jamais vider un poste", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    expect(await retirerDerniereValeur("loyer")).toBe(false); // une seule valeur : rien à retirer
    await changerValeur("loyer", { c: 210_000, des: "2027-01", quand: 9 });
    await changerValeur("loyer", { c: 220_000, des: "2027-01", quand: 10 }); // une correction pour le même mois
    expect(await retirerDerniereValeur("loyer")).toBe(true);
    expect(valeurDe((await db.budget_postes.get("loyer"))!, "2027-01")).toBe(210_000); // la valeur juste avant, pas celle de décembre
    expect(await retirerDerniereValeur("loyer")).toBe(true);
    expect(valeurDe((await db.budget_postes.get("loyer"))!, "2027-01")).toBe(200_000);
    await changerValeur("part-plaisir", { c: 30, des: M });
    expect(toast.mock.calls.at(-1)![0]).toBe("part-plaisir : 30 %");
  });
  it("ajouter une charge, sans doublon ; l'arrêter la garde dans le passé", async () => {
    const p = (await ajouterPoste({ nom: "netflix", sorte: "perso", qui: "elle", c: 2_000, des: M }))!;
    expect(p).toMatchObject({ nom: "Netflix", qui: "elle", rythme: "mois" });
    expect(await ajouterPoste({ nom: "Netflix ", sorte: "perso", qui: "elle", c: 2_000, des: M })).toBeNull();
    expect(await ajouterPoste({ nom: "Netflix", sorte: "perso", qui: "moi", c: 2_000, des: M })).not.toBeNull(); // la même chez l'autre : permis
    await arreterPoste(p, "2027-01");
    const la = (await db.budget_postes.get(p.id))!;
    expect([valeurDe(la, M), valeurDe(la, "2027-01")]).toEqual([2_000, null]);
  });
  it("le dernier solde noté est celui qu'on montre", async () => {
    await noterSolde("epargne", 300_000, new Date("2026-11-20T12:00:00"));
    await noterSolde("epargne", 335_000, new Date("2026-11-27T12:00:00"));
    const soldes = await db.budget_soldes.toArray();
    expect(dernierSolde(soldes, "epargne")!.c).toBe(335_000);
    expect(dernierSolde(soldes, "facture")).toBeNull();
  });
});

describe("à payer : ce que le module Maison passe au Budget", () => {
  const ligne = { id: "papier-1", titre: "Acompte d'impôts", emetteur: "Canton", c: 30_000, echeance: "2026-12-31", repete: "trimestre" as const, dossier: "impots" as const, papier: "p1" };
  it("garde la ligne, sans doublon, et dit si c'est payé", async () => {
    expect(await ajouterAPayer(ligne)).toMatchObject({ id: "papier-1", paye: false, c: 30_000 });
    expect(await estPaye("papier-1")).toBe(false);
    await marquerPaye("papier-1", "2026-12-02");
    expect(await estPaye("papier-1")).toBe("2026-12-02");
    // Maison renvoie la même ligne (montant corrigé) : une seule ligne, et le paiement n'est pas défait.
    expect(await ajouterAPayer({ ...ligne, c: 31_000 })).toMatchObject({ c: 31_000, paye: "2026-12-02" });
    expect(await db.budget_apayer.count()).toBe(1);
    expect(await estPaye("inconnu")).toBe(false);
    // Cochée par erreur sur l'écran : « Annuler » la remet à payer.
    await marquerPaye("papier-1", false);
    await payer((await db.budget_apayer.get("papier-1"))!, new Date("2026-12-03T12:00:00"));
    expect(await estPaye("papier-1")).toBe("2026-12-03");
    await annuler();
    expect(await estPaye("papier-1")).toBe(false);
  });
  it("refuse une ligne qui n'a pas la bonne forme", async () => {
    expect(await ajouterAPayer({ ...ligne, c: 12.5 })).toBeNull(); // des centimes entiers
    expect(await ajouterAPayer({ ...ligne, echeance: "31.12.2026" })).toBeNull();
    expect(await ajouterAPayer({ ...ligne, titre: " " })).toBeNull();
  });
  it("prend la ligne telle que Maison la donne (« montant »)", async () => {
    expect(await ajouterAPayer({ id: "papier:p1", titre: "Facture Swisscom", emetteur: "Swisscom", montant: 8_990, echeance: "2026-12-15", repete: "mois", dossier: "abonnements", papier: "p1", paye: false })).toMatchObject({ c: 8_990, paye: false });
  });
});

describe("lot 2 : les tickets de Cuisine, Entre nous, les échéances du jour", () => {
  const ticket = (x = {}) => ({ id: "t1", magasin: "Migros", date: "2026-11-26", total: 53.4, monnaie: "CHF", cree: 5, ...x });
  const dep = (x: Partial<Depense>): Depense => ({ id: "d1", jour: "2026-11-27", c: 3_200, quoi: "Pizza", cat: "plaisir", qui: "moi", cree: 1, ...x });
  it("un ticket en francs compte dans les Courses, payé par le compte commun", () => {
    expect(depenseDuTicket(ticket())).toEqual({ id: "ticket:t1", jour: "2026-11-26", c: 5_340, quoi: "Migros", cat: "courses", qui: "commun", cree: 5 });
    expect(depenseDuTicket(ticket({ monnaie: "EUR" }))).toBeNull();
    expect(depenseDuTicket(ticket({ total: 0 }))).toBeNull();
    expect(depenseDuTicket(ticket({ magasin: "" }))!.quoi).toBe("Ticket de caisse");
    expect(enveloppes(FOYER, avecTickets([], [ticket()]), M)[0]).toMatchObject({ cat: "courses", depense: 5_340, reste: 44_660 });
  });
  it("un ticket retouché n'est compté qu'une fois ; retiré de Cuisine, il ne compte plus", async () => {
    const [d] = avecTickets([], [ticket()]);
    await modifierDepense(d, { qui: "elle" });
    let stockees = await db.budget_depenses.toArray();
    expect(avecTickets(stockees, [ticket()])).toEqual([{ ...d, qui: "elle" }]);
    expect(avecTickets(stockees, [])).toEqual([]);
    await annuler();
    stockees = await db.budget_depenses.toArray();
    expect(avecTickets(stockees, [ticket()])).toEqual([d]);
    await modifierDepense(dep({}), { qui: "elle" }); // une dépense à la main n'est pas un ticket : rien
    expect(await db.budget_depenses.count()).toBe(0);
  });
  it("un ticket d'avant le budget, ou déjà noté à la main, n'est pas compté", () => {
    expect(debutBudget(FOYER)).toBe("2026-10-25"); // les valeurs d'essai valent à partir de novembre
    expect(debutBudget([])).toBeNull();
    expect(avecTickets([], [ticket({ date: "2026-10-24" }), ticket({ id: "t2" })], "2026-10-25").map((d) => d.id)).toEqual(["ticket:t2"]);
    const main = dep({ id: "m", jour: "2026-11-26", c: 5_340, cat: "courses", qui: "commun" });
    expect(avecTickets([main], [ticket()])).toEqual([main]); // la même course : une seule fois
    expect(avecTickets([{ ...main, cat: "plaisir" }], [ticket()])).toHaveLength(2);
  });
  it("toucher le payeur déjà choisi ne rouvre pas une dette rendue ; Annuler respecte un changement fait depuis", async () => {
    const [d] = avecTickets([], [ticket()]);
    await modifierDepense(d, { qui: "elle" });
    const premier = toast.mock.calls.at(-1)![1] as { action: { onClick: () => Promise<unknown> } };
    await rembourser("elle", await db.budget_depenses.toArray(), new Date("2026-11-28T12:00:00"));
    const rendue = (await db.budget_depenses.get(d.id))!;
    await modifierDepense(rendue, { qui: "elle" });
    expect((await db.budget_depenses.get(d.id))!.rembourse).toBe("2026-11-28");
    await premier.action.onClick(); // l'Annuler du premier geste arrive trop tard : la ligne a changé depuis
    expect((await db.budget_depenses.get(d.id))!.rembourse).toBe("2026-11-28");
  });
  it("Entre nous : ce que chacun a avancé, jusqu'à ce que ce soit rendu", async () => {
    await db.budget_depenses.bulkAdd([dep({}), dep({ id: "d2", c: 1_000, qui: "moi", jour: "2026-11-20" }), dep({ id: "d3", qui: "commun" }), dep({ id: "d4", qui: "elle", c: 500 })]);
    let toutes = await db.budget_depenses.toArray();
    expect(duA(toutes)).toEqual({ moi: 4_200, elle: 500 });
    expect(avances(toutes, "moi").map((d) => d.id)).toEqual(["d1", "d2"]); // la plus récente d'abord
    expect(await rembourser("moi", toutes, new Date("2026-11-28T12:00:00"))).toBe(2);
    toutes = await db.budget_depenses.toArray();
    expect(duA(toutes)).toEqual({ moi: 0, elle: 500 });
    expect(toutes.find((d) => d.id === "d1")!.rembourse).toBe("2026-11-28");
    expect(enveloppes(FOYER, toutes, M)[1].depense).toBe(3_200 + 3_200 + 500); // rendue ou non, la dépense reste dans son enveloppe (celle du 20 est du mois d'avant)
    await annuler();
    expect(duA(await db.budget_depenses.toArray())).toEqual({ moi: 4_200, elle: 500 });
    expect(await rembourser("moi", [])).toBe(0);
  });
  it("le remboursement ne voyage que pour une dépense payée par quelqu'un", () => {
    expect(nettoyerDepense(dep({ rembourse: "2026-11-28" }))).toMatchObject({ rembourse: "2026-11-28" });
    expect(nettoyerDepense(dep({ qui: "commun", rembourse: "2026-11-28" }))).not.toHaveProperty("rembourse");
    expect(nettoyerDepense({ ...dep({}), rembourse: "hier" })).not.toHaveProperty("rembourse");
  });
  it("les échéances d'un jour : factures du jour, retards seulement aujourd'hui, charges à l'année datées", () => {
    const f = (id: string, echeance: string, paye: false | string = false) => ({ id, titre: id, emetteur: "", c: 10_000, echeance, repete: "" as const, dossier: "autre" as const, paye, cree: 1 });
    const apayer = [f("hier", "2026-11-26"), f("jour", "2026-11-27"), f("payee", "2026-11-27", "2026-11-27"), f("demain", "2026-11-28")];
    const postes = [{ ...FOYER[9], echeance: "11-28" }, { ...FOYER[6], echeance: "11-28" }]; // le loyer est au mois : sa date ne compte pas
    expect(echeancesDu("2026-11-27", "2026-11-27", apayer, postes).map((e) => [e.cle, !!e.retard])).toEqual([["hier", true], ["jour", false]]);
    expect(echeancesDu("2026-11-28", "2026-11-27", apayer, postes)).toEqual([{ cle: "demain", titre: "demain", c: 10_000 }, { cle: "assurance-voiture", titre: "assurance-voiture", c: 120_000 }]);
    expect(echeancesDu("2026-11-29", "2026-11-27", apayer, postes)).toEqual([]);
    // Vue d'un jour passé : la facture restée impayée est bien dite en retard.
    expect(echeancesDu("2026-11-26", "2026-11-27", apayer, postes)).toEqual([{ cle: "hier", titre: "hier", c: 10_000, retard: true }]);
    // La même facture déjà suivie dans « À payer » (même jour, même montant) : pas dite deux fois, même payée.
    expect(echeancesDu("2026-11-28", "2026-11-27", [{ ...f("papier", "2026-11-28", "2026-11-28"), c: 120_000 }], postes)).toEqual([]);
    // Un 29 février tombe le 28 les années sans 29.
    const bissextile = [{ ...FOYER[9], echeance: "02-29" }];
    expect(echeancesDu("2027-02-28", "2026-11-27", [], bissextile)).toHaveLength(1);
    expect(echeancesDu("2028-02-28", "2026-11-27", [], bissextile)).toHaveLength(0);
    expect(echeancesDu("2028-02-29", "2026-11-27", [], bissextile)).toHaveLength(1);
    // Un poste arrêté au mois de budget suivant est encore annoncé le jour où sa facture tombe.
    expect(echeancesDu("2026-11-28", "2026-11-27", [], [{ ...FOYER[9], echeance: "11-28", fin: "2026-12" }])).toHaveLength(1);
  });
});

describe("lot 3 : le point du mois et les outils d'Echo", () => {
  const dep = (id: string, jour: string, c: number, x: Partial<Depense> = {}): Depense => ({ id, jour, c, quoi: id, cat: "courses", qui: "commun", cree: 1, ...x });
  const ctx: ContexteEcho = { noms: { moi: "Dany", elle: "Sarah" }, proprio: "moi", now: new Date(2026, 11, 10, 10, 0) };
  const TODAY = "2026-12-10";

  it("le point : dépensé en tout et par catégorie, comparé au mois d'avant", () => {
    // Le budget d'essai commence en novembre (25 oct.) : décembre a donc un mois d'avant.
    const ds = [dep("a", "2026-11-26", 20_000), dep("b", "2026-12-02", 5_000, { cat: "plaisir" }), dep("c", "2026-11-10", 30_000), dep("d", "2026-11-12", 1_000, { cat: "divers" })];
    const p = pointDuMois(FOYER, ds, [], M, TODAY);
    expect(p).toMatchObject({ fini: false, depense: 25_000, avant: 31_000, restants: 15 });
    expect(p.cats).toEqual([{ cat: "courses", c: 20_000, avant: 30_000 }, { cat: "plaisir", c: 5_000, avant: 0 }, { cat: "divers", c: 0, avant: 1_000 }]); // le détail du mois d'avant tombe juste avec son total
    expect(p.enveloppes.find((e) => e.cat === "courses")).toMatchObject({ budget: 50_000, depense: 20_000, reste: 30_000 });
    expect(pointDuMois(FOYER, ds, [], M, "2026-12-25").fini).toBe(true);
  });
  it("le point : le premier mois du budget n'a pas de mois d'avant, et rien n'a « changé »", () => {
    const p = pointDuMois(FOYER, [dep("x", "2026-10-20", 9_000)], [], "2026-11", "2026-11-10");
    expect(p.avant).toBeNull();
    expect(p.changements).toEqual([]);
  });
  it("le point : les montants qui ne sont plus ceux du mois d'avant, les factures à payer et payées", () => {
    const postes = FOYER.map((x) => (x.id === "loyer" ? changer(x, { c: 210_000, des: M, par: "moi" }) : x));
    const facture = (id: string, echeance: string, paye: false | string = false) => nettoyerAPayer({ id, titre: id, emetteur: "", c: 8_000, echeance, repete: "", dossier: "autre", paye, cree: 1 })!;
    const p = pointDuMois(postes, [], [facture("retard", "2026-12-01"), facture("bientot", "2026-12-20"), facture("apres", "2027-01-05"), facture("ok", "2026-12-03", "2026-12-04")], M, TODAY);
    expect(p.changements).toEqual([{ id: "loyer", nom: "loyer", sorte: "foyer", avant: 200_000, apres: 210_000 }]);
    expect(p.aPayer).toEqual({ nombre: 2, c: 16_000, retard: 1 });
    expect(p.payees).toBe(1);
  });

  it("le point : une ligne nouvelle ou arrêtée est dite, avec la personne ; une ligne jamais remplie ne l'est pas", () => {
    const postes = [...FOYER.map((x) => (x.id === "leasing" ? { ...x, fin: M } : x)), poste({ id: "sport", sorte: "perso", qui: "moi", valeurs: [{ des: M, c: 9_000, quand: 2 }] }, 0), poste({ id: "vide", sorte: "perso", qui: "moi", valeurs: [{ des: M, c: 0, quand: 2 }] }, 0)];
    expect(pointDuMois(postes, [], [], M, TODAY).changements).toEqual([
      { id: "leasing", nom: "leasing", sorte: "perso", qui: "elle", avant: 60_000, apres: null },
      { id: "sport", nom: "sport", sorte: "perso", qui: "moi", avant: null, apres: 9_000 },
    ]);
  });
  it("Echo lit le budget avec les prénoms, jamais les places", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    await db.budget_depenses.add(dep("m", "2026-12-02", 12_000, { quoi: "Migros" }));
    const r = await OUTILS_BUDGET.voir_budget.lire!({}, ctx) as Record<string, unknown>;
    expect(r.resteAChacun).toEqual({ Dany: "1 200 CHF", Sarah: "1 800 CHF" });
    expect(r.categories).toEqual(["Courses", "Plaisir", "Frais divers"]);
    expect((r.enveloppes as Array<Record<string, string>>)[0]).toMatchObject({ nom: "courses", depense: "120 CHF", reste: "380 CHF" });
    expect(JSON.stringify(r)).not.toMatch(/"(moi|elle)"/);
    const p = await OUTILS_BUDGET.point_du_mois.lire!({ mois: "ce_mois" }, ctx) as Record<string, unknown>;
    expect(p).toMatchObject({ depenseJusquIci: "120 CHF", leMoisDAvantEnEntier: "0 CHF", joursQuiRestent: 15, facturesEncoreAPayer: "aucune" });
    expect(await OUTILS_BUDGET.point_du_mois.lire!({ mois: "mois_precedent" }, { ...ctx, now: new Date(2026, 10, 10) })).toHaveProperty("erreur");
  });
  it("Echo ne lit rien tant que le budget n'est pas rempli", async () => {
    expect(await OUTILS_BUDGET.voir_budget.lire!({}, ctx)).toHaveProperty("erreur");
    expect(typeof await OUTILS_BUDGET.ajouter_depense.preparer!({ montantFrancs: 10, quoi: "x", categorie: "Courses", payePar: "commun", jour: "" }, ctx)).toBe("string");
  });
  it("Echo note une dépense : une petite chose, rien n'est écrit avant le oui, et on peut l'annuler", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    const a = await OUTILS_BUDGET.ajouter_depense.preparer!({ montantFrancs: 45.5, quoi: "Migros", categorie: "courses", payePar: "commun", jour: "" }, ctx) as Action;
    expect(a).toMatchObject({ outil: "ajouter_depense", genre: "gros", details: ["Courses", "compte commun"] });
    expect(await db.budget_depenses.count()).toBe(0);
    const defaire = await a.faire();
    expect(await db.budget_depenses.toArray()).toMatchObject([{ c: 4_550, quoi: "Migros", cat: "courses", qui: "commun", jour: TODAY }]);
    expect(toast).not.toHaveBeenCalled(); // Echo montre lui-même ce qu'il a fait
    await defaire();
    expect(await db.budget_depenses.count()).toBe(0);
  });
  it("Echo note une dépense : ce qui ne tient pas debout est refusé avec une phrase", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    const e = { montantFrancs: 30, quoi: "Resto", categorie: "Plaisir", payePar: "elle", jour: "2026-12-09", memeSiDejaNotee: false };
    const prep = (x: Record<string, unknown>) => OUTILS_BUDGET.ajouter_depense.preparer!({ ...e, ...x }, ctx);
    expect(await prep({})).toMatchObject({ details: ["Plaisir", "payé par Sarah", "9 décembre"] });
    for (const faux of [{ montantFrancs: 0 }, { montantFrancs: -5 }, { montantFrancs: 200_000 }, { categorie: "Vacances" }, { jour: "2026-12-11" }, { jour: "2026-09-01" }, { jour: "demain" }, { jour: "2026-11-31" }])
      expect(typeof await prep(faux)).toBe("string");
    // La même dépense déjà là (à la main ou par un ticket) : Echo demande avant de la doubler.
    await db.budget_depenses.add(dep("deja", "2026-12-09", 3_000, { cat: "plaisir" }));
    expect(await prep({})).toMatch(/déjà notée/);
    expect(await prep({ memeSiDejaNotee: true })).toMatchObject({ outil: "ajouter_depense" }); // la personne a confirmé : c'en est une autre
    // Le nom d'une catégorie comme la personne le dit, pas seulement sa clé.
    expect(await prep({ categorie: "Frais divers" })).toMatchObject({ details: ["Frais divers", "payé par Sarah", "9 décembre"] });
    expect(await prep({ categorie: "frais divers" })).toMatchObject({ outil: "ajouter_depense" });
    // Deux prénoms pareils : on les distingue quand même.
    expect((await OUTILS_BUDGET.voir_budget.lire!({}, { ...ctx, noms: { moi: "Alex", elle: "Alex" } }) as { resteAChacun: object }).resteAChacun).toEqual({ "Alex (qui écrit)": "1 200 CHF", "Alex (l'autre)": "1 800 CHF" });
  });
});

describe("le résumé du matin", () => {
  const ligne = (id: string, titre: string, echeance: string, c = 10_000, paye: false | string = false) => nettoyerAPayer({ id, titre, emetteur: "", c, echeance, repete: "", dossier: "autre", paye, cree: 1 })!;
  const assurance = (echeance: string) => ({ ...FOYER.find((p) => p.id === "assurance-voiture")!, nom: "Assurance voiture", echeance });

  it("ce qui tombe le jour, puis ce qui est en retard, au plus deux phrases", () => {
    const l = [ligne("a", "Garage", "2026-12-10", 45_000), ligne("b", "Dentiste", "2026-12-02"), ligne("c", "Amende", "2026-12-01", 4_000), ligne("d", "Payée", "2026-12-10", 1_000, "2026-12-09")];
    // chf écrit les milliers avec une espace fine : on compare avec des espaces simples.
    expect(matinBudget(l, [assurance("12-10")], "2026-12-10").map((x) => x.replace(/\s/g, " "))).toEqual([
      "2 choses à payer aujourd'hui (1 650) : Garage, Assurance voiture.",
      "2 choses en retard (140) : Amende, Dentiste.", // la plus ancienne d'abord
    ]);
    expect(matinBudget([ligne("a", "Garage", "2026-12-10", 45_000)], [], "2026-12-10", true)).toEqual(["Garage (450) : à payer demain."]);
    expect(matinBudget([ligne("b", "Dentiste", "2026-12-02")], [], "2026-12-10", true)).toEqual(["Dentiste (100) : toujours à payer."]);
  });
  it("ne redit pas les factures des Papiers, déjà dites par la Maison", () => {
    expect(matinBudget([ligne("papier:x", "Swisscom", "2026-12-10"), ligne("papier:y:2026-12-01", "Loyer", "2026-12-01")], [], "2026-12-10")).toEqual([]);
  });
  it("Maison masquée : le Budget dit aussi les factures des Papiers", () => {
    expect(matinBudget([ligne("papier:x", "Swisscom", "2026-12-10")], [], "2026-12-10", false, true)).toEqual(["Swisscom (100) : à payer aujourd'hui."]);
  });
  it("une charge à l'année déjà suivie par une facture des Papiers n'est dite ni deux fois, ni par le Budget", () => {
    const facture = ligne("papier:x", "Assurance", "2026-12-10", 120_000);
    expect(matinBudget([facture], [assurance("12-10")], "2026-12-10")).toEqual([]);
  });
  it("le crochet du module lit les réglages", async () => {
    await db.budget_apayer.add(ligne("papier:x", "Swisscom", "2026-12-10"));
    expect(await budget.matin!({ jour: "2026-12-10", demain: false })).toEqual([]);
    await db.reglages.put({ cle: "modulesMasques", valeur: ["maison"] });
    expect(await budget.matin!({ jour: "2026-12-10", demain: false })).toEqual(["Swisscom (100) : à payer aujourd'hui."]);
    await db.reglages.delete("modulesMasques");
  });
  it("rien à payer : rien à dire", () => {
    expect(matinBudget([], FOYER, "2026-12-10")).toEqual([]);
  });
});

describe("écrire et lire un montant", () => {
  it("écrit les francs, et les centimes seulement s'il y en a", () => {
    expect(chf(200_000)).toBe("2 000");
    expect(chf(983)).toBe("9.83");
    expect(chf(66_460)).toBe("664.60");
    expect(chf(-7_000)).toBe("−70");
    expect(chf(0)).toBe("0");
  });
  it("lit ce qu'on tape", () => {
    expect(lireMontant("32")).toBe(3_200);
    expect(lireMontant("32,5")).toBe(3_250);
    expect(lireMontant("1'870")).toBe(187_000);
    expect(lireMontant("2 000.00 CHF")).toBe(200_000);
    expect(lireMontant("368.40")).toBe(36_840);
    expect(lireMontant("")).toBeNull();
    expect(lireMontant("douze")).toBeNull();
    expect(lireMontant("-5")).toBeNull();
    expect(lireMontant("1000000")).toBe(100_000_000);
    expect(lireMontant("1200000")).toBeNull(); // au-delà du plafond, comme pour ce qui arrive du foyer
  });
});

describe("ce qui arrive du foyer est nettoyé", () => {
  it("garde un poste correct et jette ses valeurs abîmées", () => {
    const p = nettoyerPoste({ ...FOYER[6], valeurs: [{ des: "2026-11", c: 200_000, quand: 1 }, { des: "novembre", c: 5 }, { des: "2026-12", c: -3 }, { des: "2026-12", c: 1.5 }], compte: "ailleurs", inconnu: 1 });
    expect(p).toEqual({ id: "loyer", nom: "loyer", sorte: "foyer", compte: "commun", rythme: "mois", valeurs: [{ des: "2026-11", c: 200_000, quand: 1 }], cree: 1 });
  });
  it("refuse ce qui n'a pas la bonne forme", () => {
    expect(nettoyerPoste({ ...FOYER[0], qui: undefined })).toBeNull(); // un salaire sans personne
    expect(nettoyerPoste({ ...FOYER[6], valeurs: [] })).toBeNull();
    expect(nettoyerPoste({ ...FOYER[6], sorte: "cadeau" })).toBeNull();
    expect(nettoyerDepense({ id: "d", jour: "2026-11-27", c: 0 })).toBeNull();
    expect(nettoyerDepense({ id: "d", jour: "hier", c: 100 })).toBeNull();
    expect(nettoyerDepense({ id: "d", jour: "2026-11-27", c: 100, qui: "voisin" })).toMatchObject({ qui: "commun", cat: "divers" });
    expect(nettoyerCategorie({ id: "autre-cle", nom: "Cadeaux" })).toBeNull(); // la clé doit être celle du nom
    expect(nettoyerCategorie({ id: "cadeaux", nom: "Cadeaux" })).toMatchObject({ id: "cadeaux" });
    expect(nettoyerSolde({ id: "s", compte: "poche", c: 1, jour: "2026-11-27" })).toBeNull();
    expect(nettoyerAPayer({ id: "a", titre: "Facture", c: 100, echeance: "2026-12-01", dossier: "mystere", paye: "oui" })).toMatchObject({ dossier: "autre", paye: false, repete: "" });
  });
  it("chaque table du Budget part au foyer", () => {
    for (const g of ["budget_poste", "budget_depense", "budget_categorie", "budget_solde", "budget_apayer"]) expect(GENRES[g]).toBeDefined();
    expect(GENRES.budget_poste.nettoyer(FOYER[0])).toEqual(FOYER[0]);
  });
});

describe("le module", () => {
  it("est construit, avec sa page et sa tuile", () => {
    expect(budget).toMatchObject({ id: "budget", etat: "construit" });
    expect(budget.Page).toBeDefined();
    expect(budget.Tuile).toBeDefined();
  });
});

describe("tout se touche : une modification met à jour tous les chiffres", () => {
  const now = new Date("2026-11-27T12:00:00");
  it("changer une dépense déplace son montant d'une enveloppe à l'autre, et dans Entre nous", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    const d = (await ajouterDepense({ c: 8_000, quoi: "Restaurant", cat: "courses", qui: "commun" }, now))!;
    let e = enveloppes(FOYER, await db.budget_depenses.toArray(), M);
    expect(e.find((x) => x.cat === "courses")!.depense).toBe(8_000);
    // Sarah : c'était hier, au restaurant, payé avec sa carte, dans le Plaisir.
    expect(await modifierDepense(d, { c: 9_500, cat: "plaisir", qui: "elle", jour: "2026-11-26" })).toBe(true);
    const ds = await db.budget_depenses.toArray();
    e = enveloppes(FOYER, ds, M);
    expect(e.find((x) => x.cat === "courses")!.depense).toBe(0);
    expect(e.find((x) => x.cat === "plaisir")).toMatchObject({ depense: 9_500, reste: 32_500 - 9_500 });
    expect(duA(ds)).toEqual({ moi: 0, elle: 9_500 });
    expect(pointDuMois(FOYER, ds, [], M, "2026-11-27").depense).toBe(9_500);
    await annuler(); // tout revient comme avant
    expect(duA(await db.budget_depenses.toArray())).toEqual({ moi: 0, elle: 0 });
    expect(enveloppes(FOYER, await db.budget_depenses.toArray(), M).find((x) => x.cat === "courses")!.depense).toBe(8_000);
  });
  it("refuse un montant nul ou une date mal faite ; un changement de payeur efface le « rendu »", async () => {
    const d = (await ajouterDepense({ c: 2_000, quoi: "", cat: "divers", qui: "moi" }, now))!;
    expect(await modifierDepense(d, { c: 0 })).toBe(false);
    expect(await modifierDepense(d, { jour: "hier" })).toBe(false);
    await db.budget_depenses.update(d.id, { rembourse: "2026-11-27" });
    await modifierDepense((await db.budget_depenses.get(d.id))!, { qui: "elle" });
    expect((await db.budget_depenses.get(d.id))!.rembourse).toBeUndefined(); // c'est maintenant à Sarah qu'on doit
  });
  it("un ticket de Cuisine garde son montant et son jour : seuls la catégorie et le payeur changent", async () => {
    const t = depenseDuTicket({ id: "t1", magasin: "Migros", date: "2026-11-26", total: 54.2, monnaie: "CHF", cree: 1 })!;
    await modifierDepense(t, { c: 1, jour: "2026-11-01", quoi: "autre", cat: "plaisir", qui: "moi" });
    expect(await db.budget_depenses.get(t.id)).toMatchObject({ c: 5_420, jour: "2026-11-26", quoi: "Migros", cat: "plaisir", qui: "moi" });
    // Laissé tel quel : pas de ligne en plus.
    const t2 = depenseDuTicket({ id: "t2", magasin: "Coop", date: "2026-11-26", total: 10, monnaie: "CHF", cree: 1 })!;
    await modifierDepense(t2, { cat: "courses", qui: "commun" });
    expect(await db.budget_depenses.get(t2.id)).toBeUndefined();
    // Seulement « pour qui » change : le ticket prend sa ligne (sinon le choix serait perdu).
    await modifierDepense(t2, { cat: "courses", qui: "commun", pour: "elle" });
    expect(await db.budget_depenses.get(t2.id)).toMatchObject({ c: 1_000, qui: "commun", pour: "elle" });
  });
  it("une catégorie dépensée sans budget apparaît, sans être « dépassée »", () => {
    const ds: Depense[] = [{ id: "x", jour: "2026-11-27", c: 4_000, quoi: "", cat: "cadeaux", qui: "commun", cree: 1 }];
    const e = enveloppes(FOYER, ds, M, [{ id: "cadeaux", nom: "Cadeaux", cree: 1 }]);
    expect(e.at(-1)).toEqual({ cat: "cadeaux", nom: "Cadeaux", budget: 0, depense: 4_000, reste: -4_000, sansBudget: true });
  });
  it("donner un budget à une catégorie en fait une enveloppe, comptée dans les charges du foyer", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    const avant = bilan(FOYER, M);
    await ajouterPoste({ nom: "Cadeaux", sorte: "foyer", cat: "cadeaux", c: 10_000, des: M });
    const postes = await db.budget_postes.toArray();
    expect(enveloppes(postes, [], M).find((x) => x.cat === "cadeaux")).toMatchObject({ budget: 10_000, reste: 10_000 });
    expect(bilan(postes, M).foyer).toBe(avant.foyer + 10_000);
    expect(bilan(postes, M).plaisir).toBeLessThan(avant.plaisir); // le reste du commun baisse, le plaisir aussi
  });
  it("change le compte qui paie une facture, avec « Annuler »", async () => {
    await ajouterAPayer({ id: "f1", titre: "Électricité", c: 9_000, echeance: "2026-12-10" } as never);
    await changerCompteAPayer("f1", "facture");
    expect((await db.budget_apayer.get("f1"))!.compte).toBe("facture");
    await annuler();
    expect((await db.budget_apayer.get("f1"))!.compte).toBeUndefined();
  });
});

describe("tout se touche : les cas à deux téléphones", () => {
  const now = new Date("2026-11-27T12:00:00");
  it("une dépense retirée par l'autre n'est pas recréée ; un « rendu » noté entre-temps est gardé", async () => {
    const d = (await ajouterDepense({ c: 5_000, quoi: "Fleurs", cat: "divers", qui: "elle" }, now))!;
    await db.budget_depenses.update(d.id, { rembourse: "2026-11-27" }); // l'autre téléphone : « C'est rendu »
    await modifierDepense(d, { quoi: "Fleurs pour maman" });
    expect(await db.budget_depenses.get(d.id)).toMatchObject({ quoi: "Fleurs pour maman", rembourse: "2026-11-27" });
    await modifierDepense((await db.budget_depenses.get(d.id))!, { c: 8_000 }); // un autre montant : la différence est de nouveau due
    expect((await db.budget_depenses.get(d.id))!.rembourse).toBeUndefined();
    await db.budget_depenses.delete(d.id);
    expect(await modifierDepense(d, { quoi: "x" })).toBe(false);
    expect(await db.budget_depenses.count()).toBe(0);
  });
  it("donner un budget à une catégorie qui a déjà une charge du même nom relie cette charge", async () => {
    await db.budget_postes.bulkAdd([poste({ id: "vacances", nom: "Vacances", sorte: "foyer", compte: "commun" }, 30_000)]);
    const p = await ajouterPoste({ nom: "Vacances", sorte: "foyer", cat: "vacances", c: 1, des: M });
    expect(p).toMatchObject({ id: "vacances", cat: "vacances" });
    expect(enveloppes(await db.budget_postes.toArray(), [], M)[0]).toMatchObject({ cat: "vacances", budget: 30_000 });
    await annuler();
    expect((await db.budget_postes.get("vacances"))!.cat).toBeUndefined();
  });
});

describe("lot A : Echo prévient avant", () => {
  const D = (id: string, jour: string, c: number, cat = "courses", qui: Depense["qui"] = "commun"): Depense => ({ id, jour, c, quoi: "", cat, qui, cree: 1 });
  const F = { noms: { moi: "Dany", elle: "Sarah" }, proprio: "moi" as const };
  it("prévoit la fin du mois au rythme actuel, pas avant le 5e jour", () => {
    const e = enveloppes(FOYER, [D("a", "2026-11-26", 20_000)], M).find((x) => x.cat === "courses")!; // 200 sur 500 en 6 jours
    expect(projection(e, M, "2026-11-28")).toBeNull(); // 4e jour : trop tôt
    expect(projection(e, M, "2026-11-30")).toBe(Math.round((20_000 / 6) * 30));
    expect(tropVite(e, M, "2026-11-30")).toBe(100_000);
    expect(tropVite({ ...e, depense: 5_000, reste: 45_000 }, M, "2026-11-30")).toBeNull(); // dans le rythme
  });
  it("une enveloppe à 80 %, puis dépassée : une clé par seuil et par mois", () => {
    const ds = [D("a", "2026-11-26", 30_000), D("b", "2026-12-01", 11_000)]; // 410 sur 500
    expect(alertesBudget(FOYER, ds, [], "2026-12-02", F)).toEqual([{ cle: `80:${M}:courses`, texte: `courses : 82 % du budget est parti, il reste ${chf(9_000)} pour 23 jours.` }]);
    expect(alertesBudget(FOYER, ds, [], "2026-11-30", F).map((a) => a.cle)).toEqual(["point:2026-11", `vite:${M}:courses`]); // pas encore 80 % : la dépense du 1er n'est pas là
    const plus = [...ds, D("c", "2026-12-03", 10_000)];
    expect(alertesBudget(FOYER, plus, [], "2026-12-04", F)[0].cle).toBe(`100:${M}:courses`);
  });
  it("une enveloppe trop petite à 0 n'est pas « dépassée »", () => {
    const zero = FOYER.map((p) => (p.id === "courses" ? { ...p, valeurs: [{ des: "2026-08", c: 0, quand: 1 }] } : { ...p, valeurs: p.valeurs.map((v) => ({ ...v, des: "2026-08" })) }));
    const ds = ["2026-09-20", "2026-10-10", "2026-11-20"].map((j, i) => D("z" + i, j, 3_000));
    expect(enveloppesTropPetites(zero, ds, "2026-12")).toEqual([]);
  });
  it("le 25 : le point du mois fini et l'enveloppe dépassée 3 mois de suite", () => {
    const ds = ["2026-09-30", "2026-10-30", "2026-11-30"].map((j, i) => D("x" + i, j, 56_000));
    const postes = FOYER.map((p) => ({ ...p, valeurs: p.valeurs.map((v) => ({ ...v, des: "2026-08" })) }));
    const conseils = enveloppesTropPetites(postes, ds, "2027-01");
    expect(conseils).toEqual([{ cat: "courses", nom: "courses", poste: "courses", budget: 50_000, moyenne: 6_000, propose: 56_000 }]);
    const p = alertesBudget(postes, ds, [], "2026-12-25", F).map((a) => a.texte);
    expect(p[0]).toContain("Décembre est fini");
    expect(p[0]).toContain("courses : ");
    expect(p[0]).toContain("de plus que prévu");
    expect(p[1]).toContain("dépassé 3 mois de suite");
    expect(alertesBudget(postes, ds, [], "2026-12-31", F)[0].cle).toBe("point:2026-12"); // encore la première semaine : un 25 sans résumé n'est pas perdu
    expect(alertesBudget(postes, ds, [], "2027-01-01", F).some((a) => a.cle.startsWith("point"))).toBe(false);
    expect(enveloppesTropPetites(FOYER, ds, "2027-01")).toEqual([]); // le budget n'existait pas encore 3 mois avant
    const montee = postes.map((p) => (p.id === "courses" ? { ...p, valeurs: [...p.valeurs, { des: "2027-01", c: 56_000, quand: 2 }] } : p));
    expect(enveloppesTropPetites(montee, ds, "2027-01")).toEqual([]); // le budget est passé à 560 : plus rien à proposer
  });
  it("Entre nous : une avance qui attend 2 semaines, puis chaque semaine, même le 25", () => {
    const ds = [D("e", "2026-11-26", 24_000, "plaisir", "elle")];
    const nous = (j: string) => alertesBudget(FOYER, ds, [], j, F).filter((a) => a.cle.startsWith("nous"));
    expect(nous("2026-12-09")).toEqual([]);
    expect(nous("2026-12-10")).toEqual([{ cle: "nous:elle:e:2", texte: `Entre nous : le compte commun doit à Sarah ${chf(24_000)} depuis 2 semaines.` }]);
    expect(nous("2026-12-16")[0].cle).toBe("nous:elle:e:2"); // la même semaine : la même clé, pas redite
    expect(nous("2026-12-17")[0].cle).toBe("nous:elle:e:3");
    expect(nous("2026-12-25")).toHaveLength(1);
  });

});

describe("lot A : le résumé du matin ne redit pas une alerte", () => {
  it("dit l'alerte, la garde le même jour, ne la redit pas le lendemain ; le soir, seulement les factures", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    await db.budget_depenses.bulkAdd([{ id: "a", jour: "2026-12-01", c: 42_000, quoi: "", cat: "courses", qui: "commun", cree: 1 }]);
    const dit = (jour: string, demain = false) => budget.matin!({ jour, demain });
    expect(await dit("2026-12-03", true)).toEqual([]);
    expect((await dit("2026-12-03"))[0]).toContain("84 %");
    expect((await dit("2026-12-03"))[0]).toContain("84 %"); // rouvert le même jour : toujours là
    expect(await dit("2026-12-04")).toEqual([]);
  });
});

describe("lot B : des chiffres vrais", () => {
  const D = (id: string, jour: string, c: number, cat = "courses", qui: Depense["qui"] = "commun"): Depense => ({ id, jour, c, quoi: "", cat, qui, cree: 1 });
  it("une entrée ponctuelle compte un seul mois", async () => {
    await ajouterPoste({ nom: "13e salaire", sorte: "revenu", qui: "moi", c: 300_000, des: M, fin: plusMoisB(M, 1) });
    const postes = [...FOYER, ...(await db.budget_postes.toArray())];
    expect(bilan(postes, M).reste.moi).toBe(bilan(FOYER, M).reste.moi + 300_000);
    expect(bilan(postes, "2027-01").reste.moi).toBe(bilan(FOYER, "2027-01").reste.moi);
  });
  it("le reste d'une enveloppe : au mois suivant, ou à l'épargne ; un dépassement aussi", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    const ds = [D("a", "2026-11-26", 46_000), D("p", "2026-11-27", 40_000, "plaisir")]; // courses : reste 40 ; plaisir 325 : dépassé de 75
    let postes = await db.budget_postes.toArray();
    expect(finsAChoisir(postes, ds, "2027-01").map((x) => [x.cat, x.reste])).toEqual([["courses", 4_000], ["plaisir", -7_500]]);
    await choisirFin("courses", M, "report", 4_000, "moi");
    await choisirFin(PART_PLAISIR, M, "report", -7_500, "elle");
    postes = await db.budget_postes.toArray();
    const janvier = enveloppes(postes, [], "2027-01");
    expect(janvier.find((e) => e.cat === "courses")!.budget).toBe(54_000);
    expect(janvier.find((e) => e.cat === "plaisir")!.budget).toBe(32_500 - 7_500);
    expect(finsAChoisir(postes, ds, "2027-01")).toEqual([]); // choisi : plus rien à demander
    expect(enveloppes(postes, [], "2027-02").find((e) => e.cat === "courses")!.budget).toBe(50_000); // un report ne vaut qu'un mois
    await annuler(); // le dernier choix (plaisir) est défait
    expect(finsAChoisir(await db.budget_postes.toArray(), ds, "2027-01").map((x) => x.cat)).toEqual(["plaisir"]);
  });
  it("estime le solde du compte commun et de l'épargne depuis le dernier solde noté", async () => {
    const postes = FOYER.map((p) => ({ ...p })); // entrée 4000, charges 2600 (dont 500 de courses), dont 100 au compte facture
    const soldes = [{ id: "s", compte: "commun" as const, c: 100_000, jour: "2026-11-20", cree: 1 }, { id: "e", compte: "epargne" as const, c: 500_000, jour: "2026-11-20", cree: 1 }];
    const ds = [D("a", "2026-11-26", 8_000), D("b", "2026-11-27", 5_000, "plaisir", "moi")];
    // Le 25 : + 4000 versés, − 100 vers le compte facture, − l'épargne ; le loyer pas encore coché ; − 80 de courses (la dépense de Dany ne sort pas du commun).
    const b = bilan(postes, M);
    expect(soldeEstime("commun", soldes, postes, ds, [], "2026-11-27")!.c).toBe(100_000 + b.entree - b.parCompte.facture - b.epargne - 8_000);
    const coche = postes.map((p) => (p.id === "loyer" ? { ...p, payes: { [M]: "2026-11-27" } } : p));
    expect(soldeEstime("commun", soldes, coche, ds, [], "2026-11-27")!.c).toBe(100_000 + b.entree - b.parCompte.facture - b.epargne - 8_000 - 200_000);
    expect(soldeEstime("epargne", soldes, postes, ds, [], "2026-11-27")!.c).toBe(500_000 + b.epargne);
    expect(soldeEstime("facture", soldes, postes, ds, [], "2026-11-27")).toBeNull(); // rien de noté
  });
  it("coche une charge payée, et la décoche", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    await cocherCharge("loyer", M, true, new Date("2026-11-28T12:00:00"));
    expect((await db.budget_postes.get("loyer"))!.payes).toEqual({ [M]: "2026-11-28" });
    await cocherCharge("loyer", M, false);
    expect((await db.budget_postes.get("loyer"))!.payes).toBeUndefined();
  });
  it("garde les choix et les coches à la synchro, et refuse ce qui est mal formé", () => {
    const p = nettoyerPoste({ ...FOYER[7], fins: { [M]: { choix: "report", c: -500, quand: 1 }, "x": { choix: "report", c: 1 }, "2026-10": { choix: "bof", c: 1 } }, payes: { [M]: "2026-11-27", "2026-10": "hier" } })!;
    expect(p.fins).toEqual({ [M]: { choix: "report", c: -500, quand: 1 } });
    expect(p.payes).toEqual({ [M]: "2026-11-27" });
    expect(nettoyerSolde({ id: "s", compte: "commun", c: 100, jour: "2026-11-27" })!.compte).toBe("commun");
  });
});

describe("lot B : le compte facture estimé", () => {
  it("reçoit sa part le 25, paie une charge à l'année le jour où elle tombe, et une facture payée par lui", () => {
    const postes = FOYER.map((p) => (p.id === "assurance-voiture" ? { ...p, echeance: "12-10" } : p));
    const soldes = [{ id: "f", compte: "facture" as const, c: 200_000, jour: "2026-11-20", cree: 1 }];
    const apayer = [{ id: "a", titre: "Électricité", emetteur: "", c: 9_000, echeance: "2026-11-30", repete: "" as const, dossier: "autre" as const, paye: "2026-11-30", compte: "facture" as const, cree: 1 }];
    const b = bilan(postes, M);
    expect(soldeEstime("facture", soldes, postes, [], apayer, "2026-12-09")!.c).toBe(200_000 + b.parCompte.facture - 9_000);
    expect(soldeEstime("facture", soldes, postes, [], apayer, "2026-12-10")!.c).toBe(200_000 + b.parCompte.facture - 9_000 - 120_000);
  });
});

describe("lot B : corrections de la revue", () => {
  const soldes = [{ id: "s", compte: "commun" as const, c: 100_000, jour: "2026-11-26", cree: 1 }, { id: "e", compte: "epargne" as const, c: 0, jour: "2026-11-26", cree: 1 }];
  it("un remboursement d'Entre nous sort du commun ; un reste mis à l'épargne y entre le jour du choix", () => {
    const rendu: Depense = { id: "r", jour: "2026-11-20", c: 3_000, quoi: "", cat: "courses", qui: "elle", cree: 1, rembourse: "2026-11-27" };
    expect(soldeEstime("commun", soldes, FOYER, [rendu], [], "2026-11-28")!.c).toBe(97_000);
    const fin = FOYER.map((p) => (p.id === "courses" ? { ...p, fins: { "2026-11": { choix: "epargne" as const, c: 15_000, quand: new Date("2026-11-28T12:00:00").getTime() } } } : p));
    expect(soldeEstime("commun", soldes, fin, [], [], "2026-11-28")!.c).toBe(85_000);
    expect(soldeEstime("epargne", soldes, fin, [], [], "2026-11-28")!.c).toBe(15_000);
  });
  it("une charge à l'année déjà dans À payer n'est pas retirée deux fois ; un dépassement repris n'est pas oublié", () => {
    const postes = FOYER.map((p) => (p.id === "assurance-voiture" ? { ...p, echeance: "12-10" } : p));
    const facture = [{ id: "f", compte: "facture" as const, c: 500_000, jour: "2026-11-26", cree: 1 }];
    const apayer = [{ id: "a", titre: "Assurance voiture", emetteur: "", c: 120_000, echeance: "2026-12-10", repete: "an" as const, dossier: "vehicule" as const, paye: "2026-12-10", compte: "facture" as const, cree: 1 }];
    expect(soldeEstime("facture", facture, postes, [], apayer, "2026-12-11")!.c).toBe(500_000 - 120_000);
    const repris = FOYER.map((p) => (p.id === "courses" ? { ...p, fins: { [M]: { choix: "report" as const, c: -70_000, quand: 1 } } } : p));
    expect(enveloppes(repris, [], "2027-01").find((e) => e.cat === "courses")!.reste).toBe(-20_000);
  });
  it("deux entrées d'un seul mois peuvent avoir le même nom", async () => {
    await ajouterPoste({ nom: "Extra", sorte: "revenu", qui: "elle", c: 10_000, des: M, fin: plusMoisB(M, 1) });
    expect(await ajouterPoste({ nom: "Extra", sorte: "revenu", qui: "elle", c: 5_000, des: M, fin: plusMoisB(M, 1) })).not.toBeNull();
  });
});

describe("lot C : ranger et noter vite", () => {
  const D = (id: string, jour: string, c: number, quoi = "", cat = "courses", qui: Depense["qui"] = "commun"): Depense => ({ id, jour, c, quoi, cat, qui, cree: 1 });
  it("propose les dépenses qui reviennent, avec le dernier montant", () => {
    const ds = [D("a", "2026-11-01", 5_000, "Migros"), D("b", "2026-11-20", 6_200, "migros"), D("c", "2026-11-21", 3_000, "Pizza", "plaisir"), D("d", "2026-07-01", 1_000, "Pizza", "plaisir"), D("ticket:t", "2026-11-22", 4_000, "Coop"), D("ticket:u", "2026-11-23", 4_000, "Coop")];
    expect(frequentes(ds, "2026-11-27")).toEqual([{ quoi: "migros", cat: "courses", c: 6_200, fois: 2 }]); // la pizza de juillet est trop vieille, les tickets n'en sont pas
  });
  it("cherche par mot (sans accents), catégorie et payeur", () => {
    const ds = [D("a", "2026-11-01", 5_000, "Café Élise", "plaisir", "moi"), D("b", "2026-11-20", 6_200, "cafe", "courses"), D("c", "2026-11-21", 3_000, "Pizza", "plaisir")];
    expect(chercher(ds, { mot: "cafe" }).map((d) => d.id)).toEqual(["b", "a"]);
    expect(chercher(ds, { cat: "plaisir", qui: "moi" }).map((d) => d.id)).toEqual(["a"]);
  });
  it("renomme une catégorie, la fond dans une autre, ou la retire vers Frais divers, avec « Annuler »", async () => {
    await ajouterCategorie("Resto");
    await ajouterCategorie("Restaurants");
    await db.budget_depenses.bulkAdd([D("r1", "2026-11-26", 4_000, "Sushi", "resto"), D("r2", "2026-11-27", 2_000, "Kebab", "restaurants")]);
    expect(await renommerCategorie("resto", "Restaurants")).toBe(true); // le même nom qu'une autre : fondues
    expect((await db.budget_depenses.get("r1"))!.cat).toBe("restaurants");
    expect(await db.budget_categories.get("resto")).toBeUndefined();
    await annuler();
    expect((await db.budget_depenses.get("r1"))!.cat).toBe("resto");
    expect(await db.budget_categories.get("resto")).toBeDefined();
    expect(await renommerCategorie("resto", "Sorties")).toBe(true); // un nom nouveau : la catégorie change de nom
    expect((await db.budget_depenses.get("r1"))!.cat).toBe("sorties");
    expect(await retirerCategorie("sorties")).toBe(true);
    expect((await db.budget_depenses.get("r1"))!.cat).toBe("divers");
    expect(await renommerCategorie("courses", "Alimentation")).toBe(false); // une catégorie de base reste
  });
  it("ne fond pas deux catégories qui ont chacune un budget", async () => {
    await ajouterCategorie("Resto"); await ajouterCategorie("Sorties");
    await db.budget_postes.bulkAdd([poste({ id: "a", sorte: "foyer", compte: "commun", cat: "resto" }, 10_000), poste({ id: "b", sorte: "foyer", compte: "commun", cat: "sorties" }, 10_000)]);
    expect(await renommerCategorie("resto", "Sorties")).toBe(false);
    expect((await db.budget_postes.get("a"))!.cat).toBe("resto");
  });
});

describe("lot C : corrections de la revue", () => {
  it("« Frais divers » tapé à la main va dans la catégorie de base ; une charge arrêtée ne bloque plus la fusion", async () => {
    await ajouterCategorie("Resto");
    await db.budget_depenses.add({ id: "r", jour: "2026-11-26", c: 1_000, quoi: "", cat: "resto", qui: "commun", cree: 1 });
    expect(await renommerCategorie("resto", "frais divers")).toBe(true);
    expect((await db.budget_depenses.get("r"))!.cat).toBe("divers");
    expect(await db.budget_categories.count()).toBe(0);
    expect((await ajouterCategorie("Frais divers"))!.id).toBe("divers");
    await ajouterCategorie("Sorties"); await ajouterCategorie("Bars");
    await db.budget_postes.bulkAdd([poste({ id: "a", sorte: "foyer", compte: "commun", cat: "bars", fin: "2026-11" }, 10_000), poste({ id: "b", sorte: "foyer", compte: "commun", cat: "sorties" }, 10_000)]);
    expect(await renommerCategorie("bars", "Sorties", new Date("2026-11-27T12:00:00"))).toBe(true); // la charge « bars » est arrêtée
  });
  it("« Souvent » ne mélange pas deux noms différents", () => {
    const D = (id: string, quoi: string): Depense => ({ id, jour: "2026-11-20", c: 500, quoi, cat: "plaisir", qui: "commun", cree: 1 });
    expect(frequentes([D("a", "☕"), D("b", "🍕")], "2026-11-27")).toEqual([]);
  });
});

describe("démarrer un mois un autre jour", () => {
  beforeEach(() => poserDebuts([]));
  it("le mois démarre le jour choisi, le mois d'avant finit la veille ; tous les calculs suivent ; Annuler remet le 25", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    expect(moisDe("2026-12-20")).toBe("2026-12");
    expect(await demarrerMois("2027-01", "2026-12-20")).toBe(true);
    expect(bornes("2026-12")).toEqual({ du: "2026-11-25", au: "2026-12-19" });
    expect(bornes("2027-01")).toEqual({ du: "2026-12-20", au: "2027-01-24" });
    expect(moisDe("2026-12-19")).toBe("2026-12");
    expect(moisDe("2026-12-20")).toBe("2027-01");
    expect(moisDe("2026-12-26")).toBe("2027-01");
    expect(periode("2027-01")).toContain("20 déc");
    expect(avancee("2027-01", "2026-12-20")).toMatchObject({ passes: 1, total: 36 });
    // Une dépense du 21 décembre compte dans janvier.
    expect(duMois([{ id: "d", jour: "2026-12-21", c: 100, quoi: "", cat: "courses", qui: "commun", cree: 1 }], "2027-01")).toHaveLength(1);
    // Partagé : gardé sur la Part du plaisir, et repris tel quel du foyer.
    const porteur = (await db.budget_postes.get(PART_PLAISIR))!;
    expect(porteur.debuts).toEqual({ "2027-01": "2026-12-20" });
    expect(nettoyerPoste(porteur)!.debuts).toEqual({ "2027-01": "2026-12-20" });
    expect(nettoyerPoste({ ...porteur, debuts: { "2027-01": "2026-10-01" } })!.debuts).toBeUndefined(); // trop loin du 25
    expect(nettoyerPoste({ ...porteur, id: "loyer" })!.debuts).toBeUndefined(); // seulement sur la Part du plaisir
    await annuler();
    expect((await db.budget_postes.get(PART_PLAISIR))!.debuts).toBeUndefined();
    expect(moisDe("2026-12-20")).toBe("2026-12");
  });
  it("refuse un jour trop loin du 25 ou un mois trop court ; null remet le 25", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    expect(await demarrerMois("2027-01", "2026-11-30")).toBe(false); // plus de 20 jours avant
    expect(await demarrerMois("2027-01", "2027-01-10")).toBe(false); // plus de 10 jours après
    expect(await demarrerMois("2026-12", "2026-12-04")).toBe(true);
    expect(await demarrerMois("2027-01", "2026-12-10")).toBe(false); // décembre n'aurait que 6 jours
    expect(await demarrerMois("2026-12", null)).toBe(true);
    expect((await db.budget_postes.get(PART_PLAISIR))!.debuts).toBeUndefined();
    await db.budget_postes.delete(PART_PLAISIR);
    expect(await demarrerMois("2027-01", "2026-12-20")).toBe(false); // pas de budget commencé
  });
  it("le calendrier se pose à chaque lecture des postes (l'autre téléphone)", async () => {
    await db.budget_postes.bulkAdd(FOYER.map((p) => p.id === PART_PLAISIR ? { ...p, debuts: { "2027-01": "2026-12-18" } } : p));
    poserDebuts([]);
    expect(moisDe("2026-12-18")).toBe("2026-12");
    await lirePostes();
    expect(moisDe("2026-12-18")).toBe("2027-01");
  });
});

describe("le demi 13e salaire", () => {
  it("rien avant le choix ; dans le mois, à l'épargne, ou moitié au commun ; seulement ce mois-là", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    const avant = bilan(FOYER, M);
    expect(await ajouterTreizieme("moi", 0, M, "mois")).toBe(false);
    expect(await ajouterTreizieme("moi", 100_000, M, "mois")).toBe(true);
    let b = bilan(await db.budget_postes.toArray(), M);
    expect(b.reste.moi).toBe(avant.reste.moi + 100_000);
    expect(bilan(await db.budget_postes.toArray(), plusMoisB(M, 1)).reste.moi).toBe(avant.reste.moi); // le mois suivant ne bouge pas
    await annuler();
    expect(await db.budget_postes.count()).toBe(FOYER.length);

    await ajouterTreizieme("elle", 100_000, M, "epargne");
    b = bilan(await db.budget_postes.toArray(), M);
    expect(b.revenu.elle).toBe(avant.revenu.elle + 100_000);
    expect(b.reste.elle).toBe(avant.reste.elle);
    await annuler();

    await ajouterTreizieme("moi", 100_001, M, "partage");
    b = bilan(await db.budget_postes.toArray(), M);
    expect(b.reste.moi).toBe(avant.reste.moi + 100_001 - 50_001);
    expect(b.entree).toBe(avant.entree + 50_001);
    // « Recalculer les virements » ne touche pas la part du 13e.
    await recalculerVirements(M);
    const treizieme = (await db.budget_postes.toArray()).find((p) => p.id.endsWith("-commun"))!;
    expect(valeurDe(treizieme, M)).toBe(50_001);
    expect(nettoyerPoste(treizieme)).toMatchObject({ fin: plusMoisB(M, 1), sorte: "virement", qui: "moi" });
  });
});

describe("début d'un mois et 13e : corrections de la revue", () => {
  beforeEach(() => poserDebuts([]));
  it("revenir au 25 ne laisse pas un mois trop court ; des débuts qui se chevauchent arrivent nettoyés", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    expect(await demarrerMois("2027-01", "2026-12-05")).toBe(false); // décembre n'aurait que 10 jours
    expect(await demarrerMois("2027-01", "2026-12-12")).toBe(true);
    expect(await demarrerMois("2027-02", "2027-01-05")).toBe(true);
    expect(await demarrerMois("2027-01", null)).toBe(false); // janvier n'aurait que 11 jours
    const porteur = (await db.budget_postes.get(PART_PLAISIR))!;
    expect(nettoyerPoste({ ...porteur, debuts: { "2027-01": "2027-01-04", "2027-02": "2027-01-05" } })!.debuts).toEqual({ "2027-01": "2027-01-04" });
  });
  it("« Recalculer les virements » ne compte pas le 13e (rien ne gonfle les mois suivants)", async () => {
    await db.budget_postes.bulkAdd(FOYER);
    const entree = bilan(FOYER, M).entree;
    await ajouterTreizieme("moi", 100_000, M, "partage");
    await recalculerVirements(M);
    const postes = await db.budget_postes.toArray();
    expect(bilan(postes, M).entree).toBe(entree + 50_000);
    expect(bilan(postes, plusMoisB(M, 1)).entree).toBe(entree);
  });
});

describe("la clôture d'une année", () => {
  beforeEach(() => poserDebuts([]));
  it("résume les mois de l'année depuis le début du budget : dépensé, entrées, mis de côté, enveloppes tenues", () => {
    const D = (id: string, jour: string, c: number, cat = "courses"): Depense => ({ id, jour, c, quoi: "", cat, qui: "commun", cree: 1 });
    const postes = FOYER.map((p) => p.id === "courses" ? { ...p, fins: { "2026-11": { choix: "epargne" as const, c: 5_000, quand: 1 } } } : p);
    const ds = [D("a", "2026-11-01", 45_000), D("b", "2026-12-01", 60_000), D("c", "2026-12-02", 3_000, "plaisir"), D("x", "2026-12-26", 9_999)];
    const c = clotureAnnee(postes, ds, "2026", "2026-12-27")!;
    expect(c.mois).toEqual(["2026-11", "2026-12"]); // le budget commence en novembre
    expect(c).toMatchObject({ du: "2026-10-25", au: "2026-12-24", fini: true, depense: 108_000, plusCher: { mois: "2026-12", c: 63_000 } });
    expect(c.cats[0]).toEqual({ cat: "courses", c: 105_000 });
    const b = bilan(postes, M);
    expect(c.revenu).toBe(2 * (b.revenu.moi + b.revenu.elle));
    expect(c.epargne).toBe(2 * b.epargne + 5_000);
    expect(c.enveloppes.find((e) => e.cat === "courses")).toMatchObject({ tenus: 1, mois: 2 });
    expect(clotureAnnee(postes, ds, "2025", "2026-12-27")).toBeNull();
    expect(clotureAnnee([], ds, "2026", "2026-12-27")).toBeNull();
  });
});

describe("la clôture : corrections de la revue", () => {
  beforeEach(() => poserDebuts([]));
  it("un budget passé sous zéro par un report ne « tient » pas ; le plaisir envoyé à l'épargne ne compte qu'une fois ; le 13e mis de côté compte", () => {
    const D = (id: string, jour: string, c: number, cat = "courses"): Depense => ({ id, jour, c, quoi: "", cat, qui: "commun", cree: 1 });
    const postes = FOYER.map((p) => p.id === "courses" ? { ...p, fins: { "2026-11": { choix: "report" as const, c: -60_000, quand: 1 } } }
      : p.id === PART_PLAISIR ? { ...p, fins: { "2026-11": { choix: "epargne" as const, c: 10_000, quand: 1 } } } : p);
    postes.push({ id: "treizieme-x-epargne", nom: "13e mis de côté", sorte: "perso", qui: "moi", rythme: "mois", valeurs: [{ des: "2026-12", c: 30_000, quand: 1 }], fin: "2027-01", cree: 1 });
    const ds = [D("a", "2026-11-01", 110_000), D("b", "2026-12-01", 20_000)];
    const c = clotureAnnee(postes, ds, "2026", "2026-12-27")!;
    expect(c.enveloppes.find((e) => e.cat === "courses")).toMatchObject({ tenus: 0, mois: 2 });
    const b = bilan(FOYER, M);
    expect(c.plaisir).toBe(2 * b.plaisir - 10_000);
    expect(c.epargne).toBe(2 * b.epargne + 10_000 + 30_000);
    expect(clotureAnnee(postes, ds, "2026", "2026-12-10")!.plusCher).toBeNull();
    // Sous zéro par un report et rien dépensé ce mois-là : n'a pas tenu non plus.
    expect(clotureAnnee(postes, [D("a", "2026-11-01", 110_000)], "2026", "2026-12-27")!.enveloppes.find((e) => e.cat === "courses")).toMatchObject({ tenus: 0, mois: 2 });
    // Un dépassement du plaisir pris sur l'épargne ne gonfle pas le plaisir.
    const pris = FOYER.map((p) => p.id === PART_PLAISIR ? { ...p, fins: { "2026-11": { choix: "epargne" as const, c: -5_000, quand: 1 } } } : p);
    expect(clotureAnnee(pris, ds, "2026", "2026-12-27")!.plaisir).toBe(2 * b.plaisir); // un seul mois fini : rien à comparer
  });
});

describe("les chiffres et la phrase « par jour »", () => {
  beforeEach(() => poserDebuts([]));
  it("une seule forme : espace insécable des milliers, francs ronds pour les grands chiffres", () => {
    expect(chf(412_700)).toBe("4 127");
    expect(chf(314_983)).toBe("3 149.83");
    expect(chfRond(66_460)).toBe("665");
    expect(chfRond(314_983)).toBe("3 150");
    expect(chfRond(-40)).toBe("0"); // pas de « −0 »
    expect(chfRond(-25_050)).toBe("−251"); // .5 pareil des deux côtés
    expect(chfRond(25_050)).toBe("251");
    expect(lireMontant(chf(314_983))).toBe(314_983); // ce qui est écrit se relit
  });
  it("« À venir » : les charges à l'année datées et le prochain salaire, sans redire les factures (V2, BU2)", () => {
    const postes = FOYER.map((p) => (p.id === "assurance-voiture" ? { ...p, echeance: "12-10" } : p));
    const facture = { id: "f1", titre: "Dentiste", emetteur: "", c: 18_000, echeance: "2026-12-05", repete: "" as const, dossier: "sante" as const, paye: false as const, cree: 1 };
    expect(autresAVenir(postes, [facture], "2026-11-30")).toEqual([
      { cle: "assurance-voiture|2026-12-10", jour: "2026-12-10", titre: postes.find((p) => p.id === "assurance-voiture")!.nom, c: 120_000 },
      { cle: "salaires|2026-12-25", jour: "2026-12-25", titre: "Les salaires", c: 800_000, entree: true },
    ]);
    // La charge à l'année déjà suivie par une facture (même jour, même montant) n'est pas dite deux fois ; un seul salaire noté se dit au singulier.
    const suivie = { ...facture, id: "f2", c: 120_000, echeance: "2026-12-10" };
    expect(autresAVenir(postes.filter((p) => p.id !== "revenu-elle"), [suivie], "2026-11-30").map((a) => a.titre)).toEqual(["Le salaire"]);
    // Trop loin : rien.
    expect(autresAVenir(postes, [], "2026-11-30", 5)).toEqual([]);
  });
  it("lit une QR-facture suisse : créancier, montant, message ; rien d'autre n'est gardé (V2, BU4)", () => {
    const qr = (x: { montant?: string; monnaie?: string; iban?: string; tete?: string; adresse?: string; payeur?: string } = {}) => [
      x.tete ?? "SPC", "0200", "1", x.iban ?? "CH4431999123000889012", x.adresse ?? "S", "Cabinet  Dentaire Exemple", "Rue du Lac", "12", "1000", "Ville", "CH",
      "", "", "", "", "", "", "", x.montant ?? "199.95", x.monnaie ?? "CHF", x.payeur ?? "S", "Client Exemple", "Chemin", "3", "1000", "Ville", "CH",
      "QRR", "210000000003139471430009017", "Contrôle annuel", "EPD", "",
    ].join("\r\n");
    expect(lireQrFacture(qr())).toEqual({ creancier: "Cabinet Dentaire Exemple", c: 19_995, monnaie: "CHF", message: "Contrôle annuel", ancienne: false });
    // L'ancien format d'adresse (type K), chez l'un ou l'autre : lue quand même, et signalée.
    expect(lireQrFacture(qr({ adresse: "K" }))).toMatchObject({ creancier: "Cabinet Dentaire Exemple", c: 19_995, ancienne: true });
    expect(lireQrFacture(qr({ payeur: "K" }))).toMatchObject({ ancienne: true });
    // Montant libre, ou facture en euros : le montant reste à écrire.
    expect(lireQrFacture(qr({ montant: "" }))).toMatchObject({ c: null, monnaie: "CHF" });
    expect(lireQrFacture(qr({ monnaie: "EUR" }))).toMatchObject({ c: null, monnaie: "EUR" });
    // Pas une QR-facture : un autre code QR, un IBAN d'ailleurs, un texte coupé.
    expect(lireQrFacture("https://exemple.ch")).toBeNull();
    expect(lireQrFacture(qr({ tete: "BCD" }))).toBeNull();
    expect(lireQrFacture(qr({ iban: "DE44500105175407324931" }))).toBeNull();
    expect(lireQrFacture(qr().split("\r\n").slice(0, 12).join("\n"))).toBeNull();
  });
  it("« Il reste ce mois » : un seul chiffre pour tout le quotidien, avec le rythme (V2, BU3)", () => {
    const postes = [...FOYER, poste({ id: "plaisir-env", sorte: "foyer", compte: "commun", cat: "plaisir" }, 20_000)];
    const D = (id: string, c: number, cat: string): Depense => ({ id, jour: "2026-11-26", c, quoi: "", cat, qui: "commun", cree: 1 });
    // Courses 500 + Plaisir 200 = 700 de budget ; 100 + 300 dépensés ; il reste 300, 25 jours (aujourd'hui compris).
    const r = resteDuMois(postes, [D("a", 10_000, "courses"), D("b", 30_000, "plaisir")], M, "2026-11-30")!;
    expect(r).toMatchObject({ budget: 70_000, depense: 40_000, reste: 30_000, au: "2026-12-24", parJour: Math.floor(30_000 / 25 / 100) * 100 });
    // Le 6e jour sur 30 : à ce rythme 400 / 6 × 30 = 2000 dépensés à la fin, il manquera 1300.
    expect(r.fin).toBe(70_000 - Math.round(((40_000 / 6) * 30) / 100) * 100);
    // Avant le 5e jour, pas de prévision ; une dépense sans budget (Vacances) compte quand même.
    const debut = resteDuMois(postes, [D("a", 10_000, "courses"), D("v", 5_000, "vacances")], M, "2026-11-26")!;
    expect(debut).toMatchObject({ reste: 55_000, fin: null });
    // Dépassé : pas de « par jour ». Le dernier jour non plus.
    expect(resteDuMois(postes, [D("a", 80_000, "courses")], M, "2026-11-30")).toMatchObject({ reste: -10_000, parJour: null });
    expect(resteDuMois(postes, [], M, "2026-12-24")).toMatchObject({ reste: 70_000, parJour: null, fin: null });
    expect(resteDuMois(postes, [], M, "2026-12-25")).toBeNull(); // mois fini
    // Une enveloppe à l'année (Vacances) ou encore à remplir ne compte pas ; sans aucun budget posé, pas de chiffre.
    const autres = [...FOYER.filter((p) => p.id !== "courses"), poste({ id: "vacances", sorte: "foyer", compte: "commun", cat: "vacances", rythme: "an" }, 1_200_000),
      { ...poste({ id: "courses", sorte: "foyer", compte: "commun", cat: "courses" }, 0) }];
    expect(resteDuMois(autres, [], M, "2026-11-30")!.budget).toBe(bilan(autres, M).plaisir);
    expect(resteDuMois(FOYER.filter((p) => p.sorte !== "foyer" && p.sorte !== "virement"), [], M, "2026-11-30")).toBeNull();
  });
  it("« Il reste ce mois » reste là quand un dépassement repris a mangé tout le budget", () => {
    // Courses : 500 de budget, 700 de dépassement repris du mois d'avant. Le mois commence à -200, et il faut le voir.
    const repris = FOYER.filter((p) => p.id !== PART_PLAISIR).map((p) => (p.id === "courses" ? { ...p, fins: { [M]: { choix: "report" as const, c: -70_000, quand: 1 } } } : p));
    expect(enveloppes(repris, [], "2027-01").find((e) => e.cat === "courses")!.budget).toBe(-20_000);
    expect(resteDuMois(repris, [], "2027-01", "2026-12-28")).toMatchObject({ reste: -20_000, parJour: null });
  });
});

describe("V2 : pour qui, et le point du mois fait à deux (BU5, BU6)", () => {
  it("« pour qui » est gardé à part de qui a payé, filtré, et se change", async () => {
    const d = await ajouterDepense({ c: 4500, quoi: "Coiffeur", cat: "divers", qui: "commun", pour: "elle" }, new Date("2026-12-10T12:00:00"));
    expect(d).toMatchObject({ qui: "commun", pour: "elle" });
    const toutes = await db.budget_depenses.toArray();
    expect(chercher(toutes, { pour: "elle" }).map((x) => x.quoi)).toEqual(["Coiffeur"]);
    expect(chercher(toutes, { pour: "nous" })).toEqual([]);
    await modifierDepense(d!, { pour: null });
    expect((await db.budget_depenses.get(d!.id))?.pour).toBeUndefined();
    expect(nettoyerDepense({ ...d, pour: "lui" })?.pour).toBeUndefined();
  });
  it("le point du mois : chacun son « vu », et Annuler l'enlève", async () => {
    await voirPoint("2026-12", "moi", new Date("2026-12-20T12:00:00"));
    expect(await db.budget_points.get("2026-12")).toEqual({ mois: "2026-12", moi: "2026-12-20" });
    await voirPoint("2026-12", "elle", new Date("2026-12-21T12:00:00"));
    expect(await db.budget_points.get("2026-12")).toEqual({ mois: "2026-12", moi: "2026-12-20", elle: "2026-12-21" });
    expect(nettoyerPointVu({ mois: "2026-12", moi: "hier", elle: "2026-12-21" })).toEqual({ mois: "2026-12", elle: "2026-12-21" });
    expect(nettoyerPointVu({ mois: "décembre" })).toBeNull();
  });
  it("deux questions tirées des chiffres, sans reproche", () => {
    const base = { mois: "2026-11", fini: true, restants: 0, depense: 0, avant: 0, cats: [], enveloppes: [], reste: { moi: 0, elle: 0 }, resteCommun: 0, epargne: 0, plaisir: 0, aPayer: { nombre: 0, c: 0, retard: 0 }, payees: 0, changements: [], aRendre: { moi: 0, elle: 0 } };
    const cats = new Map([["courses", "Courses"]]);
    expect(questionsDuPoint(base, cats, "octobre", null)).toEqual(["Toutes les enveloppes tiennent. Ce qui reste, on le met de côté, ou on se fait plaisir ?", "Une envie ou un achat à prévoir pour le mois prochain ?"]);
    const depasse = { ...base, enveloppes: [{ cat: "courses", budget: 60000, depense: 64000, reste: -4000 }] } as unknown as Parameters<typeof questionsDuPoint>[0];
    expect(questionsDuPoint(depasse, cats, "octobre", "Assurance ménage (320.00)")[0]).toMatch(/^Courses : 40 de plus que prévu/);
    expect(questionsDuPoint(depasse, cats, "octobre", "Assurance ménage (320.00)")[1]).toBe("Le mois prochain, il y a Assurance ménage (320.00). C'est prêt ?");
  });
});

describe("V2 : le relevé de la banque (BU7)", () => {
  it("note charges, factures et dépenses d'un coup ; un seul Annuler remet chaque ligne touchée", async () => {
    await db.budget_postes.bulkPut(FOYER);
    await db.budget_postes.update("internet", { payes: { "2026-11": "2026-11-28" } });
    await ajouterAPayer({ id: "f1", titre: "Swisscom", emetteur: "", c: 8990, echeance: "2026-12-10", repete: "", dossier: "abonnements" });
    const now = new Date("2026-12-14T12:00:00");
    const n = await noterReleve({
      compte: "facture",
      charges: [{ posteId: "internet", mois: "2026-12", jour: "2026-12-02" }, { posteId: "inconnu", mois: "2026-12", jour: "2026-12-02" }],
      factures: [{ id: "f1", jour: "2026-12-05" }],
      depenses: [{ c: 3200, quoi: "Pizzeria", cat: "plaisir", jour: "2026-12-06" }, { c: 100, quoi: "Demain", cat: "divers", jour: "2026-12-15" }],
    }, now);
    expect(n).toBe(3);
    expect(toast.mock.calls.at(-1)![0]).toBe("Relevé noté : 1 charge payée, 1 facture payée et 1 dépense ajoutée");
    expect((await db.budget_postes.get("internet"))!.payes).toEqual({ "2026-11": "2026-11-28", "2026-12": "2026-12-02" });
    expect(await db.budget_apayer.get("f1")).toMatchObject({ paye: "2026-12-05", compte: "facture" });
    expect(await db.budget_depenses.toArray()).toMatchObject([{ c: 3200, quoi: "Pizzeria", cat: "plaisir", qui: "commun", jour: "2026-12-06" }]);
    await annuler();
    expect((await db.budget_postes.get("internet"))!.payes).toEqual({ "2026-11": "2026-11-28" });
    const f = await db.budget_apayer.get("f1");
    expect(f!.paye).toBe(false);
    expect(f!.compte).toBeUndefined();
    expect(await db.budget_depenses.count()).toBe(0);
    // Rien de choisi : rien d'écrit, pas de message.
    toast.mockClear();
    expect(await noterReleve({ compte: "commun", charges: [], factures: [], depenses: [] }, now)).toBe(0);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("comment chaque charge se paie", () => {
  const listes = [
    poste({ id: "Loyer", sorte: "foyer", compte: "commun" }, 180_000), poste({ id: "Salle", sorte: "perso", qui: "moi", canal: "lsv" }, 5_000),
    poste({ id: "Assurance", sorte: "foyer", compte: "facture", rythme: "an", canal: "ebill" }, 60_000), poste({ id: "Courses", sorte: "foyer", compte: "commun", cat: "courses" }, 80_000),
    poste({ id: "Salaire", sorte: "revenu", qui: "moi" }, 500_000), poste({ id: "Vide", sorte: "foyer", compte: "commun" }, 0),
  ];
  it("range les charges fixes par façon de payer : les prélèvements LSV d'abord, ce qui reste à noter à la fin", () => {
    expect(parCanal(listes, "2026-12").map((g) => [g.canal, g.postes.map((p) => p.id)])).toEqual([["lsv", ["Salle"]], ["ebill", ["Assurance"]], [null, ["Loyer"]]]);
  });
  it("laisse de côté une charge arrêtée", () => {
    expect(parCanal([{ ...listes[1], fin: "2026-12" }], "2026-12")).toEqual([]);
  });
  it("garde une façon de payer connue après la synchro, jette une inconnue, et ne change aucun total", () => {
    expect(nettoyerPoste(listes[2])?.canal).toBe("ebill");
    expect(nettoyerPoste({ ...listes[2], canal: "pigeon" })).not.toHaveProperty("canal");
    expect(bilan(listes, "2026-12")).toEqual(bilan(listes.map(({ canal: _c, ...p }) => p), "2026-12"));
  });
  it("se note et s'efface sur le poste, sans toucher aux montants", async () => {
    await db.budget_postes.put(listes[0]);
    await changerPoste("Loyer", { canal: "permanent" });
    expect(await db.budget_postes.get("Loyer")).toEqual({ ...listes[0], canal: "permanent" });
    await changerPoste("Loyer", { canal: undefined });
    expect((await db.budget_postes.get("Loyer"))?.canal).toBeUndefined();
  });
});
