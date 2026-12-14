import { nouvelId } from "../dates";
import type { Message } from "./boucle";

// Les discussions avec Echo, comme dans l'app Claude : la discussion en cours survit à la fermeture de l'app,
// et les anciennes restent à relire (sur ce téléphone seulement : elles ne partent pas au foyer).

// Une ligne d'action montrée sous la réponse d'Echo, et ce qu'elle est devenue.
export type EtatAction = "fait" | "propose" | "oui" | "non" | "annule";
// raison : pourquoi une grosse proposition se confirme seule (« Argent ») ; deduits : ce qu'Echo a deviné (V2, EC2, EC3).
export interface LigneEchange { texte: string; etat: EtatAction; raison?: string; deduits?: string[] }
// photo : une photo accompagnait la phrase (elle n'est pas gardée, seulement le fait qu'il y en avait une).
// sources : les souvenirs sur lesquels Echo dit s'appuyer (« d'après : … », V2 EC9), copiés au moment de la réponse.
export interface Echange { moi: string; echo: string; actions?: LigneEchange[]; photo?: boolean; sources?: Array<{ id: string; texte: string }> }
// suite : la conversation à renvoyer au serveur ; note : ce que l'app dira à Echo avant la phrase suivante.
// nouveau : Echo a écrit de lui-même (un mot le matin, ce que l'autre a fait) et ce n'est pas encore lu.
// parle : la dernière phrase de la personne (les mots d'Echo ne relancent pas la discussion).
export interface Fil { id: string; debut: number; quand: number; suite: Message[]; echanges: Echange[]; note?: string; nouveau?: boolean; parle?: number }
export interface Ancienne { id: string; debut: number; quand: number; echanges: Echange[] }

// Une discussion reste « en cours » 15 minutes après le dernier message : pendant ce temps, tout ce qu'on écrit va à Echo.
export const REPRISE = 15 * 60_000;
// Passé ce délai, Echo reçoit quand même un rappel de la discussion précédente (« et pour demain soir ? »).
export const RAPPEL = 6 * 3600_000;
export const MAX_ECHANGES = 40;
export const MAX_ANCIENNES = 20;
const CLE = "echo-discussion";
const CLE_ANCIENNES = "echo-discussions";

// Une discussion non lue ne part pas chez les anciennes : elle attend qu'on l'ouvre (12 heures au plus).
export const NON_LU_MAX = 12 * 3600_000;
export const expire = (f: Pick<Fil, "quand" | "nouveau">, now = Date.now()) => now - f.quand >= (f.nouveau ? NON_LU_MAX : REPRISE);
// La personne parle avec Echo en ce moment (sa dernière phrase date de moins de 15 minutes) : tout ce qu'elle écrit va à Echo,
// et la conversation continue telle quelle. Une discussion qui ne tient qu'à des mots d'Echo ne compte pas.
export const parleRecemment = (f: Fil | null | undefined, now = Date.now()) =>
  !!f && f.echanges.some((e) => e.moi) && now - (f.parle ?? f.quand) < REPRISE;

const lire = <T>(cle: string, defaut: T): T => {
  try { const v = localStorage.getItem(cle); return v ? (JSON.parse(v) as T) : defaut; } catch { return defaut; }
};
const ecrire = (cle: string, v: unknown) => {
  try { if (v == null) localStorage.removeItem(cle); else localStorage.setItem(cle, JSON.stringify(v)); }
  catch { /* stockage plein ou fermé : la discussion vit le temps de l'app */ }
};

// Ce qui est relu du stockage est vérifié : une entrée abîmée (ou d'une ancienne version) ne doit rien bloquer.
const echangeOk = (e: unknown): e is Echange => !!e && typeof (e as Echange).moi === "string" && typeof (e as Echange).echo === "string"
  && ((e as Echange).actions === undefined || (Array.isArray((e as Echange).actions) && (e as Echange).actions!.every((a) => a && typeof a.texte === "string" && typeof a.etat === "string")))
  && ((e as Echange).sources === undefined || (Array.isArray((e as Echange).sources) && (e as Echange).sources!.every((x) => x && typeof x.id === "string" && typeof x.texte === "string")));
const propre = <T extends { echanges: unknown; quand: unknown; id: unknown; debut: unknown }>(x: T | null | undefined): x is T & { echanges: Echange[]; quand: number; id: string; debut: number } =>
  !!x && typeof x === "object" && Array.isArray(x.echanges) && x.echanges.every(echangeOk) && Number.isFinite(x.quand) && typeof x.id === "string" && Number.isFinite(x.debut);

export const anciennes = (): Ancienne[] => {
  const l = lire<Ancienne[]>(CLE_ANCIENNES, []);
  return Array.isArray(l) ? l.filter((a) => propre(a)) : [];
};

// Une proposition restée sans réponse (l'app fermée, la discussion rangée) : elle n'a pas été faite.
export function clore(f: Fil): { fil: Fil; laissee: boolean } {
  const der = f.echanges.at(-1);
  if (!der?.actions?.some((a) => a.etat === "propose")) return { fil: f, laissee: false };
  const actions = der.actions.map((a) => (a.etat === "propose" ? { ...a, etat: "non" as const } : a));
  return { fil: { ...f, echanges: [...f.echanges.slice(0, -1), { ...der, actions }] }, laissee: true };
}

// Ranger une discussion parmi les anciennes (la plus récente d'abord). Une discussion vide ne se garde pas.
export function archiver(f: Fil | null) {
  if (!f || !f.echanges.length) return;
  f = clore(f).fil;
  const l = anciennes().filter((a) => a.id !== f!.id);
  l.unshift({ id: f.id, debut: f.debut, quand: f.quand, echanges: f.echanges.slice(-MAX_ECHANGES) });
  ecrire(CLE_ANCIENNES, l.slice(0, MAX_ANCIENNES));
}
export function oublierAncienne(id: string) { ecrire(CLE_ANCIENNES, anciennes().filter((a) => a.id !== id)); }

// La discussion en cours, relue au démarrage. Trop vieille : elle part chez les anciennes.
// Une proposition qui attendait une réponse quand l'app s'est fermée n'a pas été faite : Echo le saura.
export function chargerFil(now = Date.now(), qui = "La personne"): Fil | null {
  const f = lire<Fil | null>(CLE, null);
  if (!propre(f) || !Array.isArray(f.suite)) { ecrire(CLE, null); return null; }
  if (expire(f, now)) { archiver(f); ecrire(CLE, null); return null; }
  const { fil, laissee } = clore(f);
  if (!laissee) return f;
  const note = `${qui} n'a pas répondu à ta proposition : rien n'en a été fait.`;
  const g = { ...fil, note: [fil.note, note].filter(Boolean).join(" ") };
  ecrire(CLE, g);
  return g;
}
export function garderFil(f: Fil | null) { ecrire(CLE, f); }
export const nouveauFil = (now = Date.now()): Fil => ({ id: nouvelId(), debut: now, quand: now, suite: [], echanges: [] });

// Le rappel de la dernière discussion pour Echo, quand on lui reparle un peu plus tard (court : il part avec la phrase).
// toujours : une discussion qu'on reprend exprès, même vieille.
export function rappelDe(a: Ancienne | undefined, now = Date.now(), place = 700, toujours = false): string {
  if (!a || (!toujours && now - a.quand > RAPPEL) || !a.echanges.length) return "";
  const min = Math.max(1, Math.round((now - a.quand) / 60_000));
  const quand = min < 60 ? `il y a ${min} min` : min < 2880 ? `il y a ${Math.round(min / 60)} h` : `il y a ${Math.round(min / 1440)} jours`;
  const lignes: string[] = [];
  let reste = place - 80;
  for (const e of [...a.echanges].reverse()) {
    const l = `${e.moi ? `Toi : ${e.moi.replace(/\s+/g, " ").slice(0, 160)} / ` : ""}Echo : ${e.echo.replace(/\s+/g, " ").slice(0, 240)}`;
    if (l.length > reste) break;
    lignes.unshift(l);
    reste -= l.length + 3;
  }
  if (!lignes.length) return "";
  return `discussion précédente (${quand}), pour le contexte seulement : ${lignes.join(" | ")}`;
}

// Le titre d'une ancienne discussion : sa première phrase (celle d'Echo, s'il a commencé).
export const titreDe = (a: { echanges: Echange[] }) => {
  const p = (a.echanges[0]?.moi || a.echanges[0]?.echo || "").replace(/\s+/g, " ").trim();
  return p.length > 60 ? `${p.slice(0, 57)}…` : p || "Discussion";
};

// Echo prend l'initiative : un message de lui, sans phrase de la personne (un mot le matin, ce que l'autre vient de faire).
// note : ce qu'Echo en saura avec la phrase suivante. L'écran de discussion (BarreAjout) le range dans la discussion en cours.
export interface Mot { texte: string; note: string }
export const EVT_MOT = "echo-mot";
export const EVT_NON_LU = "echo-non-lu";
// V2 (EC6) : la barre dit quand Echo réfléchit ; l'étoile devient alors « Arrêter » et le dit à la barre.
export const EVT_PENSE = "echo-pense", EVT_ARRETER = "echo-arreter";
// Une photo choisie depuis un module (PhotoPourEcho) : la barre d'Echo s'ouvre avec elle.
export const EVT_PHOTO = "echo-photo";
export function annoncer(mot: Mot) { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Mot>(EVT_MOT, { detail: mot })); }
// Le mot rangé dans la discussion : il s'y ajoute, et la discussion est marquée non lue.
export function avecMot(f: Fil | null, mot: Mot, now = Date.now()): Fil {
  const g = f ?? nouveauFil(now);
  return { ...g, echanges: [...g.echanges, { moi: "", echo: mot.texte }].slice(-MAX_ECHANGES), quand: now, nouveau: true, note: [g.note, mot.note].filter(Boolean).join(" ") };
}
// Les mots qui attendent leur tour (Echo réfléchit ou attend un oui) : gardés tout de suite, pour ne rien perdre si l'app se ferme.
const CLE_ATTENTE = "echo-mots";
const motOk = (m: unknown): m is Mot => !!m && typeof (m as Mot).texte === "string" && typeof (m as Mot).note === "string";
export const motsEnAttente = (): Mot[] => { const l = lire<unknown>(CLE_ATTENTE, []); return Array.isArray(l) ? l.filter(motOk).slice(-20) : []; };
export const garderMotsEnAttente = (l: Mot[]) => ecrire(CLE_ATTENTE, l.length ? l.slice(-20) : null);
export const nonLu = () => lire<Fil | null>(CLE, null)?.nouveau === true || motsEnAttente().length > 0;

// Ce que l'autre vient de faire, dit par Echo. nouvelles : « a ajouté « Dentiste » », « a terminé « Poubelles » ».
export function motDeLAutre(prenom: string, nouvelles: string[]): Mot | null {
  if (!nouvelles.length) return null;
  const liste = nouvelles.slice(0, 5).join(", ");
  const plus = nouvelles.length > 5 ? ` et ${nouvelles.length - 5} autre${nouvelles.length > 6 ? "s" : ""} chose${nouvelles.length > 6 ? "s" : ""}` : "";
  const texte = `${prenom} ${liste}${plus}.`;
  return { texte, note: `pendant ce temps, ${texte}` };
}
