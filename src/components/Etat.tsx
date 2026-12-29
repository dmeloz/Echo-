import { CircleAlert, CircleCheck, CircleDashed, CircleDot } from "pulsoicon-react";
import { MOTS_ETAT, type Etat } from "../lib/etat";

const ICONES = { va: CircleCheck, bientot: CircleDashed, moment: CircleDot, depasse: CircleAlert } as const;

// La pastille d'état (V2, LI1) : une forme et un mot, sur une couleur douce. Le mot peut être précisé quand le contexte le demande.
export function PastilleEtat({ e, mot }: { e: Etat; mot?: string }) {
  const Icone = ICONES[e];
  return <span className={`etat e-${e}`}><Icone size={14} strokeWidth={2.2} animated={false} aria-hidden="true" />{mot ?? MOTS_ETAT[e]}</span>;
}
