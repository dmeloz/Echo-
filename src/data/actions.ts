import { toast } from "sonner";
import { confirmer, quandFait } from "../lib/messages";
import { auJour, heureFr, libelleJour, minutes, nouvelId } from "../lib/dates";
import { NIVEAUX, niveau } from "../lib/importance";
import type { Etape, Niveau, Noms, Personne, Qui, Repete, Tache } from "../lib/types";
import { reordonner } from "../lib/ordre";
import { CODES, type Code, type Horaire } from "../lib/horaires";
import { prochainJour } from "../lib/valider";
import { NOMS_DEFAUT, db } from "./db";
import { proposePar } from "../lib/proposer";
import { TABLES_MODULES } from "../sync/genres";
import { DUREE_JOURNAL } from "../lib/echo/journal";

export function exemples(): Tache[] {
  const t = auJour(), h = new Date().getHours();
  const plus = (n: number) => String(Math.min(22, h + n)).padStart(2, "0") + ":00";
  const base: Array<Partial<Tache> & Pick<Tache, "titre" | "qui" | "jour" | "heure">> = [
    { titre: "Payer la facture d'électricité", qui: "moi", jour: auJour(-1), heure: "" },
    { titre: "Vétérinaire pour le chat", qui: "nous", jour: t, heure: plus(2) },
    { titre: "Sortir les poubelles", qui: "elle", jour: t, heure: "20:00", repete: "semaine" },
    { titre: "Appeler le plombier pour le robinet", qui: "moi", jour: t, heure: "" },
    { titre: "Arroser les plantes", qui: "elle", jour: t, heure: "", repete: "jour" },
    { titre: "Trier les papiers du tiroir, un jour", qui: "nous", jour: t, heure: "" },
  ];
  return base.map((x, i) => ({ id: nouvelId() + i, niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: Date.now() + i, ex: true, ...x }));
}

// Au tout premier lancement, on met des exemples pour essayer.
export async function premierLancement() {
  // Le contrôle se fait DANS la transaction : deux ouvertures en même temps ne doublent pas les exemples.
  await db.transaction("rw", db.taches, db.reglages, async () => {
    if (await db.reglages.get("initialise")) return;
    await db.taches.bulkAdd(exemples());
    await db.reglages.put({ cle: "initialise", valeur: true });
  });
}

export interface Brouillon { titre: string; qui: Qui; jour: string; heure: string; niveau: Niveau | null; repete: Repete; note: string; etapes?: Etape[]; evt?: boolean; fin?: string; soir?: boolean }

// Le téléphone de qui ? (« moi » tant que rien n'est choisi.)
const lireProprio = async () => ((await db.reglages.get("proprio"))?.valeur as Personne | undefined) ?? "moi";
// Une tâche donnée à l'autre part comme une question (lib/proposer.ts).
// Enregistrée de nouveau, elle n'est plus « rendue » : celui ou celle qui la tient l'a vue.
const avecProposition = <T extends Brouillon>(d: T, proprio: Personne, avant?: Pick<Tache, "qui" | "propose">) => ({ ...d, propose: proposePar(d.qui, proprio, d.evt, avant), rendue: undefined });

export async function ajouter(d: Brouillon, photos: Blob[] = []) {
  const proprio = await lireProprio();
  const t: Tache = { id: nouvelId(), ...avecProposition(d, proprio), par: proprio, fait: null, faitLe: null, cree: Date.now() };
  await db.transaction("rw", db.taches, db.photos, async () => {
    await db.taches.add(t);
    await db.photos.bulkAdd(photos.map((blob, i) => ({ id: nouvelId() + i, tacheId: t.id, blob, cree: Date.now() + i })));
  });
  const quand = t.jour === auJour() ? "" : `, ${libelleJour(t.jour).toLowerCase()}`;
  toast(`Ajouté${quand}`, { action: { label: "Annuler", onClick: () => retirer(t.id) } });
}

// Ajouter d'un coup ce qu'Echo a proposé : un seul message, et « Annuler » retire tout.
export async function ajouterTout(ds: Brouillon[]) {
  if (ds.length === 1) return ajouter(ds[0]);
  const proprio = await lireProprio();
  const ts: Tache[] = ds.map((d, i) => ({ id: nouvelId() + i, ...avecProposition(d, proprio), par: proprio, fait: null, faitLe: null, cree: Date.now() + i }));
  await db.taches.bulkAdd(ts);
  toast(`${ts.length} ajoutés`, { action: { label: "Annuler", onClick: () => db.transaction("rw", db.taches, db.photos, async () => {
    await db.taches.bulkDelete(ts.map((t) => t.id));
    await db.photos.where("tacheId").anyOf(ts.map((t) => t.id)).delete();
  }) } });
}

// Retirer une tâche et ses photos (sans message).
const retirer = (id: string) => db.transaction("rw", db.taches, db.photos, async () => {
  await db.taches.delete(id);
  await db.photos.where("tacheId").equals(id).delete();
});

export async function modifier(id: string, d: Brouillon, photos: Blob[] = [], photosRetirees: string[] = []) {
  await db.transaction("rw", db.taches, db.photos, db.reglages, async () => {
    // Changée par celui ou celle qui la reçoit : la question est répondue. Donnée à l'autre : elle part comme une question.
    await db.taches.update(id, { ...avecProposition(d, await lireProprio(), await db.taches.get(id)), ex: false });
    await db.photos.bulkDelete(photosRetirees);
    await db.photos.bulkAdd(photos.map((blob, i) => ({ id: nouvelId() + i, tacheId: id, blob, cree: Date.now() + i })));
  });
  confirmer("Enregistré");
}

export async function cocher(tache: Tache) {
  const r = await marquerFait(tache.id, !!tache.fait);
  if (!r) return;
  toast(r.message, { action: { label: "Annuler", onClick: () => decocher(tache.id) } });
}

// Cocher une tâche, sans message (aussi utilisé par Echo). null : rien à faire (déjà cochée, ou effacée).
// dejaCochee : la personne voyait la tâche cochée ; un deuxième toucher la décoche.
export async function marquerFait(id: string, dejaCochee = false): Promise<{ message: string } | null> {
  let message = "C'est fait.";
  let deja = false;
  await db.transaction("rw", db.taches, db.reglages, async () => {
    // On relit la tâche : deux touchers rapides ne doivent pas la cocher (ou la répéter) deux fois.
    const t = await db.taches.get(id);
    if (!t) { deja = true; return; }
    if (t.fait) { deja = true; if (dejaCochee) await annulerFait(t.id); return; }
    const proprio = await lireProprio();
    // La question reste écrite sur la tâche cochée (elle ne se voit plus) : décochée, elle revient telle qu'elle était.
    const maj: Partial<Tache> = { fait: Date.now(), faitLe: auJour(), faitPar: proprio };
    // Une tâche qui revient : on prépare la suivante.
    if (t.repete) {
      const suiv = prochainJour(t.jour, t.repete);
      const copie: Tache = { ...t, ordre: undefined, id: nouvelId(), jour: suiv, fait: null, faitLe: null, suite: null, cree: Date.now(), etapes: t.etapes?.map((e) => ({ ...e, fait: false })),
        // La faire, c'est la prendre : la suivante n'est plus une question. Cochée par celui qui l'a donnée, elle le reste.
        propose: t.qui === proprio ? undefined : t.propose, rendue: undefined };
      await db.taches.add(copie);
      maj.suite = copie.id;
      message = `Fait. Revient ${libelleJour(suiv).toLowerCase()}`.replace(/\.?$/, ".");
    }
    await db.taches.update(t.id, maj);
  });
  return deja ? null : { message };
}

async function annulerFait(id: string) {
  const t = await db.taches.get(id);
  if (!t) return;
  if (t.suite) {
    // La suivante n'est retirée que si elle n'a pas déjà été faite.
    const suite = await db.taches.get(t.suite);
    if (suite && !suite.fait) await db.taches.delete(t.suite);
  }
  await db.taches.update(id, { fait: null, faitLe: null, suite: null, faitPar: undefined, merci: undefined });
}

// « Merci » (V2, VD5) : sur ce que l'autre a fait. Rien n'est envoyé : l'autre le lit sur son accueil à sa prochaine ouverture.
export async function direMerci(taches: Tache[], nomAutre: string) {
  const proprio = await lireProprio();
  const ids = taches.filter((t) => t.fait && t.faitPar && t.faitPar !== proprio && !t.merci).map((t) => t.id);
  if (!ids.length) return;
  await db.transaction("rw", db.taches, async () => { for (const id of ids) await db.taches.update(id, { merci: proprio }); });
  toast(`${nomAutre} le verra en ouvrant Echo`, { action: { label: "Annuler", onClick: () => { void db.transaction("rw", db.taches, async () => { for (const id of ids) await db.taches.update(id, { merci: undefined }); }); } } });
}
export const decocher = (id: string) => db.transaction("rw", db.taches, () => annulerFait(id));

export async function changerNiveau(t: Tache, sens: 1 | -1) {
  const avant = t.niveau, cur = niveau(t);
  const n = Math.max(0, Math.min(2, cur + sens)) as Niveau;
  if (n === cur) { toast(sens > 0 ? "Déjà en important" : "Déjà en plus tard"); return; }
  await db.taches.update(t.id, { niveau: n });
  toast(`Rangé en « ${NIVEAUX[n]} »`, { action: { label: "Annuler", onClick: () => db.taches.update(t.id, { niveau: avant }) } });
}

// Supprimer = mettre à la corbeille (30 jours). Les photos restent sur le téléphone jusqu'à la fin du délai.
export const DELAI_CORBEILLE = 30 * 86400_000;
export async function supprimer(id: string) {
  if (await mettreCorbeille(id)) toast("Mis à la corbeille", { action: { label: "Annuler", onClick: () => { quandFait(remettre(id), "Remis dans tes tâches", undefined, "Elle est déjà revenue"); } } });
}
// Mettre à la corbeille sans message (aussi utilisé par Echo). false : la tâche n'existe plus.
export async function mettreCorbeille(id: string) {
  let fait = false;
  await db.transaction("rw", db.taches, db.corbeille, db.reglages, async () => {
    const t = await db.taches.get(id);
    if (!t) return;
    const proprio = await lireProprio();
    const noms = ((await db.reglages.get("noms"))?.valeur as Noms | undefined) ?? NOMS_DEFAUT;
    await db.corbeille.put({ id, tache: t, par: noms[proprio] ?? "", quand: Date.now() });
    await db.taches.delete(id);
    fait = true;
  });
  return fait;
}

// Sortir une tâche de la corbeille : elle revient comme avant (sans son ancien lien iCloud, qui n'existe plus).
// Rend vrai si la tâche est revenue (faux : elle n'était plus à la corbeille, déjà remise ici ou par l'autre téléphone).
export const remettre = (id: string) => db.transaction("rw", db.taches, db.corbeille, async () => {
  const e = await db.corbeille.get(id);
  if (!e) return false;
  await db.taches.put({ ...e.tache, ical: undefined });
  await db.corbeille.delete(id);
  return true;
});

// Au démarrage : ce qui est à la corbeille depuis plus de 30 jours s'en va pour de bon, avec ses photos.
export const viderVieilleCorbeille = (now = Date.now()) => db.transaction("rw", db.corbeille, db.photos, async () => {
  const ids = await db.corbeille.where("quand").below(now - DELAI_CORBEILLE).primaryKeys();
  await db.corbeille.bulkDelete(ids);
  await db.photos.where("tacheId").anyOf(ids).delete();
});

// Au démarrage : le journal d'Echo ne garde que 90 jours.
export const viderVieuxJournal = (now = Date.now()) => db.echo_journal.where("quand").below(now - DUREE_JOURNAL).delete();

// Changer l'ordre à la main : la tâche se pose avant « avantId » (ou tout en bas), avec Annuler.
export async function ranger(liste: Tache[], id: string, avantId: string | null, now = new Date()) {
  const changes = reordonner(liste, id, avantId, now);
  if (!changes.length) return;
  const avant = changes.map(({ id: i }) => { const t = liste.find((x) => x.id === i)!; return { id: i, niveau: t.niveau, ordre: t.ordre }; });
  const poser = (cs: Array<{ id: string; niveau: Niveau | null; ordre?: number }>) => db.transaction("rw", db.taches, async () => {
    for (const c of cs) await db.taches.update(c.id, { niveau: c.niveau, ordre: c.ordre });
  });
  await poser(changes);
  toast("Ordre changé", { action: { label: "Annuler", onClick: () => poser(avant) } });
}

export const effacerExemples = () => db.transaction("rw", db.taches, db.photos, async () => {
  const ids = (await db.taches.filter((t) => !!t.ex).toArray()).map((t) => t.id);
  await db.taches.bulkDelete(ids);
  await db.photos.where("tacheId").anyOf(ids).delete();
});

export const remettreExemples = () => db.taches.bulkAdd(exemples());
// Tout effacer : les tâches, et aussi les données des modules (courses, stock, repas, habitudes, goûts).
export const toutEffacer = () => db.transaction("rw", [db.taches, db.photos, db.corbeille, ...TABLES_MODULES], async () => {
  await db.taches.clear(); await db.photos.clear(); await db.corbeille.clear();
  for (const t of TABLES_MODULES) await t.clear();
});

// « À demain » : la tâche quitte aujourd'hui sans être perdue.
export async function aDemain(t: Tache) {
  const avant = t.jour;
  await db.taches.update(t.id, { jour: auJour(1) });
  toast("Remis à demain", { action: { label: "Annuler", onClick: () => db.taches.update(t.id, { jour: avant }) } });
}

// « Tout à demain » (le point du soir) : tout ce qui reste passe à demain en un geste, avec un seul Annuler.
export async function toutADemain(liste: Tache[], now = new Date()) {
  if (!liste.length) return;
  const avant = liste.map((t) => [t.id, t.jour] as const);
  const demain = auJour(1, now);
  await db.transaction("rw", db.taches, () => Promise.all(liste.map((t) => db.taches.update(t.id, { jour: demain }))));
  toast(liste.length === 1 ? "Remis à demain" : `${liste.length} choses remises à demain`, {
    action: { label: "Annuler", onClick: () => db.transaction("rw", db.taches, () => Promise.all(avant.map(([id, jour]) => db.taches.update(id, { jour })))) },
  });
}

// « Pour l'autre » (dos de la carte En premier) : la tâche change de main, sans être perdue.
// Donnée à l'autre, elle lui arrive comme une question (« tu prends ? ») ; reprise, elle est à soi tout de suite.
export async function donnerA(t: Tache, qui: Qui, nom: string) {
  const avant = { qui: t.qui, propose: t.propose, rendue: t.rendue };
  const propose = proposePar(qui, await lireProprio(), t.evt);
  await db.taches.update(t.id, { qui, propose, rendue: undefined });
  toast(propose ? `Proposé à ${nom}` : `Pour ${nom} maintenant`, { action: { label: "Annuler", onClick: () => db.taches.update(t.id, avant) } });
}

// Répondre à une proposition (accueil) : « Je prends » la garde, « Pas moi » la rend à celui ou celle qui l'a donnée :
// elle redevient sa tâche (ses rappels aussi), et son accueil le lui dit une fois. Rien ne se perd, personne ne reçoit de notification.
export async function prendre(t: Tache) {
  const avant = t.propose;
  await db.taches.update(t.id, { propose: undefined });
  toast("C'est noté, elle est à toi", { action: { label: "Annuler", onClick: () => db.taches.update(t.id, { propose: avant }) } });
}
export async function rendre(t: Tache, nom: string) {
  if (!t.propose || t.qui === "nous") return;
  const avant = { qui: t.qui, propose: t.propose, rendue: undefined };
  await db.taches.update(t.id, { qui: t.propose, propose: undefined, rendue: true });
  toast(`Rendu à ${nom}`, { action: { label: "Annuler", onClick: () => db.taches.update(t.id, avant) } });
}
// « Vu » sur une tâche rendue : la phrase de l'accueil s'en va, la tâche reste dans la journée.
export const vuRendue = (t: Tache) => db.taches.update(t.id, { rendue: undefined });

// Cocher une étape sans ouvrir la feuille.
export async function basculerEtape(id: string, etapeId: string) {
  await db.transaction("rw", db.taches, async () => {
    const t = await db.taches.get(id);
    if (!t?.etapes) return;
    await db.taches.update(id, { etapes: t.etapes.map((e) => (e.id === etapeId ? { ...e, fait: !e.fait } : e)) });
  });
}

// Porter toute une journée vers un autre jour (vue Mois, V2 AG6), avec un seul « Annuler ».
export async function deplacerTout(liste: Tache[], jour: string) {
  const ts = liste.filter((t) => t.jour !== jour);
  if (ts.length <= 1) { if (ts[0]) await deplacer(ts[0], jour); return; }
  const avant = ts.map((t) => [t.id, t.jour] as const);
  await db.transaction("rw", db.taches, () => Promise.all(ts.map((t) => db.taches.update(t.id, { jour }))));
  toast(`${ts.length} choses déplacées à ${libelleJour(jour).toLowerCase()}`, {
    action: { label: "Annuler", onClick: () => db.transaction("rw", db.taches, () => Promise.all(avant.map(([id, j]) => db.taches.update(id, { jour: j })))) },
  });
}

// Changer le jour d'une tâche (planning), avec « Annuler ».
export async function deplacer(t: Tache, jour: string) {
  const avant = t.jour;
  if (avant === jour) return;
  await db.taches.update(t.id, { jour });
  toast(`Déplacé à ${libelleJour(jour).toLowerCase()}`, { action: { label: "Annuler", onClick: () => db.taches.update(t.id, { jour: avant }) } });
}

// Les horaires de travail : poser, changer ou retirer le code d'un jour (sans message : on voit la case changer).
export async function poserHoraire(qui: Personne, jour: string, code: Code | null) {
  if (code) await db.horaires.put({ qui, jour, code });
  else await db.horaires.delete([qui, jour]);
}
// Un imprévu : le code d'un jour déjà rempli change. Le jour garde un petit point sur la feuille du mois.
export async function changerHoraire(qui: Personne, jour: string, code: Code) {
  const avant = await db.horaires.get([qui, jour]);
  if (avant?.code === code) return;
  // Un jour encore vide (ou un horaire fixe calculé) n'est pas « changé » : c'est une première saisie.
  await db.horaires.put({ qui, jour, code, ...(avant ? { change: true as const } : {}) });
  toast(`${libelleJour(jour)} : ${CODES[code].libelle.toLowerCase()}`, {
    action: { label: "Annuler", onClick: () => (avant ? db.horaires.put(avant) : db.horaires.delete([qui, jour])) },
  });
}
// Remplir plusieurs jours d'un coup, avec Annuler qui remet les anciens codes.
export async function remplirHoraires(qui: Personne, jours: Array<[string, Code]>) {
  const avant = await db.horaires.bulkGet(jours.map(([j]) => [qui, j] as [string, string]));
  await db.horaires.bulkPut(jours.map(([jour, code]) => ({ qui, jour, code })));
  toast(`${jours.length} jour${jours.length > 1 ? "s" : ""} rempli${jours.length > 1 ? "s" : ""}`, {
    action: { label: "Annuler", onClick: () => db.transaction("rw", db.horaires, async () => {
      await db.horaires.bulkDelete(jours.map(([j]) => [qui, j] as [string, string]));
      await db.horaires.bulkPut(avant.filter((h): h is Horaire => !!h));
    }) },
  });
}

// Les vacances : poser (ou retirer) des jours « VAC » pour une ou deux personnes d'un coup, avec Annuler.
// Retirer remet le jour comme avant les vacances : vide (les horaires fixes reviennent tout seuls).
export async function changerVacances(jours: Array<[Personne, string]>, poser: boolean, message: string) {
  const cles = jours.map(([q, j]) => [q, j] as [string, string]);
  const avant = await db.horaires.bulkGet(cles);
  await db.transaction("rw", db.horaires, async () => {
    if (poser) await db.horaires.bulkPut(jours.map(([qui, jour]) => ({ qui, jour, code: "VAC" as Code })));
    else await db.horaires.bulkDelete(cles.filter((_, i) => avant[i]?.code === "VAC"));
  });
  toast(message, {
    action: { label: "Annuler", onClick: () => db.transaction("rw", db.horaires, async () => {
      await db.horaires.bulkDelete(cles);
      await db.horaires.bulkPut(avant.filter((h): h is Horaire => !!h));
    }) },
  });
}

// Glisser une chose dans la vue Jour : elle change d'heure (la fin d'un événement suit), avec « Annuler ».
export async function changerHeure(t: Tache, heure: string) {
  if (!t.heure || t.heure === heure) return;
  const decale = (h: string, d: number) => { const m = Math.min(23 * 60 + 59, Math.max(0, minutes(h) + d)); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const avant = { heure: t.heure, fin: t.fin };
  const fin = t.fin ? decale(t.fin, minutes(heure) - minutes(t.heure)) : t.fin;
  await db.taches.update(t.id, { heure, ...(t.fin ? { fin } : {}) });
  toast(`À ${heureFr(heure)} maintenant`, { action: { label: "Annuler", onClick: () => db.taches.update(t.id, avant) } });
}
