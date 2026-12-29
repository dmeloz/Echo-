// La pile de l'accueil (components/Pile) : quelle carte passe devant toute seule, comme la pile intelligente de l'iPhone.
// L'urgent d'abord, dans l'ordre des cartes ; sinon l'heure : la Cuisine en fin de journée, la Maison le week-end au matin, l'Agenda le reste du temps.
export function carteUtile(cartes: Array<{ id: string; urgente: boolean }>, now: Date): string | undefined {
  const urgente = cartes.find((c) => c.urgente);
  if (urgente) return urgente.id;
  const h = now.getHours(), weekend = [0, 6].includes(now.getDay());
  const voulue = h >= 16 && h < 20 ? "cuisine" : weekend && h >= 8 && h < 12 ? "maison" : "planning";
  return (cartes.find((c) => c.id === voulue) ?? cartes[0])?.id;
}
