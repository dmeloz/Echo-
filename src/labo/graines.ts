import { db } from "../data/db";
import { DEPART } from "../lib/depart";
import { auJour, nouvelId } from "../lib/dates";
import type { Article, Habitude, Produit, Repas } from "../modules/cuisine/donnees";

// La maquette interne de la Cuisine (VITE_LABO=1) : une copie d'Echo, ouverte sur la Cuisine, avec des données d'essai.
// Sa base s'appelle « echo-labo » et elle n'a jamais de serveur : rien ne part au foyer.
// Les graines ne se posent qu'une fois ; « Remettre la maquette à zéro » dans le bandeau les repose.

const VERSION = 1;

export async function semer(force = false) {
  const deja = (await db.reglages.get("laboGraines"))?.valeur;
  if (deja === VERSION && !force) return;
  if (force) await Promise.all(db.tables.map((t) => t.clear()));
  const maintenant = Date.now();
  const jour = 86_400_000;
  await db.reglages.bulkPut([
    { cle: "noms", valeur: { moi: "Dany", elle: "Sarah" } },
    { cle: "proprio", valeur: "moi" },
    { cle: "guideVu", valeur: true },
    { cle: "connexionProposee", valeur: true },
    { cle: "astuceEcho", valeur: true },
    { cle: "departNettoye", valeur: true },
    { cle: "depart", valeur: DEPART },
    { cle: "cuisineGoutsVu", valeur: true },
    { cle: "laboGraines", valeur: VERSION },
  ]);
  const article = (nom: string, qte: string, rayon: Article["rayon"], par: Article["par"] = "moi", fait: number | null = null): Article =>
    ({ id: nouvelId(), nom, qte, rayon, par, fait, cree: maintenant });
  await db.cuisine_courses.bulkPut([
    article("Bananes", "6", "fruits"), article("Tomates", "500 g", "fruits", "elle"), article("Courgettes", "2", "fruits"),
    article("Pain", "1", "boulangerie"), article("Yaourts nature", "8", "frais", "elle"), article("Lait", "6 x 1 l", "frais", "echo"),
    article("Poulet", "600 g", "boucherie"), article("Riz basmati", "1 kg", "epicerie"), article("Papier toilette", "1 paquet", "hygiene", "echo"),
    article("Œufs", "12", "frais", "moi", maintenant - 3_600_000),
  ]);
  const habitude = (nom: string, qte: string, rayon: Habitude["rayon"], fois: number): Habitude =>
    ({ cle: nom.toLowerCase(), nom, qte, rayon, achats: Array.from({ length: fois }, (_, i) => maintenant - (i + 1) * 7 * jour), refus: 0 });
  await db.cuisine_habitudes.bulkPut([habitude("Lait", "6 x 1 l", "frais", 4), habitude("Œufs", "12", "frais", 3), habitude("Papier toilette", "1 paquet", "hygiene", 3)]);
  const produit = (nom: string, lieu: Produit["lieu"], extra: Partial<Produit> = {}): Produit => ({ id: nouvelId(), nom, lieu, cree: maintenant, ...extra });
  await db.cuisine_stock.bulkPut([
    produit("Lait", "frigo", { nb: 6, qte: "1 l", suivi: true }), produit("Œufs", "frigo", { nb: 4, suivi: true }),
    produit("Jambon de dinde", "frigo", { avant: auJour(1) }), produit("Crème", "frigo", { reste: "moitie", avant: auJour(3) }),
    produit("Fromage râpé", "frigo", { avant: auJour(6) }), produit("Épinards", "congelateur"), produit("Chili con carne", "congelateur", { repas: auJour(3) }),
    produit("Pâtes", "placard", { suivi: true }), produit("Riz", "placard", { reste: "peu", suivi: true }), produit("Café", "placard", { suivi: true }),
    produit("Liquide vaisselle", "maison", { reste: "peu" }),
  ]);
  const repas: Repas[] = [
    { jour: auJour(0), plat: "Poulet curry et riz", ingredients: [{ nom: "Poulet", qte: "600 g" }, { nom: "Riz basmati", qte: "300 g" }] },
    { jour: auJour(1), plat: "Pâtes aux courgettes", ingredients: [{ nom: "Pâtes", qte: "400 g" }, { nom: "Courgettes", qte: "2" }] },
    { jour: auJour(3), plat: "Chili con carne", congele: true },
  ];
  await db.cuisine_repas.bulkPut(repas);
}
