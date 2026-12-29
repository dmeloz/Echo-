import { Camera, Check, Mic, Plus, X } from "pulsoicon-react";
import { placeEtoile, useBarreDuo } from "../lib/duo";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";
import { toast } from "sonner";
import { trembler } from "../lib/gestes";
import { comprendre, sansLus, type Compris, type Lecture } from "../lib/comprendre";
import { heureFr, libelleJour } from "../lib/dates";
import { NIVEAUX, niveauPropose } from "../lib/importance";
import { appelerServeur, ErreurEcho } from "../lib/assistant";
import { executer, lancerEcho, retoucher, retouches, type Faite, type ResultatEcho, type Retouche } from "../lib/echo/boucle";
import type { Action } from "../lib/echo/outils";
import { boutonDe, deduits, groupes, ligneDe, raisonDe, recuDe } from "../lib/echo/confirmation";
import { aDireBonjour, initiativePermise, motDuMatin, noterBonjour } from "../lib/echo/initiative";
import { preparerPhoto } from "../lib/echo/photo";
import { sansMarque, sourcesDe } from "../lib/echo/memoire";
import { allerA } from "../lib/ouverture";
import { db } from "../data/db";
import { anciennes, annoncer, archiver, avecMot, chargerFil, EVT_ARRETER, EVT_MOT, EVT_NON_LU, EVT_PENSE, EVT_PHOTO, expire, garderFil, garderMotsEnAttente, motsEnAttente, parleRecemment, MAX_ECHANGES, nouveauFil, oublierAncienne, rappelDe, titreDe, type Ancienne, type Echange, type EtatAction, type Fil, type Mot } from "../lib/echo/discussions";
import { autre, REPETES, type Noms, type Personne } from "../lib/types";
import { ajouter } from "../data/actions";
import { nomDe, useReglage } from "../data/hooks";
import { outilsEcho, useModulesActifs } from "../modules/registre";
import { MAX_PHRASE } from "../../supabase/functions/_shared/echo-outils";

interface Props {
  noms: Noms; proprio: Personne; ouverte: boolean; ecoute: boolean; texte: string; saisie: RefObject<HTMLInputElement | null>;
  voix: { entend: boolean; bloque: boolean; tenu: boolean }; // V2 (EC8) : ce que fait la dictée en ce moment
  onTexte: (t: string) => void; onRanger: () => void; onFinEcoute: () => void; onPlusOptions: (pre: Compris | null) => void;
}

// Une proposition d'Echo : restent = les places (dans r.aConfirmer) de ce qui attend encore un oui ou un non (V2, EC2).
// fil : la discussion où elle a été faite (passé ses 15 minutes, elle n'est plus à l'écran et ne se confirme plus).
type Source = "photo" | "voix" | undefined;
type Proposition = { etat: "propose"; r: ResultatEcho; phrase: string; restent: number[]; fil: string; source?: Source };
type EtatEcho = null | { etat: "pense"; phrase: string; direct?: string; photo?: boolean; jointe?: string; etape?: string } | Proposition;
const proposition = (r: ResultatEcho, phrase: string, fil: string, source: Source): Proposition => ({ etat: "propose", r, phrase, restent: r.aConfirmer.map((_, k) => k), fil, ...(source ? { source } : {}) });

// La discussion avec Echo (src/lib/echo/discussions.ts) : gardée sur le téléphone, même si l'app se ferme.
// Elle reste « en cours » 15 minutes après le dernier message ; ensuite elle part chez les anciennes, qu'on peut relire et reprendre.
// note : ce que l'app dira à Echo avant la phrase suivante (oui / non à sa dernière proposition).
let filGarde: Fil | null | undefined;
// Après « Nouvelle », la phrase suivante part sans rappel de la discussion quittée.
let sansRappel = false;
const filActuel = (qui?: string) => {
  if (filGarde === undefined) filGarde = chargerFil(Date.now(), qui);
  if (filGarde && expire(filGarde)) { archiver(filGarde); garderFil(null); filGarde = null; }
  return filGarde;
};
// Un « Oui » en cours d'exécution : la phrase suivante l'attend, pour que la note (ce qui a été fait) parte avec elle.
let confirmation: Promise<unknown> = Promise.resolve();
// Une photo envoyée sans un mot : la phrase qui part avec elle.
const PHRASE_PHOTO = "Regarde cette photo.";

// La barre d'écriture : rangée derrière l'étoile Echo, elle s'ouvre au toucher et se range après l'envoi.
// On tape (ou on dit) une phrase. Avec le code Echo et internet, l'assistant Echo regarde, prépare les actions, et on confirme
// (src/lib/echo/boucle.ts). Avec le réglage « Petites choses sans demander », il fait seul les petites choses (avec Annuler).
// Sinon, l'app comprend seule le jour, l'heure et pour qui, comme avant.
export function BarreAjout({ noms, proprio, ouverte, ecoute, voix, texte, saisie, onTexte, onRanger, onFinEcoute, onPlusOptions }: Props) {
  const boite = useRef<HTMLDivElement>(null);
  useBarreDuo(); // redessine quand la barre change de place
  const etoile = ecoute ? placeEtoile() : { enHaut: false, aGauche: false };
  const code = useReglage<string>("codeEcho", "").trim();
  const actif = useReglage("assistantEcho", true);
  const relie = !!useReglage<unknown>("foyer", null); // relié au foyer : la session suffit, pas besoin du code
  const seul = useReglage("echoSeul", false); // « Petites choses sans demander »
  const [echo, setEcho] = useState<EtatEcho>(null);
  // Ce qui est à l'écran maintenant : un oui qui finit plus tard regarde ici si la proposition attend encore.
  const echoRef = useRef<EtatEcho>(null);
  useEffect(() => { echoRef.current = echo; }, [echo]);
  const [tache, setTache] = useState(false); // « Plutôt une tâche » : la phrase n'est pas pour un module
  const [simple, setSimple] = useState(false); // Echo n'a pas répondu : on reste en mode simple pour cette phrase
  // Une photo à montrer à Echo (un courrier, le frigo, un mot écrit à la main) : elle part avec la phrase, et n'est gardée nulle part.
  // (la photo réduite, en JPEG base64 : la vignette se dessine à partir d'elle, rien d'autre à garder ni à libérer.)
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoArrive, setPhotoArrive] = useState(false); // le téléphone la réduit : on attend avant d'envoyer
  const choixPhoto = useRef<HTMLInputElement>(null);
  const choisirPhoto = async (f: File | undefined) => {
    if (!f || photoArrive) return;
    setPhotoArrive(true);
    const donnee = await preparerPhoto(f).catch(() => null);
    setPhotoArrive(false);
    if (!donnee) { trembler(boite.current); toast("Je n'ai pas pu ouvrir cette photo. Rien n'est parti à Echo. Prends-en une autre, ou choisis-la dans Photos.", { duration: 6000 }); return; }
    setSimple(false); setTache(false);
    setPhoto(donnee);
    saisie.current?.focus({ preventScroll: true });
  };
  // Une photo choisie depuis un module (« Ajouter depuis une photo ») : elle arrive déjà réduite (V2, AS1).
  useEffect(() => {
    const recevoir = (e: Event) => { const d = (e as CustomEvent<string>).detail; if (typeof d === "string" && d) setPhoto(d); };
    window.addEventListener(EVT_PHOTO, recevoir);
    return () => window.removeEventListener(EVT_PHOTO, recevoir);
  }, []);
  const [filEtat, setFilEtat] = useState<Fil | null>(() => filActuel(noms[proprio]));
  const fil = filEtat && !expire(filEtat) ? filEtat : null; // passé 15 minutes, la discussion repart à neuf (sauf un mot d'Echo pas encore lu)
  const setFil = (f: Fil | null) => {
    filGarde = f; garderFil(f); setFilEtat(f);
    window.dispatchEvent(new CustomEvent(EVT_NON_LU, { detail: !!f?.nouveau })); // le point sur l'étoile Echo
  };
  // Les anciennes discussions : la liste, ou l'une d'elles ouverte pour la relire.
  const [vueAnciennes, setVueAnciennes] = useState<null | "liste" | Ancienne>(null);
  // Relue seulement quand la discussion change ou qu'on ouvre la liste (pas à chaque lettre tapée).
  const liste = useMemo(() => anciennes(), [fil?.id, vueAnciennes]); // eslint-disable-line react-hooks/exhaustive-deps
  const texteRef = useRef(texte);
  texteRef.current = texte;
  // Une note pour Echo, ajoutée à celles qui attendent la phrase suivante.
  const noter = (note: string) => {
    const f = filActuel() ?? nouveauFil();
    setFil({ ...f, quand: Date.now(), note: [f.note, note].filter(Boolean).join(" ") });
  };
  // Les lignes d'action d'un échange (repéré par la discussion et sa place), si la discussion est toujours là.
  const poserActions = (id: string, i: number, actions: (a: NonNullable<Echange["actions"]>) => NonNullable<Echange["actions"]>) => {
    const f = filActuel();
    const x = f?.id === id ? f.echanges[i] : undefined;
    if (!f || !x?.actions) return;
    setFil({ ...f, echanges: f.echanges.map((e, j) => (j === i ? { ...x, actions: actions(x.actions!) } : e)) });
  };
  // Ce qu'est devenue la proposition du dernier échange (non, modifiée à la main…).
  const marquer = (etat: EtatAction) => {
    const f = filActuel();
    if (f?.echanges.length) poserActions(f.id, f.echanges.length - 1, (l) => l.map((a) => (a.etat === "propose" ? { ...a, etat } : a)));
  };
  const nouvelleDiscussion = () => { demande.current++; archiver(filActuel()); sansRappel = true; setFil(null); setEcho(null); setVueAnciennes(null); };
  const reprendreAncienne = (a: Ancienne) => {
    setVueAnciennes(null);
    const f = filActuel();
    if (f?.id === a.id) return; // c'est déjà la discussion en cours (plus récente que sa copie)
    demande.current++;
    archiver(f);
    oublierAncienne(a.id); // elle redevient la discussion en cours ; elle sera rangée de nouveau ensuite
    // Echo reçoit un rappel de cette discussion avec la phrase suivante ; l'écran la remontre telle quelle.
    setFil({ ...nouveauFil(), id: a.id, debut: a.debut, echanges: a.echanges, note: rappelDe(a, Date.now(), 1500, true) });
    setEcho(null);
    saisie.current?.focus({ preventScroll: true });
  };
  const demande = useRef(0);
  // V2 (EC6) : l'étoile « Arrêter ». La phrase (et la photo) qu'Echo traitait reviennent dans la barre ; ce qu'il a déjà fait
  // seul reste fait, avec Annuler. Un compte à part de demande : chaque phrase regarde s'il a bougé depuis son départ.
  const arrets = useRef(0);
  const pense = echo?.etat === "pense";
  useEffect(() => {
    dispatchEvent(new CustomEvent(EVT_PENSE, { detail: pense }));
    if (!pense) return;
    const arreter = () => {
      const e = echoRef.current;
      if (e?.etat !== "pense") return;
      arrets.current++;
      setEcho(null);
      if (e.jointe) setPhoto((x) => x ?? e.jointe!);
      if (!texteRef.current.trim() && e.phrase !== PHRASE_PHOTO) onTexte(e.phrase);
      toast("Echo s'est arrêté. Ta phrase est revenue dans la barre.", { duration: 3000 });
    };
    addEventListener(EVT_ARRETER, arreter);
    return () => { removeEventListener(EVT_ARRETER, arreter); dispatchEvent(new CustomEvent(EVT_PENSE, { detail: false })); };
  }, [pense, onTexte]);
  const v = texte.trim();
  // V2 (AU4) : les morceaux lus que l'on a touchés redeviennent du texte, jusqu'à ce que la barre se vide.
  const [ignorer, setIgnorer] = useState<ReadonlySet<Lecture>>(new Set());
  if (!v && ignorer.size) setIgnorer(new Set()); // la barre vidée : on repart de zéro (ajusté pendant le rendu, sans effet)
  const r = v ? comprendre(v, noms, undefined, proprio, ignorer) : null;
  const n = r ? (r.niveau ?? niveauPropose(r)) : 1;
  // Une phrase pour un module (« plus de lait » → les courses) ne devient pas une tâche et ne part pas à l'assistant.
  const { actifs } = useModulesActifs();
  const versEcho = actif && (!!code || relie) && !simple && navigator.onLine;
  // Pendant une discussion avec Echo, tout lui est envoyé (« plus de lait » aussi : il a les courses).
  const pour = v && !photo && !tache && !((echo || parleRecemment(fil)) && versEcho) ? actifs.map((m) => (m.etat === "construit" ? m.comprendre?.(v) ?? null : null)).find((x) => x) ?? null : null;
  const parEcho = actif && (!!code || relie) && !simple && !pour;
  // Le bouton photo : seulement quand Echo peut répondre (lui seul sait regarder une photo).
  const peutPhoto = actif && (!!code || relie);
  // Echo éteint ou plus relié entre-temps : la photo n'a plus personne pour la regarder.
  useEffect(() => { if (!peutPhoto) setPhoto(null); }, [peutPhoto]);
  const tropLong = parEcho && v.length > MAX_PHRASE;
  // L'écran de discussion, comme dans l'app Claude : dès qu'Echo travaille, ou qu'une discussion est en cours.
  const ecran = ouverte && versEcho && !tache && (!!echo || !!fil?.echanges.length || !!vueAnciennes || (!v && !!fil));
  const defile = useRef<HTMLDivElement>(null);
  const nbEchanges = fil?.echanges.length ?? 0;
  const ecrit = echo?.etat === "pense" ? echo.direct : undefined; // la réponse qui s'écrit
  useEffect(() => {
    const d = defile.current;
    if (d && !vueAnciennes) d.scrollTop = d.scrollHeight;
  }, [nbEchanges, echo?.etat, vueAnciennes, ecran, ecrit]);

  // Echo prend l'initiative (src/lib/echo/initiative.ts) : son mot entre dans la discussion, quand il ne coupe rien
  // (pas pendant qu'il réfléchit ou attend un oui : le mot attend son tour).
  const [nbMots, setNbMots] = useState(() => motsEnAttente().length);
  useEffect(() => {
    const recevoir = (e: Event) => {
      garderMotsEnAttente([...motsEnAttente(), (e as CustomEvent<Mot>).detail]);
      setNbMots((n) => n + 1);
      window.dispatchEvent(new CustomEvent(EVT_NON_LU, { detail: true }));
    };
    window.addEventListener(EVT_MOT, recevoir);
    return () => window.removeEventListener(EVT_MOT, recevoir);
  }, []);
  useEffect(() => {
    const l = motsEnAttente();
    if (echo || !l.length) return;
    let f = filActuel();
    for (const m of l) f = avecMot(f, m);
    garderMotsEnAttente([]);
    setFil(f);
  }, [echo, nbMots]); // eslint-disable-line react-hooks/exhaustive-deps
  // Le petit mot du matin : la première fois qu'on ouvre l'app entre 5 h et midi.
  // Les réglages sont relus au moment même (pas leurs valeurs par défaut, le temps qu'ils se chargent).
  const pourMatin = useRef({ code, relie, ctx: () => ({ noms, proprio, now: new Date() }) });
  pourMatin.current = { code, relie, ctx: () => ({ noms, proprio, now: new Date() }) };
  useEffect(() => {
    let enCours = false;
    const essayer = async () => {
      if (enCours || document.visibilityState !== "visible" || !navigator.onLine || !aDireBonjour()) return;
      enCours = true;
      try {
        const outils = await initiativePermise();
        const { code: c, relie: r, ctx: x } = pourMatin.current;
        if (!outils || !(c || r) || !aDireBonjour()) return;
        noterBonjour();
        const m = await motDuMatin(x(), appelerServeur(c), outils);
        if (m) annoncer(m);
      } catch { /* pas de mot ce matin */ } finally { enCours = false; }
    };
    // Un peu après l'ouverture : le temps que le foyer et les réglages se chargent.
    const t = window.setTimeout(essayer, 3000);
    const visible = () => { essayer(); };
    document.addEventListener("visibilitychange", visible);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", visible); };
  }, []);
  // Ouvert sous les yeux : c'est lu (la discussion reprend ses 15 minutes à partir de maintenant).
  useEffect(() => {
    if (ecran && !vueAnciennes && fil?.nouveau) setFil({ ...fil, nouveau: false, quand: Date.now() });
  }, [ecran, vueAnciennes, fil?.nouveau]); // eslint-disable-line react-hooks/exhaustive-deps

  // On peut préparer la phrase suivante pendant qu'Echo réfléchit ; on l'envoie quand il a répondu.
  const setTexte = (t: string) => { onTexte(t); setSimple(false); setTache(false); };
  const annulerEcho = () => { demande.current++; setEcho(null); };
  const dire = (qui: string, quoi: string) => `${qui} ${quoi}`;
  // « Non » : ce qui attend encore n'est pas fait (ce qui a déjà eu son oui reste fait).
  const refuser = (e: Proposition) => {
    if (e.restent.length) {
      marquer("non");
      noter(dire(noms[proprio], e.restent.length === e.r.aConfirmer.length ? "a dit non : rien de ta proposition n'a été fait."
        : `a dit non pour le reste : ${e.restent.map((k) => ligneDe(e.r.aConfirmer[k])).join(" ; ")}. Ce reste n'a pas été fait.`));
    }
    annulerEcho();
  };
  // Echo s'est arrêté en route après avoir fait des choses : il le saura à la phrase suivante.
  const noterFaites = (faites: Faite[]) => noter(`ta réponse précédente a été interrompue, mais ceci a déjà été fait : ${faites.map((f) => f.ligne).join(" ; ")}.`);

  const enregistrer = (faire: () => Promise<unknown>, garde: string) => {
    annulerEcho();
    setTexte("");
    onRanger();
    // Si l'enregistrement rate : la barre tremble, la phrase revient, et on dit quoi faire.
    faire().catch(() => {
      onTexte(garde);
      trembler(boite.current);
      toast("Pas enregistré. Le téléphone manque peut-être de place : libère un peu de stockage, puis réessaie. Ta phrase est gardée : touche l'étoile pour la retrouver.", { duration: 7000 });
    });
  };

  const ctx = (source?: Source) => ({ noms, proprio, now: new Date(), ...(source ? { source } : {}) });
  // La phrase a-t-elle été dictée ? Vrai dès que le micro écoute, jusqu'à l'envoi (le journal dira « à la voix », V2, AS3).
  const dictee = useRef(false);
  useEffect(() => { if (ecoute) dictee.current = true; else if (!texte) dictee.current = false; }, [ecoute, texte]);
  // V2 (EC8) : les secondes d'écoute ; puis, la dictée finie, la barre dit que c'est ce qu'Echo a compris (à corriger avant d'envoyer).
  const [secondes, setSecondes] = useState(0);
  useEffect(() => {
    if (!ecoute) return;
    const debut = Date.now();
    const t = setInterval(() => setSecondes(Math.floor((Date.now() - debut) / 1000)), 500);
    return () => { clearInterval(t); setSecondes(0); };
  }, [ecoute]);
  const [entendu, setEntendu] = useState(false);
  const [ecouteAvant, setEcouteAvant] = useState(ecoute);
  if (ecoute !== ecouteAvant) { setEcouteAvant(ecoute); setEntendu(!ecoute); } // ajusté pendant le rendu, sans effet
  if (entendu && !texte.trim()) setEntendu(false);
  // Le reçu de ce qu'Echo vient de faire, avec de quoi tout défaire d'un toucher, dans l'ordre inverse (V2, EC5).
  const proposerAnnuler = (faites: Faite[], message: string) => toast(message, {
    duration: 10000,
    action: { label: faites.length > 1 ? "Tout annuler" : "Annuler", onClick: async () => { for (const f of [...faites].reverse()) await f.annuler().catch(() => {}); } },
  });

  // V2 (EC4) : la date, l'heure ou la somme touchée dans la proposition la refait aussitôt, sans repasser par Echo.
  // Echo l'apprend avec le oui (la note dit ce qui a été fait, tel que corrigé).
  // Les retouches passent l'une après l'autre, chacune sur la version laissée par la précédente : aucune ne se perd.
  const file = useRef<Promise<unknown>>(Promise.resolve());
  const suite = useRef(new WeakMap<Proposition, Proposition>());
  const retoucherProposition = (e0: Proposition, k: number, champ: Retouche, valeur: string | number) => {
    file.current = file.current.then(() => retoucherUne(e0, k, champ, valeur));
  };
  const retoucherUne = async (e0: Proposition, k: number, champ: Retouche, valeur: string | number) => {
    let e = e0;
    while (suite.current.has(e)) e = suite.current.get(e)!;
    const b = await retoucher(e.r.aConfirmer[k], champ, valeur, outilsEcho(actifs), ctx()).catch(() => "Pas changé. Réessaie.");
    // La proposition à l'écran est-elle toujours celle-ci (ou une version d'avant, pas encore redessinée) ? Sinon, on laisse.
    let ici: Proposition | undefined = echoRef.current?.etat === "propose" ? echoRef.current : undefined;
    while (ici && ici !== e) ici = suite.current.get(ici);
    if (!ici) return;
    if (typeof b === "string") { toast(b, { duration: 5000 }); return; }
    const nouveau: Proposition = { ...e, r: { ...e.r, aConfirmer: e.r.aConfirmer.map((a, j) => (j === k ? b : a)) } };
    suite.current.set(e, nouveau);
    setEcho((x) => (x === e ? nouveau : x));
    // La ligne de la discussion suit, et ce qui est touché n'est plus « déduit » : la personne l'a choisi.
    const f = filActuel();
    if (f?.id === e.fil && f.echanges.length) poserActions(f.id, f.echanges.length - 1, (l) => l.map((x, j) => {
      if (j !== e.r.faites.length + k) return x;
      const { deduits: _deduits, ...reste } = x;
      return { ...reste, texte: ligneDe(b) };
    }));
  };

  // « Oui » pour un groupe (une grosse chose, ou les petites ensemble) : le reste de la proposition attend toujours (V2, EC2).
  const confirmer = (e: Proposition, ks: number[]) => {
    const { r, phrase } = e;
    // L'échange de cette proposition (le dernier) : ses lignes sont ce qu'Echo a fait seul, puis ses propositions, dans l'ordre.
    const f = filActuel();
    // La discussion a passé ses 15 minutes : elle est rangée, Echo l'a oubliée, et on ne fait rien de ce qui n'est plus à l'écran.
    if (f?.id !== e.fil) {
      annulerEcho();
      toast("Cette proposition date de plus de 15 minutes : rien n'a été fait. Redemande-la à Echo si tu la veux toujours.", { duration: 7000 });
      return;
    }
    const id = f?.id ?? "", i = (f?.echanges.length ?? 0) - 1, base = r.faites.length;
    const poser = (ls: number[], etat: EtatAction) => poserActions(id, i, (l) => l.map((a, j) => (ls.includes(j - base) ? { ...a, etat } : a)));
    // Ces propositions passent à « fait » tout de suite ; s'il en manque, la suite passe à « pas fait ».
    poser(ks, "oui");
    const restent = e.restent.filter((k) => !ks.includes(k));
    if (restent.length) setEcho({ ...e, restent }); else annulerEcho();
    const num = demande.current;
    const actions = ks.map((k) => r.aConfirmer[k]);
    const precedent = confirmation;
    const enCours = (async () => {
      await precedent; // un oui à la fois, dans l'ordre des touchers
      const faites: Faite[] = [];
      // La proposition est-elle encore à l'écran (la même, ou plus rien depuis ce oui) ? Lu à la fin, pas au toucher :
      // entre-temps on a pu dire « Non » au reste, ou envoyer une autre phrase.
      const memeEncore = (x: EtatEcho) => x?.etat === "propose" && x.r === r;
      const fait = () => {
        const attend = memeEncore(echoRef.current) && (echoRef.current as Proposition).restent.length > 0;
        noter(dire(noms[proprio], `a dit oui. Fait : ${faites.map((x) => x.ligne).join(" ; ")}.${faites.length < actions.length ? " La suite n'a pas pu être faite." : ""}${attend ? " Le reste de ta proposition attend encore sa réponse." : ""}`));
      };
      try {
        for (const a of actions) faites.push(await executer(a, phrase, ctx(e.source)));
      } catch {
        if (!faites.length) {
          trembler(boite.current);
          const x = echoRef.current;
          if (memeEncore(x) || (!x && num === demande.current)) {
            // Rien de fait, et la proposition est toujours là : ces lignes reviennent, avec leurs boutons, pour réessayer.
            poser(ks, "propose");
            setEcho((y) => (memeEncore(y) ? { ...(y as Proposition), restent: [...(y as Proposition).restent, ...ks].sort((a, b) => a - b) }
              : !y && num === demande.current ? { ...proposition(r, phrase, e.fil, e.source), restent: ks } : y));
            toast("Pas enregistré : le téléphone manque peut-être de place. La proposition est gardée : libère un peu de stockage, puis touche de nouveau le bouton.", { duration: 8000 });
            return;
          }
          // Une autre phrase est partie depuis : plus de bouton pour réessayer, on le dit (à l'écran et à Echo).
          poser(ks, "non");
          noter(dire(noms[proprio], `a dit oui, mais l'enregistrement a raté : ${actions.map(ligneDe).join(" ; ")}. Rien de cela n'a été fait.`));
          toast("Pas enregistré : le téléphone manque peut-être de place. Rien n'a été fait : libère un peu de stockage, puis redemande à Echo.", { duration: 8000 });
          return;
        }
        // Une partie faite : on ne la refait pas, on propose de l'annuler.
        poser(ks.slice(faites.length), "non");
        fait();
        proposerAnnuler(faites, `${faites.length} sur ${actions.length} fait${faites.length > 1 ? "s" : ""}, la suite n'a pas marché. Ce qui est fait reste fait : redemande la suite à Echo, ou annule.`);
        return;
      }
      fait();
      proposerAnnuler(faites, recuDe(faites.map((x) => x.action)));
    })();
    confirmation = enCours.catch(() => {});
  };

  // « D'après : … » : la barre se range et Réglages → Echo s'ouvre sur ce souvenir (il s'allume un moment).
  const voirSouvenir = (id: string) => {
    try { sessionStorage.setItem("echoSouvenir", id); } catch { /* sans stockage : la page s'ouvre sans s'allumer */ }
    setVueAnciennes(null);
    onRanger();
    allerA("reglages/echo");
  };

  const demanderA = async () => {
    // Une proposition restée sans réponse : on le dit à Echo avec la phrase suivante.
    if (echo?.etat === "propose" && echo.restent.length) {
      marquer("non");
      // Une phrase qui corrige (« non, plutôt jeudi », « enlève le pain ») : Echo refait la proposition corrigée, en entier (V2, EC4).
      noter(dire(noms[proprio], `${echo.restent.length === echo.r.aConfirmer.length ? "n'a pas répondu à ta proposition : rien n'en a été fait." : "n'a pas répondu au reste de ta proposition : ce reste n'a pas été fait."} Si sa phrase la corrige, propose-la de nouveau, corrigée et en entier.`));
    }
    const num = ++demande.current, arret = arrets.current;
    // Cette phrase est-elle toujours celle qu'on attend ? (Pas d'autre phrase depuis, pas d'« Arrêter ».)
    const actuelle = () => num === demande.current && arret === arrets.current;
    const phrase = v || PHRASE_PHOTO;
    const jointe = photo;
    const parVoix = dictee.current;
    setPhoto(null); // elle part avec la phrase (elle revient si Echo ne répond pas)
    // Elle revient dans la barre, sauf si une autre a été choisie depuis.
    const rendrePhoto = () => { if (jointe) setPhoto((p) => p ?? jointe); };
    setVueAnciennes(null);
    setEcho({ etat: "pense", phrase, photo: !!jointe, ...(jointe ? { jointe } : {}) });
    onTexte(""); // la phrase part tout de suite dans la discussion (elle revient si Echo ne répond pas)
    await confirmation;
    if (!actuelle()) { rendrePhoto(); return; }
    const avant = filActuel();
    // Une nouvelle discussion peu après la précédente : Echo en reçoit un court rappel (« et pour demain soir ? »),
    // sauf si on vient de toucher « Nouvelle » pour changer de sujet.
    // La discussion reprend telle quelle si on y parlait il y a moins de 15 minutes. Sinon (elle ne tenait qu'à des mots d'Echo,
    // ou on l'ouvre longtemps après), Echo repart d'une conversation neuve avec un rappel de ce qui est à l'écran.
    const vivante = parleRecemment(avant);
    const aEcran = !!avant?.echanges.some((e) => e.moi);
    const rappel = vivante || sansRappel ? "" : aEcran && avant ? rappelDe(avant, Date.now(), 700, true) : rappelDe(anciennes()[0]);
    // La discussion reprise, ou celle dont Echo reçoit un rappel : si Echo y a lu une photo, rien n'est fait seul (V2, AS4).
    const reprise = vivante ? avant : sansRappel ? undefined : aEcran && avant ? avant : anciennes()[0];
    const photoLue = !!reprise?.echanges.some((e) => e.photo);
    sansRappel = false;
    const dejaFaites: Faite[] = [];
    try {
      const r = await lancerEcho(phrase, ctx(jointe || photoLue ? "photo" : parVoix ? "voix" : undefined), {
        appeler: appelerServeur(code), outils: outilsEcho(actifs), seul: seul && !photoLue, noter: executer, faites: dejaFaites,
        discussion: vivante ? avant?.suite : undefined, note: [rappel, avant?.note].filter(Boolean).join(" "), photo: jointe ?? undefined,
        // La réponse s'écrit sous les yeux, comme dans l'app Claude.
        enDirect: (t) => { if (actuelle()) setEcho((e) => e?.etat === "pense" ? { ...e, direct: t } : e); },
        // Une seule ligne d'état, qui se remplace (V2, EC6) ; et Echo s'arrête au prochain tour si on a touché Arrêter.
        etape: (t) => { if (actuelle()) setEcho((e) => e?.etat === "pense" ? { ...e, etape: t } : e); },
        continuer: actuelle,
      });
      // Les souvenirs qu'Echo cite (« [d'après: id] » en fin de réponse, V2 EC9) : ceux qui existent encore, avec leur texte du moment.
      const cite = sourcesDe(r.reponse);
      const sources = cite.ids.length ? (await db.echo_memoire.bulkGet(cite.ids).catch(() => [])).flatMap((s) => s ? [{ id: s.id, texte: s.texte }] : []) : [];
      if (!actuelle()) {
        if (r.faites.length) { proposerAnnuler(r.faites, `Echo l'a fait seul pendant ce temps. ${recuDe(r.faites.map((x) => x.action))}`); noterFaites(r.faites); }
        return;
      }
      if (r.faites.length) proposerAnnuler(r.faites, `Echo l'a fait seul. ${recuDe(r.faites.map((x) => x.action))}`);
      // La discussion continue (ou repart à neuf côté Echo s'il s'est arrêté en route ; l'écran garde tout).
      const echange: Echange = {
        moi: phrase, echo: cite.texte, ...(jointe ? { photo: true } : {}), ...(sources.length ? { sources } : {}),
        // Ce qu'Echo propose : pourquoi une grosse chose se confirme seule, et ce qu'il a deviné (pas dit dans la discussion).
        actions: [...r.faites.map((f) => ({ texte: f.ligne, etat: "fait" as const })), ...r.aConfirmer.map((a) => {
          const raison = raisonDe(a, noms[autre(proprio)]) ?? (r.photoLue ? "Lu sur une photo" : undefined);
          const devine = deduits(a, [...(vivante ? avant?.echanges.map((x) => x.moi) ?? [] : []), phrase === PHRASE_PHOTO ? "" : phrase], noms[proprio]);
          return { texte: ligneDe(a), etat: "propose" as const, ...(raison ? { raison } : {}), ...(devine.length ? { deduits: devine } : {}) };
        })],
      };
      const base = filActuel() ?? avant ?? nouveauFil();
      setFil({ ...base, suite: r.suite ?? [], echanges: [...base.echanges, echange].slice(-MAX_ECHANGES), quand: Date.now(), parle: Date.now(), note: undefined });
      setEcho(r.aConfirmer.length ? proposition(r, phrase, base.id, r.photoLue ? "photo" : parVoix ? "voix" : undefined) : null);
    } catch (e) {
      // Echo a fait des petites choses avant de s'arrêter : on le dit, avec Annuler, et on ne repasse pas en mode simple (doublons).
      if (dejaFaites.length) {
        noterFaites(dejaFaites);
        proposerAnnuler(dejaFaites, `Echo s'est arrêté en route après ${dejaFaites.length} chose${dejaFaites.length > 1 ? "s" : ""} faite${dejaFaites.length > 1 ? "s" : ""}. Elle${dejaFaites.length > 1 ? "s restent faites" : " reste faite"} : redis-lui la suite pour qu'il continue.`);
        if (actuelle()) annulerEcho();
        return;
      }
      if (!actuelle()) return;
      if (jointe) {
        // Sans Echo, personne ne peut regarder la photo : elle revient avec la phrase.
        setEcho(null);
        rendrePhoto();
        if (!texteRef.current.trim() && phrase !== PHRASE_PHOTO) onTexte(phrase);
        trembler(boite.current);
        const passager = !(e instanceof ErreurEcho) || e.passager;
        toast(`${e instanceof ErreurEcho ? e.message : "Echo ne répond pas."}${passager ? " Ta photo est gardée : réessaie dans un instant." : " Ta photo est restée dans la barre : touche-la pour la retirer."}`, { duration: 7000 });
        return;
      }
      setEcho(null); setSimple(true);
      if (!texteRef.current.trim()) onTexte(phrase); // la phrase revient, sans écraser ce qui a été tapé depuis
      toast(`${e instanceof ErreurEcho ? e.message : "Echo ne répond pas."} Ta phrase est gardée dans la barre : touche ✓ pour l'ajouter sans Echo.`, { duration: 7000 });
    }
  };

  // V2 (EC8) : pendant la dictée, un petit niveau quand on parle, les secondes, et les gestes possibles.
  // Au-dessus de la barre, ou au bas de la discussion quand elle est ouverte.
  const aideVoix = (classe: string) => (
    <div className={`${classe}voix-aide`} role="status">
      <span className={`voix-niveau${voix.entend ? " entend" : ""}`} aria-hidden="true"><i /><i /><i /><i /></span>
      <span className="voix-dit">{voix.bloque ? "Bloqué : parle autant que tu veux, puis touche Fini." : voix.tenu ? `Glisse l'étoile vers le ${etoile.enHaut ? "bas" : "haut"} pour parler longtemps, vers la ${etoile.aGauche ? "droite" : "gauche"} pour annuler.` : "Je t'écoute : je m'arrête à la première pause."}</span>
      <span className="voix-temps" aria-hidden="true">{Math.floor(secondes / 60)}:{String(secondes % 60).padStart(2, "0")}</span>
    </div>
  );

  // Une étiquette de l'aperçu : un bouton quand ce morceau a été lu dans la phrase, sinon un simple mot.
  const lu = (q: Lecture, valeur: string, classe = "") => r?.lus?.[q]
    ? <button key={q} type="button" className={`tag lu${classe}`} aria-label={`« ${r.lus[q]} » lu comme ${valeur}. Le laisser dans le texte`}
        onPointerDown={(e) => e.preventDefault()} onClick={() => setIgnorer((s) => new Set([...s, q]))}>{valeur}</button>
    : <span key={q} className={`tag${classe}`}>{valeur}</span>;

  return (
    <form id="barre-ecriture" className={`barre-bas${ouverte ? "" : " ferme"}`} inert={!ouverte} autoComplete="off" onSubmit={(e) => {
      e.preventDefault();
      if (photoArrive) { trembler(boite.current); toast("La photo arrive : envoie dans une seconde.", { duration: 2500 }); return; }
      if (!r && !photo) return;
      if (echo?.etat === "pense") { trembler(boite.current); toast("Echo réfléchit encore : envoie ta phrase quand il a répondu.", { duration: 3000 }); return; }
      if (photo) {
        if (!navigator.onLine) { trembler(boite.current); toast("Pas de connexion : Echo ne peut pas regarder la photo pour l'instant.", { duration: 5000 }); return; }
        if (v.length > MAX_PHRASE) { trembler(boite.current); toast(`C'est trop long pour Echo (${v.length} signes, ${MAX_PHRASE} au plus) : raccourcis ta phrase.`, { duration: 6000 }); return; }
        demanderA(); return;
      }
      if (!r) return;
      if (pour) { enregistrer(pour.faire, texte); return; }
      if (parEcho && navigator.onLine) {
        if (tropLong) { trembler(boite.current); toast(`C'est trop long pour Echo (${v.length} signes, ${MAX_PHRASE} au plus) : coupe en deux messages.`, { duration: 6000 }); return; }
        demanderA(); return;
      }
      enregistrer(() => ajouter({ ...sansLus(r), note: "" }), texte);
    }}>
      {ecran && (
        <div className="echo-ecran g" role="log" aria-label="Discussion avec Echo">
          <div className="echo-tete">
            {vueAnciennes ? (
              <button type="button" className="bouton-texte" onPointerDown={(e) => e.preventDefault()} onClick={() => setVueAnciennes(vueAnciennes === "liste" ? null : "liste")}>Retour</button>
            ) : <b>Echo</b>}
            <span className="echo-tete-actions">
              {!vueAnciennes && liste.length > 0 && (
                <button type="button" className="bouton-texte" onPointerDown={(e) => e.preventDefault()} onClick={() => setVueAnciennes("liste")}>Discussions</button>
              )}
              {!vueAnciennes && !!fil?.echanges.length && (
                <button type="button" className="bouton-texte" onPointerDown={(e) => e.preventDefault()} onClick={nouvelleDiscussion}>Nouvelle</button>
              )}
              <button type="button" className="echo-fermer" aria-label="Fermer" onPointerDown={(e) => e.preventDefault()} onClick={() => { setVueAnciennes(null); onRanger(); }}>
                <X size={18} strokeWidth={2.2} autoAnimated={false} />
              </button>
            </span>
          </div>
          <div className="echo-fil" ref={defile}>
            {vueAnciennes === "liste" ? (
              <ul className="echo-anciennes">
                {liste.map((a) => (
                  <li key={a.id}>
                    <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => setVueAnciennes(a)}>
                      <b>{titreDe(a)}</b><span>{quandDe(a.quand)}, {a.echanges.length} message{a.echanges.length > 1 ? "s" : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : vueAnciennes ? (
              <>
                {vueAnciennes.echanges.map((x, i) => <Bulles key={i} x={x} onSource={voirSouvenir} />)}
                <div className="echo-reprendre">
                  <button type="button" className="bouton-texte" onPointerDown={(e) => e.preventDefault()} onClick={() => { oublierAncienne(vueAnciennes.id); setVueAnciennes("liste"); }}>Effacer</button>
                  <button type="button" className="bouton" onPointerDown={(e) => e.preventDefault()} onClick={() => reprendreAncienne(vueAnciennes)}>Reprendre</button>
                </div>
              </>
            ) : <>
              {!fil?.echanges.length && echo?.etat !== "pense" && (
                <p className="echo-vide">Demande-moi n'importe quoi : organiser demain, ajouter des courses, retenir quelque chose, ou juste un conseil.</p>
              )}
              {fil?.echanges.map((x, i) => <Bulles key={i} x={x} onSource={voirSouvenir} />)}
              {echo?.etat === "pense" && <>
                <p className="bulle-moi">{echo.photo && <span className="tag-photo">Photo</span>}{echo.phrase}</p>
                {echo.direct && sansMarque(echo.direct) ? <p className="echo-dit">{sansMarque(echo.direct)}</p> : (
                  <div className="echo-pense" role="status">
                    <span className="echo-points" aria-hidden="true"><i /><i /><i /></span>
                    <span>{echo.etape ?? "Echo réfléchit…"}</span>
                  </div>
                )}
              </>}
            </>}
          </div>
          {ecoute && aideVoix("")}
          {!vueAnciennes && fil && echo?.etat === "propose" && echo.restent.length > 0 && (
            <Confirmation e={echo} autre={noms[autre(proprio)]} onOui={(ks) => confirmer(echo, ks)} onNon={() => refuser(echo)}
              onRetoucher={(k, champ, valeur) => { void retoucherProposition(echo, k, champ, valeur); }}
              onModifier={() => {
                const { note: _note, ...pre } = echo.r.aConfirmer[echo.restent[0]].brouillon!;
                marquer("non");
                noter(dire(noms[proprio], "a préféré modifier ta proposition à la main."));
                annulerEcho();
                onPlusOptions(pre);
                onTexte("");
              }} />
          )}
        </div>
      )}
      {r && ouverte && !ecoute && !ecran && (
        <div className="apercu g">
          {pour ? (
            <>
              <div className="ligne-ap"><b>{pour.titre}</b><span className="tag">{pour.ou}</span></div>
              <div className="pied-ap">
                <span>Touche ✓ : je l'ajoute, sans créer de tâche.</span>
                <button type="button" className="bouton-texte" onPointerDown={(e) => e.preventDefault()} onClick={() => setTache(true)}>Plutôt une tâche</button>
              </div>
            </>
          ) : parEcho ? (
            <div className="pied-ap"><span>{entendu ? "J'ai compris ça. Corrige si besoin, puis touche ✓." : "Touche ✓ : Echo regarde, prépare, et te demande avant de changer quoi que ce soit."}</span></div>
          ) : (
            <>
              <div className="ligne-ap">
                <b>{r.titre}</b>
                {/* Ce qui a été lu dans la phrase se touche : le mot redevient du texte (V2, AU4). Le reste est la valeur par défaut. */}
                {lu("jour", libelleJour(r.jour))}
                {(r.heure || r.soir) && lu("heure", r.heure ? heureFr(r.heure) : "Ce soir")}
                {lu("qui", nomDe(noms, r.qui))}
                {r.repete && (r.lus?.repete ? lu("repete", REPETES[r.repete]) : <span className="tag">{REPETES[r.repete]}</span>)}
                {lu("niveau", NIVEAUX[n], n === 2 ? " imp" : "")}
              </div>
              <div className="pied-ap">
                <span>{entendu ? "J'ai compris ça. Corrige si besoin, puis touche ✓." : r.lus ? "Touche un mot lu pour le laisser dans le texte." : "Je comprends le jour, l'heure et pour qui."}</span>
                <button type="button" className="bouton-texte" onPointerDown={(e) => e.preventDefault()} onClick={() => { onPlusOptions(sansLus(r)); setTexte(""); }}>Plus d'options</button>
              </div>
            </>
          )}
        </div>
      )}
      {ecoute && ouverte && !ecran && aideVoix("apercu g ")}
      <div className="ajout g" ref={boite}>
        {ecoute ? <Mic size={20} strokeWidth={2.2} className="plus ecoute-ic" play />
          : <Plus size={20} strokeWidth={2.2} className="plus" autoAnimated={false} play={ouverte} />}
        <label className="vh" htmlFor="saisie-rapide">{parEcho ? "Écrire à Echo" : "Ajouter une tâche"}</label>
        <input id="saisie-rapide" ref={saisie} enterKeyHint={parEcho ? "send" : "done"} placeholder={ecoute ? "Je t'écoute…" : photo ? "Ta demande…" : echo?.etat === "propose" ? "Réponds à Echo…" : parEcho ? "Dis-moi ce qu'il faut faire…" : "Ajouter une tâche…"} value={texte}
          onChange={(e) => setTexte(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onRanger(); }} />
        {ecoute && <button type="button" className="bouton-texte arret" onClick={onFinEcoute}>Fini</button>}
        {photo ? (
          <button type="button" className="photo-jointe" aria-label="Retirer la photo" onPointerDown={(e) => e.preventDefault()} onClick={() => setPhoto(null)}>
            <img src={`data:image/jpeg;base64,${photo}`} alt="" /><X size={12} strokeWidth={3} autoAnimated={false} />
          </button>
        ) : photoArrive ? (
          <span className="photo-echo" role="status" aria-label="La photo arrive"><span className="echo-points" aria-hidden="true"><i /><i /><i /></span></span>
        ) : peutPhoto && !ecoute && (
          <button type="button" className="photo-echo" aria-label="Montrer une photo à Echo" onPointerDown={(e) => e.preventDefault()} onClick={() => choixPhoto.current?.click()}>
            <Camera size={20} strokeWidth={2.1} autoAnimated={false} />
          </button>
        )}
        <input ref={choixPhoto} type="file" accept="image/*" hidden tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; choisirPhoto(f); }} />
        <button className="envoyer" type="submit" aria-label={parEcho || photo ? "Envoyer à Echo" : "Ajouter"} disabled={(!v && !photo) || photoArrive || echo?.etat === "pense"}>
          <Check size={20} strokeWidth={2.4} autoAnimated={false} play={!!v || !!photo} />
        </button>
      </div>
    </form>
  );
}

const ETATS: Record<EtatAction, string> = { fait: "fait", propose: "à confirmer", oui: "fait", non: "pas fait", annule: "annulé" };
const garder = (e: PointerEvent) => e.preventDefault(); // le clavier reste ouvert

// V2 (EC4) : la date, l'heure ou la somme d'une proposition, à toucher pour la changer (le sélecteur de l'iPhone s'ouvre).
function Retouches({ a, onChanger }: { a: Action; onChanger: (champ: Retouche, valeur: string | number) => void }) {
  const rs = retouches(a);
  if (!rs.length) return null;
  const e = a.depuis!.entree;
  const francs = typeof e.montantFrancs === "number" ? e.montantFrancs.toFixed(2) : "";
  return (
    <div className="echo-retouches">
      {rs.includes("jour") && <label className="puce">Le <input type="date" max="2099-12-31" value={String(e.jour)} aria-label={`Changer le jour de : ${a.libelle}`} onChange={(ev) => { if (ev.target.value) onChanger("jour", ev.target.value); }} /></label>}
      {rs.includes("heure") && <label className="puce">À <input type="time" value={String(e.heure)} aria-label={`Changer l'heure de : ${a.libelle}`} onChange={(ev) => { if (ev.target.value) onChanger("heure", ev.target.value); }} /></label>}
      {rs.includes("montantFrancs") && (
        <label className="puce">CHF <input key={francs} className="echo-somme" inputMode="decimal" enterKeyHint="done" defaultValue={francs} aria-label={`Changer la somme de : ${a.libelle}`}
          onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.currentTarget.blur(); } }}
          onBlur={(ev) => {
            const n = Number(ev.target.value.replace(/[’'\s]/g, "").replace(",", "."));
            if (Number.isFinite(n) && n > 0 && n.toFixed(2) !== francs) onChanger("montantFrancs", Math.round(n * 100) / 100);
            else ev.target.value = francs;
          }} /></label>
      )}
    </div>
  );
}

// La barre de confirmation (V2, EC1, EC2). Chaque bouton dit ce qu'il fait (« Ajouter les 3 », « Enregistrer 42.50 CHF »).
// Les petites choses se confirment ensemble ; chaque grosse (argent, suppression, ce qui touche l'autre) a sa ligne et son bouton.
// Un « oui » tapé ne confirme rien : il faut toucher le bouton. « Non » laisse tout ce qui attend encore.
function Confirmation({ e, autre, onOui, onNon, onModifier, onRetoucher }: { e: Proposition; autre: string; onOui: (ks: number[]) => void; onNon: () => void; onModifier: () => void; onRetoucher: (k: number, champ: Retouche, valeur: string | number) => void }) {
  const actions = e.r.aConfirmer;
  // Lu sur une photo : une ligne et un bouton par chose trouvée, pour ne garder que les bonnes (V2, AS1).
  const parPhoto = !!e.r.photoLue && e.restent.length > 1;
  const gs = groupes(actions, e.restent, parPhoto);
  const petits = e.restent.filter((k) => actions[k]?.genre !== "gros");
  const modifier = e.restent.length === 1 && actions[e.restent[0]].brouillon
    ? <button type="button" className="bouton-texte" onPointerDown={garder} onClick={onModifier}>Modifier</button> : null;
  const non = <button type="button" className="bouton-texte" onPointerDown={garder} onClick={onNon}>{e.restent.length < actions.length ? "Non pour le reste" : "Non"}</button>;
  // Une seule ligne : un bouton plein. Plusieurs : des boutons clairs, chacun relié au texte de sa ligne
  // (deux « Ajouter » se distinguent par ce qu'ils ajoutent) ; rien ne crie plus fort qu'une autre ligne.
  const oui = (ks: number[], ligne?: string) => (
    <button type="button" className={`bouton echo-ok${ligne ? " second" : ""}`} aria-describedby={ligne} onPointerDown={garder} onClick={() => onOui(ks)}>{boutonDe(actions, ks)}</button>
  );
  const retouches1 = (k: number) => <Retouches a={actions[k]} onChanger={(champ, v) => onRetoucher(k, champ, v)} />;
  if (gs.length === 1) return <>
    {gs[0].ks.length === 1 && retouches1(gs[0].ks[0])}
    <div className="pied-ap echo-choix">{non}{modifier}{oui(gs[0].ks)}</div>
  </>;
  return (
    <div className="echo-choix-liste">
      {parPhoto && <p className="echo-trouve">{e.restent.length} choses trouvées sur la photo. Rien n'est écrit sans ton oui.</p>}
      <div className="echo-choix-rangs">
        {gs.map((g) => {
          const a = actions[g.ks[0]], ligne = `echo-ligne-${g.ks.join("-")}`;
          return (
            <div key={g.ks.join("-")} className={`echo-choix-ligne${g.gros ? " gros" : ""}`}>
              <span className="echo-ligne-texte">
                <span id={ligne}>{g.gros && <span className="tag imp">{raisonDe(a, autre)}</span>}{g.ks.length > 1 ? `${g.ks.length} petites choses` : parPhoto ? ligneDe(a) : a.libelle}</span>
                {g.ks.length === 1 && retouches1(g.ks[0])}
              </span>
              {oui(g.ks, ligne)}
            </div>
          );
        })}
      </div>
      <div className="pied-ap echo-choix">{non}{modifier}{parPhoto && petits.length > 1 && oui(petits)}</div>
    </div>
  );
}
const quandDe = (ms: number) => {
  const d = new Date(ms), auj = new Date();
  const h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === auj.toDateString() ? `aujourd'hui ${h}` : `${d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} ${h}`;
};

// Un échange : la phrase, la réponse d'Echo (et les souvenirs d'où elle vient), et ce qu'il a fait ou proposé.
function Bulles({ x, onSource }: { x: Echange; onSource: (id: string) => void }) {
  return (
    <>
      {x.moi && <p className="bulle-moi">{x.photo && <span className="tag-photo">Photo</span>}{x.moi}</p>}
      {x.echo && <p className="echo-dit">{x.echo}</p>}
      {!!x.sources?.length && (
        <p className="echo-source">
          D'après {x.sources.map((s, i) => <span key={s.id}>{i ? ", " : ""}<button type="button" className="bouton-texte" aria-label={`Ce qu'Echo sait : ${s.texte}. Le voir dans les réglages`}
            onPointerDown={(e) => e.preventDefault()} onClick={() => onSource(s.id)}>« {s.texte} »</button></span>)}
        </p>
      )}
      {x.actions?.map((a, i) => (
        <div key={i} className={`echo-action ${a.etat}`}>
          <span>
            {a.etat === "fait" || a.etat === "oui" ? "✓ " : ""}{a.texte}
            {a.etat === "propose" && !!a.deduits?.length && <small className="echo-deduit">Déduit, pas dit : {a.deduits.join(", ")}</small>}
          </span>
          <span className={`tag${a.etat === "propose" ? " imp" : ""}`}>{a.etat === "propose" ? a.raison ?? ETATS.propose : ETATS[a.etat]}</span>
        </div>
      ))}
    </>
  );
}
