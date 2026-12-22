// Envoie les rappels d'Echo : à l'heure d'une tâche, le résumé du matin, le matin les papiers qui arrivent à échéance,
// une fois par semaine « On prévoit les repas ? » (le jour choisi sur le téléphone), et le point du soir.
// Appelée chaque minute par la base (pg_cron), avec le secret echo_cron. Sans ce secret, elle n'accepte qu'une chose :
// une notification test, demandée par un membre connecté pour son propre téléphone (une par minute au plus).
// Les secrets (echo_cron et les clés d'envoi) sont fabriqués et gardés par le serveur, dans le coffre de la base :
// jamais dans l'app ni dans le dépôt.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import webpush from "npm:web-push@3.6.7";
import { aEnvoyer, AVANT_CONTRAT, JOURS_PERIME, messagePush, repasDu, SITE, type Abonne, type HorairesLus, type PapierLu, type RepasLu, type StockLu, type TacheLue } from "./quoi.ts";

interface Ligne { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; fuseau: string; a_l_heure: boolean; matin: string | null; repas?: number | null; soir?: string | null; vu?: string | null }

Deno.serve(async (req) => {
  const base = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // Les secrets sont dans le coffre de la base (vault) : echo_cron, vapid_publique, vapid_privee.
  const { data: coffre } = await base.rpc("secrets_rappels");
  const secrets = Object.fromEntries(((coffre ?? []) as Array<{ nom: string; valeur: string }>).map((x) => [x.nom, x.valeur]));
  if (!req.headers.has("x-echo-cron") && req.headers.has("authorization") && secrets.vapid_publique && secrets.vapid_privee) {
    webpush.setVapidDetails(SITE, secrets.vapid_publique, secrets.vapid_privee);
    return envoyerTest(req, base);
  }
  if (!secrets.echo_cron || req.headers.get("x-echo-cron") !== secrets.echo_cron) return new Response("non", { status: 401 });
  // Premier passage : le serveur fabrique lui-même ses clés d'envoi et les range dans le coffre.
  if (!secrets.vapid_publique || !secrets.vapid_privee) {
    const k = webpush.generateVAPIDKeys();
    const { error: e } = await base.rpc("poser_cles_rappels", { p_publique: k.publicKey, p_privee: k.privateKey });
    return Response.json(e ? { erreur: e.message } : { cles: "créées" }, { status: e ? 500 : 200 });
  }
  webpush.setVapidDetails(SITE, secrets.vapid_publique, secrets.vapid_privee);
  const now = new Date();

  // Les colonnes « repas », « soir » et « vu » arrivent avec des migrations : tant qu'elles ne sont pas là, les autres rappels partent quand même.
  const champs = "id, user_id, endpoint, p256dh, auth, fuseau, a_l_heure, matin";
  const lire = async (c: string) => { const { data, error } = await base.from("abonnements").select(c); return { abonnes: data as unknown as Ligne[] | null, error }; };
  let { abonnes, error } = await lire(`${champs}, repas, soir, vu`);
  if (error?.code === "42703") ({ abonnes, error } = await lire(`${champs}, repas, soir`)); // colonne absente, et seulement ça
  if (error?.code === "42703") ({ abonnes, error } = await lire(`${champs}, repas`));
  if (error?.code === "42703") ({ abonnes, error } = await lire(champs));
  if (error) return Response.json({ erreur: error.message }, { status: 500 });
  if (!abonnes?.length) return Response.json({ envoyes: 0 });

  const { data: membres } = await base.from("membres").select("user_id, foyer_id, place, prenom").in("user_id", [...new Set(abonnes.map((a) => a.user_id))]);
  const parUser = new Map((membres ?? []).map((m) => [m.user_id, m]));
  const foyers = [...new Set((membres ?? []).map((m) => m.foyer_id))];
  // Seulement les tâches pas faites, jusqu'à demain (tous fuseaux), lues par pages : pas de limite à 1000 lignes.
  const demain = new Date(now.getTime() + 2 * 86400_000).toISOString().slice(0, 10);
  const elements: Array<{ foyer_id: string; data: unknown }> = [];
  for (let de = 0; ; de += 1000) {
    const { data: page, error: e } = await base.from("elements").select("foyer_id, data")
      .eq("genre", "tache").eq("supprime", false).in("foyer_id", foyers)
      .is("data->>fait", null).lte("data->>jour", demain)
      .order("foyer_id").order("cle").range(de, de + 999);
    if (e) return Response.json({ erreur: e.message }, { status: 500 });
    elements.push(...(page ?? []));
    if (!page || page.length < 1000) break;
  }
  const taches = new Map<string, TacheLue[]>();
  for (const e of elements) {
    const d = e.data as TacheLue | null;
    if (!d || typeof d.titre !== "string" || typeof d.jour !== "string") continue;
    taches.set(e.foyer_id, [...(taches.get(e.foyer_id) ?? []), d]);
  }

  // Les papiers du foyer encore à régler, dont l'échéance tombe dans les six semaines (contrats six semaines avant ; les autres
  // 7 jours avant, la veille, le jour même).
  const limite = new Date(now.getTime() + (AVANT_CONTRAT + 2) * 86400_000).toISOString().slice(0, 10), depuis = new Date(now.getTime() - 2 * 86400_000).toISOString().slice(0, 10);
  // Lus par pages, comme les tâches. Une erreur ici n'empêche pas les rappels des tâches.
  const lusPapiers: Array<{ foyer_id: string; data: unknown }> = [];
  for (let de = 0; ; de += 1000) {
    const { data: page, error: e } = await base.from("elements").select("foyer_id, data")
      .eq("genre", "papier").eq("supprime", false).in("foyer_id", foyers)
      .is("data->>fait", null).gte("data->>echeance", depuis).lte("data->>echeance", limite)
      .order("foyer_id").order("cle").range(de, de + 999);
    if (e) { console.warn("[rappels] papiers", e.message); break; }
    lusPapiers.push(...(page ?? []));
    if (!page || page.length < 1000) break;
  }
  const papiers = new Map<string, PapierLu[]>();
  for (const e of lusPapiers) {
    const d = e.data as PapierLu | null;
    if (d && typeof d.id === "string") papiers.set(e.foyer_id, [...(papiers.get(e.foyer_id) ?? []), d]);
  }

  // Les repas prévus des jours qui viennent, lus seulement quand c'est l'heure du rappel des repas pour quelqu'un.
  // Une erreur ici n'empêche pas les autres rappels (et le rappel des repas part quand même).
  const repas = new Map<string, RepasLu[]>();
  // Seulement les foyers dont le rappel tombe maintenant, lus par pages comme les tâches.
  const foyersRepas = [...new Set(abonnes.filter((l) => repasDu({ id: l.id, place: "moi", fuseau: l.fuseau, aLHeure: false, matin: null, repas: l.repas }, now))
    .map((l) => parUser.get(l.user_id)?.foyer_id).filter((f): f is string => !!f))];
  if (foyersRepas.length) {
    const depuisR = new Date(now.getTime() - 86400_000).toISOString().slice(0, 10), jusquA = new Date(now.getTime() + 9 * 86400_000).toISOString().slice(0, 10);
    for (let de = 0; ; de += 1000) {
      const { data: page, error: e } = await base.from("elements").select("foyer_id, data")
        .eq("genre", "repas").eq("supprime", false).in("foyer_id", foyersRepas).gte("data->>jour", depuisR).lte("data->>jour", jusquA)
        .order("foyer_id").order("cle").range(de, de + 999);
      if (e) { console.warn("[rappels] repas", e.message); break; }
      for (const x of page ?? []) {
        const d = x.data as RepasLu | null;
        if (d && typeof d.jour === "string") repas.set(x.foyer_id, [...(repas.get(x.foyer_id) ?? []), d]);
      }
      if (!page || page.length < 1000) break;
    }
  }
  // Ce qui périme bientôt dans le stock de ces foyers (V2, CU4) : le rappel des repas le dit. Une erreur ici ne bloque rien.
  const stock = new Map<string, StockLu[]>();
  if (foyersRepas.length) {
    const depuisS = new Date(now.getTime() - 86400_000).toISOString().slice(0, 10), jusquA = new Date(now.getTime() + (JOURS_PERIME + 1) * 86400_000).toISOString().slice(0, 10);
    const { data: page, error: e } = await base.from("elements").select("foyer_id, data")
      .eq("genre", "stock").eq("supprime", false).in("foyer_id", foyersRepas).gte("data->>avant", depuisS).lte("data->>avant", jusquA)
      .order("foyer_id").order("cle").range(0, 499);
    if (e) console.warn("[rappels] stock", e.message);
    for (const x of page ?? []) {
      const d = x.data as StockLu | null;
      if (d && typeof d.nom === "string") stock.set(x.foyer_id, [...(stock.get(x.foyer_id) ?? []), { nom: d.nom, avant: d.avant, lieu: d.lieu, reste: d.reste, repas: d.repas }]);
    }
  }

  // Mes horaires d'hier à demain (tous fuseaux), lus par pages, et qui a des horaires fixes (Sarah, comme lib/fixes.ts) :
  // le travail déjà écrit dans iCloud n'est pas compté deux fois. Une erreur ici n'empêche pas les rappels.
  const hier = new Date(now.getTime() - 86400_000).toISOString().slice(0, 10);
  const horaires = new Map<string, HorairesLus>();
  const horairesDe = (f: string) => { let h = horaires.get(f); if (!h) { h = { poses: [], fixes: [] }; horaires.set(f, h); } return h; };
  for (const m of membres ?? []) if (typeof m.prenom === "string" && m.prenom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() === "sarah") horairesDe(m.foyer_id).fixes!.push(m.place);
  for (let de = 0; ; de += 1000) {
    const { data: page, error: e } = await base.from("elements").select("foyer_id, data")
      .eq("genre", "horaire").eq("supprime", false).in("foyer_id", foyers)
      .gte("data->>jour", hier).lte("data->>jour", demain)
      .order("foyer_id").order("cle").range(de, de + 999);
    if (e) { console.warn("[rappels] horaires", e.message); break; }
    for (const x of page ?? []) {
      const d = x.data as { qui?: unknown; jour?: unknown; code?: unknown } | null;
      if (d && typeof d.qui === "string" && typeof d.jour === "string") horairesDe(x.foyer_id).poses.push({ qui: d.qui, jour: d.jour, code: typeof d.code === "string" ? d.code : "" });
    }
    if (!page || page.length < 1000) break;
  }

  let envoyes = 0;
  for (const l of abonnes) {
    const m = parUser.get(l.user_id);
    if (!m) continue;
    const a: Abonne = { id: l.id, place: m.place, fuseau: l.fuseau, aLHeure: l.a_l_heure, matin: l.matin, repas: l.repas, soir: l.soir ?? null, vu: l.vu ?? null };
    const envois = aEnvoyer(a, taches.get(m.foyer_id) ?? [], now, papiers.get(m.foyer_id) ?? [], repas.get(m.foyer_id) ?? [], horaires.get(m.foyer_id), stock.get(m.foyer_id) ?? []);
    if (!envois.length) continue;
    // Une clé déjà notée = déjà envoyé : seules les nouvelles reviennent.
    const { data: nouvelles } = await base.from("rappels_envoyes").upsert(envois.map((e) => ({ cle: e.cle })), { onConflict: "cle", ignoreDuplicates: true }).select("cle");
    const aFaire = new Set((nouvelles ?? []).map((n) => n.cle));
    for (const e of envois.filter((x) => aFaire.has(x.cle))) {
      try {
        await webpush.sendNotification({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } }, messagePush(e), { TTL: 3600, urgency: "high" });
        envoyes++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        // Le téléphone a retiré son autorisation : on oublie cet abonnement.
        if (code === 404 || code === 410) await base.from("abonnements").delete().eq("id", l.id);
        else {
          console.warn("[rappels]", code, (err as Error).message);
          // Le service d'envoi était en panne (5xx) : rien n'est parti, on oublie la clé et le passage suivant réessaie.
          // Pour le reste (pas de réponse, refus), on ne réessaie pas : le rappel a pu partir, ou ne partira jamais.
          if (code && code >= 500) await base.from("rappels_envoyes").delete().eq("cle", e.cle);
        }
      }
    }
  }
  // Ménage : les clés de plus de 3 jours ne servent plus.
  await base.from("rappels_envoyes").delete().lt("quand", new Date(now.getTime() - 3 * 86400_000).toISOString());
  return Response.json({ envoyes });
});

// La notification test de Réglages → Notifications : seulement vers un abonnement de la personne connectée, une par minute.
// Réponses : { ok } ; { erreur: "pas_inscrit" } (le serveur ne connaît pas ce téléphone : il se réinscrit) ;
// { erreur: "coupe" } (le service d'Apple dit que l'abonnement n'existe plus) ; { erreur: "attends" } ; { erreur: "envoi" }.
type Base = SupabaseClient;
async function envoyerTest(req: Request, base: Base): Promise<Response> {
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: qui } = await base.auth.getUser(jeton);
  if (!qui.user) return Response.json({ erreur: "connexion" }, { status: 401 });
  let corps: { endpoint?: unknown } = {};
  try { corps = await req.json(); } catch { /* corps vide */ }
  if (typeof corps.endpoint !== "string" || corps.endpoint.length > 1000) return Response.json({ erreur: "pas_inscrit" }, { status: 400 });
  const { data: l } = await base.from("abonnements").select("id, endpoint, p256dh, auth").eq("endpoint", corps.endpoint).eq("user_id", qui.user.id).maybeSingle();
  if (!l) return Response.json({ erreur: "pas_inscrit" }, { status: 404 });
  const minute = new Date().toISOString().slice(0, 16);
  const { data: nouvelle } = await base.from("rappels_envoyes").upsert({ cle: `test:${l.id}:${minute}` }, { onConflict: "cle", ignoreDuplicates: true }).select("cle");
  if (!nouvelle?.length) return Response.json({ erreur: "attends" }, { status: 429 });
  try {
    await webpush.sendNotification({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } },
      messagePush({ titre: "Notification test", texte: "Si tu lis ceci, les rappels d'Echo arrivent bien sur ce téléphone.", tag: "test" }), { TTL: 600, urgency: "high" });
    return Response.json({ ok: true });
  } catch (err) {
    const code = (err as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) { await base.from("abonnements").delete().eq("id", l.id); return Response.json({ erreur: "coupe" }, { status: 410 }); }
    console.warn("[rappels] test", code, (err as Error).message);
    return Response.json({ erreur: "envoi" }, { status: 502 });
  }
}
