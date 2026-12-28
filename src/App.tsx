import { ID_AJOUT_RAPIDE } from "./components/AjoutRapide";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast, Toaster } from "sonner";
import { BarreAjout } from "./components/BarreAjout";
import { UnMessage } from "./components/UnMessage";
import { DUREE_MESSAGE } from "./lib/messages";
import { BoutonEcho } from "./components/BoutonEcho";
import { ChampRecherche, ResultatsRecherche } from "./components/Recherche";
import { Plus, Search } from "pulsoicon-react";
import { createPortal } from "react-dom";
import { useFente } from "./lib/duo";
import { ecouterVoix, type Ecoute } from "./lib/voix";
import { vibrer } from "./lib/gestes";
import { FeuilleTache } from "./components/FeuilleTache";
import { MenuGlissant } from "./components/MenuGlissant";
import { MiseAJour } from "./components/MiseAJour";
import { RappelsCoupes } from "./components/RappelsCoupes";
import type { Compris } from "./lib/comprendre";
import type { Tache } from "./lib/types";
import { premierLancement, viderVieilleCorbeille, viderVieuxJournal } from "./data/actions";
import { baseOuverte, db, garderLesDonnees } from "./data/db";
import { initialeDe, poserReglage, useMaintenant, useNoms, useProfil, useReglage, useTaches } from "./data/hooks";
import { Bienvenue } from "./components/Bienvenue";
import { NouveauDepart } from "./components/NouveauDepart";
import { departAFaire } from "./lib/depart";
import { Connexion, InvitationSafari } from "./components/Connexion";
import { codeDuLien, dansSafariIos, oublierInvitation, useInvitation } from "./lib/invitation";
import { confirmer } from "./lib/messages";
import { ResumeMatin } from "./components/ResumeMatin";
import { estConnecte, suivre } from "./sync/moteur";
import { demarrerIcloud } from "./sync/icloud";
import { useLiveQuery } from "dexie-react-hooks";
import { autre } from "./lib/types";
import { Aujourdhui } from "./pages/Aujourdhui";
import { auJour } from "./lib/dates";
import { tachesDuJour } from "./lib/journee";
import { Bientot } from "./pages/Bientot";
import { useModulesActifs } from "./modules/registre";
import { Reglages } from "./pages/Reglages";
import { suivreOuvertures } from "./lib/ouverture";
import { Secours } from "./components/Secours";
import { HorsLigne } from "./components/HorsLigne";
import { EVT_PHOTO } from "./lib/echo/discussions";

// Un lien d'invitation (#rejoindre=…) ouvre l'accueil : le code est lu à part (src/lib/invitation.ts).
// Une notification peut ouvrir une partie d'un module (#cuisine/semaine) : la page est le module (src/lib/ouverture.ts).
const depuisAdresse = () => (codeDuLien(location.hash) ? "" : location.hash.slice(1).split("/")[0]) || "aujourdhui";
// --msg-d / --msg-g : posés seulement sur l'iPhone Duo plié, où la capsule devient une barre (src/duo.css).
const BORDS_MESSAGE = { bottom: "calc(env(safe-area-inset-bottom, 0px) + 17px)", left: "var(--msg-g, 14px)", right: "var(--msg-d, calc(env(safe-area-inset-right, 0px) + 84px))" };
const BASE = [{ id: "aujourdhui", libelle: "Aujourd'hui" }, { id: "reglages", libelle: "Réglages" }];

const ASTUCE_FOIS = "echo-astuce-fois";
export default function App() {
  const taches = useTaches();
  const noms = useNoms();
  const { actifs, masques } = useModulesActifs();
  const { proprio: proprioBrut, guideVu } = useProfil();
  const proprio = proprioBrut ?? "moi";
  const [guideFerme, setGuideFerme] = useState(false);
  // Relier le téléphone au foyer : proposé une fois à ceux qui avaient Echo avant la synchro, puis depuis les Réglages.
  const etatFoyer = useLiveQuery(async () => ({
    foyer: (await db.reglages.get("foyer"))?.valeur,
    proposee: !!(await db.reglages.get("connexionProposee"))?.valeur,
    membres: ((await db.reglages.get("membres"))?.valeur as Array<{ place: string }> | undefined) ?? [],
  }), []);
  // Dans un foyer, le rond de l'autre n'apparaît qu'une fois qu'il a rejoint.
  const autreLa = !etatFoyer?.foyer || etatFoyer.membres.some((m) => m.place === autre(proprio));
  const aProposer = !!etatFoyer && !etatFoyer.foyer && !etatFoyer.proposee;
  // Le « Nouveau départ » : une fois par téléphone, après le premier lancement (src/lib/depart.ts).
  const depart = departAFaire(useLiveQuery(async () => (await db.reglages.get("depart"))?.valeur ?? null, []));
  const [relier, setRelier] = useState(false);
  // Ouvert par un lien d'invitation : on vérifie une fois que ce téléphone n'est pas déjà dans le foyer.
  const invitation = useInvitation();
  const [libre, setLibre] = useState<string | null>(null); // le code que ce téléphone peut utiliser
  const [resteDansSafari, setResteDansSafari] = useState(false);
  const verifie = useRef<string | null>(null);
  const aUnFoyer = etatFoyer && !!etatFoyer.foyer;
  useEffect(() => {
    if (!invitation) { verifie.current = null; return; } // oublié : le même lien pourra revenir
    if (aUnFoyer === undefined || verifie.current === invitation) return;
    verifie.current = invitation;
    (aUnFoyer ? estConnecte() : Promise.resolve(false)).then((relie) => {
      if (relie) { confirmer("Ce téléphone est déjà dans le foyer."); oublierInvitation(); }
      else setLibre(invitation);
    }, () => setLibre(invitation)); // sans réponse sûre, on laisse essayer : le serveur dira si le code ne va pas
  }, [invitation, aUnFoyer]);
  const codeRecu = invitation && libre === invitation ? invitation : null;
  const accueilSafari = !!codeRecu && !resteDansSafari && dansSafariIos();
  const now = useMaintenant();
  const [page, setPage] = useState(depuisAdresse);
  const [apercu, setApercu] = useState<string | null>(null);
  const [recherche, setRecherche] = useState<string | null>(null); // null : la loupe est fermée
  const [feuille, setFeuille] = useState<{ ouverte: boolean; tache: Tache | null; pre: Compris | null }>({ ouverte: false, tache: null, pre: null });

  // La barre d'écriture, rangée derrière l'étoile Echo.
  const [barre, setBarre] = useState<"ferme" | "texte" | "voix">("ferme");
  const [texte, setTexte] = useState("");
  const saisie = useRef<HTMLInputElement>(null);
  const voix = useRef<Ecoute | null>(null);
  // V2 (EC8) : le téléphone entend-il quelqu'un parler, l'écoute est-elle bloquée (glisser vers le haut), le doigt est-il encore sur l'étoile.
  const [son, setSon] = useState({ entend: false, bloque: false, tenu: false });
  const astuceVue = useReglage("astuceEcho", false);
  const vuAstuce = () => { if (!astuceVue) poserReglage("astuceEcho", true); };
  // L'astuce passe au plus 3 fois (une par ouverture d'Echo, le compte reste sur ce téléphone), puis plus jamais.
  // Elle ne revient pas à chaque page : une fois son passage fini, elle est retirée jusqu'à la prochaine ouverture.
  const [astuceIci, setAstuceIci] = useState(() => { try { return (Number(localStorage.getItem(ASTUCE_FOIS)) || 0) < 3; } catch { return false; } });
  const astuceComptee = useRef(false);
  const montrer = () => {
    // Le focus doit partir dans le même geste que le toucher, sinon l'iPhone n'ouvre pas le clavier.
    const champ = saisie.current;
    if (champ?.form) champ.form.inert = false;
    champ?.focus({ preventScroll: true });
    setBarre("texte"); vuAstuce();
  };
  const ranger = () => {
    voix.current?.arreter(); voix.current = null;
    saisie.current?.blur();
    setBarre("ferme");
  };
  const finEcoute = () => { voix.current?.arreter(); };
  const ecouter = () => {
    vibrer(12); vuAstuce();
    setBarre("voix");
    setSon({ entend: false, bloque: false, tenu: true });
    voix.current = ecouterVoix({
      onTexte: setTexte,
      onErreur: (m) => toast(m, { duration: 6000 }),
      onSon: (entend) => setSon((x) => ({ ...x, entend })),
      onFin: () => { voix.current = null; setSon({ entend: false, bloque: false, tenu: false }); setBarre((b) => (b === "voix" ? "texte" : b)); },
    });
  };
  // Glisser l'étoile pendant qu'on parle : vers le haut, l'écoute continue sans tenir ; vers la gauche, elle s'annule (avec Annuler).
  const glisserVoix = (sens: "haut" | "gauche") => {
    const v = voix.current;
    if (!v) return;
    if (sens === "haut") { v.bloquer(); setSon((x) => ({ ...x, bloque: true })); return; }
    const avant = texte;
    v.annuler();
    toast("Dictée annulée.", { duration: 6000, ...(avant.trim() ? { action: { label: "Annuler", onClick: () => setTexte(avant) } } : {}) });
  };
  useEffect(() => { document.documentElement.classList.toggle("barre-ouverte", barre !== "ferme"); }, [barre]);
  // Une photo choisie depuis un module : la barre d'Echo s'ouvre, la photo y est déjà (V2, AS1).
  useEffect(() => {
    const ouvrirBarre = () => setBarre((b) => (b === "ferme" ? "texte" : b));
    window.addEventListener(EVT_PHOTO, ouvrirBarre);
    return () => window.removeEventListener(EVT_PHOTO, ouvrirBarre);
  }, []);
  useEffect(() => {
    if (barre === "ferme") return;
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") ranger(); };
    // Toucher la page range la barre quand elle est vide.
    const ailleurs = (e: PointerEvent) => {
      const c = e.target as Element;
      if (!texte.trim() && barre !== "voix" && c.closest(".scene") && !c.closest(".capsule, .barre-bas")) ranger();
    };
    addEventListener("keydown", echap); addEventListener("pointerdown", ailleurs);
    return () => { removeEventListener("keydown", echap); removeEventListener("pointerdown", ailleurs); };
  });

  const [baseOk, setBaseOk] = useState(true);
  useEffect(() => {
    baseOuverte().then((ok) => { setBaseOk(ok); if (ok) { premierLancement().catch(() => {}); garderLesDonnees(); viderVieilleCorbeille().catch(() => {}); viderVieuxJournal().catch(() => {}); suivre(); demarrerIcloud(); } });
  }, []);
  useEffect(() => suivreOuvertures(), []);
  useEffect(() => {
    const suivre = () => setPage(depuisAdresse());
    addEventListener("hashchange", suivre);
    addEventListener("popstate", suivre);
    return () => { removeEventListener("hashchange", suivre); removeEventListener("popstate", suivre); };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("feuille-ouverte", feuille.ouverte); }, [feuille.ouverte]);

  const aller = (id: string) => {
    setRecherche(null);
    if (id !== page) {
      // Changer de module ne laisse pas de trace dans l'historique : le geste retour de l'iPhone
      // (glisser depuis le bord gauche) ne saute plus d'un module à l'autre au hasard.
      history.replaceState(null, "", "#" + id);
      document.querySelector(".defile")?.scrollTo(0, 0);
    } else dispatchEvent(new CustomEvent("echo-retour", { detail: "debut" })); // rechoisir la page ouverte ramène à son début (sommaire des Réglages)
    setPage(id);
  };
  const ouvrir = (t: Tache | null, pre: Compris | null = null) => setFeuille({ ouverte: true, tache: t, pre });

  const id = apercu ?? page;
  const module = actifs.find((m) => m.id === id);
  const vue = module ?? BASE.find((p) => p.id === id) ?? BASE[0];
  const bienvenue = proprioBrut !== undefined && (proprioBrut === null || (!guideVu && !guideFerme));
  // Ce qui passe par-dessus la page (guide, nouveau départ, relier le foyer) : l'astuce attend que ce soit fermé.
  const departVisible = !accueilSafari && !bienvenue && !!proprioBrut && baseOk && !!depart && !(relier || (guideVu && aProposer) || codeRecu);
  const relierVisible = !accueilSafari && !bienvenue && !!proprioBrut && !!(relier || (guideVu && aProposer) || codeRecu);
  const astuceVisible = !astuceVue && astuceIci && !accueilSafari && !bienvenue && !departVisible && !relierVisible && !feuille.ouverte && barre === "ferme";
  useEffect(() => {
    if (!astuceVisible) return;
    // Comptée une fois par ouverture, et seulement quand elle se voit vraiment ; le minuteur ne part qu'à ce moment-là.
    if (!astuceComptee.current) { astuceComptee.current = true; try { localStorage.setItem(ASTUCE_FOIS, String((Number(localStorage.getItem(ASTUCE_FOIS)) || 0) + 1)); } catch { /* rien */ } }
    const m = window.setTimeout(() => setAstuceIci(false), 9000);
    return () => clearTimeout(m);
  }, [astuceVisible]);
  const liste = taches ?? [];
  const reste = tachesDuJour(liste, now).ouvertes.length;
  // La date s'écrit en court (« ven. 27 nov. ») : elle tient sur une ligne à côté de la salutation ou d'un bouton de module.
  const dCourt = now.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  const salut = now.getHours() < 5 ? "Bonne nuit" : now.getHours() < 18 ? "Bonjour" : "Bonsoir";

  // Les boutons du haut de page. Sur l'iPhone Duo plié, ils se posent dans la barre (src/duo.css), avec un + pour la journée.
  const fente = useFente();
  const outils = <>
    {vue.id === "aujourdhui" && taches && <ResumeMatin taches={liste} noms={noms} proprio={proprio} now={now} modules={actifs} />}
    {/* La place d'un module dans l'en-tête : il y pose un petit bouton (« Au magasin » pour Cuisine). */}
    <span id="entete-module" />
    {fente && vue.id === "aujourdhui" && taches && <button type="button" className="pilule-entete" onClick={() => { const c = document.getElementById(ID_AJOUT_RAPIDE); if (c) { c.focus(); c.scrollIntoView({ block: "center" }); } else ouvrir(null, { titre: "", jour: auJour(0, now), heure: "", qui: proprio, repete: "", niveau: null }); }}><Plus size={17} strokeWidth={2.4} />Ajouter une tâche</button>}
    <button type="button" className="loupe-ouvrir" aria-label="Chercher dans Echo" onClick={() => setRecherche("")}><Search size={20} strokeWidth={2} /></button>
  </>;

  return (
    <>
      <MenuGlissant
        entrees={[{ id: "aujourdhui", libelle: "Aujourd'hui", pastille: reste }, ...actifs.map((m) => ({ id: m.id, libelle: m.libelle, bientot: m.etat === "bientot" }))]}
        active={page} nom={noms[proprio]} initiale={initialeDe(noms, proprio)}
        onChoisir={aller} onApercu={setApercu} onOuvert={ranger}
        echo={<BoutonEcho ouverte={barre !== "ferme"} ecoute={barre === "voix"} onToucher={() => (barre === "ferme" ? montrer() : ranger())} onMaintenir={ecouter}
          onGlisser={glisserVoix} onLacher={() => setSon((x) => (x.tenu ? { ...x, tenu: false } : x))} />}
      >
        <main className="cadre">
          <header className="entete">
            {recherche !== null ? <ChampRecherche valeur={recherche} onValeur={setRecherche} onFermer={() => setRecherche(null)} /> : <>
            <div>
              <div className="date">{vue.id === "aujourdhui" ? `${salut} ${noms[proprio]}, ${dCourt}` : dCourt.replace(/^./, (c) => c.toUpperCase())}</div>
              <h1 className="page-titre" key={vue.id}>{vue.libelle}</h1>
            </div>
            <div className="entete-droite">
              {fente ? createPortal(outils, fente) : outils}
              <a className="duo" href="#reglages" aria-label={autreLa ? `${initialeDe(noms, proprio)} ${initialeDe(noms, autre(proprio))} : ${noms[proprio]} et ${noms[autre(proprio)]}, profils du foyer` : `${initialeDe(noms, proprio)} : ${noms[proprio]}, ton profil`} onClick={(e) => { e.preventDefault(); aller("reglages"); }}>
                <i className={proprio}>{initialeDe(noms, proprio)}</i>{autreLa && " " /* « D S » : le nom lu commence par les lettres affichées (commande vocale) */}{autreLa && <i className={autre(proprio)}>{initialeDe(noms, autre(proprio))}</i>}
              </a>
            </div>
            </>}
          </header>
          <HorsLigne />
          {page === "aujourdhui" && <RappelsCoupes />}
          {recherche !== null ? (
            <ResultatsRecherche taches={liste} q={recherche} noms={noms} now={now} onOuvrir={(t) => ouvrir(t)} onExemple={setRecherche} />
          ) : <Secours key={vue.id}>
          <div className="cadre arrivee">
            {!baseOk ? <BaseFermee /> : taches === undefined ? <Squelette />
              : module ? (module.Page && module.etat === "construit" ? <Suspense fallback={<Squelette />}><module.Page noms={noms} proprio={proprio} now={now} aller={aller} ouvrir={(t) => ouvrir(t)} creer={(p) => ouvrir(null, { titre: "", jour: p.jour, heure: p.heure ?? "", qui: proprio, repete: "", niveau: null })} /></Suspense> : <Bientot module={module} onAller={aller} />)
              : vue.id === "reglages" ? <Reglages taches={liste} noms={noms} masques={masques} proprio={proprio} onGuide={() => setGuideFerme(false)} onRelier={() => setRelier(true)} />
              : <Aujourdhui taches={liste} noms={noms} proprio={proprio} now={now} modules={actifs} onOuvrir={(t) => ouvrir(t)} onAller={aller} onCreer={(pre) => ouvrir(null, pre ?? { titre: "", jour: auJour(0, now), heure: "", qui: proprio, repete: "", niveau: null })}
                  pasRelie={!!etatFoyer && !etatFoyer.foyer && etatFoyer.proposee} onRelier={() => setRelier(true)} />}
          </div>
          </Secours>}
        </main>
      </MenuGlissant>

      {astuceVisible && <span className="astuce" aria-hidden="true">Touche pour écrire, maintiens pour parler</span>}
      <BarreAjout noms={noms} proprio={proprio} ouverte={barre !== "ferme"} ecoute={barre === "voix"} voix={son} texte={texte} saisie={saisie}
        onTexte={setTexte} onRanger={ranger} onFinEcoute={finEcoute} onPlusOptions={(pre) => { ranger(); ouvrir(null, pre); }} />
      <FeuilleTache {...feuille} noms={noms} proprio={proprio} onFermer={() => setFeuille((f) => ({ ...f, ouverte: false }))} />
      <MiseAJour />
      {!accueilSafari && bienvenue && <Bienvenue noms={noms} proprio={proprioBrut} codeRecu={codeRecu} onFini={() => setGuideFerme(true)} />}
      {departVisible && proprioBrut && (
        <NouveauDepart noms={noms} proprio={proprioBrut} actifs={actifs} now={now} onRelier={() => setRelier(true)} onFini={() => aller("aujourdhui")} />
      )}
      {!accueilSafari && !bienvenue && proprioBrut && (relier || (guideVu && aProposer) || codeRecu) && (
        <Connexion key={codeRecu ?? ""} prenom={noms[proprioBrut]} proprio={proprioBrut} rejoindreSeulement={!!etatFoyer?.foyer} demanderPrenom codeRecu={codeRecu} onFini={() => { setRelier(false); poserReglage("connexionProposee", true); }}
          onPlusTard={() => { setRelier(false); poserReglage("connexionProposee", true); }} />
      )}
      {accueilSafari && codeRecu && <InvitationSafari code={codeRecu} onIci={() => setResteDansSafari(true)} />}
      {/* Les messages (avec Annuler) prennent la place de la barre rangée, à gauche de la capsule. */}
      <UnMessage />
      <Toaster position="bottom-center" offset={BORDS_MESSAGE} mobileOffset={BORDS_MESSAGE} toastOptions={{ unstyled: true, classNames: { toast: "message" }, duration: DUREE_MESSAGE }} />
    </>
  );
}

// Pendant le chargement : la silhouette de la page, pas une roue qui tourne.
function Squelette() {
  return (
    <div className="squelette" aria-busy="true" aria-label="Chargement">
      <i className="s-phrase" /><i className="s-carte grande" /><i className="s-carte" />
    </div>
  );
}

// Le stockage du téléphone refuse de s'ouvrir : on le dit, avec le geste qui débloque.
function BaseFermee() {
  return (
    <section className="g vide" role="alert">
      <h2>Echo n'arrive pas à ouvrir tes données</h2>
      <p>Ouvre Echo depuis l'écran d'accueil (pas en navigation privée) et vérifie qu'il reste de la place sur le téléphone.</p>
      <div className="rangee centre"><button className="bouton" onClick={() => location.reload()}>Réessayer</button></div>
    </section>
  );
}
