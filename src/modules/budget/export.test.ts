import { describe, expect, it } from "vitest";
import { csvDepenses, csvPostes } from "./export";
import type { Depense, Poste } from "./donnees";

const noms = { moi: "Dany", elle: "Sarah" };
const dep = (x: Partial<Depense>): Depense => ({ id: "d", jour: "2026-12-02", c: 1250, quoi: "Pain", cat: "courses", qui: "commun", cree: 1, ...x });

describe("le budget en tableur", () => {
  it("écrit les dépenses dans l'ordre des jours, en francs, avec les noms et les catégories", () => {
    const csv = csvDepenses([dep({ id: "b", jour: "2026-12-05", c: 4000, quoi: "Cinéma", cat: "plaisir", qui: "elle", rembourse: "2026-12-10" }), dep({})], [], noms);
    expect(csv.split("\r\n")).toEqual([
      "Date;Quoi;Catégorie;Montant (CHF);Payé par;Rendu le",
      "2026-12-02;Pain;Courses;12.50;Compte commun;",
      "2026-12-05;Cinéma;Plaisir;40.00;Sarah;2026-12-10",
    ]);
  });

  it("protège les cellules : guillemets, point-virgule, retour à la ligne, et pas de formule", () => {
    const csv = csvDepenses([dep({ quoi: 'Pizza "maison"; bière\nsoir' }), dep({ id: "x", jour: "2026-12-03", quoi: "=SOMME(A1)" })], [{ id: "resto", nom: "Resto", cree: 2 }], noms);
    const l = csv.split("\r\n");
    expect(l[1]).toBe('2026-12-02;"Pizza ""maison""; bière\nsoir";Courses;12.50;Compte commun;');
    expect(l.length).toBe(3); // le retour à la ligne reste dans sa cellule : les lignes du tableur finissent par \r\n
    expect(csv).toContain("'=SOMME(A1)");
    expect(csvDepenses([dep({ quoi: "\t=LIEN()" })], [], noms)).toContain("'\t=LIEN()");
  });

  it("écrit chaque poste vivant avec ce qu'il pèse ce mois-ci, un douzième pour l'année", () => {
    const poste = (x: Partial<Poste>): Poste => ({ id: "p", nom: "Loyer", sorte: "foyer", rythme: "mois", valeurs: [{ des: "2026-11", c: 180000, quand: 1 }], cree: 1, ...x });
    const csv = csvPostes([
      poste({}),
      poste({ id: "a", nom: "Assurance moto", sorte: "perso", qui: "moi", rythme: "an", valeurs: [{ des: "2026-11", c: 60000, quand: 1 }] }),
      poste({ id: "f", nom: "Ancien abonnement", fin: "2026-12" }),
    ], "2026-12", noms);
    expect(csv.split("\r\n")).toEqual([
      "Poste;Genre;Pour;Rythme;Par mois, décembre 2026 (CHF)",
      "Loyer;Charge du foyer;Foyer;Chaque mois;1800.00",
      "Assurance moto;Charge perso;Dany;À l'année (un douzième);50.00",
    ]);
  });
});
