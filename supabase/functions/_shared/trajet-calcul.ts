// L'heure de départ, sans réseau : les adresses des services, la lecture de leurs réponses et le calcul.
// Lu par la fonction serveur « trajet » et par les tests de l'app (aucun import ici).
//
// Moto : le temps de route en voiture (OSRM, sinon Valhalla en secours ; gratuits, sans trafic en direct) + 10 % + une marge fixe (casque, parking).
// Transports (s'il neige) : les horaires CFF (transport.opendata.ch), la dernière correspondance qui arrive à temps.
// Les adresses : Photon (OpenStreetMap), sinon la recherche de la Confédération (geo.admin.ch).

export type Mode = "moto" | "transports";
export const MARGE_MOTO = 10; // minutes : s'équiper, se garer, marcher jusqu'à la porte
export const MARGE_TRANSPORTS = 5; // minutes : arriver à l'arrêt

const SUISSE = "5.95,45.81,10.50,47.81"; // ouest, sud, est, nord
const urlPhoton = (q: string) => `https://photon.komoot.io/api/?${new URLSearchParams({ q, limit: "1", lang: "fr", bbox: SUISSE })}`;
const urlGeoAdmin = (q: string) =>
  `https://api3.geo.admin.ch/rest/services/api/SearchServer?${new URLSearchParams({ searchText: q, type: "locations", sr: "4326", limit: "1" })}`;
// Photon d'abord : il trouve aussi bien une adresse qu'un nom (« Hôtel de Ville, Lausanne »). geo.admin.ch en secours, seulement
// si Photon refuse ou se tait : bon pour une adresse avec le code postal ou une commune, mais il devine large pour un nom.
export const urlsLieu = (q: string) => [urlPhoton(q), urlGeoAdmin(q)];
export const urlRoute = (de: Point, a: Point) =>
  `https://router.project-osrm.org/route/v1/driving/${de.lon},${de.lat};${a.lon},${a.lat}?overview=false`;
export const urlRouteValhalla = (de: Point, a: Point) =>
  `https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(JSON.stringify({ locations: [de, a].map(({ lat, lon }) => ({ lat, lon })), costing: "auto", directions_type: "none" }))}`;
export const urlCorrespondances = (de: string, a: string, jour: string, heure: string) =>
  `https://transport.opendata.ch/v1/connections?${new URLSearchParams({ from: de, to: a, date: jour, time: heure, isArrivalTime: "1", limit: "4" })}`;

export interface Point { lat: number; lon: number }
// Une réponse de geo.admin.ch ({ results: [{ attrs: { lat, lon } }] }) ou de Photon ({ features: [{ geometry: { coordinates: [lon, lat] } }] }).
// deno-lint-ignore no-explicit-any
export function lireLieu(r: any): Point | null {
  const f = r?.features?.[0];
  const [lon, lat] = f ? [Number(f.geometry?.coordinates?.[0]), Number(f.geometry?.coordinates?.[1])] : [Number(r?.results?.[0]?.attrs?.lon), Number(r?.results?.[0]?.attrs?.lat)];
  // En Suisse ou tout près (la frontière) : un lieu ailleurs serait une erreur de nom.
  return Number.isFinite(lat) && Number.isFinite(lon) && lat > 45.5 && lat < 48.1 && lon > 5.6 && lon < 10.8 ? { lat, lon } : null;
}
// OSRM ({ code: "Ok", routes: [{ duration }] }) ou Valhalla ({ trip: { status: 0, summary: { time } } }), en secondes.
// deno-lint-ignore no-explicit-any
export function lireRoute(r: any): number | null {
  const s = r?.trip ? (r.trip.status === 0 ? Number(r.trip.summary?.time) : NaN) : r?.code === "Ok" ? Number(r?.routes?.[0]?.duration) : NaN;
  return Number.isFinite(s) && s > 0 ? s : null;
}

const versMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const versHeure = (m: number) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, "0")}:${String(((m % 60) + 60) % 60).padStart(2, "0")}`;

// Moto : l'heure de départ (arrondie aux 5 minutes d'avant) pour arriver à l'heure dite.
export function departMoto(arrivee: string, secondes: number) {
  const minutes = Math.ceil((secondes / 60) * 1.1) + MARGE_MOTO;
  const depart = Math.floor((versMin(arrivee) - minutes) / 5) * 5;
  return { depart: versHeure(depart), minutes };
}

// Transports : parmi les correspondances qui arrivent à l'heure, celle qui part le plus tard. Les heures du service sont locales
// (« 2026-11-28T07:34:00+0100 ») : on garde l'heure telle qu'écrite.
// deno-lint-ignore no-explicit-any
export function departTransports(r: any, jour: string, arrivee: string) {
  const heureDe = (iso: unknown) => (typeof iso === "string" && iso.slice(0, 10) === jour ? iso.slice(11, 16) : "");
  const bonnes = (Array.isArray(r?.connections) ? r.connections : [])
    .map((c: any) => ({ part: heureDe(c?.from?.departure), arrive: heureDe(c?.to?.arrival), ligne: c?.products?.[0] ?? "", gare: c?.from?.station?.name ?? "" }))
    .filter((c: { part: string; arrive: string }) => c.part && c.arrive && c.arrive <= arrivee)
    .sort((x: { part: string; arrive: string }, y: { part: string; arrive: string }) => y.part.localeCompare(x.part) || x.arrive.localeCompare(y.arrive));
  const c = bonnes[0];
  if (!c) return null;
  return { depart: versHeure(versMin(c.part) - MARGE_TRANSPORTS), minutes: versMin(arrivee) - versMin(c.part) + MARGE_TRANSPORTS, train: c.part, ligne: String(c.ligne), gare: String(c.gare) };
}
