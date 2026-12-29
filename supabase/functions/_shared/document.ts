// Un document envoyé par l'app pour être lu : une photo ou un PDF, vérifié avant de partir chez Claude.
// À part des fonctions pour que la photo d'horaires et l'import de l'Agenda aient la même porte d'entrée.
import type Anthropic from "npm:@anthropic-ai/sdk@1.12.0";

export const MAX_DOCUMENT = 7_000_000; // caractères base64 (~5 Mo)
export const MAX_CORPS = MAX_DOCUMENT + 100_000; // le document, plus les petits champs qui l'accompagnent

// Lit le corps de la requête en entier AVANT toute réponse, même un refus : sinon le refus n'arrive pas à l'app,
// qui attend jusqu'à la coupure du serveur (vu le 28/12/2026 sur lire-ticket). La lecture s'arrête au-delà de max
// octets, même sans taille annoncée. Rend null si c'est trop gros.
export async function lireBorne(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) { await req.body?.cancel().catch(() => {}); return null; }
  const lecteur = req.body?.getReader();
  if (!lecteur) return "";
  const morceaux: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    n += value.length;
    if (n > max) { await lecteur.cancel().catch(() => {}); return null; }
    morceaux.push(value);
  }
  const tout = new Uint8Array(n);
  let i = 0;
  for (const m of morceaux) { tout.set(m, i); i += m.length; }
  return new TextDecoder().decode(tout);
}

// La fonction est coupée par le serveur vers 150 secondes, sans réponse lisible pour l'app. La lecture par l'IA (réessais compris)
// s'arrête donc avant, pour répondre « long ». depart : l'arrivée de la demande ; l'envoi du document est retiré du délai.
export const delaiLecture = (depart: number, maintenant = Date.now()) => Math.max(5_000, Math.min(120_000, 135_000 - (maintenant - depart)));

const IMAGES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
// Un PDF léger peut cacher des centaines de pages, payées à la page : au-delà, on refuse avant de lire. Environ 20 pages.
export const MAX_JETONS = 60_000;

// Le bloc à donner à Claude, ou null si ce n'est ni une photo ni un vrai PDF de taille raisonnable.
export function blocDocument(donnee: unknown, type: unknown): Anthropic.Beta.BetaImageBlockParam | Anthropic.Beta.BetaRequestDocumentBlock | null {
  if (typeof donnee !== "string" || !donnee || donnee.length > MAX_DOCUMENT) return null;
  // « JVBERi » : les premiers octets d'un PDF (« %PDF ») écrits en base64.
  if (type === "application/pdf") return donnee.startsWith("JVBERi") ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: donnee } } : null;
  const image = IMAGES.find((t) => t === type);
  return image ? { type: "image", source: { type: "base64", media_type: image, data: donnee } } : null;
}
