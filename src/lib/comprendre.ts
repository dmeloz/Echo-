import { auJour, sansAccents, z } from "./dates";
import { autre, type Etape, type Niveau, type Personne, type Qui, type Repete } from "./types";

// Comprendre une phrase sans IA : le jour, l'heure, pour qui, la répétition.
// L'assistant IA prendra le relais plus tard, pour les phrases plus libres.
// evt, fin et etapes ne viennent que d'une proposition de l'assistant Echo (pour « Modifier »).
export interface Compris { titre: string; jour: string; heure: string; qui: Qui; repete: Repete; niveau: Niveau | null; evt?: boolean; fin?: string; etapes?: Etape[]; soir?: boolean; lus?: Lus }
// V2 (AU4) : ce qui a été lu dans la phrase, mot pour mot (« mardi », « 9 h », « pour Sarah »), pour le montrer pendant la frappe.
// Toucher un morceau lu le remet dans le texte : on rappelle comprendre() avec ce morceau dans « ignorer ».
export type Lecture = "repete" | "jour" | "heure" | "qui" | "niveau";
export type Lus = Partial<Record<Lecture, string>>;
// Ce qui part dans une tâche : sans les mots lus (ils ne servent qu'à l'écran).
export const sansLus = ({ lus: _lus, ...c }: Compris): Omit<Compris, "lus"> => c;

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const echapperRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function comprendre(texte: string, noms: { moi: string; elle: string }, now = new Date(), proprio: Personne = "moi", ignorer: ReadonlySet<Lecture> = new Set()): Compris {
  let reste = " " + texte.normalize("NFC") + " ";
  // Entre guillemets, le texte reste tel quel (« Lire "Demain les chiens" ») : on cherche dans un masque où ces lettres sont cachées.
  let masque = reste.replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, (g) => g[0] + "·".repeat(g.length - 2) + g.at(-1));
  const r: Compris = { titre: "", jour: auJour(0, now), heure: "", qui: proprio, repete: "", niveau: null };
  const lus: Lus = {};
  // On cherche sans accents ; on coupe le même morceau dans le texte d'origine (mêmes positions).
  const trouve = (re: RegExp) => re.exec(sansAccents(masque));
  const couper = (m: RegExpExecArray, quoi: Lecture) => {
    const mot = reste.slice(m.index, m.index + m[0].length).replace(/\s+/g, " ").trim();
    lus[quoi] = lus[quoi] ? `${lus[quoi]} ${mot}` : mot;
    const sans = (x: string) => x.slice(0, m.index) + " " + x.slice(m.index + m[0].length);
    reste = sans(reste); masque = sans(masque);
  };
  let m: RegExpExecArray | null;
  const lit = (q: Lecture) => !ignorer.has(q);

  if (!lit("repete")) { /* lu comme du texte */ }
  else if ((m = trouve(/\s(tous les jours|chaque jour)\b/))) { r.repete = "jour"; couper(m, "repete"); }
  else if ((m = trouve(/\s(toutes les (2|deux) semaines|une semaine sur deux)\b/))) { r.repete = "2semaines"; couper(m, "repete"); }
  else if ((m = trouve(/\s(toutes les semaines|chaque semaine)\b/))) { r.repete = "semaine"; couper(m, "repete"); }
  else if ((m = trouve(/\s(tous les mois|chaque mois)\b/))) { r.repete = "mois"; couper(m, "repete"); }
  else if ((m = trouve(/\s(tous les ans|chaque annee)\b/))) { r.repete = "an"; couper(m, "repete"); }

  if (!lit("jour")) { /* lu comme du texte */ }
  else if ((m = trouve(/\s(apres[- ]demain)\b/))) { r.jour = auJour(2, now); couper(m, "jour"); }
  else if ((m = trouve(/\sdemain\b/))) { r.jour = auJour(1, now); couper(m, "jour"); }
  else if ((m = trouve(/\saujourd'?hui\b/))) { couper(m, "jour"); }
  else if ((m = trouve(/\s(chaque |tous les |ce |le )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?( prochain)?\b/))) {
    const cible = JOURS.indexOf(m[2]);
    let n = (cible - now.getDay() + 7) % 7;
    if (m[1] === "chaque " || m[1] === "tous les ") { r.repete = "semaine"; }
    else if (n === 0) n = 7;
    r.jour = auJour(n, now); couper(m, "jour");
  }

  if (!lit("heure")) { /* lu comme du texte */ }
  else if ((m = trouve(/\s(?:a |vers |pour )?(\d{1,2})\s?(?:h(?:eures?)?|:)\s?(\d{2})?(?!\d)/)) && +m[1] < 24 && +(m[2] || 0) < 60) {
    r.heure = `${z(+m[1])}:${z(+(m[2] || 0))}`; couper(m, "heure");
  } else if ((m = trouve(/\s(?:a )?midi\b/))) { r.heure = "12:00"; couper(m, "heure"); }
  else if ((m = trouve(/\sce matin\b/))) { r.heure = "09:00"; couper(m, "heure"); }
  else if ((m = trouve(/\scet apres[- ]midi\b/))) { r.heure = "14:00"; couper(m, "heure"); }
  // « Ce soir » (V2, AU3) : le panier du soir, sans heure inventée. Seulement pour aujourd'hui.
  else if (r.jour === auJour(0, now) && (m = trouve(/\sce soir\b/))) { r.soir = true; couper(m, "heure"); }

  const elle = echapperRe(sansAccents(noms.elle || "sarah")), moi = echapperRe(sansAccents(noms.moi || "melo"));
  if (!lit("qui")) { /* lu comme du texte */ }
  else if ((m = trouve(/\s(pour nous|nous deux|tous les deux|ensemble|a deux)\b/))) { r.qui = "nous"; couper(m, "qui"); }
  else if ((m = trouve(new RegExp(`\\s(pour ${elle})\\b`)))) { r.qui = "elle"; couper(m, "qui"); }
  else if ((m = trouve(new RegExp(`\\s(pour ${moi})\\b`)))) { r.qui = "moi"; couper(m, "qui"); }
  else if ((m = trouve(/\s(pour moi)\b/))) { r.qui = proprio; couper(m, "qui"); }
  else if ((m = trouve(/\s(pour elle|pour lui)\b/))) { r.qui = autre(proprio); couper(m, "qui"); }

  if (lit("niveau")) {
    if ((m = trouve(/\s(urgent|important)\b/))) { r.niveau = 2; couper(m, "niveau"); }
    if (/!\s*$/.test(masque)) { r.niveau = 2; lus.niveau ??= "!"; reste = reste.replace(/!+\s*$/, " "); }
  }

  let titre = reste.replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "").trim();
  titre = titre.charAt(0).toUpperCase() + titre.slice(1);
  r.titre = titre || texte.trim();
  if (Object.keys(lus).length) r.lus = lus;
  return r;
}
