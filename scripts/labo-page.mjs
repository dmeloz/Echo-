// Prépare dist-labo pour une page Claude privée : le titre de la maquette, et sans le lecteur de code-barres (pas de caméra dans la page).
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const f = "dist-labo/index.html";
writeFileSync(f, readFileSync(f, "utf8").replace("<title>Echo</title>",
  `<title>Maquette Cuisine</title>
    <meta name="claude:search" content="Maquette interne du module Cuisine de l'app Echo : stock, courses, semaine de repas, ticket de caisse et recettes, avec des données inventées. Écran de téléphone clair, en verre bleu pâle et turquoise.">`));
for (const n of readdirSync("dist-labo/assets")) if (n.endsWith(".wasm")) rmSync(`dist-labo/assets/${n}`);
rmSync("dist-labo/push.js", { force: true });
