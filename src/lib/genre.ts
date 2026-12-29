import { sansAccents } from "./dates";

// Tâche ou événement ? Décidé seul pendant qu'on tape, comme dans l'ajout en une ligne (on peut toujours changer d'un toucher).
// Un événement : un moment où l'on est quelque part (dentiste, resto, réunion), pas une chose à cocher.
// - une phrase qui commence par un geste à faire reste une tâche (« Appeler la banque à 10 h », « Prendre rendez-vous chez le dentiste ») ;
// - sinon une heure suffit (« Paul et Julie à 19 h »), ou un mot de rendez-vous en tête (« Anniversaire de Léa samedi », pas « Cadeau anniversaire maman ») ;
// - sans heure et pour aujourd'hui (« Resto ce soir »), cela reste une tâche : l'accueil ne montre pas un événement du jour sans heure.
const RDV = /\b(rdv|rendez[- ]vous|medecin|docteur|dentiste|orthodontiste|ophtalmo|gyneco|pediatre|kine|osteo|physio|coiffeur|veterinaire|veto|reunion|entretien|anniversaire|mariage|bapteme|diner|dejeuner|souper|brunch|resto|restaurant|apero|cinema|cine|concert|spectacle|theatre|match|soiree|fete|vol|train|visite|seance|consultation|cours de)\b/;
// Les repas sont des moments, même s'ils finissent en -er.
const MOMENTS = new Set(["diner", "dejeuner", "souper", "gouter", "bruncher"]);
// En tête et sans heure. « Entretien voiture » est une chose à faire : ce mot-là demande une heure.
const EN_TETE = new RegExp(`^(?:(?:le|la|un|une|mon|ma) |l')?(?!entretien)${RDV.source.slice(2)}`);
// Un premier mot à l'infinitif (appeler, finir, prendre…) : c'est une chose à faire. Mais « Pierre », « Notaire », « Premier cours » n'en sont pas :
// les verbes en -ier et en -re se comptent, donc ils sont écrits ; pour -er et -ir, ce sont les noms courants qui sont écartés.
const GESTE = /^(?:aller |penser a |ne pas oublier (?:de |d'))?([a-z]+(?:er|ir|re))\b/;
const VERBES = new Set(("plier replier deplier trier copier recopier crier publier verifier oublier remercier relier confier modifier etudier reetudier skier photographier certifier simplifier planifier apprecier negocier resilier justifier identifier rectifier expedier initier associer parier marier varier scier lier "
  + "prendre reprendre apprendre comprendre rendre vendre revendre attendre entendre descendre redescendre repondre perdre tondre coudre recoudre peindre repeindre joindre rejoindre eteindre teindre suspendre defendre etendre detendre fendre pendre fondre moudre resoudre plaindre craindre "
  + "mettre remettre permettre transmettre promettre admettre soumettre battre debattre abattre connaitre reconnaitre etre faire refaire defaire satisfaire extraire lire relire elire ecrire reecrire inscrire reinscrire decrire souscrire prescrire dire redire cuire conduire reconduire construire produire traduire reduire introduire detruire instruire boire croire "
  + "suivre poursuivre vivre rompre interrompre conclure inclure exclure").split(" "));
const NOMS = new Set("hiver mer fer cancer foyer loyer super boulanger roger poker master manager dealer flyer poster hamster ester esther oliver alexander jennifer peter walter kader abdelkader etranger berger danger verger soir loisir avenir plaisir desir souvenir elixir vladimir casimir cuir tir nadir samir amir kadir emir tahir bachir".split(" "));
const estVerbe = (mot: string) => VERBES.has(mot) || (!/(?:ier|re)$/.test(mot) && !NOMS.has(mot));

export function estEvenement(titre: string, heure: string, aujourdhui = false): boolean {
  const t = sansAccents(titre).trim();
  const m = GESTE.exec(t);
  if (m && estVerbe(m[1]) && !MOMENTS.has(m[1]) && !RDV.test(m[1])) return false; // « anniversaire », « cinéma » ne sont pas des verbes
  return !!heure || (!aujourdhui && EN_TETE.test(t));
}
