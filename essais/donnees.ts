// Les données inventées de `npm run essai`, puis l'app. Une base à elle : l'adresse (port 4390) ne sert qu'aux essais.
// ?papier : un papier en retard à la Maison, donc une carte urgente et plus haute que les autres.
import { db } from "../src/data/db";
import { auJour } from "../src/lib/dates";

const j = (n: number) => auJour(n, new Date());
const tache = (id: string, titre: string, n: number, x = {}) => ({ id, titre, qui: "moi", jour: j(n), heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1, ...x });
const poste = (id: string, nom: string, qui: string, c: number) => ({ id, nom, sorte: "revenu", qui, rythme: "mois", valeurs: [{ des: "2026-01", c, quand: 1 }], cree: 1 });
const DONNEES: Record<string, object[]> = {
  reglages: Object.entries({ connexionProposee: true, depart: "beta1", guideVu: true, initialise: true, maisonBudgetRelie: true, noms: { moi: "Dany", elle: "Sarah" }, proprio: "moi", relierPlusTard: Date.now() }).map(([cle, valeur]) => ({ cle, valeur })),
  taches: [
    tache("d", "Dentiste", 9, { heure: "14:00", evt: true }), tache("a", "Lessive", 1), tache("a2", "Sortir le carton", 1, { heure: "19:00" }),
    tache("b", "Appeler la banque", 2), tache("c", "Rendre les livres", 3), tache("e", "Pneus de la moto", 4),
  ],
  cuisine_repas: [{ jour: j(0), plat: "Tortellini au four" }],
  cuisine_courses: ["Lait", "Œufs", "Bananes", "Pain"].map((nom, i) => ({ id: `k${i}`, nom, qte: "", rayon: "frais", par: "moi", fait: null, cree: i })),
  maison_corvees: [{ id: "m1", nom: "Passer l'aspirateur", piece: "Salon", tous: 7, taille: 2, qui: "moi", fait: Date.now() - 7 * 864e5, cree: 1 }],
  maison_papiers: location.search.includes("papier") ? [{ id: "p", titre: "Assurance de la moto et de la remorque à renouveler", dossier: "autre", emetteur: "", note: "", quoi: "faire", repete: "", echeance: j(-8), photos: [], cree: 1 }] : [],
  budget_postes: [poste("s1", "Salaire Dany", "moi", 500_000), poste("s2", "Salaire Sarah", "elle", 450_000)],
};

localStorage.setItem("echo-astuce-fois", "3");
await db.open();
await Promise.all(db.tables.map((t) => t.clear()));
for (const [table, lignes] of Object.entries(DONNEES)) await db.table(table).bulkPut(lignes);
await import("../src/main");
