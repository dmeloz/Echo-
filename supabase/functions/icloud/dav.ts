// Une requête CalDAV vers iCloud, avec la connexion Apple. À part d'index.ts pour être testée sans réseau (src/lib/dav.test.ts).
export class Erreur extends Error {
  code: string;
  statut: number;
  constructor(code: string, statut = 400) { super(code); this.code = code; this.statut = statut; }
}

// La connexion Apple (identifiant et mot de passe pour app) ne part que vers iCloud, en https.
export function chezApple(adresse: string): boolean {
  try { const u = new URL(adresse); return u.protocol === "https:" && u.hostname.endsWith(".icloud.com") && !u.port; } catch { return false; }
}

// Les redirections sont suivies à la main pour garder la connexion Apple (iCloud renvoie vers pNN-caldav.icloud.com).
// Chaque adresse est contrôlée avant l'envoi, y compris celles données par une redirection ou lues dans une réponse :
// ailleurs que chez Apple, rien ne part.
export async function dav(methode: string, url: string, auth: string, corps?: string, plus: Record<string, string> = {}): Promise<Response> {
  for (let i = 0; i < 4; i++) {
    if (!chezApple(url)) { console.warn("icloud: adresse hors d'iCloud refusée"); throw new Erreur("apple", 502); }
    const r = await fetch(url, {
      method: methode,
      redirect: "manual",
      headers: { Authorization: auth, ...(corps ? { "Content-Type": methode === "PUT" ? "text/calendar; charset=utf-8" : "application/xml; charset=utf-8" } : {}), ...plus },
      body: corps,
    });
    const vers = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && vers) { await r.body?.cancel(); url = new URL(vers, url).href; continue; }
    if (r.status === 401) { await r.body?.cancel(); throw new Erreur("apple_refuse", 502); }
    return r;
  }
  throw new Erreur("apple", 502);
}
