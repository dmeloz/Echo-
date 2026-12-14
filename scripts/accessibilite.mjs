// Contrôle d'accessibilité avant chaque version (lancé par la mise en ligne, après le build).
// Ouvre l'app construite dans un iPhone simulé, passe sur chaque écran et le fait lire par axe-core
// (Deque : WCAG 2.2 AA + bonnes pratiques). Une seule faute bloque la mise en ligne.
// Lancer à la main : npm run build && npm run accessibilite (captures et détail dans essais/accessibilite/).
import { mkdirSync, writeFileSync } from "node:fs";
import { preview } from "vite";
import { chromium, devices } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";

// Règles écartées, avec la raison. Rien d'autre ne s'écarte sans une ligne ici.
const ECARTEES = {
  // Les tuiles de l'accueil sont de vrais liens vers « #cuisine », « #maison »… (navigation par #).
  // axe les prend pour des liens d'évitement sans cible : faux positif.
  "skip-link": "navigation par # : les tuiles ne sont pas des liens d'évitement",
};

const DOSSIER = "essais/accessibilite";
mkdirSync(DOSSIER, { recursive: true });

const serveur = await preview({ preview: { port: 4317, strictPort: true }, logLevel: "error" });
const adresse = `http://localhost:4317${serveur.config.base}`;
const navigateur = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await (await navigateur.newContext({ ...devices["iPhone 13"], locale: "fr-FR", timezoneId: "Europe/Zurich" })).newPage();
// Toujours le matin (8 h ou 9 h à Zurich) : après 18 h le résumé devient « Demain », et la version du matin ne serait plus lue.
// setSystemTime : l'horloge part de là et continue d'avancer (appui long, minuteries).
const matin = new Date(); matin.setUTCHours(7, 0, 0, 0);
await page.clock.setSystemTime(matin);
const fautes = [];
const rapport = {};

const fermerInvites = async () => {
  for (const mot of ["Plus tard", "Passer"]) {
    const b = page.locator("button:visible", { hasText: mot });
    if (await b.count()) { await b.first().click(); await page.waitForTimeout(500); }
  }
};

// zone : ne lire qu'une partie de la page (une feuille ouverte par-dessus l'accueil), pour ne pas compter deux fois l'accueil.
const lire = async (nom, zone) => {
  await page.waitForTimeout(1200);
  await fermerInvites();
  await page.screenshot({ path: `${DOSSIER}/${nom}.png` });
  const axe = new AxeBuilder({ page });
  if (zone) axe.include(zone);
  const r = await axe
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .disableRules(Object.keys(ECARTEES))
    .analyze();
  rapport[nom] = r.violations;
  // Zones de toucher (règle tenue ici, pas écrite ailleurs) : tout ce qui se touche fait au moins 44 px de haut.
  // axe ne demande que 24 px : on mesure nous-mêmes. Un lien dans une phrase (inline) est exempté, comme dans les WCAG.
  const petites = await page.evaluate((zone) => [...((zone ? document.querySelector(zone) : document)?.querySelectorAll("a[href], button, [role=button], [role=tab], [role=switch], summary, input[type=checkbox], select") ?? [])]
    .filter((e) => {
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      if (!r.width || !r.height || s.visibility === "hidden" || s.display === "inline" || e.closest("[inert], [aria-hidden=true]")) return false;
      // Une zone agrandie par un ::after (ou ::before) posé en absolu avec un bord négatif compte aussi.
      const agrandie = Math.max(0, ...["::after", "::before"].map((p) => { const x = getComputedStyle(e, p); return x.content !== "none" && x.position === "absolute" ? -(parseFloat(x.top) || 0) - (parseFloat(x.bottom) || 0) : 0; }));
      return r.height + agrandie < 43.5;
    })
    .map((e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : ""} « ${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 30)} » ${Math.round(e.getBoundingClientRect().height)} px`), zone ?? null);
  for (const p of petites) fautes.push(`${nom} · zone de toucher trop petite (44 px au moins) · ${p}`);
  for (const v of r.violations) for (const n of v.nodes) fautes.push(`${nom} · ${v.id} (${v.impact}) · ${n.target.join(" ")}\n    ${v.help}`);
  console.log(`${r.violations.length ? "✗" : "✓"} ${nom} : ${r.passes.length} règles tenues, ${r.violations.length} en faute`);
};

try {
  // Premier lancement : le prénom, puis on laisse de côté la connexion et le guide.
  await page.goto(adresse, { waitUntil: "networkidle" });
  await page.getByPlaceholder("Ton prénom").fill("Dany");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.waitForTimeout(1000);
  await fermerInvites();
  await lire("aujourdhui");

  // Le résumé du matin (le petit soleil en haut de l'accueil) : une feuille à part, lue elle aussi.
  const soleil = page.locator(".matin-bouton");
  if (await soleil.waitFor({ timeout: 10000 }).then(() => true, () => false)) {
    await soleil.click();
    await page.locator(".resume").waitFor();
    await lire("resume-matin", ".resume");
    await page.getByRole("button", { name: "Fermer le résumé" }).click();
  } else fautes.push("resume-matin · le bouton du résumé du matin est introuvable sur l'accueil : écran non contrôlé");

  const aller = async (id) => {
    await page.evaluate((h) => history.replaceState(null, "", "#" + h), id);
    await page.reload({ waitUntil: "networkidle" });
  };

  await aller("planning"); await lire("agenda");

  // Cuisine avec une vraie liste, pour lire aussi les lignes d'articles.
  await aller("cuisine"); await page.waitForTimeout(800); await fermerInvites();
  const champ = page.locator("#ajout-courses");
  if (await champ.count()) { await champ.fill("2 citrons, du lait, pain complet, café, liquide vaisselle"); await champ.press("Enter"); }
  await lire("cuisine-courses");
  for (const onglet of ["Stock", "Semaine"]) {
    await page.locator("button:visible, [role=tab]:visible", { hasText: new RegExp(`^${onglet}$`) }).first().click();
    await lire("cuisine-" + onglet.toLowerCase());
  }

  await aller("maison"); await lire("maison");
  await aller("budget"); await lire("budget");
  await aller("reglages"); await lire("reglages");
} finally {
  writeFileSync(`${DOSSIER}/rapport.json`, JSON.stringify(rapport, null, 1));
  await navigateur.close();
  await new Promise((fin) => serveur.httpServer.close(fin));
}

if (fautes.length) {
  console.error(`\nAccessibilité : ${fautes.length} faute(s) à corriger avant la mise en ligne :\n- ` + fautes.join("\n- "));
  process.exit(1);
}
console.log("Accessibilité : tout est bon.");
