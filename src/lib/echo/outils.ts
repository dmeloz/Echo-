import { db } from "../../data/db";
import { marquerFait, mettreCorbeille, remettre, decocher, type Brouillon } from "../../data/actions";
import { auJour, heureFr, libelleJour, nouvelId, plusJours, sansAccents } from "../dates";
import { completer } from "../fixes";
import { sansDoublons } from "../doublons";
import { REGLAGE_MOMENTS, momentsLibres, phraseMoments } from "../momentsLibres";
import { CODES, phraseDe } from "../horaires";
import { autre, type Noms, type Personne, type Qui, type Repete, type Tache } from "../types";
import { proposePar } from "../proposer";
import { oublier, refusSouvenir, retenir, texteSouvenir, type Refus } from "./memoire";
import { genreDe, type GenreOutil } from "../../../supabase/functions/_shared/echo-outils";

// Ce que fait l'app quand Echo demande un outil (la liste fermée est dans supabase/functions/_shared/echo-outils.ts).
// Un outil « lire » répond tout de suite. Un outil qui change quelque chose prépare une Action :
// rien ne change tant que la personne n'a pas dit oui (ou que le réglage « Petites choses sans demander » le permet).

// source : d'où vient la demande quand ce n'est pas du texte tapé (une photo lue, une phrase dictée) ; le journal le dit (V2, AS3).
export interface ContexteEcho { noms: Noms; proprio: Personne; now: Date; source?: "photo" | "voix" }

export interface Action {
  outil: string;
  genre: Exclude<GenreOutil, "lire">;
  cible?: string; // l'id de la tâche visée : une 2e action sur la même tâche remplace la 1re
  libelle: string; // « Ajouter : Dentiste »
  details: string[]; // « jeudi », « 15 h », « Sarah »
  brouillon?: Brouillon; // pour « Modifier » avant d'ajouter
  // Ce que dit le bouton qui confirme : un verbe et son objet (« Ajouter », « Déplacer à jeudi 18 h », « Enregistrer 42.50 CHF ») (V2, EC1).
  bouton?: string;
  // Le reçu, une fois fait (« Ajouté : Dentiste ») (V2, EC5).
  recu?: string;
  // Pourquoi une grosse action se confirme seule, en un mot (« Argent », « Suppression ») ; sans raison : elle touche l'autre (V2, EC2).
  raison?: string;
  // Les détails décrivent ce qui existe déjà (la tâche cochée ou effacée, un souvenir) : rien n'y est deviné par Echo.
  sansDeduits?: true;
  // Fait l'action, et rend de quoi l'annuler.
  faire: () => Promise<() => Promise<unknown>>;
  // L'outil et ce qu'Echo lui a donné : pour refaire la proposition avec une autre date, heure ou somme (V2, EC4).
  depuis?: { nom: string; entree: Record<string, unknown> };
}

export interface Executant {
  lire?: (entree: Record<string, unknown>, ctx: ContexteEcho) => Promise<unknown>;
  // Une phrase (string) : la demande ne tient pas debout, on le dit à Echo, qui peut corriger.
  preparer?: (entree: Record<string, unknown>, ctx: ContexteEcho) => Promise<Action | string>;
}

const JOUR = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const REPETES: Repete[] = ["", "jour", "semaine", "2semaines", "mois", "an"];
const QUIS: Qui[] = ["moi", "elle", "nous"];
const court = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
const nomDe = (noms: Noms, q: Qui) => (q === "nous" ? "vous deux" : noms[q]);
const quand = (jour: string, heure: string, now: Date) => [libelleJour(jour, now).toLowerCase(), heure ? heureFr(heure) : ""].filter(Boolean).join(" ");

// Une tâche telle qu'Echo la voit : sans photos ni notes longues.
const vue = (t: Tache) => ({
  id: t.id, titre: t.titre, jour: t.jour, heure: t.heure || undefined, fin: t.fin || undefined, qui: t.qui,
  ...(t.evt ? { rendezVous: true } : {}), ...(t.fait ? { fait: true } : {}), ...(t.repete ? { repete: t.repete } : {}),
  ...(t.niveau === 2 ? { important: true } : {}), ...(t.etapes?.length ? { etapes: t.etapes.length } : {}),
});

async function voirJours(e: Record<string, unknown>, ctx: ContexteEcho) {
  const du = String(e.du ?? ""), au = String(e.au ?? "");
  if (!JOUR.test(du) || !JOUR.test(au) || au < du) return { erreur: "Dates attendues : du et au en AAAA-MM-JJ, au après du." };
  const fin = au > plusJours(du, 13) ? plusJours(du, 13) : au;
  const taches = (await db.taches.where("jour").between(du, fin, true, true).toArray()).filter((t) => !t.ex);
  const poses = (await db.horaires.where("jour").between(du, fin, true, true).toArray()).filter((h) => h.code in CODES && !CODES[h.code].auto);
  const horaires = completer(poses, ctx.noms, du, fin);
  const jours = [];
  for (let j = du; j <= fin; j = plusJours(j, 1)) {
    const travail: Record<string, string> = {};
    for (const p of ["moi", "elle"] as Personne[]) {
      const h = horaires.find((x) => x.qui === p && x.jour === j);
      travail[ctx.noms[p]] = h ? phraseDe(h.code) : "pas d'horaire noté";
    }
    const semaine = new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" });
    jours.push({ jour: j, semaine, travail, taches: taches.filter((t) => t.jour === j).sort((a, b) => (a.heure || "99").localeCompare(b.heure || "99")).map(vue) });
  }
  // Nos moments libres (V2, AG3), si le réglage de ce téléphone est allumé : Echo évite d'y placer des choses à faire.
  const avecMoments = ((await db.reglages.get(REGLAGE_MOMENTS))?.valeur ?? true) !== false;
  const propres = avecMoments ? sansDoublons(taches, horaires) : null;
  const jj: string[] = [];
  for (let j = du; j <= fin; j = plusJours(j, 1)) jj.push(j);
  const libres = propres ? phraseMoments(momentsLibres(propres.horaires, propres.taches, jj, ctx.now), ctx.now, 14) : "";
  return { jours, ...(libres ? { momentsLibresADeux: libres } : {}), ...(fin < au ? { note: `Coupé au ${fin} (14 jours au plus).` } : {}) };
}

async function chercherTaches(e: Record<string, unknown>, ctx: ContexteEcho) {
  const mots = sansAccents(court(e.texte, 80)).split(/\s+/).filter((m) => m.length > 1);
  if (!mots.length) return { erreur: "Donne au moins un mot du titre." };
  const depuis = plusJours(auJour(0, ctx.now), -31);
  const trouvees = (await db.taches.where("jour").aboveOrEqual(depuis).toArray())
    .filter((t) => !t.ex && mots.some((m) => sansAccents(t.titre).includes(m)))
    .sort((a, b) => (a.jour + a.heure).localeCompare(b.jour + b.heure))
    .slice(0, 20);
  // Rien trouvé : Echo dit où il a cherché, pour que « je n'ai pas trouvé » ne sonne pas comme « ça n'existe pas » (V2, EC7).
  if (!trouvees.length) return { taches: [], cherche: `Aucune tâche ni rendez-vous (iCloud compris) dont le titre contient « ${mots.join(" ")} », depuis le ${libelleJour(depuis, ctx.now).toLowerCase()} et sans limite après.` };
  return { taches: trouvees.map(vue) };
}

function ajouterTache(e: Record<string, unknown>, ctx: ContexteEcho): Action | string {
  const titre = court(e.titre, 120);
  const jour = String(e.jour ?? "");
  if (!titre) return "Il manque le titre.";
  if (!JOUR.test(jour)) return "jour doit être AAAA-MM-JJ.";
  const heure = HEURE.test(String(e.heure ?? "")) ? String(e.heure) : "";
  const qui = QUIS.includes(e.qui as Qui) ? (e.qui as Qui) : ctx.proprio;
  const repete = REPETES.includes(e.repete as Repete) ? (e.repete as Repete) : "";
  const fin = heure && HEURE.test(String(e.fin ?? "")) && String(e.fin) > heure ? String(e.fin) : "";
  const evt = e.evenement === true && !!heure;
  const etapes = (Array.isArray(e.etapes) ? e.etapes : []).map((x) => court(x, 120)).filter(Boolean).slice(0, 12);
  const b: Brouillon = { titre, qui, jour, heure, repete, niveau: e.important === true ? 2 : null, note: "" };
  if (etapes.length) b.etapes = etapes.map((texte, i) => ({ id: nouvelId() + i, texte, fait: false }));
  if (evt) { b.evt = true; if (fin) b.fin = fin; }
  const propose = proposePar(qui, ctx.proprio, evt);
  return {
    outil: "ajouter_tache", genre: qui === autre(ctx.proprio) ? "gros" : "petit", libelle: `${evt ? "Rendez-vous" : "Ajouter"} : ${titre}`,
    // Pour l'autre : elle lui arrive comme une question (lib/proposer.ts), et le reçu le dit.
    bouton: propose ? `Proposer à ${ctx.noms[autre(ctx.proprio)]}` : "Ajouter", recu: propose ? `Proposé à ${ctx.noms[autre(ctx.proprio)]} : ${titre}` : `Ajouté : ${titre}`,
    details: [libelleJour(jour, ctx.now), heure ? heureFr(heure) + (fin ? ` – ${heureFr(fin)}` : "") : "", nomDe(ctx.noms, qui),
      repete ? "revient" : "", b.niveau === 2 ? "important" : "", etapes.length ? `${etapes.length} étape${etapes.length > 1 ? "s" : ""}` : ""].filter(Boolean),
    brouillon: b,
    faire: async () => {
      const id = nouvelId();
      await db.taches.add({ id, ...b, propose, par: ctx.proprio, fait: null, faitLe: null, cree: Date.now() });
      return () => db.taches.delete(id);
    },
  };
}

// La tâche visée doit exister, et ne pas être une occurrence d'une série iCloud (lecture seule).
async function cible(e: Record<string, unknown>): Promise<Tache | string> {
  const id = court(e.id, 80);
  const t = id ? await db.taches.get(id) : undefined;
  if (!t || t.ex) return "Aucune tâche avec cet id. Cherche-la d'abord (chercher_taches ou voir_jours).";
  if (t.ical?.serie) return "Ce rendez-vous fait partie d'une série du calendrier iCloud : il se change dans le calendrier, pas ici.";
  return t;
}
// Toucher à ce qui est à l'autre : toujours demandé.
const genrePour = (t: Tache, ctx: ContexteEcho) => (t.qui === autre(ctx.proprio) ? "gros" : "petit");

async function modifierTache(e: Record<string, unknown>, ctx: ContexteEcho): Promise<Action | string> {
  const t = await cible(e);
  if (typeof t === "string") return t;
  const maj: Partial<Tache> = {};
  const titre = court(e.titre, 120);
  if (titre && titre !== t.titre) maj.titre = titre;
  const jour = String(e.jour ?? "");
  if (jour) { if (!JOUR.test(jour)) return "jour doit être AAAA-MM-JJ ou \"\"."; if (jour !== t.jour) maj.jour = jour; }
  const heure = String(e.heure ?? "");
  if (heure === "aucune") { if (t.heure) { maj.heure = ""; if (t.fin) maj.fin = ""; if (t.evt) maj.evt = false; } }
  else if (heure) {
    if (!HEURE.test(heure)) return "heure doit être HH:MM, \"\" ou \"aucune\".";
    if (heure !== t.heure) {
      maj.heure = heure;
      // Un rendez-vous garde sa durée.
      if (t.fin && t.heure) {
        const d = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
        const f = d(heure) + d(t.fin) - d(t.heure);
        maj.fin = f < 24 * 60 ? `${String(Math.floor(f / 60)).padStart(2, "0")}:${String(f % 60).padStart(2, "0")}` : "";
      }
    }
  }
  if (QUIS.includes(e.qui as Qui) && e.qui !== t.qui) maj.qui = e.qui as Qui;
  if (e.important === "oui" && t.niveau !== 2) maj.niveau = 2;
  if (e.important === "non" && t.niveau === 2) maj.niveau = 1;
  if (!Object.keys(maj).length) return "Rien ne change : la tâche est déjà comme ça.";
  // L'avant et l'après, pas seulement l'intention (V2, EC3).
  const apres = maj.jour || maj.heure !== undefined ? quand(maj.jour ?? t.jour, maj.heure ?? t.heure, ctx.now) : "";
  const changes = [
    maj.titre ? `« ${t.titre} » → « ${maj.titre} »` : "",
    apres ? `${quand(t.jour, t.heure, ctx.now)} → ${apres}` : "",
    maj.qui ? `${nomDe(ctx.noms, t.qui)} → ${nomDe(ctx.noms, maj.qui)}` : "",
    maj.niveau === 2 ? "devient important" : maj.niveau === 1 ? "n'est plus important" : "",
  ].filter(Boolean);
  // Seuls le jour ou l'heure changent : le bouton dit où la tâche va.
  const deplace = (!!maj.jour || !!maj.heure) && Object.keys(maj).every((k) => ["jour", "heure", "fin"].includes(k));
  return {
    outil: "modifier_tache", genre: maj.qui === autre(ctx.proprio) ? "gros" : genrePour(t, ctx), cible: t.id, libelle: `Changer : ${t.titre}`, details: changes,
    bouton: deplace ? `Déplacer à ${apres}` : "Changer", recu: deplace ? `Déplacé à ${apres} : ${t.titre}` : `Changé : ${t.titre}`,
    faire: async () => {
      // Ce qu'Annuler remettra : la tâche telle qu'elle est au moment du oui (elle a pu changer depuis la proposition).
      const actuelle = await db.taches.get(t.id);
      if (!actuelle) throw new Error("tâche disparue");
      // Changer de main : donnée à l'autre, elle part comme une question ; reprise ou mise à deux, la question s'en va.
      const ecrit: Partial<Tache> = maj.qui ? { ...maj, propose: proposePar(maj.qui, ctx.proprio, maj.evt ?? actuelle.evt, actuelle), rendue: undefined } : maj;
      const avant: Partial<Tache> = Object.fromEntries(Object.keys(ecrit).map((k) => [k, actuelle[k as keyof Tache]]));
      await db.taches.update(t.id, ecrit);
      return () => db.taches.update(t.id, avant);
    },
  };
}

async function cocherTache(e: Record<string, unknown>, ctx: ContexteEcho): Promise<Action | string> {
  const t = await cible(e);
  if (typeof t === "string") return t;
  if (t.evt) return "Un rendez-vous ne se coche pas.";
  if (t.fait) return "Cette tâche est déjà faite.";
  return {
    outil: "cocher_tache", genre: genrePour(t, ctx), cible: t.id, sansDeduits: true, libelle: `Fait : ${t.titre}`, details: [libelleJour(t.jour, ctx.now)],
    bouton: "Cocher", recu: `Coché : ${t.titre}`,
    faire: async () => {
      // Déjà cochée entre-temps (par l'autre, par exemple) : Annuler ne doit pas défaire son geste.
      const fait = await marquerFait(t.id);
      return fait ? () => decocher(t.id) : async () => {};
    },
  };
}

async function supprimerTache(e: Record<string, unknown>, ctx: ContexteEcho): Promise<Action | string> {
  const t = await cible(e);
  if (typeof t === "string") return t;
  return {
    outil: "supprimer_tache", genre: "gros", cible: t.id, sansDeduits: true, libelle: `Effacer : ${t.titre}`, details: [quand(t.jour, t.heure, ctx.now), nomDe(ctx.noms, t.qui)],
    bouton: "Effacer", recu: `Mis à la corbeille : ${t.titre}`, raison: "Suppression",
    faire: async () => {
      const fait = await mettreCorbeille(t.id);
      return fait ? () => remettre(t.id) : async () => {};
    },
  };
}

// Les outils de la base (tâches et agenda). Les modules ajoutent les leurs par leur contrat (champ outils).
export const OUTILS_BASE: Record<string, Executant> = {
  voir_jours: { lire: voirJours },
  chercher_taches: { lire: chercherTaches },
  ajouter_tache: { preparer: async (e, ctx) => ajouterTache(e, ctx) },
  modifier_tache: { preparer: modifierTache },
  cocher_tache: { preparer: cocherTache },
  supprimer_tache: { preparer: supprimerTache },
  // La mémoire : retenir est une petite chose ; oublier efface, il attend toujours un oui (le journal les note, Annuler les défait).
  retenir: {
    preparer: async (e, ctx) => {
      if ((await db.reglages.get("echoMemoire"))?.valeur === false) return "Ta mémoire est en pause (Réglages → Echo) : ne retiens rien pour l'instant.";
      const t = texteSouvenir(typeof e.texte === "string" ? e.texte : "");
      const refus = await refusSouvenir(t);
      if (refus) return REFUS_ECHO[refus];
      return {
        outil: "retenir", genre: "petit", sansDeduits: true, libelle: "Retenir", details: [t], bouton: "Retenir", recu: `Retenu : ${t}`,
        faire: async () => {
          const s = await retenir(t, ctx.noms[ctx.proprio]);
          if (typeof s === "string") throw new Error(REFUS_ECHO[s]);
          return () => oublier(s.id);
        },
      };
    },
  },
  oublier: {
    preparer: async (e) => {
      const s = typeof e.id === "string" ? await db.echo_memoire.get(e.id) : undefined;
      if (!s) return "Ce souvenir n'existe pas (regarde les id de ta mémoire).";
      return {
        outil: "oublier", genre: "gros", sansDeduits: true, libelle: "Oublier", details: [s.texte], bouton: "Oublier", recu: `Oublié : ${s.texte}`, raison: "Suppression",
        faire: async () => { await oublier(s.id); return () => db.echo_memoire.put(s); },
      };
    },
  },
  // Ce qu'Echo aimerait savoir faire : gardé sur ce téléphone, montré dans Réglages → Echo (les 30 derniers).
  signaler_manque: {
    lire: async (e) => {
      const besoin = court(e.besoin, 200);
      if (!besoin) return { erreur: "Dis en une phrase ce qu'il faudrait savoir faire." };
      const avant = ((await db.reglages.get("echoManques"))?.valeur as Manque[] | undefined) ?? [];
      await db.reglages.put({ cle: "echoManques", valeur: [{ quand: Date.now(), besoin }, ...avant].slice(0, 30) });
      return { note: "C'est noté dans Réglages → Echo." };
    },
  },
};
export interface Manque { quand: number; besoin: string }
const REFUS_ECHO: Record<Refus, string> = {
  vide: "Dis en une phrase ce qu'il faut retenir.",
  deja: "C'est déjà dans ta mémoire.",
  pleine: "Ta mémoire est pleine : propose d'abord d'oublier un souvenir dépassé.",
  numero: "Refusé : tu ne retiens jamais un numéro de compte, un IBAN, un numéro AVS, de carte ou de pièce d'identité. Dis-le simplement à la personne.",
};

// Le genre final d'une action : celui de la liste, ou plus strict si l'app l'a durci (jamais plus souple).
export function genreFinal(a: Action): Action["genre"] {
  const base = genreDe(a.outil);
  return base === "gros" || a.genre === "gros" ? "gros" : "petit";
}
