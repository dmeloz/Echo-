import { describe, expect, it } from "vitest";
import { adressePrivee, lienPermis, recetteDeLaPage, sansEntites, texteDeLaPage } from "../../../supabase/functions/cuisine/page";
import { dansLOrdre, listeEnTexte, nettoyerOrdres, nettoyerRecette, nettoyerRecetteLue, ordreAppris, RAYONS, type Article } from "./donnees";

describe("importer une recette (V2, CU1)", () => {
  it("n'accepte que le lien https d'un vrai site public", () => {
    expect(lienPermis("https://www.exemple-cuisine.ch/recettes/gratin?x=1")?.hostname).toBe("www.exemple-cuisine.ch");
    for (const faux of [
      "http://www.exemple-cuisine.ch/r", "ftp://exemple.ch/r", "https://localhost/r", "https://127.0.0.1/r", "https://2130706433/r", "https://0x7f.0.0.1/r",
      "https://[::1]/r", "https://serveur/r", "https://api.internal/r", "https://imprimante.local/r", "https://moi:secret@exemple.ch/r", "https://exemple.ch:8443/r",
      "https://169.254.169.254/latest", "https://exemple.123/r", "javascript:alert(1)", "pas un lien",
    ]) expect(lienPermis(faux), faux).toBeNull();
  });

  it("reconnaît une adresse privée ou réservée", () => {
    for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.5.4", "192.168.1.10", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fc00::1", "::ffff:10.0.0.1", "64:ff9b::a00:1"]) expect(adressePrivee(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "172.32.0.1", "193.5.2.1", "2a00:1450:400a::200e"]) expect(adressePrivee(ip), ip).toBe(false);
  });

  it("lit la recette décrite pour les moteurs de recherche, même rangée dans un @graph", () => {
    const html = `<html><head><title>Gratin</title>
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Site"}</script>
      <script type="application/ld+json">{"@graph":[{"@type":"Person","name":"Ana"},{"@type":["Recipe","NewsArticle"],"name":"Gratin de courgettes &amp; ch&egrave;vre","recipeYield":["4 portions"],
        "recipeIngredient":["3 courgettes","150&nbsp;g de ch&#232;vre frais","<b>2</b> c. &agrave; s. d'huile"],
        "recipeInstructions":[{"@type":"HowToSection","itemListElement":[{"@type":"HowToStep","text":"Coupe les courgettes."},{"@type":"HowToStep","text":"Enfourne 25 min &agrave; 200&deg;C."}]}]}]}</script></head><body>…</body></html>`;
    expect(recetteDeLaPage(html)).toBe("Titre : Gratin de courgettes & chèvre\n\nPour : 4 portions\n\nIngrédients :\n- 3 courgettes\n- 150 g de chèvre frais\n- 2 c. à s. d'huile\n\nÉtapes :\n1. Coupe les courgettes.\n2. Enfourne 25 min à 200°C.");
    expect(recetteDeLaPage(`<script type="application/ld+json">{pas du json</script><p>rien</p>`)).toBe("");
    expect(recetteDeLaPage(`<script type="application/ld+json">{"@type":"Recipe","name":"Sans ingrédients"}</script>`)).toBe("");
  });

  it("sinon garde le texte visible, sans scripts ni menus", () => {
    const html = `<html><head><title>Soupe &ndash; Blog</title><style>p{color:red}</style></head><body><nav>Accueil | Contact</nav><h1>Soupe de courge</h1><p>1 courge<br>2 oignons</p><script>alert("x")</script><!-- caché --><footer>mentions</footer></body></html>`;
    const t = texteDeLaPage(html);
    expect(t).toBe("Titre de la page : Soupe – Blog\n\nSoupe de courge\n1 courge\n2 oignons");
    expect(texteDeLaPage("<p>" + "a".repeat(500) + "</p>", 100).length).toBe(100);
    expect(sansEntites("&#x41;&#66;&inconnue;&#0;")).toBe("AB&inconnue; ");
  });

  it("nettoie ce qu'Echo a lu, et garde les étapes dans le livre", () => {
    const lue = nettoyerRecetteLue({ plat: "  Gratin   de courgettes ", portions: 4.2, ingredients: [{ nom: "courgette", qte: "3" }, { nom: "", qte: "1" }, { nom: "chèvre frais", qte: "150 g" }], etapes: ["Coupe.", "", 3, "Enfourne 25 min."] }, "https://exemple.ch/gratin");
    expect(lue).toEqual({ plat: "Gratin de courgettes", portions: 4, ingredients: [{ nom: "courgette", qte: "3" }, { nom: "chèvre frais", qte: "150 g" }], etapes: ["Coupe.", "Enfourne 25 min."], lien: "https://exemple.ch/gratin" });
    expect(nettoyerRecetteLue({ plat: "Rien", ingredients: [] })).toBeNull();
    expect(nettoyerRecetteLue({ plat: "", ingredients: [{ nom: "riz", qte: "" }] })).toBeNull();
    const r = nettoyerRecette({ cle: "riz", plat: "Riz", avis: 1, fois: 1, dernier: "", maj: 5, etapes: ["Coupe.", "x".repeat(400)], portions: 4 });
    expect(r?.etapes).toEqual(["Coupe.", "x".repeat(240)]);
    expect(r?.portions).toBe(4);
    expect(nettoyerRecette({ cle: "riz", plat: "Riz", avis: 1, fois: 1, dernier: "", maj: 5, portions: 40 })?.portions).toBeUndefined();
  });
});

describe("un profil par magasin (V2, CU3)", () => {
  const tous = RAYONS.map((r) => r.id);
  it("retient l'ordre où l'on coche, sans déplacer les rayons qu'on n'a pas traversés", () => {
    const [a, b, c, d] = tous;
    // Rien d'appris avec un seul rayon : l'ordre d'avant reste.
    expect(ordreAppris([c])).toEqual(tous);
    // On a coché c, puis a : ils échangent leurs places, b et d ne bougent pas.
    const appris = ordreAppris([c, c, a]);
    expect(appris.slice(0, 4)).toEqual([c, b, a, d]);
    expect([...appris].sort()).toEqual([...tous].sort());
    // La fois suivante part de l'ordre appris.
    expect(ordreAppris([d, c], appris).slice(0, 4)).toEqual([d, b, a, c]);
    expect(dansLOrdre([{ rayon: a }, { rayon: b }, { rayon: c }], appris).map((g) => g.rayon)).toEqual([c, b, a]);
    expect(dansLOrdre([{ rayon: a }, { rayon: b }], undefined).map((g) => g.rayon)).toEqual([a, b]);
  });
  it("ne garde que des magasins nommés et des rayons connus", () => {
    const o = nettoyerOrdres({ migros: [tous[2], "inconnu", tous[0]], "": [tous[0]], x: "pas une liste" });
    expect(Object.keys(o)).toEqual(["Migros"]);
    expect(o.Migros.slice(0, 2)).toEqual([tous[2], tous[0]]);
    expect(o.Migros).toHaveLength(tous.length);
    expect(nettoyerOrdres(null)).toEqual({});
  });
  it("copie la liste rayon par rayon, sans ce qui est déjà pris", () => {
    const art = (nom: string, rayon: string, x: Partial<Article> = {}): Article => ({ id: nom, nom, qte: "", rayon: rayon as Article["rayon"], par: "moi", fait: null, cree: 1, ...x });
    const texte = listeEnTexte([art("Courgettes", tous[0], { qte: "3" }), art("Lait", tous[1], { fait: 5 }), art("Tomates", tous[0], { cree: 2 })]);
    expect(texte).toBe(`${RAYONS[0].nom}\n- Courgettes (3)\n- Tomates`);
    expect(listeEnTexte([])).toBe("");
  });
});
