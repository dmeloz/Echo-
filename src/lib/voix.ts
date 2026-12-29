// La dictée : le navigateur écoute et écrit la phrase dans la barre (rien n'est envoyé par Echo).
// Sur un téléphone qui ne sait pas faire, on le dit et le micro du clavier reste possible.

interface Reconnaissance {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type Fabrique = new () => Reconnaissance;

const fabrique = (): Fabrique | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: Fabrique; webkitSpeechRecognition?: Fabrique };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const voixPossible = () => !!fabrique();

const ERREURS: Record<string, string> = {
  "not-allowed": "Echo n'a pas le droit d'utiliser le micro. Autorise-le dans les réglages du téléphone, ou touche le micro du clavier.",
  "service-not-allowed": "La dictée n'est pas permise ici. Touche le micro du clavier pour parler.",
  "no-speech": "Je n'ai rien entendu. Maintiens l'étoile et parle juste après la petite vibration.",
  "audio-capture": "Pas de micro trouvé. Touche le micro du clavier pour parler.",
  network: "La dictée a besoin d'internet. Écris ta phrase, ou réessaie plus tard.",
};

// Ce que l'appelant garde en main pendant l'écoute.
export interface Ecoute {
  arreter: () => void; // « Fini » : le texte entendu reste
  annuler: () => void; // glisser vers la gauche : rien n'est gardé
  bloquer: () => void; // glisser vers le haut : l'écoute continue après les pauses, jusqu'à « Fini » (V2, EC8)
}

// Lance l'écoute. onFin est toujours appelé une fois, à la fin. onSon dit quand le téléphone entend quelqu'un parler.
export function ecouterVoix({ onTexte, onFin, onErreur, onSon }: { onTexte: (t: string) => void; onFin: () => void; onErreur: (message: string) => void; onSon?: (entend: boolean) => void }): Ecoute {
  const F = fabrique();
  const rien = { arreter: () => {}, annuler: () => {}, bloquer: () => {} };
  if (!F) { onErreur("La dictée n'est pas possible sur ce téléphone. Touche le micro du clavier pour parler."); onFin(); return rien; }
  let fini = false, bloque = false, arrete = false, annule = false, deja = "", dernier = "";
  let r: Reconnaissance | null = null;
  const finir = () => { if (!fini) { fini = true; onSon?.(false); onFin(); } };
  const lancer = (reprise: boolean) => {
    const x = new F();
    x.lang = "fr-FR"; x.interimResults = true; x.continuous = bloque;
    x.onresult = (e) => { if (annule) return; dernier = [deja, Array.from(e.results, (y) => y[0]?.transcript ?? "").join(" ").trim()].filter(Boolean).join(" "); onTexte(dernier); };
    x.onerror = (e) => {
      if (e.error === "aborted" || (reprise && e.error === "no-speech")) return;
      // Bloquée, l'écoute repart après une pause : si l'iPhone refuse, ce qui a été dit reste dans la barre.
      onErreur(reprise ? "La dictée s'est arrêtée. Ce que tu as dit est dans la barre : maintiens l'étoile pour continuer." : ERREURS[e.error] ?? "La dictée s'est arrêtée. Réessaie, ou écris ta phrase.");
      arrete = true;
    };
    x.onspeechstart = () => onSon?.(true);
    x.onspeechend = () => onSon?.(false);
    x.onend = () => { if (bloque && !arrete && !fini) { deja = dernier; lancer(true); } else finir(); };
    r = x;
    try { x.start(); } catch { onErreur(reprise ? "La dictée s'est arrêtée. Ce que tu as dit est dans la barre." : "La dictée n'a pas pu démarrer. Réessaie, ou écris ta phrase."); finir(); }
  };
  lancer(false);
  return {
    arreter: () => { arrete = true; try { r?.stop(); } catch { finir(); } },
    annuler: () => { arrete = annule = true; onTexte(""); try { r?.abort(); } catch { finir(); } },
    bloquer: () => { bloque = true; },
  };
}
