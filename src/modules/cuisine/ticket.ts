import { toast } from "sonner";
import { db } from "../../data/db";
import { auJour, nouvelId, plusJours } from "../../lib/dates";
import { preparerPhoto } from "../../lib/lecture";
import type { Personne } from "../../lib/types";
import { entetesIA } from "../../sync/client";
import { apresAchat, cleDe, devinerRayon, lireQuantite, nettoyerLecture, nomMagasin, type Article, type Habitude, type LectureTicket, type LigneTicket, type Produit, type Ticket } from "./donnees";

// Le ticket de caisse en photo : la photo part vers la fonction « lire-ticket » du projet Supabase, qui la fait lire
// par Claude (la photo n'est pas gardée). On vérifie la lecture à l'écran, puis « Ranger » remplit le stock,
// coche les courses achetées et garde le ticket (magasin, total, prix).

const ADRESSE = "https://ewqvgayhptfwbpkxsaij.supabase.co/functions/v1/lire-ticket";
const MESSAGES: Record<string, string> = {
  code: "Echo ne te reconnaît pas. Relie ce téléphone au foyer dans Réglages → Foyer.",
  limite: "Beaucoup de photos lues cette dernière heure. Réessaie un peu plus tard.",
  cle: "La lecture par photo n'est pas encore branchée : la clé de l'IA manque côté serveur.",
  image: "La photo n'a pas pu être lue. Reprends-la bien à plat, avec tout le ticket.",
  refus: "La photo n'a pas pu être lue. Essaie avec une autre photo.",
  occupe: "Le service est très demandé. Réessaie dans une minute.",
  lecture: "La lecture n'a pas abouti. Réessaie avec une photo plus nette.",
  long: "La lecture prend trop de temps. Réessaie, ou prends le ticket en deux photos.",
  perdu: "Cette lecture n'est plus disponible. Reprends le ticket en photo.",
  service: "Le service de lecture ne répond pas. Réessaie dans un moment.",
};
export class ErreurTicket extends Error {}

// La lecture en cours, notée sur le téléphone : si Echo est quitté avant la fin (l'iPhone le met en pause), le serveur finit seul
// et garde le résultat une heure. Au retour, on le reprend avec cette clé au lieu de refaire la photo.
interface EnCours { cle: string; quand: number; courses: string[] }
const GARDE = 45 * 60_000; // moins que l'heure du serveur
const vivantes = new Set<string>(); // les lectures que cette ouverture d'Echo mène déjà : elles ne sont pas « à reprendre »
export async function ticketEnAttente(now = Date.now()): Promise<EnCours | null> {
  const v = (await db.reglages.get("ticketEnCours"))?.valeur as Partial<EnCours> | undefined;
  if (!v || typeof v.cle !== "string" || typeof v.quand !== "number" || !Array.isArray(v.courses)) return null;
  if (vivantes.has(v.cle)) return null;
  if (now - v.quand > GARDE) { await db.reglages.delete("ticketEnCours"); return null; }
  return v as EnCours;
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function rendre(r: Response, corps: { erreur?: string } | null, courses: string[]): LectureTicket {
  if (!r.ok || !corps) throw new ErreurTicket(MESSAGES[corps?.erreur ?? ""] ?? MESSAGES.service);
  const lu = nettoyerLecture(corps, courses);
  if (!lu.lisible) throw new ErreurTicket(lu.remarque || "Je n'ai pas réussi à lire ce ticket. Reprends la photo bien à plat, avec tout le ticket.");
  return lu;
}

// Revenir chercher une lecture lancée plus tôt. Attend tant que le serveur lit encore (au plus trois minutes après le départ).
export async function reprendreTicket(en: EnCours, attente = 3000): Promise<LectureTicket> {
  vivantes.add(en.cle);
  try {
    const code = String((await db.reglages.get("codeEcho"))?.valeur ?? "").trim();
    for (let rates = 0; ;) {
      let r: Response | undefined;
      try { r = await fetch(ADRESSE, { method: "POST", headers: await entetesIA(code), body: JSON.stringify({ reprendre: en.cle }), signal: AbortSignal.timeout(20_000) }); }
      catch { if (++rates >= 4) throw new ErreurTicket("Pas de connexion avec Echo. Réessaie."); }
      if (r && r.status !== 202) {
        const corps = await r.json().catch(() => null);
        if (r.status === 404) throw new ErreurTicket(MESSAGES.perdu);
        return rendre(r, corps, en.courses);
      }
      if (r && Date.now() - en.quand > 180_000) throw new ErreurTicket(MESSAGES.long);
      await pause(attente);
    }
  } finally { await db.reglages.delete("ticketEnCours"); }
}

export async function lireTicket(fichier: File): Promise<LectureTicket> {
  if (!navigator.onLine) throw new ErreurTicket("Pas de connexion internet. La lecture du ticket a besoin du réseau.");
  const code = String((await db.reglages.get("codeEcho"))?.valeur ?? "").trim();
  // Ni relié au foyer ni code : le serveur refuserait. On le dit tout de suite, sans envoyer la photo.
  if (!code && !(await db.reglages.get("foyer"))?.valeur) throw new ErreurTicket(MESSAGES.code);
  let photo: { data: string; type: string };
  try { photo = await preparerPhoto(fichier); } catch { throw new ErreurTicket("La photo n'a pas pu être préparée. Réessaie."); }
  // La liste envoyée : ce qui reste à prendre, puis ce qui a été coché ces dernières heures (le ticket pris
  // après avoir tout coché relie quand même chaque produit à son article, pour le magasin habituel).
  const recent = Date.now() - 6 * 3600_000;
  const courses = (await db.cuisine_courses.toArray()).filter((a) => !a.fait || a.fait > recent).sort((a, b) => Number(!!a.fait) - Number(!!b.fait))
    .map((a) => a.nom.replace(/\s+/g, " ").trim()).slice(0, 80);
  const en: EnCours = { cle: crypto.randomUUID().replace(/-/g, ""), quand: Date.now(), courses };
  vivantes.add(en.cle);
  await db.reglages.put({ cle: "ticketEnCours", valeur: en });
  let r: Response;
  try {
    r = await fetch(ADRESSE, { method: "POST", headers: await entetesIA(code), body: JSON.stringify({ image: photo.data, type: photo.type, courses, suite: en.cle }), signal: AbortSignal.timeout(140_000) });
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") { await db.reglages.delete("ticketEnCours"); throw new ErreurTicket(MESSAGES.long); }
    // La connexion a été coupée (Echo quitté, réseau perdu) : la photo est peut-être arrivée, et le serveur lit alors seul.
    try { return await reprendreTicket(en); }
    catch (e2) { throw e2 instanceof ErreurTicket && e2.message === MESSAGES.perdu ? new ErreurTicket("Pas de connexion avec Echo. Réessaie.") : e2; }
  }
  await db.reglages.delete("ticketEnCours");
  return rendre(r, await r.json().catch(() => null), courses);
}

// Le jour du ticket : celui qui est écrit dessus s'il est plausible (pas dans le futur, pas plus vieux qu'un mois).
export const jourDuTicket = (lu: LectureTicket, now = new Date()) =>
  (lu.date && lu.date <= auJour(0, now) && lu.date >= auJour(-31, now) ? lu.date : auJour(0, now));

// Le total gardé : celui du ticket, ou la somme des lignes s'il était illisible.
const somme = (lignes: Array<{ prix: number }>) => Math.round(lignes.reduce((s, l) => s + l.prix, 0) * 100) / 100;

// Le même ticket déjà rangé ? (même magasin, même jour, même total)
export async function dejaRange(lu: LectureTicket, now = new Date()) {
  const jour = jourDuTicket(lu, now), total = lu.total || somme(lu.lignes);
  if (!total) return false;
  return (await db.cuisine_tickets.toArray()).some((t) => t.date === jour && t.total === total && cleDe(t.magasin) === cleDe(lu.magasin));
}

export interface Bilan { stock: number; coches: number }

// « Ranger » : les lignes gardées vont au stock (sauf « pas au stock »), leurs articles de la liste sont cochés,
// et le ticket est gardé. Un produit déjà au même endroit n'est pas doublé : sa date est rafraîchie. Annuler remet tout.
// finir : le ticket pris quand tout était coché finit aussi les courses (comme « Courses finies »), et le même Annuler le défait.
export async function rangerTicket(lu: LectureTicket, gardees: LigneTicket[], now = new Date(), finir = false): Promise<Bilan> {
  const jour = jourDuTicket(lu, now), quand = now.getTime();
  const neufs: Produit[] = [], anciens: Produit[] = [], coches: Article[] = [], finis: Article[] = [];
  const appris = new Map<string, Habitude | undefined>(); // les habitudes touchées, comme elles étaient avant
  let ticket: Ticket | undefined;
  await db.transaction("rw", [db.cuisine_stock, db.cuisine_courses, db.cuisine_tickets, db.cuisine_habitudes, db.reglages], async () => {
    const par = ((await db.reglages.get("proprio"))?.valeur as Personne | undefined) ?? "moi";
    const stock = await db.cuisine_stock.toArray();
    for (const [i, l] of gardees.entries()) {
      if (l.lieu === "aucun") continue;
      // La date estimée ne vaut que pour le frigo : rangé ailleurs d'un toucher, le produit n'en a plus.
      const avant = l.jours && l.lieu === "frigo" ? plusJours(jour, l.jours) : undefined;
      const present = [...stock, ...neufs].find((p) => p.lieu === l.lieu && cleDe(p.nom) === cleDe(l.nom));
      const q = lireQuantite(l.qte);
      if (!present) neufs.push({ id: nouvelId(), nom: l.nom, lieu: l.lieu, ...(avant ? { avant } : {}), ...q, cree: quand + i });
      // Déjà là : c'est du neuf, il est de nouveau plein et l'ancienne date ne vaut plus (remplacée par l'estimation, ou retirée).
      // Un produit qui se compte gagne les unités achetées.
      // (Deux lignes du même produit sur un ticket : la seconde part de ce que la première a laissé.)
      else {
        // Un produit suivi et fini (V2, CU5) revient de zéro : les unités achetées, pas une de plus.
        const nb = present.vide ? q.nb : present.nb || q.nb ? Math.min(99, (present.nb ?? 1) + (q.nb ?? 1)) : undefined;
        if (neufs.includes(present)) { if (nb) present.nb = nb; continue; }
        if (present.avant === avant && !present.reste && !present.vide && present.nb === nb) continue;
        if (!anciens.some((a) => a.id === present.id)) anciens.push({ ...present });
        const qte = present.qte ?? q.qte;
        await db.cuisine_stock.update(present.id, { avant, reste: undefined, vide: undefined, nb, ...(qte ? { qte } : {}) });
        Object.assign(present, { avant, reste: undefined, vide: undefined, nb, qte });
      }
    }
    await db.cuisine_stock.bulkAdd(neufs);
    const noms = new Set(gardees.map((l) => l.course).filter(Boolean));
    for (const a of await db.cuisine_courses.toArray()) {
      if (a.fait || !noms.delete(a.nom.replace(/\s+/g, " ").trim())) continue;
      coches.push(a);
      await db.cuisine_courses.update(a.id, { fait: quand, faitPar: par });
    }
    ticket = { id: nouvelId(), magasin: lu.magasin, date: jour, total: lu.total || somme(lu.lignes), monnaie: lu.monnaie,
      lignes: gardees.map(({ nom, qte, prix }) => ({ nom, qte, prix })), par, cree: quand };
    await db.cuisine_tickets.add(ticket);
    // Echo retient dans quel magasin chaque produit a été acheté (pour le mode « Au magasin »).
    const magasin = nomMagasin(lu.magasin);
    for (const l of magasin ? gardees : []) {
      const nom = l.course || l.nom, cle = cleDe(nom);
      if (!cle || appris.has(cle)) continue;
      const h = await db.cuisine_habitudes.get(cle);
      appris.set(cle, h);
      const ou = { ...h?.ou, [magasin]: (h?.ou?.[magasin] ?? 0) + 1 };
      await db.cuisine_habitudes.put(h ? { ...h, ou } : { cle, nom, qte: "", rayon: devinerRayon(nom), achats: [], refus: 0, ou });
    }
    // Les articles pris quittent la liste et comptent comme achats (rangerFaits, dans la même transaction).
    for (const a of finir ? await db.cuisine_courses.toArray() : []) {
      if (!a.fait) continue;
      const cle = cleDe(a.nom);
      if (!appris.has(cle)) appris.set(cle, await db.cuisine_habitudes.get(cle));
      await db.cuisine_habitudes.put(apresAchat(await db.cuisine_habitudes.get(cle), a));
      await db.cuisine_courses.delete(a.id);
      finis.push(a);
    }
  });
  const t = ticket!;
  const bouts = [neufs.length ? `${neufs.length} produit${neufs.length > 1 ? "s" : ""} au stock` : "", coches.length ? `${coches.length} article${coches.length > 1 ? "s" : ""} coché${coches.length > 1 ? "s" : ""}` : "", finis.length ? "courses finies" : ""].filter(Boolean);
  toast(bouts.length ? `Ticket rangé : ${bouts.join(", ")}.` : "Ticket gardé.", { duration: 8000, action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_stock, db.cuisine_courses, db.cuisine_tickets, db.cuisine_habitudes, async () => {
    await db.cuisine_tickets.delete(t.id);
    for (const [cle, h] of appris) { if (h) await db.cuisine_habitudes.put(h); else await db.cuisine_habitudes.delete(cle); }
    await db.cuisine_stock.bulkDelete(neufs.map((p) => p.id));
    await db.cuisine_courses.bulkPut(finis);
    for (const p of anciens) if (await db.cuisine_stock.get(p.id)) await db.cuisine_stock.put(p);
    // On ne décoche que ce que le ticket avait coché, et seulement si l'article est encore dans la liste.
    for (const a of coches) if ((await db.cuisine_courses.get(a.id))?.fait === quand) await db.cuisine_courses.update(a.id, { fait: null, faitPar: undefined });
  }) } });
  return { stock: neufs.length, coches: coches.length };
}
