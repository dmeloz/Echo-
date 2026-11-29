import { useEffect, useState } from "react";
import type { ContexteModule } from "../contrat";
import { aHorairesFixes } from "../../lib/fixes";
import { VueHoraires } from "../planning/Horaires";
import { CarteVacances, HorairesFixes } from "../planning/Vacances";
import { FeuilleMois } from "./Feuille";

// Mes horaires, sous-page de l'Agenda (bouton en haut de l'Agenda). Deux écrans :
// la feuille du mois, figée, pour regarder (et corriger un jour en cas d'imprévu) ; et la saisie d'un mois entier, à part.
// L'Agenda, l'accueil et le résumé du matin lisent les mêmes horaires.
// retour : l'Agenda y lit « un pas en arrière » ; pendant la saisie, ce pas revient à la feuille (et pas à l'Agenda).
export function PageHoraires({ noms, proprio, now, retour: retourRef }: ContexteModule & { retour?: { current: (() => boolean) | null } }) {
  const [saisie, setSaisie] = useState<string | null>(null); // le mois en cours de saisie
  useEffect(() => {
    if (!retourRef) return;
    retourRef.current = () => { if (!saisie) return false; setSaisie(null); return true; };
    return () => { retourRef.current = null; };
  }, [retourRef, saisie]);
  if (aHorairesFixes(noms, proprio)) return <><HorairesFixes /><CarteVacances noms={noms} now={now} /></>;
  if (saisie) return <VueHoraires proprio={proprio} now={now} moisDepart={saisie} onFini={() => setSaisie(null)} />;
  return (
    <>
      <FeuilleMois proprio={proprio} now={now} onEntrer={setSaisie} />
      <CarteVacances noms={noms} now={now} />
    </>
  );
}
