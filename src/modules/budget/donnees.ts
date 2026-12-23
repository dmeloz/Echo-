import { iso, plusJours, sansAccents, z } from "../../lib/dates";
import type { Personne } from "../../lib/types";

// Les données du module Budget et tout ce qui se calcule sans toucher à la base.
//
// Deux règles tiennent tout le module :
// 1. Chaque montant est DATÉ : une valeur vaut « à partir de tel mois ». En changer une n'écrit rien sur les mois passés.
// 2. Aucun total n'est saisi : ce qui reste à chacun, le reste du commun, l'épargne… sont toujours recalculés.
//
// Les montants sont en centimes (entiers), pour ne jamais perdre un centime dans un calcul.

/* ---------- Le mois de budget ---------- */

// Le mois de budget commence le 25 (jour des salaires) et porte le nom du mois où il finit :
// « Décembre » va du 25 novembre au 24 décembre. Un mois s'écrit AAAA-MM.
// Un mois peut démarrer un autre jour, choisi à la main (le salaire arrive plus tôt, avant Noël) : le mois d'avant finit alors la veille.
// Ces débuts sont gardés sur la ligne « Part du plaisir » (debuts, partagée entre les deux téléphones) et posés ici par poserDebuts,
// à chaque lecture des postes : moisDe et bornes les suivent, donc tous les calculs aussi.
export const DEBUT = 25;
let debutsPoses: Record<string, string> = {};
export function poserDebuts(postes: Poste[]): void { debutsPoses = postes.find((p) => p.id === PART_PLAISIR)?.debuts ?? {}; }
// Le premier jour d'un mois s'il n'a pas été changé : le 25 du mois d'avant.
function debutHabituel(mois: string): string { const [a, m] = mois.split("-").map(Number); return iso(new Date(a, m - 2, DEBUT, 12)); }
const debutDe = (mois: string) => debutsPoses[mois] ?? debutHabituel(mois);
export function moisDe(jour: string): string {
  const [a, m, j] = jour.split("-").map(Number);
  const habituel = j >= DEBUT ? plusMoisB(`${a}-${z(m)}`, 1) : `${a}-${z(m)}`;
  if (jour >= debutDe(plusMoisB(habituel, 1))) return plusMoisB(habituel, 1);
  if (jour < debutDe(habituel)) return plusMoisB(habituel, -1);
  return habituel;
}
export function plusMoisB(mois: string, n: number): string {
  const [a, m] = mois.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1, 12);
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}`;
}
// Le premier et le dernier jour du mois de budget.
export function bornes(mois: string): { du: string; au: string } {
  return { du: debutDe(mois), au: plusJours(debutDe(plusMoisB(mois, 1)), -1) };
}
// Jusqu'où un début peut bouger : 20 jours avant le 25, 10 jours après. Et chaque mois garde au moins 15 jours.
export const AVANCE_MAX = 20, RETARD_MAX = 10, JOURS_MIN = 15;
export function debutPossible(mois: string, jour: string): boolean {
  const h = debutHabituel(mois);
  return JOUR_ISO.test(jour) && jour >= plusJours(h, -AVANCE_MAX) && jour <= plusJours(h, RETARD_MAX);
}
// Des débuts qui tiennent ensemble : chaque mois touché (et celui d'avant) dure au moins JOURS_MIN jours.
export function debutsTiennent(debuts: Record<string, string>): boolean {
  const de = (m: string) => debuts[m] ?? debutHabituel(m);
  return Object.entries(debuts).every(([m, j]) => debutPossible(m, j)
    && ecartJours(de(plusMoisB(m, -1)), j) >= JOURS_MIN && ecartJours(j, de(plusMoisB(m, 1))) >= JOURS_MIN);
}
// Les débuts si le mois démarre ce jour-là (null : le 25 habituel), à partir de ceux posés (ou donnés).
export function avecDebut(mois: string, jour: string | null, debuts: Record<string, string> = debutsPoses): Record<string, string> {
  const { [mois]: _ancien, ...autres } = debuts;
  return jour !== null && jour !== debutHabituel(mois) ? { ...autres, [mois]: jour } : autres;
}
// Ce jour peut-il être le début de ce mois, avec les autres débuts déjà choisis ?
export const debutAccepte = (mois: string, jour: string | null) => (jour === null || debutPossible(mois, jour)) && debutsTiennent(avecDebut(mois, jour));
// Le début d'un mois, et s'il a été changé à la main.
export function debutDuMois(mois: string): { jour: string; habituel: string; change: boolean } {
  const habituel = debutHabituel(mois), jour = debutDe(mois);
  return { jour, habituel, change: jour !== habituel };
}
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const nomMois = (mois: string) => majuscule(new Date(mois + "-01T12:00:00").toLocaleDateString("fr-FR", { month: "long" }));
const jourCourt = (jour: string) => new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
export const jourLong = (jour: string) => new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
// « 25 nov. – 24 déc. »
export function periode(mois: string): string { const { du, au } = bornes(mois); return `${jourCourt(du)} – ${jourCourt(au)}`; }
const ecartJours = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00") - Date.parse(a + "T12:00:00")) / 86_400_000);
// Où on en est dans le mois : jours passés (aujourd'hui compris), jours en tout, jours qui restent (aujourd'hui compris).
export function avancee(mois: string, today: string): { passes: number; total: number; restants: number } {
  const { du, au } = bornes(mois), total = ecartJours(du, au) + 1;
  const passes = Math.min(total, Math.max(0, ecartJours(du, today) + 1));
  return { passes, total, restants: today > au ? 0 : today < du ? total : total - passes + 1 };
}

/* ---------- Les postes : tout ce qui a un montant qui revient ---------- */

// revenu : un salaire. perso : une charge que chacun paie de son compte. virement : ce que chacun verse au compte commun.
// foyer : une charge du foyer, payée par le compte commun ou le compte facture. part : la part du reste commun qui va au plaisir (en pour cent).
export type Sorte = "revenu" | "perso" | "virement" | "foyer" | "part";
export type Compte = "commun" | "facture";
export type Rythme = "mois" | "an";
// des : le mois à partir duquel la valeur vaut. une : seulement ce mois-là (« une seule fois »). quand, par : qui l'a posée, pour l'historique.
export interface Valeur { des: string; c: number; une?: boolean; quand: number; par?: Personne }
// rythme « an » : le montant est celui de l'année, le mois en met un douzième de côté. groupe : plusieurs postes montrés ensemble (« Véhicules »).
// cat : la catégorie de dépenses que ce poste finance (une enveloppe : « Courses »). fin : le poste s'arrête à partir de ce mois.
// echeance : pour un poste à l'année, quand la facture tombe (MM-JJ), si on le sait.
// fins : pour une enveloppe (ou la part du plaisir), ce qui a été choisi à la fin d'un mois pour son reste (clé : le mois fini).
// payes : pour une charge du foyer, le jour où elle a été cochée « payée », par mois.
// debuts : sur la Part du plaisir seulement, le jour où un mois a été démarré à la main (clé : le mois).
// canal : comment la charge se paie (eBill, prélèvement LSV…), si on l'a noté. Une étiquette : aucun calcul ne la lit.
// partage : pour une charge du foyer, la part payée par « moi », en pour cent (50 = moitié-moitié). Absent : selon les salaires (V2, BU1).
export type Canal = "ebill" | "permanent" | "qr" | "twint" | "carte" | "lsv";
export interface Poste {
  id: string; nom: string; sorte: Sorte; qui?: Personne; compte?: Compte; rythme: Rythme; partage?: number; canal?: Canal;
  groupe?: string; cat?: string; note?: string; echeance?: string; valeurs: Valeur[]; fin?: string; cree: number;
  fins?: Record<string, Fin>; payes?: Record<string, string>; debuts?: Record<string, string>;
}
// Le reste d'une enveloppe à la fin du mois, choisi par vous deux : à l'épargne, ou reporté sur le mois suivant.
// c : le montant (négatif pour un dépassement : pris sur l'épargne, ou sur le budget du mois suivant).
export type ChoixFin = "epargne" | "report";
export interface Fin { choix: ChoixFin; c: number; quand: number; par?: Personne }
export const PART_PLAISIR = "part-plaisir";
// Les lignes d'un demi 13e salaire ont un id qui commence ainsi (elles ne valent que le mois où il arrive).
export const TREIZIEME = "treizieme-";
export type ChoixTreizieme = "mois" | "epargne" | "partage";
export const estTreizieme = (p: Poste) => p.id.startsWith(TREIZIEME);
// La tuile de l'accueil demande d'ouvrir la feuille d'une nouvelle dépense (clé de sessionStorage, lue une fois à l'arrivée dans Budget).
export const OUVRIR_DEPENSE = "echo-budget-ouvrir-depense";

// La valeur d'un poste pour un mois : la dernière qui vaut à partir d'un mois passé ou de celui-ci ; une valeur « une seule fois » pour ce mois
// passe devant, sauf si on a reposé depuis une valeur durable pour ce même mois (la dernière décision gagne).
// Rien n'est jamais effacé : les valeurs remplacées restent dans l'historique. null : le poste n'existe pas (encore, ou plus) ce mois-là.
export function valeurDe(p: Poste, mois: string): number | null {
  if (p.fin && mois >= p.fin) return null;
  let une: Valeur | null = null, durable: Valeur | null = null;
  for (const v of p.valeurs) {
    if (v.une) { if (v.des === mois && (!une || v.quand >= une.quand)) une = v; }
    else if (v.des <= mois && (!durable || v.des > durable.des || (v.des === durable.des && v.quand >= durable.quand))) durable = v;
  }
  if (!durable) return null;
  return une && !(durable.des === mois && durable.quand > une.quand) ? une.c : durable.c;
}
// Ce que le poste pèse sur un mois (un douzième pour un poste à l'année).
export function parMois(p: Poste, mois: string): number | null {
  const c = valeurDe(p, mois);
  return c === null ? null : p.rythme === "an" ? Math.round(c / 12) : c;
}
export const vivants = (postes: Poste[], mois: string) => postes.filter((p) => valeurDe(p, mois) !== null);

/* ---------- Le bilan d'un mois : tout est calculé ---------- */

type Deux = Record<Personne, number>;
export interface Bilan {
  mois: string;
  revenu: Deux; perso: Deux; virement: Deux;
  reste: Deux;            // ce qui reste à chacun : salaire − charges perso − virement
  entree: number;         // ce qui arrive au compte commun
  foyer: number;          // les charges du foyer
  parCompte: Record<Compte, number>;
  resteCommun: number;    // entrée − charges du foyer
  pctPlaisir: number;
  plaisir: number; epargne: number; // le reste commun, partagé
}
export function bilan(postes: Poste[], mois: string): Bilan {
  const zero = (): Deux => ({ moi: 0, elle: 0 });
  const b: Bilan = { mois, revenu: zero(), perso: zero(), virement: zero(), reste: zero(), entree: 0, foyer: 0, parCompte: { commun: 0, facture: 0 }, resteCommun: 0, pctPlaisir: 0, plaisir: 0, epargne: 0 };
  for (const p of postes) {
    const c = parMois(p, mois);
    if (c === null) continue;
    if (p.sorte === "part") b.pctPlaisir = Math.min(100, Math.max(0, c));
    else if (p.sorte === "foyer") { b.foyer += c; b.parCompte[p.compte === "facture" ? "facture" : "commun"] += c; }
    else if (p.qui) b[p.sorte][p.qui] += c;
  }
  for (const q of ["moi", "elle"] as const) b.reste[q] = b.revenu[q] - b.perso[q] - b.virement[q];
  b.entree = b.virement.moi + b.virement.elle;
  b.resteCommun = b.entree - b.foyer;
  // Un reste négatif n'est pas partagé : il n'y a rien à mettre de côté.
  b.plaisir = b.resteCommun > 0 ? Math.round((b.resteCommun * b.pctPlaisir) / 100) : 0;
  b.epargne = b.resteCommun > 0 ? b.resteCommun - b.plaisir : 0;
  return b;
}

// Les virements calculés par Echo : le même total qu'aujourd'hui, réparti selon les salaires. null s'il manque un salaire.
// Une charge qui a sa propre règle (moitié-moitié, 60/40…) est partagée selon elle ; tout le reste suit les salaires (V2, BU1).
export function proposerVirements(postes: Poste[], mois: string): Deux | null {
  // Un demi 13e salaire ne compte pas : il ne vaut que ce mois-là.
  const comptes = postes.filter((p) => !estTreizieme(p));
  const b = bilan(comptes, mois), salaires = b.revenu.moi + b.revenu.elle;
  if (b.revenu.moi <= 0 || b.revenu.elle <= 0 || b.entree <= 0) return null;
  let regle = 0, partMoi = 0; // ce que pèsent les charges à règle, et ce que « moi » en paie
  for (const p of comptes) {
    const c = p.sorte === "foyer" && typeof p.partage === "number" ? parMois(p, mois) : null;
    if (c === null) continue;
    regle += c;
    partMoi += (c * p.partage!) / 100;
  }
  // Si le total versé ne couvre pas les charges à règle, tout repart selon les salaires (on ne partage pas ce qui n'est pas versé).
  if (regle > b.entree) { regle = 0; partMoi = 0; }
  const moi = Math.round((partMoi + ((b.entree - regle) * b.revenu.moi) / salaires) / 100) * 100; // au franc près
  return { moi, elle: b.entree - moi };
}
export const aUnPartage = (postes: Poste[], mois: string) => postes.some((p) => p.sorte === "foyer" && typeof p.partage === "number" && valeurDe(p, mois) !== null);

/* ---------- Changer une valeur sans rien casser ---------- */

export interface Changement { c: number; des: string; une?: boolean; par?: Personne; quand?: number }
// Le poste avec sa nouvelle valeur, ajoutée à la suite : la plus récente gagne, les anciennes restent pour l'historique et le retour en arrière.
export function changer(p: Poste, x: Changement): Poste {
  const dernier = p.valeurs.reduce((m, a) => Math.max(m, a.quand), 0);
  const v: Valeur = { des: x.des, c: x.c, ...(x.une ? { une: true } : {}), quand: Math.max(x.quand ?? Date.now(), dernier + 1), ...(x.par ? { par: x.par } : {}) };
  return { ...p, valeurs: [...p.valeurs, v].slice(-200) };
}
// Une ligne de départ que personne n'a encore remplie (zéro n'est pas « à remplir » une fois que quelqu'un l'a choisi).
export const aRemplir = (p: Poste, mois: string) => p.sorte !== "part" && valeurDe(p, mois) === 0 && p.valeurs.every((v) => !v.par);
// Au moment d'entrer dans un foyer : la ligne de ce téléphone est gardée si celle du foyer est encore vide et que celle-ci est remplie.
export const posteRempli = (p: Poste | null | undefined) => !!p && p.valeurs.some((v) => v.c > 0);
// Ce que ça change : une ligne par total qui bouge, avant → après, pour le mois où le changement prend effet.
export interface Effet { quoi: "reste-moi" | "reste-elle" | "commun" | "plaisir" | "epargne"; avant: number; apres: number }
export function effets(postes: Poste[], id: string, x: Changement): Effet[] {
  const avant = bilan(postes, x.des), apres = bilan(postes.map((p) => (p.id === id ? changer(p, x) : p)), x.des);
  const lignes: Effet[] = [
    { quoi: "reste-moi", avant: avant.reste.moi, apres: apres.reste.moi },
    { quoi: "reste-elle", avant: avant.reste.elle, apres: apres.reste.elle },
    { quoi: "commun", avant: avant.resteCommun, apres: apres.resteCommun },
    { quoi: "plaisir", avant: avant.plaisir, apres: apres.plaisir },
    { quoi: "epargne", avant: avant.epargne, apres: apres.epargne },
  ];
  return lignes.filter((l) => l.avant !== l.apres);
}
// L'historique d'un poste, du plus récent au plus ancien.
export const historique = (p: Poste) => [...p.valeurs].sort((a, b) => b.quand - a.quand || b.des.localeCompare(a.des));

/* ---------- Les dépenses du jour, les catégories, les enveloppes ---------- */

export type Payeur = Personne | "commun";
// rembourse : pour une dépense payée par l'un des deux, le jour où le compte commun la lui a rendue (« Entre nous »).
// pour (V2, BU6) : pour qui est la dépense, à part de qui l'a payée ; absent = pour vous deux (le foyer).
export interface Depense { id: string; jour: string; c: number; quoi: string; cat: string; qui: Payeur; cree: number; rembourse?: string; pour?: Personne }
export type Pour = Personne | "nous";
export const pourDe = (d: Pick<Depense, "pour">): Pour => d.pour ?? "nous";
export interface Categorie { id: string; nom: string; cree: number }
// Trois catégories pour commencer (choix de Dany) ; les autres se créent à l'usage et sont gardées pour le foyer.
export const CATS_BASE: Categorie[] = [{ id: "courses", nom: "Courses", cree: 0 }, { id: "plaisir", nom: "Plaisir", cree: 0 }, { id: "divers", nom: "Frais divers", cree: 0 }];
export const cleCategorie = (nom: string) => sansAccents(nom).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
export const toutesCategories = (creees: Categorie[]) => [...CATS_BASE, ...creees.filter((c) => !CATS_BASE.some((b) => b.id === c.id)).sort((a, b) => a.cree - b.cree)];

// Les dépenses qui reviennent (le même nom dans la même catégorie au moins deux fois en 90 jours) : notées en un geste.
// Le montant proposé est celui de la dernière fois. Les tickets de Cuisine n'en font pas partie (ils arrivent tout seuls).
export interface Frequente { quoi: string; cat: string; c: number; fois: number }
export function frequentes(depenses: Depense[], today: string, n = 6): Frequente[] {
  const depuis = iso(new Date(Date.parse(today + "T12:00:00") - 90 * 86_400_000));
  const groupes = new Map<string, { d: Depense; fois: number }>();
  for (const d of depenses) {
    if (estTicket(d) || !d.quoi.trim() || d.jour < depuis || d.jour > today) continue;
    const cle = `${sansAccents(d.quoi).replace(/\s+/g, " ").trim()}|${d.cat}`, la = groupes.get(cle);
    if (!la) groupes.set(cle, { d, fois: 1 });
    else { la.fois++; if (d.jour > la.d.jour || (d.jour === la.d.jour && d.cree > la.d.cree)) la.d = d; }
  }
  return [...groupes.values()].filter((g) => g.fois >= 2).sort((a, b) => b.fois - a.fois || b.d.jour.localeCompare(a.d.jour)).slice(0, n)
    .map((g) => ({ quoi: g.d.quoi, cat: g.d.cat, c: g.d.c, fois: g.fois }));
}
// Chercher dans toutes les dépenses : un mot (dans le nom), une catégorie, qui a payé. Les plus récentes d'abord.
export interface Filtre { mot?: string; cat?: string; qui?: Payeur; pour?: Pour }
export function chercher(depenses: Depense[], f: Filtre): Depense[] {
  const mot = f.mot ? sansAccents(f.mot).trim() : "";
  return depenses.filter((d) => (!mot || sansAccents(d.quoi).includes(mot)) && (!f.cat || d.cat === f.cat) && (!f.qui || d.qui === f.qui) && (!f.pour || pourDe(d) === f.pour))
    .sort((a, b) => b.jour.localeCompare(a.jour) || b.cree - a.cree);
}

export function duMois(depenses: Depense[], mois: string): Depense[] {
  const { du, au } = bornes(mois);
  return depenses.filter((d) => d.jour >= du && d.jour <= au).sort((a, b) => b.jour.localeCompare(a.jour) || b.cree - a.cree);
}
export const somme = (ds: Depense[]) => ds.reduce((s, d) => s + d.c, 0);

// Une enveloppe : un budget du mois pour une catégorie, et ce qui en a été dépensé.
// sansBudget : une catégorie où l'on a dépensé ce mois mais qu'aucune charge ne finance (une catégorie créée à l'usage, « Vacances »).
export interface Enveloppe { cat: string; nom: string; budget: number; depense: number; reste: number; sansBudget?: true }
// Les enveloppes du mois : chaque charge du foyer liée à une catégorie (Courses, Frais divers), et le plaisir (sa part du reste commun).
// Les catégories dépensées sans budget viennent à la fin : rien de ce qui est dépensé n'échappe à une enveloppe.
export function enveloppes(postes: Poste[], depenses: Depense[], mois: string, categories: Categorie[] = []): Enveloppe[] {
  const ds = duMois(depenses, mois), b = bilan(postes, mois);
  const par = (cat: string) => somme(ds.filter((d) => d.cat === cat));
  const liste: Enveloppe[] = [];
  for (const p of postes) {
    const c = p.sorte === "foyer" && p.cat ? parMois(p, mois) : null;
    if (c === null || liste.some((e) => e.cat === p.cat)) continue;
    const budget = c + reportVers(postes, p.cat!, mois); // un dépassement repris peut passer sous zéro : il n'est pas oublié
    liste.push({ cat: p.cat!, nom: p.nom, budget, depense: par(p.cat!), reste: budget - par(p.cat!) });
  }
  if (!liste.some((e) => e.cat === "plaisir")) {
    const budget = b.plaisir + reportVers(postes, "plaisir", mois);
    liste.push({ cat: "plaisir", nom: "Plaisir", budget, depense: par("plaisir"), reste: budget - par("plaisir") });
  }
  const noms = new Map(toutesCategories(categories).map((k) => [k.id, k.nom]));
  for (const cat of new Set(ds.map((d) => d.cat))) {
    if (!liste.some((e) => e.cat === cat)) liste.push({ cat, nom: noms.get(cat) ?? cat, budget: 0, depense: par(cat), reste: -par(cat), sansBudget: true });
  }
  return liste;
}

/* ---------- La fin du mois : le reste des enveloppes, choisi par vous deux ---------- */

// La ligne qui porte le choix d'une enveloppe : sa charge du foyer, ou la part du plaisir pour le Plaisir sans charge.
export function porteur(postes: Poste[], cat: string, mois: string): Poste | undefined {
  return postes.find((p) => p.sorte === "foyer" && p.cat === cat && parMois(p, mois) !== null)
    ?? (cat === "plaisir" ? postes.find((p) => p.id === PART_PLAISIR) : undefined);
}
// Ce que le mois d'avant a reporté sur ce mois pour cette enveloppe (positif : en plus ; négatif : le dépassement à rattraper).
export function reportVers(postes: Poste[], cat: string, mois: string): number {
  const fini = plusMoisB(mois, -1), f = porteur(postes, cat, fini)?.fins?.[fini];
  return f?.choix === "report" ? f.c : 0;
}
// Les enveloppes du mois d'avant dont le reste attend votre choix (rien le premier mois du budget ni pour une catégorie sans budget).
export interface AChoisir { cat: string; nom: string; poste: string; reste: number }
export function finsAChoisir(postes: Poste[], depenses: Depense[], mois: string, categories: Categorie[] = []): AChoisir[] {
  const fini = plusMoisB(mois, -1), debut = debutBudget(postes);
  if (!debut || bornes(fini).du < debut) return [];
  const liste: AChoisir[] = [];
  for (const e of enveloppes(postes, depenses, fini, categories)) {
    const p = porteur(postes, e.cat, fini);
    if (e.sansBudget || e.reste === 0 || (e.budget <= 0 && e.depense <= 0) || !p || p.fins?.[fini]) continue;
    liste.push({ cat: e.cat, nom: e.nom, poste: p.id, reste: e.reste });
  }
  return liste;
}

/* ---------- Les tickets de caisse de Cuisine comptent dans les Courses ---------- */

// Ce que le Budget lit d'un ticket gardé par Cuisine (table cuisine_tickets) : il ne copie rien, il compte.
export interface TicketLu { id: string; magasin: string; date: string; total: number; monnaie: string; cree: number }
export const ID_TICKET = "ticket:";
export const estTicket = (d: Pick<Depense, "id">) => d.id.startsWith(ID_TICKET);
// Un ticket en francs avec un total devient une dépense « Courses », payée par le compte commun (on peut dire que c'est quelqu'un d'autre).
export function depenseDuTicket(t: TicketLu): Depense | null {
  const c = Math.round(t.total * 100);
  if (t.monnaie !== "CHF" || !Number.isInteger(c) || c <= 0 || c > MAX || !JOUR_ISO.test(t.date)) return null;
  return { id: ID_TICKET + t.id, jour: t.date, c, quoi: t.magasin || "Ticket de caisse", cat: "courses", qui: "commun", cree: t.cree };
}
// Le premier jour du budget du foyer : rien n'est compté avant (les tickets scannés avant que le Budget existe, par exemple).
export function debutBudget(postes: Poste[]): string | null {
  const premier = postes.flatMap((p) => p.valeurs.map((v) => v.des)).sort()[0];
  return premier ? bornes(premier).du : null;
}
// Toutes les dépenses : celles notées à la main, et une par ticket. Un ticket retouché dans le Budget (qui a payé) a sa ligne à lui, qui passe devant ;
// si le ticket est retiré de Cuisine, sa ligne retouchée ne compte plus. Un ticket n'est pas compté s'il date d'avant le budget (depuis),
// ni si la même course a déjà été notée à la main (même jour, même montant, catégorie Courses).
export function avecTickets(depenses: Depense[], tickets: TicketLu[], depuis: string | null = null): Depense[] {
  const la = new Set(tickets.map((t) => ID_TICKET + t.id)), retouches = new Set(depenses.filter(estTicket).map((d) => d.id));
  const main = new Set(depenses.filter((d) => !estTicket(d) && d.cat === "courses").map((d) => `${d.jour}|${d.c}`));
  const lus = tickets.map(depenseDuTicket).filter((d): d is Depense => !!d && !retouches.has(d.id) && (!depuis || d.jour >= depuis) && !main.has(`${d.jour}|${d.c}`));
  return [...depenses.filter((d) => !estTicket(d) || la.has(d.id)), ...lus];
}

/* ---------- Entre nous : ce que chacun a avancé pour le foyer ---------- */

// Une dépense du foyer payée par l'un des deux avec son argent : le compte commun la lui doit, tant qu'elle n'est pas rendue.
export const avances = (depenses: Depense[], qui: Personne) => depenses.filter((d) => d.qui === qui && !d.rembourse).sort((a, b) => b.jour.localeCompare(a.jour) || b.cree - a.cree);
export const duA = (depenses: Depense[]): Record<Personne, number> => ({ moi: somme(avances(depenses, "moi")), elle: somme(avances(depenses, "elle")) });

/* ---------- Les échéances d'un jour, pour la journée et l'Agenda ---------- */

export interface Echeance { cle: string; titre: string; c: number; retard?: boolean }
// Le jour de l'année (MM-JJ) où tombe une date notée : un 29 février tombe le 28 les années qui n'en ont pas.
const tombeLe = (echeance: string, jour: string) => echeance === jour.slice(5) || (echeance === "02-29" && jour.slice(5) === "02-28" && new Date(Number(jour.slice(0, 4)), 1, 29).getMonth() !== 1);
// Ce qui tombe ce jour-là : les factures à payer (celles en retard aussi, si le jour est aujourd'hui) et les charges à l'année dont la date est notée.
// Une charge à l'année dont la facture est déjà suivie dans « À payer » (même jour, même montant, payée ou non) n'est pas dite deux fois.
export function echeancesDu(jour: string, today: string, apayer: APayer[], postes: Poste[]): Echeance[] {
  const factures = resteAPayer(apayer).filter((l) => l.echeance === jour || (jour === today && l.echeance < today))
    .map((l) => ({ cle: l.id, titre: l.titre, c: l.c, ...(l.echeance < today ? { retard: true } : {}) }));
  const suivies = new Set(apayer.filter((l) => l.echeance === jour).map((l) => l.c));
  const annuelles: Echeance[] = [];
  for (const p of postes) {
    if (p.sorte !== "foyer" || p.rythme !== "an" || !p.echeance || !tombeLe(p.echeance, jour)) continue;
    // Le montant du mois de budget où tombe le jour, sinon celui du mois du calendrier (un poste qui s'arrête au mois de budget suivant).
    const c = valeurDe(p, moisDe(jour)) ?? valeurDe(p, jour.slice(0, 7)) ?? 0;
    if (c > 0 && !suivies.has(c)) annuelles.push({ cle: p.id, titre: p.nom, c });
  }
  return [...factures, ...annuelles];
}

// Ce qui vient dans les 30 jours en plus des factures à payer (V2, BU2) : les charges à l'année dont la date est notée, et le prochain
// salaire (le jour où le mois suivant commence). Montrés avec « À payer », dans l'ordre des dates : une seule liste pour voir venir.
export interface Avenir { cle: string; jour: string; titre: string; c: number; entree?: true }
export function autresAVenir(postes: Poste[], apayer: APayer[], today: string, jours = 30): Avenir[] {
  const liste: Avenir[] = [];
  const factures = new Set(apayer.map((l) => l.id));
  for (let i = 0; i <= jours; i++) {
    const jour = plusJours(today, i);
    for (const e of echeancesDu(jour, today, apayer, postes)) if (!factures.has(e.cle)) liste.push({ cle: `${e.cle}|${jour}`, jour, titre: e.titre, c: e.c });
  }
  const suivant = plusMoisB(moisDe(today), 1), arrive = bornes(suivant).du, r = bilan(postes.filter((p) => !estTreizieme(p)), suivant).revenu;
  if (arrive > today && arrive <= plusJours(today, jours) && r.moi + r.elle > 0) liste.push({ cle: `salaires|${arrive}`, jour: arrive, titre: r.moi > 0 && r.elle > 0 ? "Les salaires" : "Le salaire", c: r.moi + r.elle, entree: true });
  return liste.sort((a, b) => a.jour.localeCompare(b.jour));
}

// Le résumé du matin : au plus deux phrases, ce qui tombe le jour raconté, puis ce qui traîne d'avant.
// avecPapiers false (la Maison est allumée) : les factures venues des Papiers (id « papier:… ») sont déjà dites par la Maison, on ne les redit pas.
// Le soir (demain), ce qui reste d'avant n'est pas dit « en retard » : il est simplement encore là.
export function matinBudget(apayer: APayer[], postes: Poste[], jour: string, demain = false, avecPapiers = false): string[] {
  // Toute la liste passe par echeancesDu, pour qu'une charge à l'année déjà suivie par une facture des Papiers ne soit pas dite en plus.
  const dues = echeancesDu(jour, jour, apayer, postes).filter((e) => avecPapiers || !e.cle.startsWith("papier:"));
  // seul : « à payer aujourd'hui » ; plusieurs : « choses à payer aujourd'hui ».
  const dire = (liste: Echeance[], seul: string, plusieurs: string) => {
    const total = liste.reduce((s, e) => s + e.c, 0);
    return liste.length === 1 ? `${liste[0].titre} (${chf(total)}) : ${seul}.`
      : `${liste.length} ${plusieurs} (${chf(total)}) : ${liste.slice(0, 3).map((e) => e.titre).join(", ")}${liste.length > 3 ? "…" : ""}.`;
  };
  const duJour = dues.filter((e) => !e.retard), avant = dues.filter((e) => e.retard);
  return [
    duJour.length ? dire(duJour, `à payer ${demain ? "demain" : "aujourd'hui"}`, `choses à payer ${demain ? "demain" : "aujourd'hui"}`) : "",
    avant.length ? dire(avant, demain ? "toujours à payer" : "en retard", demain ? "choses toujours à payer" : "choses en retard") : "",
  ].filter(Boolean);
}

/* ---------- Les comptes : les vrais soldes, notés à la main ---------- */

export type CompteSolde = "epargne" | "facture" | "commun";
export const COMPTES_SOLDE: CompteSolde[] = ["commun", "facture", "epargne"];
export interface Solde { id: string; compte: CompteSolde; c: number; jour: string; cree: number }
export function dernierSolde(soldes: Solde[], compte: CompteSolde): Solde | null {
  return soldes.filter((s) => s.compte === compte).sort((a, b) => b.jour.localeCompare(a.jour) || b.cree - a.cree)[0] ?? null;
}

// Les charges fixes du foyer d'un mois (pas les enveloppes, qui restent sur le compte jusqu'à la dépense), payées par un compte.
// Une charge est comptée comme sortie quand elle est cochée « payée », ou de toute façon une fois son mois passé.
export const chargesFixes = (postes: Poste[], mois: string, compte: Compte) =>
  postes.filter((p) => p.sorte === "foyer" && !p.cat && p.rythme === "mois" && (p.compte ?? "commun") === compte && (parMois(p, mois) ?? 0) > 0);
// Une charge fixe a une façon de se payer ; une enveloppe (« Courses ») est faite de dépenses, un virement n'est pas une facture.
export const aUnCanal = (p: Poste) => (p.sorte === "foyer" && !p.cat) || p.sorte === "perso";
export const CANAUX: Array<[Canal, string]> = [["ebill", "eBill"], ["permanent", "Ordre permanent"], ["qr", "QR-facture"], ["twint", "TWINT"], ["carte", "Carte"], ["lsv", "Prélèvement (LSV)"]];
export const nomCanal = (c: Canal) => CANAUX.find(([id]) => id === c)![1];
// Le dernier jour du prélèvement LSV⁺/BDD dans les banques suisses (SIX). Celui de PostFinance (CH-DD) continue.
export const FIN_LSV = "2028-09-30";
// Les charges fixes d'un mois, rangées par façon de payer : les prélèvements d'abord (il faudra les changer), puis celles qui restent à noter, à la fin.
export function parCanal(postes: Poste[], mois: string): Array<{ canal: Canal | null; postes: Poste[] }> {
  const charges = postes.filter((p) => aUnCanal(p) && (parMois(p, mois) ?? 0) > 0).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const ordre: Array<Canal | null> = ["lsv", ...CANAUX.map(([id]) => id).filter((id) => id !== "lsv"), null];
  return ordre.map((canal) => ({ canal, postes: charges.filter((p) => (p.canal ?? null) === canal) })).filter((g) => g.postes.length > 0);
}
export const estPayee = (p: Poste, mois: string) => !!p.payes?.[mois];

// Le solde d'un compte aujourd'hui, estimé à partir du dernier solde noté et de ce qu'Echo sait depuis :
// au début de chaque mois (le 25), les virements vers le commun, puis vers le compte facture et l'épargne ; les charges fixes ;
// les dépenses du compte commun ; les factures payées par ce compte ; une charge à l'année du compte facture le jour où elle tombe.
// null : aucun solde noté pour ce compte.
export interface Estime { c: number; note: Solde }
export function soldeEstime(compte: CompteSolde, soldes: Solde[], postes: Poste[], depenses: Depense[], apayer: APayer[], today: string): Estime | null {
  const note = dernierSolde(soldes, compte);
  if (!note) return null;
  let c = note.c;
  const apres = (j: string) => j > note.jour && j <= today, courant = moisDe(today);
  // Le jour où une charge fixe sort : celui où elle a été cochée, sinon le début de son mois une fois le mois passé.
  const sortie = (p: Poste, m: string) => p.payes?.[m] ?? (m < courant ? bornes(m).du : null);
  // Les mois commencés après le solde noté (le mois du solde : ses virements sont déjà dans le chiffre noté).
  for (let m = plusMoisB(moisDe(note.jour), 1); bornes(m).du <= today; m = plusMoisB(m, 1)) {
    const b = bilan(postes, m);
    if (compte === "commun") c += b.entree - b.parCompte.facture - b.epargne;
    else if (compte === "facture") c += b.parCompte.facture;
    else c += b.epargne;
  }
  // Les restes d'enveloppes envoyés à l'épargne (ou un dépassement pris dessus), le jour du choix.
  if (compte !== "facture") {
    for (const p of postes) for (const f of Object.values(p.fins ?? {})) {
      if (f.choix === "epargne" && apres(iso(new Date(f.quand)))) c += compte === "epargne" ? f.c : -f.c;
    }
  }
  // Les charges fixes sorties après le solde noté (une charge du mois du solde, pas cochée, est supposée déjà dans le chiffre noté).
  if (compte !== "epargne") {
    for (let m = moisDe(note.jour); bornes(m).du <= today; m = plusMoisB(m, 1)) {
      for (const p of chargesFixes(postes, m, compte)) { const j = sortie(p, m); if (j && apres(j)) c -= parMois(p, m) ?? 0; }
    }
  }
  if (compte === "commun") {
    c -= somme(depenses.filter((d) => d.qui === "commun" && apres(d.jour)));
    // « C'est rendu » dans Entre nous : le commun a remboursé ce que l'un de vous avait avancé.
    c -= somme(depenses.filter((d) => d.qui !== "commun" && d.rembourse && apres(d.rembourse)));
  }
  // Les factures de « À payer » payées depuis, par ce compte (une facture sans compte choisi n'est comptée nulle part).
  c -= apayer.filter((l) => l.paye && apres(l.paye) && l.compte === compte).reduce((x, l) => x + l.c, 0);
  // Les charges à l'année de ce compte, le jour où elles tombent (sauf si la même facture, même jour et même montant, est déjà dans À payer).
  // Une charge à l'année sans date n'est pas retirée : sa date se note dans la charge.
  if (compte !== "epargne") {
    for (const p of postes.filter((x) => x.sorte === "foyer" && x.rythme === "an" && (x.compte ?? "commun") === compte && x.echeance)) {
      for (let an = Number(note.jour.slice(0, 4)); an <= Number(today.slice(0, 4)); an++) {
        const jour = `${an}-${p.echeance}`, montant = valeurDe(p, moisDe(jour)) ?? 0;
        if (apres(jour) && !apayer.some((l) => l.echeance === jour && l.c === montant)) c -= montant;
      }
    }
  }
  return { c, note };
}

/* ---------- À payer : les factures que le module Maison (Papiers) passe au Budget ---------- */

export type Repete = "" | "mois" | "trimestre" | "an";
export const DOSSIERS = ["impots", "logement", "assurances", "sante", "vehicule", "abonnements", "autre"] as const;
export type Dossier = (typeof DOSSIERS)[number];
// papier : l'id du papier côté Maison. paye : false, ou le jour du paiement. compte : qui paie (c'est le Budget qui le fixe).
export interface APayer {
  id: string; titre: string; emetteur: string; c: number; echeance: string; repete: Repete; dossier: Dossier;
  papier?: string; paye: false | string; compte?: Compte | Personne; cree: number;
}
export const resteAPayer = (lignes: APayer[]) => lignes.filter((l) => !l.paye).sort((a, b) => a.echeance.localeCompare(b.echeance));

// La QR-facture suisse (V2, BU4) : le texte du code QR (« Swiss Payments Code », une valeur par ligne) donne le créancier, le montant
// et le message. Echo note la facture dans « À payer » et la rappelle : il ne paie jamais, et ne garde pas l'IBAN.
// ancienne : une adresse y est écrite à l'ancienne façon (type « K ») ; depuis le 14 novembre 2026, les banques peuvent refuser ce paiement (SIX).
// null : ce n'est pas une QR-facture. c null : montant libre (à écrire) ou facture en euros.
export interface QrFacture { creancier: string; c: number | null; monnaie: "CHF" | "EUR"; message: string; ancienne: boolean }
export function lireQrFacture(texte: string): QrFacture | null {
  const l = texte.replace(/\r\n?/g, "\n").split("\n").map((x) => x.trim());
  if (l[0] !== "SPC" || !/^02\d\d$/.test(l[1] ?? "") || l.length < 28 || !/^(CH|LI)[0-9A-Z]{19}$/.test((l[3] ?? "").replace(/\s/g, "").toUpperCase())) return null;
  const creancier = (l[5] ?? "").replace(/\s+/g, " ").slice(0, 60);
  const monnaie = l[19] === "EUR" ? "EUR" : l[19] === "CHF" ? "CHF" : null;
  if (!creancier || !monnaie) return null;
  const montant = /^\d{1,9}(\.\d{1,2})?$/.test(l[18] ?? "") ? Math.round(Number(l[18]) * 100) : null;
  return { creancier, c: monnaie === "CHF" && montant !== null && montant > 0 && montant <= MAX ? montant : null, monnaie, message: (l[29] ?? "").replace(/\s+/g, " ").slice(0, 80), ancienne: l[4] === "K" || l[20] === "K" };
}

/* ---------- Le point du mois : ce qui a été dépensé, ce qui reste, ce qui a changé ---------- */

// Tout est recalculé à chaque fois, comme le reste : rien n'est gardé. avant : la même chose le mois d'avant (null : le budget n'existait pas encore).
export interface Point {
  mois: string; fini: boolean; restants: number;
  depense: number; avant: number | null;
  cats: Array<{ cat: string; c: number; avant: number }>; // la plus grosse en tête ; celles du mois d'avant aussi, même à zéro ce mois
  enveloppes: Enveloppe[];
  reste: Deux; resteCommun: number; epargne: number; plaisir: number;
  aPayer: { nombre: number; c: number; retard: number }; // ce qui reste à payer jusqu'à la fin de ce mois (les retards compris)
  payees: number; // les factures payées pendant ce mois
  // Les lignes qui ne sont plus celles du mois d'avant. avant null : une nouvelle ligne ; apres null : une ligne arrêtée.
  changements: Array<{ id: string; nom: string; sorte: Sorte; qui?: Personne; avant: number | null; apres: number | null }>;
  aRendre: Deux;
}
export function pointDuMois(postes: Poste[], depenses: Depense[], apayer: APayer[], mois: string, today: string, categories: Categorie[] = []): Point {
  const { du, au } = bornes(mois), b = bilan(postes, mois), precedent = plusMoisB(mois, -1);
  const debut = debutBudget(postes), existait = !!debut && debut <= bornes(precedent).du;
  const ds = duMois(depenses, mois), dsAvant = existait ? duMois(depenses, precedent) : [];
  const parCat = (liste: Depense[]) => { const m = new Map<string, number>(); for (const d of liste) m.set(d.cat, (m.get(d.cat) ?? 0) + d.c); return m; };
  const ici = parCat(ds), la = parCat(dsAvant);
  const dus = resteAPayer(apayer).filter((l) => l.echeance <= au);
  const changements: Point["changements"] = [];
  for (const p of postes) {
    if (!existait) break; // le premier mois : rien à comparer
    const avant = valeurDe(p, precedent), apres = valeurDe(p, mois);
    // Une ligne posée à zéro (pas encore remplie) n'est pas une nouveauté, et une ligne à zéro qu'on arrête non plus.
    if (avant !== apres && (avant || apres)) changements.push({ id: p.id, nom: p.nom, sorte: p.sorte, ...(p.qui ? { qui: p.qui } : {}), avant, apres });
  }
  return {
    mois, fini: today > au, restants: avancee(mois, today).restants,
    depense: somme(ds), avant: existait ? somme(dsAvant) : null,
    cats: [...new Set([...ici.keys(), ...la.keys()])].map((cat) => ({ cat, c: ici.get(cat) ?? 0, avant: la.get(cat) ?? 0 })).sort((x, y) => y.c - x.c || y.avant - x.avant),
    enveloppes: enveloppes(postes, depenses, mois, categories).filter((e) => e.budget > 0 || e.depense > 0),
    reste: b.reste, resteCommun: b.resteCommun, epargne: b.epargne, plaisir: b.plaisir,
    aPayer: { nombre: dus.length, c: dus.reduce((s, l) => s + l.c, 0), retard: dus.filter((l) => l.echeance < today).length },
    payees: apayer.filter((l) => l.paye && l.paye >= du && l.paye <= au).length,
    changements, aRendre: duA(depenses),
  };
}

/* ---------- Ce qu'on peut encore dépenser par jour ---------- */

// Le reste d'une enveloppe divisé par les jours qui restent (aujourd'hui compris), au franc en dessous.
// null : rien à diviser (dépassée, vide, dernier jour, ou moins d'un franc par jour : on dit alors ce qui reste).
export function parJour(e: Enveloppe, restants: number): number | null {
  if (e.sansBudget || e.reste <= 0 || restants < 2) return null;
  const c = Math.floor(e.reste / restants / 100) * 100;
  return c > 0 ? c : null;
}
// Un seul chiffre en haut du mois en cours (V2, BU3) : ce qu'il reste à dépenser, toutes les enveloppes du quotidien réunies
// (ce qui entre, moins les charges fixes, moins l'épargne, moins ce qui est déjà dépensé). Ce qui est dépensé hors budget compte aussi.
// parJour : au franc en dessous, s'il reste au moins deux jours. fin : ce qu'il restera le dernier jour si le rythme continue
// (négatif : ce qu'il manquera) ; null avant le 5e jour. null : mois pas en cours, ou aucun budget du quotidien encore posé.
export interface ResteDuMois { reste: number; budget: number; depense: number; parJour: number | null; fin: number | null; au: string }
export function resteDuMois(postes: Poste[], depenses: Depense[], mois: string, today: string, categories: Categorie[] = []): ResteDuMois | null {
  const { du, au } = bornes(mois);
  if (today < du || today > au) return null;
  const { passes, total, restants } = avancee(mois, today);
  const auQuotidien = (cat: string) => { const p = porteur(postes, cat, mois); return !p || (p.rythme !== "an" && !aRemplir(p, mois)); };
  const envs = enveloppes(postes, depenses, mois, categories).filter((e) => auQuotidien(e.cat));
  const budget = envs.reduce((s, e) => s + e.budget, 0), depense = envs.reduce((s, e) => s + e.depense, 0), reste = budget - depense;
  // Un budget est posé, ou un dépassement repris du mois d'avant l'a déjà mangé (budget à zéro ou en dessous) : dans les deux cas, on le dit.
  if (!envs.some((e) => !e.sansBudget && (e.budget > 0 || e.reste < 0))) return null;
  const parJour = reste > 0 && restants >= 2 ? Math.floor(reste / restants / 100) * 100 : 0;
  const fin = passes >= 5 && passes < total ? budget - Math.round(((depense / passes) * total) / 100) * 100 : null;
  return { reste, budget, depense, parJour: parJour > 0 ? parJour : null, fin, au };
}

/* ---------- La clôture d'une année ---------- */

// L'année du budget va de Janvier à Décembre (du 25 décembre de l'année d'avant au 24 décembre) : Janvier ouvre l'année.
// La clôture résume les mois de l'année depuis le début du budget, jusqu'à aujourd'hui.
export interface Cloture {
  annee: string; mois: string[]; du: string; au: string; fini: boolean;
  depense: number; cats: Array<{ cat: string; c: number }>;
  revenu: number; epargne: number; plaisir: number;
  enveloppes: Array<{ cat: string; nom: string; tenus: number; mois: number }>; // les vraies enveloppes : combien de mois elles ont tenu
  plusCher: { mois: string; c: number } | null;
}
export function clotureAnnee(postes: Poste[], depenses: Depense[], annee: string, today: string, categories: Categorie[] = []): Cloture | null {
  const debut = debutBudget(postes);
  if (!debut) return null;
  const mois = Array.from({ length: 12 }, (_, i) => `${annee}-${z(i + 1)}`).filter((m) => bornes(m).au >= debut && bornes(m).du <= today);
  if (!mois.length) return null;
  const cats = new Map<string, number>(), env = new Map<string, { nom: string; tenus: number; mois: number }>();
  let depense = 0, revenu = 0, epargne = 0, plaisir = 0, finis = 0, plusCher: Cloture["plusCher"] = null;
  for (const m of mois) {
    const ds = duMois(depenses, m), c = somme(ds), b = bilan(postes, m), fini = today > bornes(m).au;
    depense += c; revenu += b.revenu.moi + b.revenu.elle; epargne += b.epargne; plaisir += b.plaisir;
    for (const d of ds) cats.set(d.cat, (cats.get(d.cat) ?? 0) + d.c);
    // Un demi 13e salaire mis de côté compte dans ce qui a été mis de côté.
    for (const p of postes) if (estTreizieme(p) && p.sorte === "perso") epargne += parMois(p, m) ?? 0;
    if (fini) finis++;
    if (fini && (!plusCher || c > plusCher.c)) plusCher = { mois: m, c };
    // Un mois à zéro (budget et dépense) ne compte pas ; un budget passé sous zéro par un dépassement reporté, si (et il n'a pas tenu).
    if (fini) for (const e of enveloppes(postes, depenses, m, categories)) {
      if (e.sansBudget || (e.budget === 0 && e.depense === 0)) continue;
      const x = env.get(e.cat) ?? { nom: e.nom, tenus: 0, mois: 0 };
      x.mois++; if (e.reste >= 0) x.tenus++;
      env.set(e.cat, x);
    }
  }
  // Les restes d'enveloppes envoyés à l'épargne (ou un dépassement pris dessus) à la fin des mois de l'année.
  // Le reste du plaisir envoyé à l'épargne n'est plus « pour le plaisir » : il ne compte qu'une fois.
  for (const p of postes) for (const [m, f] of Object.entries(p.fins ?? {})) {
    if (f.choix !== "epargne" || !mois.includes(m)) continue;
    epargne += f.c;
    if (f.c > 0 && (p.id === PART_PLAISIR || p.cat === "plaisir")) plaisir -= f.c; // un dépassement pris sur l'épargne ne gonfle pas le plaisir
  }
  const au = bornes(mois[mois.length - 1]).au;
  return {
    annee, mois, du: bornes(mois[0]).du, au, fini: today > au, depense,
    cats: [...cats].map(([cat, c]) => ({ cat, c })).sort((x, y) => y.c - x.c),
    revenu, epargne, plaisir, enveloppes: [...env].map(([cat, x]) => ({ cat, ...x })).sort((x, y) => y.mois - x.mois || x.nom.localeCompare(y.nom)),
    plusCher: finis > 1 ? plusCher : null,
  };
}

/* ---------- Echo prévient : le rythme des enveloppes, la fin du mois, Entre nous ---------- */

// Ce qu'une enveloppe aura dépensé à la fin du mois si le rythme continue. null : trop tôt (moins de 5 jours), mois fini, ou pas de budget.
export function projection(e: Enveloppe, mois: string, today: string): number | null {
  const { passes, total } = avancee(mois, today);
  if (e.sansBudget || e.budget <= 0 || passes < 5 || passes >= total) return null;
  return Math.round((e.depense / passes) * total / 100) * 100; // au franc près
}
// Le rythme est trop rapide quand la fin de mois prévue dépasse le budget d'au moins 5 %, sans être déjà dépassée.
export const tropVite = (e: Enveloppe, mois: string, today: string) => {
  const p = projection(e, mois, today);
  return p !== null && e.reste >= 0 && p > e.budget * 1.05 ? p : null;
};

// Une enveloppe dépassée les n mois finis d'avant : Echo propose un budget plus grand (arrondi à 10 francs au-dessus).
// Seulement pour une enveloppe financée par sa ligne du foyer, chaque mois (le Plaisir suit la part du reste, pas une ligne).
export interface Conseil { cat: string; nom: string; poste: string; budget: number; moyenne: number; propose: number }
export function enveloppesTropPetites(postes: Poste[], depenses: Depense[], mois: string, categories: Categorie[] = [], n = 3): Conseil[] {
  const debut = debutBudget(postes), avant = Array.from({ length: n }, (_, i) => plusMoisB(mois, -1 - i));
  if (!debut || bornes(avant[n - 1]).du < debut) return [];
  const passes = avant.map((m) => enveloppes(postes, depenses, m, categories));
  const conseils: Conseil[] = [];
  for (const e of enveloppes(postes, depenses, mois, categories)) {
    const ligne = vivants(postes, mois).find((p) => p.sorte === "foyer" && p.cat === e.cat);
    if (e.sansBudget || !ligne || ligne.rythme === "an") continue;
    const ces = passes.map((liste) => liste.find((y) => y.cat === e.cat));
    if (!ces.every((x) => x && !x.sansBudget && x.budget > 0 && x.reste < 0)) continue; // une ligne restée à zéro n'est pas « dépassée »
    // Proposé : ce qui a vraiment été dépensé en moyenne. Une fois le budget monté à ce niveau, le conseil se tait.
    const propose = Math.ceil(ces.reduce((s, x) => s + x!.depense, 0) / n / 1000) * 1000;
    if (propose <= e.budget) continue;
    conseils.push({ cat: e.cat, nom: e.nom, poste: ligne.id, budget: e.budget, moyenne: Math.round(ces.reduce((s, x) => s - x!.reste, 0) / n), propose });
  }
  return conseils;
}

// Entre nous : depuis combien de jours la plus vieille avance de quelqu'un attend (null : rien à rendre).
export function attenteEntreNous(depenses: Depense[], qui: Personne, jour: string): number | null {
  const liste = avances(depenses, qui);
  return liste.length ? ecartJours(liste[liste.length - 1].jour, jour) : null;
}

// Ce que le Budget ajoute au résumé du matin, après les factures. Chaque alerte a une clé : le résumé ne la redit pas un autre jour
// (voir ditsBudget dans index.ts), et une alerte manquée un jour sans résumé est dite au prochain.
// - la première semaine du mois de budget : le point du mois qui vient de finir, puis une enveloppe trop petite ;
// - une enveloppe qui a passé 80 % ou 100 %, ou qui va trop vite (une fois par mois) ;
// - Entre nous : une avance qui attend depuis 2 semaines, puis chaque semaine.
export interface Foyer { noms: Record<Personne, string>; proprio: Personne }
export interface Alerte { cle: string; texte: string }
export function alertesBudget(postes: Poste[], depenses: Depense[], categories: Categorie[], jour: string, f: Foyer): Alerte[] {
  if (!postes.length) return [];
  const mois = moisDe(jour), alertes: Alerte[] = [], debut = debutBudget(postes);
  const ds = depenses.filter((d) => d.jour <= jour);
  if (jour <= plusJours(bornes(mois).du, 6)) {
    const fini = plusMoisB(mois, -1);
    if (debut && bornes(fini).du >= debut) {
      const envs = enveloppes(postes, ds, fini, categories).filter((e) => !e.sansBudget && (e.budget > 0 || e.depense > 0));
      const depassees = envs.filter((e) => e.reste < 0);
      const total = somme(duMois(ds, fini));
      const choix = finsAChoisir(postes, ds, mois, categories).length ? " Le reste des enveloppes attend votre choix dans Budget." : "";
      alertes.push({ cle: `point:${fini}`, texte: `${nomMois(fini)} est fini : ${chf(total)} dépensés, ${!envs.length ? "le point est dans Budget" : !depassees.length ? "toutes les enveloppes ont tenu" : depassees.map((e) => `${e.nom} : ${chf(-e.reste)} de plus que prévu`).join(", ")}.${choix}` });
    }
    for (const c of enveloppesTropPetites(postes, ds, mois, categories).slice(0, 1)) {
      alertes.push({ cle: `conseil:${mois}:${c.cat}`, texte: `${c.nom} dépassé 3 mois de suite (${chf(c.moyenne)} de plus en moyenne) : passer son budget à ${chf(c.propose)} ? C'est dans Budget, en touchant l'enveloppe.` });
    }
  }
  const { restants } = avancee(mois, jour);
  for (const e of enveloppes(postes, ds, mois, categories)) {
    if (e.sansBudget || e.budget <= 0) continue;
    const part = e.depense / e.budget, vite = tropVite(e, mois, jour);
    if (part > 1) alertes.push({ cle: `100:${mois}:${e.cat}`, texte: `${e.nom} : ${chf(-e.reste)} de plus que prévu ce mois-ci, avec encore ${restants} jours.` });
    else if (part >= 0.8) alertes.push({ cle: `80:${mois}:${e.cat}`, texte: `${e.nom} : ${Math.floor(part * 100)} % du budget est parti, il reste ${chf(e.reste)} pour ${restants} jours.` });
    else if (vite !== null) alertes.push({ cle: `vite:${mois}:${e.cat}`, texte: `${e.nom} : à ce rythme, environ ${chf(vite)} à la fin du mois, pour un budget de ${chf(e.budget)}.` });
  }
  for (const q of [f.proprio, f.proprio === "moi" ? "elle" : "moi"] as Personne[]) {
    const jours = attenteEntreNous(ds, q, jour);
    if (jours === null || jours < 14) continue;
    const semaines = Math.floor(jours / 7);
    alertes.push({ cle: `nous:${q}:${avances(ds, q).at(-1)!.id}:${semaines}`, texte: `Entre nous : le compte commun ${q === f.proprio ? "te doit" : `doit à ${f.noms[q]}`} ${chf(duA(ds)[q])} depuis ${semaines} semaines.` });
  }
  return alertes;
}

/* ---------- Écrire et lire un montant ---------- */

const MAX = 100_000_000; // un million de francs : au-delà, ce n'est pas un montant de foyer
// Un poste « part » garde un pour cent, pas des centimes.
export const ecrire = (p: Pick<Poste, "sorte">, c: number) => (p.sorte === "part" ? `${c} %` : chf(c));

// 200000 → « 2 000 », 983 → « 9.83 » (les centimes seulement quand il y en a).
// Une seule façon d'écrire un montant : l'espace des milliers partout (une espace insécable normale : la fine se voyait à peine,
// « 3300 »), le point avant les centimes. chf : le montant exact, pour le détail (les centimes seulement s'il y en a).
// chfRond : les francs ronds, pour les grands chiffres (« Il te reste », le commun, les totaux).
export function chf(c: number): string {
  const n = Math.abs(Math.round(c)), francs = Math.floor(n / 100), cts = n % 100;
  const milliers = String(francs).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return (c < 0 && n > 0 ? "−" : "") + milliers + (cts ? "." + z(cts) : "");
}
export const chfRond = (c: number) => chf(Math.sign(c) * Math.round(Math.abs(c) / 100) * 100); // .5 s'arrondit pareil des deux côtés
// « 32.50 », « 32,5 », « 1'870 », « 2 000 » → des centimes. null si ce n'est pas un montant.
export function lireMontant(texte: string): number | null {
  const t = texte.replace(/[\s'’  ]/g, "").replace(",", ".").replace(/(chf|fr\.?|francs?)$/i, "");
  if (!/^\d{1,7}(\.\d{0,2})?$/.test(t)) return null;
  const c = Math.round(Number(t) * 100);
  return c <= MAX ? c : null; // le même plafond que pour ce qui arrive du foyer
}

/* ---------- Le premier jour : les lignes de départ, sans montant ---------- */

// Les ids sont fixes : les deux téléphones créent les mêmes lignes, sans doublon.
export interface Modele { id: string; nom: string; sorte: Sorte; qui?: Personne; compte?: Compte; cat?: string; c?: number }
export const DEPART: Modele[] = [
  { id: "revenu-moi", nom: "Salaire", sorte: "revenu", qui: "moi" },
  { id: "revenu-elle", nom: "Salaire", sorte: "revenu", qui: "elle" },
  { id: "virement-moi", nom: "Virement au compte commun", sorte: "virement", qui: "moi" },
  { id: "virement-elle", nom: "Virement au compte commun", sorte: "virement", qui: "elle" },
  { id: "loyer", nom: "Loyer", sorte: "foyer", compte: "commun" },
  { id: "courses", nom: "Courses", sorte: "foyer", compte: "commun", cat: "courses" },
  { id: "divers", nom: "Frais divers", sorte: "foyer", compte: "commun", cat: "divers" },
  { id: PART_PLAISIR, nom: "Part du plaisir", sorte: "part", c: 25 },
];

/* ---------- Ce qui arrive du foyer : on ne garde que les formes attendues ---------- */

const obj = (x: unknown) => (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
const txt = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
const nb = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const personne = (x: unknown): x is Personne => x === "moi" || x === "elle";
const JOUR_ISO = /^\d{4}-\d{2}-\d{2}$/, MOIS_ISO = /^\d{4}-(0[1-9]|1[0-2])$/;
const centimes = (x: unknown) => { const n = nb(x); return n !== null && Number.isInteger(n) && n >= 0 && n <= MAX ? n : null; };
const SORTES: Sorte[] = ["revenu", "perso", "virement", "foyer", "part"];

export function nettoyerPoste(x: unknown): Poste | null {
  const o = obj(x), id = txt(o.id, 80), nom = txt(o.nom, 60).trim(), sorte = SORTES.find((s) => s === o.sorte);
  if (!id || !nom || !sorte || !Array.isArray(o.valeurs)) return null;
  const qui = personne(o.qui) ? o.qui : undefined;
  if ((sorte === "revenu" || sorte === "perso" || sorte === "virement") && !qui) return null;
  const valeurs: Valeur[] = [];
  for (const brut of o.valeurs.slice(-200)) {
    const v = obj(brut), des = txt(v.des, 7), c = centimes(v.c);
    if (!MOIS_ISO.test(des) || c === null) continue;
    valeurs.push({ des, c, ...(v.une === true ? { une: true } : {}), quand: nb(v.quand) ?? 0, ...(personne(v.par) ? { par: v.par } : {}) });
  }
  if (!valeurs.length) return null;
  const fin = txt(o.fin, 7), echeance = txt(o.echeance, 5);
  return {
    id, nom, sorte, ...(qui && sorte !== "foyer" && sorte !== "part" ? { qui } : {}), ...(sorte === "foyer" ? { compte: o.compte === "facture" ? "facture" : "commun" } : {}),
    rythme: o.rythme === "an" ? "an" : "mois", ...(txt(o.groupe, 40).trim() ? { groupe: txt(o.groupe, 40).trim() } : {}), ...(txt(o.cat, 40) ? { cat: txt(o.cat, 40) } : {}),
    ...(txt(o.note, 200) ? { note: txt(o.note, 200) } : {}), ...(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(echeance) ? { echeance } : {}),
    ...(sorte === "foyer" && Number.isInteger(o.partage) && (o.partage as number) >= 0 && (o.partage as number) <= 100 ? { partage: o.partage as number } : {}),
    ...(CANAUX.some(([id]) => id === o.canal) ? { canal: o.canal as Canal } : {}),
    valeurs, ...(MOIS_ISO.test(fin) ? { fin } : {}), cree: nb(o.cree) ?? Date.now(),
    ...nettoyerFins(o.fins), ...nettoyerPayes(o.payes), ...(id === PART_PLAISIR ? nettoyerDebuts(o.debuts) : {}),
  };
}
function nettoyerPayes(x: unknown): { payes?: Record<string, string> } {
  const payes = Object.fromEntries(Object.entries(obj(x)).filter(([m, j]) => MOIS_ISO.test(m) && typeof j === "string" && JOUR_ISO.test(j)).slice(-36)) as Record<string, string>;
  return Object.keys(payes).length ? { payes } : {};
}
function nettoyerDebuts(x: unknown): { debuts?: Record<string, string> } {
  // Dans l'ordre des mois, un début qui ne tient pas avec ceux déjà gardés est laissé (pas de mois trop court ni de mois qui se chevauchent).
  const debuts: Record<string, string> = {};
  for (const [m, j] of Object.entries(obj(x)).filter(([m, j]) => MOIS_ISO.test(m) && typeof j === "string").sort(([a], [b]) => a.localeCompare(b)).slice(-36)) {
    if (debutsTiennent({ ...debuts, [m]: j as string })) debuts[m] = j as string;
  }
  return Object.keys(debuts).length ? { debuts } : {};
}
function nettoyerFins(x: unknown): { fins?: Record<string, Fin> } {
  const fins: Record<string, Fin> = {};
  for (const [mois, brut] of Object.entries(obj(x)).slice(-36)) {
    const f = obj(brut), c = nb(f.c);
    if (!MOIS_ISO.test(mois) || (f.choix !== "epargne" && f.choix !== "report") || c === null || !Number.isInteger(c) || Math.abs(c) > MAX) continue;
    fins[mois] = { choix: f.choix, c, quand: nb(f.quand) ?? 0, ...(personne(f.par) ? { par: f.par } : {}) };
  }
  return Object.keys(fins).length ? { fins } : {};
}
export function nettoyerDepense(x: unknown): Depense | null {
  const o = obj(x), id = txt(o.id, 80), jour = txt(o.jour, 10), c = centimes(o.c);
  if (!id || !JOUR_ISO.test(jour) || c === null || c === 0) return null;
  const rembourse = txt(o.rembourse, 10);
  return { id, jour, c, quoi: txt(o.quoi, 80).trim(), cat: txt(o.cat, 40) || "divers", qui: personne(o.qui) ? o.qui : "commun", cree: nb(o.cree) ?? Date.now(), ...(personne(o.qui) && JOUR_ISO.test(rembourse) ? { rembourse } : {}),
    ...(personne(o.pour) ? { pour: o.pour } : {}) };
}
export function nettoyerCategorie(x: unknown): Categorie | null {
  const o = obj(x), nom = txt(o.nom, 30).trim(), id = txt(o.id, 40);
  if (!nom || !id || id !== cleCategorie(nom)) return null;
  return { id, nom, cree: nb(o.cree) ?? Date.now() };
}
export function nettoyerSolde(x: unknown): Solde | null {
  const o = obj(x), id = txt(o.id, 80), jour = txt(o.jour, 10), c = centimes(o.c);
  const compte = COMPTES_SOLDE.find((k) => k === o.compte);
  if (!id || !JOUR_ISO.test(jour) || c === null || !compte) return null;
  return { id, compte, c, jour, cree: nb(o.cree) ?? Date.now() };
}
export function nettoyerAPayer(x: unknown): APayer | null {
  const o = obj(x), id = txt(o.id, 80), titre = txt(o.titre, 80).trim(), echeance = txt(o.echeance, 10), c = centimes(o.c), paye = txt(o.paye, 10);
  if (!id || !titre || !JOUR_ISO.test(echeance) || c === null) return null;
  const repete = (["mois", "trimestre", "an"] as const).find((r) => r === o.repete) ?? "";
  const compte = o.compte === "commun" || o.compte === "facture" || personne(o.compte) ? o.compte : undefined;
  return {
    id, titre, emetteur: txt(o.emetteur, 60).trim(), c, echeance, repete, dossier: DOSSIERS.find((d) => d === o.dossier) ?? "autre",
    ...(txt(o.papier, 80) ? { papier: txt(o.papier, 80) } : {}), paye: JOUR_ISO.test(paye) ? paye : false, ...(compte ? { compte } : {}), cree: nb(o.cree) ?? Date.now(),
  };
}

/* ---------- Le point du mois, fait à deux (V2, BU5) ---------- */

// Chacun dit « vu » quand il a regardé le point du mois ; rien d'autre n'est gardé. moi / elle : le jour où c'est vu.
export interface PointVu { mois: string; moi?: string; elle?: string }
export function nettoyerPointVu(x: unknown): PointVu | null {
  const o = obj(x), mois = txt(o.mois, 7);
  if (!/^\d{4}-\d{2}$/.test(mois)) return null;
  const moi = txt(o.moi, 10), elle = txt(o.elle, 10);
  return { mois, ...(JOUR_ISO.test(moi) ? { moi } : {}), ...(JOUR_ISO.test(elle) ? { elle } : {}) };
}
// Deux questions à se poser ensemble, tirées des chiffres du mois (jamais un reproche, jamais un nom) :
// 1. ce qui a bougé (une enveloppe dépassée, sinon la plus grosse hausse, sinon tout tient) ;
// 2. ce qui vient (une charge à l'année ou une facture le mois prochain, sinon une envie à prévoir).
export function questionsDuPoint(p: Point, cats: Map<string, string>, moisAvant: string, aVenir: string | null): [string, string] {
  const nom = (cat: string) => cats.get(cat) ?? cat;
  const depassee = p.enveloppes.filter((e) => !e.sansBudget && e.reste < 0).sort((a, b) => a.reste - b.reste)[0];
  const hausse = p.avant !== null && p.fini ? p.cats.filter((c) => c.c - c.avant >= 5000).sort((a, b) => (b.c - b.avant) - (a.c - a.avant))[0] : undefined;
  const un = depassee ? `${nom(depassee.cat)} : ${chf(-depassee.reste)} de plus que prévu. On ajuste l'enveloppe, ou on fait plus attention le mois prochain ?`
    : hausse ? `${nom(hausse.cat)} : ${chf(hausse.c - hausse.avant)} de plus qu'en ${moisAvant}. C'était prévu, ou ça vaut la peine d'en parler ?`
      : "Toutes les enveloppes tiennent. Ce qui reste, on le met de côté, ou on se fait plaisir ?";
  const deux = aVenir ? `Le mois prochain, il y a ${aVenir}. C'est prêt ?` : "Une envie ou un achat à prévoir pour le mois prochain ?";
  return [un, deux];
}
