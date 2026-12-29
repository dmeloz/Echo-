// La ponctuation française, posée par le code (V2, LI3) : une espace insécable avant « : », « % » et « CHF »,
// dans « 18 h 30 », et à l'intérieur des « … ». Plus aucune ligne ne commence par un deux-points ou par « CHF ».
// Les textes du code gardent des espaces simples (lisibles, et les essais les comparent tels quels) :
// c'est le texte affiché qui est corrigé, au moment où il arrive à l'écran.
const INSECABLE = " ";

export function typo(texte: string): string {
  return texte
    .replace(/ +(?=:(\s|$))/g, INSECABLE)            // « Courses : lait »
    .replace(/(\d) +(?=%)/g, `$1${INSECABLE}`)        // « 30 % »
    .replace(/(\d) +(?=CHF\b)/g, `$1${INSECABLE}`)    // « 42.50 CHF »
    .replace(/\bCHF +(?=\d)/g, `CHF${INSECABLE}`)     // « CHF 42.50 »
    .replace(/(\d) +(?=h\b)/g, `$1${INSECABLE}`)      // « 18 h »
    .replace(/(\d\u00a0h) +(?=\d)/g, `$1${INSECABLE}`) // « 18 h 30 »
    .replace(/« +/g, `«${INSECABLE}`)
    .replace(/ +»/g, `${INSECABLE}»`);
}

// Ni ce qu'on tape, ni le code : seulement le texte à lire.
const IGNORES = new Set(["INPUT", "TEXTAREA", "SCRIPT", "STYLE", "CODE", "PRE"]);
const aIgnorer = (n: Node) => {
  const p = n.parentElement;
  return !p || IGNORES.has(p.tagName) || p.isContentEditable;
};

function corriger(n: Node) {
  if (n.nodeType === Node.TEXT_NODE) {
    const avant = n.nodeValue ?? "";
    if (avant.length < 2 || aIgnorer(n)) return;
    const apres = typo(avant);
    if (apres !== avant) n.nodeValue = apres; // une seule fois : le texte corrigé ne change plus
    return;
  }
  if (n.nodeType !== Node.ELEMENT_NODE || IGNORES.has((n as Element).tagName)) return;
  const parcours = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
  for (let t = parcours.nextNode(); t; t = parcours.nextNode()) corriger(t);
}

// Au démarrage (main.tsx) : tout ce qui s'affiche ensuite passe par typo(). Seuls les textes qui changent sont relus.
export function suivreTypo(racine: Node = document.body) {
  corriger(racine);
  new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === "characterData") corriger(c.target);
      else c.addedNodes.forEach(corriger);
    }
  }).observe(racine, { childList: true, characterData: true, subtree: true });
}
