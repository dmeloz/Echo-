import { estEvenement } from "../../lib/genre";
import { Pastilles } from "../../components/Pastille";
import { Sparkles } from "pulsoicon-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { createPortal } from "react-dom";
import { useEnteteModule, useLivre } from "../../lib/duo";
import { DansLaBarre } from "../../components/DansLaBarre";
import { auJour, heureFr, libelleJour, minutes } from "../../lib/dates";
import { autre, type Personne, type Tache } from "../../lib/types";
import { ajouter, changerHeure, changerHoraire, deplacer, deplacerTout } from "../../data/actions";
import { comprendre, sansLus } from "../../lib/comprendre";
import { usePorter } from "../../lib/porter";
import { nomDe, poserReglage, useHoraires, useReglage, useTaches } from "../../data/hooks";
import { useModulesActifs } from "../registre";
import type { ContexteModule } from "../contrat";
import { charge, duJour, faitesDuJour, joursAVenir, proposerDeplacement, proposerRepos, trous, hm } from "./semaine";
import { CODES, heuresDe, phraseDe, type Code, type Horaire } from "../../lib/horaires";
import { aHorairesFixes } from "../../lib/fixes";
import { joursIcloud, sansDoublons } from "../../lib/doublons";
import { VueMois } from "./Mois";
import { BoutonDocument, PageDocument } from "./Document";
import { PageHoraires } from "../horaires/PageHoraires";
import { ChoixCode } from "../horaires/Feuille";
import { CalendarClock, Check, ChevronLeft, Plus } from "pulsoicon-react";
import { vibrer } from "../../lib/gestes";
import { REGLAGE_MOMENTS, momentsLibres, phraseMoments } from "../../lib/momentsLibres";

type Vue = "jour" | "semaine" | "mois";
const NOM_VUE: Record<Vue, string> = { jour: "Jour", semaine: "Semaine", mois: "Mois" };
const VUES: Vue[] = ["jour", "semaine", "mois"];
type FiltreQui = "tout" | "moi" | "autre" | "nous";
const FILTRES_QUI: FiltreQui[] = ["tout", "moi", "autre", "nous"];
const court = (jour: string) => new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
const numero = (jour: string) => new Date(jour + "T12:00:00").getDate();
const classeQui = (t: Tache) => (t.qui === "nous" ? "nous" : t.qui);
// Ce qui se porte d'un jour à l'autre (V2, AG6) : pas une chose faite, ni l'occurrence d'une série d'iCloud (lecture seule).
const mobile = (t: Tache) => !t.fait && !t.ical?.serie;
type Porte = ReturnType<typeof usePorter>["porte"];
// L'aperçu d'une phrase tapée dans l'Agenda (V2, AG5) : une tâche pas encore enregistrée.
type Apercu = Pick<Tache, "titre" | "jour" | "heure" | "qui" | "evt">;

// Le planning : aujourd'hui et les six jours suivants, jour par jour ou toute la semaine d'un coup.
// Il lit les mêmes tâches que l'accueil (celles qui ont un jour, et une heure si on veut).
export function PagePlanning({ noms, proprio, now, ouvrir, aller, creer }: ContexteModule) {
  const entete = useEnteteModule();
  const livre = useLivre(); // iPhone Duo ouvert en paysage : deux pages côte à côte
  const toutes = useTaches();
  const choix = useReglage<string>("planningVue", "jour");
  const vue: Vue = choix === "semaine" || choix === "mois" ? choix : "jour";
  const [sousPage, setSousPage] = useState<"" | "horaires" | "document">(""); // « Mes horaires » et « Ajouter depuis un document » : des sous-pages de l'Agenda
  const [jour, setJour] = useState(() => auJour(0, now));
  const [refusees, setRefusees] = useState<string[]>([]);
  const jours = joursAVenir(now);
  const today = jours[0];
  // Un jour choisi dans le mois peut être loin : la bande des jours part alors de lui.
  const jourVu = jour < today ? today : jour;
  const bande = jours.includes(jourVu) ? jours : joursAVenir(new Date(jourVu + "T12:00:00"));
  const lautre = autre(proprio);
  const tousHoraires = useHoraires();
  // Travail et repos écrits aussi dans iCloud : montrés une seule fois (voir src/lib/doublons.ts).
  const { taches, horaires } = useMemo(() => sansDoublons(toutes ?? [], tousHoraires), [toutes, tousHoraires]);
  const dIcloud = useMemo(() => joursIcloud(tousHoraires, horaires, proprio), [tousHoraires, horaires, proprio]);
  // Le code de travail de celui qui tient le téléphone, jour par jour.
  const travail = new Map(horaires.filter((h) => h.qui === proprio).map((h) => [h.jour, h.code]));
  // Les horaires de l'autre, partagés dans le foyer quand ils changent (ceux de Dany pour Sarah). Des horaires fixes, on les connaît : pas montrés.
  const travailAutre = aHorairesFixes(noms, lautre) ? new Map<string, Code>() : new Map(horaires.filter((h) => h.qui === lautre).map((h) => [h.jour, h.code]));
  const nomAutre = nomDe(noms, lautre);
  // La petite pastille sous chaque jour : son propre code, ou celui de l'autre quand on a soi-même des horaires fixes.
  const autreEnPastille = aHorairesFixes(noms, proprio) && travailAutre.size > 0;
  const pastilles = autreEnPastille ? travailAutre : travail;
  const choisirJour = (j: string) => { setJour(j); poserReglage("planningVue", "jour"); };
  // V2 (AG7) : regarder seulement ce qui est à soi, à l'autre ou à deux. « Moi » et « Sarah » gardent ce qui se fait à deux.
  const choixQui = useReglage<string>("agendaQui", "tout");
  const filtreQui: FiltreQui = FILTRES_QUI.includes(choixQui as FiltreQui) ? choixQui as FiltreQui : "tout";
  const visibles = filtreQui === "tout" ? taches
    : taches.filter((t) => filtreQui === "nous" ? t.qui === "nous" : t.qui === "nous" || t.qui === (filtreQui === "moi" ? proprio : lautre));

  // V2 (AG5) : « resto jeudi 20 h » tapé ici pose un bloc pâle à sa place dans la vue ; on peut le glisser avant d'enregistrer.
  // ajuste : ce qui a été changé au doigt, tant que la phrase dit toujours la même chose (de → vers).
  const [phrase, setPhrase] = useState("");
  const [ajuste, setAjuste] = useState<{ jour?: [string, string]; heure?: [string, string] }>({});
  const lu = phrase.trim() ? comprendre(phrase, noms, now, proprio) : null;
  const apercu: Apercu | null = lu && {
    titre: lu.titre, qui: lu.qui, evt: !lu.repete && estEvenement(lu.titre, lu.heure, lu.jour === today),
    jour: ajuste.jour?.[0] === lu.jour ? ajuste.jour[1] : lu.jour,
    heure: ajuste.heure?.[0] === lu.heure ? ajuste.heure[1] : lu.heure,
  };
  const ecrire = (texte: string) => {
    setPhrase(texte);
    if (!texte.trim()) { setAjuste({}); return; }
    // Le jour lu passe à l'écran (vue Jour) : le bloc pâle se voit à sa place.
    const l = comprendre(texte, noms, now, proprio);
    if (l.lus?.jour && vue === "jour" && l.jour !== jourVu && l.jour >= today) setJour(l.jour);
  };
  const [envoi, setEnvoi] = useState(false);
  const enregistrerPhrase = async () => {
    if (!lu || !apercu?.titre || envoi) return;
    // Tâche ou rendez-vous : lib/genre.ts (une heure sans geste à faire, ou un mot de rendez-vous).
    setEnvoi(true);
    try {
      await ajouter({ ...sansLus(lu), ...apercu, evt: apercu.evt || undefined, note: "" });
      setPhrase(""); setAjuste({});
    } catch {
      // La phrase reste dans le champ : rien n'est perdu.
      toast("Pas enregistré. Le téléphone manque peut-être de place : libère un peu de stockage, puis réessaie.", { duration: 7000 });
    } finally { setEnvoi(false); }
  };
  const { porte, fantome } = usePorter((id, versJour) => {
    if (id === "apercu" && apercu) { setAjuste((a) => ({ ...a, jour: [lu!.jour, versJour] })); return; }
    if (id.startsWith("jour:")) { void deplacerTout(taches.filter((t) => t.jour === id.slice(5) && mobile(t)), versJour); return; }
    const t = taches.find((x) => x.id === id);
    if (t) void deplacer(t, versJour);
  });

  // Glisser vers la droite fait un pas en arrière, comme le bouton retour : de la saisie à la feuille, de la feuille à l'Agenda.
  // Rechoisir Agenda dans le menu (detail « debut ») ramène tout de suite à l'Agenda.
  const pasInterne = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    if (!sousPage) return;
    const retour = (e: Event) => { if ((e as CustomEvent).detail === "debut" || !pasInterne.current?.()) setSousPage(""); };
    addEventListener("echo-retour", retour);
    return () => removeEventListener("echo-retour", retour);
  }, [sousPage]);
  if (sousPage) return (
    <>
      <button type="button" className="retour-agenda" onClick={() => { if (!pasInterne.current?.()) setSousPage(""); }}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Agenda</button>
      {sousPage === "horaires"
        ? <PageHoraires noms={noms} proprio={proprio} now={now} aller={() => {}} ouvrir={ouvrir} retour={pasInterne} />
        : <PageDocument noms={noms} proprio={proprio} now={now} retour={pasInterne} onHoraires={() => setSousPage("horaires")} onFini={(j) => { setSousPage(""); if (j) setJour(j); }} />}
    </>
  );

  const rondHoraires = <button type="button" className="rond-horaires" aria-label="Mes horaires" onClick={() => setSousPage("horaires")}><CalendarClock size={19} strokeWidth={1.8} /></button>;

  return (
    <>
      {/* Ajouter : un bouton bien visible en haut, pour le jour regardé (aujourd'hui en vue Mois). */}
      {entete && creer && createPortal(
        <button type="button" className="pilule-entete" onClick={() => creer({ jour: vue === "mois" && !livre ? today : jourVu })}><Plus size={17} strokeWidth={2.4} />Ajouter</button>, entete)}
      {/* Les vues : trois mots posés sur la page, une goutte de verre glisse sous le mot choisi. Mes horaires : un rond à droite. */}
      <div className="agenda-barre">
        <div className="vues" role="tablist" aria-label="Vue" style={{ "--i": VUES.indexOf(vue) } as React.CSSProperties}>
          <span className="vues-goutte" aria-hidden="true" />
          {VUES.map((v) => (
            <button key={v} type="button" role="tab" aria-selected={vue === v} onClick={() => { vibrer(4); poserReglage("planningVue", v); }}>{NOM_VUE[v]}</button>
          ))}
        </div>
        {/* Sur l'iPhone Duo plié, le rond rejoint les autres boutons dans la barre. */}
        <DansLaBarre>{rondHoraires}</DansLaBarre>
      </div>
      {/* V2 (AG7) : de qui on regarde les choses, avec la même goutte de verre que les vues. */}
      <div className="vues vues-qui" role="group" aria-label="Montrer les choses de" style={{ "--i": FILTRES_QUI.indexOf(filtreQui), "--n": FILTRES_QUI.length } as React.CSSProperties}>
        <span className="vues-goutte" aria-hidden="true" />
        {FILTRES_QUI.map((f) => (
          <button key={f} type="button" aria-pressed={filtreQui === f} onClick={() => { vibrer(4); poserReglage("agendaQui", f); }}>{f === "tout" ? "Tout" : f === "moi" ? "Moi" : f === "autre" ? nomAutre : "Nous"}</button>
        ))}
      </div>

      {fantome}
      <div className="volet v-g">
      {vue === "mois" ? <VueMois taches={visibles} travail={pastilles} de={autreEnPastille ? nomAutre : undefined} today={today} onJour={livre ? setJour : choisirJour} porte={porte} /> : <>

      {/* Ajouter en une phrase (V2, AG5) : l'aperçu se pose dans la vue pendant qu'on écrit. */}
      <form className="g phrase-agenda" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void enregistrerPhrase(); }}>
        <label className="vh" htmlFor="phrase-agenda">Ajouter en une phrase</label>
        <input id="phrase-agenda" className="saisie" placeholder="En une phrase : resto jeudi 20 h" maxLength={140} enterKeyHint="done" value={phrase} onChange={(e) => ecrire(e.target.value)} />
        <button type="submit" className="rond-champ plein" aria-label={apercu ? `Ajouter « ${apercu.titre} », ${libelleJour(apercu.jour, now).toLowerCase()}${apercu.heure ? " à " + heureFr(apercu.heure) : ""}` : "Ajouter"} disabled={!apercu?.titre || envoi}>
          <Check size={20} strokeWidth={2.4} animated={false} />
        </button>
        {apercu && <p className="phrase-lu" aria-live="polite">{libelleJour(apercu.jour, now)}{apercu.heure ? `, ${heureFr(apercu.heure)}` : ""}{apercu.qui !== proprio ? `, ${apercu.qui === "nous" ? "à deux" : "pour " + nomDe(noms, apercu.qui)}` : ""}. {vue === "jour" ? (apercu.heure ? "Garde le doigt sur le bloc pâle pour changer l'heure." : "") : "Garde le doigt sur l'aperçu pour changer de jour."}</p>}
      </form>

      <div className="bande-jours" role="group" aria-label="Choisir le jour">
        {bande.map((j) => {
          const liste = duJour(visibles, j, today);
          const nm = charge(liste, "moi"), ne = charge(liste, "elle");
          const p = pastilles.get(j);
          return (
            <button key={j} type="button" aria-pressed={vue === "jour" && j === jourVu} onClick={() => choisirJour(j)}
              aria-label={`${j === today ? "Auj." : court(j)} ${numero(j)}, ${libelleJour(j, now)} : ${liste.length} chose${liste.length > 1 ? "s" : ""}${p && autreEnPastille ? `, ${nomAutre} : ${CODES[p].libelle}` : ""}`}>
              <span>{j === today ? "Auj." : court(j)}</span>{" "}<b>{numero(j)}</b>
              {p && CODES[p].court && <em className={`code-mini code-${p.toLowerCase()}`} aria-hidden="true">{CODES[p].court}</em>}
              <span className="points" aria-hidden="true">{Array.from({ length: Math.min(3, nm) }, (_, i) => <i key={"m" + i} />)}{Array.from({ length: Math.min(3, ne) }, (_, i) => <i key={"e" + i} className="elle" />)}</span>
            </button>
          );
        })}
      </div>

      <IdeeEcho taches={taches} travail={travail} proprio={proprio} lautre={lautre} noms={noms} now={now} refusees={refusees} onRefuser={(id) => setRefusees((r) => [...r, id])} />

      </>}
      </div>
      {/* La deuxième page : le jour ou la semaine. Sur l'iPhone Duo ouvert, le mois garde à côté de lui le jour choisi. */}
      <div className="volet v-d">
      {vue === "semaine"
        ? <VueSemaine taches={visibles} jours={jours} today={today} now={now} noms={noms} proprio={proprio} lautre={lautre} travail={travail} travailAutre={travailAutre} nomAutre={nomAutre} onJour={choisirJour} porte={porte} apercu={apercu} horaires={horaires} />
        : (vue === "jour" || livre) && <VueJour key={jourVu} taches={visibles} jour={jourVu} today={today} now={now} noms={noms} ouvrir={ouvrir} travail={travail.get(jourVu)} travailIcloud={dIcloud.has(jourVu)} travailAutre={travailAutre.get(jourVu)} nomAutre={nomAutre} proprio={proprio} aller={aller} creer={creer}
            apercu={apercu} onApercuHeure={(h) => lu && setAjuste((a) => ({ ...a, heure: [lu.heure, h] }))} />}
      {vue !== "mois" && <BoutonDocument onOuvrir={() => setSousPage("document")} />}
      </div>
    </>
  );
}

// Une seule idée d'Echo à la fois, en une phrase : d'abord profiter d'un jour de repos, sinon alléger le jour le plus chargé.
// Le calcul reste caché ; on ne voit que la proposition, Oui ou Non.
interface PropsIdee { taches: Tache[]; travail: Map<string, Code>; proprio: Personne; lautre: Personne; noms: ContexteModule["noms"]; now: Date; refusees: string[]; onRefuser: (id: string) => void }
function IdeeEcho({ taches, travail, proprio, lautre, noms, now, refusees, onRefuser }: PropsIdee) {
  const libre = (t: Tache) => !refusees.includes(t.id);
  const jourDe = (j: string) => libelleJour(j, now).split(" ")[0];
  const minus = (j: string) => jourDe(j).toLowerCase();
  const repos = proposerRepos(taches.filter(libre), travail, proprio, now);
  const allege = repos ? null : proposerDeplacement(taches.filter(libre), [proprio, lautre], now);
  const idee = repos ? { tache: repos.tache, vers: repos.vers, texte: <><b>{jourDe(repos.vers)}</b> tu es en repos. J'y mets « {repos.tache.titre} » ?</> }
    : allege ? { tache: allege.tache, vers: allege.vers, texte: <><b>{jourDe(allege.de)}</b> est chargé{allege.pour === proprio ? "" : ` pour ${noms[allege.pour]}`}. Je mets « {allege.tache.titre} » à {minus(allege.vers)} ?</> }
    : null;
  if (!idee) return null;
  return (
    <section className="g idee" aria-label="Une idée d'Echo">
      <p><Sparkles size={15} strokeWidth={1.8} animated={false} aria-hidden="true" /> {idee.texte}</p>
      <div className="rangee">
        <button className="bouton petit" onClick={() => deplacer(idee.tache, idee.vers)}>Déplacer</button>
        <button className="bouton-texte" onClick={() => onRefuser(idee.tache.id)}>Non</button>
      </div>
    </section>
  );
}

// Glisser pour changer l'heure : garder le doigt une seconde sur une chose à heure, puis monter ou descendre
// (un cran = 15 minutes). La page ne défile pas pendant ce geste ; un toucher simple ouvre toujours la feuille.
const CRAN = 18, ATTENTE = 350;
function BlocGlissable({ t, children, onHeure }: { t: Tache; children: React.ReactNode; onHeure?: (h: string) => void }) {
  const [decalage, setDecalage] = useState<number | null>(null);
  const ref = useRef<HTMLUListElement>(null);
  const geste = useRef<{ y: number; minuteur?: ReturnType<typeof setTimeout>; actif: boolean; crans: number }>({ y: 0, actif: false, crans: 0 });
  const bloque = !t.heure || !!t.ical?.serie || !!t.fait;
  const heureA = (crans: number) => {
    const m = Math.min(23 * 60 + 45, Math.max(0, Math.round(minutes(t.heure) / 15) * 15 + crans * 15));
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  // Pendant le geste, le défilement de la page est retenu (écouteur non passif).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const retenir = (e: TouchEvent) => { if (geste.current.actif) e.preventDefault(); };
    el.addEventListener("touchmove", retenir, { passive: false });
    return () => el.removeEventListener("touchmove", retenir);
  }, []);
  const fin = () => { clearTimeout(geste.current.minuteur); geste.current.actif = false; setDecalage(null); };
  return (
    <ul ref={ref} className={decalage !== null ? "glisse-heure" : undefined} style={decalage !== null ? { transform: `translateY(${decalage * CRAN}px)` } : undefined}
      onPointerDown={(e) => {
        if (bloque) return;
        geste.current = { y: e.clientY, actif: false, crans: 0, minuteur: setTimeout(() => { geste.current.actif = true; vibrer(8); setDecalage(0); }, ATTENTE) };
      }}
      onPointerMove={(e) => {
        const g = geste.current;
        if (!g.actif) { if (Math.abs(e.clientY - g.y) > 8) clearTimeout(g.minuteur); return; }
        const crans = Math.round((e.clientY - g.y) / CRAN);
        if (crans !== g.crans) { g.crans = crans; vibrer(4); setDecalage(crans); }
      }}
      onPointerUp={() => {
        const g = geste.current;
        if (g.actif && g.crans) { if (onHeure) onHeure(heureA(g.crans)); else void changerHeure(t, heureA(g.crans)); }
        if (g.actif) { const bloquer = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener("click", bloquer, { capture: true, once: true }); setTimeout(() => removeEventListener("click", bloquer, { capture: true }), 50); }
        fin();
      }}
      onPointerCancel={fin}
      onContextMenu={(e) => { if (!bloque) e.preventDefault(); }}>
      {children}
      {decalage !== null && <li className="heure-glisse" aria-live="polite">{heureFr(heureA(decalage))}</li>}
    </ul>
  );
}

// Le bandeau du jour de travail, en haut de la vue Jour.
// Pour l'autre (de = son prénom) : « Dany, travail C6 », « Dany, repos ».
// Le sien (onChanger) se touche : « Mon horaire a changé », puis le nouveau code.
function BandeauTravail({ code, de, onChanger }: { code: Code; de?: string; onChanger?: (c: Code) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const c = CODES[code];
  const quoi = c.travail ? (heuresDe(code) ? `Travail${c.court ? " " + c.court : ""}` : c.libelle) : c.libelle;
  const dedans = <><b>{de ? `${de}, ${quoi.charAt(0).toLowerCase()}${quoi.slice(1)}` : quoi}</b>{c.travail && heuresDe(code) && <span>{heuresDe(code)}</span>}</>;
  const classe = `bandeau-travail code-${code.toLowerCase()}${de ? " de-lautre" : ""}`;
  if (!onChanger) return <div className={classe}>{dedans}</div>;
  return (
    <>
      <button type="button" className={classe} aria-expanded={ouvert} aria-label={`${quoi}${heuresDe(code) ? ", " + heuresDe(code) : ""}. Mon horaire a changé ?`} onClick={() => setOuvert((o) => !o)}>{dedans}</button>
      {ouvert && (
        <div className="jour-vu">
          <span>Mon horaire a changé :</span>
          <ChoixCode actuel={code} onChoisir={(n) => { onChanger(n); setOuvert(false); }} />
        </div>
      )}
    </>
  );
}

function VueJour({ taches, jour, today, now, noms, ouvrir, travail, travailIcloud, travailAutre, nomAutre, proprio, aller, creer, apercu, onApercuHeure }: { taches: Tache[]; jour: string; today: string; now: Date; noms: ContexteModule["noms"]; ouvrir: (t: Tache) => void; travail?: Code; travailIcloud?: boolean; travailAutre?: Code; nomAutre: string; proprio: Personne; aller: (id: string) => void; creer?: ContexteModule["creer"]; apercu?: Apercu | null; onApercuHeure?: (h: string) => void }) {
  const aideVue = useReglage("agendaAideVue", false);
  const liste = duJour(taches, jour, today);
  const avecHeure = liste.filter((t) => t.heure && t.jour === jour);
  const sansHeure = liste.filter((t) => !t.heure || t.jour !== jour);
  const faites = faitesDuJour(taches, jour);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Les trous de la journée, rangés entre les choses à heure. Pas pour un jour passé, ni sans moyen de créer.
  const libres = creer && jour >= today && liste.length > 0 ? trous(avecHeure, jour === today ? nowMin : 0) : [];
  // L'aperçu de la phrase tapée (V2, AG5), s'il tombe ce jour-là : un bloc pâle parmi les autres, pas encore enregistré.
  const pale: Tache | null = apercu && apercu.jour === jour ? { ...apercu, id: "apercu", niveau: null, repete: "", note: "", fait: null, faitLe: null, cree: 0 } : null;
  const rangs = [...avecHeure.map((t) => ({ m: minutes(t.heure), t, libre: null as null | { de: number; a: number } })), ...libres.map((l) => ({ m: l.de, t: null as Tache | null, libre: l })),
    ...(pale?.heure ? [{ m: minutes(pale.heure), t: pale, libre: null }] : [])].sort((a, b) => a.m - b.m);
  const blocPale = (t: Tache) => <li key="apercu"><div className="bloc-p apercu-p"><b>{t.titre}</b><small>Aperçu, pas encore ajouté</small></div></li>;
  // Le trait « maintenant » se pose avant la première chose à venir (un trou commence toujours à maintenant ou après).
  const iMaintenant = jour === today ? rangs.findIndex((r) => (r.libre ? r.m >= nowMin : r.m > nowMin)) : -1;
  const trait = <span className="maintenant-p" role="img" aria-label={`Il est ${heureFr(hm(nowMin))}`} />;
  const ligne = (t: Tache) => (
    <li key={t.id}>
      <button className={`bloc-p ${classeQui(t)}${t.fait ? " fait" : ""}${t.evt ? " evt" : ""}`} onClick={() => ouvrir(t)}>
        <span className="bloc-qui"><Pastilles qui={t.qui} noms={noms} deco /></span>
        <b>{t.titre}</b>
        <small>{[t.evt ? (t.heure ? (t.fin ? `Jusqu'à ${heureFr(t.fin)}` : "") : "Toute la journée") : "", t.jour < today ? (t.jour === auJour(-1, now) ? "D'hier" : "En retard") : "", t.qui === "nous" ? "À deux" : `Pour ${nomDe(noms, t.qui)}`, !t.fait && t.propose ? "proposé" : "", t.etapes?.length ? `${t.etapes.filter((e) => e.fait).length}/${t.etapes.length} étapes` : ""].filter(Boolean).join(", ").replace(/, (\p{Lu})/gu, (_, c: string) => `, ${c.toLowerCase()}`)}</small>
      </button>
    </li>
  );

  return (
    <section className="g planning-jour" aria-labelledby="lab-jour">
      <h2 className="jour-titre" id="lab-jour">{libelleJour(jour, now)}</h2>
      {travail && <BandeauTravail code={travail} onChanger={CODES[travail].auto || travailIcloud || aHorairesFixes(noms, proprio) ? undefined : (c) => void changerHoraire(proprio, jour, c)} />}
      {travailAutre && <BandeauTravail code={travailAutre} de={nomAutre} />}
      {!liste.length && !faites.length && !pale && (
        <div className="vide-jour"><b>Rien de prévu ce jour-là</b><span>Aucune tâche, aucun rendez-vous.</span>{creer && jour >= today && <button type="button" className="bouton-texte" onClick={() => creer({ jour })}>Ajouter ce jour-là</button>}</div>
      )}
      {(avecHeure.length > 0 || libres.length > 0 || !!pale?.heure) && (
        <ol className="ligne-temps">
          {rangs.map((r, i) => r.libre ? (
            <li key={"libre-" + r.libre.de} className="lt-rang lt-libre">
              {i === iMaintenant && trait}
              <span className="lt-heure">{heureFr(hm(r.libre.de))}</span>
              <button type="button" onClick={() => creer!({ jour, heure: hm(r.libre!.de) })}>Libre jusqu'à {heureFr(hm(r.libre.a))} <b>Ajouter</b></button>
            </li>
          ) : (
            <li key={r.t!.id} className="lt-rang">
              {i === iMaintenant && trait}
              <span className="lt-heure">{heureFr(r.t!.heure)}</span>
              {pale && r.t === pale ? <BlocGlissable t={pale} onHeure={onApercuHeure}>{blocPale(pale)}</BlocGlissable> : <BlocGlissable t={r.t!}>{ligne(r.t!)}</BlocGlissable>}
            </li>
          ))}
          {jour === today && iMaintenant === -1 && <li className="lt-rang fin">{trait}</li>}
        </ol>
      )}
      <LignesModules noms={noms} proprio={proprio} now={now} ouvrir={ouvrir} aller={aller} jour={jour} />
      {(sansHeure.length > 0 || (pale && !pale.heure)) && (
        <>
          <span className="lab">Sans heure</span>
          <ul className="sans-heure">{pale && !pale.heure && blocPale(pale)}{sansHeure.map(ligne)}</ul>
        </>
      )}
      {faites.length > 0 && <details className="faites"><summary>{faites.length} fait{faites.length > 1 ? "s" : ""}</summary><ul className="sans-heure">{faites.map(ligne)}</ul></details>}
      {/* Une lettre, un flyer, une carte de rendez-vous : Echo liste les dates qu'il y lit, et on choisit (V2, AS1). */}
      {/* L'astuce du geste : montrée tant qu'on ne l'a pas fermée, puis plus jamais. */}
      {!aideVue && avecHeure.length > 0 && (
        <p className="aide-champ aide-fermable">Garde le doigt sur une chose à heure puis glisse vers le haut ou le bas pour changer son heure. <button type="button" className="bouton-texte" onClick={() => poserReglage("agendaAideVue", true)}>Compris</button></p>
      )}
    </section>
  );
}

interface PropsSemaine { travail: Map<string, Code>; travailAutre: Map<string, Code>; nomAutre: string; taches: Tache[]; jours: string[]; today: string; now: Date; noms: ContexteModule["noms"]; proprio: Personne; lautre: Personne; onJour: (j: string) => void; porte: Porte; apercu?: Apercu | null; horaires: Horaire[] }

// Garder le doigt sur une chose, puis la glisser sur un autre jour : elle y passe, avec Annuler (V2, AG6).
function VueSemaine({ travail, travailAutre, nomAutre, taches, jours, today, now, noms, onJour, porte, apercu, horaires }: PropsSemaine) {
  // Nos moments libres (V2, AG3) : quand vous êtes libres tous les deux cette semaine. Rien si un horaire manque.
  const avecMoments = useReglage(REGLAGE_MOMENTS, true);
  const libres = avecMoments ? phraseMoments(momentsLibres(horaires, taches, jours, now), now) : "";
  return (
    <>
      {libres && <p className="moments-libres"><b>Libres tous les deux :</b> {libres}.</p>}
      <ul className="semaine-liste">
        {jours.map((j) => {
          const liste = duJour(taches, j, today);
          const montres = liste.slice(0, 5);
          return (
            <li key={j}>
              {/* Pas d'aria-label : le nom lu commence par ce qu'on voit (« jeu 3 »), pour le Contrôle vocal (WCAG 2.5.3). */}
              <button className={`jour-rang${j === today ? " auj" : ""}`} data-jour={j} onClick={() => onJour(j)}>
                <span className="jr-date"><span>{j === today ? "Auj." : court(j)}</span><b>{numero(j)}</b><span className="vh">, {libelleJour(j, now)}{liste.length > montres.length ? `, ${liste.length} choses` : ""}.</span></span>
                <span className="jr-corps">
                  {travail.get(j) && <span className={`jr-travail code-${travail.get(j)!.toLowerCase()}`}>{phraseDe(travail.get(j)!)}</span>}
                  {travailAutre.get(j) && <span className={`jr-travail de-lautre code-${travailAutre.get(j)!.toLowerCase()}`}>{nomAutre}, {phraseDe(travailAutre.get(j)!).replace(/^./, (c) => c.toLowerCase())}</span>}
                  {apercu?.jour === j && <span className="jr-puce apercu-p" {...porte("apercu", apercu.titre, j)}>{apercu.heure ? heureFr(apercu.heure) + " " : ""}{apercu.titre}<span className="vh"> (aperçu, pas encore ajouté)</span></span>}
                  {liste.length ? (
                    <>
                      <span className="jr-charge">
                        {(["moi", "elle"] as Personne[]).filter((p) => charge(liste, p) > 0).map((p) => <i key={p} className={p}>{charge(liste, p)} pour {nomDe(noms, p)}</i>)}
                      </span>
                      <span className="jr-puces">
                        {montres.map((t) => <span key={t.id} className={`jr-puce ${classeQui(t)}`} {...(mobile(t) ? porte(t.id, t.titre, j) : {})}><Pastilles qui={t.qui} noms={noms} label={t.qui === "nous" ? "À deux" : `Pour ${nomDe(noms, t.qui)}`} /><span className="jr-texte">{t.heure && t.jour === j ? heureFr(t.heure) + " " : ""}{t.titre}</span></span>)}
                        {liste.length > montres.length && <span className="jr-puce plus">+ {liste.length - montres.length}</span>}
                      </span>
                    </>
                  ) : travail.get(j) && CODES[travail.get(j)!].travail ? null : <span className="jr-libre">Journée libre</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="aide-champ">Ce qui est à deux compte pour {nomDe(noms, "moi")} et pour {nomDe(noms, "elle")}. Garde le doigt sur une chose pour la glisser vers un autre jour.</p>
    </>
  );
}

// Les lignes du jour regardé des autres modules (les corvées de Maison aujourd'hui, les échéances du Budget), lues par la base (le registre) : les modules ne s'appellent pas entre eux.
function LignesModules(ctx: ContexteModule) {
  const { actifs } = useModulesActifs();
  return <>{actifs.filter((m) => m.Journee && m.etat === "construit").map((m) => { const J = m.Journee!; return <J key={m.id} {...ctx} />; })}</>;
}
