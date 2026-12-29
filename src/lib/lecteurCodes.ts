// Le lecteur de codes (codes-barres des produits, code QR d'une facture) : celui du téléphone s'il sait lire ces codes,
// sinon la bibliothèque, chargée seulement ici avec son fichier servi par l'app. Un lecteur par jeu de formats, ouvert une fois.
export type Lecteur = { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> };

const ouverts = new Map<string, Promise<Lecteur>>();
export function ouvrirLecteur(formats: string[]): Promise<Lecteur> {
  const cle = formats.join(",");
  let lecteur = ouverts.get(cle);
  if (!lecteur) {
    lecteur = (async () => {
      // Le lecteur du téléphone ne sert que s'il dit lire ces codes (il peut exister sans rien savoir lire).
      const natif = (globalThis as { BarcodeDetector?: (new (o: { formats: string[] }) => Lecteur) & { getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
      if (natif) try {
        const lus = (await natif.getSupportedFormats?.()) ?? [];
        if (formats.every((f) => lus.includes(f))) return new natif({ formats });
      } catch { /* on passe à la bibliothèque */ }
      const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([import("barcode-detector/ponyfill"), import("zxing-wasm/reader/zxing_reader.wasm?url")]);
      prepareZXingModule({ overrides: { locateFile: (chemin: string, dossier: string) => (chemin.endsWith(".wasm") ? wasm : dossier + chemin) } });
      return new BarcodeDetector({ formats: formats as never }) as Lecteur;
    })();
    ouverts.set(cle, lecteur);
    lecteur.catch(() => { ouverts.delete(cle); });
  }
  return lecteur;
}
