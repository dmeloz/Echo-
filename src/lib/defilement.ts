// Ce qui défile à l'écran : la page (.defile) ou, sur l'iPhone Duo ouvert en paysage, chacun de ses deux volets (src/duo.css).
// Remettre en haut, retenir une place et y revenir passent par ici, pour marcher dans les deux cas.
const defileurs = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(".defile, .defile .volet")];

export const enHaut = () => defileurs().forEach((e) => e.scrollTo(0, 0));
/** Où l'on en est, dans l'ordre de l'écran : la page, puis ses volets. */
export const placeActuelle = (): number[] => defileurs().map((e) => e.scrollTop);
export const revenirA = (place: number[]) => defileurs().forEach((e, i) => e.scrollTo(0, place[i] ?? 0));
