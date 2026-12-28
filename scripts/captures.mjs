// Avant / après : les écrans clés photographiés dans WebKit (le moteur de Safari), puis comparés à ceux de la version en ligne.
// Sert à voir d'un coup d'œil ce qu'une proposition change, voulu ou pas. Ne bloque que si Echo plante dans WebKit.
// Pas de photo de référence dans le dépôt : les deux versions sont prises par la même machine, le même jour, avec la même horloge.
//   node scripts/captures.mjs prendre <dossier du projet construit> <où ranger>
//   node scripts/captures.mjs comparer <avant> <après> <où ranger>
// MOTEUR=chromium pour essayer là où WebKit n'est pas installé.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { preview } from "vite";
import { chromium, devices, webkit } from "playwright";

const [quoi, a, b, c] = process.argv.slice(2);
const lancer = () => (process.env.MOTEUR === "chromium" ? chromium : webkit).launch();
const ECRANS = ["aujourdhui", "planning", "cuisine", "maison", "budget", "reglages"];
// Un point compte comme changé au-delà de cet écart (sur 255) ; un écran, au-delà de cette part de points (le lissage du texte bouge un peu).
const ECART = 24, PART = 0.0005;

async function prendre(projet, sortie) {
  mkdirSync(sortie, { recursive: true });
  const serveur = await preview({ root: resolve(projet), preview: { port: 4319, strictPort: true }, logLevel: "error" });
  const navigateur = await lancer();
  const plantages = [];
  try {
    const { defaultBrowserType: _, ...telephone } = devices["iPhone 13"];
    const contexte = await navigateur.newContext({ ...telephone, locale: "fr-FR", timezoneId: "Europe/Zurich", reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await contexte.newPage();
    page.on("pageerror", (e) => plantages.push(e.message));
    // Rien ne sort de la machine : ni météo ni foyer, donc rien qui change d'une prise à l'autre.
    await page.route((u) => u.hostname !== "localhost", (r) => r.abort());
    await page.clock.setFixedTime(new Date("2026-12-10T07:00:00Z"));
    const adresse = `http://localhost:4319${serveur.config.base}`;
    const fermerInvites = async () => {
      for (const mot of ["Plus tard", "Passer"]) {
        // Une fenêtre ouverte d'abord : un « Plus tard » de la page derrière elle ne se touche pas (ligne du foyer sur Aujourd'hui).
        const fenetre = page.locator("[aria-modal=true] button:visible", { hasText: mot });
        const bouton = (await fenetre.count()) ? fenetre : page.locator("button:visible", { hasText: mot });
        if (await bouton.count()) { await bouton.first().click(); await page.waitForTimeout(500); }
      }
    };
    await page.goto(adresse, { waitUntil: "load" });
    await page.getByPlaceholder("Ton prénom").fill("Dany");
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.waitForTimeout(1000);
    await fermerInvites();
    for (const id of ECRANS) {
      await page.evaluate((h) => history.replaceState(null, "", "#" + h), id);
      await page.reload({ waitUntil: "load" });
      await page.waitForTimeout(1200);
      await fermerInvites();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `${sortie}/${id}.png` });
    }
  } finally {
    await navigateur.close();
    await new Promise((fin) => serveur.httpServer.close(fin));
  }
  if (plantages.length) { console.error("Echo plante dans WebKit :\n- " + [...new Set(plantages)].join("\n- ")); process.exit(1); }
  console.log(`${ECRANS.length} écrans pris dans ${sortie}`);
}

async function comparer(avant, apres, sortie) {
  mkdirSync(sortie, { recursive: true });
  // Un écran d'avant qui manque (la version en ligne plante) est noté « nouvel écran ».
  const navigateur = await lancer();
  const page = await navigateur.newPage();
  const lignes = [];
  for (const f of readdirSync(apres).filter((x) => x.endsWith(".png"))) {
    const nom = f.replace(".png", "");
    if (!existsSync(`${avant}/${f}`)) { lignes.push(`| ${nom} | nouvel écran |`); continue; }
    const [x, y] = [`${avant}/${f}`, `${apres}/${f}`].map((p) => "data:image/png;base64," + readFileSync(p, "base64"));
    // La page compare les deux images point par point et rend l'écran d'après avec les différences en rose.
    const r = await page.evaluate(async ({ x, y, ECART }) => {
      const lire = async (u) => { const i = new Image(); i.src = u; await i.decode(); const k = document.createElement("canvas"); k.width = i.width; k.height = i.height; const g = k.getContext("2d"); g.drawImage(i, 0, 0); return { k, g, d: g.getImageData(0, 0, i.width, i.height) }; };
      const [p, q] = [await lire(x), await lire(y)];
      if (p.k.width !== q.k.width || p.k.height !== q.k.height) return { part: 1, image: y };
      let n = 0;
      for (let i = 0; i < q.d.data.length; i += 4) {
        if (Math.max(...[0, 1, 2].map((j) => Math.abs(p.d.data[i + j] - q.d.data[i + j]))) > ECART) { n++; q.d.data[i] = 255; q.d.data[i + 1] = 0; q.d.data[i + 2] = 140; }
      }
      q.g.putImageData(q.d, 0, 0);
      return { part: n / (q.d.data.length / 4), image: q.k.toDataURL("image/png") };
    }, { x, y, ECART });
    const change = r.part > PART;
    if (change) writeFileSync(`${sortie}/${nom}-differences.png`, Buffer.from(r.image.split(",")[1], "base64"));
    lignes.push(`| ${nom} | ${change ? `changé (${(r.part * 100).toFixed(1).replace(".", ",")} % de l'écran)` : "pareil"} |`);
  }
  await navigateur.close();
  const texte = `### Les écrans, avant et après\n\n| Écran | Résultat |\n|---|---|\n${lignes.join("\n")}\n\nLes images sont dans « ecrans », en bas de cette page.\n`;
  console.log(texte);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, texte);
}

if (quoi === "prendre" && a && b) await prendre(a, b);
else if (quoi === "comparer" && a && b && c) await comparer(a, b, c);
else { console.error("Usage : captures.mjs prendre <projet> <sortie> | comparer <avant> <après> <sortie>"); process.exit(1); }
