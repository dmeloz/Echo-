import { pendant } from "../data/miseAJour";

// Donner des fichiers : sur iPhone, la feuille de partage (Enregistrer dans Fichiers, AirDrop, Messages…) ;
// ailleurs, un téléchargement. À appeler juste après un toucher, sans rien attendre avant : l'iPhone n'ouvre la feuille que dans ce cas.
// Rend comment c'est parti, ou false si la personne a fermé la feuille sans rien choisir.
// Pendant ce temps, aucune mise à jour ne s'installe (la feuille peut faire quitter Echo un moment).
export const partagerFichiers = (fichiers: File[], titre: string): Promise<"partage" | "telechargement" | false> => pendant(async () => {
  if (navigator.canShare?.({ files: fichiers })) {
    try { await navigator.share({ files: fichiers, title: titre }); return "partage"; }
    catch (e) { if ((e as Error).name === "AbortError") return false; } // autre souci : on passe au téléchargement
  }
  for (const f of fichiers) {
    const url = URL.createObjectURL(f);
    const a = Object.assign(document.createElement("a"), { href: url, download: f.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return "telechargement";
});
