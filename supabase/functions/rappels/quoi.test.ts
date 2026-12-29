import { describe, expect, it } from "vitest";
import { aEnvoyer, aMangerBientot, chezLui, messagePush, repasDu, type Abonne, type PapierLu, type TacheLue } from "./quoi";

const a: Abonne = { id: "tel1", place: "moi", fuseau: "Europe/Zurich", aLHeure: true, matin: "07:30" };
const t = (x: Partial<TacheLue>): TacheLue => ({ id: "a", titre: "Vétérinaire", jour: "2026-11-27", heure: "", qui: "moi", fait: null, ...x });
// 2026-11-27 en hiver : Zurich = UTC+1
const a18h00 = new Date("2026-11-27T17:00:00Z"), a18h03 = new Date("2026-11-27T17:03:00Z"), a18h06 = new Date("2026-11-27T17:06:00Z"), a7h30 = new Date("2026-11-27T06:30:00Z");

describe("rappels : l'heure chez la personne", () => {
  it("convertit dans son fuseau, été comme hiver", () => {
    expect(chezLui(a18h00, "Europe/Zurich")).toEqual({ jour: "2026-11-27", minutes: 18 * 60 });
    expect(chezLui(new Date("2026-07-01T22:30:00Z"), "Europe/Zurich")).toEqual({ jour: "2026-07-02", minutes: 30 });
  });
});

describe("rappels : à l'heure d'une tâche", () => {
  it("part à l'heure, et jusqu'à 5 minutes après, pas plus", () => {
    const l = [t({ heure: "18:00" })];
    expect(aEnvoyer(a, l, a18h00)).toHaveLength(1);
    expect(aEnvoyer(a, l, a18h03)).toHaveLength(1);
    expect(aEnvoyer(a, l, a18h06)).toHaveLength(0);
    expect(aEnvoyer(a, l, new Date("2026-11-27T16:59:00Z"))).toHaveLength(0);
  });
  it("garde la même clé d'un passage à l'autre (pour ne pas l'envoyer deux fois)", () => {
    const l = [t({ heure: "18:00" })];
    expect(aEnvoyer(a, l, a18h00)[0].cle).toBe(aEnvoyer(a, l, a18h03)[0].cle);
  });
  it("seulement mes tâches et celles à deux, pas celles de l'autre, pas les faites, pas un autre jour", () => {
    const l = [t({ id: "1", heure: "18:00", qui: "elle" }), t({ id: "2", heure: "18:00", qui: "nous" }), t({ id: "3", heure: "18:00", fait: 1 }), t({ id: "4", heure: "18:00", jour: "2026-11-28" }), t({ id: "5" })];
    const r = aEnvoyer(a, l, a18h00);
    expect(r.map((e) => e.tag)).toEqual(["tache-2"]);
    expect(r[0].texte).toBe("C'est l'heure : 18 h · à faire à deux");
  });
  it("rien si ce rappel est coupé", () => expect(aEnvoyer({ ...a, aLHeure: false }, [t({ heure: "18:00" })], a18h00)).toHaveLength(0));
  it("une tâche proposée à l'autre ne le fait pas sonner : tant qu'il n'a pas répondu, le rappel reste chez qui l'a donnée", () => {
    const proposee = t({ heure: "18:00", qui: "elle", propose: "moi" });
    expect(aEnvoyer(a, [proposee], a18h00)).toHaveLength(1); // « moi » l'a donnée
    expect(aEnvoyer({ ...a, place: "elle" }, [proposee], a18h00)).toHaveLength(0);
    // Une fois prise (le champ s'en va), elle sonne chez elle, plus chez lui.
    expect(aEnvoyer({ ...a, place: "elle" }, [t({ heure: "18:00", qui: "elle" })], a18h00)).toHaveLength(1);
    expect(aEnvoyer(a, [t({ heure: "18:00", qui: "elle" })], a18h00)).toHaveLength(0);
    // « Pas moi » : elle est rendue à qui l'avait donnée (plus de question), et ne sonne que chez lui.
    const rendue = t({ heure: "18:00", qui: "moi" });
    expect(aEnvoyer(a, [rendue], a18h00)).toHaveLength(1);
    expect(aEnvoyer({ ...a, place: "elle" }, [rendue], a18h00)).toHaveLength(0);
  });
});

describe("rappels : le résumé du matin", () => {
  it("ne compte pas les rendez-vous passés (ils n'ont pas de case à cocher), mais garde ceux du jour", () => {
    const r = aEnvoyer(a, [t({ id: "1", titre: "Dentiste", jour: "2026-11-20", heure: "10:00", evt: true }), t({ id: "2", titre: "Réunion", heure: "16:00", evt: true })], a7h30);
    expect(r.map((e) => e.titre)).toEqual(["Une chose à faire aujourd'hui"]);
    expect(r[0].texte).toBe("Réunion à 16 h");
  });
  it("dit combien de choses et la première, retards compris", () => {
    const r = aEnvoyer(a, [t({ id: "1", heure: "15:00" }), t({ id: "2", titre: "Facture", jour: "2026-11-25" }), t({ id: "3", jour: "2026-11-28" })], a7h30);
    expect(r).toEqual([{ cle: "m|tel1|2026-11-27", titre: "2 choses à faire aujourd'hui", texte: "En premier : Vétérinaire à 15 h", tag: "matin" }]);
  });
  it("une seule chose : phrase au singulier", () => {
    expect(aEnvoyer(a, [t({})], a7h30)[0]).toMatchObject({ titre: "Une chose à faire aujourd'hui", texte: "Vétérinaire" });
  });
  it("rien à faire : pas de notification pour rien", () => expect(aEnvoyer(a, [], a7h30)).toHaveLength(0));
  it("coupé, ou pas l'heure : rien", () => {
    expect(aEnvoyer({ ...a, matin: null }, [t({})], a7h30)).toHaveLength(0);
    expect(aEnvoyer(a, [t({})], a18h00)).toHaveLength(0);
  });
  it("un fuseau inconnu ne fait pas planter (retour à Zurich)", () => expect(aEnvoyer({ ...a, fuseau: "Nimporte/Quoi" }, [t({})], a7h30)).toHaveLength(1));
});

describe("rappels : les papiers à régler", () => {
  const p = (x: Partial<PapierLu>): PapierLu => ({ id: "p1", titre: "Loyer", quoi: "payer", echeance: "2026-11-28", montant: 185000, ...x });
  it("le matin : 7 jours avant, la veille et le jour même, avec le montant", () => {
    expect(aEnvoyer(a, [], a7h30, [p({})])).toEqual([{ cle: "p|tel1|p1|2026-11-28|1", titre: "Loyer : à payer demain", texte: "1850.00 CHF", tag: "papier-p1-1" }]);
    expect(aEnvoyer(a, [], a7h30, [p({ echeance: "2026-11-27" })])[0].titre).toBe("Loyer : à payer aujourd'hui");
    expect(aEnvoyer(a, [], a7h30, [p({ echeance: "2026-12-04", quoi: "renouveler", titre: "Passeport", montant: undefined })])[0]).toMatchObject({ titre: "Passeport : à renouveler dans 7 jours", texte: "Dans Maison, Papiers" });
  });
  it("rien les autres jours, ni pour un papier fait, à garder ou sans date, ni hors de l'heure du matin", () => {
    expect(aEnvoyer(a, [], a7h30, [p({ echeance: "2026-11-30" }), p({ echeance: "2026-11-26" }), p({ fait: "2026-11-20" }), p({ quoi: "" }), p({ quoi: "constructor" }), p({ echeance: undefined }), p({ echeance: "bientôt" })])).toEqual([]);
    expect(aEnvoyer(a, [], a18h00, [p({})])).toEqual([]);
    expect(aEnvoyer({ ...a, matin: null }, [], a7h30, [p({})])).toEqual([]);
  });
  it("un contrat à renouveler ou à résilier : aussi six semaines avant (V2), pas une facture", () => {
    // Le 27 novembre 2026 + 42 jours = le 8 janvier 2027.
    expect(aEnvoyer(a, [], a7h30, [p({ echeance: "2027-01-08", quoi: "resilier", titre: "Assurance ménage", montant: undefined })])).toEqual([
      { cle: "p|tel1|p1|2027-01-08|42", titre: "Assurance ménage : à résilier dans six semaines", texte: "Dans Maison, Papiers", tag: "papier-p1-42" }]);
    expect(aEnvoyer(a, [], a7h30, [p({ echeance: "2027-01-08", quoi: "renouveler" })])).toHaveLength(1);
    expect(aEnvoyer(a, [], a7h30, [p({ echeance: "2027-01-08" }), p({ echeance: "2027-01-08", quoi: "repondre" })])).toEqual([]);
  });
  it("s'ajoute au résumé du matin sans le remplacer", () => {
    expect(aEnvoyer(a, [t({})], a7h30, [p({})]).map((e) => e.tag)).toEqual(["matin", "papier-p1-1"]);
  });
});

describe("rappels : « On prévoit les repas ? »", () => {
  // Dimanche 29 novembre 2026, 17 h à Zurich = 16 h UTC.
  const dim17h = new Date("2026-11-29T16:00:00Z"), dim17h06 = new Date("2026-11-29T16:06:00Z"), lun17h = new Date("2026-11-30T16:00:00Z");
  const b: Abonne = { ...a, repas: 0 };
  it("part le jour choisi à 17 h, une fois, et ouvre la Semaine de Cuisine", () => {
    const r = aEnvoyer(b, [], dim17h);
    expect(r).toEqual([{ cle: "r|tel1|2026-11-29", titre: "On prévoit les repas ?", texte: "Deux minutes pour la semaine qui vient. Echo peut proposer.", tag: "repas", ouvrir: "cuisine/semaine" }]);
    expect(aEnvoyer(b, [], new Date("2026-11-29T16:03:00Z"))[0].cle).toBe(r[0].cle);
    expect(aEnvoyer(b, [], dim17h06)).toEqual([]);
    expect(aEnvoyer(b, [], lun17h)).toEqual([]);
    expect(aEnvoyer({ ...b, repas: 1 }, [], lun17h)).toHaveLength(1);
  });
  it("dit d'abord ce qui périme dans les six jours (V2, CU4)", () => {
    const stock = [{ nom: "Crème", avant: "2026-12-05" }, { nom: "Poulet", avant: "2026-12-03" }, { nom: "Riz" }, { nom: "Yaourts", avant: "2026-12-06" }, { nom: "Vieux pain", avant: "2026-11-28" }, { nom: "Lait", avant: "2026-11-30" }, { nom: "Œufs", avant: "2026-11-29" }];
    expect(aEnvoyer(b, [], dim17h, [], [], { poses: [] }, stock)[0].texte).toBe("À manger cette semaine : œufs (aujourd'hui), lait (demain), poulet (jeudi) et 1 autre. Echo peut partir de là.");
    expect(aMangerBientot([{ nom: "Crème", avant: "2026-12-05" }], "2026-11-29")).toBe("À manger cette semaine : crème (samedi).");
    expect(aMangerBientot([{ nom: "Crème", avant: "pas un jour" }, { nom: "", avant: "2026-11-30" }], "2026-11-29")).toBe("");
    // Seulement ce qu'Echo reçoit pour cuisiner : ni les produits de la maison, ni ce qui est presque fini, ni une boîte déjà prévue.
    expect(aMangerBientot([{ nom: "Lessive", avant: "2026-11-30", lieu: "maison" }, { nom: "Beurre", avant: "2026-11-30", reste: "peu" }, { nom: "Chili", avant: "2026-11-30", repas: "2026-12-01" }, { nom: "Crème", avant: "2026-12-01", lieu: "frigo" }], "2026-11-29")).toBe("À manger cette semaine : crème (mardi).");
    // Rien qui périme : le texte d'avant.
    expect(aEnvoyer(b, [], dim17h, [], [], { poses: [] }, [{ nom: "Riz" }])[0].texte).toBe("Deux minutes pour la semaine qui vient. Echo peut proposer.");
  });
  it("rien sans jour choisi (ou pour un téléphone inscrit avant ce rappel)", () => {
    expect(aEnvoyer({ ...b, repas: null }, [], dim17h)).toEqual([]);
    expect(aEnvoyer(a, [], dim17h)).toEqual([]);
    expect(repasDu(a, dim17h)).toBeNull();
    expect(repasDu(b, dim17h)).toBe("2026-11-29");
  });
  it("rien si la semaine qui vient est déjà prévue (4 soirs), sans compter les propositions ni les jours passés", () => {
    const j = (n: number, propose = false) => ({ jour: `2026-12-0${n}`, ...(propose ? { propose } : {}) });
    expect(aEnvoyer(b, [], dim17h, [], [j(1), j(2), j(3), j(4)])).toEqual([]);
    expect(aEnvoyer(b, [], dim17h, [], [j(1), j(2), j(3), j(4, true), { jour: "2026-11-29" }, { jour: "2026-11-28" }, j(7)])[0].texte).toBe("3 soirs sont déjà prévus. Echo peut proposer le reste.");
    expect(aEnvoyer(b, [], dim17h, [], [j(1), j(1)])[0].texte).toBe("Un soir est déjà prévu. Echo peut proposer le reste.");
  });
  it("suit le fuseau de la personne", () => {
    // Dimanche 17 h à Montréal = 22 h UTC : à Zurich on est déjà dimanche 23 h, rien ne part là-bas.
    const soir = new Date("2026-11-29T22:00:00Z");
    expect(aEnvoyer({ ...b, fuseau: "America/Toronto" }, [], soir)).toHaveLength(1);
    expect(aEnvoyer(b, [], soir)).toEqual([]);
  });
});

describe("rappels : le point du soir", () => {
  const a20h30 = new Date("2026-11-27T19:30:00Z");
  it("part à l'heure choisie, avec ce qui reste (sans les rendez-vous ni l'autre)", () => {
    const r = aEnvoyer({ ...a, soir: "20:30" }, [t({ id: "1" }), t({ id: "2", jour: "2026-11-25" }), t({ id: "3", evt: true, heure: "21:00" }), t({ id: "4", qui: "elle" }), t({ id: "5", jour: "2026-11-28" })], a20h30);
    expect(r).toEqual([{ cle: "s|tel1|2026-11-27", titre: "Le point du soir", texte: "2 choses sont encore ouvertes. Tu peux tout remettre à demain d'un geste.", tag: "soir", ouvrir: "aujourdhui/soir" }]);
  });
  it("tout est fait : il le dit", () => {
    expect(aEnvoyer({ ...a, soir: "20:30" }, [], a20h30)[0].texte).toBe("Tout est fait pour aujourd'hui.");
  });
  it("éteint (null) ou absent : rien", () => {
    expect(aEnvoyer({ ...a, soir: null }, [t({})], a20h30)).toHaveLength(0);
    expect(aEnvoyer(a, [t({})], a20h30)).toHaveLength(0);
  });
  it("les heures s'écrivent sans zéro devant", () => {
    expect(aEnvoyer(a, [t({ heure: "08:00" })], new Date("2026-11-27T07:00:00Z"))[0].texte).toBe("C'est l'heure : 8 h");
  });
});

describe("rappels : travail et repos d'iCloud pas comptés deux fois", () => {
  it("le résumé du matin ignore « Travail — C5 » d'iCloud un jour d'horaire, et les Repos d'une journée", () => {
    const l = [t({ id: "1", titre: "Travail — C5", heure: "08:00", evt: true, ical: { uid: "u" } }), t({ id: "2", titre: "Repos", evt: true, ical: { uid: "v" } }), t({ id: "3", titre: "Pain" })];
    const r = aEnvoyer(a, l, a7h30, [], [], { poses: [{ qui: "moi", jour: "2026-11-27" }] });
    expect(r[0].titre).toBe("Une chose à faire aujourd'hui");
    // Sans horaire ce jour-là, l'événement Travail d'iCloud reste (c'est la seule trace du travail).
    expect(aEnvoyer(a, l, a7h30)[0].titre).toBe("2 choses à faire aujourd'hui");
    // Horaires fixes (Sarah) : un jour de semaine compte comme un jour d'horaire, même sans rien de posé.
    expect(aEnvoyer({ ...a, place: "elle" }, l.map((x) => ({ ...x, qui: "elle" as const })), a7h30, [], [], { poses: [], fixes: ["elle"] })[0].titre).toBe("Une chose à faire aujourd'hui");
  });
});

describe("rappels : la règle anti-doublon suit celle de l'app", () => {
  const ic = { uid: "u" };
  it("seules les formes courtes sont reconnues", () => {
    const l = [t({ id: "1", titre: "Travail — réunion parents", heure: "18:00", evt: true, ical: ic }), t({ id: "2", titre: "Travail", heure: "08:00", evt: true, ical: ic })];
    expect(aEnvoyer(a, l, a7h30, [], [], { poses: [{ qui: "moi", jour: "2026-11-27", code: "C5" }] })[0].titre).toBe("Une chose à faire aujourd'hui");
  });
  it("un Repos d'iCloud reste visible si un horaire saisi dit travail", () => {
    const l = [t({ id: "1", titre: "Repos", evt: true, ical: ic })];
    expect(aEnvoyer(a, l, a7h30, [], [], { poses: [{ qui: "moi", jour: "2026-11-27", code: "C5" }] })).toHaveLength(1);
    expect(aEnvoyer(a, l, a7h30, [], [], { poses: [{ qui: "moi", jour: "2026-11-27", code: "R" }] })).toHaveLength(0);
    expect(aEnvoyer({ ...a, place: "elle" }, [{ ...l[0], qui: "elle" }], a7h30, [], [], { poses: [], fixes: ["elle"] })).toHaveLength(0);
  });
  it("horaires fixes : le week-end aussi (repos calculé), un « Repos » d'iCloud à heure n'est pas compté", () => {
    const samedi = new Date("2026-11-28T06:30:00Z");
    const l = [t({ id: "1", titre: "Repos", jour: "2026-11-28", heure: "08:00", evt: true, ical: ic, qui: "elle" })];
    expect(aEnvoyer({ ...a, place: "elle" }, l, samedi, [], [], { poses: [], fixes: ["elle"] })).toHaveLength(0);
  });
});

describe("rappels : le message envoyé au téléphone", () => {
  it("au format que l'iPhone affiche seul, avec l'adresse à ouvrir, et les anciens champs pour les vieux téléphones", () => {
    const m = JSON.parse(messagePush({ titre: "On prévoit les repas ?", texte: "La semaine est vide.", tag: "repas", ouvrir: "cuisine/semaine" }, "https://exemple.test/Echo-/"));
    expect(m.web_push).toBe(8030);
    expect(m.notification).toEqual({ title: "On prévoit les repas ?", body: "La semaine est vide.", lang: "fr", tag: "repas", navigate: "https://exemple.test/Echo-/#cuisine/semaine" });
    expect(m).toMatchObject({ titre: "On prévoit les repas ?", texte: "La semaine est vide.", tag: "repas", ouvrir: "cuisine/semaine" });
  });
  it("sans endroit (ou un endroit qui n'a pas la forme), ouvre l'accueil", () => {
    for (const ouvrir of [undefined, "../ailleurs", "https://evil.example"]) {
      const m = JSON.parse(messagePush({ titre: "Echo", texte: "", tag: "", ouvrir }, "https://exemple.test/Echo-/"));
      expect(m.notification.navigate).toBe("https://exemple.test/Echo-/");
      expect(m.notification.tag).toBeUndefined();
      expect(m.ouvrir).toBeUndefined();
    }
  });
});

describe("rappels : plus de nouvelles d'un téléphone (V2, TE4)", () => {
  const il = (h: number) => new Date(a7h30.getTime() - h * 3600_000).toISOString();
  it("le dit une fois, à l'heure du matin, le jour où le silence passe 48 h", () => {
    const r = aEnvoyer({ ...a, vu: il(50) }, [], a7h30);
    expect(r).toEqual([{ cle: `v|tel1|${il(50)}`, titre: "Echo attend des nouvelles de ce téléphone", texte: "Pas de synchro depuis 2 jours. Ouvre Echo une fois pour tout remettre à jour.", tag: "nouvelles" }]);
    expect(aEnvoyer({ ...a, vu: il(50) }, [], a18h00)).toEqual([]);
  });
  it("deux matins dans la fenêtre : la même clé, donc une seule notification", () => {
    const vu = il(47.97);
    const jour1 = aEnvoyer({ ...a, vu }, [], new Date(a7h30.getTime() + 3 * 60_000));
    const jour2 = aEnvoyer({ ...a, vu }, [], new Date(a7h30.getTime() + 24 * 3600_000));
    expect(jour1.map((e) => e.cle)).toEqual([`v|tel1|${vu}`]);
    expect(jour2.map((e) => e.cle)).toEqual([`v|tel1|${vu}`]);
  });
  it("rien avant 48 h, rien après 72 h (une seule fois), rien si on ne sait pas", () => {
    expect(aEnvoyer({ ...a, vu: il(30) }, [], a7h30)).toEqual([]);
    expect(aEnvoyer({ ...a, vu: il(80) }, [], a7h30)).toEqual([]);
    expect(aEnvoyer({ ...a, vu: null }, [], a7h30)).toEqual([]);
    expect(aEnvoyer({ ...a, vu: "pas une date" }, [], a7h30)).toEqual([]);
  });
  it("sans résumé du matin, à 9 h", () => {
    expect(aEnvoyer({ ...a, matin: null, vu: il(50) }, [], new Date("2026-11-27T08:00:00Z")).map((e) => e.tag)).toEqual(["nouvelles"]);
  });
});

