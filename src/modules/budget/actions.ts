import { toast } from "sonner";
import { db } from "../../data/db";
import { lirePostes } from "./calendrier";
import { auJour, nouvelId, sansAccents } from "../../lib/dates";
import type { Personne } from "../../lib/types";
import {
  CATS_BASE, DEPART, PART_PLAISIR, TREIZIEME, avecDebut, debutPossible, debutsTiennent, estTreizieme, jourLong, nomMois, plusMoisB, avances, toutesCategories, changer, chf, cleCategorie, ecrire, estTicket, somme, moisDe, nettoyerAPayer, poserDebuts, DEBUT, proposerVirements, valeurDe,
  type APayer, type Categorie, type ChoixTreizieme, type Changement, type ChoixFin, type Compte, type CompteSolde, type Depense, type Payeur, type Poste, type Rythme, type Solde, type Sorte,
} from "./donnees";

// Les gestes du module Budget sur ses propres tables. Tout ce qui change montre « Annuler ».

const annuler = (onClick: () => unknown) => ({ action: { label: "Annuler", onClick } });
const propre = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);
const memeNom = (a: string, b: string) => sansAccents(a).trim() === sansAccents(b).trim();

/* ---------- Le premier jour ---------- */

// Pose les lignes de départ qui manquent (sans montant : chacun les remplit en les touchant). Ne touche à rien de ce qui existe.
export async function commencer(now = new Date()): Promise<number> {
  await lirePostes(); // le calendrier des mois d'abord
  const des = moisDe(auJour(0, now)), quand = now.getTime();
  return db.transaction("rw", db.budget_postes, async () => {
    const la = new Set(await db.budget_postes.toCollection().primaryKeys());
    const nouveaux: Poste[] = DEPART.filter((m) => !la.has(m.id)).map((m, i) => ({
      id: m.id, nom: m.nom, sorte: m.sorte, ...(m.qui ? { qui: m.qui } : {}), ...(m.compte ? { compte: m.compte } : {}), rythme: "mois", ...(m.cat ? { cat: m.cat } : {}),
      valeurs: [{ des, c: m.c ?? 0, quand }], cree: quand + i,
    }));
    await db.budget_postes.bulkAdd(nouveaux);
    return nouveaux.length;
  });
}

/* ---------- Les postes ---------- */

export interface NouveauPoste { nom: string; sorte: Sorte; qui?: Personne; compte?: Compte; rythme?: Rythme; groupe?: string; cat?: string; c: number; des: string; par?: Personne; fin?: string }
// Ajouter une charge (ou un revenu). Le même nom, au même endroit, n'est pas doublé. Rend le poste, ou null.
export async function ajouterPoste(n: NouveauPoste): Promise<Poste | null> {
  const nom = propre(n.nom, 60);
  if (!nom) return null;
  const tous = await lirePostes();
  const deja = tous.find((p) => p.sorte === n.sorte && p.qui === n.qui && memeNom(p.nom, nom) && valeurDe(p, n.des) !== null);
  // Donner un budget à une catégorie qui a déjà une charge du même nom : cette charge devient son enveloppe (son montant ne change pas).
  if (deja && n.cat && n.sorte === "foyer" && !deja.cat) {
    await db.budget_postes.update(deja.id, { cat: n.cat });
    toast(`${deja.nom} : sert maintenant de budget à cette catégorie`, annuler(() => db.budget_postes.update(deja.id, { cat: undefined })));
    return { ...deja, cat: n.cat };
  }
  if (deja && !n.fin) { toast("C'est déjà dans la liste"); return null; } // une entrée d'un seul mois peut porter le nom d'une autre
  const quand = Date.now();
  const p: Poste = {
    id: nouvelId(), nom: nom[0].toUpperCase() + nom.slice(1), sorte: n.sorte, ...(n.qui && n.sorte !== "foyer" ? { qui: n.qui } : {}), ...(n.sorte === "foyer" ? { compte: n.compte ?? "commun" } : {}),
    rythme: n.rythme ?? "mois", ...(n.groupe ? { groupe: propre(n.groupe, 40) } : {}), ...(n.cat && n.sorte === "foyer" ? { cat: n.cat } : {}), ...(n.fin && n.fin > n.des ? { fin: n.fin } : {}), valeurs: [{ des: n.des, c: n.c, quand, ...(n.par ? { par: n.par } : {}) }], cree: quand,
  };
  await db.budget_postes.add(p);
  toast(`${p.nom} : ajouté`, annuler(() => db.budget_postes.delete(p.id)));
  return p;
}

// Changer une valeur : une nouvelle ligne datée s'ajoute, les mois d'avant ne bougent pas. « Annuler » remet le poste comme il était.
export async function changerValeur(id: string, x: Changement): Promise<boolean> {
  const avant = await db.budget_postes.get(id);
  if (!avant) return false;
  const apres = changer(avant, x);
  await db.budget_postes.put(apres);
  // On ne remet l'ancien état que si personne n'a rechangé le poste entre-temps.
  toast(`${avant.nom} : ${ecrire(avant, x.c)}`, annuler(async () => {
    const la = await db.budget_postes.get(id);
    if (la && JSON.stringify(la.valeurs) === JSON.stringify(apres.valeurs)) await db.budget_postes.put({ ...la, valeurs: avant.valeurs });
  }));
  return true;
}
// Revenir en arrière : retire la dernière valeur posée (il en reste toujours une).
export async function retirerDerniereValeur(id: string): Promise<boolean> {
  const p = await db.budget_postes.get(id);
  if (!p || p.valeurs.length < 2) return false;
  const derniere = p.valeurs.reduce((a, b) => (b.quand >= a.quand ? b : a));
  const reste = p.valeurs.filter((v) => v !== derniere);
  // Il doit rester une valeur durable, sinon le poste disparaîtrait de tous les mois.
  if (!reste.some((v) => !v.une)) return false;
  await db.budget_postes.put({ ...p, valeurs: reste });
  toast(`${p.nom} : revenu à la valeur d'avant`, annuler(() => db.budget_postes.put(p)));
  return true;
}
// Le virement de chacun, recalculé selon les salaires (même total). Posé comme n'importe quel changement, donc corrigible à la main ensuite.
export async function recalculerVirements(mois: string, par?: Personne): Promise<boolean> {
  const postes = await lirePostes();
  const v = proposerVirements(postes, mois);
  // Le virement de chacun : celui de départ s'il vit encore, jamais la part d'un 13e salaire envoyée au commun.
  const cibles = (["moi", "elle"] as const).map((q) => {
    const siens = postes.filter((p) => p.sorte === "virement" && p.qui === q && !estTreizieme(p) && valeurDe(p, mois) !== null);
    return siens.find((p) => p.id === `virement-${q}`) ?? siens[0];
  });
  if (!v || !cibles[0] || !cibles[1]) return false;
  const quand = Date.now();
  await db.budget_postes.bulkPut([changer(cibles[0], { c: v.moi, des: mois, par, quand }), changer(cibles[1], { c: v.elle, des: mois, par, quand })]);
  toast("Virements recalculés selon les salaires", annuler(() => db.budget_postes.bulkPut([cibles[0]!, cibles[1]!])));
  return true;
}
export const changerPoste = (id: string, x: Partial<Pick<Poste, "nom" | "compte" | "note" | "echeance" | "groupe" | "partage" | "canal">>) => db.budget_postes.update(id, x);
// Arrêter un poste à partir d'un mois : il reste dans les mois d'avant.
export async function arreterPoste(p: Poste, mois: string) {
  await db.budget_postes.update(p.id, { fin: mois });
  toast(`${p.nom} : arrêté`, annuler(() => db.budget_postes.update(p.id, { fin: p.fin })));
}

/* ---------- Les dépenses et les catégories ---------- */

export interface NouvelleDepense { c: number; quoi: string; cat: string; qui: Payeur; jour?: string; pour?: Personne }
// sansBruit : pour Echo, qui montre lui-même ce qu'il a fait et sait l'annuler.
export async function ajouterDepense(n: NouvelleDepense, now = new Date(), sansBruit = false): Promise<Depense | null> {
  if (!Number.isInteger(n.c) || n.c <= 0) return null;
  const d: Depense = { id: nouvelId(), jour: n.jour ?? auJour(0, now), c: n.c, quoi: propre(n.quoi, 80), cat: n.cat || "divers", qui: n.qui, cree: Date.now(), ...(n.pour ? { pour: n.pour } : {}) };
  await db.budget_depenses.add(d);
  if (!sansBruit) toast(`${d.quoi || "Dépense"} : ${chf(d.c)} CHF`, annuler(() => db.budget_depenses.delete(d.id)));
  return d;
}
export async function retirerDepense(d: Depense) {
  await db.budget_depenses.delete(d.id);
  toast(`${d.quoi || "Dépense"} : retiré`, annuler(() => db.budget_depenses.put(d)));
}
// Modifier une dépense déjà notée. Rien d'autre n'est gardé : tous les totaux (enveloppes, ce qui reste, Entre nous, le point du mois)
// sont recalculés depuis cette ligne. Un ticket de Cuisine garde son montant et son jour (ils viennent du ticket) : on change sa catégorie
// et qui l'a payé, sur sa ligne à lui. Changer qui a payé efface un remboursement noté (il concernait l'autre payeur).
// pour : null = pour vous deux (on retire la personne).
export type ChangementDepense = Partial<Pick<Depense, "c" | "quoi" | "cat" | "qui" | "jour">> & { pour?: Personne | null };
// Deux états d'une dépense, comparés champ par champ (l'ordre des clés peut changer après une synchro).
const CHAMPS_DEPENSE = ["jour", "c", "quoi", "cat", "qui", "rembourse", "pour"] as const;
const memeDepense = (a: Depense | undefined, b: Depense) => !!a && CHAMPS_DEPENSE.every((k) => a[k] === b[k]);
export async function modifierDepense(d: Depense, x: ChangementDepense): Promise<boolean> {
  const ticket = estTicket(d);
  // On part de la ligne telle qu'elle est maintenant (l'autre téléphone a pu la changer pendant que la feuille était ouverte).
  const avant = await db.budget_depenses.get(d.id);
  if (!avant && !ticket) { toast("Cette dépense a été retirée entre-temps"); return false; }
  const la = avant ?? d;
  const c = ticket || x.c === undefined ? la.c : x.c;
  if (!Number.isInteger(c) || c <= 0 || c > 100_000_000) return false;
  const jour = ticket || !x.jour ? la.jour : x.jour;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return false;
  const qui = x.qui ?? la.qui;
  // Un autre payeur ou un autre montant : ce qui avait été rendu ne correspond plus, la dépense revient dans Entre nous.
  const garderRendu = !!la.rembourse && qui === la.qui && c === la.c && qui !== "commun";
  const apres: Depense = {
    id: d.id, jour, c, quoi: ticket || x.quoi === undefined ? la.quoi : propre(x.quoi, 80), cat: x.cat || la.cat, qui, cree: la.cree,
    ...(garderRendu ? { rembourse: la.rembourse } : {}),
    ...((x.pour === undefined ? la.pour : x.pour) ? { pour: (x.pour === undefined ? la.pour : x.pour)! } : {}),
  };
  if (memeDepense(avant, apres)) return true;
  if (!avant && apres.qui === "commun" && apres.cat === d.cat && !apres.pour) return true; // un ticket laissé tel quel n'a pas besoin de sa ligne
  await db.budget_depenses.put(apres);
  // « Annuler » ne remet l'état d'avant que si la ligne n'a pas rechangé entre-temps.
  toast(`${apres.quoi || "Dépense"} : modifié`, annuler(async () => {
    if (!memeDepense(await db.budget_depenses.get(d.id), apres)) return;
    await (avant ? db.budget_depenses.put(avant) : db.budget_depenses.delete(d.id));
  }));
  return true;
}
// Qui paie une facture « À payer » (le compte commun, le compte facture, ou l'un des deux). C'est le Budget qui le fixe.
export async function changerCompteAPayer(id: string, compte: Compte | Personne) {
  const avant = await db.budget_apayer.get(id);
  if (!avant || avant.compte === compte) return;
  await db.budget_apayer.update(id, { compte });
  toast(`${avant.titre} : payé par un autre compte`, annuler(async () => {
    if ((await db.budget_apayer.get(id))?.compte !== compte) return;
    await db.budget_apayer.update(id, { compte: avant.compte });
  }));
}
// Le même payeur, le même montant, le même « rendu » (pour l'Annuler de « C'est rendu »).
const pareille = (a: Depense | undefined, b: Depense) => !!a && a.qui === b.qui && a.c === b.c && a.rembourse === b.rembourse;
// Entre nous : le compte commun a rendu à quelqu'un tout ce qu'il avait avancé. Les lignes venues d'un ticket sont gardées avec leur date de remboursement.
export async function rembourser(qui: Personne, toutes: Depense[], now = new Date()): Promise<number> {
  const dues = avances(toutes, qui), jour = auJour(0, now);
  if (!dues.length) return 0;
  const avant = await db.budget_depenses.bulkGet(dues.map((d) => d.id));
  const rendues = dues.map((d) => ({ ...d, rembourse: jour }));
  await db.budget_depenses.bulkPut(rendues);
  // « Annuler » ne touche qu'aux lignes restées telles que ce geste les a laissées.
  toast(`${chf(somme(dues))} CHF rendus`, annuler(() => db.transaction("rw", db.budget_depenses, async () => {
    for (const [i, d] of rendues.entries()) {
      if (!pareille(await db.budget_depenses.get(d.id), d)) continue;
      if (avant[i]) await db.budget_depenses.put(avant[i]!); else await db.budget_depenses.delete(d.id);
    }
  })));
  return dues.length;
}
// Créer une catégorie : elle est gardée pour le foyer. Une catégorie qui existe déjà est simplement rendue.
export async function ajouterCategorie(nom: string): Promise<Categorie | null> {
  const n = propre(nom, 30), id = cleCategorie(n);
  if (!n || !id) return null;
  const base = CATS_BASE.find((c) => c.id === id || memeNom(c.nom, n)); // « Frais divers » est la catégorie de base « divers »
  if (base) return base;
  const la = await db.budget_categories.get(id);
  if (la) return la;
  const c: Categorie = { id, nom: n[0].toUpperCase() + n.slice(1), cree: Date.now() };
  await db.budget_categories.add(c);
  return c;
}

// La catégorie qui porte déjà ce nom (« Frais divers » est la catégorie de base « divers », même si sa clé n'est pas celle du nom).
async function categorieDuNom(n: string): Promise<Categorie | undefined> {
  const toutes = toutesCategories(await db.budget_categories.toArray());
  return toutes.find((k) => memeNom(k.nom, n)) ?? toutes.find((k) => k.id === cleCategorie(n));
}
const capitale = (n: string) => n[0].toUpperCase() + n.slice(1);

// Renommer une catégorie créée. Un nom déjà pris par une autre catégorie les fond ensemble : ses dépenses (et son budget) passent à l'autre.
// Les trois catégories de base ne se renomment pas. Tout se défait avec « Annuler ».
export async function renommerCategorie(id: string, nom: string, now = new Date()): Promise<boolean> {
  const n = propre(nom, 30);
  if (!n || !cleCategorie(n) || CATS_BASE.some((b) => b.id === id)) return false;
  const autreCat = await categorieDuNom(n);
  if (autreCat && autreCat.id !== id) return fondre(id, autreCat.id, autreCat.nom, now);
  const vers = cleCategorie(n);
  if (vers === id) {
    const la = await db.budget_categories.get(id), nouveau = capitale(n);
    if (!la || la.nom === nouveau) return !!la;
    await db.budget_categories.update(id, { nom: nouveau });
    toast(`Catégorie renommée : ${nouveau}`, annuler(async () => {
      if ((await db.budget_categories.get(id))?.nom === nouveau) await db.budget_categories.update(id, { nom: la.nom });
    }));
    return true;
  }
  return fondre(id, vers, capitale(n), now);
}
// Retirer une catégorie créée : ses dépenses vont dans Frais divers.
export const retirerCategorie = (id: string, now = new Date()) => fondre(id, "divers", "Frais divers", now);

async function fondre(de: string, vers: string, nom: string, now: Date): Promise<boolean> {
  if (CATS_BASE.some((b) => b.id === de)) return false;
  const mois = moisDe(auJour(0, now));
  const fait = await db.transaction("rw", [db.budget_categories, db.budget_depenses, db.budget_postes], async () => {
    const ancienne = await db.budget_categories.get(de);
    if (!ancienne) return null;
    // Deux budgets encore actifs ne se fondent pas (une charge arrêtée ne compte plus).
    const actives = (await lirePostes()).filter((p) => valeurDe(p, mois) !== null);
    if (actives.some((p) => p.cat === de) && actives.some((p) => p.cat === vers)) return "deux budgets" as const;
    const existait = CATS_BASE.some((b) => b.id === vers) || !!(await db.budget_categories.get(vers));
    if (!existait) await db.budget_categories.add({ id: vers, nom, cree: Date.now() });
    const depenses = await db.budget_depenses.filter((d) => d.cat === de).primaryKeys();
    const lignes = await db.budget_postes.filter((p) => p.cat === de).primaryKeys();
    // Seulement le champ « cat » : le reste de chaque ligne (une valeur arrivée par la synchro) n'est pas réécrit.
    await db.budget_depenses.where("id").anyOf(depenses).modify({ cat: vers });
    await db.budget_postes.where("id").anyOf(lignes).modify({ cat: vers });
    await db.budget_categories.delete(de);
    return { ancienne, existait, depenses, lignes };
  });
  if (fait === "deux budgets") { toast("Les deux catégories ont un budget : arrête d'abord l'une des deux charges"); return false; }
  if (!fait) return false;
  const dit = vers === "divers" ? `${fait.ancienne.nom} : retirée, ses dépenses vont dans Frais divers` : `${fait.ancienne.nom} : maintenant « ${nom} »`;
  toast(dit, annuler(() => db.transaction("rw", [db.budget_categories, db.budget_depenses, db.budget_postes], async () => {
    // On ne remet que les lignes restées dans la catégorie d'arrivée (une ligne rechangée depuis garde son nouveau choix).
    await db.budget_depenses.where("id").anyOf(fait.depenses).and((d) => d.cat === vers).modify({ cat: de });
    await db.budget_postes.where("id").anyOf(fait.lignes).and((p) => p.cat === vers).modify({ cat: de });
    await db.budget_categories.put(fait.ancienne);
    if (!fait.existait && !(await db.budget_depenses.filter((d) => d.cat === vers).count())) await db.budget_categories.delete(vers);
  })));
  return true;
}

/* ---------- La fin du mois et les charges cochées ---------- */

// Le reste d'une enveloppe du mois fini : à l'épargne, ou reporté sur le mois suivant. Rechoisir remplace ; « Annuler » remet l'état d'avant
// si personne n'a rechoisi entre-temps.
export async function choisirFin(posteId: string, fini: string, choix: ChoixFin, c: number, par?: Personne): Promise<boolean> {
  const avant = await db.budget_postes.get(posteId);
  if (!avant || !Number.isInteger(c)) return false;
  const f = { choix, c, quand: Date.now(), ...(par ? { par } : {}) };
  await db.budget_postes.update(posteId, { fins: { ...avant.fins, [fini]: f } });
  toast(choix === "epargne" ? `${avant.nom} : ${c >= 0 ? "le reste va à l'épargne" : "le dépassement est pris sur l'épargne"}` : `${avant.nom} : ${c >= 0 ? "le reste passe au mois suivant" : "le dépassement est repris le mois suivant"}`, annuler(async () => {
    const la = await db.budget_postes.get(posteId);
    if (la?.fins?.[fini]?.quand !== f.quand) return;
    const { [fini]: _parti, ...reste } = la.fins;
    await db.budget_postes.update(posteId, { fins: Object.keys(reste).length ? reste : undefined });
  }));
  return true;
}
// Cocher (ou décocher) une charge fixe du foyer comme payée ce mois-ci.
export async function cocherCharge(posteId: string, mois: string, payee: boolean, now = new Date()): Promise<void> {
  const avant = await db.budget_postes.get(posteId);
  if (!avant || !!avant.payes?.[mois] === payee) return;
  const { [mois]: _ancien, ...autres } = avant.payes ?? {};
  const payes = payee ? { ...autres, [mois]: auJour(0, now) } : autres;
  await db.budget_postes.update(posteId, { payes: Object.keys(payes).length ? payes : undefined });
  if (payee) toast(`${avant.nom} : payé`, annuler(async () => {
    const la = await db.budget_postes.get(posteId);
    if (!la || la.payes?.[mois] !== payes[mois]) return;
    const { [mois]: _coche, ...reste } = la.payes ?? {}; // seulement ce mois : une coche d'un autre mois arrivée entre-temps reste
    await db.budget_postes.update(posteId, { payes: Object.keys(reste).length ? reste : undefined });
  }));
}

/* ---------- Démarrer un mois un autre jour ---------- */

// Le mois démarre le jour choisi (le salaire est arrivé plus tôt) ; le mois d'avant finit la veille. null : il revient au 25.
// Gardé sur la Part du plaisir, donc partagé entre les deux téléphones. Le jour doit rester proche du 25 (debutPossible)
// et chaque mois garde au moins 15 jours (debutsTiennent), aussi quand un début revient au 25. Rend false si ce n'est pas possible.
export async function demarrerMois(mois: string, jour: string | null, sansBruit = false): Promise<boolean> {
  const postes = await lirePostes();
  const porteur = postes.find((p) => p.id === PART_PLAISIR);
  if (!porteur || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mois) || (jour !== null && !debutPossible(mois, jour))) return false;
  const avant = porteur.debuts ?? {};
  const debuts = avecDebut(mois, jour, avant);
  if (!debutsTiennent(debuts)) return false;
  await db.budget_postes.update(PART_PLAISIR, { debuts: Object.keys(debuts).length ? debuts : undefined });
  poserDebuts([{ ...porteur, debuts }]);
  if (!sansBruit) toast(debuts[mois] ? `${nomMois(mois)} commence le ${jourLong(debuts[mois])}` : `${nomMois(mois)} commence le ${DEBUT}, comme d'habitude`, annuler(async () => {
    const la = await db.budget_postes.get(PART_PLAISIR);
    if (!la || la.debuts?.[mois] !== debuts[mois]) return; // quelqu'un a rechoisi entre-temps
    const remis = avecDebut(mois, avant[mois] ?? null, la.debuts ?? {});
    if (!debutsTiennent(remis)) return; // un autre mois a bougé depuis : l'ancien début ne tiendrait plus
    await db.budget_postes.update(PART_PLAISIR, { debuts: Object.keys(remis).length ? remis : undefined });
    poserDebuts([{ ...la, debuts: remis }]);
  }));
  return true;
}

/* ---------- Le demi 13e salaire ---------- */

// Le demi 13e salaire de l'un de vous, le mois où il arrive. Rien n'est ajouté avant que vous ayez choisi quoi en faire :
// « mois » : il s'ajoute à ce qui lui reste ce mois-là. « epargne » : il entre, et il est mis de côté aussitôt (ce qui lui reste ne bouge pas).
// « partage » : il entre, et la moitié part au compte commun (elle se partage entre épargne et plaisir comme le reste du commun).
// Chaque ligne ne vaut que ce mois-là ; « Annuler » les retire toutes.
export async function ajouterTreizieme(qui: Personne, c: number, mois: string, choix: ChoixTreizieme, par?: Personne): Promise<boolean> {
  if (!Number.isInteger(c) || c <= 0) return false;
  const quand = Date.now(), fin = plusMoisB(mois, 1), base = `${TREIZIEME}${nouvelId()}`;
  const ligne = (suffixe: string, nom: string, sorte: Sorte, montant: number, i: number): Poste => ({
    id: `${base}-${suffixe}`, nom, sorte, qui, rythme: "mois", valeurs: [{ des: mois, c: montant, quand, ...(par ? { par } : {}) }], fin, cree: quand + i,
  });
  const postes = [ligne("revenu", "Demi 13e salaire", "revenu", c, 0)];
  if (choix === "epargne") postes.push(ligne("epargne", "13e mis de côté", "perso", c, 1));
  if (choix === "partage") postes.push(ligne("commun", "13e au compte commun", "virement", Math.round(c / 2), 1));
  await db.budget_postes.bulkAdd(postes);
  toast(choix === "mois" ? "13e salaire ajouté au mois" : choix === "epargne" ? "13e salaire : mis de côté" : "13e salaire : la moitié va au commun",
    annuler(() => db.budget_postes.bulkDelete(postes.map((p) => p.id))));
  return true;
}

/* ---------- Les soldes ---------- */

export async function noterSolde(compte: CompteSolde, c: number, now = new Date()): Promise<Solde> {
  const s: Solde = { id: nouvelId(), compte, c, jour: auJour(0, now), cree: Date.now() };
  await db.budget_soldes.add(s);
  toast(`Solde noté : ${chf(c)} CHF`, annuler(() => db.budget_soldes.delete(s.id)));
  return s;
}

/* ---------- À payer : la porte d'entrée pour le module Maison (Papiers) ---------- */

// Maison garde le papier ; dès qu'il y a un montant à payer, il le passe ici. Le même id deux fois ne crée pas de doublon :
// la ligne est mise à jour, sans défaire un paiement déjà noté. Rend la ligne gardée, ou null si elle n'a pas la bonne forme.
// Le montant s'appelle « montant » dans la forme convenue avec Maison (des centimes entiers) ; « c » est accepté aussi.
export type LigneAPayer = Omit<APayer, "cree" | "paye" | "c"> & { c?: number; montant?: number; paye?: false | string };
export async function ajouterAPayer(ligne: LigneAPayer): Promise<APayer | null> {
  const propreLigne = nettoyerAPayer({ ...ligne, c: ligne.c ?? ligne.montant, paye: ligne.paye ?? false, cree: Date.now() });
  if (!propreLigne) return null;
  return db.transaction("rw", db.budget_apayer, async () => {
    const la = await db.budget_apayer.get(propreLigne.id);
    const garde: APayer = la ? { ...propreLigne, paye: la.paye || propreLigne.paye, compte: propreLigne.compte ?? la.compte, cree: la.cree } : propreLigne;
    await db.budget_apayer.put(garde);
    return garde;
  });
}
// Cocher une facture depuis l'écran : payée aujourd'hui, avec « Annuler ».
export async function payer(l: APayer, now = new Date()) {
  await marquerPaye(l.id, auJour(0, now));
  toast(`${l.titre} : payé`, annuler(() => marquerPaye(l.id, false)));
}
// Payé (avec son jour), ou plus payé.
export const marquerPaye = (id: string, jour: string | false = auJour(0)) => db.budget_apayer.update(id, { paye: jour });
// Pour arrêter un rappel côté Maison : false, ou le jour du paiement. Une ligne inconnue n'est pas payée.
export const estPaye = async (id: string): Promise<false | string> => (await db.budget_apayer.get(id))?.paye || false;
export const retirerAPayer = (id: string) => db.budget_apayer.delete(id);
// Retirer depuis l'écran une facture ajoutée à la main (une QR-facture scannée) : elle revient avec « Annuler ».
export async function retirerFacture(l: APayer) {
  await retirerAPayer(l.id);
  toast(`${l.titre} : retiré de la liste`, annuler(() => db.budget_apayer.put(l)));
}

// Le point du mois, fait à deux (V2, BU5) : « Vu pour moi ». Chacun le sien ; Annuler remet comme avant.
export async function voirPoint(mois: string, qui: Personne, now = new Date()) {
  const avant = await db.budget_points.get(mois);
  if (avant?.[qui]) return;
  await db.budget_points.put({ ...(avant ?? { mois }), [qui]: auJour(0, now) });
  toast("Noté : vu pour toi", annuler(async () => {
    const la = await db.budget_points.get(mois);
    if (!la) return;
    const reste = { ...la };
    delete reste[qui];
    await db.budget_points.put(reste);
  }));
}

/* ---------- Le relevé de la banque (V2, BU7) ---------- */

// Ce qu'on a gardé du relevé : les charges fixes et les factures payées (avec le jour du relevé), et les dépenses à ajouter.
// Tout s'écrit d'un coup, avec un seul « Annuler » qui remet chaque ligne touchée comme avant (et seulement elle).
export interface ChoixReleve {
  compte: Compte;
  charges: Array<{ posteId: string; mois: string; jour: string }>;
  factures: Array<{ id: string; jour: string }>;
  depenses: Array<{ c: number; quoi: string; cat: string; jour: string }>;
}
const combien = (n: number, un: string, plusieurs: string) => (n ? `${n} ${n > 1 ? plusieurs : un}` : "");
export async function noterReleve(x: ChoixReleve, now = new Date()): Promise<number> {
  const cochees: Array<{ posteId: string; mois: string; jour: string }> = [];
  const payees: Array<{ id: string; jour: string; compte: boolean }> = [];
  const ajoutees: Depense[] = [];
  const today = auJour(0, now);
  await db.transaction("rw", db.budget_postes, db.budget_apayer, db.budget_depenses, async () => {
    for (const ch of x.charges) {
      const p = await db.budget_postes.get(ch.posteId);
      if (!p || p.payes?.[ch.mois] || ch.jour > today) continue;
      await db.budget_postes.update(p.id, { payes: { ...(p.payes ?? {}), [ch.mois]: ch.jour } });
      cochees.push(ch);
    }
    for (const f of x.factures) {
      const l = await db.budget_apayer.get(f.id);
      if (!l || l.paye || f.jour > today) continue;
      // Le compte du relevé devient celui de la facture si elle n'en avait pas (le solde estimé en tient compte).
      await db.budget_apayer.update(l.id, { paye: f.jour, ...(l.compte ? {} : { compte: x.compte }) });
      payees.push({ id: l.id, jour: f.jour, compte: !l.compte });
    }
    for (const d of x.depenses) {
      if (!Number.isInteger(d.c) || d.c <= 0 || d.jour > today) continue;
      ajoutees.push({ id: nouvelId(), jour: d.jour, c: d.c, quoi: propre(d.quoi, 80), cat: d.cat || "divers", qui: "commun", cree: Date.now() });
    }
    await db.budget_depenses.bulkAdd(ajoutees);
  });
  const n = cochees.length + payees.length + ajoutees.length;
  if (!n) return 0;
  const dit = [combien(cochees.length, "charge payée", "charges payées"), combien(payees.length, "facture payée", "factures payées"), combien(ajoutees.length, "dépense ajoutée", "dépenses ajoutées")].filter(Boolean);
  toast(`Relevé noté : ${dit.length > 1 ? `${dit.slice(0, -1).join(", ")} et ${dit[dit.length - 1]}` : dit[0]}`, { duration: 8000, ...annuler(() => db.transaction("rw", db.budget_postes, db.budget_apayer, db.budget_depenses, async () => {
    for (const ch of cochees) {
      const la = await db.budget_postes.get(ch.posteId);
      if (la?.payes?.[ch.mois] !== ch.jour) continue; // décochée ou recochée entre-temps : on n'y touche pas
      const { [ch.mois]: _coche, ...reste } = la.payes;
      await db.budget_postes.update(ch.posteId, { payes: Object.keys(reste).length ? reste : undefined });
    }
    for (const f of payees) {
      if ((await db.budget_apayer.get(f.id))?.paye !== f.jour) continue;
      await db.budget_apayer.update(f.id, { paye: false, ...(f.compte ? { compte: undefined } : {}) });
    }
    await db.budget_depenses.bulkDelete(ajoutees.map((d) => d.id));
  })) });
  return n;
}
