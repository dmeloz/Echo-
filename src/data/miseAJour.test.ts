import { describe, expect, it, vi } from "vitest";

vi.mock("virtual:pwa-register/react", () => ({}));
import { auRepos } from "./miseAJour";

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
});
