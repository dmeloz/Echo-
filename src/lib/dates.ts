export const z = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const auJour = (decalage = 0, base = new Date()) => {
  const d = new Date(base);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + decalage);
  return iso(d);
};
export const plusJours = (jour: string, n: number) => {
  const d = new Date(jour + "T12:00:00");
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const plusMois = (jour: string, n: number) => {
  const [a, m, j] = jour.split("-").map(Number);
  const dernier = new Date(a, m - 1 + n + 1, 0).getDate(); // dernier jour du mois d'arrivée
  return iso(new Date(a, m - 1 + n, Math.min(j, dernier), 12));
};
export const minutes = (h: string) => {
  const [a, b] = h.split(":").map(Number);
  return a * 60 + b;
};
export const heureFr = (h: string) => h.replace(":", " h ").replace(" h 00", " h");
export function libelleJour(jour: string, now = new Date()) {
  if (jour === auJour(0, now)) return "Aujourd'hui";
  if (jour === auJour(1, now)) return "Demain";
  if (jour === auJour(-1, now)) return "Hier";
  const txt = new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short" });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}
export const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// « à l'instant », « il y a 5 min », « il y a 2 h », « hier à 18 h 05 », « le 3 déc. à 9 h 10 ».
export function depuis(t: number, now: Date): string {
  const min = Math.floor((now.getTime() - t) / 60_000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 6 * 60) return `il y a ${Math.floor(min / 60)} h`;
  const d = new Date(t), heure = d.toLocaleTimeString("fr-FR", { hour: "numeric", minute: "2-digit" }).replace(":", " h ");
  const jour = (x: Date) => x.toDateString();
  if (jour(d) === jour(now)) return `aujourd'hui à ${heure}`;
  if (jour(d) === jour(new Date(now.getTime() - 86400_000))) return `hier à ${heure}`;
  return `le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} à ${heure}`;
}
// Les jours proposés d'un toucher, les mêmes que dans Rappels sur l'iPhone. Un samedi, « Ce week-end » est le lendemain (un dimanche, le samedi suivant) ;
// « Semaine prochaine » est toujours le lundi. Un jour déjà proposé plus haut ne revient pas.
export function joursProposes(now = new Date()): Array<{ nom: string; jour: string }> {
  const j = now.getDay();
  const l = [
    { nom: "Aujourd'hui", jour: auJour(0, now) },
    { nom: "Demain", jour: auJour(1, now) },
    { nom: "Ce week-end", jour: auJour(j === 6 ? 1 : 6 - j, now) },
    { nom: "Semaine prochaine", jour: auJour((8 - j) % 7 || 7, now) },
  ];
  return l.filter((x, i) => l.findIndex((y) => y.jour === x.jour) === i);
}
