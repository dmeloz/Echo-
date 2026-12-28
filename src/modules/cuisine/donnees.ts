import { nouvelId, sansAccents } from "../../lib/dates";
import type { Personne } from "../../lib/types";

// Les données du module Cuisine et tout ce qui se calcule sans toucher à la base :
// lire une phrase (« 2 citrons, du lait »), deviner le rayon, repérer les achats habituels.

export type Rayon = "fruits" | "boulangerie" | "frais" | "boucherie" | "epicerie" | "surgeles" | "boissons" | "maison" | "hygiene" | "autre";
// L'ordre des rayons = l'ordre du carrousel et du mode « Au magasin ».
export const RAYONS: Array<{ id: Rayon; nom: string }> = [
  { id: "fruits", nom: "Fruits et légumes" },
  { id: "boulangerie", nom: "Boulangerie" },
  { id: "frais", nom: "Frais" },
  { id: "boucherie", nom: "Boucherie et poisson" },
  { id: "epicerie", nom: "Épicerie" },
  { id: "surgeles", nom: "Surgelés" },
  { id: "boissons", nom: "Boissons" },
  { id: "maison", nom: "Maison" },
  { id: "hygiene", nom: "Hygiène" },
  { id: "autre", nom: "Autre" },
];
export const nomRayon = (r: Rayon) => RAYONS.find((x) => x.id === r)?.nom ?? "Autre";
const estRayon = (x: unknown): x is Rayon => RAYONS.some((r) => r.id === x);

export type Auteur = Personne | "echo"; // « echo » = un achat habituel remis tout seul
// pour = les jours des repas pour lesquels Echo a mis cet article (il repart avec eux si le repas change).
export interface Article { id: string; nom: string; qte: string; rayon: Rayon; par: Auteur; fait: number | null; faitPar?: Personne; cree: number; pour?: string[] }
// Ce qu'Echo retient d'un produit : son rayon, et quand on l'a acheté (pour le remettre tout seul).
// ou : dans quel magasin on l'achète, d'après les tickets (le nom de l'enseigne, et combien de fois).
// base : un basique du foyer (coché dans « Vos basiques ») : il compte comme habituel dès le premier achat, sans attendre trois achats.
export interface Habitude { cle: string; nom: string; qte: string; rayon: Rayon; achats: number[]; refus: number; pause?: number; ou?: Record<string, number>; base?: boolean; format?: string }
// format : comment ce produit s'achète d'habitude (« 6 x 1 L », « 10 », « 1 kg »), dit une fois après un ticket qui ne l'écrit pas.
// Le repas du soir d'un jour. Quand Echo le propose : ses ingrédients, s'il vient du congélateur, la gamelle du midi.
// propose = pas encore validé (la barre « Proposition d'Echo »).
export interface Repas { jour: string; plat: string; ingredients?: Lu[]; duStock?: string[]; congele?: boolean; gamelle?: string; propose?: boolean }
export type Lieu = "frigo" | "congelateur" | "placard" | "maison";
export const LIEUX: Array<{ id: Lieu; nom: string }> = [
  { id: "frigo", nom: "Frigo" }, { id: "congelateur", nom: "Congélateur" }, { id: "placard", nom: "Placard" }, { id: "maison", nom: "Ménage et hygiène" }, // pas « Maison » : c'est aussi un module
];
// reste : ce qu'il reste du produit. Absent = plein ; « peu » = presque fini (il est alors remis aux courses).
export type Reste = "moitie" | "peu";
export const RESTES: Array<{ id: Reste | "plein"; nom: string }> = [{ id: "plein", nom: "Plein" }, { id: "moitie", nom: "À moitié" }, { id: "peu", nom: "Presque fini" }];
// repas : pour une boîte du batch, le jour où elle sera mangée.
// nb : le nombre d'unités qu'il reste, quand le produit se compte (6 briques de crème). qte : la taille d'une unité (« 25 cl »).
// suivi : « toujours à la maison » (V2, CU5), une courte liste qu'on suit en paquets ; fini, il reste dans la liste, vide (à racheter).
export interface Produit { id: string; nom: string; lieu: Lieu; avant?: string; reste?: Reste; nb?: number; qte?: string; repas?: string; suivi?: true; vide?: true; cree: number }
// Ce qu'on propose de suivre quand la liste est vide : des paquets du quotidien, pas des grammes.
export const SUIVIS_PROPOSES: Array<{ nom: string; lieu: Lieu }> = [
  { nom: "Café", lieu: "placard" }, { nom: "Lait", lieu: "frigo" }, { nom: "Œufs", lieu: "frigo" }, { nom: "Pâtes", lieu: "placard" },
  { nom: "Riz", lieu: "placard" }, { nom: "Papier toilette", lieu: "maison" },
];

// « 6 x 25 cl » = 6 unités de 25 cl ; « 6 » = 6 unités ; « 500 g » = une quantité, pas un nombre. Une seule unité ne se compte pas.
export function lireQuantite(texte: string): { nb?: number; qte?: string } {
  const t = texte.replace(/\s+/g, " ").trim().slice(0, 20);
  const m = /^(\d{1,2})(?:\s*[x×*]\s*(.+))?$/i.exec(t);
  if (!m) return t ? { qte: t } : {};
  const n = Number(m[1]);
  return { ...(n >= 2 ? { nb: n } : {}), ...(m[2] ? { qte: m[2].trim() } : {}) };
}
export type Rechauffe = "" | "oui" | "non" | "pas";
export interface Gouts { qui: Personne; aime: string[]; evite: string; rechauffe: Rechauffe; maj: number }

/* ---------- Lire ce qu'on écrit ---------- */

// La clé d'un produit : sans accents, au singulier, pour reconnaître « Citrons » et « citron ».
export const cleDe = (nom: string) =>
  sansAccents(nom.replace(/œ/gi, "oe")).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean)
    .map((m) => (m.length > 3 ? m.replace(/(s|x)$/, "") : m)).join(" ");

const UNITES = "kg|g|gr|l|cl|ml|litres?|bouteilles?|bo[iî]tes?|paquets?|bottes?|pots?|sachets?|tranches?|briques?|packs?|barquettes?|filets?|douzaines?";
const QTE = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(?:(${UNITES})\\b\\.?)?\\s*(?:de\\s+|d['’]\\s*)?(.+)$`, "i");
const QTE_FIN = new RegExp(`^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s*(${UNITES})?$`, "i");
const ARTICLE = /^(?:(?:un peu de|de la|du|des|de|les|le|la)\s+|(?:un peu d|de l|d|l)['’]\s*)/i;
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface Lu { nom: string; qte: string }
// « 2 citrons, du lait et 500 g de bœuf haché » → trois articles avec leur quantité.
export function lireArticles(texte: string): Lu[] {
  // « 1,5 kg » : la virgule d'un nombre ne sépare pas deux articles.
  return texte.replace(/(\d),(\d)/g, "$1.$2").split(/[,;\n]+|\s+et\s+|\s+puis\s+/i).map((brut) => {
    let s = brut.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "").replace(/^une?\s+/i, "1 ");
    let qte = "";
    const dire = (n: string, u?: string) => (u ? `${n.replace(".", ",")} ${u.toLowerCase()}` : n.replace(".", ","));
    const m = s.match(QTE), fin = m ? null : s.match(QTE_FIN); // « 2 l de lait » ou « lait 2 l »
    if (m) { qte = dire(m[1], m[2]); s = m[3]; }
    else if (fin) { qte = dire(fin[2], fin[3]); s = fin[1]; }
    s = s.replace(ARTICLE, "").trim().replace(/(\d)\.(\d)/g, "$1,$2");
    return { nom: majuscule(s).slice(0, 60), qte };
  }).filter((a) => cleDe(a.nom).length > 1);
}

// « plus de lait », « ajoute des œufs aux courses », « courses : lait, œufs » : ce qui, dans la barre d'Echo, va à la liste.
// Prudent exprès : « Penser aux courses » ou « plus de 30 min de sport » restent des tâches. Sans mot clair
// (« il n'y a plus de… », « ajoute… aux courses », « courses : … »), il faut que chaque article soit un produit connu.
export function lireDemande(texte: string): Lu[] | null {
  const t = texte.trim();
  const sur = t.match(/^(?:il n['’]y a |y a |on n['’]a |je n['’]ai )plus\s+(?:de\s+|d['’]\s*|du\s+|des\s+)(.+)$/i)
    ?? t.match(/^(?:liste de courses|courses)\s*[:,]\s*(.+)$/i)
    ?? t.match(/^(?:ajoute[rz]?|mets?|mettre|note[rz]?|rajoute[rz]?)\s+(.+?)\s+(?:aux|dans les|sur la liste des?|[àa] la liste des?) courses$/i);
  const peutEtre = sur ? null : t.match(/^plus\s+(?:de\s+|d['’]\s*|du\s+|des\s+)(.+)$/i) ?? t.match(/^(.+?)\s+(?:aux|dans les|sur la liste des?|[àa] la liste des?) courses$/i);
  const m = sur ?? peutEtre;
  if (!m) return null;
  const lus = lireArticles(m[1]);
  if (!lus.length || (peutEtre && lus.some((l) => devinerRayon(l.nom) === "autre"))) return null;
  return lus;
}

/* ---------- Deviner le rayon ---------- */

const MOTS: Record<Exclude<Rayon, "autre">, string> = {
  fruits: "pomme poire banane orange citron clementine mandarine fraise framboise raisin melon pasteque peche abricot prune kiwi mangue ananas avocat tomate carotte oignon ail echalote pomme de terre patate courgette aubergine poivron concombre salade laitue epinard brocoli chou chou-fleur poireau celeri navet radis betterave champignon haricot vert courge potiron butternut fenouil gingembre coriandre persil basilic menthe ciboulette thym herbe fruit legume citron vert piment mais endive roquette mache asperge petit poi haricot",
  boulangerie: "pain baguette croissant brioche pain de mie viennoiserie tresse toast wrap tortilla pita",
  frais: "lait oeuf yaourt yogourt beurre creme fromage gruyere emmental mozzarella parmesan feta chevre comte raclette ricotta mascarpone skyr fromage blanc pate feuilletee pate brisee pate a pizza tofu houmous margarine creme fraiche serac",
  boucherie: "poulet boeuf veau agneau dinde canard steak viande hache escalope blanc de poulet cuisse filet saumon cabillaud thon frais poisson crevette merguez bresaola viande sechee volaille pave gigot entrecote emince",
  epicerie: "pate riz semoule quinoa lentille pois chiche farine sucre sel poivre huile vinaigre moutarde mayonnaise ketchup sauce conserve thon sardine cereale muesli flocon avoine confiture miel chocolat biscuit gateau chips cafe the tisane epice curry cumin paprika cannelle bouillon concentre coulis passata lait de coco noix amande noisette raisin sec levure maizena chapelure cornichon olive soupe nouille boulgour haricot rouge haricot blanc pois casse couscous sirop d erable nutella pate a tartiner compote puree sauce soja sauce tomate",
  surgeles: "surgele glace sorbet frite pizza pizza surgelee poisson pane epinard surgele petit pois surgele",
  boissons: "eau jus soda coca limonade sirop biere vin cidre the glace boisson lait d amande lait d avoine eau gazeuse",
  maison: "papier lessive liquide vaisselle eponge sac poubelle essuie-tout papier toilette papier alu aluminium film alimentaire papier cuisson nettoyant javel adoucissant pastille lave-vaisselle ampoule pile bougie allumette serpilliere sopalin mouchoir",
  hygiene: "shampoing shampooing savon gel douche dentifrice brosse a dent deodorant rasoir coton creme solaire creme hydratante serviette tampon pansement apres-shampoing mousse a raser coton-tige",
};
// Les expressions de plusieurs mots passent avant les mots seuls (« lait de coco » avant « lait »).
const TABLE = (() => {
  const multi: Array<[string, Rayon]> = [], seuls = new Map<string, Rayon>();
  const expressions = ["pomme de terre", "haricot vert", "citron vert", "petit poi", "pain de mie", "fromage blanc", "pate feuilletee", "pate brisee", "pate a pizza", "creme fraiche", "blanc de poulet", "viande sechee", "thon frais", "pois chiche", "lait de coco", "raisin sec", "haricot rouge", "haricot blanc", "pois casse", "sirop d erable", "pate a tartiner", "sauce soja", "sauce tomate", "pizza surgelee", "poisson pane", "epinard surgele", "petit pois surgele", "the glace", "lait d amande", "lait d avoine", "eau gazeuse", "liquide vaisselle", "sac poubelle", "papier toilette", "papier alu", "film alimentaire", "papier cuisson", "brosse a dent", "gel douche", "creme solaire", "creme hydratante", "mousse a raser"];
  for (const [rayon, mots] of Object.entries(MOTS) as Array<[Rayon, string]>) {
    let reste = " " + mots + " ";
    for (const e of expressions) if (reste.includes(" " + e + " ")) { multi.push([cleDe(e), rayon]); reste = reste.replace(" " + e + " ", " "); }
    for (const m of reste.split(" ").filter(Boolean)) {
      const k = cleDe(m); // « essuie-tout » devient deux mots : c'est une expression
      if (k.includes(" ")) multi.push([k, rayon]); else if (!seuls.has(k)) seuls.set(k, rayon);
    }
  }
  multi.sort((a, b) => b[0].length - a[0].length);
  return { multi, seuls };
})();

// Le rayon d'un produit : d'abord ce qu'on a déjà rangé à la main, sinon les mots connus, sinon « Autre ».
export function devinerRayon(nom: string, habitudes: Habitude[] = []): Rayon {
  const cle = cleDe(nom);
  const connu = habitudes.find((h) => h.cle === cle);
  if (connu) return connu.rayon;
  const bord = ` ${cle} `;
  for (const [e, r] of TABLE.multi) if (bord.includes(` ${e} `)) return r;
  for (const mot of cle.split(" ")) { const r = TABLE.seuls.get(mot); if (r) return r; }
  return "autre";
}

/* ---------- Les achats habituels ---------- */

const JOUR = 86_400_000;
// Le rythme d'un produit : l'écart du milieu entre ses achats (il en faut au moins trois, espacés d'au moins deux jours).
export function rythme(achats: number[]): number | null {
  if (achats.length < 3) return null;
  const tri = [...achats].sort((a, b) => a - b);
  const ecarts = tri.slice(1).map((t, i) => t - tri[i]).sort((a, b) => a - b);
  const m = ecarts[Math.floor(ecarts.length / 2)];
  return m >= 2 * JOUR ? m : null;
}

// Le rythme d'une habitude : celui de ses achats, sinon une semaine pour un basique (en attendant de connaître le vrai).
export const rythmeDe = (h: Habitude): number | null => rythme(h.achats) ?? (h.base && h.achats.length ? 7 * JOUR : null);

// Les basiques proposés quand la liste est vide (le foyer peut changer cette liste : réglage « cuisineBasiques »).
export const BASIQUES = ["Lait", "Pain", "Œufs", "Beurre", "Café", "Pâtes", "Riz", "Fromage", "Yaourts", "Bananes", "Tomates", "Oignons", "Papier toilette", "Liquide vaisselle"];
export const MAX_BASIQUES = 30;
// La liste des basiques, propre : des noms courts, sans doublon (« oeufs » et « Œufs » sont le même).
export function nettoyerBasiques(x: unknown): string[] {
  if (!Array.isArray(x)) return BASIQUES;
  const vus = new Set<string>(), liste: string[] = [];
  for (const v of x) {
    const nom = typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 40) : "", cle = cleDe(nom);
    if (!cle || vus.has(cle)) continue;
    vus.add(cle); liste.push(nom.charAt(0).toUpperCase() + nom.slice(1));
    if (liste.length >= MAX_BASIQUES) break;
  }
  return liste;
}
// Un basique devient une habitude : Echo le remettra tout seul une semaine après l'achat, puis à son vrai rythme.
export function versBasique(h: Habitude | undefined, a: Pick<Article, "nom" | "qte" | "rayon">): Habitude {
  if (!h) return { cle: cleDe(a.nom), nom: a.nom, qte: a.qte, rayon: a.rayon, achats: [], refus: 0, base: true };
  const { pause: _oubliee, ...reste } = h; // choisi de nouveau : les anciens refus ne comptent plus
  return { ...reste, refus: 0, base: true };
}

// Ce qu'Echo remet tout seul dans la liste : un produit acheté régulièrement, dont c'est bientôt le moment.
// L'id dépend du dernier achat : deux téléphones qui font le calcul en même temps créent la même ligne, pas deux.
export function habituelsDus(habitudes: Habitude[], courses: Article[], now: number): Article[] {
  const presents = new Set(courses.map((a) => cleDe(a.nom)));
  const dus: Article[] = [];
  for (const h of habitudes) {
    const r = rythmeDe(h);
    if (!r || h.refus >= 3 || presents.has(h.cle) || (h.pause && h.pause > now)) continue;
    const dernier = Math.max(...h.achats);
    if (now - dernier < r * 0.9) continue;
    dus.push({ id: `h-${h.cle.replace(/ /g, "-")}-${dernier}`, nom: h.nom, qte: h.qte, rayon: h.rayon, par: "echo", fait: null, cree: now });
  }
  return dus;
}

// Après un achat : Echo s'en souvient (les huit derniers suffisent).
export function apresAchat(h: Habitude | undefined, a: Article): Habitude {
  const achats = [...new Set([...(h?.achats ?? []), a.fait ?? Date.now()])].sort((x, y) => x - y).slice(-8);
  return { cle: cleDe(a.nom), nom: a.nom, qte: a.qte, rayon: a.rayon, achats, refus: 0, ...(h?.ou ? { ou: h.ou } : {}), ...(h?.base ? { base: true } : {}), ...(h?.format ? { format: h.format } : {}) };
}
// On retire un produit qu'Echo avait remis : il attend un tour de plus, et arrête au troisième refus.
export function apresRefus(h: Habitude, now: number): Habitude {
  const refus = h.refus + 1;
  return { ...h, refus, pause: now + (rythmeDe(h) ?? 7 * JOUR) * refus };
}

/* ---------- La semaine de repas ---------- */

// Ce dont le foyer a besoin un jour donné : combien de portions le soir (une de moins par personne qui travaille le soir),
// et si quelqu'un emporte une gamelle le midi (la personne aux horaires fixes, les jours où elle travaille).
export interface Besoin { jour: string; soir: number; absents: Personne[]; gamelle: Personne | null }
export interface Travail { qui: Personne; jour: string; plages: Array<[string, string]>; fixe: boolean }
export function besoins(jours: string[], travail: Travail[]): Besoin[] {
  return jours.map((jour) => {
    const duJour = travail.filter((t) => t.jour === jour);
    const absents = duJour.filter((t) => t.plages.some(([, fin]) => fin >= "20:00")).map((t) => t.qui);
    const gamelle = duJour.find((t) => t.fixe && t.plages.some(([debut, fin]) => debut <= "12:00" && fin >= "13:00"))?.qui ?? null;
    return { jour, soir: Math.max(0, 2 - new Set(absents).size), absents: [...new Set(absents)], gamelle };
  });
}

// Les unités qui se convertissent entre elles : les poids (en grammes) et les volumes (en millilitres).
// Les cuillères comptent comme un volume (15 et 5 ml), seulement face à un vrai volume.
const POIDS: Record<string, number> = { g: 1, gr: 1, kg: 1000 };
const VOLUMES: Record<string, number> = { ml: 1, cl: 10, dl: 100, l: 1000 };
const CUILLERES: Record<string, number> = { "c. à s.": 15, "c.à.s.": 15, "c à s": 15, cs: 15, "cuillère à soupe": 15, "cuillères à soupe": 15, "c. à c.": 5, "c.à.c.": 5, "c à c": 5, cc: 5, "cuillère à café": 5, "cuillères à café": 5 };
const ecrireNombre = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
// Deux quantités du même produit : on additionne quand l'unité est la même (« 300 g » + « 200 g ») ou de la même famille
// (« 1,5 kg » + « 500 g » = « 2 kg », « 2 dl » + « 30 cl » = « 5 dl », « 2 c. à s. » + « 50 ml » = « 80 ml ») : la plus grande
// des deux unités écrites est gardée. Un poids et un volume ne s'additionnent pas : on les écrit côte à côte.
export function additionner(a: string, b: string): string {
  if (!a || !b) return a || b;
  const lire = (q: string) => q.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  const x = lire(a), y = lire(b);
  if (x && y) {
    const n = (m: RegExpMatchArray) => Number(m[1].replace(",", ".")), u = (m: RegExpMatchArray) => m[2].trim().toLowerCase();
    if (u(x) === u(y)) return `${ecrireNombre(n(x) + n(y))}${x[2] ? ` ${x[2]}` : ""}`;
    for (const famille of [POIDS, VOLUMES]) {
      const avecCuilleres = famille === VOLUMES ? { ...VOLUMES, ...CUILLERES } : famille;
      const fx = avecCuilleres[u(x)], fy = avecCuilleres[u(y)];
      // Au moins une vraie unité de la famille.
      const unite = [u(x), u(y)].filter((k) => k in famille).sort((k, l) => famille[l] - famille[k])[0];
      if (fx && fy && unite) return `${ecrireNombre((n(x) * fx + n(y) * fy) / famille[unite])} ${unite}`;
    }
    const cx = CUILLERES[u(x)], cy = CUILLERES[u(y)];
    // Deux fois la même cuillère, écrite autrement (« c. à s. » et « cs ») : on reste dans cette cuillère, en abrégé.
    if (cx && cy && cx === cy) return `${ecrireNombre(n(x) + n(y))} ${cx === 15 ? "c. à s." : "c. à c."}`;
    // Une cuillère à soupe et une cuillère à café : tout en cuillères à café (une à soupe en vaut trois).
    if (cx && cy) return `${ecrireNombre((n(x) * cx + n(y) * cy) / 5)} c. à c.`;
  }
  return `${a} + ${b}`.slice(0, 20);
}

// Ce qu'il faut acheter pour des repas : leurs ingrédients, sans ce qui est déjà au stock. Un produit commun à plusieurs
// repas n'apparaît qu'une fois, avec les quantités ajoutées et les jours concernés.
export interface Achat extends Lu { jours: string[] }
export function manquants(repas: Repas[], stock: Produit[]): Achat[] {
  const auStock = new Set(stock.map((p) => cleDe(p.nom)));
  const vus = new Map<string, Achat>();
  for (const r of repas) for (const i of r.ingredients ?? []) {
    const cle = cleDe(i.nom), deja = vus.get(cle);
    if (!cle || auStock.has(cle)) continue;
    if (deja) { deja.qte = additionner(deja.qte, i.qte); if (!deja.jours.includes(r.jour)) deja.jours.push(r.jour); }
    else vus.set(cle, { nom: i.nom.charAt(0).toUpperCase() + i.nom.slice(1), qte: i.qte, jours: [r.jour] });
  }
  return [...vus.values()];
}

// La feuille « À acheter » de la semaine (V2, CU10) : tous les ingrédients, une fois chacun (quantités additionnées).
// Ce qui est au stock (pas presque fini) ou déjà dans la liste part décoché, avec la raison ; le reste est coché d'avance.
export interface AAcheter extends Achat { cle: string; enStock: boolean; dansListe: boolean }
export function aAcheter(repas: Repas[], stock: Produit[], courses: Article[]): AAcheter[] {
  const auStock = new Set(stock.filter((p) => p.reste !== "peu").map((p) => cleDe(p.nom)));
  const listes = new Set(courses.filter((a) => !a.fait).map((a) => cleDe(a.nom)));
  return manquants(repas, []).map((m) => { const cle = cleDe(m.nom); return { ...m, cle, enStock: auStock.has(cle), dansListe: listes.has(cle) }; });
}

// Les ingrédients de ces repas qu'on a déjà au stock, une fois chacun : ils ne partent pas aux courses, et on le dit (V2, CU2).
export function dejaAuStock(repas: Repas[], stock: Produit[]): string[] {
  const auStock = new Set(stock.map((p) => cleDe(p.nom)));
  const vus = new Map<string, string>();
  for (const r of repas) for (const i of r.ingredients ?? []) {
    const cle = cleDe(i.nom);
    if (cle && auStock.has(cle) && !vus.has(cle)) vus.set(cle, i.nom.toLowerCase());
  }
  return [...vus.values()];
}
// « Déjà au stock, pas ajouté : riz, oignon et 2 autres. » (vide s'il n'y en a pas)
export function phraseStock(noms: string[]): string {
  if (!noms.length) return "";
  const montres = noms.slice(0, 3), reste = noms.length - montres.length;
  return ` Déjà au stock, pas ajouté${noms.length > 1 ? "s" : ""} : ${montres.join(", ")}${reste ? ` et ${reste} autre${reste > 1 ? "s" : ""}` : ""}.`;
}

/* ---------- Regrouper pour l'écran ---------- */

export interface Groupe { rayon: Rayon; nom: string; articles: Article[]; reste: number }
export function parRayon(courses: Article[]): Groupe[] {
  return RAYONS.map(({ id, nom }) => {
    const articles = courses.filter((a) => a.rayon === id).sort((a, b) => Number(!!a.fait) - Number(!!b.fait) || a.cree - b.cree);
    return { rayon: id, nom, articles, reste: articles.filter((a) => !a.fait).length };
  }).filter((g) => g.articles.length);
}

export const nouvelArticle = (lu: Lu, par: Auteur, habitudes: Habitude[], i = 0): Article =>
  ({ id: nouvelId() + i, nom: lu.nom, qte: lu.qte, rayon: devinerRayon(lu.nom, habitudes), par, fait: null, cree: Date.now() + i });

/* ---------- Nettoyer ce qui arrive de l'autre téléphone ---------- */

const obj = (x: unknown) => (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
const txt = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
const nb = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const personne = (x: unknown): x is Personne => x === "moi" || x === "elle";
const JOUR_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function nettoyerArticle(x: unknown): Article | null {
  const o = obj(x), id = txt(o.id, 80), nom = txt(o.nom, 60).trim();
  if (!id || !nom) return null;
  return { id, nom, qte: txt(o.qte, 20), rayon: estRayon(o.rayon) ? o.rayon : "autre", par: personne(o.par) ? o.par : o.par === "echo" ? "echo" : "moi",
    fait: nb(o.fait), ...(personne(o.faitPar) ? { faitPar: o.faitPar } : {}), cree: nb(o.cree) ?? Date.now(),
    ...(Array.isArray(o.pour) && o.pour.length ? { pour: o.pour.filter((j): j is string => typeof j === "string" && JOUR_ISO.test(j)).slice(0, 7) } : {}) };
}
export function nettoyerHabitude(x: unknown): Habitude | null {
  const o = obj(x), cle = txt(o.cle, 80), nom = txt(o.nom, 60).trim();
  if (!cle || !nom) return null;
  const achats = (Array.isArray(o.achats) ? o.achats : []).filter((n): n is number => nb(n) !== null).slice(-8);
  const pause = nb(o.pause);
  const ou = Object.fromEntries(Object.entries(obj(o.ou)).slice(0, 6).flatMap(([m, n]): Array<[string, number]> => {
    const nom = nomMagasin(m), fois = nb(n);
    return nom && fois !== null && fois >= 1 ? [[nom, Math.min(999, Math.round(fois))]] : [];
  }));
  return { cle, nom, qte: txt(o.qte, 20), rayon: estRayon(o.rayon) ? o.rayon : "autre", achats, refus: Math.max(0, Math.min(9, nb(o.refus) ?? 0)), ...(pause ? { pause } : {}), ...(Object.keys(ou).length ? { ou } : {}), ...(o.base === true ? { base: true } : {}), ...(txt(o.format, 20).trim() ? { format: txt(o.format, 20).trim() } : {}) };
}
export function nettoyerRepas(x: unknown): Repas | null {
  const o = obj(x), jour = txt(o.jour, 10), plat = txt(o.plat, 80).trim(), gamelle = txt(o.gamelle, 80).trim();
  if (!JOUR_ISO.test(jour) || !plat) return null;
  const ingredients = (Array.isArray(o.ingredients) ? o.ingredients : []).slice(0, 20)
    .map((i) => ({ nom: txt(obj(i).nom, 60).trim(), qte: txt(obj(i).qte, 20).trim() })).filter((i) => i.nom);
  const duStock = (Array.isArray(o.duStock) ? o.duStock : []).slice(0, 12).map((n) => txt(n, 60).trim()).filter(Boolean);
  return { jour, plat, ...(ingredients.length ? { ingredients } : {}), ...(duStock.length ? { duStock } : {}), ...(o.congele === true ? { congele: true } : {}), ...(gamelle ? { gamelle } : {}), ...(o.propose === true ? { propose: true } : {}) };
}
export function nettoyerProduit(x: unknown): Produit | null {
  const o = obj(x), id = txt(o.id, 80), nom = txt(o.nom, 60).trim(), avant = txt(o.avant, 10);
  if (!id || !nom || !LIEUX.some((l) => l.id === o.lieu)) return null;
  const reste = (["moitie", "peu"] as const).find((r) => r === o.reste);
  const n = nb(o.nb), qte = txt(o.qte, 20).trim(), repas = txt(o.repas, 10);
  return { id, nom, lieu: o.lieu as Lieu, ...(JOUR_ISO.test(avant) ? { avant } : {}), ...(reste ? { reste } : {}),
    ...(n !== null && Number.isInteger(n) && n >= 1 && n <= 99 ? { nb: n } : {}), ...(qte ? { qte } : {}), ...(JOUR_ISO.test(repas) ? { repas } : {}),
    ...(o.suivi === true && !JOUR_ISO.test(repas) ? { suivi: true as const } : {}), ...(o.suivi === true && o.vide === true && !JOUR_ISO.test(repas) ? { vide: true as const } : {}), cree: nb(o.cree) ?? Date.now() };
}
export function nettoyerGouts(x: unknown): Gouts | null {
  const o = obj(x);
  if (!personne(o.qui)) return null;
  const aime = (Array.isArray(o.aime) ? o.aime : []).filter((s): s is string => typeof s === "string").slice(0, 30).map((s) => s.slice(0, 30));
  const rechauffe = (["oui", "non", "pas"] as const).find((r) => r === o.rechauffe) ?? "";
  return { qui: o.qui, aime, evite: txt(o.evite, 200), rechauffe, maj: nb(o.maj) ?? 0 };
}

/* ---------- Le ticket de caisse (lu par photo) ---------- */

export type Rangement = Lieu | "aucun"; // « aucun » = ne va pas au stock (sac, consigne…)
// dit : la quantité vient de la personne (question « Combien ? »), pas du ticket ; Echo la retient pour la prochaine fois.
export interface LigneTicket { nom: string; qte: string; prix: number; lieu: Rangement; jours: number; course: string; sur: boolean; dit?: boolean; place?: boolean; lu?: string }
export interface LectureTicket { lisible: boolean; magasin: string; date: string; total: number; monnaie: "CHF" | "EUR"; lignes: LigneTicket[]; remarque: string }
// Le ticket gardé : le magasin, le jour, le total et les prix (pour le budget, plus tard).
export interface Ticket { id: string; magasin: string; date: string; total: number; monnaie: "CHF" | "EUR"; lignes: Array<{ nom: string; qte: string; prix: number }>; par: Personne; cree: number }

// Une vraie date du calendrier (« 2026-11-31 » n'en est pas une).
export function vraiJour(j: string) {
  const d = JOUR_ISO.test(j) ? new Date(j + "T12:00:00Z") : null;
  return !!d && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === j;
}
const prix = (x: unknown) => { const n = nb(x); return n !== null && n > 0 && n < 100_000 ? Math.round(n * 100) / 100 : 0; };
const monnaie = (x: unknown) => (x === "EUR" ? "EUR" : "CHF");

// La réponse du serveur n'est pas crue sur parole : tailles bornées, lieux connus, un article de la liste coché une seule fois.
export function nettoyerLecture(x: unknown, courses: string[]): LectureTicket {
  const o = obj(x), libres = new Set(courses), date = txt(o.date, 10);
  const brutes = Array.isArray(o.lignes) ? o.lignes : [];
  const lignes = brutes.slice(0, 80).flatMap((l): LigneTicket[] => {
    const i = obj(l), nom = txt(i.nom, 40).trim();
    if (!nom) return [];
    const lieu: Rangement = LIEUX.find((k) => k.id === i.lieu)?.id ?? "aucun";
    const j = nb(i.jours);
    const course = typeof i.course === "string" && libres.delete(i.course) ? i.course : "";
    // Un produit relié à un article de la liste prend le nom de cet article : le mot de la maison, le même partout.
    // Le nom de la liste devient celui du stock ; le ticket gardé montre toujours ce qui a été lu (lu).
    const maison = course && course.length <= 40 ? course[0].toUpperCase() + course.slice(1) : nom;
    return [{ nom: maison, ...(maison !== nom ? { lu: nom } : {}), qte: txt(i.qte, 20).trim(), prix: prix(i.prix), lieu, jours: lieu === "frigo" && j !== null && Number.isInteger(j) && j > 0 && j <= 60 ? j : 0, course, sur: i.sur !== false }];
  });
  return { lisible: o.lisible === true && lignes.length > 0, magasin: txt(o.magasin, 40).trim(), date: vraiJour(date) ? date : "", total: prix(o.total), monnaie: monnaie(o.monnaie), lignes,
    remarque: brutes.length > 80 ? "Ticket très long : seules les 80 premières lignes sont lues." : txt(o.remarque, 200).trim() };
}

export function nettoyerTicket(x: unknown): Ticket | null {
  const o = obj(x), id = txt(o.id, 80), date = txt(o.date, 10);
  if (!id || !vraiJour(date) || !personne(o.par)) return null;
  const lignes = (Array.isArray(o.lignes) ? o.lignes : []).slice(0, 80)
    .map((l) => ({ nom: txt(obj(l).nom, 40).trim(), qte: txt(obj(l).qte, 20).trim(), prix: prix(obj(l).prix) })).filter((l) => l.nom);
  return { id, magasin: txt(o.magasin, 40).trim(), date, total: prix(o.total), monnaie: monnaie(o.monnaie), lignes, par: o.par, cree: nb(o.cree) ?? Date.now() };
}

export const montant = (n: number, m: "CHF" | "EUR") => (m === "EUR" ? `${n.toFixed(2).replace(".", ",")} €` : `${n.toFixed(2)} CHF`);

/* ---------- Plusieurs magasins ---------- */

// L'enseigne d'un ticket : son premier mot (« MIGROS NYON » et « Migros Gland » sont le même magasin pour la liste).
export function nomMagasin(brut: string) {
  // Sans l'article ni la lettre seule du début (« E.Leclerc », « La Vie Claire ») ; deux mots quand le premier ne dit rien (« Super U »).
  const mots = brut.replace(/[^\p{L}\p{N}' -]/gu, " ").trim().split(/\s+/).filter(Boolean);
  while (mots.length > 1 && (mots[0].length < 2 || /^(le|la|les|the)$/i.test(mots[0]))) mots.shift();
  const m = (/^(super|hyper|march[ée]|magasin|boucherie|boulangerie)$/i.test(mots[0] ?? "") ? mots.slice(0, 2) : mots.slice(0, 1)).join(" ");
  return m.length < 2 ? "" : (m.charAt(0).toUpperCase() + m.slice(1).toLowerCase()).slice(0, 20);
}
// Où un produit s'achète d'habitude : le magasin qui revient le plus souvent sur les tickets.
export const magasinHabituel = (h: Habitude | undefined) => Object.entries(h?.ou ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
// Les magasins connus, du plus fréquenté au moins fréquenté.
export function magasinsConnus(habitudes: Habitude[]) {
  const total = new Map<string, number>();
  for (const h of habitudes) for (const [m, n] of Object.entries(h.ou ?? {})) total.set(m, (total.get(m) ?? 0) + n);
  return [...total].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([m]) => m);
}

// L'ordre des rayons dans un magasin (V2, CU3) : appris en faisant les courses, dans l'ordre où l'on coche.
// passage : les rayons visités cette fois, dans l'ordre ; les autres gardent leur place d'avant.
export function ordreAppris(passage: Rayon[], avant: Rayon[] = []): Rayon[] {
  const vus = [...new Set(passage)].filter(estRayon);
  const base = [...avant.filter(estRayon), ...RAYONS.map((r) => r.id)].filter((r, i, t) => t.indexOf(r) === i);
  if (vus.length < 2) return base;
  // Les rayons visités prennent, dans leur nouvel ordre, les places qu'ils occupaient ensemble.
  const places = base.map((r, i) => (vus.includes(r) ? i : -1)).filter((i) => i >= 0);
  const ordre = [...base];
  vus.forEach((r, k) => { ordre[places[k]] = r; });
  return ordre;
}
export function nettoyerOrdres(x: unknown): Record<string, Rayon[]> {
  return Object.fromEntries(Object.entries(obj(x)).slice(0, 12).flatMap(([m, o]) => {
    const nom = nomMagasin(m), ordre = (Array.isArray(o) ? o : []).filter(estRayon);
    return nom && ordre.length ? [[nom, ordreAppris([], ordre)]] : [];
  }));
}
export const dansLOrdre = <T extends { rayon: Rayon }>(groupes: T[], ordre: Rayon[] | undefined): T[] =>
  (ordre ? [...groupes].sort((a, b) => ordre.indexOf(a.rayon) - ordre.indexOf(b.rayon)) : groupes);

// La liste en texte, rayon par rayon, pour la coller ailleurs (une commande en ligne, un message) : seulement ce qui reste à prendre.
export function listeEnTexte(courses: Article[]): string {
  return parRayon(courses.filter((a) => !a.fait)).map((g) => `${g.nom}\n${g.articles.map((a) => `- ${a.nom}${a.qte ? ` (${a.qte})` : ""}`).join("\n")}`).join("\n\n");
}

/* ---------- Le code-barres ---------- */

// Un code-barres déjà vu : son nom et sa taille, pour ne pas les redemander.
export interface CodeConnu { code: string; nom: string; qte: string }
// Un code de produit : 8, 12 ou 13 chiffres, avec le bon chiffre de contrôle (une mauvaise lecture ne passe pas).
export function codeValide(code: string) {
  if (!/^(\d{8}|\d{12,13})$/.test(code)) return false;
  const c = [...code].map(Number), dernier = c.pop()!;
  const somme = c.reverse().reduce((t, n, i) => t + n * (i % 2 ? 1 : 3), 0);
  return (10 - (somme % 10)) % 10 === dernier;
}
// Où ranger un produit d'après son nom : le frais au frigo, les surgelés au congélateur, l'entretien à la maison.
export function lieuProbable(nom: string, habitudes: Habitude[] = []): Lieu {
  const r = devinerRayon(nom, habitudes);
  return r === "frais" || r === "boucherie" || r === "fruits" ? "frigo" : r === "surgeles" ? "congelateur" : r === "maison" || r === "hygiene" ? "maison" : "placard";
}

/* ---------- Le batch du dimanche ---------- */

export interface Etape { texte: string; minutes: number; fait?: boolean }
// Un plan de cuisson par semaine (clé : le lundi). fini = le moment où les boîtes ont été rangées.
export interface Batch { semaine: string; etapes: Etape[]; duree: number; astuce?: string; fini?: number; cree: number }
export interface Boite { jour: string; plat: string; portions: number; lieu: "frigo" | "congelateur" }

// Les boîtes à remplir : une par repas cuisiné, avec les portions du soir, plus une si le lendemain quelqu'un emporte une gamelle.
// tous = les besoins de la semaine ET du lundi suivant (pour la gamelle après le dimanche).
export function boites(repas: Repas[], tous: Besoin[]): Boite[] {
  return repas.filter((r) => !r.propose).sort((a, b) => a.jour.localeCompare(b.jour)).flatMap((r) => {
    const i = tous.findIndex((b) => b.jour === r.jour);
    if (i < 0) return [];
    const portions = tous[i].soir + (tous[i + 1]?.gamelle ? 1 : 0);
    return portions > 0 ? [{ jour: r.jour, plat: r.plat, portions, lieu: r.congele ? "congelateur" as const : "frigo" as const }] : [];
  });
}
// Les produits du stock que ces repas utilisent (pour les décompter après le batch). Le nom du produit ou de l'ingrédient
// peut être plus long que l'autre (« crème » et « crème entière ») ; les boîtes déjà rangées ne comptent pas.
// sur = le produit porte le nom de l'ingrédient (« crème entière » pour « crème »). Dans l'autre sens (« lait » pour
// « lait de coco »), c'est peut-être un autre produit : on le montre, mais sans rien décompter d'office.
export interface Servi { produit: Produit; sur: boolean }
export function utilises(repas: Repas[], stock: Produit[]): Servi[] {
  const cles = repas.flatMap((r) => [...(r.ingredients ?? []).map((i) => i.nom), ...(r.duStock ?? [])]).map((n) => ` ${cleDe(n)} `).filter((c) => c.trim());
  return stock.flatMap((p): Servi[] => {
    const c = ` ${cleDe(p.nom)} `;
    if (p.repas || p.lieu === "maison" || !c.trim()) return [];
    if (cles.some((k) => c.includes(k))) return [{ produit: p, sur: true }];
    return cles.some((k) => k.includes(c)) ? [{ produit: p, sur: false }] : [];
  });
}
// Ce qu'on dit d'un produit utilisé : fini (il sort du stock, ou une unité de moins), il en reste, pas touché.
export type Usage = "fini" | "reste" | "rien";
export const usageProbable = ({ produit: p, sur }: Servi): Usage => (!sur ? "rien" : p.lieu === "frigo" || p.nb ? "fini" : "reste");
export const duree = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}` : `${min} min`);

export function nettoyerBatch(x: unknown): Batch | null {
  const o = obj(x), semaine = txt(o.semaine, 10), astuce = txt(o.astuce, 200).trim(), fini = nb(o.fini);
  if (!vraiJour(semaine)) return null;
  const etapes = (Array.isArray(o.etapes) ? o.etapes : []).slice(0, 30).flatMap((e): Etape[] => {
    const i = obj(e), texte = txt(i.texte, 240).trim(), m = nb(i.minutes);
    return texte ? [{ texte, minutes: m !== null && m > 0 && m <= 240 ? Math.round(m) : 0, ...(i.fait === true ? { fait: true } : {}) }] : [];
  });
  if (!etapes.length && fini === null) return null; // sans plan d'Echo, il reste au moins « rangé »
  const d = nb(o.duree);
  return { semaine, etapes, duree: d !== null && d > 0 && d <= 600 ? Math.round(d) : etapes.reduce((s, e) => s + e.minutes, 0), ...(astuce ? { astuce } : {}), ...(fini !== null ? { fini } : {}), cree: nb(o.cree) ?? Date.now() };
}

/* ---------- Le livre de recettes ---------- */

// Un plat noté après le repas (clé : son nom simplifié). dernier = le jour du dernier avis, precedent = celui d'avant (pour défaire). avis 1 = on a aimé (il entre dans le livre), -1 = Echo ne le repropose plus.
// etapes, portions : seulement pour une recette importée (un lien, un texte collé, la photo d'une page).
export interface Recette { cle: string; plat: string; ingredients?: Lu[]; lien?: string; congele?: boolean; etapes?: string[]; portions?: number; avis: 1 | -1; fois: number; dernier: string; precedent?: string; maj: number }
// Ce qu'Echo a lu d'une recette à importer, avant qu'on l'ajoute au livre.
export interface RecetteLue { plat: string; portions: number; ingredients: Lu[]; etapes: string[]; lien: string }
export function nettoyerRecetteLue(x: unknown, lien = ""): RecetteLue | null {
  const o = obj(x), plat = txt(o.plat, 80).replace(/\s+/g, " ").trim(), p = nb(o.portions);
  const ingredients = (Array.isArray(o.ingredients) ? o.ingredients : []).slice(0, 20)
    .map((i) => ({ nom: txt(obj(i).nom, 60).replace(/\s+/g, " ").trim(), qte: txt(obj(i).qte, 20).replace(/\s+/g, " ").trim() })).filter((i) => i.nom);
  if (!plat || !cleDe(plat) || !ingredients.length) return null;
  return { plat, portions: p !== null && p >= 1 && p <= 12 ? Math.round(p) : 0, ingredients, etapes: etapesRecette(o.etapes), lien: lienRecette(lien) };
}
const etapesRecette = (x: unknown) => (Array.isArray(x) ? x : []).slice(0, 12).map((e) => txt(e, 240).replace(/\s+/g, " ").trim()).filter(Boolean);
// Un lien de recette : seulement http(s), pour ne jamais ouvrir autre chose qu'une page web.
export function lienRecette(brut: string): string {
  const s = brut.trim();
  if (!s) return "";
  try { const u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.href.slice(0, 300) : ""; } catch { return ""; }
}
export function nettoyerRecette(x: unknown): Recette | null {
  const o = obj(x), plat = txt(o.plat, 80).trim(), cle = txt(o.cle, 80), dernier = txt(o.dernier, 10), precedent = txt(o.precedent, 10), f = nb(o.fois);
  if (!plat || !cle || cle !== cleDe(plat) || (o.avis !== 1 && o.avis !== -1)) return null;
  const ingredients = (Array.isArray(o.ingredients) ? o.ingredients : []).slice(0, 20)
    .map((i) => ({ nom: txt(obj(i).nom, 60).trim(), qte: txt(obj(i).qte, 20).trim() })).filter((i) => i.nom);
  const lien = lienRecette(txt(o.lien, 300));
  const etapes = etapesRecette(o.etapes), p = nb(o.portions);
  return { cle, plat, ...(ingredients.length ? { ingredients } : {}), ...(lien ? { lien } : {}), ...(o.congele === true ? { congele: true } : {}),
    ...(etapes.length ? { etapes } : {}), ...(p !== null && Number.isInteger(p) && p >= 1 && p <= 12 ? { portions: p } : {}), avis: o.avis, fois: f !== null && f >= 1 ? Math.round(f) : 1, dernier: JOUR_ISO.test(dernier) ? dernier : "", ...(JOUR_ISO.test(precedent) ? { precedent } : {}), maj: nb(o.maj) ?? 0 };
}

/* ---------- Le mode Cuisiner (V2, CU6 et CU7) ---------- */

// Une quantité pour d'autres portions : « 200 g » × 1,5 → « 300 g », « 1/2 l » → « 0,75 l », « 3 » → « 5 » (arrondi au demi
// sous 10, à l'entier au-dessus). Sans nombre devant (« une pincée ») : telle quelle.
const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };
export function adapterQte(qte: string, ratio: number): string {
  if (ratio === 1) return qte;
  const m = /^\s*(\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?|[½¼¾])/.exec(qte);
  if (!m) return qte;
  const brut = m[1].replace(/\s/g, "");
  const n = FRACTIONS[brut] ?? (brut.includes("/") ? Number(brut.split("/")[0]) / Number(brut.split("/")[1]) : Number(brut.replace(",", ".")));
  if (!Number.isFinite(n) || n <= 0) return qte;
  const v = n * ratio, r = v < 10 ? Math.round(v * 2) / 2 : Math.round(v);
  return (r === 0 ? "un peu" : String(r).replace(".", ",")) + qte.slice(m[0].length);
}

// Les durées d'une étape (« 10 min », « 1 h 30 », « 45 secondes », « 20 à 25 minutes » : la plus longue), en secondes.
export interface Duree { texte: string; debut: number; secondes: number }
export function dureesEtape(texte: string): Duree[] {
  // L'unité doit finir le mot : « 2 haricots » ou « 2 minces tranches » ne sont pas des durées.
  const re = /(\d{1,3})(?:\s*(?:à|-|–)\s*(\d{1,3}))?\s*(h(?:eures?)?|min(?:utes?)?\.?|s(?:ec(?:ondes?)?)?)(?![a-zà-ÿœæ])(?:\s*(\d{1,2})(?!\s*(?:min|s)))?/gi;
  const res: Duree[] = [];
  for (const m of texte.matchAll(re)) {
    const n = Number(m[2] ?? m[1]), u = m[3].toLowerCase();
    const s = u.startsWith("h") ? n * 3600 + Number(m[4] ?? 0) * 60 : u.startsWith("m") ? n * 60 : n;
    if (s >= 10 && s <= 12 * 3600) res.push({ texte: m[0].trim(), debut: m.index ?? 0, secondes: s });
  }
  return res;
}
// « 10 min », « 1 h 30 », « 45 s » : le nom court d'un minuteur.
export const nomDuree = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h${s % 3600 ? ` ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}` : ""}` : s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`);

// Une étape coupée en morceaux : du texte, et les mots qui sont un ingrédient de la recette (touchés, ils montrent la quantité).
export type Morceau = { texte: string; ingredient?: Lu };
export function morceauxEtape(texte: string, ingredients: Lu[]): Morceau[] {
  // Même longueur que le texte (les accents tombent, rien ne s'ajoute) : les positions trouvées valent dans le texte d'origine.
  const simple = (s: string) => sansAccents(s);
  const bas = simple(texte);
  // Le nom entier d'abord, sinon son premier mot de plus de 3 lettres (« crème » pour « crème fraîche »), au pluriel près.
  const cherches = ingredients.flatMap((i) => {
    const n = simple(i.nom).trim(), mot = n.split(/\s+/).find((m) => m.length > 3);
    return [n, ...(mot && mot !== n ? [mot] : [])].map((c) => ({ c, i }));
  }).filter((x) => x.c.length > 2).sort((a, b) => b.c.length - a.c.length);
  const pris: Array<{ de: number; a: number; i: Lu }> = [];
  for (const { c, i } of cherches) {
    if (pris.some((p) => p.i === i)) continue;
    const re = new RegExp(`(^|[^a-z0-9])(${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:s|x)?)(?=$|[^a-z0-9])`, "i");
    const m = re.exec(bas);
    if (!m) continue;
    const de = m.index + m[1].length, a = de + m[2].length;
    if (pris.some((p) => de < p.a && a > p.de)) continue;
    pris.push({ de, a, i });
  }
  pris.sort((x, y) => x.de - y.de);
  const res: Morceau[] = [];
  let curseur = 0;
  for (const p of pris) {
    if (p.de > curseur) res.push({ texte: texte.slice(curseur, p.de) });
    res.push({ texte: texte.slice(p.de, p.a), ingredient: p.i });
    curseur = p.a;
  }
  if (curseur < texte.length) res.push({ texte: texte.slice(curseur) });
  return res;
}
