import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: vi.fn() }));
vi.stubGlobal("navigator", {});

import { db } from "../../data/db";
import { plusJours } from "../dates";
import type { Tache } from "../types";
import { coutMicro } from "../../../supabase/functions/_shared/cout";
import { MAX_SITUATION, MAX_SOUVENIR, MAX_TOURS, MODELE_ECHO, MODELE_PLAN, OUTILS_ECHO, demandeTour, estPlan, outilsPourClaude, sansRienAVerifier } from "../../../supabase/functions/_shared/echo-outils";
import { etapeDe, executer, lancerEcho, retoucher, retouches, type Appeler, type Bloc, type Message, type Tour } from "./boucle";
import { OUTILS_BASE, type ContexteEcho } from "./outils";
import { nettoyerJournal } from "./journal";
import { motDuMatin, NOTE_BONJOUR } from "./initiative";
import { MODULES, outilsEcho } from "../../modules/registre";
import { NOUVEAUTES } from "./nouveautes";

const TOUS = outilsEcho(MODULES);

// Jeudi 26 novembre 2026, 10 h. Dany écrit (place « moi »).
const now = new Date(2026, 10, 26, 10, 0);
const ctx: ContexteEcho = { noms: { moi: "Dany", elle: "Sarah" }, proprio: "moi", now };
const tache = (x: Partial<Tache>): Tache => ({ id: "t1", titre: "Dentiste", qui: "moi", jour: "2026-11-26", heure: "15:00", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1, ...x });

// Un faux serveur : il joue les tours écrits à l'avance et garde ce qu'il a reçu.
function scenario(tours: Tour[]) {
  const recus: Message[][] = [];
  const appeler: Appeler = async (c) => { recus.push(structuredClone(c.messages)); const t = tours.shift(); if (!t) throw new Error("plus de tours"); return t; };
  return { appeler, recus };
}
const outil = (id: string, name: string, input: Record<string, unknown>): Bloc => ({ type: "tool_use", id, name, input });
const texte = (text: string): Tour => ({ content: [{ type: "text", text }], stop_reason: "end_turn" });

beforeEach(async () => {
  await db.taches.clear(); await db.horaires.clear(); await db.corbeille.clear(); await db.echo_journal.clear(); await db.reglages.clear(); await db.echo_memoire.clear();
});

describe("la liste fermée des outils", () => {
  it("chaque outil de la liste est exécuté par l'app, et inversement", () => {
    expect(OUTILS_ECHO.map((o) => o.name).sort()).toEqual(Object.keys(TOUS).sort());
  });
  it("un outil « lire » n'a pas d'action, un outil qui change prépare une action", () => {
    for (const o of OUTILS_ECHO) expect(!!TOUS[o.name].lire).toBe(o.genre === "lire");
  });
  it("Claude ne reçoit pas le genre, et les schémas sont stricts (tous les champs requis), sauf un outil de lecture sans paramètre", () => {
    for (const o of outilsPourClaude()) {
      expect("genre" in o).toBe(false);
      const lecture = OUTILS_ECHO.find((x) => x.name === o.name)!;
      expect("strict" in o && o.strict).toBe(!sansRienAVerifier(lecture));
      expect([...o.input_schema.required].sort()).toEqual(Object.keys(o.input_schema.properties).sort());
    }
  });
});

describe("la limite des outils stricts", () => {
  // L'API accepte au plus 20 outils « strict » par demande : un 21e ferait refuser TOUTES les demandes d'Echo.
  // Avant d'ajouter un outil : retirer strict des outils qui ne font que lire (outilsPourClaude), puis ajuster cet essai.
  it("pas plus de 20 outils stricts envoyés", () => {
    expect(outilsPourClaude().filter((o) => "strict" in o).length).toBeLessThanOrEqual(20);
  });
});

describe("le choix du modèle", () => {
  it("Sonnet pour organiser, Haiku pour une phrase simple", () => {
    expect(estPlan("Ok demain je dois fair les comision aller a landi aller chez fileman Sarah est occuper de 10h- 11h")).toBe(true);
    expect(estPlan("cette semaine garage, banque et ménage")).toBe(true);
    expect(estPlan("dentiste jeudi 15h pour Sarah")).toBe(false);
    expect(estPlan("plus de lait")).toBe(false);
    expect(estPlan("range la vaisselle et sors la poubelle")).toBe(false);
    expect(estPlan("j’ai à faire le garage, les courses")).toBe(true); // l'apostrophe courbe de l'iPhone
  });
  it("toute la phrase garde le même modèle ; une réponse à un plan reste avec Sonnet ; budget presque fini : Haiku", () => {
    const m = (p: string, sansPlan = false) => demandeTour("Le foyer : x", [{ role: "user", content: p }], undefined, { sansPlan });
    expect(m("plus de lait").model).toBe(MODELE_ECHO);
    expect("fallbacks" in m("plus de lait")).toBe(false);
    expect(m("plus de lait")).toMatchObject({ betas: ["thinking-binding-controls-2026-08-01"], thinking: { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } } });
    expect(m("demain je dois aller à Landi et chez Fileman")).toMatchObject({ model: MODELE_PLAN, fallbacks: "default", betas: ["thinking-binding-controls-2026-08-01", "server-side-fallback-2026-07-01"] });
    expect(m("demain je dois aller à Landi et chez Fileman", true).model).toBe(MODELE_ECHO);
    // La note de l'app ne compte pas.
    expect(m("[Note de l'app : Dany a dit oui. Fait : Ajouter : Landi, Fileman, commissions, garage, banque, ménage.]\noui merci").model).toBe(MODELE_ECHO);
    const plan = { role: "user", content: "demain je dois aller à Landi et chez Fileman" };
    const outil = [plan, { role: "assistant", content: [{ type: "tool_use", id: "a", name: "voir_jours", input: {} }] }, { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "{}" }] }];
    expect(demandeTour("Le foyer : x", outil).model).toBe(MODELE_PLAN);
    const rep = [{ type: "text", text: "Voici ton programme." }];
    expect(demandeTour("Le foyer : x", [plan, { role: "assistant", content: rep }, { role: "user", content: "mets plutôt Landi l'après-midi" }]).model).toBe(MODELE_PLAN);
    // Un repli après un refus garde l'en-tête, même avec Haiku.
    const repli = [{ role: "user", content: "salut" }, { role: "assistant", content: [{ type: "fallback" }, ...rep] }, { role: "user", content: "merci" }];
    expect(demandeTour("Le foyer : x", repli)).toMatchObject({ model: MODELE_ECHO, betas: ["thinking-binding-controls-2026-08-01", "server-side-fallback-2026-07-01"] });
  });
  it("le coût suit le vrai modèle, même avec un nom daté", () => {
    const u = { input_tokens: 1000, output_tokens: 1000, cache_read_input_tokens: 10000 };
    expect(coutMicro("claude-haiku-5-5-20261101", u)).toBe(Math.ceil(1000 * 0.1 + 1000 * 0.1 + 1000 * 0.5));
    expect(coutMicro("claude-sonnet-5-5", u)).toBe(Math.ceil(1000 * 2 + 10000 * 0.1 + 1000 * 10));
    expect(coutMicro("autre-modele", u)).toBeGreaterThan(coutMicro("claude-sonnet-5-5", u));
  });
});

describe("la boucle d'Echo", () => {
  it("une phrase sans outil : la réponse revient telle quelle, rien à confirmer", async () => {
    const s = scenario([texte("Bonjour Dany !")]);
    const r = await lancerEcho("salut", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: false });
    expect(r).toMatchObject({ reponse: "Bonjour Dany !", aConfirmer: [], faites: [] });
    expect(s.recus[0]).toEqual([{ role: "user", content: "[Note de l'app : aujourd'hui : jeudi 2026-11-26, il est 10:00.]\nsalut" }]);
  });

  it("regarder puis déplacer : la lecture répond tout de suite, le déplacement attend le oui", async () => {
    await db.taches.add(tache({}));
    await db.horaires.add({ qui: "moi", jour: "2026-11-27", code: "R" });
    const s = scenario([
      { content: [{ type: "text", text: "Je regarde." }, outil("a", "voir_jours", { du: "2026-11-26", au: "2026-11-27" })], stop_reason: "tool_use" },
      { content: [outil("b", "modifier_tache", { id: "t1", titre: "", jour: "2026-11-27", heure: "10:00", qui: "", important: "" })], stop_reason: "tool_use" },
      texte("Je mets le dentiste demain à 10 h, tu es en repos."),
    ]);
    const r = await lancerEcho("mets le dentiste un jour où je ne travaille pas", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: false });
    // Le 2e appel contient le résultat de voir_jours : le repos de Dany vendredi, et le dentiste jeudi.
    const res = s.recus[1].at(-1)!.content as Array<{ content: string; tool_use_id: string }>;
    expect(res[0].tool_use_id).toBe("a");
    const vu = JSON.parse(res[0].content);
    expect(vu.jours[1]).toMatchObject({ jour: "2026-11-27", travail: { Dany: "Repos" } });
    expect(vu.jours[0].taches[0]).toMatchObject({ id: "t1", titre: "Dentiste", heure: "15:00" });
    // La tâche n'a pas bougé tant que Dany n'a pas dit oui.
    expect(r.aConfirmer).toHaveLength(1);
    expect((await db.taches.get("t1"))!.jour).toBe("2026-11-26");
    expect(r.reponse).toBe("Je mets le dentiste demain à 10 h, tu es en repos.");
    // Oui : c'est fait, noté au journal ; Annuler remet tout et marque la ligne.
    const f = await executer(r.aConfirmer[0], "phrase", ctx);
    expect(await db.taches.get("t1")).toMatchObject({ jour: "2026-11-27", heure: "10:00" });
    const [ligne] = await db.echo_journal.toArray();
    expect(ligne).toMatchObject({ par: "Dany", demande: "phrase", outil: "modifier_tache" });
    await f.annuler();
    expect(await db.taches.get("t1")).toMatchObject({ jour: "2026-11-26", heure: "15:00" });
    expect((await db.echo_journal.get(ligne.id))!.annule).toBeTypeOf("number");
  });

  it("un rendez-vous déplacé garde sa durée", async () => {
    await db.taches.add(tache({ evt: true, heure: "14:00", fin: "15:30" }));
    const a = await OUTILS_BASE.modifier_tache.preparer!({ id: "t1", titre: "", jour: "", heure: "16:00", qui: "", important: "" }, ctx);
    if (typeof a === "string") throw new Error(a);
    await a.faire();
    expect(await db.taches.get("t1")).toMatchObject({ heure: "16:00", fin: "17:30" });
  });

  it("un changement montre l'avant et l'après, et le bouton dit où la tâche va (V2, EC1, EC3)", async () => {
    await db.taches.add(tache({}));
    const a = await OUTILS_BASE.modifier_tache.preparer!({ id: "t1", titre: "", jour: "2026-11-27", heure: "09:00", qui: "", important: "" }, ctx);
    if (typeof a === "string") throw new Error(a);
    expect(a.details).toEqual(["aujourd'hui 15 h → demain 09 h"]);
    expect(a).toMatchObject({ bouton: "Déplacer à demain 09 h", recu: "Déplacé à demain 09 h : Dentiste" });
    const don = await OUTILS_BASE.modifier_tache.preparer!({ id: "t1", titre: "", jour: "", heure: "", qui: "elle", important: "" }, ctx);
    if (typeof don === "string") throw new Error(don);
    expect(don.details).toEqual(["Dany → Sarah"]);
    expect(don.bouton).toBe("Changer");
  });

  it("rien trouvé : Echo apprend où il a cherché (V2, EC7)", async () => {
    const r = await OUTILS_BASE.chercher_taches.lire!({ texte: "vétérinaire" }, ctx) as { taches: unknown[]; cherche?: string };
    expect(r.taches).toEqual([]);
    expect(r.cherche).toContain("« veterinaire »");
  });

  it("fait seul : le journal le dit (V2, EC5)", async () => {
    const s = scenario([
      { content: [outil("a", "ajouter_tache", { titre: "Garage", jour: "2026-11-27", heure: "", qui: "", repete: "", important: false, evenement: false, fin: "", etapes: [] })], stop_reason: "tool_use" },
      texte("C'est noté."),
    ]);
    const r = await lancerEcho("garage demain", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: true, noter: executer });
    expect(r.faites).toHaveLength(1);
    expect((await db.echo_journal.toArray())[0]).toMatchObject({ seul: true, action: "Ajouter : Garage (Demain, Dany)" });
  });

  it("une erreur d'outil revient à Echo (pour qu'il corrige), sans rien proposer", async () => {
    const s = scenario([
      { content: [outil("a", "cocher_tache", { id: "inconnu" })], stop_reason: "tool_use" },
      texte("Je ne trouve pas cette tâche."),
    ]);
    const r = await lancerEcho("coche le truc", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: false });
    const res = s.recus[1].at(-1)!.content as Array<{ is_error?: boolean }>;
    expect(res[0].is_error).toBe(true);
    expect(r.aConfirmer).toEqual([]);
  });

  it("petites choses sans demander : faites tout de suite, mais effacer reste demandé", async () => {
    await db.taches.add(tache({ id: "t2", titre: "Poubelles" }));
    const s = scenario([
      { content: [
        outil("a", "ajouter_tache", { titre: "Garage", jour: "2026-11-27", heure: "", qui: "moi", repete: "", important: false, evenement: false, fin: "", etapes: [] }),
        outil("b", "supprimer_tache", { id: "t2" }),
      ], stop_reason: "tool_use" },
      texte("J'ajoute le garage, et j'efface les poubelles si tu veux."),
    ]);
    const r = await lancerEcho("garage demain et oublie les poubelles", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: true, noter: executer });
    expect(r.faites.map((f) => f.action.outil)).toEqual(["ajouter_tache"]);
    expect(r.aConfirmer.map((a) => a.outil)).toEqual(["supprimer_tache"]);
    expect((await db.taches.toArray()).map((t) => t.titre).sort()).toEqual(["Garage", "Poubelles"]);
  });

  it("toucher aux choses de l'autre est toujours demandé, même avec le réglage", async () => {
    await db.taches.add(tache({ qui: "elle", titre: "Pharmacie" }));
    const s = scenario([
      { content: [outil("a", "cocher_tache", { id: "t1" })], stop_reason: "tool_use" },
      texte("Je coche la pharmacie de Sarah ?"),
    ]);
    const r = await lancerEcho("la pharmacie c'est fait", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: true, noter: executer });
    expect(r.faites).toEqual([]);
    expect(r.aConfirmer[0]).toMatchObject({ outil: "cocher_tache", genre: "gros" });
  });

  it("à partir d'une photo, rien n'est fait seul, même une petite chose (V2, AS4)", async () => {
    const s = scenario([
      { content: [outil("a", "ajouter_tache", { titre: "Garage", jour: "2026-11-27", heure: "", qui: "moi", repete: "", important: false, evenement: false, fin: "", etapes: [] })], stop_reason: "tool_use" },
      texte("J'ajoute le garage ?"),
    ]);
    const r = await lancerEcho("regarde ce courrier", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: true, noter: executer, photo: "QUJD" });
    expect(r.faites).toEqual([]);
    expect(r.aConfirmer.map((a) => a.outil)).toEqual(["ajouter_tache"]);
    expect(await db.taches.count()).toBe(0);
  });

  it("la phrase suivante d'une discussion où une photo a été lue : rien n'est fait seul non plus", async () => {
    const tour = () => ({ content: [outil("a", "ajouter_tache", { titre: "Virer 500 fr.", jour: "2026-11-27", heure: "", qui: "moi", repete: "", important: false, evenement: false, fin: "", etapes: [] })], stop_reason: "tool_use" });
    const s1 = scenario([texte("Sur le courrier, je lis : virer 500 fr.")]);
    const r1 = await lancerEcho("regarde ce courrier", ctx, { appeler: s1.appeler, outils: OUTILS_BASE, seul: true, noter: executer, photo: "QUJD" });
    const s2 = scenario([tour(), texte("Je l'ajoute ?")]);
    const r2 = await lancerEcho("ok merci", ctx, { appeler: s2.appeler, outils: OUTILS_BASE, seul: true, noter: executer, discussion: r1.suite! });
    expect(r2.faites).toEqual([]);
    expect(r2.aConfirmer.map((a) => a.outil)).toEqual(["ajouter_tache"]);
  });

  it("l'argent et ce qui efface sont toujours demandés, quoi que dise la liste de l'app (V2, AS4)", () => {
    const genre = (n: string) => OUTILS_ECHO.find((o) => o.name === n)?.genre;
    expect(["ajouter_depense", "oublier", "supprimer_tache"].map(genre)).toEqual(["gros", "gros", "gros"]);
  });

  it("ajouter pour l'autre, ou lui donner une tâche, est toujours demandé", async () => {
    await db.taches.add(tache({ titre: "Courses" }));
    const ajout = await OUTILS_BASE.ajouter_tache.preparer!({ titre: "Pharmacie", jour: "2026-11-27", heure: "", qui: "elle", repete: "", important: false, evenement: false, fin: "", etapes: [] }, ctx);
    const don = await OUTILS_BASE.modifier_tache.preparer!({ id: "t1", titre: "", jour: "", heure: "", qui: "elle", important: "" }, ctx);
    expect(ajout).toMatchObject({ genre: "gros" });
    expect(don).toMatchObject({ genre: "gros" });
  });

  it("cochée entre-temps par l'autre : Annuler ne défait pas son geste", async () => {
    await db.taches.add(tache({ titre: "Pharmacie" }));
    const a = await OUTILS_BASE.cocher_tache.preparer!({ id: "t1" }, ctx);
    if (typeof a === "string") throw new Error(a);
    await db.taches.update("t1", { fait: 5, faitLe: "2026-11-26", faitPar: "elle" });
    const annuler = await a.faire();
    await annuler();
    expect((await db.taches.get("t1"))!.fait).toBe(5);
  });

  it("deux actions sur la même tâche : la dernière remplace la première", async () => {
    await db.taches.add(tache({}));
    const m = (jour: string) => outil(jour, "modifier_tache", { id: "t1", titre: "", jour, heure: "", qui: "", important: "" });
    const s = scenario([
      { content: [m("2026-11-27")], stop_reason: "tool_use" },
      { content: [m("2026-11-28")], stop_reason: "tool_use" },
      texte("Samedi alors."),
    ]);
    const r = await lancerEcho("déplace le dentiste", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: false });
    expect(r.aConfirmer).toHaveLength(1);
    expect(r.aConfirmer[0].details.join(" ")).toContain("samedi");
  });

  it("au plus 8 tours par phrase, même si Echo continue de demander des outils", async () => {
    const tours = Array.from({ length: 10 }, (_, i): Tour => ({ content: [outil("x" + i, "chercher_taches", { texte: "rien" })], stop_reason: "tool_use" }));
    const s = scenario(tours);
    const r = await lancerEcho("cherche", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: false });
    expect(s.recus).toHaveLength(MAX_TOURS);
    expect(r.reponse).toMatch(/arrêter/);
    expect(r.suite).toBeNull(); // arrêtée en route : la phrase suivante repart de zéro
  });

  it("une discussion : Echo reçoit ce qui a été dit, et la note de l'app sur la proposition d'avant", async () => {
    const s = scenario([texte("Tu veux le garage samedi ?"), texte("D'accord, dimanche alors.")]);
    const r1 = await lancerEcho("cale le garage", ctx, { appeler: s.appeler, outils: TOUS, seul: false });
    await lancerEcho("non plutôt dimanche", ctx, { appeler: s.appeler, outils: TOUS, seul: false, discussion: r1.suite!, note: "rien n'a été fait." });
    expect(s.recus[1]).toEqual([
      { role: "user", content: "[Note de l'app : aujourd'hui : jeudi 2026-11-26, il est 10:00.]\ncale le garage" },
      { role: "assistant", content: [{ type: "text", text: "Tu veux le garage samedi ?" }] },
      { role: "user", content: "[Note de l'app : aujourd'hui : jeudi 2026-11-26, il est 10:00.]\n[Note de l'app : rien n'a été fait.]\nnon plutôt dimanche" },
    ]);
    // Le début de la discussion ne change pas d'une phrase à l'autre (la réflexion d'Echo y reste liée).
    expect(s.recus[1][0]).toEqual(s.recus[0][0]);
  });

  it("une discussion trop longue repart à neuf avec un rappel", async () => {
    const longue: Message[] = [];
    for (let i = 0; i < 30; i++) longue.push({ role: "user", content: "phrase " + i }, { role: "assistant", content: [{ type: "text", text: "réponse " + i }] });
    const s = scenario([texte("ok")]);
    await lancerEcho("et maintenant ?", ctx, { appeler: s.appeler, outils: TOUS, seul: false, discussion: longue });
    expect(s.recus[0]).toHaveLength(1);
    expect(s.recus[0][0].content).toMatch(/réponse 29[\s\S]*et maintenant/);
  });

  it("courses : Echo voit la liste et ajoute sans doubler", async () => {
    await db.cuisine_courses.clear();
    const a = await TOUS.ajouter_courses.preparer!({ articles: [{ nom: "Lait", qte: "2" }, { nom: "Pain", qte: "" }] }, ctx);
    if (typeof a === "string") throw new Error(a);
    await a.faire();
    const b = await TOUS.ajouter_courses.preparer!({ articles: [{ nom: "lait", qte: "" }] }, ctx);
    if (typeof b === "string") throw new Error(b);
    await b.faire();
    const vu = await TOUS.voir_courses.lire!({}, ctx) as { articles: Array<{ nom: string }> };
    expect(vu.articles.map((x) => x.nom).sort()).toEqual(["Lait", "Pain"]);
  });

  it("une réponse vide ne se garde pas comme discussion (le serveur la refuserait)", async () => {
    const s = scenario([{ content: [], stop_reason: "end_turn" }]);
    const r = await lancerEcho("salut", ctx, { appeler: s.appeler, outils: TOUS, seul: false });
    expect(r.suite).toBeNull();
  });

  it("Echo ne reçoit que les outils que l'app a (modules allumés)", async () => {
    const noms: string[][] = [];
    const appeler: Appeler = async (c) => { noms.push(c.outils); return texte("ok"); };
    await lancerEcho("salut", ctx, { appeler, outils: OUTILS_BASE, seul: false });
    expect(noms[0]).not.toContain("ajouter_courses");
    expect(noms[0]).toContain("voir_jours");
  });

  it("une longue phrase passe entière : c'est la note de l'app qui est raccourcie", async () => {
    const s = scenario([texte("ok")]);
    const phrase = "x".repeat(2990) + " FIN";
    await lancerEcho(phrase, ctx, { appeler: s.appeler, outils: TOUS, seul: false, note: "n".repeat(500) });
    const c = s.recus[0][0].content as string;
    expect(c.endsWith(" FIN")).toBe(true);
    expect(c.length).toBeLessThanOrEqual(3000);
  });

  it("Annuler des courses remet un article déjà là comme avant", async () => {
    await db.cuisine_courses.clear();
    const a0 = await TOUS.ajouter_courses.preparer!({ articles: [{ nom: "Lait", qte: "1" }] }, ctx);
    if (typeof a0 === "string") throw new Error(a0);
    await a0.faire();
    const lait = (await db.cuisine_courses.toArray())[0];
    await db.cuisine_courses.update(lait.id, { fait: 5 });
    const a = await TOUS.ajouter_courses.preparer!({ articles: [{ nom: "Lait", qte: "2" }, { nom: "Pain", qte: "" }] }, ctx);
    if (typeof a === "string") throw new Error(a);
    const defaire = await a.faire();
    expect((await db.cuisine_courses.get(lait.id))!.fait).toBeNull();
    await defaire();
    const apres = await db.cuisine_courses.toArray();
    expect(apres).toHaveLength(1);
    expect(apres[0]).toMatchObject({ fait: 5, qte: "1" });
  });

  it("la mémoire : Echo retient, la retrouve à la phrase suivante, et oublie", async () => {
    const s = scenario([
      { content: [outil("r1", "retenir", { texte: "Dany fait les courses le samedi" })], stop_reason: "tool_use" },
      texte("C'est retenu."),
      texte("ok"),
    ]);
    const recus: string[] = [];
    const appeler: Appeler = (c) => { recus.push(c.situation); return s.appeler(c); };
    const r = await lancerEcho("retiens que je fais les courses le samedi", ctx, { appeler, outils: TOUS, seul: false });
    expect(await db.echo_memoire.count()).toBe(0); // proposé, pas encore retenu
    await executer(r.aConfirmer[0], "retiens", ctx);
    const [m] = await db.echo_memoire.toArray();
    expect(m).toMatchObject({ texte: "Dany fait les courses le samedi", par: "Dany" });
    expect(recus[0]).toMatch(/mémoire du foyer est vide/);
    await lancerEcho("salut", ctx, { appeler, outils: TOUS, seul: false });
    expect(recus[2]).toContain(`[${m.id}] Dany fait les courses le samedi`);
    expect(await TOUS.retenir.preparer!({ texte: "dany fait les courses le samedi" }, ctx)).toBe("C'est déjà dans ta mémoire.");
    const o = await TOUS.oublier.preparer!({ id: m.id }, ctx);
    if (typeof o === "string") throw new Error(o);
    const remettre = await o.faire();
    expect(await db.echo_memoire.count()).toBe(0);
    await remettre();
    expect(await db.echo_memoire.count()).toBe(1);
  });

  it("la situation reste sous la limite du serveur, même mémoire pleine", async () => {
    for (let i = 0; i < 45; i++) await db.echo_memoire.add({ id: "x".repeat(20) + i, quand: i, texte: "x".repeat(MAX_SOUVENIR), par: "Dany" });
    const recus: string[] = [];
    await lancerEcho("salut", ctx, { appeler: async (c) => { recus.push(c.situation); return texte("ok"); }, outils: TOUS, seul: false });
    expect(recus[0].length).toBeLessThanOrEqual(MAX_SITUATION);
  });

  it("ce qu'Echo ne sait pas faire est noté pour plus tard", async () => {
    await TOUS.signaler_manque.lire!({ besoin: "Envoyer un SMS à Sarah" }, ctx);
    const r = await db.reglages.get("echoManques");
    expect((r!.valeur as Array<{ besoin: string }>)[0].besoin).toBe("Envoyer un SMS à Sarah");
  });

  it("voir_jours ne montre pas plus de 14 jours", async () => {
    const r = await OUTILS_BASE.voir_jours.lire!({ du: "2026-11-26", au: plusJours("2026-11-26", 40) }, ctx) as { jours: unknown[]; note?: string };
    expect(r.jours).toHaveLength(14);
    expect(r.note).toMatch(/14 jours/);
  });

  it("voir_jours donne nos moments libres à deux, sauf si le réglage est éteint (V2, AG3)", async () => {
    // Samedi 28 novembre 2026 : Sarah au repos (horaires fixes), Dany au repos aussi.
    await db.horaires.put({ qui: "moi", jour: "2026-11-28", code: "R" });
    const r = await OUTILS_BASE.voir_jours.lire!({ du: "2026-11-28", au: "2026-11-28" }, ctx) as { momentsLibresADeux?: string };
    expect(r.momentsLibresADeux).toBe("samedi toute la journée");
    await db.reglages.put({ cle: "momentsLibres", valeur: false });
    expect(((await OUTILS_BASE.voir_jours.lire!({ du: "2026-11-28", au: "2026-11-28" }, ctx)) as { momentsLibresADeux?: string }).momentsLibresADeux).toBeUndefined();
    await db.reglages.delete("momentsLibres");
    await db.horaires.where("jour").equals("2026-11-28").delete();
  });

  it("les horaires fixes de Sarah sont vus sans être posés", async () => {
    const r = await OUTILS_BASE.voir_jours.lire!({ du: "2026-11-26", au: "2026-11-26" }, ctx) as { jours: Array<{ travail: Record<string, string> }> };
    expect(r.jours[0].travail.Sarah).toMatch(/Travail/);
  });
});

describe("le journal (synchro)", () => {
  it("une ligne valide passe, une ligne abîmée est écartée", () => {
    expect(nettoyerJournal({ id: "a", quand: 1, par: "Dany", demande: "x", action: "Ajouter : Garage", outil: "ajouter_tache" })).toMatchObject({ id: "a", action: "Ajouter : Garage" });
    expect(nettoyerJournal({ id: "a", quand: "hier", action: "x" })).toBeNull();
    expect(nettoyerJournal(null)).toBeNull();
  });
});

describe("le mot du matin", () => {
  it("Echo ne reçoit que les outils pour regarder, et son mot revient avec une note pour la suite", async () => {
    const outilsRecus: string[][] = [];
    const s = scenario([{ content: [outil("a", "voir_jours", { du: "2026-11-26", au: "2026-11-26" })], stop_reason: "tool_use" }, texte("Bonjour Dany ! Dentiste à 15 h.")]);
    const appeler: Appeler = (c, d) => { outilsRecus.push(c.outils); return s.appeler(c, d); };
    const m = await motDuMatin(ctx, appeler, TOUS);
    expect(m?.texte).toBe("Bonjour Dany ! Dentiste à 15 h.");
    expect(m?.note).toContain("Bonjour Dany");
    expect(s.recus[0][0].content).toContain(NOTE_BONJOUR);
    expect(demandeTour("Le foyer : x", s.recus[0]).model).toBe(MODELE_ECHO); // un petit mot : Haiku
    expect(outilsRecus[0]).toContain("voir_jours");
    expect(outilsRecus[0]).not.toContain("ajouter_tache");
    expect(outilsRecus[0].every((n) => OUTILS_ECHO.find((o) => o.name === n)?.genre === "lire")).toBe(true);
  });
});

describe("les mises à jour d'Echo", () => {
  it("la plus récente d'abord, chacune avec un titre unique et au moins une phrase", () => {
    expect(NOUVEAUTES.length).toBeGreaterThan(0);
    expect(NOUVEAUTES.map((n) => n.jour)).toEqual([...NOUVEAUTES.map((n) => n.jour)].sort().reverse());
    expect(new Set(NOUVEAUTES.map((n) => n.titre)).size).toBe(NOUVEAUTES.length);
    expect(NOUVEAUTES.every((n) => /^\d{4}-\d{2}-\d{2}$/.test(n.jour) && n.titre && n.points.length > 0 && n.points.every(Boolean))).toBe(true);
  });
});

describe("pendant qu'Echo travaille, et corriger sur place (V2, EC6, EC4)", () => {
  const ajout = (x: Record<string, unknown> = {}) => outil("a", "ajouter_tache", { titre: "Dentiste", jour: "2026-11-27", heure: "15:00", qui: "elle", repete: "", important: false, evenement: true, fin: "16:00", etapes: [], ...x });

  it("une ligne d'état dit ce qu'Echo regarde, puis ce qu'il prépare", async () => {
    const etapes: string[] = [];
    const s = scenario([
      { content: [outil("a", "voir_jours", { du: "2026-11-26", au: "2026-11-27" }), outil("b", "chercher_taches", { texte: "dentiste" })], stop_reason: "tool_use" },
      { content: [ajout()], stop_reason: "tool_use" },
      texte("C'est proposé à Sarah."),
    ]);
    await lancerEcho("dentiste demain 15 h pour Sarah", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: false, etape: (t) => etapes.push(t) });
    expect(etapes).toEqual(["Je regarde l'agenda…", "Je prépare ça…"]);
    expect(etapeDe(["ajouter_courses", "voir_courses"])).toBe("Je regarde la liste de courses…");
  });

  it("Arrêter : Echo s'arrête avant le tour suivant, ce qu'il a déjà fait seul reste fait", async () => {
    let encore = true;
    const s = scenario([
      { content: [outil("a", "ajouter_tache", { titre: "Garage", jour: "2026-11-27", heure: "", qui: "moi", repete: "", important: false, evenement: false, fin: "", etapes: [] })], stop_reason: "tool_use" },
      texte("jamais lu"),
    ]);
    // Arrêter touché pendant qu'Echo faisait le garage : le tour suivant n'a pas lieu.
    const noter: typeof executer = async (...x) => { const f = await executer(...x); encore = false; return f; };
    const r = await lancerEcho("garage demain", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: true, noter, continuer: () => encore });
    expect(s.recus).toHaveLength(1);
    expect(r).toMatchObject({ reponse: "", aConfirmer: [], suite: null });
    expect(r.faites).toHaveLength(1);
    expect(await db.taches.count()).toBe(1);
    // Arrêter touché pendant que le serveur répond : ce qu'il demandait n'est pas fait.
    const t = scenario([{ content: [outil("b", "ajouter_tache", { titre: "Pharmacie", jour: "2026-11-27", heure: "", qui: "moi", repete: "", important: false, evenement: false, fin: "", etapes: [] })], stop_reason: "tool_use" }]);
    let fini = false;
    const appeler: Appeler = async (c) => { const x = await t.appeler(c); fini = true; return x; };
    expect(await lancerEcho("pharmacie demain", ctx, { appeler, outils: OUTILS_BASE, seul: true, noter: executer, continuer: () => !fini })).toMatchObject({ faites: [], aConfirmer: [] });
    expect(await db.taches.count()).toBe(1);
  });

  it("la date, l'heure ou la somme d'une proposition se changent sans repasser par Echo, avec les mêmes vérifications", async () => {
    const s = scenario([{ content: [ajout()], stop_reason: "tool_use" }, texte("Proposé à Sarah.")]);
    const r = await lancerEcho("dentiste demain 15 h pour Sarah", ctx, { appeler: s.appeler, outils: OUTILS_BASE, seul: false });
    const a = r.aConfirmer[0];
    expect(retouches(a)).toEqual(["jour", "heure"]);
    // Une autre heure : le rendez-vous garde sa durée ; rien n'est écrit avant le oui.
    const b = await retoucher(a, "heure", "17:30", OUTILS_BASE, ctx);
    if (typeof b === "string") throw new Error(b);
    expect(b.depuis?.entree).toMatchObject({ heure: "17:30", fin: "18:30" });
    expect(b.genre).toBe("gros"); // toujours pour Sarah : toujours demandé
    expect(await db.taches.count()).toBe(0);
    const c = await retoucher(b, "jour", "2026-11-30", OUTILS_BASE, ctx);
    if (typeof c === "string") throw new Error(c);
    await c.faire();
    expect(await db.taches.toArray()).toMatchObject([{ titre: "Dentiste", jour: "2026-11-30", heure: "17:30", fin: "18:30", qui: "elle" }]);
    // Une valeur qui ne tient pas : l'outil la refuse, comme pour Echo.
    expect(typeof await retoucher(a, "jour", "demain", OUTILS_BASE, ctx)).toBe("string");
    // Sans heure donnée par Echo, il n'y a pas d'heure à toucher (c'est « Modifier »).
    const sans = await OUTILS_BASE.ajouter_tache.preparer!({ titre: "Garage", jour: "2026-11-27", heure: "", qui: "moi", repete: "", important: false, evenement: false, fin: "", etapes: [] }, ctx);
    if (typeof sans === "string") throw new Error(sans);
    expect(retouches(sans)).toEqual([]); // préparé hors de la boucle : rien à refaire
  });
});
