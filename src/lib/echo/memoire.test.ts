import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../data/db";
import { aProposDe, modifierSouvenir, retenir } from "./memoire";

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
