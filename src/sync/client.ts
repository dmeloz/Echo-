import type { SupabaseClient } from "@supabase/supabase-js";

// Le serveur d'Echo, chargé seulement quand on s'en sert (après le premier écran) : ouverture plus rapide.
// Toujours écrire `const supa = await serveur()` ; ne jamais importer « ./supabase » directement,
// sinon la bibliothèque revient dans le code de démarrage.
let promesse: Promise<SupabaseClient> | null = null;
// Si le chargement rate (pas de réseau, version changée entre-temps), on réessaiera au prochain appel.
// Dans la maquette (VITE_LABO), jamais de serveur : rien ne part au foyer ni à la vraie app.
export const serveur = (): Promise<SupabaseClient> =>
  import.meta.env.VITE_LABO ? Promise.reject(new Error("maquette : pas de serveur")) : (promesse ??= import("./supabase").then((m) => m.supa, (e) => { promesse = null; throw e; }));

// Les en-têtes pour les fonctions d'IA (echo, lire-horaires) : la session du foyer si le téléphone est relié,
// et le code Echo s'il a été écrit. Le serveur accepte l'un ou l'autre.
export async function entetesIA(code: string): Promise<Record<string, string>> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (code) h["x-echo-code"] = code;
  try {
    const { data } = await (await serveur()).auth.getSession();
    if (data.session) h.authorization = `Bearer ${data.session.access_token}`;
  } catch { /* pas de session : le code suffira */ }
  return h;
}
