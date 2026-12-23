import { afterEach, describe, expect, it, vi } from "vitest";
import { ecouterVoix } from "./voix";

// Une fausse dictée : on lui fait « entendre » des mots, puis s'arrêter comme le fait l'iPhone après une pause.
class Fausse {
  static toutes: Fausse[] = [];
  lang = ""; interimResults = false; continuous = false;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onspeechstart: (() => void) | null = null;
  onspeechend: (() => void) | null = null;
  constructor() { Fausse.toutes.push(this); }
  start() {}
  stop() { this.onend?.(); }
  abort() { this.onerror?.({ error: "aborted" }); this.onend?.(); }
  entend(...mots: string[]) { this.onspeechstart?.(); this.onresult?.({ results: mots.map((m) => [{ transcript: m }]) }); }
  pause() { this.onspeechend?.(); this.onend?.(); }
}

afterEach(() => { Fausse.toutes = []; vi.unstubAllGlobals(); });

describe("la dictée d'Echo (V2, EC8)", () => {
  it("sans blocage, elle s'arrête à la première pause et garde ce qui a été dit", () => {
    vi.stubGlobal("window", { webkitSpeechRecognition: Fausse });
    const textes: string[] = [], sons: boolean[] = [];
    const fin = vi.fn();
    ecouterVoix({ onTexte: (t) => textes.push(t), onFin: fin, onErreur: vi.fn(), onSon: (x) => sons.push(x) });
    Fausse.toutes[0].entend("acheter du pain");
    Fausse.toutes[0].pause();
    expect(textes.at(-1)).toBe("acheter du pain");
    expect(sons).toEqual([true, false, false]);
    expect(fin).toHaveBeenCalledOnce();
    expect(Fausse.toutes).toHaveLength(1);
  });

  it("bloquée (glisser vers le haut), elle repart après chaque pause et ajoute à la suite, jusqu'à Fini", () => {
    vi.stubGlobal("window", { webkitSpeechRecognition: Fausse });
    const textes: string[] = [];
    const fin = vi.fn();
    const e = ecouterVoix({ onTexte: (t) => textes.push(t), onFin: fin, onErreur: vi.fn() });
    e.bloquer();
    Fausse.toutes[0].entend("lundi le garage");
    Fausse.toutes[0].pause();
    expect(fin).not.toHaveBeenCalled();
    expect(Fausse.toutes[1].continuous).toBe(true);
    Fausse.toutes[1].entend("et mardi la pharmacie");
    expect(textes.at(-1)).toBe("lundi le garage et mardi la pharmacie");
    e.arreter();
    expect(fin).toHaveBeenCalledOnce();
    expect(Fausse.toutes).toHaveLength(2);
  });

  it("annulée (glisser vers la gauche), rien n'est gardé, même un mot qui arrive après", () => {
    vi.stubGlobal("window", { webkitSpeechRecognition: Fausse });
    const textes: string[] = [];
    const erreur = vi.fn(), fin = vi.fn();
    const e = ecouterVoix({ onTexte: (t) => textes.push(t), onFin: fin, onErreur: erreur });
    Fausse.toutes[0].entend("n'importe quoi");
    e.annuler();
    Fausse.toutes[0].entend("encore");
    expect(textes.at(-1)).toBe("");
    expect(erreur).not.toHaveBeenCalled();
    expect(fin).toHaveBeenCalledOnce();
  });

  it("sans dictée sur le téléphone : on le dit, et la fin arrive tout de suite", () => {
    vi.stubGlobal("window", {});
    const erreur = vi.fn(), fin = vi.fn();
    ecouterVoix({ onTexte: vi.fn(), onFin: fin, onErreur: erreur });
    expect(erreur).toHaveBeenCalledOnce();
    expect(fin).toHaveBeenCalledOnce();
  });
});
