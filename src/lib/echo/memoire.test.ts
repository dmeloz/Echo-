import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../data/db";
import { aProposDe, memoirePourEcho, modifierSouvenir, numeroSensible, retenir, sansMarque, sourcesDe } from "./memoire";

const noms = { moi: "Dany", elle: "Sarah" };

describe("ce qu'Echo sait de nous (V2, AS5)", () => {
  beforeEach(async () => { await db.echo_memoire.clear(); });

  it("dit de qui parle un souvenir", () => {
    expect(aProposDe("Sarah n'aime pas les champignons", noms)).toBe("Sarah");
    expect(aProposDe("Les courses, c'est Dany le samedi", noms)).toBe("Dany");
    expect(aProposDe("Dany et Sarah mangent tard le vendredi", noms)).toBe("vous deux");
    expect(aProposDe("On évite les champignons", noms)).toBe("vous deux");
    // « Danyel » n'est pas Dany.
    expect(aProposDe("Danyel vient dîner le jeudi", noms)).toBe("vous deux");
  });

  it("corrige un souvenir sans changer sa date ni son auteur, et refuse un doublon ou un texte vide", async () => {
    const a = await retenir("Sarah n'aime pas les champignons", "Dany");
    const b = await retenir("On fait les courses le samedi", "Sarah");
    if (typeof a === "string" || typeof b === "string") throw new Error("pas retenu");
    expect(await modifierSouvenir(a.id, "  Sarah n'aime pas   les poivrons ")).toBe("ok");
    expect(await db.echo_memoire.get(a.id)).toEqual({ ...a, texte: "Sarah n'aime pas les poivrons" });
    expect(await modifierSouvenir(a.id, "on fait les courses le samedi")).toBe("deja");
    expect(await modifierSouvenir(a.id, "   ")).toBe("vide");
    expect((await db.echo_memoire.get(a.id))?.texte).toBe("Sarah n'aime pas les poivrons");
  });
});

describe("la mémoire dit d'où elle vient (V2, EC9)", () => {
  beforeEach(async () => { await db.echo_memoire.clear(); await db.reglages.clear(); });

  it("lit la marque « [d'après: …] » en fin de réponse, et la retire du texte", () => {
    expect(sourcesDe("On évite les champignons. [d'après: abc-1, def_2]")).toEqual({ texte: "On évite les champignons.", ids: ["abc-1", "def_2"] });
    expect(sourcesDe("Rien de spécial.")).toEqual({ texte: "Rien de spécial.", ids: [] });
    // Trois au plus, sans doublon ; une marque au milieu n'en est pas une.
    expect(sourcesDe("Ok [d'apres : a, a, b, c, d]").ids).toEqual(["a", "b", "c"]);
    expect(sourcesDe("[d'après: a] puis la suite").ids).toEqual([]);
    // L'apostrophe française, et les ids entre crochets comme dans la mémoire qu'il voit.
    expect(sourcesDe("Noté. [d’après: [m1], [m2]]")).toEqual({ texte: "Noté.", ids: ["m1", "m2"] });
  });

  it("pendant que la réponse s'écrit, une marque à moitié arrivée ne se montre pas", () => {
    expect(sansMarque("C'est noté. [d'apr")).toBe("C'est noté.");
    expect(sansMarque("C'est noté. [d'après: ab")).toBe("C'est noté.");
    expect(sansMarque("C'est noté.")).toBe("C'est noté.");
    expect(sansMarque("C'est noté. [d’")).toBe("C'est noté.");
    expect(sansMarque("C'est noté. [")).toBe("C'est noté.");
  });

  it("ne garde jamais un IBAN, un numéro AVS ou de carte ; un téléphone, oui", async () => {
    for (const t of ["Notre IBAN : CH93 0076 2011 6238 5295 7", "AVS de Dany 756.1234.5678.97", "Carte 4111 1111 1111 1111", "Le numéro de compte est 12-345678-9",
      "Ma carte d'identité : 123456789", "Pièce d’identité de Sarah 1234567", "Passeport de Dany X1234567"])
      expect(await retenir(t, "Dany"), t).toBe("numero");
    // Un téléphone (même en 0041 ou +41), une somme, un code postal : rien de sensible.
    for (const t of ["Le cabinet du dentiste : 021 312 45 67", "Le cabinet : 0041 21 312 45 67", "Le cabinet : +41 21 312 45 67 89", "On compte économiser 10000 CHF cette année", "On habite au 1020"])
      expect(numeroSensible(t), t).toBe(false);
    const a = await retenir("On fait les courses le samedi", "Dany");
    if (typeof a === "string") throw new Error("pas retenu");
    expect(await modifierSouvenir(a.id, "IBAN CH93 0076 2011 6238 5295 7")).toBe("numero");
  });

  it("en pause, Echo ne reçoit pas sa mémoire (elle reste là)", () => {
    expect(memoirePourEcho(null, 1000)).toMatch(/en pause/);
    expect(memoirePourEcho([], 1000)).toMatch(/vide/);
  });
});
