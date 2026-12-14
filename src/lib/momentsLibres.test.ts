import { describe, expect, it } from "vitest";
import { momentsLibres, phraseMoments } from "./momentsLibres";
import type { Horaire } from "./horaires";
import type { Tache } from "./types";

// Lundi 14 décembre 2026, 7 h.
const now = new Date("2026-12-14T07:00:00");
const h = (qui: Horaire["qui"], jour: string, code: Horaire["code"]): Horaire => ({ qui, jour, code });
const t = (x: Partial<Tache>): Tache => ({ id: "t", titre: "Dentiste", qui: "moi", jour: "2026-12-16", heure: "19:00", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 1, ...x });
const jours = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"];
// Sarah : horaires fixes (7 h 30 – 17 h en semaine, repos le week-end) ; Dany : la semaine qu'il a saisie.
const semaine: Horaire[] = [
  ...jours.slice(0, 5).map((j) => h("elle", j, "FIX")), h("elle", "2026-12-19", "R"), h("elle", "2026-12-20", "R"),
  h("moi", "2026-12-14", "C1"), h("moi", "2026-12-15", "C5"), h("moi", "2026-12-16", "R"), h("moi", "2026-12-17", "C6"),
  h("moi", "2026-12-18", "C1"), h("moi", "2026-12-19", "C4"), h("moi", "2026-12-20", "R"),
];

describe("nos moments libres (V2, AG3)", () => {
  it("croise les horaires des deux : les soirs où personne ne travaille, et le week-end", () => {
    const l = momentsLibres(semaine, [], jours, now);
    expect(l.map((x) => `${x.jour.slice(8)} ${x.moment}`)).toEqual(["15 soir", "16 soir", "19 apresmidi", "19 soir", "20 matin", "20 apresmidi", "20 soir"]);
    expect(phraseMoments(l, now)).toBe("demain soir, mercredi soir, samedi après-midi et soir et dimanche toute la journée");
  });
  it("un rendez-vous avec une heure prend la place ; une chose faite ou sans heure non", () => {
    const l = momentsLibres(semaine, [t({}), t({ id: "u", jour: "2026-12-15", heure: "", titre: "Courses" }), t({ id: "v", jour: "2026-12-20", heure: "10:00", fait: 1 })], jours, now);
    expect(l.some((x) => x.jour === "2026-12-16" && x.moment === "soir")).toBe(false);
    expect(l.some((x) => x.jour === "2026-12-15" && x.moment === "soir")).toBe(true);
    expect(l.some((x) => x.jour === "2026-12-20" && x.moment === "matin")).toBe(true);
    // L'heure de fin compte : un rendez-vous de 17 h à 18 h laisse le soir libre, de 17 h à 19 h non.
    expect(momentsLibres(semaine, [t({ heure: "17:00", fin: "18:00", evt: true })], ["2026-12-16"], now).map((x) => x.moment)).toEqual(["soir"]);
    expect(momentsLibres(semaine, [t({ heure: "17:00", fin: "19:00", evt: true })], ["2026-12-16"], now)).toEqual([]);
  });
  it("un horaire qui manque : rien pour ce jour-là, on ne devine pas", () => {
    expect(momentsLibres(semaine.filter((x) => !(x.qui === "moi" && x.jour === "2026-12-20")), [], ["2026-12-20"], now)).toEqual([]);
  });
  it("aujourd'hui : seulement ce qui reste, et la phrase dit « ce soir »", () => {
    const tard = new Date("2026-12-16T20:30:00");
    expect(momentsLibres(semaine, [], ["2026-12-16"], tard)).toEqual([]); // 20 h 30 – 22 h : moins de deux heures
    const midi = new Date("2026-12-16T12:00:00");
    const l = momentsLibres(semaine, [], ["2026-12-16"], midi);
    expect(phraseMoments(l, midi)).toBe("ce soir");
    expect(phraseMoments([], midi)).toBe("");
    // Un rendez-vous déjà passé ne prend plus la place de ce qui reste (dimanche, 15 h, dentiste de 13 h à 14 h).
    const quinze = new Date("2026-12-20T15:00:00");
    expect(momentsLibres(semaine, [t({ jour: "2026-12-20", heure: "13:00", fin: "14:00", evt: true })], ["2026-12-20"], quinze).map((x) => x.moment)).toEqual(["apresmidi", "soir"]);
  });
  it("une longue liste reste courte", () => {
    const tous = jours.flatMap((j) => (["matin", "soir"] as const).map((moment) => ({ jour: j, moment })));
    expect(phraseMoments(tous, now, 2)).toBe("ce matin et ce soir, demain matin et soir et 5 autres jours");
  });
});
