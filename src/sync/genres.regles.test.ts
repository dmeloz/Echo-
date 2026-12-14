import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { GENRES } from "./genres";
import { MODULES } from "../modules/registre";

// Règles des données des modules, tenues ici plutôt qu'écrites dans un document (voir CLAUDE.md).
describe("les données des modules", () => {
  it("chaque table qui part au foyer est préfixée par l'id de son module (ou echo_ pour l'assistant)", () => {
    const prefixes = [...MODULES.map((m) => `${m.id}_`), "echo_"];
    for (const [genre, g] of Object.entries(GENRES))
      expect(prefixes.some((p) => g.table.name.startsWith(p)), `${genre} → ${g.table.name}`).toBe(true);
  });
  it("aucun genre du Budget n'est fusionné champ par champ : un montant daté ou une dépense n'a de sens qu'en entier", () => {
    for (const [genre, g] of Object.entries(GENRES))
      if (g.table.name.startsWith("budget_") && genre !== "budget_point") expect(g.fusion ?? false, genre).toBe(false);
  });
  it("exception voulue : le point du mois garde fusion (le « vu » de chacun, sans montant : deux « vu » posés en même temps restent tous les deux)", () => {
    expect(GENRES.budget_point.fusion).toBe(true);
  });
  it("exception voulue : le papier de la Maison garde fusion, même avec un montant (chaque champ a un sens seul)", () => {
    expect(GENRES.papier.fusion).toBe(true);
  });
});
