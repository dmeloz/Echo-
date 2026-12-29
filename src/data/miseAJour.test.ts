import { describe, expect, it, vi } from "vitest";

vi.mock("virtual:pwa-register/react", () => ({}));
import { auRepos, fichierChoisi, pendant } from "./miseAJour";

// Un faux document : le champ qui a le focus est-il un champ où l'on écrit, et quoi est ouvert à l'écran (sélecteurs).
const doc = (ecrit: boolean | null, ouvert: string[] = []) => ({
  activeElement: ecrit === null ? null : ({ matches: () => ecrit } as unknown as Element),
  querySelector: (sel: string) => (sel.split(", ").some((s) => ouvert.includes(s)) ? ({} as Element) : null),
});

describe("une mise à jour qui s'installe seule", () => {
  it("attend que rien ne s'écrive et que rien ne soit ouvert", () => {
    expect(auRepos(doc(null))).toBe(true);
    expect(auRepos(doc(false))).toBe(true); // le focus sur un bouton ou un interrupteur
    expect(auRepos(doc(true))).toBe(false);
    expect(auRepos(doc(false, ["[data-vaul-drawer]"]))).toBe(false);
    expect(auRepos(doc(false, ["[role=dialog]"]))).toBe(false);
    expect(auRepos(doc(false, ["#barre-ecriture:not(.ferme)"]))).toBe(false);
  });

  it("attend aussi la fin d'un partage ou d'une récupération, et deux minutes après le choix d'un fichier ou d'une photo", async () => {
    let finir = () => {};
    const enCours = pendant(() => new Promise<void>((ok) => { finir = ok; }));
    expect(auRepos(doc(null))).toBe(false);
    finir(); await enCours;
    expect(auRepos(doc(null))).toBe(true);
    await expect(pendant(() => Promise.reject(new Error("raté")))).rejects.toThrow();
    expect(auRepos(doc(null))).toBe(true); // un échec ne bloque pas les mises à jour pour toujours
    fichierChoisi(1_000_000);
    expect(auRepos(doc(null), 1_000_000 + 60_000)).toBe(false);
    expect(auRepos(doc(null), 1_000_000 + 121_000)).toBe(true);
  });
});
