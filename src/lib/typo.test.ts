import { describe, expect, it } from "vitest";
import { typo } from "./typo";

const n = (t: string) => t.replace(/\u00a0/g, "~"); // pour lire l'espace insécable

describe("la ponctuation posée par le code (V2, LI3)", () => {
  it("une espace insécable avant « : », « % » et « CHF »", () => {
    expect(n(typo("Courses : lait"))).toBe("Courses~: lait");
    expect(n(typo(" : "))).toBe("~: ");
    expect(n(typo("Reste 30 %"))).toBe("Reste 30~%");
    expect(n(typo("42.50 CHF et CHF 12"))).toBe("42.50~CHF et CHF~12");
  });
  it("les heures tiennent ensemble", () => {
    expect(n(typo("à 18 h 30, puis 9 h"))).toBe("à 18~h~30, puis 9~h");
    expect(n(typo("2 heures"))).toBe("2 heures");
  });
  it("les guillemets gardent leur mot", () => {
    expect(n(typo("« Dentiste »"))).toBe("«~Dentiste~»");
  });
  it("le reste ne bouge pas : heures écrites 18:30, adresses, textes déjà justes", () => {
    for (const t of ["18:30", "https://exemple.ch", "Fait.", "Courses~: lait".replace("~", "\u00a0")]) expect(typo(t)).toBe(t);
  });
});
