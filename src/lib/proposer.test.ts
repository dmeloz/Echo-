import { describe, expect, it } from "vitest";
import { enAttente, phraseProposition, proposePar, propositionsPour, renduesA } from "./proposer";
import { construireResume } from "./resume";
import { nettoyerTache } from "./valider";
import type { Tache } from "./types";

const NOMS = { moi: "Dany", elle: "Sarah" };
const now = new Date("2026-12-14T08:00:00");
const t = (x: Partial<Tache>): Tache => ({ id: "a", titre: "Sortir les poubelles", qui: "elle", jour: "2026-12-14", heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1, ...x });

describe("une tâche donnée à l'autre arrive comme une question (V2, VD2)", () => {
  it("donnée à l'autre : elle part comme une proposition de celui qui la donne", () => {
    expect(proposePar("elle", "moi")).toBe("moi");
    expect(proposePar("moi", "elle")).toBe("elle");
  });
  it("pour soi, à deux, ou un rendez-vous : rien à demander", () => {
    expect(proposePar("moi", "moi")).toBeUndefined();
    expect(proposePar("nous", "moi")).toBeUndefined();
    expect(proposePar("elle", "moi", true)).toBeUndefined();
  });
  it("déjà chez l'autre : la question n'est ni reposée ni répondue à sa place", () => {
    expect(proposePar("elle", "moi", false, { qui: "elle" })).toBeUndefined(); // elle l'avait prise
    expect(proposePar("elle", "moi", false, { qui: "elle", propose: "moi" })).toBe("moi"); // elle n'a pas encore répondu
    expect(proposePar("elle", "moi", false, { qui: "moi" })).toBe("moi"); // elle change de main maintenant
  });
  it("celui ou celle qui la reçoit l'enregistre : la question est répondue", () => {
    expect(proposePar("elle", "elle", false, { qui: "elle", propose: "moi" })).toBeUndefined();
  });

  it("la question n'attend que sur le téléphone de celui ou celle qui reçoit", () => {
    const p = t({ propose: "moi" });
    expect(enAttente(p, "elle")).toBe(true);
    expect(enAttente(p, "moi")).toBe(false);
    expect(enAttente(t({ propose: "moi", fait: 5 }), "elle")).toBe(false);
    expect(enAttente(t({}), "elle")).toBe(false); // les tâches d'avant restent comme elles étaient
  });
  it("les plus proches d'abord, et le jour n'est dit que s'il est à venir", () => {
    const l = propositionsPour([t({ id: "b", jour: "2026-12-16", propose: "moi" }), t({ id: "a", propose: "moi" }), t({ id: "c", qui: "moi" })], "elle");
    expect(l.map((x) => x.id)).toEqual(["a", "b"]);
    expect(phraseProposition(l[0], NOMS, now)).toBe("Dany te propose « Sortir les poubelles ».");
    expect(phraseProposition(t({ jour: "2026-12-15", propose: "moi" }), NOMS, now)).toBe("Dany te propose « Sortir les poubelles », demain.");
    expect(phraseProposition(t({ jour: "2026-12-16", propose: "moi" }), NOMS, now)).toBe("Dany te propose « Sortir les poubelles », mercredi 16 déc.");
  });

  it("le résumé du matin la dit à part, et ne la compte pas encore dans la journée", () => {
    const r = construireResume([t({ propose: "moi" }), t({ id: "z", titre: "Appeler le garage" })], NOMS, "elle", now);
    expect(r.phrase).toContain("1 chose pour toi");
    const s = r.sections.find((x) => x.id === "propose");
    expect(s?.titre).toBe("Dany te propose");
    expect(s?.phrase).toBe("« Sortir les poubelles ». Tu prends ? La réponse se donne sur l'accueil.");
    // Sur le téléphone de celui qui l'a donnée, rien de plus : elle est dans la journée de l'autre.
    expect(construireResume([t({ propose: "moi" })], NOMS, "moi", now).sections.map((x) => x.id)).toEqual(["autre"]);
  });

  it("ce qui arrive du foyer : la question n'est gardée que si elle a un sens", () => {
    expect(nettoyerTache({ titre: "x", qui: "elle", propose: "moi" })?.propose).toBe("moi");
    expect(nettoyerTache({ titre: "x", qui: "elle", propose: "elle" })?.propose).toBeUndefined(); // on ne se propose rien à soi
    expect(nettoyerTache({ titre: "x", qui: "nous", propose: "moi" })?.propose).toBeUndefined();
    expect(nettoyerTache({ titre: "x", qui: "elle", propose: "moi", fait: 3 })?.propose).toBe("moi"); // elle revient si on décoche
    expect(nettoyerTache({ titre: "x", qui: "elle", propose: "moi", evt: true, heure: "10:00" })?.propose).toBeUndefined();
    expect(nettoyerTache({ titre: "x", qui: "elle", propose: "n'importe" })?.propose).toBeUndefined();
  });

  it("« Pas moi » : la tâche rendue se lit une fois chez qui l'avait donnée, et nulle part ailleurs", () => {
    const rendue = t({ qui: "moi", rendue: true });
    expect(renduesA([rendue, t({ id: "b", qui: "moi" })], "moi").map((x) => x.id)).toEqual(["a"]);
    expect(renduesA([rendue], "elle")).toEqual([]);
    expect(enAttente(rendue, "moi")).toBe(false);
    expect(nettoyerTache({ titre: "x", qui: "moi", rendue: true })?.rendue).toBe(true);
    expect(nettoyerTache({ titre: "x", qui: "nous", rendue: true })?.rendue).toBeUndefined();
    expect(nettoyerTache({ titre: "x", qui: "elle", propose: "moi", rendue: true })?.rendue).toBeUndefined(); // une question en cours passe devant
    expect(nettoyerTache({ titre: "x", qui: "moi", rendue: true, fait: 3 })?.rendue).toBeUndefined();
  });
});
