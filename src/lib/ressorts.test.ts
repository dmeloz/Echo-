import { describe, expect, it } from "vitest";
import { RESSORTS, courbe } from "./ressorts";

describe("les ressorts d'Echo", () => {
  it("chaque courbe part de 0 et se pose exactement sur 1", () => {
    for (const r of [RESSORTS.details, RESSORTS.doux]) {
      const { points } = courbe(r);
      expect(points[0]).toBe(0);
      expect(points.at(-1)).toBe(1);
    }
  });
  it("les petites choses rebondissent un peu, les grandes à peine", () => {
    const depasse = (r: typeof RESSORTS.details) => Math.max(...courbe(r).points) - 1;
    expect(depasse(RESSORTS.details)).toBeGreaterThan(0.05);
    expect(depasse(RESSORTS.details)).toBeLessThan(0.1);
    expect(depasse(RESSORTS.doux)).toBeLessThan(0.03);
  });
  it("tout est posé en moins d'une seconde", () => {
    expect(courbe(RESSORTS.details).duree).toBeLessThan(1);
    expect(courbe(RESSORTS.doux).duree).toBeLessThan(0.7);
  });
});
