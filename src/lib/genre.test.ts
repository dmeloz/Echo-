import { describe, expect, it } from "vitest";
import { estEvenement } from "./genre";

describe("estEvenement", () => {
  it("un mot de rendez-vous suffit, avec ou sans heure", () => {
    expect(estEvenement("Dentiste", "14:00")).toBe(true);
    expect(estEvenement("Anniversaire de Léa", "")).toBe(true);
    expect(estEvenement("Rendez-vous banque", "")).toBe(true);
    expect(estEvenement("Dîner chez Paul", "20:00")).toBe(true);
  });
  it("une chose à faire reste une tâche, même avec une heure", () => {
    expect(estEvenement("Appeler la banque", "10:00")).toBe(false);
    expect(estEvenement("Sortir les poubelles", "20:30")).toBe(false);
    expect(estEvenement("Prendre les médicaments", "08:00")).toBe(false);
    expect(estEvenement("Aller chercher le colis", "17:00")).toBe(false);
  });
  it("sans heure ni mot de rendez-vous : une tâche", () => {
    expect(estEvenement("Lait", "")).toBe(false);
    expect(estEvenement("Facture Swisscom", "")).toBe(false);
  });
  it("une heure sans geste : un événement", () => {
    expect(estEvenement("Paul et Julie à la maison", "19:00")).toBe(true);
    expect(estEvenement("Garage", "08:30")).toBe(true);
  });
  it("prendre rendez-vous est une chose à faire", () => {
    expect(estEvenement("Prendre rendez-vous chez le dentiste", "")).toBe(false);
    expect(estEvenement("Penser à appeler le dentiste", "")).toBe(false);
  });
  it("un nom ou un mot en -er, -ir, -re n'est pas un geste", () => {
    for (const t of ["Notaire", "Pierre et Julie", "Claire", "Premier cours", "Plombier", "Soirée jeux"]) expect(estEvenement(t, "14:00")).toBe(true);
    for (const t of ["Trier les papiers", "Rendre les livres", "Finir la lessive", "Faire le plein"]) expect(estEvenement(t, "14:00")).toBe(false);
  });
  it("sans heure, une chose à faire qui parle d'une occasion reste une tâche", () => {
    for (const t of ["Cadeau anniversaire maman", "Billets de train", "Entretien voiture"]) expect(estEvenement(t, "")).toBe(false);
  });
  it("pour aujourd'hui sans heure : une tâche, que l'accueil montre", () => {
    expect(estEvenement("Resto", "", true)).toBe(false);
    expect(estEvenement("Resto", "20:00", true)).toBe(true);
  });
});
