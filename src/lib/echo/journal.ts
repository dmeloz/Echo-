// Le journal d'Echo : une ligne par action faite par Echo (quand, à la demande de qui, quoi).
// Il part au foyer comme les autres données (genre « journal »), pour que chacun voie ce qu'Echo a fait.
// par : le prénom de la personne qui a demandé, au moment de la demande (pas une place : il ne bouge pas quand les places s'échangent).

export interface LigneJournal {
  id: string;
  quand: number;
  par: string;
  demande: string; // la phrase écrite à Echo
  action: string;  // ce qu'Echo a fait, en mots simples (« Ajouté : Dentiste, jeudi 15 h »)
  outil: string;
  annule?: number; // quand la personne l'a annulé
  seul?: true;     // Echo l'a fait sans demander (« Petites choses sans demander »)
  source?: "photo" | "voix"; // à partir de quoi, quand ce n'est pas une phrase tapée (V2, AS3)
}

const txt = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "");
const nb = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);

export function nettoyerJournal(x: unknown): LigneJournal | null {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const id = txt(o.id, 80), quand = nb(o.quand), action = txt(o.action, 200);
  if (!id || quand === null || !action) return null;
  const annule = nb(o.annule);
  return { id, quand, par: txt(o.par, 40), demande: txt(o.demande, 1000), action, outil: txt(o.outil, 40), ...(annule ? { annule } : {}), ...(o.seul === true ? { seul: true as const } : {}), ...(o.source === "photo" || o.source === "voix" ? { source: o.source } : {}) };
}

// Ce qu'Echo a fait depuis hier matin, pour le résumé du matin : les plus récentes d'abord, sans ce qui a été annulé.
// Chacun des deux le lit chez soi, à l'ouverture du résumé : rien n'est envoyé (Dany ne veut pas de notification pour ça).
export function faitDepuisHier(lignes: LigneJournal[], now = new Date(), max = 3): { lignes: string[]; reste: number } {
  const hier = new Date(now); hier.setDate(hier.getDate() - 1); hier.setHours(0, 0, 0, 0);
  const faites = lignes.filter((l) => !l.annule && l.quand >= hier.getTime() && l.quand <= now.getTime()).sort((a, b) => b.quand - a.quand);
  return {
    lignes: faites.slice(0, max).map((l) => l.action), // sans dire qui l'a demandé (Dany, 28/12/2026)
    reste: Math.max(0, faites.length - max),
  };
}

// Le journal garde 90 jours : au démarrage, les lignes plus vieilles s'en vont (et partent aussi du foyer).
export const DUREE_JOURNAL = 90 * 86400_000;
