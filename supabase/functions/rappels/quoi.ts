// Quels rappels envoyer maintenant ? Fichier sans dépendance : il sert à la fonction du serveur et aux tests.

// repas : le jour de la semaine du rappel « On prévoit les repas ? » (0 = dimanche … 6 = samedi), absent ou null = pas de rappel.
// soir : l'heure du point du soir (« 20:30 »), absent ou null = pas de notification du soir.
// vu : la dernière synchro réussie de ce téléphone (ISO), notée par l'app ; absent ou null = on ne sait pas, rien n'est dit.
export interface Abonne { id: string; place: "moi" | "elle"; fuseau: string; aLHeure: boolean; matin: string | null; repas?: number | null; soir?: string | null; vu?: string | null }
export interface TacheLue { id: string; titre: string; jour: string; heure: string; qui: "moi" | "elle" | "nous"; fait: number | null; evt?: boolean; ical?: unknown }
// Mes horaires du foyer : les jours posés (seuls qui et jour comptent ici), et qui a des horaires fixes (lundi à vendredi, comme lib/fixes.ts).
export interface HorairesLus { poses: Array<{ qui: string; jour: string; code?: string }>; fixes?: string[] }
// Un papier du foyer (Maison → Papiers) : ce qu'il y a à faire, pour quand, et le montant en centimes s'il faut payer.
export interface PapierLu { id: string; titre: string; quoi: string; echeance?: string; fait?: string; montant?: number }
// ouvrir : où Echo s'ouvre quand on touche la notification (« module/partie »). Absent : là où il était.
export interface Envoi { cle: string; titre: string; texte: string; tag: string; ouvrir?: string }

// Le message envoyé au téléphone. Au format « déclaratif » (web_push: 8030, iPhone depuis iOS 18.4) : l'iPhone affiche la
// notification lui-même, sans réveiller le code d'Echo. Avec l'ancien format, une notification que le code n'affichait pas
// (plantage, téléphone pressé) faisait couper l'abonnement par iOS. navigate : l'adresse ouverte au toucher (#module/partie).
// Les anciens champs (titre, texte, tag, ouvrir) restent pour les téléphones plus anciens, lus par public/push.js.
export const SITE = "https://dmeloz.github.io/Echo-/";
export function messagePush(e: Pick<Envoi, "titre" | "texte" | "tag" | "ouvrir">, site = SITE): string {
  const ouvrir = e.ouvrir && /^[a-z]{1,20}\/[a-z]{1,20}$/.test(e.ouvrir) ? e.ouvrir : undefined;
  return JSON.stringify({
    web_push: 8030,
    notification: { title: e.titre, body: e.texte, lang: "fr", navigate: site + (ouvrir ? "#" + ouvrir : ""), ...(e.tag ? { tag: e.tag } : {}) },
    titre: e.titre, texte: e.texte, tag: e.tag, ouvrir,
  });
}
// Un repas du soir du foyer (Cuisine → Semaine). propose = une proposition d'Echo pas encore acceptée.
export interface RepasLu { jour: string; propose?: boolean }

export const FENETRE = 5; // minutes : un rappel part dans les 5 minutes qui suivent son heure (si un passage a été manqué)

const min = (h: string) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const heureFr = (h: string) => h.replace(":", " h ").replace(" h 00", " h").replace(/^0(?=\d)/, "");

// Le jour et l'heure chez la personne (son fuseau), pas ceux du serveur.
export function chezLui(now: Date, fuseau: string): { jour: string; minutes: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

const due = (heure: string, maintenant: number) => { const e = maintenant - min(heure); return e >= 0 && e < FENETRE; };

// « On prévoit les repas ? » : une fois par semaine, le jour choisi, en fin d'après-midi.
export const HEURE_REPAS = "17:00";
export const ASSEZ_DE_REPAS = 4; // la semaine qui vient a déjà au moins 4 soirs prévus : pas besoin de le rappeler
const jourSemaine = (jour: string) => new Date(`${jour}T12:00:00Z`).getUTCDay();
const plusJours = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
// Est-ce le moment du rappel des repas pour ce téléphone ? (Sert aussi au serveur, pour ne lire les repas que ce jour-là.)
export function repasDu(a: Abonne, now: Date): string | null {
  if (typeof a.repas !== "number") return null;
  let ici: { jour: string; minutes: number };
  try { ici = chezLui(now, a.fuseau); } catch { ici = chezLui(now, "Europe/Zurich"); }
  return jourSemaine(ici.jour) === a.repas && due(HEURE_REPAS, ici.minutes) ? ici.jour : null;
}

// Un papier est rappelé le matin 7 jours avant, la veille, et le jour même. Les papiers sont à tout le foyer : chacun est prévenu.
export const AVANT_PAPIER = [7, 1, 0];
const QUOI_PAPIER: Record<string, string> = { payer: "à payer", renouveler: "à renouveler", resilier: "à résilier", repondre: "à répondre" };
const ecartJours = (de: string, a: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
const francs = (c: number) => `${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")} CHF`;

// La règle de src/lib/doublons.ts (même règle que l'app), recopiée ici car ce fichier reste sans dépendance :
// 1. un événement iCloud « Travail », « Travail — C5 » ou « Repos » d'un jour qui a un horaire n'est pas compté ;
// 2. un « Repos » ou « Congé » d'iCloud d'une journée entière n'est pas une chose à faire, sauf si un horaire saisi à la main
//    dit qu'on travaille ce jour-là (les deux se contredisent : la ligne reste).
// Une personne aux horaires fixes (calculés, pas saisis) a un horaire tous les jours, comme completer (lib/fixes.ts) :
// travail en semaine, repos le week-end.
const TRAVAIL = new Set(["C1", "C2", "C3", "C4", "C5", "C6", "FIX"]); // les codes de travail de lib/horaires.ts
const nomSimple = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function sansDoublons(taches: TacheLue[], h: HorairesLus = { poses: [] }): TacheLue[] {
  const poses = new Map(h.poses.map((x) => [x.qui + "|" + x.jour, x.code ?? ""]));
  const aHoraire = (qui: string, jour: string) => poses.has(qui + "|" + jour) || !!h.fixes?.includes(qui);
  return taches.filter((t) => {
    if (!t.evt || !t.ical) return true;
    const n = nomSimple(t.titre);
    const qui = t.qui === "nous" ? ["moi", "elle"] : [t.qui];
    if (!t.heure && /^(repos|conges?)$/.test(n)) return qui.some((q) => TRAVAIL.has(poses.get(q + "|" + t.jour) ?? "") && poses.get(q + "|" + t.jour) !== "FIX");
    return !(/^(travail|repos)(\s*[-–—:]?\s*[a-z]{0,3}\d{0,2})?$/.test(n) && qui.some((q) => aHoraire(q, t.jour)));
  });
}

// Respecter le sommeil (V2, AG4) : le lendemain d'un travail fini à 22 h ou plus tard, rien ne sonne avant 8 h,
// ou une heure avant le début du travail s'il commence plus tôt. Ce qui devait sonner pendant ce temps sonne à la fin du calme.
// Le début et la fin de chaque code de travail de src/lib/horaires.ts, recopiés ici (un test vérifie qu'ils restent pareils).
export const BORNES_TRAVAIL: Record<string, [string, string]> = {
  C1: ["09:00", "22:30"], C2: ["09:00", "15:00"], C3: ["14:00", "22:00"], C4: ["09:00", "14:00"], C5: ["08:00", "16:30"], C6: ["12:00", "21:00"], FIX: ["07:30", "17:00"],
};
export const FIN_TARDIVE = "22:00";
export const REVEIL = "08:00";
// La minute où le calme finit ce jour-là pour cette place, ou null si la veille n'a pas fini tard.
export function finDuCalme(place: string, jour: string, h: HorairesLus = { poses: [] }): number | null {
  const code = (j: string) => h.poses.find((x) => x.qui === place && x.jour === j)?.code
    ?? (h.fixes?.includes(place) && jourSemaine(j) % 6 !== 0 ? "FIX" : "");
  const veille = Object.hasOwn(BORNES_TRAVAIL, code(plusJours(jour, -1))) ? BORNES_TRAVAIL[code(plusJours(jour, -1))] : null;
  if (!veille || min(veille[1]) < min(FIN_TARDIVE)) return null;
  const debut = Object.hasOwn(BORNES_TRAVAIL, code(jour)) ? min(BORNES_TRAVAIL[code(jour)][0]) - 60 : Infinity;
  return Math.max(0, Math.min(min(REVEIL), debut));
}

export function aEnvoyer(a: Abonne, tachesLues: TacheLue[], now: Date, papiers: PapierLu[] = [], repas: RepasLu[] = [], horaires: HorairesLus = { poses: [] }): Envoi[] {
  let ici: { jour: string; minutes: number };
  try { ici = chezLui(now, a.fuseau); } catch { ici = chezLui(now, "Europe/Zurich"); }
  const calme = finDuCalme(a.place, ici.jour, horaires);
  if (calme !== null && ici.minutes < calme) return [];
  // À l'heure dite ; et à la fin du calme, ce qui tombait pendant le calme.
  const tard = (heure: string) => calme !== null && min(heure) < calme && ici.minutes - calme >= 0 && ici.minutes - calme < FENETRE;
  const sonne = (heure: string) => due(heure, ici.minutes) || tard(heure);
  const taches = sansDoublons(tachesLues, horaires);
  const miennes = taches.filter((t) => !t.fait && (t.qui === a.place || t.qui === "nous"));
  const envois: Envoi[] = [];

  if (a.aLHeure) {
    for (const t of miennes) {
      if (t.jour !== ici.jour || !t.heure || !sonne(t.heure)) continue;
      envois.push({ cle: `h|${a.id}|${t.id}|${t.jour}|${t.heure}`, titre: t.titre, texte: `${tard(t.heure) ? "Prévu à" : "C'est l'heure :"} ${heureFr(t.heure)}${t.qui === "nous" ? " · à faire à deux" : ""}`, tag: `tache-${t.id}` });
    }
  }

  if (a.matin && sonne(a.matin)) {
    // Un rendez-vous n'a pas de case à cocher : seuls ceux du jour comptent (comme le résumé dans l'app).
    const jour = miennes.filter((t) => (t.evt ? t.jour === ici.jour : t.jour <= ici.jour));
    if (jour.length) {
      const premiere = [...jour].sort((x, y) => (x.heure ? min(x.heure) : 9999) - (y.heure ? min(y.heure) : 9999))[0];
      const n = jour.length;
      envois.push({
        cle: `m|${a.id}|${ici.jour}`,
        titre: n === 1 ? "Une chose à faire aujourd'hui" : `${n} choses à faire aujourd'hui`,
        texte: `${n === 1 ? "" : "En premier : "}${premiere.titre}${premiere.heure ? ` à ${heureFr(premiere.heure)}` : ""}`,
        tag: "matin",
      });
    }
  }
  // Le point du soir : ce qui reste ouvert ; la notification ouvre la carte du soir de l'accueil (Tout à demain, dépense du jour).
  if (a.soir && sonne(a.soir)) {
    const reste = miennes.filter((t) => !t.evt && t.jour <= ici.jour).length;
    envois.push({
      cle: `s|${a.id}|${ici.jour}`,
      titre: "Le point du soir",
      texte: reste ? `${reste === 1 ? "Une chose est encore ouverte" : `${reste} choses sont encore ouvertes`}. Tu peux tout remettre à demain d'un geste.` : "Tout est fait pour aujourd'hui.",
      tag: "soir", ouvrir: "aujourdhui/soir",
    });
  }
  if (a.matin && sonne(a.matin)) {
    for (const p of papiers) {
      if (!p || typeof p.titre !== "string" || typeof p.quoi !== "string" || !Object.hasOwn(QUOI_PAPIER, p.quoi) || p.fait || typeof p.echeance !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.echeance)) continue;
      const n = ecartJours(ici.jour, p.echeance);
      if (!AVANT_PAPIER.includes(n)) continue;
      const quand = n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`;
      envois.push({
        cle: `p|${a.id}|${p.id}|${p.echeance}|${n}`,
        titre: `${p.titre} : ${QUOI_PAPIER[p.quoi]} ${quand}`,
        texte: p.quoi === "payer" && typeof p.montant === "number" && Number.isInteger(p.montant) && p.montant > 0 ? francs(p.montant) : "Dans Maison, Papiers",
        tag: `papier-${p.id}-${n}`, // un tag par rappel : celui du jour même sonne, même si celui de la veille est encore affiché
      });
    }
  }
  // Plus de nouvelles depuis 48 h (V2, TE4) : on le dit à l'heure du résumé du matin (9 h sans résumé), quand le silence
  // est entre 48 et 72 h, et une seule fois par silence (la clé suit la date des dernières nouvelles).
  // Ce qui n'a pas pu partir de ce téléphone partira à l'ouverture.
  const silence = a.vu ? now.getTime() - Date.parse(a.vu) : NaN;
  if (silence >= 48 * 3600_000 && silence < 72 * 3600_000 && sonne(a.matin ?? "09:00")) envois.push({
    cle: `v|${a.id}|${a.vu}`,
    titre: "Echo attend des nouvelles de ce téléphone",
    texte: "Pas de synchro depuis 2 jours. Ouvre Echo une fois pour tout remettre à jour.",
    tag: "nouvelles", // ouvrir Echo suffit : la synchro part à l'ouverture
  });
  const jourRepas = repasDu(a, now);
  if (jourRepas) {
    // Les sept soirs qui viennent, à partir de demain. Les propositions d'Echo pas encore acceptées ne comptent pas.
    const fin = plusJours(jourRepas, 7);
    const prevus = new Set(repas.filter((r) => r && typeof r.jour === "string" && !r.propose && r.jour > jourRepas && r.jour <= fin).map((r) => r.jour)).size;
    if (prevus < ASSEZ_DE_REPAS) envois.push({
      cle: `r|${a.id}|${jourRepas}`,
      titre: "On prévoit les repas ?",
      texte: prevus ? (prevus > 1 ? `${prevus} soirs sont déjà prévus.` : "Un soir est déjà prévu.") + " Echo peut proposer le reste." : "Deux minutes pour la semaine qui vient. Echo peut proposer.",
      tag: "repas", ouvrir: "cuisine/semaine",
    });
  }
  return envois;
}
