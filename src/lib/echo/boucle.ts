import { db } from "../../data/db";
import { auJour, nouvelId, z } from "../dates";
import { MAX_CONVERSATION, MAX_MESSAGES, MAX_PHRASE, MAX_RESULTAT, MAX_SITUATION, MAX_TOURS, photoDe, phraseDe, tailleConversation } from "../../../supabase/functions/_shared/echo-outils";
import { genreFinal, type Action, type ContexteEcho, type Executant } from "./outils";
import { garderRetours, oublierRetours, suivre } from "./retour";
import { ligneDe } from "./confirmation";
import { lireMemoire, memoirePourEcho, type Souvenir } from "./memoire";

// La boucle d'Echo. La phrase part au serveur (qui garde la clé et parle à Claude). Claude répond par du texte,
// ou demande des outils : l'app les exécute ici, sur ses données, et renvoie le résultat. Jusqu'à MAX_TOURS fois.
// Les actions qui changent quelque chose sont gardées de côté et montrées à la personne à la fin (« Oui » / « Non »),
// sauf les petites choses quand le réglage « Petites choses sans demander » est allumé.

// La forme des messages échangés avec le serveur (celle de l'API de Claude, réduite à ce qu'on utilise).
export type Bloc =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: string; [k: string]: unknown }; // la réflexion de Claude, renvoyée telle quelle
export interface ResultatOutil { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean }
// Une phrase avec sa photo (JPEG en base64) : seulement le temps de cette phrase, jamais gardée dans la discussion.
export type PhrasePhoto = [{ type: "image"; source: { type: "base64"; media_type: "image/jpeg"; data: string } }, { type: "text"; text: string }];
export type Message = { role: "user"; content: string | ResultatOutil[] | PhrasePhoto } | { role: "assistant"; content: Bloc[] };
// Ce qu'Echo lit avec la photo : il ne la reverra pas, il doit donc écrire ce qu'il y a lu.
export const NOTE_PHOTO = "une photo accompagne cette phrase, pour cette fois seulement : ensuite tu ne la verras plus, écris dans ta réponse ce que tu y lis d'utile.";
// La discussion à garder : la photo s'en va, la phrase (avec sa note) reste.
const sansPhoto = (messages: Message[]): Message[] =>
  messages.map((m) => { const p = m.role === "user" ? photoDe(m.content) : null; return p ? { role: "user", content: p.texte } : m; });
export interface Tour { content: Bloc[]; stop_reason: string }
export type Appeler = (corps: { mode: "agent"; situation: string; messages: Message[]; outils: string[] }, enDirect?: (texte: string) => void) => Promise<Tour>;

export interface Faite { action: Action; annuler: () => Promise<unknown>; ligne: string }
export interface ResultatEcho {
  reponse: string;
  aConfirmer: Action[];
  faites: Faite[]; // déjà faites (petites choses sans demander)
  // La discussion à reprendre pour la phrase suivante (null : elle s'est arrêtée en route, on repartira de zéro).
  suite: Message[] | null;
  // Echo a lu une photo dans cette discussion : la barre le dit à côté de ce qu'il propose (V2, EC2).
  photoLue?: boolean;
}

// V2 (EC6) : ce qu'Echo fait, dit en clair (une seule ligne, pas un journal). Ce qu'il regarde passe avant ce qu'il prépare.
export const ETAPE_PHOTO = "Je lis la photo…";
const REGARDE: Record<string, string> = {
  voir_jours: "Je regarde l'agenda…", chercher_taches: "Je cherche dans les tâches…", voir_courses: "Je regarde la liste de courses…",
  voir_maison: "Je regarde la maison…", voir_papiers: "Je regarde les papiers…", voir_budget: "Je regarde le budget…", point_du_mois: "Je fais le point du mois…",
};
export function etapeDe(noms: string[]) {
  const vu = noms.find((n) => n in REGARDE);
  return vu ? REGARDE[vu] : "Je prépare ça…";
}

// V2 (EC4) : corriger sur place. Toucher la date, l'heure ou la somme d'une proposition la refait avec la nouvelle valeur,
// par le même outil (mêmes vérifications), sans repasser par Echo. Seules les valeurs qu'Echo a données se touchent ainsi :
// ajouter une heure ou un détail, c'est « Modifier ».
export type Retouche = "jour" | "heure" | "montantFrancs";
export function retouches(a: Action): Retouche[] {
  const e = a.depuis?.entree;
  if (!e) return [];
  const r: Retouche[] = [];
  if (typeof e.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.jour)) r.push("jour");
  if (typeof e.heure === "string" && /^\d{2}:\d{2}$/.test(e.heure)) r.push("heure");
  if (typeof e.montantFrancs === "number" && e.montantFrancs > 0) r.push("montantFrancs");
  return r;
}
export async function retoucher(a: Action, champ: Retouche, valeur: string | number, outils: Record<string, Executant>, ctx: ContexteEcho): Promise<Action | string> {
  const ex = a.depuis ? outils[a.depuis.nom] : undefined;
  if (!a.depuis || !ex?.preparer) return "Ça ne se change pas ici : touche Non, puis redis-le à Echo.";
  const entree = { ...a.depuis.entree, [champ]: valeur };
  // Une fin de rendez-vous suit son début (même durée), pour ne pas finir avant de commencer.
  if (champ === "heure" && typeof a.depuis.entree.heure === "string" && typeof a.depuis.entree.fin === "string" && /^\d{2}:\d{2}$/.test(a.depuis.entree.fin)) {
    const min = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
    const fin = min(String(valeur)) + min(a.depuis.entree.fin) - min(a.depuis.entree.heure);
    entree.fin = fin < 24 * 60 ? `${z(Math.floor(fin / 60))}:${z(fin % 60)}` : "";
  }
  const b = await ex.preparer(entree, ctx);
  if (typeof b === "string") return b;
  b.genre = genreFinal(b);
  b.depuis = { nom: a.depuis.nom, entree };
  return b;
}

// Une discussion trop longue repart à neuf, avec un court rappel de la dernière réponse d'Echo.
// Bien en dessous de MAX_CONVERSATION : la phrase qui vient ajoutera ses propres résultats d'outils.
const TAILLE_MAX = 60_000;
// La phrase passe toujours entière (jusqu'à MAX_PHRASE) ; ce sont les notes de l'app qui sont raccourcies s'il le faut.
// Chaque note tient sur sa ligne et reste entière (le serveur les reconnaît ainsi) : c'est son texte qui est raccourci.
function avecNotes(notes: string[], phrase: string) {
  const p = phrase.slice(0, MAX_PHRASE);
  let place = MAX_PHRASE - p.length, avant = "";
  for (const n of notes.filter(Boolean)) {
    const texte = n.replace(/[\[\]\n\r]+/g, " ").trim().slice(0, Math.max(0, place - 30));
    if (!texte) break;
    const ligne = `[Note de l'app : ${texte}]\n`;
    avant += ligne;
    place -= ligne.length;
  }
  return avant + p;
}
function reprendre(avant: Message[], phrase: string, notes: string[]): Message[] {
  const place = avant.length + 1 + 2 * MAX_TOURS <= MAX_MESSAGES && tailleConversation(avant) < TAILLE_MAX;
  if (!avant.length || place) return [...avant, { role: "user", content: avecNotes(notes, phrase) }];
  const dernier = [...avant].reverse().find((m) => m.role === "assistant");
  const rappel = dernier ? texteDe(dernier.content as Bloc[]).slice(0, 600) : "";
  const [date, ...autres] = notes;
  return [{ role: "user", content: avecNotes([date, rappel && `la discussion a été raccourcie. Ta dernière réponse : « ${rappel} »`, ...autres], phrase) }];
}

// Ce qu'Echo sait du foyer : qui écrit, sa mémoire. Elle ne change presque jamais d'une phrase à l'autre : le début de la
// discussion reste ainsi le même, et Echo garde sa réflexion d'une phrase à l'autre (elle est liée à ce qui la précède).
export function situation(ctx: ContexteEcho, memoire: Souvenir[] | null = []) {
  const { moi, elle } = ctx.noms;
  const tete = `Le foyer : "moi" = ${moi}, "elle" = ${elle}. La personne qui écrit est ${ctx.noms[ctx.proprio]} (place "${ctx.proprio}").`;
  // La mémoire prend la place qui reste sous la limite du serveur (les souvenirs les plus récents d'abord).
  return `${tete}\n${memoirePourEcho(memoire, MAX_SITUATION - tete.length - 100)}`;
}
// La date et l'heure : elles partent avec chaque phrase (une note de l'app), là où elles ne changent plus ensuite.
export function maintenant(ctx: ContexteEcho) {
  const jour = ctx.now.toLocaleDateString("fr-FR", { weekday: "long" });
  return `aujourd'hui : ${jour} ${auJour(0, ctx.now)}, il est ${z(ctx.now.getHours())}:${z(ctx.now.getMinutes())}.`;
}

const texteDe = (blocs: Bloc[]) =>
  // Les retours à la ligne restent (un programme de la journée, une ligne par créneau).
  blocs.flatMap((b) => (b.type === "text" && typeof b.text === "string" ? [b.text] : [])).join("\n")
    .replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const estOutil = (b: Bloc): b is Extract<Bloc, { type: "tool_use" }> =>
  b.type === "tool_use" && typeof b.id === "string" && typeof b.name === "string" && !!b.input && typeof b.input === "object";

export async function lancerEcho(phrase: string, ctx: ContexteEcho, o: {
  appeler: Appeler; outils: Record<string, Executant>; seul: boolean;
  // Une action faite sans demander : notée au journal tout de suite.
  noter?: (a: Action, phrase: string, ctx: ContexteEcho, seul: boolean) => Promise<Faite>;
  // Où ranger ce qui est fait sans demander : l'appelant le garde même si un tour suivant échoue (pour proposer Annuler).
  faites?: Faite[];
  // La discussion jusque-là (Echo se souvient de ce qui a été dit), et la note de l'app sur la proposition précédente.
  discussion?: Message[];
  note?: string;
  // Une photo jointe à la phrase (JPEG en base64, voir photo.ts) : Echo la regarde pour cette phrase.
  photo?: string;
  // La réponse d'Echo pendant qu'il l'écrit (le texte du tour en cours ; "" quand un nouveau tour commence).
  enDirect?: (texte: string) => void;
  // V2 (EC6) : ce qu'Echo fait en ce moment, en une ligne qui se remplace (« Je regarde l'agenda… »).
  etape?: (texte: string) => void;
  // V2 (EC6) : faux quand la personne a touché Arrêter. Echo s'arrête avant le tour suivant (ce qui est fait reste fait).
  continuer?: () => boolean;
}): Promise<ResultatEcho> {
  // Une discussion gardée ne porte jamais de photo (le serveur n'en accepte qu'une, avec la dernière phrase).
  const messages: Message[] = reprendre(sansPhoto(o.discussion ?? []), phrase, [maintenant(ctx), o.photo ? NOTE_PHOTO : "", o.note ?? ""]);
  if (o.photo) {
    const der = messages[messages.length - 1];
    messages[messages.length - 1] = { role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: o.photo } }, { type: "text", text: der.content as string }] };
  }
  // Une photo avec cette phrase, ou plus haut dans la discussion (sa note y reste quand l'image est retirée).
  const photoLue = !!o.photo || messages.some((m) => m.role === "user" && (phraseDe(m.content) ?? "").includes(NOTE_PHOTO));
  const outils = Object.keys(o.outils);
  // « Echo utilise sa mémoire » éteint (V2, EC9) : la mémoire reste, Echo ne la reçoit plus.
  const pause = (await db.reglages.get("echoMemoire"))?.valeur === false;
  const sit = situation(ctx, pause ? null : await lireMemoire());
  const aConfirmer: Action[] = [];
  const faites: Faite[] = o.faites ?? [];
  let dernierTexte = "";

  if (o.photo) o.etape?.(ETAPE_PHOTO);
  for (let tour = 0; tour < MAX_TOURS; tour++) {
    if (o.continuer && !o.continuer()) return { reponse: "", aConfirmer: [], faites, suite: null, photoLue };
    // Les résultats d'outils ont trop rempli la conversation : on s'arrête avec ce qu'on a (le serveur la refuserait).
    if (tailleConversation(messages) > MAX_CONVERSATION - 10_000) break;
    o.enDirect?.("");
    const r = await o.appeler({ mode: "agent", situation: sit, messages, outils }, o.enDirect);
    const blocs = Array.isArray(r.content) ? r.content : [];
    messages.push({ role: "assistant", content: blocs });
    // La réponse est le texte du dernier tour seulement (« Je regarde. » d'un tour précédent n'est pas une réponse).
    dernierTexte = texteDe(blocs);
    const demandes = blocs.filter(estOutil);
    // La discussion ne se garde que si elle finit par une vraie réponse (le serveur refuse une réponse vide ou un outil sans résultat).
    if (r.stop_reason !== "tool_use" || !demandes.length) return { reponse: dernierTexte, aConfirmer, faites, suite: blocs.length && !demandes.length ? sansPhoto(messages) : null, photoLue };

    if (o.continuer && !o.continuer()) return { reponse: "", aConfirmer: [], faites, suite: null, photoLue };
    o.etape?.(etapeDe(demandes.map((d) => d.name)));
    // Tous les résultats d'un tour partent ensemble, dans un seul message.
    const resultats: ResultatOutil[] = [];
    for (const d of demandes) {
      const ex = o.outils[d.name];
      const res = (content: unknown, erreur = false): ResultatOutil => {
        const c = typeof content === "string" ? content : JSON.stringify(content);
        // Le serveur refuse un résultat trop long : on le dit à Echo, qui peut demander moins de jours.
        if (c.length > MAX_RESULTAT) return { type: "tool_result", tool_use_id: d.id, content: "Trop long : demande moins de jours à la fois.", is_error: true };
        return { type: "tool_result", tool_use_id: d.id, content: c, ...(erreur ? { is_error: true } : {}) };
      };
      try {
        if (ex?.lire) { resultats.push(res(await ex.lire(d.input, ctx))); continue; }
        if (!ex?.preparer) { resultats.push(res("Outil inconnu.", true)); continue; }
        const a = await ex.preparer(d.input, ctx);
        if (typeof a === "string") { resultats.push(res(a, true)); continue; }
        a.genre = genreFinal(a);
        a.depuis = { nom: d.name, entree: d.input };
        // Seul, Echo ne fait que des petites choses, et jamais dans une discussion où il a lu une photo : ce qu'on y lit
        // est une donnée, pas un ordre (V2, AS4). Tout le reste attend le oui de la personne, quoi que dise la consigne ou la photo.
        if (o.seul && !photoLue && a.genre === "petit" && o.noter) {
          const f = await o.noter(a, phrase, ctx, true);
          faites.push(f);
          resultats.push(res(`Fait : ${ligneDe(a)}.`));
          continue;
        }
        // Une 2e action sur la même tâche remplace la 1re.
        const i = a.cible ? aConfirmer.findIndex((x) => x.cible === a.cible) : -1;
        if (i >= 0) aConfirmer.splice(i, 1, a); else aConfirmer.push(a);
        resultats.push(res(`Proposé à ${ctx.noms[ctx.proprio]} : ${ligneDe(a)}. Ce sera fait s'il ou elle dit oui.`));
      } catch {
        resultats.push(res("L'app n'a pas pu faire cette action.", true));
      }
    }
    messages.push({ role: "user", content: resultats });
  }
  // Le serveur force une réponse au dernier tour ; si elle manque, on le dit simplement.
  return { reponse: dernierTexte || "J'ai dû m'arrêter là. Voici ce que j'ai préparé.", aConfirmer, faites, suite: null, photoLue };
}

// Faire une action et la noter au journal. Annuler défait l'action et marque la ligne comme annulée.
// seul : Echo l'a fait sans demander (« Petites choses sans demander ») ; le journal le dit (V2, EC5).
export async function executer(a: Action, phrase: string, ctx: ContexteEcho, seul = false): Promise<Faite> {
  // Les lignes touchées sont notées : l'action pourra s'annuler plus tard depuis le journal (retour.ts).
  const { resultat: defaire, retours } = await suivre(() => a.faire());
  const id = nouvelId();
  const ligne = ligneDe(a);
  await db.echo_journal.add({ id, quand: Date.now(), par: ctx.noms[ctx.proprio], demande: phrase.slice(0, 1000), action: ligne.slice(0, 200), outil: a.outil, ...(seul ? { seul: true } : {}), ...(ctx.source ? { source: ctx.source } : {}) });
  await garderRetours(id, retours).catch(() => {});
  return {
    action: a, ligne,
    annuler: async () => { await defaire(); await db.echo_journal.update(id, { annule: Date.now() }); await oublierRetours(id).catch(() => {}); },
  };
}
