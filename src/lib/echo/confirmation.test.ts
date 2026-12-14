import { describe, expect, it } from "vitest";
import { boutonDe, deduits, groupes, ligneDe, raisonDe, recuDe } from "./confirmation";
import { nettoyerJournal } from "./journal";
import type { Action } from "./outils";

const action = (x: Partial<Action>): Action => ({ outil: "ajouter_tache", genre: "petit", libelle: "Ajouter : Dentiste", details: [], faire: async () => async () => {}, ...x });

describe("la barre de confirmation d'Echo (V2, EC1, EC2)", () => {
  const liste = [
    action({ libelle: "Ajouter : Dentiste", bouton: "Ajouter", recu: "Ajouté : Dentiste" }),
    action({ outil: "ajouter_depense", genre: "gros", libelle: "Dépense : pain, 4.50 CHF", bouton: "Enregistrer 4.50 CHF", raison: "Argent" }),
    action({ libelle: "Ajouter : Garage", bouton: "Ajouter", recu: "Ajouté : Garage" }),
    action({ outil: "supprimer_tache", genre: "gros", libelle: "Effacer : Pharmacie", bouton: "Effacer", raison: "Suppression" }),
  ];

  it("une ligne par grosse chose, puis les petites ensemble", () => {
    expect(groupes(liste, [0, 1, 2, 3])).toEqual([{ ks: [1], gros: true }, { ks: [3], gros: true }, { ks: [0, 2], gros: false }]);
    expect(groupes(liste, [0, 2])).toEqual([{ ks: [0, 2], gros: false }]);
    expect(groupes(liste, [])).toEqual([]);
  });

  it("lu sur une photo : une ligne par chose, dans l'ordre (V2, AS1)", () => {
    expect(groupes(liste, [0, 1, 2, 3], true)).toEqual([{ ks: [0], gros: false }, { ks: [1], gros: true }, { ks: [2], gros: false }, { ks: [3], gros: true }]);
    expect(nettoyerJournal({ id: "a", quand: 1, action: "Ajouté : Dentiste", source: "photo" })?.source).toBe("photo");
    expect(nettoyerJournal({ id: "a", quand: 1, action: "Ajouté : Dentiste", source: "autre" })?.source).toBeUndefined();
  });

  it("le bouton dit un verbe et son objet, jamais « Oui »", () => {
    expect(boutonDe(liste, [1])).toBe("Enregistrer 4.50 CHF");
    expect(boutonDe(liste, [0, 2])).toBe("Ajouter les 2");
    expect(boutonDe([action({ bouton: "Ajouter" }), action({ bouton: "Cocher" })], [0, 1])).toBe("Faire les 2");
    expect(boutonDe([action({})], [0])).toBe("Faire");
  });

  it("une grosse chose dit pourquoi elle se confirme seule", () => {
    expect(raisonDe(liste[1], "Sarah")).toBe("Argent");
    expect(raisonDe(action({ genre: "gros" }), "Sarah")).toBe("Pour Sarah");
    expect(raisonDe(liste[0], "Sarah")).toBeUndefined();
  });
});

describe("le reçu (V2, EC5)", () => {
  it("le même verbe se regroupe, sinon les reçus se suivent", () => {
    expect(recuDe([action({ recu: "Ajouté : Dentiste" })])).toBe("Ajouté : Dentiste");
    expect(recuDe([action({ recu: "Ajouté : Dentiste" }), action({ recu: "Ajouté : Garage" })])).toBe("Ajouté : Dentiste, Garage");
    expect(recuDe([action({ recu: "Ajouté : Dentiste" }), action({ recu: "Coché : Garage" })])).toBe("Ajouté : Dentiste. Coché : Garage");
    expect(recuDe([action({ libelle: "Retenir" })])).toBe("Retenir");
  });
  it("trop long à lire : le nombre", () => {
    const longs = Array.from({ length: 6 }, (_, i) => action({ recu: `Ajouté : une tâche au titre assez long numéro ${i}` }));
    expect(recuDe([...longs, action({ recu: "Coché : x" })])).toBe("7 choses faites");
  });
  it("une ligne lisible, sans point médian", () => {
    expect(ligneDe(action({ details: ["jeudi", "15 h", "Dany"] }))).toBe("Ajouter : Dentiste (jeudi, 15 h, Dany)");
    expect(ligneDe(action({ libelle: "Retenir", details: [] }))).toBe("Retenir");
  });
  it("le journal garde « fait seul », et rien d'autre de nouveau", () => {
    const base = { id: "a", quand: 1, par: "Dany", demande: "x", action: "Ajouté", outil: "ajouter_tache" };
    expect(nettoyerJournal({ ...base, seul: true })?.seul).toBe(true);
    expect(nettoyerJournal({ ...base, seul: "oui" })).not.toHaveProperty("seul");
  });
});

describe("ce qu'Echo a deviné (V2, EC3)", () => {
  it("un jour, une personne ou une catégorie qui n'ont pas été dits", () => {
    const a = action({ details: ["Jeudi 18 déc.", "15 h", "Sarah"] });
    expect(deduits(a, ["ajoute dentiste jeudi à 15h"], "Dany")).toEqual(["Sarah"]);
    expect(deduits(a, ["dentiste le 18 pour Sarah"], "Dany")).toEqual(["15 h"]);
    expect(deduits(a, ["dentiste après-demain"], "Dany")).toEqual(["Jeudi 18 déc.", "15 h", "Sarah"]);
  });
  it("le prénom de celui qui écrit et les mots fixes ne comptent pas", () => {
    expect(deduits(action({ details: ["Demain", "Dany", "revient", "important", "3 étapes"] }), ["demain"], "Dany")).toEqual([]);
    expect(deduits(action({ details: ["par Dany"] }), ["vaisselle faite"], "Dany")).toEqual([]);
    expect(deduits(action({ details: ["par Sarah"] }), ["vaisselle faite"], "Dany")).toEqual(["par Sarah"]);
  });
  it("ce qui existe déjà (une tâche à cocher, un souvenir) n'est jamais deviné", () => {
    expect(deduits(action({ sansDeduits: true, details: ["Mardi 9 déc.", "Sarah"] }), ["efface le garage"], "Dany")).toEqual([]);
  });
  it("un montant : ses chiffres, avec ou sans virgule", () => {
    const d = action({ details: ["Courses", "compte commun"] });
    expect(deduits(d, ["4,50 pain sur le commun"], "Dany")).toEqual(["Courses"]);
    expect(deduits(action({ details: ["42.50 CHF"] }), ["j'ai payé 42,50"], "Dany")).toEqual([]);
    expect(deduits(action({ details: ["42.50 CHF"] }), ["regarde ce ticket"], "Dany")).toEqual(["42.50 CHF"]);
  });
  it("un changement : seul l'après compte", () => {
    expect(deduits(action({ details: ["mardi 15 h → jeudi 9 h"] }), ["déplace à jeudi"], "Dany")).toEqual([]);
    expect(deduits(action({ details: ["mardi 15 h → jeudi 9 h"] }), ["déplace-le plus tard"], "Dany")).toEqual(["mardi 15 h → jeudi 9 h"]);
  });
});
