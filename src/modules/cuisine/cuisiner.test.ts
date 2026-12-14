import { describe, expect, it } from "vitest";
import { adapterQte, dureesEtape, morceauxEtape, nomDuree } from "./donnees";

describe("le mode Cuisiner (V2, CU6 et CU7)", () => {
  it("adapte les quantités aux portions", () => {
    expect(adapterQte("200 g", 1.5)).toBe("300 g");
    expect(adapterQte("1/2 l", 1.5)).toBe("1 l");
    expect(adapterQte("½ botte", 3)).toBe("1,5 botte");
    expect(adapterQte("3", 0.5)).toBe("1,5");
    expect(adapterQte("1,5 kg", 2)).toBe("3 kg");
    expect(adapterQte("une pincée", 2)).toBe("une pincée");
    expect(adapterQte("200 g", 1)).toBe("200 g");
  });
  it("trouve les durées d'une étape, en secondes", () => {
    expect(dureesEtape("Cuire 10 min à feu doux, puis laisser reposer 1 h 30.").map((d) => [d.texte, d.secondes])).toEqual([["10 min", 600], ["1 h 30", 5400]]);
    expect(dureesEtape("Enfourner 20 à 25 minutes").map((d) => d.secondes)).toEqual([1500]);
    // Un ingrédient qui commence par « h », « min » ou « s » n'est pas une durée.
    expect(dureesEtape("Ajouter 2 haricots verts, 2 minces tranches de jambon et 3 saucisses")).toEqual([]);
    expect(dureesEtape("Cuire 1h30 puis 10min.").map((d) => d.secondes)).toEqual([5400, 600]);
    expect(dureesEtape("Ajouter 2 œufs et 200 g de farine").length).toBe(0);
    expect(dureesEtape("Fouetter 30 secondes").map((d) => d.secondes)).toEqual([30]);
    expect([nomDuree(600), nomDuree(5400), nomDuree(30), nomDuree(3600)]).toEqual(["10 min", "1 h 30", "30 s", "1 h"]);
  });
  it("repère les ingrédients dans le texte, accents et pluriel compris", () => {
    const ing = [{ nom: "Œufs", qte: "3" }, { nom: "crème fraîche", qte: "2 dl" }, { nom: "Farine", qte: "200 g" }];
    const m = morceauxEtape("Battre les œufs avec la crème, puis verser la farine.", ing);
    expect(m.filter((x) => x.ingredient).map((x) => [x.texte, x.ingredient!.qte])).toEqual([["œufs", "3"], ["crème", "2 dl"], ["farine", "200 g"]]);
    expect(m.map((x) => x.texte).join("")).toBe("Battre les œufs avec la crème, puis verser la farine.");
    expect(morceauxEtape("Saler.", ing)).toEqual([{ texte: "Saler." }]);
  });
});
