import { auJour } from "../lib/dates";

// Dans la maquette, il n'y a pas de serveur : ces réponses remplacent celles de l'IA, au même format brut,
// pour pouvoir essayer tous les chemins (ticket, semaine, batch, recette). La photo choisie n'est ni lue ni envoyée.
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fauxTicket(courses: string[]) {
  await attendre(1200);
  const course = (nom: string) => courses.find((c) => c.toLowerCase() === nom.toLowerCase()) ?? "";
  // Des noms comme sur un vrai ticket suisse, dont un à standardiser (« Boisson lactée UHT » = du lait) et un prix peu sûr.
  return {
    lisible: true, magasin: "Migros", date: auJour(0), total: 40.1, monnaie: "CHF", remarque: "",
    lignes: [
      { nom: "Bananes", qte: "1.2 kg", prix: 2.9, lieu: "placard", jours: 0, course: course("Bananes"), sur: true },
      { nom: "Œufs", qte: "12", prix: 5.4, lieu: "frigo", jours: 21, course: course("Œufs"), sur: true },
      { nom: "Boisson lactée UHT", qte: "6 x 1 l", prix: 8.7, lieu: "placard", jours: 0, course: course("Lait"), sur: true },
      { nom: "Blanc de poulet", qte: "600 g", prix: 13.5, lieu: "frigo", jours: 3, course: course("Poulet"), sur: true },
      { nom: "Tomates", qte: "500 g", prix: 3.2, lieu: "frigo", jours: 6, course: course("Tomates"), sur: true },
      { nom: "Yaourts nature", qte: "8", prix: 4.6, lieu: "frigo", jours: 14, course: course("Yaourts nature"), sur: false },
      { nom: "Pain", qte: "1", prix: 1.8, lieu: "placard", jours: 0, course: course("Pain"), sur: true },
    ],
  };
}

const PLATS = [
  { plat: "Omelette aux tomates", ingredients: [{ nom: "Œufs", qte: "4" }, { nom: "Tomates", qte: "300 g" }] },
  { plat: "Saumon et riz", ingredients: [{ nom: "Saumon", qte: "300 g" }, { nom: "Riz", qte: "200 g" }] },
  { plat: "Soupe de lentilles", ingredients: [{ nom: "Lentilles corail", qte: "250 g" }, { nom: "Carottes", qte: "4" }] },
  { plat: "Gratin de courgettes", ingredients: [{ nom: "Courgettes", qte: "3" }, { nom: "Crème", qte: "20 cl" }] },
  { plat: "Wok de poulet", ingredients: [{ nom: "Poulet", qte: "400 g" }, { nom: "Brocoli", qte: "1" }] },
  { plat: "Pâtes aux épinards", ingredients: [{ nom: "Pâtes", qte: "300 g" }, { nom: "Épinards", qte: "300 g" }] },
  { plat: "Couscous de légumes", ingredients: [{ nom: "Semoule", qte: "250 g" }, { nom: "Pois chiches", qte: "1 boîte" }] },
];

export async function fauxCuisine(corps: unknown) {
  await attendre(900);
  const c = corps as { mode?: string; jours?: Array<{ jour: string }>; eviter?: string[]; gardes?: Array<{ plat: string }>; repas?: Array<{ plat: string }> };
  if (c.mode === "batch") {
    const etapes = [{ texte: "Laver et couper tous les légumes", minutes: 20 }, ...(c.repas ?? []).map((r) => ({ texte: `Cuire : ${r.plat}`, minutes: 25 })), { texte: "Mettre en boîtes et étiqueter", minutes: 15 }];
    return { etapes, duree: etapes.reduce((s, e) => s + e.minutes, 0), astuce: "Commence par ce qui cuit le plus longtemps." };
  }
  if (c.mode === "recette") return { plat: "Curry de pois chiches", portions: 2, ingredients: [{ nom: "Pois chiches", qte: "1 boîte" }, { nom: "Lait de coco", qte: "20 cl" }], etapes: ["Faire revenir un oignon avec le curry.", "Ajouter les pois chiches et le lait de coco.", "Laisser mijoter 15 minutes."] };
  const pris = new Set([...(c.eviter ?? []), ...(c.gardes ?? []).map((g) => g.plat)]);
  const libres = PLATS.filter((p) => !pris.has(p.plat));
  const choix = libres.length ? libres : PLATS;
  return { repas: (c.jours ?? []).map((j, i) => ({ jour: j.jour, ...choix[i % choix.length] })), reponse: "" };
}
