import { describe, expect, it } from "vitest";
import { carteUtile } from "./pile";

const pile = (...urgentes: string[]) => ["planning", "cuisine", "maison", "budget"].map((id) => ({ id, urgente: urgentes.includes(id) }));
const a = (jour: string, h: string) => new Date(`${jour}T${h}:00`);

describe("la carte qui passe devant", () => {
  it("l'urgent d'abord, à toute heure", () => {
    expect(carteUtile(pile("budget"), a("2026-12-28", "17:00"))).toBe("budget");
    expect(carteUtile(pile("maison", "budget"), a("2026-12-28", "09:00"))).toBe("maison");
  });
  it("sinon selon l'heure", () => {
    expect(carteUtile(pile(), a("2026-12-28", "08:00"))).toBe("planning"); // lundi matin
    expect(carteUtile(pile(), a("2026-12-28", "18:00"))).toBe("cuisine");
    expect(carteUtile(pile(), a("2026-12-26", "10:00"))).toBe("maison"); // samedi matin
    expect(carteUtile(pile(), a("2026-12-28", "21:00"))).toBe("planning");
  });
  it("un module éteint : la première carte ; aucune carte : rien", () => {
    expect(carteUtile([{ id: "budget", urgente: false }], a("2026-12-28", "18:00"))).toBe("budget");
    expect(carteUtile([], a("2026-12-28", "18:00"))).toBeUndefined();
  });
});
