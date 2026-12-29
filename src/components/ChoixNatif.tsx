// Une pastille qui ouvre le sélecteur du téléphone (la roue ou le calendrier de l'iPhone) : on lit une valeur en clair,
// jamais le champ brut du navigateur (« 12/29/2026 »). Le vrai champ est posé dessus, transparent : c'est lui qu'on touche.
export function ChoixNatif({ id, type, nom, valeur, texte, choisie, onChange }: { id: string; type: "date" | "time"; nom: string; valeur: string; texte: string; choisie: boolean; onChange: (v: string) => void }) {
  return (
    <span className="puce natif" data-choisie={choisie}>
      <span aria-hidden="true">{texte}</span>
      <input type={type} id={id} aria-label={nom} value={valeur} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}
