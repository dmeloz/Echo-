import { useEffect, useState } from "react";
import type { ContexteModule } from "../contrat";
import { auJour } from "../../lib/dates";
import { aHorairesFixes } from "../../lib/fixes";
import { moisDe } from "../../lib/horaires";
import { VueHoraires } from "../planning/Horaires";
import { CarteVacances, HorairesFixes } from "../planning/Vacances";
import { FeuilleMois } from "./Feuille";

// Mes horaires, sous-page de l'Agenda (bouton en haut de l'Agenda). Deux écrans :
// la feuille du mois, figée, pour regarder (et corriger un jour en cas d'imprévu) ; et la saisie d'un mois entier, à part.
// L'Agenda, l'accueil et le résumé du matin lisent les mêmes horaires.
// retour : l'Agenda y lit « un pas en arrière » ; pendant la saisie, ce pas revient à la feuille (et pas à l'Agenda).
export function PageHoraires({ noms, proprio, now, retour: retourRef }: ContexteModule & { retour?: { current: (() => boolean) | null } }) {
  const [mois, setMois] = useState(() => moisDe(auJour(0, now))); // le mois regardé : gardé ici, pour y revenir après la saisie
  const [saisie, setSaisie] = useState(false);
  useEffect(() => {
    if (!retourRef) return;
    retourRef.current = () => { if (!saisie) return false; setSaisie(false); return true; };
    return () => { retourRef.current = null; };
  }, [retourRef, saisie]);
  if (aHorairesFixes(noms, proprio)) return <><HorairesFixes /><CarteVacances noms={noms} now={now} /></>;
  if (saisie) return <VueHoraires proprio={proprio} now={now} moisDepart={mois} onFini={(m) => { setMois(m); setSaisie(false); }} />;
  return (
    <>
      <FeuilleMois proprio={proprio} now={now} mois={mois} onMois={setMois} onEntrer={() => setSaisie(true)} />
      <CarteVacances noms={noms} now={now} />
    </>
  );
}
