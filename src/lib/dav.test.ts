import { afterEach, describe, expect, it, vi } from "vitest";
import { chezApple, dav } from "../../supabase/functions/icloud/dav";

const AUTH = "Basic secret";
// Répond dans l'ordre, et garde chaque adresse appelée avec la connexion envoyée.
function reseau(...reponses: Response[]) {
  const appels: Array<{ url: string; auth: string }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, o: RequestInit) => {
    appels.push({ url, auth: (o.headers as Record<string, string>).Authorization });
    return reponses.shift()!;
  }));
  return appels;
}
const vers = (location: string) => new Response(null, { status: 302, headers: { location } });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("la connexion Apple ne part que vers iCloud", () => {
  it("reconnaît les adresses d'iCloud, en https, et refuse les autres", () => {
    expect(["https://caldav.icloud.com/", "https://p42-caldav.icloud.com/1/calendars/"].every(chezApple)).toBe(true);
    for (const a of ["http://caldav.icloud.com/", "https://icloud.com.exemple.ch/", "https://faux-icloud.com/", "https://caldav.icloud.com@exemple.ch/", "https://caldav.icloud.com:8443/", "n'importe quoi", ""])
      expect(chezApple(a), a).toBe(false);
  });
  it("suit une redirection d'iCloud vers iCloud, avec la connexion", async () => {
    const appels = reseau(vers("https://p42-caldav.icloud.com/1/"), vers("/2/"), new Response("ok", { status: 207 }));
    expect((await dav("PROPFIND", "https://caldav.icloud.com/", AUTH, "<x/>")).status).toBe(207);
    expect(appels.map((a) => a.url)).toEqual(["https://caldav.icloud.com/", "https://p42-caldav.icloud.com/1/", "https://p42-caldav.icloud.com/2/"]);
    expect(appels.every((a) => a.auth === AUTH)).toBe(true);
  });
  it("une redirection vers un autre serveur, ou sans https, n'est pas suivie", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const ailleurs of ["https://exemple.ch/vol", "http://caldav.icloud.com/"]) {
      const appels = reseau(vers(ailleurs), new Response("ok"));
      await expect(dav("PROPFIND", "https://caldav.icloud.com/", AUTH)).rejects.toMatchObject({ code: "apple", statut: 502 });
      expect(appels).toHaveLength(1);
    }
  });
  it("une adresse d'ailleurs lue dans une réponse n'est jamais appelée", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const appels = reseau(new Response("ok"));
    await expect(dav("REPORT", "https://exemple.ch/calendrier/", AUTH)).rejects.toMatchObject({ code: "apple" });
    expect(appels).toHaveLength(0);
  });
});
