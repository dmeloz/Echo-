import { describe, expect, it } from "vitest";
import { prochainAVenir } from "./aVenir";
import type { Tache } from "./types";

const t = (titre: string, jour: string, x: Partial<Tache> = {}): Tache => ({ id: titre, titre, qui: "moi", jour, heure: "", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1, ...x });
const now = new Date("2026-11-29T10:00:00");
const p = (l: Tache[]) => prochainAVenir(l, now)?.titre;

describe("une journée sans rien à faire", () => {
  it("montre le prochain rendez-vous, même loin", () => {
    expect(p([
      t("Aujourd'hui", "2026-11-29"),
      t("Lessive", "2026-11-30"),
      t("Dentiste", "2026-12-10", { evt: true, heure: "14:00" }),
      t("Faite", "2026-11-30", { fait: 1, evt: true }),
    ])).toBe("Dentiste");
  });
  it("sans rendez-vous, le prochain est la première chose qui vient", () => {
    expect(p([t("Vitres", "2026-12-01"), t("Lessive", "2026-11-30", { qui: "nous" })])).toBe("Lessive");
  });
  it("rien qui vient : rien à montrer", () => {
    expect(p([t("Hier", "2026-11-28")])).toBeUndefined();
  });
  it("un rendez-vous plus tard aujourd'hui est le prochain ; passé, il ne compte plus", () => {
    expect(p([t("Dentiste", "2026-11-29", { evt: true, heure: "15:00", fin: "16:00" }), t("Lessive", "2026-11-30")])).toBe("Dentiste");
    expect(p([t("Café", "2026-11-29", { evt: true, heure: "08:00", fin: "09:00" }), t("Lessive", "2026-11-30")])).toBe("Lessive");
  });
});
