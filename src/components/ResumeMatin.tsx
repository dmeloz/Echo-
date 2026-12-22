import { CalendarDays, History, LayoutGrid, Handshake, ListChecks, Moon, Sunrise, User, Volume2, X } from "pulsoicon-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { auJour } from "../lib/dates";
import { construireResume, texteLu, type SectionResume } from "../lib/resume";
import { meteo, phraseMeteo, type Meteo } from "../lib/meteo";
import type { Noms, Personne, Tache } from "../lib/types";
import type { Module } from "../modules/contrat";
import { db } from "../data/db";
import { faitDepuisHier } from "../lib/echo/journal";
import { poserReglage, useHoraires, useReglage } from "../data/hooks";
import { sansDoublons } from "../lib/doublons";

interface Props { taches: Tache[]; noms: Noms; proprio: Personne; now: Date; modules?: Module[] }
interface DitModule { id: string; libelle: string; phrases: string[] }

const ICONES: Record<SectionResume["id"], typeof Sunrise> = { agenda: CalendarDays, important: ListChecks, propose: Handshake, autre: User, semaine: CalendarDays };
const parle = () => typeof window !== "undefined" && "speechSynthesis" in window;

// Le résumé du matin : un petit bouton soleil en haut de l'accueil, à côté de la loupe, qui ouvre la journée racontée
// dans une fenêtre. Un point orange le signale le matin tant qu'il n'est pas lu. On peut le couper dans les Réglages.
export function ResumeMatin({ taches: toutes, noms, proprio, now, modules = [] }: Props) {
  // Le travail et les Repos d'iCloud ne sont pas dits deux fois (lib/doublons) : Mes horaires passe devant.
  const { taches, horaires } = sansDoublons(toutes, useHoraires());
  const actif = useReglage("resumeMatin", true);
  const luLe = useReglage<string | null>("resumeLu", null);
  const [ouvert, setOuvert] = useState(false);
  const [part, setPart] = useState(false); // il s'efface vers son bouton (plus vite qu'il n'est venu), puis disparaît
  const sortie = useRef(0);
  const [lecture, setLecture] = useState(false);
  const fermer = useRef<HTMLButtonElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  useEffect(() => () => clearTimeout(sortie.current), []);
  const [echo, setEcho] = useState<ReturnType<typeof faitDepuisHier> | null>(null); // ce qu'Echo a fait depuis hier (le matin seulement)
  const [dits, setDits] = useState<DitModule[] | null>(null); // null : pas encore lu
  const today = auJour(0, now);
  const lu = luLe === today;
  // Après 18 h, le soleil devient une lune : le résumé raconte demain (on prépare la journée la veille au soir).
  const soir = now.getHours() >= 18;
  const jourResume = soir ? auJour(1, now) : today;
  const travail = horaires.find((h) => h.qui === proprio && h.jour === jourResume)?.code;
  // Le temps qu'il fait, lu à l'ouverture (rien si on ne l'a pas).
  const [ciel, setCiel] = useState<Meteo | null>(null);
  useEffect(() => { if (!ouvert) return; let vivant = true; meteo().then((m) => { if (vivant) setCiel(m); }); return () => { vivant = false; }; }, [ouvert]);

  useEffect(() => {
    if (!ouvert) return;
    document.documentElement.classList.add("feuille-ouverte");
    fermer.current?.focus();
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") terminer(); };
    addEventListener("keydown", touche);
    return () => { document.documentElement.classList.remove("feuille-ouverte"); removeEventListener("keydown", touche); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert]);

  // Le journal d'Echo, partagé au foyer, lu à l'ouverture. Le soir, le résumé parle de demain : il n'a rien à y faire.
  useEffect(() => {
    if (!ouvert || soir) { setEcho(null); return; }
    let vivant = true;
    const hier = new Date(); hier.setDate(hier.getDate() - 1); hier.setHours(0, 0, 0, 0);
    db.echo_journal.where("quand").aboveOrEqual(hier.getTime()).toArray().then((l) => { if (vivant) setEcho(faitDepuisHier(l)); }).catch(() => {});
    return () => { vivant = false; };
  }, [ouvert, soir]);

  // Ce que les modules allumés ont à dire (champ « matin » du contrat) : 2 phrases au plus chacun, lues à l'ouverture.
  const parlent = modules.filter((m) => m.matin && m.etat === "construit");
  const quiParle = parlent.map((m) => m.id).join(",");
  useEffect(() => {
    if (!ouvert) return;
    let vivant = true;
    setDits(null);
    // Un module qui se trompe se tait : il ne fait pas taire les autres.
    Promise.all(parlent.map(async (m): Promise<DitModule> => {
      let phrases: unknown = [];
      try { phrases = await m.matin!({ jour: jourResume, demain: soir }); } catch { /* rien à dire */ }
      return { id: m.id, libelle: m.libelle, phrases: (Array.isArray(phrases) ? phrases : []).filter((p): p is string => typeof p === "string" && !!p.trim()).slice(0, 2) };
    })).then((d) => { if (vivant) setDits(d.filter((x) => x.phrases.length)); });
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert, jourResume, soir, quiParle]);

  if (!actif) return null;
  const demainMatin = new Date(now); demainMatin.setDate(now.getDate() + 1); demainMatin.setHours(6, 0, 0, 0);
  const r = construireResume(taches, noms, proprio, soir ? demainMatin : now, travail, soir, phraseMeteo(ciel, jourResume, soir ? 0 : now.getHours()));
  const modulesDits = dits ?? [];
  // « Rien de prévu. Profite. » serait faux si un module a quelque chose à dire juste en dessous.
  const sansProfite = (t: string) => (modulesDits.length ? t.replace(/Rien de prévu (aujourd'hui|demain)\. Profite\./, "Pas de tâche $1.") : t);

  function terminer() {
    if (parle()) speechSynthesis.cancel();
    setLecture(false);
    if (!lu) poserReglage("resumeLu", today);
    // La fermeture ne dépend pas de la fin de l'animation : un minuteur de la durée de sortie (--m-sortie) la termine.
    // Le focus revient au bouton seulement s'il n'est pas déjà ailleurs (on a pu toucher la barre d'écriture pendant la sortie).
    const fin = () => {
      const ici = document.activeElement;
      setOuvert(false); setPart(false);
      if (!ici || ici === document.body || ici.closest(".resume")) bouton.current?.focus({ preventScroll: true });
    };
    clearTimeout(sortie.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { fin(); return; }
    setPart(true);
    sortie.current = window.setTimeout(fin, parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--m-sortie")) || 260);
  }
  // Rouvert pendant sa sortie : il reste là, et le focus revient dedans (l'effet d'ouverture ne rejoue pas).
  const ouvrir = () => { clearTimeout(sortie.current); setPart(false); if (ouvert) fermer.current?.focus(); else setOuvert(true); };
  const ecouter = () => {
    if (!parle()) return;
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); setLecture(false); return; }
    // Comme à l'écran : la phrase de fin seulement une fois que les modules ont parlé.
    const u = new SpeechSynthesisUtterance(texteLu({ ...r, phrase: sansProfite(r.phrase), fin: dits === null ? "" : r.fin }, modulesDits.map((d) => `${d.libelle} : ${d.phrases.join(" ")}`), echo?.lignes.length ? `Echo a fait depuis hier : ${echo.lignes.join(" ; ")}.` : ""));
    u.lang = "fr-FR";
    u.onend = () => setLecture(false);
    setLecture(true);
    speechSynthesis.speak(u);
  };
  // D'abord ce qui est à soi, puis le commun (ce que disent les modules), puis la journée de l'autre.
  const soi = r.sections.filter((s) => s.id !== "autre");
  const lautre = r.sections.find((s) => s.id === "autre");
  const bloc = (s: SectionResume, i: number) => {
    const Icone = ICONES[s.id];
    return (
      <section key={s.id} className={`resume-bloc${s.id === "autre" ? " elle" : ""}`} style={{ animationDelay: `${120 + i * 45}ms` }}>
        <span className="resume-icone" aria-hidden="true"><Icone size={18} strokeWidth={1.8} /></span>
        <div>
          <h3>{s.titre}</h3>
          {s.phrase && <p>{s.phrase}</p>}
          {s.lignes.length > 0 && <ul>{s.lignes.map((l, k) => <li key={k}>{l.heure && <span>{l.heure}</span>}{l.texte}</li>)}</ul>}
        </div>
      </section>
    );
  };
  const date = (soir ? demainMatin : now).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <button type="button" className={`matin-bouton${!lu && now.getHours() < 12 ? " nouveau" : ""}`} aria-label={soir ? "Ta journée de demain" : lu ? "Revoir le résumé du matin" : "Ouvrir ton résumé du matin"} ref={bouton} onClick={ouvrir}>
        {soir ? <Moon size={20} strokeWidth={2} /> : <Sunrise size={20} strokeWidth={2} />}
      </button>

      {ouvert && createPortal(
        <>
        <div className={`resume-fond${part ? " part" : ""}`} aria-hidden="true" onClick={terminer} />
        <div className={`resume${part ? " part" : ""}`} role="dialog" aria-modal="true" aria-labelledby="resume-titre">
          <div className="resume-haut">
            <button ref={fermer} className="rond-fermer" aria-label="Fermer le résumé" onClick={terminer}><X size={20} strokeWidth={2.2} /></button>
          </div>
          <div className="resume-corps" tabIndex={0} role="region" aria-labelledby="resume-titre">
            <span className="resume-date">{date}</span>
            <h2 id="resume-titre">{soir ? `Demain, ${noms[proprio]}` : `Bonjour ${noms[proprio]}`}</h2>
            <p className="resume-phrase">{sansProfite(r.phrase)}</p>
            {soi.map((s, i) => bloc(s, i))}
            {modulesDits.map((d, i) => (
              <section key={d.id} className="resume-bloc" style={{ animationDelay: `${120 + (soi.length + i) * 45}ms` }}>
                <span className="resume-icone" aria-hidden="true"><LayoutGrid size={18} strokeWidth={1.8} /></span>
                <div>
                  <h3>{d.libelle}</h3>
                  {d.phrases.map((p, k) => <p key={k}>{p}</p>)}
                </div>
              </section>
            ))}
            {lautre && bloc(lautre, soi.length + modulesDits.length)}
            {/* Ce qu'Echo a fait, pour les deux : après les journées, et rien du tout s'il n'a rien fait. */}
            {dits !== null && echo && echo.lignes.length > 0 && (
              <section className="resume-bloc" style={{ animationDelay: `${120 + (r.sections.length + modulesDits.length) * 45}ms` }}>
                <span className="resume-icone" aria-hidden="true"><History size={18} strokeWidth={1.8} /></span>
                <div>
                  <h3>Ce qu'Echo a fait depuis hier</h3>
                  <ul className="resume-echo">{echo.lignes.map((l, k) => <li key={k}>{l}</li>)}</ul>
                  <p className="resume-note">{echo.reste > 0 ? `Et ${echo.reste} autre${echo.reste > 1 ? "s" : ""}. ` : ""}Tout est dans Réglages → Echo.</p>
                </div>
              </section>
            )}
            {/* Il se termine : une phrase de fin, une fois que les modules ont parlé (elle ne saute pas au-dessus d'eux). */}
            {dits !== null && (r.sections.length > 0 || modulesDits.length > 0) && <p className="resume-fin" style={{ animationDelay: `${120 + (r.sections.length + modulesDits.length) * 45}ms` }}>{r.fin}</p>}
            {!r.sections.length && dits !== null && !dits.length && <p className="resume-vide">{soir ? "Rien d'écrit pour demain. Note une chose avec l'étoile si elle te vient ce soir." : "Rien d'écrit pour aujourd'hui. Note une chose en bas de l'accueil quand elle te vient."}</p>}
          </div>
          <div className="resume-pied">
            {parle() && <button className="bouton second" onClick={ecouter} aria-pressed={lecture}><Volume2 size={18} strokeWidth={2} /> {lecture ? "Arrêter" : "Écouter"}</button>}
            <button className="bouton" onClick={terminer}>{soir ? "Bonne soirée" : "Commencer ma journée"}</button>
          </div>
        </div>
        </>,
        document.body,
      )}
    </>
  );
}
