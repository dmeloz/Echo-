import { toast } from "sonner";
import { db } from "../../data/db";
import { nouvelId } from "../../lib/dates";
import { ouvrirLecteur as ouvrirLecteurDe } from "../../lib/lecteurCodes";
import { cleDe, codeValide, lireQuantite, type CodeConnu, type Lieu, type Produit } from "./donnees";

// Le code-barres : l'appareil photo lit le code, Open Food Facts (base libre de produits) donne le nom et la taille.
// Seul le numéro du code part sur internet. Un code inconnu se nomme à la main, et ce téléphone s'en souvient.

const BASE = "https://world.openfoodfacts.org/api/v2/product/";
const propre = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");

export interface Trouve extends CodeConnu { connu: boolean }
export async function chercherProduit(code: string): Promise<Trouve> {
  const garde = await db.cuisine_codes.get(code);
  if (garde) return { ...garde, connu: true };
  const vide = { code, nom: "", qte: "", connu: false };
  if (!codeValide(code) || !navigator.onLine) return vide;
  try {
    const r = await fetch(`${BASE}${code}?fields=product_name_fr,product_name,quantity`, { signal: AbortSignal.timeout(8000) });
    const p = r.ok ? (await r.json())?.product : null;
    const nom = propre(p?.product_name_fr, 60) || propre(p?.product_name, 60);
    return nom ? { code, nom: nom.charAt(0).toUpperCase() + nom.slice(1), qte: propre(p?.quantity, 20), connu: true } : vide;
  } catch { return vide; }
}

// Ranger le produit scanné : un de plus s'il est déjà à cet endroit, sinon un nouveau produit. Annuler remet comme avant.
export async function rangerScanne(t: CodeConnu, lieu: Lieu) {
  const nom = t.nom.replace(/\s+/g, " ").trim().slice(0, 60), qte = lireQuantite(t.qte).qte;
  if (!nom) return;
  let avant: Produit | undefined, id = "", codeAvant: CodeConnu | undefined;
  const aCode = codeValide(t.code);
  await db.transaction("rw", db.cuisine_stock, db.cuisine_codes, async () => {
    avant = (await db.cuisine_stock.toArray()).find((p) => !p.repas && p.lieu === lieu && cleDe(p.nom) === cleDe(nom));
    // Un produit suivi et fini (V2, CU5) revient à un, sans compteur.
    if (avant) { id = avant.id; await db.cuisine_stock.update(id, { nb: avant.vide ? undefined : Math.min(99, (avant.nb ?? 1) + 1), reste: undefined, vide: undefined }); }
    else { id = nouvelId(); await db.cuisine_stock.add({ id, nom, lieu, ...(qte ? { qte } : {}), cree: Date.now() }); }
    if (aCode) { codeAvant = await db.cuisine_codes.get(t.code); await db.cuisine_codes.put({ code: t.code, nom, qte: qte ?? "" }); }
  });
  const ancien = avant, code = codeAvant;
  // Annuler retire l'unité que ce scan a ajoutée (pas celles scannées après), et rend au code le nom qu'il avait.
  toast(ancien ? `${nom} : un de plus au stock` : `${nom} : ajouté au stock`, { action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_stock, db.cuisine_codes, async () => {
    const p = await db.cuisine_stock.get(id);
    if (p && ancien?.vide) await db.cuisine_stock.put(ancien);
    else if (p && (p.nb ?? 1) > 1) await db.cuisine_stock.update(id, { nb: p.nb! - 1 > 1 || ancien?.nb ? p.nb! - 1 : undefined });
    else if (p && !ancien) await db.cuisine_stock.delete(id);
    if (aCode) { if (code) await db.cuisine_codes.put(code); else await db.cuisine_codes.delete(t.code); }
  }) } });
}

// Le lecteur de codes-barres des produits (src/lib/lecteurCodes.ts : celui du téléphone s'il existe, sinon la bibliothèque).
const FORMATS = ["ean_13", "ean_8", "upc_a"];
export const ouvrirLecteur = () => ouvrirLecteurDe(FORMATS);
