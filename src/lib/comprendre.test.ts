import { describe, expect, it } from "vitest";
import { comprendre } from "./comprendre";
import { niveauPropose } from "./importance";

const samedi = new Date("2026-11-21T17:00:00");
const noms = { moi: "Melo", elle: "Sarah" };

describe("comprendre", () => {
  it("jour, heure et pour qui", () => {
    expect(comprendre("Appeler la banque demain 10h pour nous", noms, samedi)).toMatchObject({ titre: "Appeler la banque", jour: "2026-11-22", heure: "10:00", qui: "nous" });
  });
  it("chaque mardi à 20h30", () => {
    expect(comprendre("sortir les poubelles chaque mardi à 20h30", noms, samedi)).toMatchObject({ titre: "Sortir les poubelles", jour: "2026-11-24", heure: "20:30", repete: "semaine" });
  });
  it("prénom de Sarah et « heures »", () => {
    expect(comprendre("Médecin vendredi à 9 heures pour Sarah", noms, samedi)).toMatchObject({ titre: "Médecin", jour: "2026-11-27", heure: "09:00", qui: "elle" });
  });
  it("ce soir et urgent", () => {
    expect(comprendre("rappeler maman ce soir urgent", noms, samedi)).toMatchObject({ titre: "Rappeler maman", heure: "", soir: true, niveau: 2 });
  });
  it("montre ce qu'il a lu, mot pour mot (V2, AU4)", () => {
    expect(comprendre("dentiste mardi 9 h pour Sarah", noms, samedi).lus).toEqual({ jour: "mardi", heure: "9 h", qui: "pour Sarah" });
    expect(comprendre("acheter du pain", noms, samedi).lus).toBeUndefined();
  });
  it("un morceau touché redevient du texte", () => {
    const r = comprendre("dentiste mardi 9 h", noms, samedi, "moi", new Set(["jour"]));
    expect(r).toMatchObject({ titre: "Dentiste mardi", heure: "09:00" });
    expect(r.jour).toBe(comprendre("x", noms, samedi).jour);
    expect(r.lus).toEqual({ heure: "9 h" });
  });
  it("entre guillemets, le texte reste tel quel", () => {
    expect(comprendre("lire « Demain les chiens » jeudi", noms, samedi)).toMatchObject({ titre: "Lire « Demain les chiens »", lus: { jour: "jeudi" } });
    expect(comprendre('regarder "Lundi 8 h" ce soir', noms, samedi)).toMatchObject({ titre: 'Regarder "Lundi 8 h"', heure: "", soir: true });
  });
  it("ce soir d'un autre jour reste du texte", () => {
    expect(comprendre("resto demain ce soir", noms, samedi)).toMatchObject({ titre: "Resto ce soir" });
  });
  it("le même jour de la semaine = la semaine prochaine", () => {
    expect(comprendre("courses samedi", noms, samedi).jour).toBe("2026-11-28");
  });
});

describe("importance proposée", () => {
  it("facture = important", () => expect(niveauPropose({ titre: "Payer la facture", jour: "2026-11-21", heure: "" }, samedi)).toBe(2));
  it("un jour = plus tard", () => expect(niveauPropose({ titre: "Trier les papiers, un jour", jour: "2026-11-21", heure: "" }, samedi)).toBe(0));
  it("heure dans moins de 2 h = important", () => expect(niveauPropose({ titre: "Vétérinaire", jour: "2026-11-21", heure: "18:30" }, samedi)).toBe(2));
  it("en retard = monte d'un cran", () => expect(niveauPropose({ titre: "Arroser", jour: "2026-11-20", heure: "" }, samedi)).toBe(2));
});

describe("le téléphone de Sarah", () => {
  it("par défaut, la tâche est pour la propriétaire", () => {
    expect(comprendre("acheter du pain", noms, samedi, "elle").qui).toBe("elle");
  });
  it("« pour lui » = l'autre personne", () => {
    expect(comprendre("rendez-vous garage pour lui", noms, samedi, "elle")).toMatchObject({ titre: "Rendez-vous garage", qui: "moi" });
  });
  it("« pour moi » sur le téléphone de Melo", () => {
    expect(comprendre("courses pour moi", noms, samedi, "moi").qui).toBe("moi");
  });
});
