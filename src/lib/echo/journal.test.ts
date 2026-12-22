import { describe, expect, it } from "vitest";
import { faitDepuisHier, type LigneJournal } from "./journal";

const now = new Date("2026-12-22T08:00:00");
const l = (id: string, quand: string, p: Partial<LigneJournal> = {}): LigneJournal => ({ id, quand: new Date(quand).getTime(), par: "Sarah", demande: "", action: id, outil: "ajouter_taches", ...p });

describe("ce qu'Echo a fait, dans le résumé du matin", () => {
  it("depuis hier minuit, le plus récent d'abord, avec qui l'a demandé", () => {
    const r = faitDepuisHier([l("Avant-hier", "2026-12-20T23:59:00"), l("Pain", "2026-12-21T00:00:00"), l("Dentiste", "2026-12-22T07:00:00", { par: "" })], now);
    expect(r).toEqual({ lignes: ["Dentiste", "Pain (demandé par Sarah)"], reste: 0 });
  });
  it("ce qui a été annulé ne se dit pas", () => {
    expect(faitDepuisHier([l("Pain", "2026-12-21T10:00:00", { annule: 1 })], now).lignes).toEqual([]);
  });
  it("trois lignes au plus, le reste est compté", () => {
    const r = faitDepuisHier(["a", "b", "c", "d", "e"].map((x, i) => l(x, `2026-12-21T1${i}:00:00`)), now);
    expect(r.lignes.map((x) => x[0])).toEqual(["e", "d", "c"]);
    expect(r.reste).toBe(2);
  });
});
