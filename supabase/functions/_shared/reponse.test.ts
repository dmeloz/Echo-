import { describe, expect, it } from "vitest";
import { arret } from "./reponse";

describe("la fin d'une réponse de Claude", () => {
  it("une réponse refusée, coupée ou hors de la forme demandée n'est jamais utilisée", () => {
    expect([arret("refusal"), arret("max_tokens"), arret("schema_enforcement_failed")]).toEqual(["refus", "lecture", "lecture"]);
  });
  it("une réponse entière, ou une demande d'outils, passe", () => {
    expect([arret("end_turn"), arret("tool_use"), arret(null)]).toEqual([null, null, null]);
  });
});
