import { useEffect, useState } from "react";
import { confirmer, echecEcriture, quandFait } from "../lib/messages";
import { Bell, Calendar, CalendarDays, ChevronLeft, ChevronRight, HardDrive, House, LayoutGrid, RefreshCw, ShoppingBasket, SlidersHorizontal, Sparkles, Users, Wallet } from "pulsoicon-react";
import { toast } from "sonner";
import { autre, type Noms, type Personne, type Tache } from "../lib/types";
import { effacerExemples, remettre, remettreExemples, toutEffacer } from "../data/actions";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../data/db";
import { marquerGuide, poserReglage, useMaintenant, useNoms, useProfil, useReglage } from "../data/hooks";
import { CodeInvitation } from "../components/Connexion";
import { SectionIcloud } from "../components/Icloud";
import { SectionTrajets } from "../components/Trajets";
import { EtatEcho } from "../components/EtatEcho";
import { changements, useEnAttente } from "../sync/file";
import { partagerFichiers } from "../lib/partage";
import { fichiersBudget } from "../modules/budget/export";
import { annulables, annulerDuJournal, DUREE_RETOUR } from "../lib/echo/retour";
import { NOUVEAUTES } from "../lib/echo/nouveautes";
import { estConnecte, inviter, type Foyer, type Membre } from "../sync/moteur";
import { useLivre } from "../lib/duo";
import { MODULES, basculerModule, useModulesActifs } from "../modules/registre";
import { exporter, importer, preparerSauvegarde } from "../data/sauvegarde";
import { COUPES, RAPPELS_DEFAUT, SOIR_DEFAUT, envoyerTest, jourRepas, reglerRappels, soirDe, suivreRepas, type Rappels } from "../data/rappels";
import { VERSION, mettreAJour, pendant, useMiseAJour } from "../data/miseAJour";
import type { Manque } from "../lib/echo/outils";
import { aProposDe, modifierSouvenir, oublier, retenir, type Refus } from "../lib/echo/memoire";
import { MAX_SOUVENIR, MAX_SOUVENIRS } from "../../supabase/functions/_shared/echo-outils";
import { INTERRUPTEUR } from "../lib/gestes";
import { poserVerre, verreOpaque } from "../lib/verre";
import { finirOuverture, lireOuverture } from "../lib/ouverture";
import { REGLAGE_MOMENTS } from "../lib/momentsLibres";

type Theme = "foyer" | "echo" | "notifications" | "agenda" | "modules" | "app";
// Un module construit peut avoir sa propre sous-page : sa ligne arrive dans le sommaire, à son nom.
// Avant « Tout effacer » : chaque module retire ce qu'il garde ailleurs (les photos des papiers sur le serveur). Une panne n'empêche pas d'effacer.
// « Tout effacer » : chaque module prépare d'abord (rien ne change s'il échoue), puis les tables sont vidées,
// puis chaque module finit hors du téléphone (photos des papiers sur le serveur).
async function toutEffacerPartout() {
  const ensuite = await Promise.all(MODULES.map((m) => m.avantToutEffacer?.().catch(() => undefined)));
  await toutEffacer();
  await Promise.all(ensuite.map((f) => f?.().catch(() => {})));
}
const avecReglages = (masques: string[]) => MODULES.filter((m) => m.etat === "construit" && m.Reglages && !masques.includes(m.id));

// Réglages : un sommaire de 6 lignes qui disent leur état, et un toucher ouvre la page du thème.
// Le retour : le bouton « Réglages », ou glisser vers la droite (le menu envoie « echo-retour »).
// Rien n'est écrit dans l'historique du navigateur : le geste retour de l'iPhone n'a ainsi rien à « rejouer ».
export function Reglages(props: { taches: Tache[]; noms: Noms; masques: string[]; proprio: Personne; onGuide: () => void; onRelier: () => void }) {
  const [theme, setTheme] = useState<Theme | string | null>(null);
  const livre = useLivre();
  const relie = !!useReglage<Foyer | null>("foyer", null);
  const now = useMaintenant();
  const haut = () => document.querySelector(".defile")?.scrollTo(0, 0);
  const ouvrir = (t: Theme | string) => { setTheme(t); if (!livre) haut(); };
  const fermer = () => { setTheme(null); haut(); };
  // Ouvert depuis ailleurs (« d'après : … » sous une réponse d'Echo, V2 EC9) : « reglages/echo » ouvre la page d'Echo.
  useEffect(() => {
    const prendre = () => { const p = lireOuverture("reglages"); if (p && (p in TITRES || avecReglages(props.masques).some((m) => m.id === p))) setTheme(p); finirOuverture("reglages"); };
    prendre();
    addEventListener("echo-ouvrir", prendre);
    return () => removeEventListener("echo-ouvrir", prendre);
  }, [props.masques]);
  useEffect(() => {
    if (!theme) return;
    const retour = () => { setTheme(null); haut(); };
    addEventListener("echo-retour", retour);
    return () => removeEventListener("echo-retour", retour);
  }, [theme]);

  const { taches, noms, masques, proprio, onGuide, onRelier } = props;
  // iPhone Duo ouvert en paysage : le sommaire reste sur la page de gauche, le thème choisi est à droite (le foyer pour commencer).
  const vu = theme ?? (livre ? "foyer" : null);
  const module = avecReglages(masques).find((m) => m.id === vu);
  return (
    <>
    {(livre || !vu) && <div className="volet v-g"><Sommaire {...props} onOuvrir={ouvrir} ouvert={livre ? vu : null} /></div>}
    {vu && <div className="volet v-d" key={vu}><div className="reglage-page">
      {!livre && <button type="button" className="retour" onClick={fermer}><ChevronLeft size={20} strokeWidth={2.2} />Réglages</button>}
      <h2 className="reglage-titre">{module?.libelle ?? TITRES[vu as Theme]}</h2>
      {module?.Reglages && <module.Reglages noms={noms} proprio={proprio} now={now} aller={() => {}} ouvrir={() => {}} />}
      {vu === "foyer" && <SectionFoyer noms={noms} proprio={proprio} onRelier={onRelier} />}
      {vu === "echo" && <SectionEcho autre={noms[autre(proprio)]} />}
      {vu === "notifications" && <SectionNotifications noms={noms} proprio={proprio} />}
      {vu === "agenda" && <><SectionMomentsLibres autre={noms[autre(proprio)]} /><SectionTrajets /><SectionIcloud relie={relie} /></>}
      {vu === "modules" && <SectionModules masques={masques} />}
      {vu === "app" && <SectionApp taches={taches} onGuide={onGuide} toi={noms[proprio]} />}
    </div></div>}
    </>
  );
}

// « Mettre à jour Echo » : un toucher va chercher la nouvelle version, l'installe et recharge l'app.
// Juste sous les thèmes du sommaire, pour ne plus avoir à fermer et rouvrir Echo quand une version vient d'être mise en ligne.
function LigneMiseAJour() {
  const maj = useMiseAJour();
  const [recherche, setRecherche] = useState(false);
  const occupe = recherche || maj.enCours;
  const lancer = async () => {
    if (occupe) return;
    setRecherche(true);
    let r: Awaited<ReturnType<typeof mettreAJour>> = "erreur";
    try { r = await mettreAJour(); } catch { /* on le dit plus bas */ }
    if (r === "recharge") return; // la page se recharge : la ligne reste sur « Un instant… »
    setRecherche(false);
    if (r === "a-jour") toast("Echo est à jour", { description: `Version du ${VERSION}` });
    else if (r === "telecharge") toast("La nouvelle version se télécharge", { description: "Un bandeau apparaîtra en haut quand elle sera prête." });
    else if (r === "hors-ligne") toast("Pas de réseau. Réessaie quand le téléphone est connecté.");
    else toast("La mise à jour n'a pas abouti. Réessaie dans un instant.");
  };
  return (
    <nav className="g sommaire" aria-label="Mise à jour">
      <button type="button" className="sommaire-ligne" onClick={lancer} aria-busy={occupe} aria-disabled={occupe}>
        <span className="sommaire-ico"><RefreshCw size={19} strokeWidth={2} play={occupe} /></span>
        <span className="sommaire-txt">
          <b>{occupe ? "Un instant…" : "Mettre à jour Echo"}</b>
          <small>{maj.enCours ? "Installation de la nouvelle version" : recherche ? "Recherche d'une nouvelle version" : maj.disponible ? "Une nouvelle version est prête" : `Version du ${VERSION}`}</small>
        </span>
        {maj.disponible && !occupe && <span className="pastille-maj" aria-hidden="true" />}
      </button>
    </nav>
  );
}

// L'icône d'un module dans le sommaire : la même que sa tuile de l'accueil (les curseurs pour un module sans icône connue).
const ICONE_MODULE: Record<string, typeof Users> = { planning: CalendarDays, cuisine: ShoppingBasket, maison: House, budget: Wallet };

const TITRES: Record<Theme, string> = { foyer: "Foyer", echo: "Echo", notifications: "Notifications", agenda: "Agenda", modules: "Modules", app: "Données et app" };

function Sommaire({ taches, noms, masques, proprio, onOuvrir, ouvert }: { ouvert: string | null; taches: Tache[]; noms: Noms; masques: string[]; proprio: Personne; onOuvrir: (t: Theme | string) => void }) {
  const foyer = useReglage<Foyer | null>("foyer", null);
  const membres = useReglage<Membre[]>("membres", []);
  const r = useReglage<Rappels>("rappels", RAPPELS_DEFAUT);
  const icloud = useReglage("icloud", false);
  const assistant = useReglage("assistantEcho", true);
  const codeEcho = useReglage<string>("codeEcho", "").trim();
  const lautre = noms[proprio === "moi" ? "elle" : "moi"];
  const affiches = MODULES.filter((m) => !masques.includes(m.id)).length;
  const nb = taches.length;
  const attente = useEnAttente();

  const lignes: Array<{ id: Theme; Icone: typeof Users; etat: string }> = [
    { id: "foyer", Icone: Users, etat: !foyer ? "Seulement sur ce téléphone" : membres.length > 1 ? membres.map((m) => m.prenom).join(" et ") : `Invite ${lautre}` },
    { id: "echo", Icone: Sparkles, etat: !assistant ? "Éteint, l'app comprend seule" : codeEcho || foyer ? "Regarde, prépare, te demande" : "Relie le foyer ou mets le code" },
    { id: "notifications", Icone: Bell, etat: !foyer || !r.actif ? "Éteintes sur ce téléphone" : r.matin ? `Allumées, résumé à ${r.matin.replace(":", " h ")}` : "Allumées" },
    { id: "agenda", Icone: Calendar, etat: icloud ? "Relié à iCloud" : "iCloud pas relié" },
    { id: "modules", Icone: LayoutGrid, etat: `${affiches} affiché${affiches > 1 ? "s" : ""} sur ${MODULES.length}` },
    { id: "app", Icone: HardDrive, etat: foyer && attente ? changements(attente) : `${nb} tâche${nb > 1 ? "s" : ""}, état, sauvegarde, affichage` },
  ];
  return (
    <>
      <nav className="g sommaire" aria-label="Réglages">
        {lignes.map(({ id, Icone, etat }) => (
          <button key={id} type="button" className="sommaire-ligne" aria-current={ouvert === id ? "true" : undefined} onClick={() => onOuvrir(id)}>
            <span className="sommaire-ico"><Icone size={19} strokeWidth={2} /></span>
            <span className="sommaire-txt"><b>{TITRES[id]}</b><small>{etat}</small></span>
            <ChevronRight size={18} strokeWidth={2} className="sommaire-chev" />
          </button>
        ))}
      </nav>
      <LigneMiseAJour />
      {avecReglages(masques).length > 0 && <>
        <span className="lab sommaire-groupe" id="lab-reglages-modules">Modules</span>
        <nav className="g sommaire" aria-labelledby="lab-reglages-modules">
          {avecReglages(masques).map((m) => {
            const Icone = ICONE_MODULE[m.id] ?? SlidersHorizontal;
            return (
              <button key={m.id} type="button" className="sommaire-ligne" aria-current={ouvert === m.id ? "true" : undefined} onClick={() => onOuvrir(m.id)}>
                <span className="sommaire-ico"><Icone size={19} strokeWidth={2} /></span>
                <span className="sommaire-txt"><b>{m.libelle}</b><small>{m.resume}</small></span>
                <ChevronRight size={18} strokeWidth={2} className="sommaire-chev" />
              </button>
            );
          })}
        </nav>
      </>}
      <p className="note-donnees">Icônes : PulsoIcon (licence ISC).</p>
    </>
  );
}

// Notifications : « Le matin » (le soleil de l'accueil) et les rappels envoyés par le serveur, au même endroit.
export function SectionNotifications({ noms, proprio }: { noms: Noms; proprio: Personne }) {
  const resume = useReglage("resumeMatin", true);
  const pointSoir = useReglage("pointSoir", true);
  const semaine = useReglage("semaineDimanche", true);
  const relie = !!useReglage<Foyer | null>("foyer", null);
  return (
    <>
      <section className="g reglages">
        <span className="lab">Sur l'accueil</span>
        <label className="module-ligne">
          <span><b>Résumé du matin</b><small>Le petit soleil en haut de l'accueil : ta journée, celle de {noms[proprio === "moi" ? "elle" : "moi"]}, et ce qui arrive dans la semaine.</small></span>
          <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={resume} onChange={() => poserReglage("resumeMatin", !resume)} />
        </label>
        <label className="module-ligne">
          <span><b>Le point du soir</b><small>Une carte le soir sur l'accueil : ce qui est fait, « Tout à demain » en un geste, et la dépense du jour. À l'heure du point du soir des rappels, 20 h 30 sinon.</small></span>
          <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={pointSoir} onChange={() => poserReglage("pointSoir", !pointSoir)} />
        </label>
        <label className="module-ligne">
          <span><b>La semaine à venir</b><small>Le dimanche, une ligne sur l'accueil propose de regarder la semaine qui vient à deux : le travail, vos moments libres, ce qui coince. « Passer » la range jusqu'au dimanche suivant.</small></span>
          <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={semaine} onChange={() => poserReglage("semaineDimanche", !semaine)} />
        </label>
      </section>
      <SectionRappels relie={relie} />
    </>
  );
}

function SectionModules({ masques }: { masques: string[] }) {
  return (
    <section className="g reglages">
      <p>Chaque partie de l'app est un module. Masque ceux dont vous ne vous servez pas : ils disparaissent du menu et de l'accueil.</p>
      <div className="modules">
        {MODULES.map((m) => {
          const actif = !masques.includes(m.id);
          return (
            <label key={m.id} className="module-ligne">
              <span><b>{m.libelle}</b><small>{m.etat === "bientot" ? "Pas encore construit. " : ""}{m.resume}</small></span>
              <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={actif} onChange={() => basculerModule(m.id, masques).then(() => { if (m.id === "cuisine") suivreRepas().catch(() => {}); })} />
            </label>
          );
        })}
      </div>
    </section>
  );
}

// Données et app : la sauvegarde, les exemples, tout effacer, l'affichage (verre plus opaque), le guide et les mises à jour.
// La corbeille : ce qui a été effacé depuis moins de 30 jours, par qui et quand, avec « Remettre ».
function Corbeille({ toi }: { toi: string }) {
  const effaces = useLiveQuery(() => db.corbeille.orderBy("quand").reverse().toArray(), [], []);
  const ilYA = (quand: number) => { const j = Math.floor((Date.now() - quand) / 86400_000); return j < 1 ? "aujourd'hui" : j === 1 ? "hier" : `il y a ${j} jours`; };
  const [enCours, setEnCours] = useState<string | null>(null);
  // Remettre : la phrase arrive une fois la tâche vraiment revenue ; sinon on dit pourquoi.
  const remettreIci = async (id: string) => {
    if (enCours) return;
    setEnCours(id);
    try {
      if (await remettre(id)) confirmer("Remis dans tes tâches");
      else confirmer((await db.taches.get(id)) ? "Déjà remise dans tes tâches" : "Elle n'est plus dans la corbeille");
    } catch (err) { toast(echecEcriture(err), { duration: 7000 }); }
    finally { setEnCours(null); }
  };
  return (
    <section className="g reglages">
      <span className="lab">Corbeille</span>
      {!effaces.length ? <p>Rien dans la corbeille. Ce que tu effaces y reste 30 jours, le temps de changer d'avis.</p> : (
        <ul className="corbeille">
          {effaces.map((e) => (
            <li key={e.id}>
              <span><b>{e.tache.titre}</b><small>Effacé {e.par ? `par ${e.par === toi ? "toi" : e.par}, ` : ""}{ilYA(e.quand)}</small></span>
              <button className="bouton second" disabled={!!enCours} onClick={() => remettreIci(e.id)}>Remettre</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SectionApp({ taches, onGuide, toi }: { taches: Tache[]; onGuide: () => void; toi: string }) {
  const [sur, setSur] = useState(false);
  const [occupe, setOccupe] = useState(false); // exemples ou « Tout effacer » en cours : pas de deuxième toucher
  const [opaque, setOpaque] = useState(verreOpaque);
  useEffect(() => { preparerSauvegarde().catch(() => {}); }, []); // les photos des papiers de l'autre, avant « Faire une sauvegarde »
  const nb = taches.length;
  const relie = !!useReglage<Foyer | null>("foyer", null);
  const budget = useModulesActifs().actifs.some((m) => m.id === "budget");
  // Le Budget en deux fichiers CSV, préparés d'avance (et refaits à chaque changement du budget) :
  // l'iPhone n'ouvre la feuille de partage que si elle suit le toucher, sans lecture de la base entre les deux.
  const csv = useLiveQuery(() => (budget ? fichiersBudget().catch(() => null) : null), [budget]);
  const exporterBudget = () => {
    if (!csv) { toast("L'export se prépare encore. Réessaie dans un instant."); return; }
    partagerFichiers(csv, "Budget Echo").then((parti) => { if (parti) confirmer("Budget exporté"); }).catch(() => toast("L'export n'a pas abouti. Réessaie.", { duration: 7000 }));
  };
  return (
    <>
      <EtatEcho />
      <section className="g reglages">
        <span className="lab">Tes données</span>
        <p>{nb} tâche{nb > 1 ? "s" : ""} enregistrée{nb > 1 ? "s" : ""} sur cet appareil.{relie ? " Tâches et horaires sont aussi gardés dans votre foyer ; les photos des tâches restent sur ce téléphone, celles des papiers vont aussi dans le foyer." : " Rien n'est envoyé ailleurs tant que le téléphone n'est pas relié au foyer."} Une sauvegarde de temps en temps ne fait pas de mal.</p>
        <div className="rangee">
          <button className="bouton" onClick={() => exporter().catch((err) => toast(echecEcriture(err).replace("Pas enregistré", "La sauvegarde n'a pas pu être préparée"), { duration: 7000 }))}>Faire une sauvegarde</button>
          <label className="bouton second">Récupérer une sauvegarde
            <input type="file" accept="application/json,.json" className="vh" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pendant(() => importer(f)).catch(() => toast("La sauvegarde n'a pas pu être lue. Rien n'a changé.", { duration: 7000 })); }} /></label>
        </div>
        <p className="aide-champ">La sauvegarde est un fichier qui garde tout : tâches, horaires, Cuisine, Maison, Budget et photos. Sur iPhone, choisis « Enregistrer dans Fichiers » pour la garder. La récupérer ajoute ce qui manque{relie ? " chez vous deux" : " sur ce téléphone"}, même ce qui a été effacé depuis, sans rien remplacer (seule une ligne du Budget encore vide prend le montant du fichier).</p>
        {budget && <>
          <div className="rangee"><button className="bouton second" onClick={exporterBudget}>Exporter le budget en tableur</button></div>
          <p className="aide-champ">Deux fichiers CSV à ouvrir dans Numbers ou Excel : les dépenses, et les postes avec ce qu'ils pèsent ce mois-ci. Une copie à lire, pas une sauvegarde.</p>
        </>}
        <div className="rangee">
          {taches.some((t) => t.ex)
            ? <button className="bouton second" disabled={occupe} onClick={() => { setOccupe(true); quandFait(effacerExemples(), "Exemples effacés", "Pas effacé. Réessaie.").finally(() => setOccupe(false)); }}>Effacer les exemples</button>
            : <button className="bouton second" disabled={occupe} onClick={() => { setOccupe(true); quandFait(remettreExemples(), "Exemples remis").finally(() => setOccupe(false)); }}>Remettre les exemples</button>}
          <button className={`bouton danger${sur ? " sur" : ""}`} onClick={() => {
            if (!sur) { setSur(true); setTimeout(() => setSur(false), 4000); return; }
            setSur(false); setOccupe(true);
            quandFait(toutEffacerPartout(), "Tout est effacé", "Pas effacé. Rien n'a changé. Réessaie.").finally(() => setOccupe(false));
          }} disabled={occupe}>{occupe ? "Un instant…" : sur ? "Touche encore pour confirmer" : relie ? "Tout effacer, pour vous deux" : "Tout effacer"}</button>
        </div>
      </section>
      <Corbeille toi={toi} />
      <section className="g reglages">
        <span className="lab">Affichage</span>
        <label className="module-ligne">
          <span><b>Verre plus opaque</b><small>Les cartes deviennent blanches au lieu de laisser voir le fond : le texte se lit mieux, en plein soleil aussi. Seulement sur ce téléphone.</small></span>
          <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={opaque} onChange={() => { poserVerre(!opaque); setOpaque(!opaque); }} />
        </label>
      </section>
      <section className="g reglages">
        <span className="lab">Le guide</span>
        <div className="rangee"><button className="bouton second" onClick={() => { marquerGuide(false); onGuide(); }}>Revoir le guide</button></div>
      </section>
      <section className="g reglages">
        <span className="lab">Mises à jour</span>
        <p>Echo cherche les nouvelles versions tout seul et les installe quand tu quittes l'app, sauf si tu étais en train d'écrire. Pour en prendre une tout de suite, touche « Mettre à jour Echo » en haut des Réglages.</p>
      </section>
    </>
  );
}

// Le foyer : qui en fait partie, et un code pour inviter l'autre. Les prénoms ne se changent pas ici.
export function SectionFoyer({ noms, proprio, onRelier }: { noms: Noms; proprio: Personne; onRelier: () => void }) {
  const foyer = useReglage<Foyer | null>("foyer", null);
  const membres = useReglage<Membre[]>("membres", []);
  const [connecte, setConnecte] = useState(true);
  const [code, setCode] = useState("");
  const [occupe, setOccupe] = useState(false);
  useEffect(() => { if (foyer) estConnecte().then(setConnecte); }, [foyer]);
  const lautre = noms[proprio === "moi" ? "elle" : "moi"];

  if (!foyer) return (
    <section className="g reglages">
      <p>Echo est seulement sur ce téléphone. Relie-le au foyer pour partager tâches et horaires avec {lautre}.</p>
      <div className="rangee"><button className="bouton" onClick={onRelier}>Relier ce téléphone</button></div>
    </section>
  );
  const seul = membres.length < 2;
  return (
    <section className="g reglages">
      {membres.length > 0 && <div className="membres">{membres.map((m) => <span key={m.userId}><i className={m.place}>{(m.prenom[0] || "?").toUpperCase()}</i>{m.prenom}{m.place === proprio ? " (toi)" : ""}</span>)}</div>}
      {!connecte ? <>
        <p>Ce téléphone n'est plus relié : les changements attendent ici. Crée un code sur l'autre téléphone, puis entre-le ici.</p>
        <div className="rangee"><button className="bouton" onClick={onRelier}>Entrer un code</button></div>
      </> : seul ? <>
        <p>Invite {lautre} : envoie-lui le lien, qui ouvre Echo avec le code, ou seulement le code à écrire dans Echo.</p>
        {code ? <CodeInvitation code={code} /> : (
          <div className="rangee"><button className="bouton" disabled={occupe} onClick={async () => {
            setOccupe(true);
            try { setCode(await inviter()); } catch (e) { toast(e instanceof Error ? e.message : "Ça n'a pas marché."); }
            setOccupe(false);
          }}>{occupe ? "Un instant…" : "Créer un code d'invitation"}</button></div>
        )}
      </> : <p>Tout ce que l'un ajoute ou termine arrive chez l'autre, avec un petit message.</p>}
    </section>
  );
}

// Les rappels : une notification à l'heure d'une tâche, le résumé du matin, le point du soir et les repas. Le serveur d'Echo les envoie.
const JOURS_REPAS: Array<[number | "non", string]> = [[0, "Dimanche"], [1, "Lundi"], [2, "Mardi"], [3, "Mercredi"], [4, "Jeudi"], [5, "Vendredi"], [6, "Samedi"], ["non", "Jamais"]];
function SectionRappels({ relie }: { relie: boolean }) {
  const r = useReglage<Rappels>("rappels", RAPPELS_DEFAUT);
  const coupes = useReglage<string | null>(COUPES, null);
  const cuisine = useModulesActifs().actifs.some((m) => m.id === "cuisine");
  const [occupe, setOccupe] = useState(false);
  const regler = async (x: Partial<Rappels>) => {
    if (occupe) return;
    setOccupe(true);
    try { await reglerRappels({ ...r, ...x }); if (x.actif) confirmer("Rappels allumés sur ce téléphone"); }
    catch (e) { toast(e instanceof Error ? e.message : "Ça n'a pas marché. Réessaie.", { duration: 7000 }); }
    setOccupe(false);
  };
  const tester = async () => {
    if (occupe) return;
    setOccupe(true);
    toast(await envoyerTest().catch(() => "Le serveur d'Echo n'a pas pu l'envoyer. Réessaie dans un moment."), { duration: 7000 });
    setOccupe(false);
  };
  return (
    <section className="g reglages">
      <span className="lab">Rappels</span>
      {!relie ? <p>Les rappels passent par le serveur d'Echo : relie d'abord ce téléphone au foyer, dans Réglages → Foyer.</p> : <>
        <label className="module-ligne">
          <span><b>Notifications sur ce téléphone</b><small>Echo te prévient même quand l'app est fermée. Pour tes tâches et celles à faire à deux.</small></span>
          <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={r.actif} disabled={occupe} onChange={() => regler({ actif: !r.actif })} />
        </label>
        {r.actif && coupes === "coupees" && (
          <div className="rangee">
            <p className="aide-champ">L'iPhone a coupé les notifications d'Echo.</p>
            <button type="button" className="bouton" disabled={occupe} onClick={() => regler({ actif: true })}>Rallumer sur ce téléphone</button>
          </div>
        )}
        {r.actif && coupes === "refusees" && <p className="aide-champ">Les notifications sont refusées pour Echo : dans les Réglages de l'iPhone, Notifications, Echo, autorise-les.</p>}
        {r.actif && <>
          <label className="module-ligne">
            <span><b>À l'heure d'une tâche</b><small>Pour les tâches qui ont une heure.</small></span>
            <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={r.aLHeure} disabled={occupe} onChange={() => regler({ aLHeure: !r.aLHeure })} />
          </label>
          <label className="module-ligne">
            <span><b>Résumé du matin</b><small>Une notification avec ta journée. Rien si tu n'as rien à faire.</small></span>
            <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={!!r.matin} disabled={occupe} onChange={() => regler({ matin: r.matin ? null : "07:30" })} />
          </label>
          {r.matin && (
            <label className="module-ligne">
              <span><b>Heure du résumé</b></span>
              <input type="time" className="saisie heure-rappel" value={r.matin} disabled={occupe} onChange={(e) => e.target.value && regler({ matin: e.target.value })} />
            </label>
          )}
          <label className="module-ligne">
            <span><b>Le point du soir</b><small>Une notification avec ce qui reste. Elle ouvre la carte du soir de l'accueil.</small></span>
            <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={!!soirDe(r)} disabled={occupe} onChange={() => regler(soirDe(r) ? { soir: null, soirChoisi: soirDe(r)! } : { soir: r.soirChoisi ?? SOIR_DEFAUT })} />
          </label>
          {soirDe(r) && (
            <label className="module-ligne">
              <span><b>Heure du point du soir</b></span>
              <input type="time" className="saisie heure-rappel" value={soirDe(r)!} disabled={occupe} onChange={(e) => e.target.value && regler({ soir: e.target.value, soirChoisi: e.target.value })} />
            </label>
          )}
          {cuisine && (
            <label className="module-ligne">
              <span><b>Prévoir les repas</b><small>Une fois par semaine à 17 h : « On prévoit les repas ? ». Rien si la semaine est déjà prévue.</small></span>
              <select className="saisie jour-rappel" aria-label="Jour du rappel des repas" value={jourRepas(r) ?? "non"} disabled={occupe} onChange={(e) => regler({ repas: e.target.value === "non" ? null : Number(e.target.value) })}>
                {JOURS_REPAS.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
              </select>
            </label>
          )}
        </>}
        {r.actif && !coupes && <div className="rangee"><button type="button" className="bouton second" disabled={occupe} onClick={tester}>Envoyer une notification test</button></div>}
        <p className="aide-champ">Sur iPhone, les notifications marchent quand Echo est ouvert depuis l'écran d'accueil.</p>
      </>}
    </section>
  );
}

// L'assistant Echo (Claude, sur le serveur du foyer) : il regarde, prépare, et demande avant de changer quoi que ce soit.
function SectionEcho({ autre: nomAutre }: { autre: string }) {
  const code = useReglage<string>("codeEcho", "");
  return (<>
    <section className="g reglages">
      <span className="lab">L'assistant</span>
      <InterrupteursEcho autre={nomAutre} />
      <label className="champ">Code Echo
        <input key={code} defaultValue={code} type="password" placeholder="Le code secret du foyer" autoComplete="off" onBlur={(e) => poserReglage("codeEcho", e.target.value.trim())} />
      </label>
      <p className="aide-champ">Pas besoin du code si ce téléphone est relié au foyer. Sinon, c'est le même code que pour la lecture de la fiche d'horaires. Il reste sur ce téléphone.</p>
    </section>
    <MemoireEcho />
    <JournalEcho />
    <ManquesEcho />
    <NouveautesEcho />
  </>);
}

// Nos moments libres (V2, AG3) : une idée à essayer quelques semaines, qu'on éteint ici.
function SectionMomentsLibres({ autre: nomAutre }: { autre: string }) {
  const actif = useReglage(REGLAGE_MOMENTS, true);
  return (
    <section className="g reglages">
      <label className="module-ligne">
        <span><b>Nos moments libres</b><small>En vue Semaine, les matins, après-midi et soirs où {nomAutre} et toi êtes libres tous les deux, d'après vos horaires et vos rendez-vous. Echo évite d'y placer des choses à faire.</small></span>
        <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={actif} onChange={() => poserReglage(REGLAGE_MOMENTS, !actif)} />
      </label>
    </section>
  );
}

// Les trois interrupteurs de l'assistant (aussi dans le parcours « Nouveau départ »).
export function InterrupteursEcho({ autre: nomAutre }: { autre: string }) {
  const actif = useReglage("assistantEcho", true);
  const seul = useReglage("echoSeul", false);
  const initiative = useReglage("echoInitiative", true);
  return (<>
    <label className="module-ligne">
      <span><b>Echo agit pour moi</b><small>Écris ou dis une phrase libre : Echo regarde ton agenda et tes horaires, puis prépare ce qu'il faut (ajouter, déplacer, donner à l'autre, cocher). Sans internet, l'app comprend seule, plus simplement.</small></span>
      <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={actif} onChange={() => poserReglage("assistantEcho", !actif)} />
    </label>
    <label className="module-ligne">
      <span><b>Petites choses sans demander</b><small>Echo ajoute, déplace et coche tes choses tout seul, et tu peux l'annuler pendant 7 jours (Réglages, Echo, « Ce qu'Echo a fait »). Effacer, l'argent (une dépense, une facture), les choses de l'autre et ce qui vient d'une photo restent toujours demandés.</small></span>
      <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={seul} disabled={!actif} onChange={() => poserReglage("echoSeul", !seul)} />
    </label>
    <label className="module-ligne">
      <span><b>Echo prend l'initiative</b><small>Un petit mot le matin quand tu ouvres l'app, et un message quand {nomAutre} ajoute ou termine quelque chose. Tu le retrouves en touchant l'étoile Echo.</small></span>
      <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={initiative} disabled={!actif} onChange={() => poserReglage("echoInitiative", !initiative)} />
    </label>
  </>);
}

const REFUS_REGLAGES: Record<Refus, string> = { vide: "Écris d'abord ce qu'Echo doit savoir.", deja: "Echo le sait déjà.", pleine: `Echo retient ${MAX_SOUVENIRS} choses au plus : oublie d'abord celles qui ne servent plus.`,
  numero: "Echo ne garde jamais un numéro de compte, un IBAN, un numéro AVS, de carte ou de pièce d'identité." };

const lireVise = () => { try { const v = sessionStorage.getItem("echoSouvenir"); sessionStorage.removeItem("echoSouvenir"); return v; } catch { return null; } };

// La mémoire d'Echo, partagée au foyer : ce qu'il sait de vous. Chacun peut en ajouter ou en effacer.
function MemoireEcho() {
  const souvenirs = useLiveQuery(() => db.echo_memoire.orderBy("quand").reverse().toArray(), [], []);
  const noms = useNoms();
  const { proprio } = useProfil();
  // V2 (EC9) : la pause (Echo ne reçoit plus sa mémoire, elle reste) est à part de « Tout oublier » (deux touches, avec Annuler).
  const utilise = useReglage("echoMemoire", true);
  const [sur, setSur] = useState(false);
  const toutOublier = async () => {
    if (!sur) { setSur(true); return; }
    setSur(false);
    const avant = await db.echo_memoire.toArray();
    await db.echo_memoire.bulkDelete(avant.map((s) => s.id)).then(() => toast("Echo a tout oublié.", { duration: 8000, action: { label: "Annuler", onClick: () => { void db.echo_memoire.bulkPut(avant); } } }), () => toast("Pas effacé. Réessaie."));
  };
  // Un souvenir cité sous une réponse d'Echo (« d'après : … ») : on arrive dessus, il s'allume un moment.
  const [vise, setVise] = useState<string | null>(lireVise);
  useEffect(() => {
    // Déjà sur cette page quand on touche « d'après : … » : la page ne s'ouvre pas à nouveau, le souvenir s'allume quand même.
    const prendre = () => { const v = lireVise(); if (v) setVise(v); };
    addEventListener("echo-ouvrir", prendre);
    return () => removeEventListener("echo-ouvrir", prendre);
  }, []);
  useEffect(() => {
    if (!vise || !souvenirs.length) return;
    document.getElementById("souvenir-" + vise)?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const t = setTimeout(() => setVise(null), 2500);
    return () => clearTimeout(t);
  }, [vise, souvenirs.length]);
  const [texte, setTexte] = useState("");
  const [occupe, setOccupe] = useState(false);
  const ajouter = async () => {
    if (occupe) return;
    setOccupe(true);
    try {
      const r = await retenir(texte, proprio ? noms[proprio] : "");
      if (typeof r === "string") { toast(REFUS_REGLAGES[r]); return; }
      setTexte("");
    } catch { toast("Pas enregistré. Réessaie."); } finally { setOccupe(false); }
  };
  // Oublier se défait : le souvenir revient tel quel avec « Annuler ».
  const effacer = async (id: string) => {
    const avant = await db.echo_memoire.get(id).catch(() => undefined);
    await oublier(id).then(() => { if (avant) toast("Oublié.", { duration: 8000, action: { label: "Annuler", onClick: () => { void db.echo_memoire.put(avant); } } }); }, () => toast("Pas effacé. Réessaie."));
  };
  // Corriger un souvenir sur place : la ligne devient un champ, « Enregistrer » le remplace (V2, AS5).
  const [corrige, setCorrige] = useState<{ id: string; texte: string } | null>(null);
  const enregistrer = async () => {
    if (!corrige) return;
    const avant = souvenirs.find((m) => m.id === corrige.id);
    const r = await modifierSouvenir(corrige.id, corrige.texte).catch(() => null);
    if (r === "ok") {
      setCorrige(null);
      // Corriger se défait comme oublier : l'ancien texte revient avec « Annuler ».
      const apres = await db.echo_memoire.get(corrige.id).catch(() => undefined);
      if (avant && apres && apres.texte !== avant.texte) toast("Corrigé.", { duration: 8000, action: { label: "Annuler", onClick: () => { void db.echo_memoire.update(avant.id, { texte: avant.texte }); } } });
    }
    else toast(r === "vide" ? "Écris ce qu'Echo doit savoir, ou touche « Oublier »." : r === "deja" ? "Echo le sait déjà." : r === "numero" ? REFUS_REGLAGES.numero : "Pas enregistré. Réessaie.");
  };
  return (
    <section className="g reglages">
      <span className="lab">Ce qu'Echo sait de vous</span>
      <label className="module-ligne">
        <span><b>Echo utilise sa mémoire</b><small>Éteint, Echo ne lit plus ces souvenirs et n'en retient pas de nouveaux. Rien n'est effacé. Il ne garde jamais un numéro de compte, un IBAN ou un numéro de pièce d'identité.</small></span>
        <input type="checkbox" role="switch" {...INTERRUPTEUR} className="interrupteur" checked={utilise} onChange={() => poserReglage("echoMemoire", !utilise)} />
      </label>
      {souvenirs.length > MAX_SOUVENIRS && <p className="aide-champ">Echo ne voit que les {MAX_SOUVENIRS} plus récents : oublie ceux qui ne servent plus.</p>}
      {!souvenirs.length ? <p>Rien pour l'instant. Dis à Echo « retiens que… » : il te propose de le garder. Vous le voyez tous les deux ici.</p> : (
        <ul className="corbeille">
          {souvenirs.map((m) => corrige?.id === m.id ? (
            <li key={m.id}>
              <form className="champ souvenir-corrige" onSubmit={(e) => { e.preventDefault(); void enregistrer(); }}>
                <input className="saisie" aria-label="Corriger ce souvenir" autoFocus enterKeyHint="done" value={corrige.texte} maxLength={MAX_SOUVENIR} onChange={(e) => setCorrige({ id: m.id, texte: e.target.value })} />
                <button type="button" className="bouton-texte" onClick={() => setCorrige(null)}>Annuler</button>
                <button type="submit" className="bouton-texte">Enregistrer</button>
              </form>
            </li>
          ) : (
            <li key={m.id} id={"souvenir-" + m.id} className={vise === m.id ? "vise" : undefined}>
              <span><b>{m.texte}</b><small>À propos de {aProposDe(m.texte, noms)}, {m.par ? `noté par ${m.par} le ` : "noté le "}{new Date(m.quand).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small></span>
              <button type="button" className="bouton-texte" onClick={() => setCorrige({ id: m.id, texte: m.texte })}>Modifier</button>
              <button type="button" className="bouton-texte" onClick={() => effacer(m.id)}>Oublier</button>
            </li>
          ))}
        </ul>
      )}
      <form className="champ" onSubmit={(e) => { e.preventDefault(); ajouter(); }}>
        <input className="saisie" aria-label="Ajouter un souvenir pour Echo" enterKeyHint="done" value={texte} maxLength={MAX_SOUVENIR} disabled={occupe} placeholder="Ajouter : Sarah n'aime pas les champignons" onChange={(e) => setTexte(e.target.value)} />
      </form>
      {souvenirs.length > 0 && <button type="button" className={`bouton-texte danger${sur ? " sur" : ""}`} onClick={toutOublier} onBlur={() => setSur(false)}>{sur ? "Touche encore pour tout oublier" : "Tout oublier"}</button>}
    </section>
  );
}

// Ce qu'on a demandé à Echo et qu'il ne sait pas encore faire (outil signaler_manque) : pour savoir quel outil lui ajouter.
function ManquesEcho() {
  const brut = useReglage<unknown>("echoManques", []);
  const manques = Array.isArray(brut) ? (brut as Manque[]) : [];
  if (!manques.length) return null;
  return (
    <section className="g reglages">
      <span className="lab">Ce qu'Echo aimerait savoir faire</span>
      <ul className="corbeille">
        {manques.slice(0, 15).map((m, i) => (
          <li key={i}><span><b>{m.besoin}</b><small>{new Date(m.quand).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small></span></li>
        ))}
      </ul>
      <p className="aide-champ">Dis-le à Claude pour qu'il ajoute ces outils à Echo.</p>
      <button type="button" className="bouton-texte" onClick={() => poserReglage("echoManques", [])}>Vider la liste</button>
    </section>
  );
}

// Les mises à jour d'Echo : ce qui a changé, à lire seulement (src/lib/echo/nouveautes.ts). Les trois dernières, puis tout.
function NouveautesEcho() {
  const [tout, setTout] = useState(false);
  const liste = tout ? NOUVEAUTES : NOUVEAUTES.slice(0, 3);
  const jour = (j: string) => new Date(`${j}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  return (
    <section className="g reglages">
      <span className="lab">Mises à jour d'Echo</span>
      <ul className="corbeille nouveautes">
        {liste.map((n) => (
          <li key={n.titre}><span><b>{n.titre}</b><small>{jour(n.jour)}</small>{n.points.map((p) => <span key={p} className="nouveaute-point">{p}</span>)}</span></li>
        ))}
      </ul>
      {NOUVEAUTES.length > 3 && <button type="button" className="bouton-texte" aria-expanded={tout} onClick={() => setTout(!tout)}>{tout ? "Voir moins" : `Voir tout (${NOUVEAUTES.length})`}</button>}
    </section>
  );
}

// Le journal d'Echo : ce qu'il a fait, pour qui, et quand (partagé au foyer). Les 30 dernières lignes.
function JournalEcho() {
  const lignes = useLiveQuery(() => db.echo_journal.orderBy("quand").reverse().limit(30).toArray(), [], []);
  // Ce qui peut encore s'annuler d'ici (7 jours, sur le téléphone qui a fait l'action).
  const retours = useReglage<unknown>("echoRetours", null);
  const [possibles, setPossibles] = useState<Set<string>>(new Set());
  useEffect(() => { let vivant = true; annulables().then((s) => { if (vivant) setPossibles(s); }); return () => { vivant = false; }; }, [retours]);
  const quand = (t: number) => new Date(t).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  // Jusqu'à quand Annuler marche, en clair (V2, EC5).
  const jusquau = (t: number) => new Date(t + DUREE_RETOUR).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const annuler = async (id: string) => {
    const r = await annulerDuJournal(id).catch(() => null);
    if (!r) toast("Cette action ne peut plus être annulée d'ici.");
    else if (!r.remis) toast("Rien à annuler : ça a déjà été changé depuis.");
    else toast(r.changes ? "Annulé, sauf ce qui a été changé depuis." : "Annulé.");
  };
  return (
    <section className="g reglages">
      <span className="lab">Ce qu'Echo a fait</span>
      {!lignes.length ? <p>Rien pour l'instant. Chaque chose qu'Echo fait s'écrit ici, pour vous deux.</p> : (
        <ul className="corbeille">
          {lignes.map((l) => (
            <li key={l.id}>
              <span><b>{l.annule ? <s>{l.action}</s> : l.action}</b><small>{[quand(l.quand), l.seul ? `fait seul pour ${l.par}` : l.par ? `demandé par ${l.par}` : "", l.source === "photo" ? "lu sur une photo" : l.source === "voix" ? "dit à la voix" : "", l.annule ? "annulé" : possibles.has(l.id) ? `annulable jusqu'au ${jusquau(l.quand)}` : ""].filter(Boolean).join(", ")}</small></span>
              {!l.annule && possibles.has(l.id) && <button type="button" className="bouton-texte" onClick={() => annuler(l.id)}>Annuler</button>}
            </li>
          ))}
        </ul>
      )}
      {lignes.length > 0 && <p className="aide-champ">Tu peux annuler une action pendant 7 jours, sur le téléphone qui l'a demandée.</p>}
    </section>
  );
}
