import { auJour, heureFr, libelleJour, minutes } from "./dates";
import { CODES, type Code } from "./horaires";
import { niveau } from "./importance";
import { autre, type Noms, type Personne, type Tache } from "./types";
import { enAttente, propositionsPour } from "./proposer";

// Le résumé du matin : ce que la journée réserve, dit en phrases courtes.
// Fait à partir des vraies tâches du téléphone (rien d'inventé). Le temps qu'il fait vient de src/lib/meteo.ts, quand on l'a.

export interface LigneResume { heure?: string; texte: string }
export interface SectionResume { id: "agenda" | "important" | "propose" | "autre" | "semaine"; titre: string; phrase?: string; lignes: LigneResume[]; dit: string }
// sections : d'abord ce qui concerne celui qui lit (agenda, à ne pas oublier, la semaine), puis la journée de l'autre.
// fin : la phrase qui clôt le résumé (« C'est tout pour aujourd'hui. »), pour qu'il se termine au lieu de défiler.
export interface Resume { salut: string; phrase: string; sections: SectionResume[]; fin: string }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

const hh = (h: string) => heureFr(h).replace(/^0/, "");

// travail : le code de travail du jour pour celui qui tient le téléphone (s'il l'a posé dans Mes horaires).
// demain : le résumé du soir. Il raconte la journée de demain (now = demain matin) et parle de « demain ».
export function construireResume(taches: Tache[], noms: Noms, proprio: Personne, now = new Date(), travail?: Code, demain = false, temps = ""): Resume {
  const quand = demain ? "demain" : "aujourd'hui";
  const today = auJour(0, now);
  const lautre = autre(proprio);
  // Ce que l'autre me propose n'est pas encore à moi (lib/proposer.ts) : dit à part, comme une question.
  const proposees = propositionsPour(taches, proprio);
  const pourMoi = (t: Tache) => (t.qui === proprio || t.qui === "nous") && !enAttente(t, proprio);
  // Un événement passé ne traîne pas : seuls ceux d'aujourd'hui comptent.
  const ouvertes = taches.filter((t) => !t.fait && (t.evt ? t.jour === today : t.jour <= today));
  const parHeure = (a: Tache, b: Tache) => minutes(a.heure) - minutes(b.heure);

  const agenda = ouvertes.filter((t) => pourMoi(t) && t.jour === today && t.heure).sort(parHeure);
  const miennes = ouvertes.filter((t) => pourMoi(t) && !t.evt);
  // Un rendez-vous, c'est un événement (pas une tâche qui a une heure, comme « Faire une bolo à 18 h »).
  const rdv = agenda.filter((t) => t.evt);
  const importantes = miennes.filter((t) => niveau(t, now) === 2);
  // Le soir, ce qui reste d'aujourd'hui n'est pas « en retard » : il est simplement encore là demain.
  const enRetard = miennes.filter((t) => t.jour < (demain ? auJour(-1, now) : today));
  const siennes = ouvertes.filter((t) => t.qui === lautre && t.jour === today);
  const semaine = taches
    .filter((t) => !t.fait && pourMoi(t) && t.jour > today && t.jour <= auJour(6, now))
    .sort((a, b) => a.jour.localeCompare(b.jour) || (a.heure ? minutes(a.heure) : 9999) - (b.heure ? minutes(b.heure) : 9999));

  const sections: SectionResume[] = [];
  const plages = travail && CODES[travail].travail ? CODES[travail].plages : [];
  const lignesAgenda = [
    ...plages.map(([a, b]) => ({ m: minutes(a), heure: hh(a), texte: `Travail jusqu'à ${hh(b)}`, dit: `travail de ${hh(a)} à ${hh(b)}` })),
    ...agenda.map((t) => ({ m: minutes(t.heure), heure: hh(t.heure), texte: t.titre + (t.qui === "nous" ? " (à deux)" : ""), dit: `${t.titre} à ${hh(t.heure)}` })),
  ].sort((a, b) => a.m - b.m);
  if (lignesAgenda.length) sections.push({
    id: "agenda", titre: demain ? "Ton agenda de demain" : "Ton agenda",
    lignes: lignesAgenda.map(({ heure, texte }) => ({ heure, texte })),
    dit: "Ton agenda : " + lignesAgenda.map((l) => l.dit).join(", ") + ".",
  });
  if (miennes.length) {
    const bouts = [
      importantes.length ? `${importantes.length > 1 ? "Les plus importantes" : "La plus importante"} : ${importantes.slice(0, 3).map((t) => t.titre).join(", ")}.` : "",
      enRetard.length ? `${pluriel(enRetard.length, "chose")} en retard.` : "",
      `${pluriel(miennes.length, "chose")} pour toi ${quand}.`,
    ].filter(Boolean);
    sections.push({ id: "important", titre: "À ne pas oublier", phrase: bouts.join(" "), lignes: [], dit: bouts.join(" ") });
  }
  if (proposees.length) {
    const titres = proposees.slice(0, 3).map((t) => `« ${t.titre} »`).join(", ") + (proposees.length > 3 ? ` et ${pluriel(proposees.length - 3, "autre")}` : "");
    const p = `${titres}. Tu prends ? La réponse se donne sur l'accueil.`;
    sections.push({ id: "propose", titre: `${noms[lautre]} te propose`, phrase: p, lignes: [], dit: `${noms[lautre]} te propose ${titres}. Tu réponds sur l'accueil.` });
  }
  // Le soir, « now » est demain matin : « demain » voudrait dire après-demain. On écrit alors le nom du jour.
  const nomJour = (j: string) => demain ? new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase()) : libelleJour(j, now);
  if (semaine.length) sections.push({
    id: "semaine", titre: demain ? "Ensuite" : "Cette semaine",
    lignes: semaine.slice(0, 4).map((t) => ({ heure: nomJour(t.jour) + (t.heure ? " " + hh(t.heure) : ""), texte: t.titre })),
    dit: (demain ? "Ensuite : " : "Cette semaine : ") + semaine.slice(0, 4).map((t) => `${t.titre}, ${nomJour(t.jour).toLowerCase()}`).join(" ; ") + ".",
  });

  // La journée de l'autre vient après tout ce qui est à soi.
  if (siennes.length) {
    const premiere = [...siennes].sort((a, b) => (a.heure ? minutes(a.heure) : 9999) - (b.heure ? minutes(b.heure) : 9999))[0];
    const p = `${premiere.titre}${premiere.heure ? " à " + hh(premiere.heure) : ""}${siennes.length > 1 ? `, et ${siennes.length - 1} autre${siennes.length > 2 ? "s choses" : " chose"}` : ""}.`;
    sections.push({ id: "autre", titre: `${noms[lautre]} ${quand}`, phrase: p, lignes: [], dit: `${noms[lautre]} : ${p}` });
  }

  let phrase: string;
  if (!miennes.length && !siennes.length) phrase = proposees.length ? `Rien pour toi ${quand}.` : `Rien de prévu ${quand}. Profite.`;
  else if (!miennes.length) phrase = `Rien pour toi ${quand}.`;
  else phrase = `${demain ? "Demain, journée" : "Journée"} ${miennes.length <= 3 ? "plutôt calme" : "bien remplie"} : ${pluriel(miennes.length, "chose")} pour toi${rdv.length ? ` et ${rdv.length} rendez-vous${rdv.length === 1 ? ` à ${hh(rdv[0].heure)}` : `, le premier à ${hh(rdv[0].heure)}`}` : ""}.`;
  if (travail === "VAC") phrase = (demain ? "Demain, tu es en vacances. " : "Tu es en vacances. ") + phrase;
  else if (plages.length) phrase = `${demain ? "Demain, tu travailles" : "Tu travailles"} ${plages.map(([a, b]) => `de ${hh(a)} à ${hh(b)}`).join(" puis ")}. ` + phrase;
  else if (travail && CODES[travail].travail) phrase = `${demain ? "Demain" : "Aujourd'hui"} : ${CODES[travail].libelle.toLowerCase()}. ` + phrase;
  // Le temps dehors, en tête (« Dehors : 3°, neige ce matin. »), seulement si on l'a.
  if (temps) phrase = `Dehors${demain ? " demain" : ""} : ${temps}. ${phrase}`;
  const salut = `${demain ? "Bonsoir" : "Bonjour"} ${noms[proprio]}.`;
  return { salut, phrase, sections, fin: `C'est tout pour ${quand}.` };
}

// Ce qu'on entend avec « Écouter », dans l'ordre de l'écran : soi, puis ce que disent les modules (le commun), puis l'autre, ce qu'Echo a fait, puis la fin.
export function texteLu(r: Resume, modules: string[] = [], echo = ""): string {
  const soi = r.sections.filter((s) => s.id !== "autre").map((s) => s.dit);
  const lautre = r.sections.filter((s) => s.id === "autre").map((s) => s.dit);
  return [r.salut, r.phrase, ...soi, ...modules, ...lautre, echo, r.fin].filter(Boolean).join(" ");
}
