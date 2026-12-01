import { afterEach, describe, expect, it, vi } from "vitest";

// Posés avant le chargement du fichier testé : il lit l'adresse dès son import.
const etat = vi.hoisted(() => {
  const etat = { hash: "#cuisine/semaine" };
  vi.stubGlobal("location", { get hash() { return etat.hash; } });
  vi.stubGlobal("history", { replaceState: (_a: unknown, _b: string, adresse: string) => { etat.hash = adresse; } });
  return etat;
});

import { DUREE, finirOuverture, lireOuverture, noterOuverture } from "./ouverture";

describe("ouvrir Echo à un endroit depuis une notification", () => {
  afterEach(() => { finirOuverture("cuisine"); });
  it("au chargement, l'adresse #cuisine/semaine devient #cuisine et la partie attend la page", () => {
    expect(etat.hash).toBe("#cuisine");
    expect(lireOuverture("cuisine")).toBe("semaine");
    expect(lireOuverture("cuisine")).toBe("semaine"); // lu deux fois (premier rendu rejoué) : toujours là
    expect(lireOuverture("budget")).toBeNull();
    finirOuverture("cuisine");
    expect(lireOuverture("cuisine")).toBeNull();
  });
  it("n'accepte que « module/partie » en lettres", () => {
    for (const x of ["", "cuisine", "rejoindre=ABC123", "cuisine/semaine/x", "Cuisine/Semaine", "a/b?c", "//evil.example"]) expect(noterOuverture(x)).toBeNull();
    expect(lireOuverture("cuisine")).toBeNull();
    expect(noterOuverture("cuisine/courses")).toBe("cuisine");
    expect(lireOuverture("cuisine")).toBe("courses");
  });
  it("une ouverture que personne ne prend s'oublie au bout d'une demi-minute", () => {
    vi.useFakeTimers();
    noterOuverture("cuisine/semaine");
    vi.advanceTimersByTime(DUREE - 1);
    expect(lireOuverture("cuisine")).toBe("semaine");
    vi.advanceTimersByTime(2);
    expect(lireOuverture("cuisine")).toBeNull();
    vi.useRealTimers();
  });
});
