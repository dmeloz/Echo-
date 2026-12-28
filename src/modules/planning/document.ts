import { db } from "../../data/db";
import type { Brouillon } from "../../data/actions";
import { sansAccents } from "../../lib/dates";
import { ErreurLecture, preparerDocument } from "../../lib/lecture";
import type { Qui, Tache } from "../../lib/types";
import { entetesIA } from "../../sync/client";
import type { DocumentLu, LigneLue } from "../../../supabase/functions/lire-agenda/nettoyer";

// Un document (photo, PDF, texte collé) devient des lignes d'Agenda : la fonction « lire-agenda » y relève les dates, on les vérifie
// à l'écran, puis on ajoute celles qu'on garde. Le document n'est gardé nulle part.
const ADRESSE = "https://ewqvgayhptfwbpkxsaij.supabase.co/functions/v1/lire-agenda";
export const MAX_TEXTE = 12_000;
const MESSAGES: Record<string, string> = {
  code: "Echo ne te reconnaît pas. Relie ce téléphone au foyer dans Réglages → Foyer.",
  limite: "Beaucoup de documents lus cette dernière heure. Réessaie un peu plus tard.",
  cle: "La lecture n'est pas encore branchée : la clé de l'IA manque côté serveur.",
  image: "Ce document n'a pas pu être lu. Essaie avec une photo bien à plat, ou un PDF sans mot de passe.",
  gros: "Ce document est trop long. Garde seulement les pages utiles (20 au plus).",
  refus: "Ce document n'a pas pu être lu. Essaie avec un autre.",
  occupe: "Le service est très demandé. Réessaie dans une minute.",
  lecture: "La lecture n'a pas abouti. Réessaie, ou envoie moins de pages à la fois.",
  long: "La lecture prend trop de temps. Réessaie avec moins de pages.",
  service: "Le service de lecture ne répond pas. Réessaie dans un moment.",
};

export async function lireDocument(source: File | string): Promise<DocumentLu> {
  if (!navigator.onLine) throw new ErreurLecture("Pas de connexion internet. La lecture a besoin du réseau.");
  const code = String((await db.reglages.get("codeEcho"))?.valeur ?? "").trim();
  // Ni relié au foyer ni code : le serveur refuserait. On le dit tout de suite, sans envoyer le document.
  if (!code && !(await db.reglages.get("foyer"))?.valeur) throw new ErreurLecture(MESSAGES.code);
  let corps: object;
  if (typeof source === "string") corps = { texte: source };
  else {
    try { const d = await preparerDocument(source); corps = { document: d.data, type: d.type }; }
    catch (e) { throw e instanceof ErreurLecture ? e : new ErreurLecture("Ce fichier n'a pas pu être ouvert. Choisis une photo ou un PDF."); }
  }
  let r: Response;
  try {
    r = await fetch(ADRESSE, { method: "POST", headers: await entetesIA(code), body: JSON.stringify(corps), signal: AbortSignal.timeout(150_000) });
  } catch (e) {
    throw new ErreurLecture(e instanceof DOMException && e.name === "TimeoutError" ? MESSAGES.long : "Pas de connexion avec Echo. Réessaie.");
  }
  const lu = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(lu?.lignes)) throw new ErreurLecture(MESSAGES[lu?.erreur] ?? MESSAGES.service);
  return lu as DocumentLu;
}

// Déjà dans l'Agenda ? Le même jour, un titre qui dit la même chose, et pas une autre heure.
const cle = (s: string) => sansAccents(s).replace(/[^a-z0-9]+/g, " ").trim();
export function dejaLa(l: Pick<LigneLue, "titre" | "jour" | "heure">, taches: Array<Pick<Tache, "titre" | "jour" | "heure">>) {
  const a = cle(l.titre);
  return !!a && taches.some((t) => {
    if (t.jour !== l.jour || (t.heure && l.heure && t.heure !== l.heure)) return false;
    const b = cle(t.titre);
    return a === b || (Math.min(a.length, b.length) >= 4 && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)));
  });
}

export interface Ligne extends LigneLue { id: number; garde: boolean; qui: Qui }
// Cochées au départ : tout, sauf ce qui est passé ou déjà dans l'Agenda.
export const lignesDe = (lu: DocumentLu, taches: Tache[], today: string, qui: Qui): Ligne[] =>
  lu.lignes.map((l, id) => ({ ...l, id, qui, garde: (l.jusquau || l.jour) >= today && !dejaLa(l, taches) }));

// Corriger une ligne : ce qu'on a écrit soi-même n'est plus « à vérifier » ; une fin qui ne suit plus le début disparaît.
export function corriger(l: Ligne, x: Partial<Pick<Ligne, "titre" | "jour" | "heure">>): Ligne {
  const n = { ...l, ...x, sur: x.jour !== undefined || x.heure !== undefined ? true : l.sur };
  return { ...n, fin: n.heure && n.fin > n.heure ? n.fin : "", jusquau: n.jusquau > n.jour ? n.jusquau : "" };
}

const jourLong = (j: string) => new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
// Ce qui dure plusieurs jours et a déjà commencé se pose aujourd'hui : l'Agenda ne montre plus les jours passés.
export function brouillonDe(l: Ligne, today: string): Brouillon {
  const rdv = l.genre === "rendez_vous", enCours = l.jour < today && l.jusquau >= today;
  const note = [l.lieu && `Lieu : ${l.lieu}`, l.jusquau && (enCours ? `Du ${jourLong(l.jour)} au ${jourLong(l.jusquau)}` : `Jusqu'au ${jourLong(l.jusquau)}`), l.note, "Lu par Echo sur un document."].filter(Boolean).join("\n");
  return { titre: l.titre.trim(), qui: l.qui, jour: enCours ? today : l.jour, heure: enCours ? "" : l.heure, niveau: null, repete: "", note, ...(rdv ? { evt: true } : {}), ...(rdv && l.fin && !enCours ? { fin: l.fin } : {}) };
}
