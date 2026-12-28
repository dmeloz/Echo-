import { describe, expect, it } from "vitest";
import { joursProposes } from "./dates";

const jours = (d: string) => joursProposes(new Date(d + "T10:00:00")).map((x) => `${x.nom} ${x.jour}`);

describe("joursProposes", () => {
  it("un lundi : quatre jours, la semaine prochaine dans sept jours", () => {
    expect(jours("2026-12-28")).toEqual(["Aujourd'hui 2026-12-28", "Demain 2026-12-29", "Ce week-end 2027-01-02", "Semaine prochaine 2027-01-04"]);
  });
  it("un vendredi, un samedi, un dimanche : jamais deux fois le même jour", () => {
    expect(jours("2027-01-01")).toEqual(["Aujourd'hui 2027-01-01", "Demain 2027-01-02", "Semaine prochaine 2027-01-04"]);
    expect(jours("2027-01-02")).toEqual(["Aujourd'hui 2027-01-02", "Demain 2027-01-03", "Semaine prochaine 2027-01-04"]);
    expect(jours("2027-01-03")).toEqual(["Aujourd'hui 2027-01-03", "Demain 2027-01-04", "Ce week-end 2027-01-09"]);
  });
});
