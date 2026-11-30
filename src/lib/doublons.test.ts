import { describe, expect, it } from "vitest";
import { pastilleIcloud, sansDoublons } from "./doublons";
import type { Horaire } from "./horaires";
import type { Tache } from "./types";

const base = { qui: "moi", niveau: null, repete: "", fait: null, faitLe: null, suite: null, cree: 1, note: "", heure: "" } as const;
const evt = (id: string, titre: string, jour: string, plus: Partial<Tache> = {}): Tache =>
  ({ ...base, id, titre, jour, evt: true, ical: { uid: id, href: "https://p1-caldav.icloud.com/" + id }, ...plus }) as Tache;
const ids = (t: Tache[]) => t.map((x) => x.id);

describe("le travail et le repos écrits deux fois (Mes horaires et iCloud)", () => {
  const horaires: Horaire[] = [{ qui: "moi", jour: "2026-12-01", code: "C5" }, { qui: "moi", jour: "2026-12-06", code: "R" }];

  it("cache « Travail… » et « Repos » d'iCloud un jour qui a un horaire", () => {
    const taches = [
      evt("a", "Travail — C5", "2026-12-01", { heure: "08:00", fin: "16:30" }),
      evt("b", "Repos", "2026-12-06"),
      evt("c", "Dentiste", "2026-12-01", { heure: "17:30" }),
    ];
    const r = sansDoublons(taches, horaires);
    expect(ids(r.taches)).toEqual(["c"]);
    expect(r.horaires).toBe(horaires); // rien à ajouter
  });

  it("garde « Travail » un jour sans horaire, et ne touche pas aux mots qui commencent pareil", () => {
    const taches = [evt("a", "Travail — C6", "2026-12-02", { heure: "12:00" }), evt("b", "Travailler le piano", "2026-12-01", { heure: "18:00" }), evt("c", "Reposer le parquet", "2026-12-06")];
    expect(ids(sansDoublons(taches, horaires).taches)).toEqual(["a", "b", "c"]);
  });

  it("ne cache jamais une tâche ni un événement créé dans Echo", () => {
    const tache = { ...base, id: "t", titre: "Repos", jour: "2026-12-06" } as Tache;
    const local = { ...base, id: "e", titre: "Travail", jour: "2026-12-01", evt: true } as Tache;
    expect(ids(sansDoublons([tache, local], horaires).taches)).toEqual(["t", "e"]);
  });

  it("fait d'un Repos ou d'un Congé iCloud d'une journée une pastille, pas une ligne", () => {
    const taches = [evt("a", "Repos", "2026-12-13"), evt("b", "Congé", "2026-12-14"), evt("c", "Repos", "2026-12-06"), evt("d", "Repos", "2026-12-15", { heure: "14:00" })];
    const r = sansDoublons(taches, horaires);
    expect(ids(r.taches)).toEqual(["d"]); // avec une heure et sans horaire ce jour-là : il reste une ligne
    expect(r.horaires).toEqual([...horaires, { qui: "moi", jour: "2026-12-13", code: "R" }, { qui: "moi", jour: "2026-12-14", code: "CHR" }]);
    expect(pastilleIcloud(taches[3])).toBeNull();
  });

  it("regarde l'horaire de la personne concernée ; à deux, l'un des deux suffit", () => {
    const pourElle = evt("a", "Travail", "2026-12-01", { qui: "elle", heure: "08:00" });
    const aDeux = evt("b", "Travail", "2026-12-01", { qui: "nous", heure: "08:00" });
    expect(ids(sansDoublons([pourElle, aDeux], horaires).taches)).toEqual(["a"]);
    const repos = sansDoublons([evt("c", "Repos", "2026-12-20", { qui: "nous" })], horaires);
    expect(repos.horaires.slice(2)).toEqual([{ qui: "moi", jour: "2026-12-20", code: "R" }, { qui: "elle", jour: "2026-12-20", code: "R" }]);
  });
});
