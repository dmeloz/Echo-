import { describe, expect, it } from "vitest";
import { brouillonDe, corriger, dejaLa, lignesDe, type Ligne } from "./lireDocument";
import type { Tache } from "../../lib/types";
import { estPdf, preparerDocument } from "../../lib/lecture";

const today = "2026-12-22";
const lue = { titre: "Dentiste", genre: "rendez_vous" as const, jour: "2027-01-14", heure: "14:30", fin: "15:00", jusquau: "", lieu: "", note: "", sur: true };
const doc = (...lignes: Array<Partial<typeof lue>>) => ({ lignes: lignes.map((l) => ({ ...lue, ...l })), ecartees: 0, fiche_horaires: false, remarque: "" });
const tache = (x: Partial<Tache>) => ({ titre: "Dentiste", jour: "2027-01-14", heure: "14:30", ...x }) as Tache;
const ligne = (x: Partial<Ligne> = {}): Ligne => ({ ...lue, id: 0, garde: true, qui: "moi", ...x });

describe("un document devient des lignes d'Agenda", () => {
  it("coche tout, sauf ce qui est passé ou déjà dans l'Agenda", () => {
    const l = lignesDe(doc({}, { titre: "Coiffeur" }, { titre: "Fête", jour: "2026-12-01" }, { titre: "Stage", jour: "2026-12-20", jusquau: "2026-12-24" }), [tache({})], today, "elle");
    expect(l.map((x) => x.garde)).toEqual([false, true, false, true]);
    expect(l.every((x) => x.qui === "elle")).toBe(true);
  });
  it("reconnaît le même rendez-vous écrit un peu autrement, pas un autre", () => {
    expect(dejaLa(lue, [tache({ titre: "dentiste de Dany" })])).toBe(true);
    expect(dejaLa(lue, [tache({ heure: "" })])).toBe(true);
    expect(dejaLa(lue, [tache({ heure: "09:00" })])).toBe(false);
    expect(dejaLa(lue, [tache({ jour: "2027-01-15" })])).toBe(false);
    expect(dejaLa(lue, [tache({ titre: "Dent" })])).toBe(false);
  });
  it("une date corrigée à la main n'est plus à vérifier, et la fin reste après le début", () => {
    expect(corriger(ligne({ sur: false }), { jour: "2027-01-15" }).sur).toBe(true);
    expect(corriger(ligne({ sur: false }), { titre: "Dentiste Sarah" }).sur).toBe(false);
    expect(corriger(ligne(), { heure: "16:00" }).fin).toBe("");
    expect(corriger(ligne(), { heure: "14:00" }).fin).toBe("15:00");
    expect(corriger(ligne({ jusquau: "2027-01-16" }), { jour: "2027-01-20" }).jusquau).toBe("");
  });
  it("un rendez-vous n'a pas de case à cocher, une échéance en a une ; la note dit d'où ça vient", () => {
    const rdv = brouillonDe(ligne({ lieu: "Rue du Lac 3", jusquau: "2027-01-16", note: "Apporter la carte" }), today);
    expect(rdv).toMatchObject({ evt: true, fin: "15:00", heure: "14:30" });
    expect(rdv.note).toBe("Lieu : Rue du Lac 3\nJusqu'au samedi 16 janvier\nApporter la carte\nLu par Echo sur un document.");
    const echeance = brouillonDe(ligne({ genre: "a_faire" }), today);
    expect(echeance).not.toHaveProperty("evt");
    expect(echeance).not.toHaveProperty("fin");
  });
  it("un stage déjà commencé se pose aujourd'hui, avec ses vraies dates en note", () => {
    const b = brouillonDe(ligne({ jour: "2026-12-20", jusquau: "2026-12-24" }), today);
    expect(b).toMatchObject({ jour: today, heure: "" });
    expect(b).not.toHaveProperty("fin");
    expect(b.note).toContain("Du dimanche 20 décembre au jeudi 24 décembre");
  });
  it("un PDF part tel quel, trop lourd il est refusé avant de partir", async () => {
    const pdf = new File(["%PDF-1.7 essai"], "Planning.PDF");
    expect(estPdf(pdf)).toBe(true);
    const { data, type } = await preparerDocument(pdf);
    expect(type).toBe("application/pdf");
    expect(data.startsWith("JVBERi")).toBe(true);
    await expect(preparerDocument(new File([new Uint8Array(5_000_001)], "gros.pdf"))).rejects.toThrow("trop lourd");
  });
});
