// Lit la photo d'un ticket de caisse et renvoie ses produits, en clair, avec l'endroit où ils se rangent.
// La clé Anthropic reste ici (secret ANTHROPIC_API_KEY) : elle n'est jamais dans l'app. La photo n'est pas gardée ;
// la lecture (le texte des lignes) l'est une heure, pour le téléphone qui a quitté Echo avant la fin.
// Qui peut l'appeler : un membre connecté d'un foyer, ou le code secret du foyer (voir ../_shared/garde.ts). Appels comptés.
import Anthropic from "npm:@anthropic-ai/sdk@1.12.0";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { garder } from "../_shared/garde.ts";
import { arret, journalCout } from "../_shared/reponse.ts";

const ORIGINES = ["https://dmeloz.github.io", "http://localhost:5173", "http://localhost:4173"];
const MAX_IMAGE = 7_000_000; // caractères base64 (~5 Mo)
const MAX_CORPS = MAX_IMAGE + 100_000; // la photo, plus la liste de courses
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const LIEUX = ["frigo", "congelateur", "placard", "maison", "aucun"] as const;
const MAX_LIGNES = 80, MAX_COURSES = 80;
// La fonction est coupée par le serveur vers 150 secondes, sans réponse lisible pour l'app. La lecture par l'IA s'arrête donc avant,
// réessais compris, pour répondre « long » : l'app peut alors le dire et proposer deux photos.
const DELAI_LECTURE = 100_000;
const DELAI_CORPS = 40_000; // l'envoi de la photo, au plus
const DELAI_TOTAL = 130_000; // envoi + lecture : sous la coupure du serveur (150 s) et sous l'attente de l'app (140 s)
const MAX_VIDE = 4 * MAX_CORPS;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lisible", "magasin", "date", "total", "monnaie", "lignes", "remarque"],
  properties: {
    lisible: { type: "boolean" },
    magasin: { type: "string" },
    date: { type: "string" },
    total: { type: "number" },
    monnaie: { type: "string" },
    lignes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["nom", "qte", "prix", "lieu", "jours", "course", "sur"],
        properties: {
          nom: { type: "string" },
          qte: { type: "string" },
          prix: { type: "number" },
          lieu: { type: "string", enum: LIEUX },
          jours: { type: "integer" },
          course: { type: "string" },
          sur: { type: "boolean" },
        },
      },
    },
    remarque: { type: "string" },
  },
};

const CONSIGNE = (courses: string[]) => `Tu lis la photo d'un ticket de caisse (supermarché, souvent en Suisse ou en France).
Donne une ligne par produit acheté, dans l'ordre du ticket.

Comment lire les colonnes. Un ticket suisse (Migros, Coop, Denner, Aldi, Lidl) a souvent les colonnes « Quant. », « Prix », « Rabais », « Total ».
- Le prix payé est TOUJOURS dans la colonne Total, jamais dans la colonne Prix.
- Si Total = Quant. x Prix - Rabais, le produit se compte : la quantité est le nombre de la colonne Quant.
- Sinon (Quant. vaut 1 mais Total n'est pas égal à Prix, sans rabais), le produit est vendu au poids et Prix est le prix au kilo : le poids est Total ÷ Prix. « Bananes 1 2.50 0.65 » : 0.65 ÷ 2.50 = 0.26 kg, donc qte « 260 g » et prix 0.65. Arrondis à 10 g.
- Sur les tickets où le poids est écrit sur une ligne à part (« 0.412 kg x 24.50/kg »), cette ligne appartient au produit du dessus : ne fais qu'une ligne.

Pour chaque ligne :
- nom : le produit en clair, en français d'ici, 40 caractères au plus, première lettre en majuscule. Enlève les marques et les gammes, garde ce qui distingue le produit (goût, variété, « sans lactose », « complet »). Développe les abréviations : « Yog delactose vanille » devient « Yogourt vanille sans lactose », « MBud Tortell.Ric./Epin » devient « Tortellini ricotta épinards », « M-CLAS LAIT DR 1L » devient « Lait demi-écrémé ». Garde les mots suisses : yogourt (jamais « yaourt »), séré, cervelas, lait drink (« Valflora Drink UHT » devient « Lait drink UHT », pas « boisson lactée »). Ne mets pas la taille dans le nom : elle va dans qte.
  Gammes et labels à reconnaître puis enlever : M-Budget (M-Bud, MBud), M-Classic (MClass, M-Clas), Alnatura (ALN), Migros Bio, IP-Suisse (IPS), MSC, ASC, Fairtrade, Optigal (volaille), Valflora (lait), Heidi, Anna's Best, Sélection, Farmer, Léger ; chez Coop : Prix Garantie, Naturaplan, Qualité & Prix, Betty Bossi, Fine Food, Karma.
- qte : ce qui a été acheté. Au poids : le poids calculé (« 260 g », « 1.07 kg »). Sinon la taille écrite dans le libellé (« 33 cl », « 500 g », « 1 L ») ; avec plusieurs unités, le nombre puis la taille : « 4 x 125 g », « 6 x 25 cl » ; sans taille écrite, le nombre seul si Quant. est supérieur à 1 (« 2 »), sinon vide. Des œufs « 10 x 53g+ » : « 10 ».
- prix : le prix payé pour la ligne (colonne Total), rabais de la ligne déduit. 0 si illisible.
- lieu : où ça se range à la maison : frigo, congelateur, placard (épicerie, boissons, pain, fruits et légumes qui se gardent dehors comme bananes, ail, oignons, agrumes), maison (ménage, hygiène, animaux, plantes : l'herbe à chat va ici), ou aucun pour ce qui ne se stocke pas (sac, consigne, journal, plat mangé tout de suite, carte cadeau).
- jours : pour un produit frais du frigo, le nombre de jours pendant lesquels il se garde en général (viande et poisson crus 2, salade en sachet 4, pâtes fraîches 5, yogourts 14…). 0 pour tout le reste ou si tu ne sais pas.
- course : si ce produit correspond à un article de la liste de courses ci-dessous, recopie cet article EXACTEMENT ; sinon vide. Un article ne sert qu'une fois.
- sur : false si la ligne est floue, coupée, ou si tu as dû deviner une abréviation (« n. croq. » par exemple).

N'invente aucun produit et n'en saute aucun : compte les lignes du ticket. Ignore les lignes qui ne sont pas des produits (sous-totaux, arrondi, TVA, moyen de paiement, points de fidélité, « Vous économisez »). Un rabais global n'est pas une ligne.
Avant de répondre, vérifie : la somme de tes prix doit tomber sur le total du ticket, à l'arrondi de 5 centimes près. Si ce n'est pas le cas, relis les colonnes.
magasin : l'enseigne (« Migros », « Coop »…), vide si absente. date : la date du ticket au format AAAA-MM-JJ, vide si illisible. total : le total payé, 0 si illisible. monnaie : celle du total payé (CHF en Suisse, même si un total en euros est aussi imprimé).
lisible = false si la photo n'est pas un ticket de caisse ou qu'on ne peut rien y lire (alors lignes est vide).
remarque : une phrase courte en français pour l'utilisateur si le ticket est coupé ou flou, ou si la somme des lignes ne tombe pas sur le total ; sinon vide.

Liste de courses :
${courses.length ? courses.map((c) => `- ${c}`).join("\n") : "(vide)"}`;

function cors(origine: string | null) {
  return {
    "Access-Control-Allow-Origin": origine && ORIGINES.includes(origine) ? origine : ORIGINES[0],
    "Access-Control-Allow-Headers": "content-type, x-echo-code, authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const repondre = (corps: unknown, statut: number, origine: string | null) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...cors(origine), "Content-Type": "application/json" } });

const texte = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const montant = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 && x < 100_000 ? Math.round(x * 100) / 100 : 0);

// Une vraie date du calendrier (« 2026-11-31 » n'en est pas une).
function vraiJour(j: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(j) ? new Date(j + "T12:00:00Z") : null;
  return !!d && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === j;
}

// On ne fait pas confiance à la réponse : tailles bornées, lieux connus, et un article de la liste ne sert qu'une fois.
function nettoyer(lu: unknown, courses: string[]) {
  const o = (lu && typeof lu === "object" ? lu : {}) as Record<string, unknown>;
  const libres = new Set(courses);
  const brutes = Array.isArray(o.lignes) ? o.lignes : [];
  const lignes = brutes.slice(0, MAX_LIGNES).flatMap((l) => {
    const x = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
    const nom = texte(x.nom, 40);
    if (!nom) return [];
    const lieu = LIEUX.find((k) => k === x.lieu) ?? "aucun";
    const jours = lieu === "frigo" && Number.isInteger(x.jours) && (x.jours as number) > 0 && (x.jours as number) <= 60 ? (x.jours as number) : 0;
    const course = typeof x.course === "string" && libres.delete(x.course) ? x.course : "";
    return [{ nom, qte: texte(x.qte, 20), prix: montant(x.prix), lieu, jours, course, sur: x.sur !== false }];
  });
  const date = texte(o.date, 10);
  return {
    lisible: o.lisible === true && lignes.length > 0,
    magasin: texte(o.magasin, 40),
    date: vraiJour(date) ? date : "",
    total: montant(o.total),
    monnaie: o.monnaie === "EUR" ? "EUR" : "CHF",
    lignes,
    remarque: brutes.length > MAX_LIGNES ? "Ticket très long : seules les 80 premières lignes sont lues." : texte(o.remarque, 200),
  };
}

// Le corps de la demande, lu morceau par morceau : la taille annoncée par l'en-tête ne fait pas foi (elle peut manquer).
// Trop gros : le reste est reçu sans être gardé, pour que le refus arrive, puis coupé au-delà de MAX_VIDE. Trop lent : coupé.
async function recevoir(req: Request): Promise<string | { erreur: "image" | "requete" | "long" }> {
  const lecteur = req.body?.getReader();
  if (!lecteur) return { erreur: "requete" };
  let lent = false;
  const minuteur = setTimeout(() => { lent = true; lecteur.cancel().catch(() => {}); }, DELAI_CORPS);
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  try {
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      taille += value.length;
      if (taille <= MAX_CORPS) morceaux.push(value);
      else { morceaux.length = 0; if (taille > MAX_VIDE) { await lecteur.cancel().catch(() => {}); break; } }
    }
  } catch { return { erreur: lent ? "long" : "requete" }; }
  finally { clearTimeout(minuteur); }
  if (lent) return { erreur: "long" };
  if (taille > MAX_CORPS) return { erreur: "image" };
  const tout = new Uint8Array(taille);
  let ou = 0;
  for (const m of morceaux) { tout.set(m, ou); ou += m.length; }
  return new TextDecoder().decode(tout);
}

Deno.serve(async (req) => {
  const origine = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(origine) });
  if (req.method !== "POST") return repondre({ erreur: "methode" }, 405, origine);

  // La photo est reçue en entier AVANT toute réponse, même un refus. Le 28/12/2026, un téléphone qui n'était plus dans le foyer
  // a été refusé pendant que sa photo de 2 Mo arrivait encore : le refus n'est jamais parvenu à l'app, qui a attendu 160 s
  // jusqu'à la coupure du serveur (503 vide), sans que l'IA ait été appelée.
  const depart = Date.now();
  const recu = await recevoir(req);
  if (typeof recu !== "string") {
    console.warn("[lire-ticket]", `corps ${recu.erreur}`, `${Date.now() - depart} ms`);
    return repondre({ erreur: recu.erreur }, recu.erreur === "image" ? 413 : recu.erreur === "long" ? 408 : 400, origine);
  }

  let corps: { image?: string; type?: string; courses?: unknown; suite?: unknown; reprendre?: unknown };
  try { corps = JSON.parse(recu); } catch { return repondre({ erreur: "requete" }, 400, origine); }
  if (!corps || typeof corps !== "object") return repondre({ erreur: "requete" }, 400, origine);

  // Le téléphone a quitté Echo pendant la lecture : il revient chercher le résultat avec sa clé. Compté à part, largement.
  if (corps.reprendre !== undefined) {
    const cle = cleSuite(corps.reprendre);
    if (!cle) return repondre({ erreur: "requete" }, 400, origine);
    const g = await garder(req, "reprendre-ticket", { parPersonne: 150, tous: 300 });
    if (!g.ok) return repondre({ erreur: g.erreur }, g.statut, origine);
    const { data, error } = await base().rpc("prendre_lecture", { p_qui: g.qui, p_cle: cle });
    if (error) { console.error("[lire-ticket] prendre_lecture", error.message); return repondre({ erreur: "service" }, 500, origine); }
    const etat = data as { fini?: boolean; resultat?: Fin } | null;
    if (!etat) return repondre({ erreur: "perdu" }, 404, origine);
    if (!etat.fini || !etat.resultat) return repondre({ encours: true }, 202, origine);
    return repondre(etat.resultat.corps, etat.resultat.statut, origine);
  }

  const g = await garder(req, "lire-ticket", { parPersonne: 15, tous: 40 });
  if (!g.ok) return repondre({ erreur: g.erreur }, g.statut, origine);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return repondre({ erreur: "cle" }, 503, origine);

  const { image, type } = corps;
  if (typeof image !== "string" || !image || image.length > MAX_IMAGE) return repondre({ erreur: "image" }, 400, origine);
  if (!TYPES.includes(type as typeof TYPES[number])) return repondre({ erreur: "image" }, 400, origine);
  // Les articles de la liste : du texte court, sans retour à la ligne (ils sont recopiés dans la consigne).
  const courses = [...new Set((Array.isArray(corps.courses) ? corps.courses : []).slice(0, MAX_COURSES)
    .map((c) => texte(c, 60)).filter(Boolean))];

  // Sans clé de suite (ancienne version de l'app) : la lecture se rend seulement dans la réponse, comme avant.
  const suite = cleSuite(corps.suite);
  if (!suite) { const f = await lire(image, type as typeof TYPES[number], courses, depart); return repondre(f.corps, f.statut, origine); }

  // Avec une clé : la lecture est notée « en cours », finit même si le téléphone s'en va, et son résultat est gardé une heure.
  const noter = async (resultat: Fin | null) => {
    const { error } = await base().rpc("garder_lecture", { p_qui: g.qui, p_cle: suite, p_resultat: resultat });
    if (error) console.error("[lire-ticket] garder_lecture", error.message);
  };
  await noter(null);
  const travail = lire(image, type as typeof TYPES[number], courses, depart).then(async (f) => { await noter(f); return f; });
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(travail);
  const f = await travail;
  return repondre(f.corps, f.statut, origine);
});

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
interface Fin { statut: number; corps: unknown }
const base = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// La clé de suite : tirée au sort par le téléphone, des lettres et des chiffres seulement.
const cleSuite = (x: unknown) => (typeof x === "string" && /^[A-Za-z0-9_-]{8,40}$/.test(x) ? x : "");

// La lecture par l'IA. Ne lève jamais : rend toujours le statut et le corps à renvoyer (ou à garder pour plus tard).
async function lire(image: string, type: typeof TYPES[number], courses: string[], depart: number): Promise<Fin> {
  const client = new Anthropic();
  const debut = Date.now();
  // Le délai couvre tout (les réessais du SDK et l'arrivée de la réponse), et le temps pris par l'envoi de la photo en est retiré.
  const limite = AbortSignal.timeout(Math.max(5_000, Math.min(DELAI_LECTURE, DELAI_TOTAL - (debut - depart))));
  try {
    const reponse = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 12000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: type, data: image } },
          { type: "text", text: CONSIGNE(courses) },
        ],
      }],
    }, { signal: limite });
    journalCout("lire-ticket", reponse.model, reponse.usage);
    const fin = arret(reponse.stop_reason);
    if (fin) return { statut: fin === "refus" ? 422 : 502, corps: { erreur: fin } };
    const brut = reponse.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return { statut: 200, corps: nettoyer(JSON.parse(brut), courses) };
  } catch (e) {
    // Une ligne dans les journaux pour savoir pourquoi (jamais le contenu de la photo).
    console.warn("[lire-ticket]", e instanceof Anthropic.APIError ? `${e.status ?? "sans réponse"} ${e.name}` : e instanceof Error ? e.name : "erreur", `${Date.now() - debut} ms`, `photo ${image.length} car.`);
    const erreur = limite.aborted || e instanceof Anthropic.APIConnectionTimeoutError ? "long"
      : e instanceof Anthropic.AuthenticationError ? "cle" : e instanceof Anthropic.RateLimitError ? "occupe"
      : e instanceof Anthropic.BadRequestError ? "image" : e instanceof SyntaxError ? "lecture" : "service";
    return { statut: { long: 504, cle: 503, occupe: 429, image: 400, lecture: 502, service: 502 }[erreur], corps: { erreur } };
  }
}
