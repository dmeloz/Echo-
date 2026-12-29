// Lire une recette sur une page web (V2, CU1) : ce qui se vérifie sans réseau, pour être testé avec l'app.
// Le lien vient d'un membre du foyer, mais la page est écrite par n'importe qui : elle n'est jamais qu'un texte à lire.

// Un lien qu'on accepte d'aller lire : https, un vrai nom de domaine public, le port habituel, sans identifiants.
// Jamais une adresse IP, ni un nom local ou interne.
const NOMS_INTERDITS = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa|test|invalid|example|onion)$/i;
export function lienPermis(brut: string): URL | null {
  let u: URL;
  try { u = new URL(brut.trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  const hote = u.hostname.toLowerCase();
  // Une adresse IP (v4 en chiffres, v6 entre crochets) ou un nom sans point : refusé.
  if (!hote.includes(".") || hote.startsWith("[") || /^[\d.]+$/.test(hote) || /^0x/i.test(hote) || NOMS_INTERDITS.test(hote)) return null;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(hote) || !/[a-z]/.test(hote.slice(hote.lastIndexOf(".") + 1))) return null;
  return u;
}

// Une adresse IP privée, locale ou réservée (le nom d'une page publique ne doit jamais mener là).
export function adressePrivee(ip: string): boolean {
  const v4 = ip.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
  }
  const s = ip.toLowerCase();
  // IPv6 : tout ce qui n'est pas une adresse publique ordinaire (2000::/3) est refusé.
  return !/^[23][0-9a-f]{3}:/.test(s);
}

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", acirc: "â", ccedil: "ç", ocirc: "ô", ugrave: "ù", ucirc: "û", icirc: "î", iuml: "ï", oelig: "œ", deg: "°", frac12: "½", frac14: "¼", frac34: "¾", rsquo: "’", lsquo: "‘", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—" };
const point = (n: number) => (Number.isFinite(n) && n > 31 && n < 0x110000 && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : " ");
export const sansEntites = (t: string) => t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,10});/gi, (tout, e: string) =>
  e[0] !== "#" ? ENTITES[e.toLowerCase()] ?? tout : point(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))));

const propre = (x: unknown, n: number) => (typeof x === "string" ? sansEntites(x.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, n) : "");
// deno-lint-ignore no-explicit-any
const tableau = (x: any): any[] => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);

// Les étapes d'une recette, telles que les sites les écrivent : du texte, des étapes, ou des sections d'étapes.
// deno-lint-ignore no-explicit-any
function etapesDe(x: any, fond = 0): string[] {
  if (fond > 3) return [];
  return tableau(x).flatMap((e) => {
    if (typeof e === "string") return e.split(/\n+/).map((l) => propre(l, 400)).filter(Boolean);
    if (e && typeof e === "object") return e.itemListElement ? etapesDe(e.itemListElement, fond + 1) : [propre(e.text ?? e.name, 400)].filter(Boolean);
    return [];
  });
}

// La recette décrite dans la page pour les moteurs de recherche (JSON-LD, type « Recipe ») : la source la plus sûre.
// Rend un texte court à faire mettre au propre, ou "" si la page n'en a pas.
export function recetteDeLaPage(html: string): string {
  const blocs = html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi);
  for (const b of blocs) {
    let lu: unknown;
    try { lu = JSON.parse(b[1].trim()); } catch { continue; }
    // deno-lint-ignore no-explicit-any
    const file: any[] = tableau(lu);
    for (let i = 0; i < file.length && i < 200; i++) {
      const o = file[i];
      if (!o || typeof o !== "object") continue;
      if (Array.isArray(o["@graph"])) file.push(...o["@graph"].slice(0, 100));
      if (!tableau(o["@type"]).some((t) => typeof t === "string" && t.toLowerCase() === "recipe")) continue;
      const nom = propre(o.name, 120);
      const ingredients = tableau(o.recipeIngredient ?? o.ingredients).map((x) => propre(x, 160)).filter(Boolean).slice(0, 40);
      if (!nom || !ingredients.length) continue;
      const etapes = etapesDe(o.recipeInstructions).slice(0, 30);
      const pour = propre(tableau(o.recipeYield).map(String)[0], 60);
      return [`Titre : ${nom}`, pour ? `Pour : ${pour}` : "", `Ingrédients :\n${ingredients.map((x) => `- ${x}`).join("\n")}`, etapes.length ? `Étapes :\n${etapes.map((x, n) => `${n + 1}. ${x}`).join("\n")}` : ""].filter(Boolean).join("\n\n");
    }
  }
  return "";
}

// À défaut : le texte visible de la page (sans scripts, styles ni menus), coupé à une longueur raisonnable.
export function texteDeLaPage(html: string, max = 12_000): string {
  const titre = propre(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1], 160);
  const corps = html.replace(/<(head|script|style|noscript|svg|nav|header|footer|form|iframe|template)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)\s*>|<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, " ");
  const texte = sansEntites(corps).replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n\s*/g, "\n").trim();
  return [titre ? `Titre de la page : ${titre}` : "", texte].filter(Boolean).join("\n\n").slice(0, max);
}
