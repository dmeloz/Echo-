import { Sparkles } from "pulsoicon-react";
import { PhotoPourEcho } from "../../components/PhotoPourEcho";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { auJour, heureFr, libelleJour, minutes } from "../../lib/dates";
import { autre, type Personne, type Tache } from "../../lib/types";
import { changerHeure, changerHoraire, deplacer } from "../../data/actions";
import { nomDe, poserReglage, useHoraires, useReglage, useTaches } from "../../data/hooks";
import { useModulesActifs } from "../registre";
import type { ContexteModule } from "../contrat";
import { charge, duJour, faitesDuJour, joursAVenir, proposerDeplacement, proposerRepos, trous, hm } from "./semaine";
import { CODES, heuresDe, phraseDe, type Code } from "../../lib/horaires";
import { aHorairesFixes } from "../../lib/fixes";
import { joursIcloud, sansDoublons } from "../../lib/doublons";
import { VueMois } from "./Mois";
import { PageHoraires } from "../horaires/PageHoraires";
import { ChoixCode } from "../horaires/Feuille";
import { CalendarClock, ChevronLeft, Plus } from "pulsoicon-react";
import { vibrer } from "../../lib/gestes";

type Vue = "jour" | "semaine" | "mois";
const NOM_VUE: Record<Vue, string> = { jour: "Jour", semaine: "Semaine", mois: "Mois" };
const VUES: Vue[] = ["jour", "semaine", "mois"];
const court = (jour: string) => new Date(jour + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
const numero = (jour: string) => new Date(jour + "T12:00:00").getDate();
const classeQui = (t: Tache) => (t.qui === "nous" ? "nous" : t.qui);

// Le planning : aujourd'hui et les six jours suivants, jour par jour ou toute la semaine d'un coup.
// Il lit les mêmes tâches que l'accueil (celles qui ont un jour, et une heure si on veut).
export function PagePlanning({ noms, proprio, now, ouvrir, aller, creer }: ContexteModule) {
  const toutes = useTaches();
  const choix = useReglage<string>("planningVue", "jour");
  const vue: Vue = choix === "semaine" || choix === "mois" ? choix : "jour";
  const [sousPage, setSousPage] = useState(false); // « Mes horaires » : une sous-page de l'Agenda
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

  // Glisser vers la droite fait un pas en arrière, comme le bouton retour : de la saisie à la feuille, de la feuille à l'Agenda.
  // Rechoisir Agenda dans le menu (detail « debut ») ramène tout de suite à l'Agenda.
  const pasInterne = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    if (!sousPage) return;
    const retour = (e: Event) => { if ((e as CustomEvent).detail === "debut" || !pasInterne.current?.()) setSousPage(false); };
    addEventListener("echo-retour", retour);
    return () => removeEventListener("echo-retour", retour);
  }, [sousPage]);
  if (sousPage) return (
    <>
      <button type="button" className="retour-agenda" onClick={() => { if (!pasInterne.current?.()) setSousPage(false); }}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Agenda</button>
      <PageHoraires noms={noms} proprio={proprio} now={now} aller={() => {}} ouvrir={ouvrir} retour={pasInterne} />
    </>
  );

  const entete = typeof document === "undefined" ? null : document.getElementById("entete-module");

  return (
    <>
      {/* Ajouter : un bouton bien visible en haut, pour le jour regardé (aujourd'hui en vue Mois). */}
      {entete && creer && createPortal(
        <button type="button" className="pilule-entete" onClick={() => creer({ jour: vue === "mois" ? today : jourVu })}><Plus size={17} strokeWidth={2.4} />Ajouter</button>, entete)}
      {/* Les vues : trois mots posés sur la page, une goutte de verre glisse sous le mot choisi. Mes horaires : un rond à droite. */}
      <div className="agenda-barre">
        <div className="vues" role="tablist" aria-label="Vue" style={{ "--i": VUES.indexOf(vue) } as React.CSSProperties}>
          <span className="vues-goutte" aria-hidden="true" />
          {VUES.map((v) => (
            <button key={v} type="button" role="tab" aria-selected={vue === v} onClick={() => { vibrer(4); poserReglage("planningVue", v); }}>{NOM_VUE[v]}</button>
          ))}
        </div>
        <button type="button" className="rond-horaires" aria-label="Mes horaires" onClick={() => setSousPage(true)}><CalendarClock size={19} strokeWidth={1.8} /></button>
      </div>

      {vue === "mois" ? <VueMois taches={taches} travail={pastilles} de={autreEnPastille ? nomAutre : undefined} today={today} onJour={choisirJour} /> : <>

      <div className="bande-jours" role="group" aria-label="Choisir le jour">
        {bande.map((j) => {
          const liste = duJour(taches, j, today);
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

      {vue === "jour"
        ? <VueJour key={jourVu} taches={taches} jour={jourVu} today={today} now={now} noms={noms} ouvrir={ouvrir} travail={travail.get(jourVu)} travailIcloud={dIcloud.has(jourVu)} travailAutre={travailAutre.get(jourVu)} nomAutre={nomAutre} proprio={proprio} aller={aller} creer={creer} />
        : <VueSemaine taches={taches} jours={jours} today={today} now={now} noms={noms} proprio={proprio} lautre={lautre} travail={travail} travailAutre={travailAutre} nomAutre={nomAutre} onJour={choisirJour} />}
      </>}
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
function BlocGlissable({ t, children }: { t: Tache; children: React.ReactNode }) {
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
        if (g.actif && g.crans) void changerHeure(t, heureA(g.crans));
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

function VueJour({ taches, jour, today, now, noms, ouvrir, travail, travailIcloud, travailAutre, nomAutre, proprio, aller, creer }: { taches: Tache[]; jour: string; today: string; now: Date; noms: ContexteModule["noms"]; ouvrir: (t: Tache) => void; travail?: Code; travailIcloud?: boolean; travailAutre?: Code; nomAutre: string; proprio: Personne; aller: (id: string) => void; creer?: ContexteModule["creer"] }) {
  const aideVue = useReglage("agendaAideVue", false);
  const liste = duJour(taches, jour, today);
  const avecHeure = liste.filter((t) => t.heure && t.jour === jour);
  const sansHeure = liste.filter((t) => !t.heure || t.jour !== jour);
  const faites = faitesDuJour(taches, jour);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Les trous de la journée, rangés entre les choses à heure. Pas pour un jour passé, ni sans moyen de créer.
  const libres = creer && jour >= today && liste.length > 0 ? trous(avecHeure, jour === today ? nowMin : 0) : [];
  const rangs = [...avecHeure.map((t) => ({ m: minutes(t.heure), t, libre: null as null | { de: number; a: number } })), ...libres.map((l) => ({ m: l.de, t: null as Tache | null, libre: l }))].sort((a, b) => a.m - b.m);
  // Le trait « maintenant » se pose avant la première chose à venir (un trou commence toujours à maintenant ou après).
  const iMaintenant = jour === today ? rangs.findIndex((r) => (r.libre ? r.m >= nowMin : r.m > nowMin)) : -1;
  const trait = <span className="maintenant-p" role="img" aria-label={`Il est ${heureFr(hm(nowMin))}`} />;
  const ligne = (t: Tache) => (
    <li key={t.id}>
      <button className={`bloc-p ${classeQui(t)}${t.fait ? " fait" : ""}${t.evt ? " evt" : ""}`} onClick={() => ouvrir(t)}>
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
      {!liste.length && !faites.length && (
        <div className="vide-jour"><b>Rien de prévu ce jour-là</b><span>Aucune tâche, aucun rendez-vous.</span>{creer && jour >= today && <button type="button" className="bouton-texte" onClick={() => creer({ jour })}>Ajouter ce jour-là</button>}</div>
      )}
      {(avecHeure.length > 0 || libres.length > 0) && (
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
              <BlocGlissable t={r.t!}>{ligne(r.t!)}</BlocGlissable>
            </li>
          ))}
          {jour === today && iMaintenant === -1 && <li className="lt-rang fin">{trait}</li>}
        </ol>
      )}
      <LignesModules noms={noms} proprio={proprio} now={now} ouvrir={ouvrir} aller={aller} jour={jour} />
      {sansHeure.length > 0 && (
        <>
          <span className="lab">Sans heure</span>
          <ul className="sans-heure">{sansHeure.map(ligne)}</ul>
        </>
      )}
      {faites.length > 0 && <details className="faites"><summary>{faites.length} fait{faites.length > 1 ? "s" : ""}</summary><ul className="sans-heure">{faites.map(ligne)}</ul></details>}
      {/* Une lettre, un flyer, une carte de rendez-vous : Echo liste les dates qu'il y lit, et on choisit (V2, AS1). */}
      {jour >= today && <PhotoPourEcho>Ajouter depuis une photo (lettre, flyer, carte de rendez-vous)</PhotoPourEcho>}
      {/* L'astuce du geste : montrée tant qu'on ne l'a pas fermée, puis plus jamais. */}
      {!aideVue && avecHeure.length > 0 && (
        <p className="aide-champ aide-fermable">Garde le doigt sur une chose à heure puis glisse vers le haut ou le bas pour changer son heure. <button type="button" className="bouton-texte" onClick={() => poserReglage("agendaAideVue", true)}>Compris</button></p>
      )}
    </section>
  );
}

interface PropsSemaine { travail: Map<string, Code>; travailAutre: Map<string, Code>; nomAutre: string; taches: Tache[]; jours: string[]; today: string; now: Date; noms: ContexteModule["noms"]; proprio: Personne; lautre: Personne; onJour: (j: string) => void }

function VueSemaine({ travail, travailAutre, nomAutre, taches, jours, today, now, noms, onJour }: PropsSemaine) {

  return (
    <>
      <ul className="semaine-liste">
        {jours.map((j) => {
          const liste = duJour(taches, j, today);
          const montres = liste.slice(0, 5);
          return (
            <li key={j}>
              {/* Pas d'aria-label : le nom lu commence par ce qu'on voit (« jeu 3 »), pour le Contrôle vocal (WCAG 2.5.3). */}
              <button className={`jour-rang${j === today ? " auj" : ""}`} onClick={() => onJour(j)}>
                <span className="jr-date"><span>{j === today ? "Auj." : court(j)}</span><b>{numero(j)}</b><span className="vh">, {libelleJour(j, now)}{liste.length > montres.length ? `, ${liste.length} choses` : ""}.</span></span>
                <span className="jr-corps">
                  {travail.get(j) && <span className={`jr-travail code-${travail.get(j)!.toLowerCase()}`}>{phraseDe(travail.get(j)!)}</span>}
                  {travailAutre.get(j) && <span className={`jr-travail de-lautre code-${travailAutre.get(j)!.toLowerCase()}`}>{nomAutre}, {phraseDe(travailAutre.get(j)!).replace(/^./, (c) => c.toLowerCase())}</span>}
                  {liste.length ? (
                    <>
                      <span className="jr-charge">
                        {(["moi", "elle"] as Personne[]).filter((p) => charge(liste, p) > 0).map((p) => <i key={p} className={p}>{charge(liste, p)} pour {nomDe(noms, p)}</i>)}
                      </span>
                      <span className="jr-puces">
                        {montres.map((t) => <span key={t.id} className={`jr-puce ${classeQui(t)}`}>{t.heure && t.jour === j ? heureFr(t.heure) + " " : ""}{t.titre}</span>)}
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
      <p className="aide-champ">Ce qui est à deux compte pour {nomDe(noms, "moi")} et pour {nomDe(noms, "elle")}.</p>
    </>
  );
}

// Les lignes du jour regardé des autres modules (les corvées de Maison aujourd'hui, les échéances du Budget), lues par la base (le registre) : les modules ne s'appellent pas entre eux.
function LignesModules(ctx: ContexteModule) {
  const { actifs } = useModulesActifs();
  return <>{actifs.filter((m) => m.Journee && m.etat === "construit").map((m) => { const J = m.Journee!; return <J key={m.id} {...ctx} />; })}</>;
}
