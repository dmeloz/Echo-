import { describe, expect, it } from "vitest";
import { momentDe, phraseDuJour, type Jour } from "./moment";
import type { Tache } from "./types";

const t = (titre: string, heure: string, x: Partial<Tache> = {}): Tache => ({ id: titre, titre, qui: "moi", jour: "2026-11-29", heure, niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1, ...x });
const j = (x: Partial<Jour>): Jour => ({ ouvertes: 0, faites: 0, aHeure: [], nowMin: 9 * 60, ...x });

describe("la page qui suit l'heure", () => {
  it("découpe la journée", () => {
    expect([7, 11, 12, 17, 18, 23].map(momentDe)).toEqual(["matin", "matin", "journee", "journee", "soir", "soir"]);
  });
  it("le matin : ce qu'il y a à faire et la prochaine heure", () => {
    expect(phraseDuJour(j({ ouvertes: 3, aHeure: [t("Courses", "15:00")] }), "matin")).toBe("3 choses à faire, la prochaine à 15 h.");
  });
  it("une chose qui approche se met à compter", () => {
    expect(phraseDuJour(j({ ouvertes: 2, aHeure: [t("Dentiste", "09:25", { evt: true, fin: "10:00" })] }), "matin")).toBe("Dentiste dans 25 min. 2 choses à faire.");
    expect(phraseDuJour(j({ ouvertes: 1, aHeure: [t("Dentiste", "08:45", { evt: true, fin: "09:30" })] }), "matin")).toBe("Dentiste en ce moment. 1 chose à faire.");
  });
  it("une tâche un peu en retard (moins de 15 min) est encore « maintenant »", () => {
    expect(phraseDuJour(j({ ouvertes: 1, aHeure: [t("Appeler", "08:50")] }), "matin")).toBe("Appeler maintenant. 1 chose à faire.");
    expect(phraseDuJour(j({ ouvertes: 1, aHeure: [t("Appeler", "08:30")] }), "matin")).toBe("1 chose à faire.");
  });
  it("un rendez-vous plus tard est dit à la fin", () => {
    expect(phraseDuJour(j({ ouvertes: 1, aHeure: [t("Dentiste", "16:00", { evt: true })] }), "matin")).toBe("1 chose à faire. Dentiste à 16 h.");
  });
  it("le soir : le bilan, puis demain", () => {
    const soir = { nowMin: 20 * 60 };
    expect(phraseDuJour(j({ ...soir, faites: 4, demain: t("Médecin", "08:30") }), "soir")).toBe("Tu as fait 4 choses aujourd'hui. Demain commence par Médecin à 8 h 30.");
    expect(phraseDuJour(j({ ...soir, faites: 2, ouvertes: 1 }), "soir")).toBe("Tu as fait 2 choses, il en reste 1.");
    expect(phraseDuJour(j({ ...soir }), "soir")).toBe("Soirée libre.");
  });
});
