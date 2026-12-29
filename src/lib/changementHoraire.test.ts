import { describe, expect, it } from "vitest";
import { changementHoraire } from "./changementHoraire";
import type { Horaire } from "./horaires";
import type { Tache } from "./types";

const noms = { moi: "Dany", elle: "Sarah" };
const now = new Date(2026, 11, 14, 9, 0); // lundi 14 décembre 2026
const t = (x: Partial<Tache>): Tache => ({ id: "a", titre: "Dentiste", qui: "moi", jour: "2026-12-17", heure: "15:00", niveau: null, repete: "", note: "", fait: null, cree: 1, ...x } as Tache);

describe("un horaire qui change, dit en une phrase (V2, AG2)", () => {
  const h: Horaire = { qui: "moi", jour: "2026-12-17", code: "C6", change: true };
  it("dit le nouveau travail et ce qui tombe dessus, pour celui qui tient le téléphone comme pour l'autre", () => {
    expect(changementHoraire([h], [t({})], noms, "moi", [], now)).toEqual({ cle: "moi|2026-12-17|C6", texte: "Ton horaire change jeudi 17 déc. : travail de 12 h à 21 h. « Dentiste » (15 h) tombe pendant le travail." });
    expect(changementHoraire([h], [t({ qui: "nous", titre: "Repas chez Ana", heure: "19:30" })], noms, "elle", [], now)?.texte)
      .toBe("L'horaire de Dany change jeudi 17 déc. : travail de 12 h à 21 h. « Repas chez Ana » (19 h 30) tombe pendant le travail.");
  });
  it("ne compte ni ce qui est fait, ni ce qui est à l'autre, ni ce qui est hors des heures", () => {
    const autres = [t({ fait: 5 }), t({ id: "b", qui: "elle" }), t({ id: "c", heure: "09:00" }), t({ id: "d", heure: "" }), t({ id: "e", heure: "21:00" })];
    expect(changementHoraire([h], autres, noms, "moi", [], now)?.texte).toBe("Ton horaire change jeudi 17 déc. : travail de 12 h à 21 h. Rien de prévu ne tombe dessus.");
  });
  it("un repos se dit simplement ; plusieurs choses se comptent", () => {
    expect(changementHoraire([{ ...h, code: "R" }], [t({})], noms, "moi", [], now)?.texte).toBe("Ton horaire change jeudi 17 déc. : repos.");
    expect(changementHoraire([{ ...h, jour: "2026-12-15", code: "C1" }], [t({ jour: "2026-12-15", heure: "10:00" }), t({ id: "b", jour: "2026-12-15", titre: "Garage", heure: "19:00" }), t({ id: "c", jour: "2026-12-15", titre: "Banque", heure: "20:00" })], noms, "moi", [], now)?.texte)
      .toBe("Ton horaire change demain : travail de 9 h à 14 h et 18 h 30 à 22 h 30. 3 choses tombent pendant le travail : « Dentiste » (10 h), « Garage » (19 h)….");
  });
  it("une fois vu, un jour passé, trop loin ou une première saisie : rien", () => {
    expect(changementHoraire([h], [], noms, "moi", ["moi|2026-12-17|C6"], now)).toBeNull();
    expect(changementHoraire([{ ...h, jour: "2026-12-13" }], [], noms, "moi", [], now)).toBeNull();
    expect(changementHoraire([{ ...h, jour: "2027-01-10" }], [], noms, "moi", [], now)).toBeNull();
    expect(changementHoraire([{ qui: "moi", jour: "2026-12-17", code: "C6" }], [], noms, "moi", [], now)).toBeNull();
    // Le même jour changé une deuxième fois (un autre code) se redit.
    expect(changementHoraire([{ ...h, code: "C5" }], [], noms, "moi", ["moi|2026-12-17|C6"], now)?.cle).toBe("moi|2026-12-17|C5");
  });
});
