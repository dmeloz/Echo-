import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: vi.fn() }));
vi.mock("virtual:pwa-register/react", () => ({}));
import { depuis } from "../lib/dates";
import { changements } from "../sync/file";

describe("la page « État d'Echo »", () => {
  it("dit depuis quand en clair", () => {
    const now = new Date(2026, 11, 13, 15, 0);
    const il = (min: number) => now.getTime() - min * 60_000;
    expect(depuis(il(0.5), now)).toBe("à l'instant");
    expect(depuis(il(12), now)).toBe("il y a 12 min");
    expect(depuis(il(150), now)).toBe("il y a 2 h");
    expect(depuis(new Date(2026, 11, 13, 7, 5).getTime(), now)).toBe("aujourd'hui à 7 h 05");
    expect(depuis(new Date(2026, 11, 12, 18, 5).getTime(), now)).toBe("hier à 18 h 05");
    expect(depuis(new Date(2026, 11, 3, 9, 10).getTime(), now)).toBe("le 3 déc. à 9 h 10");
  });

  it("compte les changements au singulier et au pluriel", () => {
    expect(changements(1)).toBe("1 changement pas encore envoyé");
    expect(changements(3)).toBe("3 changements pas encore envoyés");
  });
});
