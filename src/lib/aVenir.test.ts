import { describe, expect, it } from "vitest";
import { aVenir } from "./aVenir";
import type { Tache } from "./types";

const t = (titre: string, jour: string, x: Partial<Tache> = {}): Tache => ({ id: titre, titre, qui: "moi", jour, heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1, ...x });
const now = new Date("2026-11-29T10:00:00");
const av = (l: Tache[]) => aVenir(l, now, "moi");

describe("une journée libre", () => {
  it("montre le prochain rendez-vous, même loin, et trois tâches de la semaine à avancer", () => {
    const r = av([
      t("Aujourd'hui", "2026-11-29"),
      t("Pour Sarah", "2026-11-30", { qui: "elle" }),
      t("Lessive", "2026-11-30"),
      t("Dentiste", "2026-12-10", { evt: true, heure: "14:00" }),
      t("Vitres", "2026-12-01"), t("Banque", "2026-12-02"), t("Pneus", "2026-12-03"),
      t("Trop loin", "2026-12-08"),
      t("Faite", "2026-11-30", { fait: 1 }),
      t("iCloud", "2026-11-30", { ical: { uid: "u", href: "h" } }),
    ]);
    expect(r.prochain?.titre).toBe("Dentiste");
    expect(r.avance.map((x) => x.titre)).toEqual(["Lessive", "Vitres", "Banque"]);
  });
  it("sans rendez-vous, le prochain est la première chose qui vient", () => {
    const r = av([t("Vitres", "2026-12-01"), t("Lessive", "2026-11-30", { qui: "nous" })]);
    expect(r.prochain?.titre).toBe("Lessive");
    expect(r.avance.map((x) => x.titre)).toEqual(["Vitres"]);
  });
  it("rien qui vient : rien à montrer", () => {
    expect(av([t("Hier", "2026-11-28")])).toEqual({ prochain: undefined, avance: [] });
  });
  it("un rendez-vous plus tard aujourd'hui est le prochain ; passé, il ne compte plus", () => {
    expect(av([t("Dentiste", "2026-11-29", { evt: true, heure: "15:00", fin: "16:00" }), t("Lessive", "2026-11-30")]).prochain?.titre).toBe("Dentiste");
    expect(av([t("Café", "2026-11-29", { evt: true, heure: "08:00", fin: "09:00" }), t("Lessive", "2026-11-30")]).prochain?.titre).toBe("Lessive");
  });
});
