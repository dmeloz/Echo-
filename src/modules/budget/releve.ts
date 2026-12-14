import { sansAccents } from "../../lib/dates";
import { CATS_BASE, chargesFixes, moisDe, parMois, resteAPayer, type APayer, type Categorie, type Compte, type Depense, type Poste } from "./donnees";

// Importer le relevé de la banque (V2, BU7) : le fichier téléchargé dans l'e-banking, CAMT.053 (le XML des banques suisses)
// ou un CSV. Echo n'y lit que les mouvements ; rien ne part de l'app, rien n'est gardé du fichier (ni IBAN, ni numéro de compte).
// Ensuite : les doublons sont mis de côté, les charges fixes et les factures reconnues se cochent, le reste se valide à la main.

export interface Mouvement { jour: string; c: number; sortie: boolean; texte: string }

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const propre = (s: string) => s.replace(/\s+/g, " ").trim();
const decoder = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// Un montant écrit à la suisse, à l'allemande ou à l'anglaise → centimes (signe gardé). null : illisible.
export function lireMontantReleve(s: string): number | null {
  let t = s.replace(/[\s'’  ]|CHF|EUR|Fr\.?/gi, "");
  if (!t) return null;
  const neg = /^-|-$|^\(.*\)$/.test(t);
  t = t.replace(/[-+()]/g, "");
  // Le dernier séparateur suivi de 1 ou 2 chiffres est la virgule décimale ; les autres sont des milliers.
  const m = /^(.*?)([.,](\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const entier = m[1].replace(/[.,]/g, ""), dec = (m[3] ?? "").padEnd(2, "0");
  if (!/^\d+$/.test(entier || "0") || !/^\d{2}$/.test(dec)) return null;
  const c = Number(entier || "0") * 100 + Number(dec);
  return Number.isSafeInteger(c) ? (neg ? -c : c) : null;
}
// « 31.12.2026 », « 31/12/2026 », « 2026-12-31 », « 31.12.26 » → AAAA-MM-JJ. null : illisible.
export function lireJourReleve(s: string): string | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{2}|\d{4})$/.exec(t.split(/\s/)[0]);
  if (!m) return null;
  const an = m[3].length === 2 ? `20${m[3]}` : m[3];
  const jour = `${an}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return JOUR.test(jour) && !Number.isNaN(Date.parse(jour)) ? jour : null;
}

// CAMT.053 : chaque <Ntry> est un mouvement. Les préfixes d'espace de noms sont acceptés (<camt:Ntry>).
function balise(xml: string, nom: string): string | null {
  const m = new RegExp(`<(?:\\w+:)?${nom}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nom}>`).exec(xml);
  return m ? m[1] : null;
}
function toutes(xml: string, nom: string): string[] {
  return [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nom}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nom}>`, "g"))].map((m) => m[1]);
}
const texteDe = (xml: string | null) => (xml ? propre(decoder(xml.replace(/<[^>]+>/g, " "))) : "");
export function lireCamt(xml: string): Mouvement[] {
  const res: Mouvement[] = [];
  for (const e of toutes(xml, "Ntry")) {
    const montant = balise(e, "Amt"), sens = texteDe(balise(e, "CdtDbtInd"));
    const date = balise(balise(e, "BookgDt") ?? "", "Dt") ?? balise(balise(e, "ValDt") ?? "", "Dt") ?? balise(balise(e, "BookgDt") ?? "", "DtTm");
    const c = montant ? lireMontantReleve(texteDe(montant)) : null, jour = date ? lireJourReleve(texteDe(date)) : null;
    if (c === null || !jour || (sens !== "DBIT" && sens !== "CRDT")) continue;
    // Le nom de l'autre partie d'abord (le magasin, le bailleur), puis le texte libre.
    const partie = texteDe(balise(balise(e, sens === "DBIT" ? "Cdtr" : "Dbtr") ?? "", "Nm"));
    const libre = [texteDe(balise(e, "Ustrd")), texteDe(balise(e, "AddtlNtryInf")), texteDe(balise(e, "AddtlTxInf"))].find(Boolean) ?? "";
    const texte = propre([partie, libre].filter(Boolean).join(" · ")).slice(0, 140);
    // Une écriture d'annulation (RvslInd) garde le sens de celle qu'elle annule : elle efface la première qui lui ressemble
    // (même sens, même montant) ; seule, elle compte dans l'autre sens (un achat rendu est une entrée).
    if (/<(?:\w+:)?RvslInd>\s*true/i.test(e)) {
      const i = res.findIndex((x) => x.sortie === (sens === "DBIT") && x.c === Math.abs(c));
      if (i >= 0) res.splice(i, 1);
      else res.push({ jour, c: Math.abs(c), sortie: sens !== "DBIT", texte });
      continue;
    }
    res.push({ jour, c: Math.abs(c), sortie: sens === "DBIT", texte });
  }
  return res;
}

// CSV : le séparateur le plus fréquent de la ligne d'en-tête ; les colonnes se trouvent par leur nom (fr, de, en).
function couper(ligne: string, sep: string): string[] {
  const res: string[] = [];
  let cur = "", dedans = false;
  for (let i = 0; i < ligne.length; i++) {
    const ch = ligne[i];
    if (ch === "\"") { if (dedans && ligne[i + 1] === "\"") { cur += "\""; i++; } else dedans = !dedans; }
    else if (ch === sep && !dedans) { res.push(cur); cur = ""; }
    else cur += ch;
  }
  res.push(cur);
  return res.map((x) => x.trim());
}
const COLONNES = {
  jour: /^(date|datum|buchungsdatum|booking date|date de comptabilisation|date comptable|valuta|valeur|date valeur|value date)/,
  montant: /^(montant|betrag|amount|montant chf|betrag chf)/,
  debit: /^(debit|debit chf|belastung|lastschrift|soll|sortie)/,
  credit: /^(credit|credit chf|gutschrift|haben|entree)/,
  texte: /^(libelle|texte|description|buchungstext|avisierungstext|details|beschreibung|mitteilung|communication|text|booking text|motif)/,
};
export function lireCsv(csv: string): Mouvement[] {
  const lignes = csv.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  // L'en-tête : la première ligne qui nomme une date et un montant (des banques mettent d'abord quelques lignes d'infos).
  for (let h = 0; h < Math.min(lignes.length, 25); h++) {
    const sep = [";", ",", "\t"].sort((a, b) => lignes[h].split(b).length - lignes[h].split(a).length)[0];
    const noms = couper(lignes[h], sep).map((n) => sansAccents(n).replace(/[^a-z ]/g, "").trim());
    const col = (re: RegExp) => noms.findIndex((n) => re.test(n));
    const j = col(COLONNES.jour), m = col(COLONNES.montant), d = col(COLONNES.debit), c = col(COLONNES.credit), t = col(COLONNES.texte);
    if (j < 0 || (m < 0 && d < 0)) continue;
    const res: Mouvement[] = [];
    for (const l of lignes.slice(h + 1)) {
      const v = couper(l, sep), jour = lireJourReleve(v[j] ?? "");
      if (!jour) continue;
      let c0: number | null = null;
      if (m >= 0) c0 = lireMontantReleve(v[m] ?? "");
      else {
        const deb = lireMontantReleve(v[d] ?? ""), cre = c >= 0 ? lireMontantReleve(v[c] ?? "") : null;
        c0 = deb ? -Math.abs(deb) : cre ? Math.abs(cre) : null;
      }
      if (!c0) continue;
      res.push({ jour, c: Math.abs(c0), sortie: c0 < 0, texte: propre(t >= 0 ? v[t] ?? "" : "").slice(0, 140) });
    }
    return res;
  }
  return [];
}
// Le fichier lu : XML → CAMT.053, sinon CSV. Seulement les mouvements plausibles (un franc à cent mille francs).
export function lireReleve(contenu: string): Mouvement[] {
  const lus = /<(?:\w+:)?(Document|BkToCstmrStmt)\b/.test(contenu) ? lireCamt(contenu) : lireCsv(contenu);
  return lus.filter((x) => x.c >= 1 && x.c <= 10_000_000).sort((a, b) => a.jour.localeCompare(b.jour));
}

/* ---------- Ce qu'Echo en fait ---------- */

// Les mots qui comptent d'un texte (4 lettres et plus, sans accents).
const mots = (s: string) => new Set(sansAccents(s).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((m) => m.length >= 4));
const unMotCommun = (a: string, b: string) => { const mb = mots(b); return [...mots(a)].some((m) => mb.has(m)); };
const ecartJours = (a: string, b: string) => Math.abs(Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86_400_000;

const MOTS_CATS: Array<[RegExp, string]> = [
  [/\b(migros|coop|denner|aldi|lidl|spar|volg|manor food|landi|boulangerie|primeur)\b/, "courses"],
  [/\b(restaurant|resto|pizzeria|cafe|bar|cinema|pathe|netflix|spotify|disney|mcdonald|burger|kebab|sushi|concert|ticketcorner)\b/, "plaisir"],
];
// La catégorie probable : celle d'une dépense passée au même nom, sinon des mots connus, sinon « Frais divers ».
export function devinerCategorie(texte: string, depenses: Depense[], categories: Categorie[]): string {
  const ids = new Set([...CATS_BASE, ...categories].map((c) => c.id));
  const passee = [...depenses].sort((a, b) => b.jour.localeCompare(a.jour)).find((d) => d.quoi && unMotCommun(d.quoi, texte) && ids.has(d.cat));
  if (passee) return passee.cat;
  const t = sansAccents(texte);
  return MOTS_CATS.find(([re]) => re.test(t))?.[1] ?? "divers";
}

export type Tri =
  | { sorte: "doublon"; m: Mouvement; avec: Depense }
  | { sorte: "charge"; m: Mouvement; poste: Poste; mois: string; nomOk: boolean }
  | { sorte: "facture"; m: Mouvement; facture: APayer }
  | { sorte: "depense"; m: Mouvement; cat: string }
  | { sorte: "entree"; m: Mouvement };

// Chaque mouvement trouve sa place, dans cet ordre : déjà noté (même montant, 3 jours au plus), une facture « à payer »
// (même montant, un mot du nom en commun), une charge fixe du mois pas encore cochée (même montant), sinon une dépense à valider.
// Une entrée d'argent (salaire, remboursement) est laissée de côté. Une ligne ne sert qu'une fois.
// compte : le compte du relevé (ses charges fixes seulement).
export function trierReleve(mvts: Mouvement[], depenses: Depense[], postes: Poste[], apayer: APayer[], categories: Categorie[], compte: Compte = "commun"): Tri[] {
  const prises = new Set<string>(), factures = new Set<string>(), charges = new Set<string>();
  const dues = resteAPayer(apayer);
  return mvts.map((m): Tri => {
    if (!m.sortie) return { sorte: "entree", m };
    const avec = depenses.find((d) => !prises.has(d.id) && d.c === m.c && ecartJours(d.jour, m.jour) <= 3);
    if (avec) { prises.add(avec.id); return { sorte: "doublon", m, avec }; }
    const facture = dues.find((l) => !factures.has(l.id) && l.c === m.c && (unMotCommun(l.titre + " " + l.emetteur, m.texte)) && ecartJours(l.echeance, m.jour) <= 45);
    if (facture) { factures.add(facture.id); return { sorte: "facture", m, facture }; }
    const mois = moisDe(m.jour);
    const candidats = chargesFixes(postes, mois, compte).filter((p) => !p.payes?.[mois] && !charges.has(`${p.id}|${mois}`) && parMois(p, mois) === m.c);
    const poste = candidats.find((p) => unMotCommun(p.nom, m.texte)) ?? (candidats.length === 1 ? candidats[0] : undefined);
    if (poste) { charges.add(`${poste.id}|${mois}`); return { sorte: "charge", m, poste, mois, nomOk: unMotCommun(poste.nom, m.texte) }; }
    return { sorte: "depense", m, cat: devinerCategorie(m.texte, depenses, categories) };
  });
}
