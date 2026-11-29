import { describe, expect, it } from "vitest";
import { DEPART, departAFaire, routines, type EtatRoutines } from "./depart";

const base: EtatRoutines = {
  rappels: { actif: true, aLHeure: true, matin: "07:30" }, soleil: true, habituels: true,
  budget: { mois: "décembre", jusquA: "24 décembre" }, echo: { actif: true, seul: false },
};

describe("le nouveau départ", () => {
  it("ne s'affiche qu'une fois, et rien tant que le réglage charge", () => {
    expect(departAFaire(undefined)).toBeUndefined();
    expect(departAFaire(null)).toBe(true);
    expect(departAFaire("ancien")).toBe(true);
    expect(departAFaire(DEPART)).toBe(false);
  });

  it("dit ce qui va tourner, d'après les réglages", () => {
    expect(routines(base)).toEqual([
      "Chaque matin à 7 h 30, ta journée en notification.",
      "Un rappel à l'heure de chaque tâche qui en a une.",
      "Echo remet dans les courses ce que vous achetez souvent.",
      "Le budget de décembre : chaque dépense notée compte, jusqu'au 24 décembre.",
      "Echo te demande avant de changer quoi que ce soit.",
    ]);
  });

  it("une heure ronde s'écrit sans les minutes ; sans notifications, on le dit", () => {
    expect(routines({ ...base, rappels: { actif: true, aLHeure: false, matin: "08:00" } })[0]).toBe("Chaque matin à 8 h, ta journée en notification.");
    const l = routines({ ...base, rappels: { actif: false, aLHeure: true, matin: "07:30" }, habituels: null, budget: null, echo: { actif: true, seul: true } });
    expect(l).toEqual([
      "Chaque matin, ta journée en haut de l'accueil.",
      "Les notifications sont éteintes sur ce téléphone : tu peux les allumer dans Réglages, Notifications.",
      "Echo fait seul les petites choses, et tu peux toujours annuler.",
    ]);
  });
});
