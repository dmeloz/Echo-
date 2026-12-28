// Contrôle de l'iPhone Duo plié avant chaque version (lancé par la mise en ligne, après le build).
// Ouvre l'app construite sur l'écran extérieur du Duo (466 × 678 pt), dans les trois sens, et vérifie que la barre
// (src/duo.css, src/lib/duo.ts, script du viewport dans index.html) tient : boutons sous la caméra, rien dans sa zone,
// rien de la page sous la colonne, le menu et le retour qui répondent. Un iPhone normal doit garder sa capsule.
// Chrome ne connaît pas env(safe-area-inset-*) : les zones sûres du Duo sont écrites en dur dans ce que le serveur renvoie.
// Les nombres (84, 164, 90, caméra à 48 pt des bords) viennent de la recette réglée sur le vrai téléphone, iOS 27.
// Lancer à la main : npm run build && npm run duo (captures dans essais/duo/).
import { mkdirSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright";

const DOSSIER = "essais/duo";
mkdirSync(DOSSIER, { recursive: true });

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";
// nom, largeur, hauteur, zones sûres gauche et droite, centre de la caméra (x, y), zone de la caméra et de l'heure (y), côté de la barre
const CAS = [
  { nom: "portrait", l: 466, h: 678, g: 0, d: 0, cx: 418.2, cy: 47.8, zone: [0, 164], cote: "droite" },
  { nom: "paysage-gauche", l: 678, h: 466, g: 84, d: 0, cx: 47.8, cy: 47.8, zone: [0, 82], cote: "gauche" },
  { nom: "paysage-droite", l: 678, h: 466, g: 0, d: 84, cx: 630.2, cy: 418.2, zone: [384, 466], cote: "droite" },
  { nom: "iphone-normal", l: 393, h: 852, g: 0, d: 0 },
];
const BARRE = 84;

const serveur = await preview({ preview: { port: 4318, strictPort: true }, logLevel: "error" });
const adresse = `http://localhost:4318${serveur.config.base}`;
const navigateur = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const fautes = [];

try {
  for (const cas of CAS) {
    const duo = cas.cx !== undefined;
    const dire = (quoi) => fautes.push(`${cas.nom} · ${quoi}`);
    const contexte = await navigateur.newContext({
      viewport: { width: cas.l, height: cas.h }, screen: duo ? { width: 466, height: 678 } : { width: cas.l, height: cas.h },
      userAgent: UA, hasTouch: true, serviceWorkers: "block", locale: "fr-FR", timezoneId: "Europe/Zurich",
    });
    const page = await contexte.newPage();
    const zones = { left: cas.g, right: cas.d, top: 0, bottom: 34 };
    await page.route("**/*", async (route) => {
      const type = route.request().resourceType();
      if (!["document", "stylesheet", "script"].includes(type)) return route.continue();
      const reponse = await route.fetch();
      const texte = (await reponse.text()).replace(/env\(\s*safe-area-inset-(left|right|top|bottom)\s*(,\s*0px\s*)?\)/g, (_, c) => `${zones[c]}px`);
      await route.fulfill({ response: reponse, body: texte });
    });
    // Le matin, comme le contrôle d'accessibilité : le bouton du résumé est le même d'un lancement à l'autre.
    const matin = new Date(); matin.setUTCHours(7, 0, 0, 0);
    await page.clock.setSystemTime(matin);

    const fermerInvites = async () => {
      for (let i = 0; i < 4; i++) {
        const fait = await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((e) => e.offsetParent && /^(Plus tard|Passer)$/.test(e.textContent.trim())); b?.click(); return !!b; });
        if (!fait) break;
        await page.waitForTimeout(400);
      }
    };
    const aller = async (id) => { await page.evaluate((h) => { location.hash = h; }, id); await page.waitForTimeout(1200); await fermerInvites(); };
    // Rien de la page ne passe sous la colonne, et la page ne défile pas de côté.
    const sousLaColonne = async (ecran) => {
      const dessous = await page.evaluate(({ cote, barre }) => {
        const defile = document.querySelector(".defile");
        if (!defile) return ["la page (.defile) est introuvable"];
        const trouves = [];
        if (defile.scrollWidth > defile.clientWidth + 1) trouves.push(`la page défile de côté (${defile.scrollWidth} pour ${defile.clientWidth})`);
        const limite = cote === "gauche" ? barre : innerWidth - barre;
        for (const e of defile.querySelectorAll("button, a, input, select, textarea, h1, h2, h3, p, li, section, article")) {
          if (!e.offsetParent) continue;
          const r = e.getBoundingClientRect();
          if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
          if (cote === "gauche" ? r.left < limite - 1 : r.right > limite + 1) trouves.push(`${e.tagName.toLowerCase()}.${String(e.className).trim().split(/\s+/).join(".")} « ${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 24)} »`);
          if (trouves.length > 4) break;
        }
        return trouves;
      }, { cote: cas.cote, barre: BARRE });
      for (const d of dessous) dire(`${ecran} · sous la colonne de l'heure : ${d}`);
    };
    const voir = async (ecran) => { await page.waitForTimeout(500); await page.screenshot({ path: `${DOSSIER}/${cas.nom}-${ecran}.png` }); if (duo) await sousLaColonne(ecran); };

    // Un clic qui n'aboutit pas (barre absente, bouton caché) devient une faute de ce cas : les fautes déjà notées restent lisibles.
    try {
    // Premier lancement : le prénom, puis on laisse de côté la connexion et le guide.
    await page.goto(adresse, { waitUntil: "networkidle" });
    await page.getByPlaceholder("Ton prénom").fill("Dany");
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.waitForTimeout(1000);
    await fermerInvites();
    await page.waitForTimeout(1500);

    const etat = await page.evaluate(() => ({
      classes: document.documentElement.className,
      barre: [...document.querySelectorAll(".capsule button")].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 10).map((e) => { const r = e.getBoundingClientRect(); return { nom: e.getAttribute("aria-label") || e.textContent.trim(), x: (r.left + r.right) / 2, haut: r.top, bas: r.bottom, l: r.width, h: r.height }; }),
      entete: document.querySelectorAll(".entete-droite button").length,
      capsule: (() => { const r = document.querySelector(".capsule")?.getBoundingClientRect(); return r ? [r.left, r.right, r.top, r.bottom].map(Math.round) : null; })(),
    }));

    if (!duo) {
      // Un iPhone ordinaire : aucune classe du Duo, la capsule en bas à droite, les boutons dans l'en-tête.
      if (/\bduo-|duowide|rail-left/.test(etat.classes)) dire(`le Duo est reconnu sur un iPhone ordinaire (${etat.classes})`);
      if (!etat.capsule || etat.capsule[2] < cas.h / 2 || etat.capsule[1] - etat.capsule[0] > 70) dire(`la capsule n'est plus en bas à droite (${etat.capsule})`);
      if (!etat.entete) dire("les boutons du haut de page ont quitté l'en-tête");
      await voir("aujourdhui");
      console.log(`✓ ${cas.nom} : capsule ordinaire`);
      continue;
    }

    if (!/\bduo-rail\b/.test(etat.classes)) dire(`la barre n'est pas là (classes : ${etat.classes || "aucune"})`);
    if (/\brail-left\b/.test(etat.classes) !== (cas.cote === "gauche")) dire(`la barre est du mauvais côté (classes : ${etat.classes})`);
    if (!etat.barre.length) dire("aucun bouton dans la barre");
    if (etat.barre.length < 3) dire(`il manque des boutons dans la barre (${etat.barre.map((b) => b.nom).join(", ")})`);
    if (etat.entete) dire("des boutons sont restés dans l'en-tête");
    for (const b of etat.barre) {
      if (Math.abs(b.x - cas.cx) > 1.5) dire(`« ${b.nom} » n'est pas sous la caméra (${b.x.toFixed(1)} pt pour ${cas.cx})`);
      if (b.bas > cas.zone[0] && b.haut < cas.zone[1]) dire(`« ${b.nom} » est dans la zone de la caméra`);
      if (b.l < 44 || b.h < 44) dire(`« ${b.nom} » fait ${Math.round(b.l)} × ${Math.round(b.h)} pt (44 au moins)`);
    }
    await voir("aujourdhui");

    // Le + de la barre ouvre la ligne à taper d'Aujourd'hui ; « Plus d'options » ouvre la feuille d'une tâche, qui reste hors de la colonne.
    await page.locator(".fente .pilule-entete").click();
    await page.waitForTimeout(300);
    if (!(await page.evaluate(() => document.activeElement?.id === "ajout-rapide"))) dire("le + de la barre n'ouvre pas la ligne à taper");
    await page.locator(".ar-options").click();
    await page.waitForTimeout(900);
    const feuille = await page.evaluate(() => { const r = document.querySelector(".feuille")?.getBoundingClientRect(); return r ? [r.left, r.right, r.top, r.bottom].map(Math.round) : null; });
    if (!feuille) dire("le + de la barre n'ouvre pas la feuille d'une tâche");
    else if (cas.cote === "gauche" ? feuille[0] < BARRE : feuille[1] > cas.l - BARRE) dire(`la feuille passe sous la colonne (${feuille})`);
    else if (feuille[2] < 0) dire(`la feuille dépasse en haut de l'écran (${feuille})`);
    await page.screenshot({ path: `${DOSSIER}/${cas.nom}-feuille.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);

    // La barre d'écriture d'Echo.
    await page.locator(".echo-btn").click();
    await page.waitForTimeout(700);
    const ecriture = await page.evaluate(() => { const r = document.querySelector(".barre-bas")?.getBoundingClientRect(); return r ? [r.left, r.right].map(Math.round) : null; });
    if (!ecriture) dire("l'étoile n'ouvre pas la barre d'écriture");
    else if (cas.cote === "gauche" ? ecriture[0] < BARRE : ecriture[1] > cas.l - BARRE) dire(`la barre d'écriture passe sous la colonne (${ecriture})`);
    await page.screenshot({ path: `${DOSSIER}/${cas.nom}-ecriture.png` });
    await page.locator(".echo-btn").click();
    await page.waitForTimeout(500);

    // Chaque module, et ses onglets.
    await aller("planning"); await voir("agenda-jour");
    for (const vue of ["Semaine", "Mois"]) { await page.locator(".agenda-barre [role=tab]", { hasText: vue }).click(); await voir(`agenda-${vue.toLowerCase()}`); }
    // Mes horaires par le rond de la barre, puis le retour par la barre.
    await page.locator(".fente .rond-horaires").click();
    await page.waitForTimeout(1000);
    await voir("agenda-horaires");
    const retour = page.locator(".retour-barre");
    if (!(await retour.count())) dire("pas de retour dans la barre sur Mes horaires");
    else {
      await retour.click();
      await page.waitForTimeout(900);
      if (await page.locator(".retour-barre").count()) dire("le retour de la barre ne ramène pas à l'Agenda");
    }

    await aller("cuisine");
    const champ = page.locator("#ajout-courses");
    if (await champ.count()) { await champ.fill("2 citrons, du lait, pain complet"); await champ.press("Enter"); }
    await voir("cuisine-courses");
    for (const onglet of ["Stock", "Semaine"]) {
      await page.locator("button:visible, [role=tab]:visible", { hasText: new RegExp(`^${onglet}$`) }).first().click();
      await voir(`cuisine-${onglet.toLowerCase()}`);
    }
    await aller("maison"); await voir("maison");
    await aller("budget"); await voir("budget");
    await aller("reglages"); await voir("reglages");

    // Le menu : son bouton l'ouvre, et ses lignes répondent (rien ne les couvre).
    await page.locator(".capsule .bascule").click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${DOSSIER}/${cas.nom}-menu.png` });
    const ligne = page.locator(".menu .ligne", { hasText: "Agenda" });
    if (await ligne.click({ timeout: 4000 }).then(() => false, () => true)) dire("les lignes du menu ne répondent pas");
    else {
      await page.waitForTimeout(1200);
      const titre = (await page.locator(".page-titre").textContent())?.trim();
      if (titre !== "Agenda") dire(`le menu n'a pas ouvert l'Agenda (page : ${titre})`);
    }

    console.log(`${fautes.some((f) => f.startsWith(cas.nom)) ? "✗" : "✓"} ${cas.nom} : ${etat.barre.length} boutons dans la barre`);
    } catch (e) {
      dire(`le contrôle s'est arrêté : ${String(e?.message ?? e).split("\n")[0]}`);
      console.log(`✗ ${cas.nom}`);
    } finally {
      // Plus de réécriture en cours quand le contexte se ferme : une requête encore en route ne fait pas échouer le contrôle.
      await page.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
      await contexte.close();
    }
  }
} finally {
  await navigateur.close();
  await new Promise((fin) => serveur.httpServer.close(fin));
}

if (fautes.length) {
  console.error(`\niPhone Duo : ${fautes.length} faute(s) à corriger avant la mise en ligne :\n- ` + fautes.join("\n- "));
  process.exit(1);
}
console.log("iPhone Duo : tout est bon.");
