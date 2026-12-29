import { CalendarClock, CalendarDays, Moon, Plus, Sun } from "pulsoicon-react";
import { useCallback, useEffect, useState } from "react";
import { CartePremier } from "../components/CartePremier";
import { LigneTache } from "../components/LigneTache";
import { auJour, heureFr, minutes } from "../lib/dates";
import { DUREE_RESPIRE, vibrer } from "../lib/gestes";
import { niveau } from "../lib/importance";
import { autre, type Noms, type Personne, type Tache } from "../lib/types";
import { changerNiveau, cocher, direMerci, effacerExemples, prendre, ranger, rendre, vuRendue } from "../data/actions";
import { SemaineAVenir } from "../components/SemaineAVenir";
import { REGLAGE_SEMAINE_VUE } from "../lib/momentsLibres";
import { enAttente, phraseProposition, propositionsPour, renduesA } from "../lib/proposer";
import { quandFait } from "../lib/messages";
import { triJour } from "../lib/ordre";
import { momentDe, phraseDuJour } from "../lib/moment";
import { meteo, phraseMeteo, type Meteo } from "../lib/meteo";
import { LigneDuTemps, type Trajet } from "../components/LigneDuTemps";
import { Chiffre } from "../components/Chiffre";
import { plusJours } from "../lib/dates";
import { poserReglage, useAvecPhoto, useHoraires, useReglage } from "../data/hooks";
import { CODES, ligneAccueil, prochainDebut } from "../lib/horaires";
import { departTravail, phraseDepart, type DepartTravail } from "../lib/trajet";
import type { Module } from "../modules/contrat";
import { tachesDuJour } from "../lib/journee";
import { changementHoraire } from "../lib/changementHoraire";
import { sansDoublons } from "../lib/doublons";
import { JourLibre } from "../components/JourLibre";
import { PointDuSoir } from "../components/PointDuSoir";
import { RAPPELS_DEFAUT, heureSoir, type Rappels } from "../data/rappels";
import { finirOuverture, lireOuverture } from "../lib/ouverture";
import { OUVRIR_DEPENSE } from "../modules/budget/donnees";
import { aVenir } from "../lib/aVenir";
import { enHaut } from "../lib/defilement";

interface Props { taches: Tache[]; noms: Noms; proprio: Personne; now: Date; modules: Module[]; onOuvrir: (t: Tache) => void; onAller: (id: string) => void; onCreer: () => void; pasRelie?: boolean; onRelier?: () => void }

const VISIBLES = 3; // « Ensuite » : trois lignes au plus, le reste se déplie.

// Accueil : une phrase, UNE chose mise en avant (en premier), la suite en calme, demain, la semaine. Les modules s'ouvrent par le menu glissant, pas d'ici.
type Filtre = "tout" | "moi" | "autre";

export function Aujourdhui({ taches: toutes, noms, proprio, now, modules, onOuvrir, onAller, onCreer, pasRelie = false, onRelier }: Props) {
  // Le travail et les Repos d'iCloud ne sont pas montrés deux fois (lib/doublons) : Mes horaires passe devant.
  const { taches: sansDoubles, horaires } = sansDoublons(toutes, useHoraires());
  // Ce que l'autre me propose (V2, VD2) : une question en haut de l'accueil, pas encore une ligne de ma journée.
  const propositions = propositionsPour(sansDoubles, proprio);
  const taches = propositions.length ? sansDoubles.filter((t) => !enAttente(t, proprio)) : sansDoubles;
  // Ce que l'autre m'a rendu (« Pas moi ») : dit une fois, la tâche est de nouveau dans ma journée.
  const rendues = renduesA(taches, proprio);
  const today = auJour(0, now);
  const demain = auJour(1, now);
  const vusBruts = useReglage<unknown>("horairesChangesVus", []);
  const vusChangements = Array.isArray(vusBruts) ? vusBruts.filter((x): x is string => typeof x === "string") : [];
  const changement = changementHoraire(horaires, taches, noms, proprio, vusChangements, now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const { ouvertes, faites } = tachesDuJour(taches, now);
  const tri = triJour(now);
  // Le panier « Ce soir » (V2, AU3) : rempli dans la journée, il attend le soir à part ; le point du soir le reprend.
  const panier = ouvertes.filter((t) => t.soir && !t.heure && t.jour === today);
  const liste = ouvertes.filter((t) => !panier.includes(t)).sort(tri);
  // Journée libre : la carte du milieu montre déjà le prochain et « prendre de l'avance » ; les listes plus bas ne les répètent pas.
  const av = !ouvertes.length ? aVenir(taches, now, proprio) : null;
  // Rien à faire mais un rendez-vous plus tard aujourd'hui : la journée n'est pas « libre », elle est calme.
  const rdvDuJour = av?.prochain?.jour === today ? av.prochain : null;
  const dejaMontres = new Set([av?.prochain?.id, ...(av?.avance ?? []).map((t) => t.id)]);
  const pourDemainTout = taches.filter((t) => !t.fait && t.jour === demain).sort(tri);
  const pourDemain = pourDemainTout.filter((t) => !dejaMontres.has(t.id));
  // Cette semaine : après demain, jusqu'à dans six jours (tâches et rendez-vous), dans l'ordre des jours.
  const finSemaine = plusJours(today, 6);
  const cetteSemaine = taches.filter((t) => !t.fait && t.jour > demain && t.jour <= finSemaine && !dejaMontres.has(t.id))
    .sort((a, b) => a.jour.localeCompare(b.jour) || (a.heure ? minutes(a.heure) : 9999) - (b.heure ? minutes(b.heure) : 9999) || a.cree - b.cree);
  const nomJour = (j: string) => new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" });
  const total = ouvertes.length + faites.length;
  const pct = total ? Math.round((faites.length / total) * 100) : 0;
  const [toutVoir, setToutVoir] = useState(false);
  const [respire, setRespire] = useState<string | null>(null);

  // La page suit l'heure (lib/moment) : la phrase compte quand une chose approche, et le soir elle fait le bilan et regarde demain.
  const moment = momentDe(now.getHours());
  const aHeure = taches.filter((t) => t.jour === today && t.heure && !t.fait).sort((a, b) => minutes(a.heure) - minutes(b.heure));
  const premiereDemain = [...pourDemainTout].sort((a, b) => (a.heure ? minutes(a.heure) : 9999) - (b.heure ? minutes(b.heure) : 9999))[0];
  const phrase = phraseDuJour({ ouvertes: ouvertes.length, faites: faites.length, aHeure, demain: premiereDemain, nowMin }, moment);
  // La météo déjà lue pour le résumé du matin (gardée 3 h) : aujourd'hui, et le soir celle de demain.
  const [meteoDuJour, setMeteoDuJour] = useState<Meteo | null>(null);
  useEffect(() => { let vivant = true; meteo().then((m) => { if (vivant) setMeteoDuJour(m); }); return () => { vivant = false; }; }, [today]);
  const ciel = moment === "soir" ? (phraseMeteo(meteoDuJour, demain, 0) && `Demain : ${phraseMeteo(meteoDuJour, demain, 0)}`) : phraseMeteo(meteoDuJour, today, now.getHours());
  const premiere = liste[0];
  // « Ensuite » peut montrer tout, seulement ce qui est pour soi, ou ce qui est pour l'autre (gardé sur le téléphone).
  const filtre = useReglage<Filtre>("filtreQui", "tout");
  const lautre = autre(proprio);
  // « Plus tard » sur la ligne du foyer : elle revient deux semaines après (un téléphone seul par choix n'est pas harcelé).
  const relierPlusTard = useReglage<number>("relierPlusTard", 0);
  const direRelier = pasRelie && !!onRelier && now.getTime() - relierPlusTard > 14 * 86_400_000;
  const garde = (t: Tache) => filtre === "tout" || t.qui === "nous" || t.qui === (filtre === "moi" ? proprio : lautre);
  const resteTout = liste.slice(1);
  const reste = resteTout.filter(garde);
  const montres = toutVoir ? reste : reste.slice(0, VISIBLES);
  const avecPhoto = useAvecPhoto();
  // Une seule petite ligne pour le travail du jour ; elle disparaît une fois le travail fini.
  const codeDuJour = horaires.find((h) => h.qui === proprio && h.jour === today)?.code;
  const travail = ligneAccueil(codeDuJour, nowMin);
  // « pars à 7 h 30 » : l'heure de départ pour le prochain début de travail (Réglages → Agenda → Trajets).
  const debut = prochainDebut(codeDuJour, nowMin);
  const trajets = useReglage<unknown>("trajets", null);
  const [depart, setDepart] = useState<{ pour: string; d: DepartTravail } | null>(null);
  const [essai, setEssai] = useState(0);
  // Le trajet est demandé pour le prochain début de travail ; une fois au travail, pour le premier début du jour
  // (sa durée sert encore à dessiner le retour sur la frise).
  const premierDebut = codeDuJour ? CODES[codeDuJour].plages[0]?.[0] ?? null : null;
  const cibleTrajet = debut ?? premierDebut;
  useEffect(() => {
    if (!essai) setDepart(null); // un réglage changé : l'ancienne heure ne vaut plus (un nouvel essai garde la ligne en attendant)
    if (!cibleTrajet) return;
    let vivant = true, minuteur = 0;
    departTravail(today, cibleTrajet).then((d) => {
      if (!vivant) return;
      if (typeof d !== "string") setDepart({ pour: `${today} ${cibleTrajet}`, d });
      // Pas de réseau, ou la session pas encore prête : on réessaie un peu plus tard (4 fois au plus).
      if ((d === "service" || (typeof d !== "string" && d.aRevoir)) && essai < 4) minuteur = window.setTimeout(() => setEssai((n) => n + 1), 60_000);
    }).catch(() => {});
    return () => { vivant = false; clearTimeout(minuteur); };
  }, [today, cibleTrajet, trajets, essai]);
  // Plus affichée une fois l'heure de départ passée (ou si elle tombe la veille).
  const pars = debut && depart?.pour === `${today} ${debut}` && depart.d.depart < debut ? phraseDepart(depart.d, (h) => heureFr(h).replace(/^0/, ""), `${String(Math.floor(nowMin / 60)).padStart(2, "0")}:${String(nowMin % 60).padStart(2, "0")}`) || null : null;
  // Le point du soir : à l'heure du soir (Réglages → Notifications), jusqu'à ce qu'on le ferme. Seules mes tâches (et celles à deux) passent à demain.
  const soir = heureSoir(useReglage<Rappels>("rappels", RAPPELS_DEFAUT));
  // La notification du soir touchée (« aujourdhui/soir ») : la carte revient, même déjà fermée ce soir.
  const [soirDemande, setSoirDemande] = useState(() => lireOuverture("aujourdhui") === "soir");
  // Chaque notification touchée compte : la carte est sous la journée, on la fait venir à l'écran (V2, AU1).
  const [appelSoir, setAppelSoir] = useState(() => (soirDemande ? 1 : 0));
  useEffect(() => {
    finirOuverture("aujourdhui");
    const ouvrir = () => { if (lireOuverture("aujourdhui") === "soir") { setSoirDemande(true); setAppelSoir((n) => n + 1); } finirOuverture("aujourdhui"); };
    addEventListener("echo-ouvrir", ouvrir);
    return () => removeEventListener("echo-ouvrir", ouvrir);
  }, []);
  useEffect(() => {
    if (!appelSoir) return;
    const id = requestAnimationFrame(() => {
      const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.querySelector(".point-soir")?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(id);
  }, [appelSoir]);
  const carteSoir = useReglage("pointSoir", true), soirVu = useReglage<string>("soirVu", "");
  const pointSoir = soirDemande || (carteSoir && soirVu !== today && nowMin >= minutes(soir));
  const faitesMiennes = faites.filter((t) => t.qui === proprio || t.qui === "nous").length;
  const resteSoir = ouvertes.filter((t) => (t.qui === proprio || t.qui === "nous") && !t.ical);
  const avecBudget = modules.some((m) => m.id === "budget" && m.etat === "construit");
  const noterDepense = () => { try { sessionStorage.setItem(OUVRIR_DEPENSE, "1"); } catch { /* rien */ } onAller("budget"); };
  // Le parcours du jour sur la frise : l'aller avant le travail (l'heure de départ calculée si on l'a), le retour après.
  const plagesDuJour = codeDuJour ? CODES[codeDuJour].plages : [];
  const trajetsDuJour: Trajet[] = [];
  // Seulement avec un trajet calculé pour aujourd'hui (un autre jour ou d'autres adresses : rien).
  const dureeTrajet = depart?.pour.startsWith(today + " ") ? depart.d.minutes : null;
  if (plagesDuJour.length && dureeTrajet) {
    const arrivee = minutes(plagesDuJour[0][0]), sortie = minutes(plagesDuJour.at(-1)![1]);
    const calcule = depart!.pour === `${today} ${plagesDuJour[0][0]}` ? minutes(depart!.d.depart) : null;
    trajetsDuJour.push([calcule !== null && calcule < arrivee ? calcule : Math.max(0, arrivee - dureeTrajet), arrivee], [sortie, Math.min(24 * 60 - 1, sortie + dureeTrajet)]);
  }
  // Poser une ligne ailleurs : devant une voisine, tout en haut (elle passe « En premier ») ou après la dernière ligne montrée.
  const poserLigne = (t: Tache, avantId: string | null) => {
    const apresDerniere = () => { const sans = liste.filter((x) => x.id !== t.id); const d = montres.filter((x) => x.id !== t.id).at(-1); return d ? sans[sans.indexOf(d) + 1]?.id ?? null : null; };
    ranger(liste, t.id, avantId === "haut" ? premiere.id : avantId ?? apresDerniere(), now);
  };
  const ligne = (t: Tache) => <LigneTache key={t.id} t={t} n={niveau(t, now)} noms={noms} proprio={proprio} onCocher={cocher} onOuvrir={onOuvrir} onNiveau={changerNiveau} aPhoto={avecPhoto.has(t.id)} onRanger={t.fait ? undefined : poserLigne} />;
  // Une ligne du panier du soir : elle se coche et s'ouvre, mais ne se range pas parmi celles de la journée.
  const ligneSoir = (t: Tache) => <LigneTache key={t.id} t={t} n={niveau(t, now)} noms={noms} proprio={proprio} onCocher={cocher} onOuvrir={onOuvrir} onNiveau={changerNiveau} aPhoto={avecPhoto.has(t.id)} />;
  const listeSoir = panier.length > 0 && <ul className="taches">{panier.map(ligneSoir)}</ul>;
  // Ce que l'autre a coché aujourd'hui, dit en une phrase ; rien encore aujourd'hui : ce qu'il a fait hier (V2, VD5).
  const hier = plusJours(today, -1);
  const parLautreAuj = faites.filter((t) => t.faitPar === lautre);
  const parLautre = (parLautreAuj.length ? parLautreAuj : taches.filter((t) => t.fait && t.faitLe === hier && t.faitPar === lautre && !t.ex))
    .sort((a, b) => (b.fait ?? 0) - (a.fait ?? 0));
  const deHier = !parLautreAuj.length && parLautre.length > 0;
  const sansMerci = parLautre.filter((t) => !t.merci);
  // Le merci de l'autre pour ce que j'ai fait cette semaine : dit sur l'accueil le jour où on le voit, puis plus jamais.
  const mercisVus = useReglage<Record<string, string>>("mercisVus", {});
  const mercis = taches.filter((t) => t.fait && t.faitPar === proprio && t.merci === lautre && (t.faitLe ?? "") >= plusJours(today, -7)
    && (!mercisVus[t.id] || mercisVus[t.id] === today)).sort((a, b) => (b.fait ?? 0) - (a.fait ?? 0));
  const idsMercis = mercis.map((t) => t.id).join(",");
  useEffect(() => {
    if (!idsMercis) return;
    const garde = Object.fromEntries(Object.entries(mercisVus).filter(([, j]) => typeof j === "string" && j >= plusJours(today, -30)));
    let neuf = false;
    for (const id of idsMercis.split(",")) if (!garde[id]) { garde[id] = today; neuf = true; }
    if (neuf) poserReglage("mercisVus", garde);
  }, [idsMercis, mercisVus, today]);
  // La semaine à venir (V2, VD4) : le dimanche, une ligne propose d'y jeter un œil ; « Passer » la range jusqu'au dimanche suivant.
  const [semaineOuverte, setSemaineOuverte] = useState(false);
  const avecSemaine = useReglage("semaineDimanche", true), semaineVue = useReglage<string>(REGLAGE_SEMAINE_VUE, "");
  const proposeSemaine = avecSemaine && now.getDay() === 0 && semaineVue !== today;
  const ouvrirSemaine = () => { setSemaineOuverte(true); enHaut(); };
  const fermerSemaine = useCallback(() => setSemaineOuverte(false), []);

  // « Elle respire » puis part : la carte grossit à peine, un trait se trace, puis la tâche est cochée.
  const faitPremiere = (t: Tache) => {
    if (respire) return;
    vibrer(10);
    setRespire(t.id);
    setTimeout(() => { cocher(t); setRespire(null); }, DUREE_RESPIRE);
  };

  if (semaineOuverte) return <SemaineAVenir taches={taches} horaires={horaires} noms={noms} proprio={proprio} now={now} modules={modules} onFermer={fermerSemaine} onAller={onAller} onOuvrir={onOuvrir} />;
  return (
    <>
      {/* Deux volets : sur l'iPhone Duo, les deux pages de part et d'autre du pli (src/duo.css). Ailleurs ils ne se voient pas. */}
      <div className="volet v-g deux">
      <p className="phrase">{phrase}</p>
      {ciel && <p className="ciel">{ciel}</p>}
      {/* Un téléphone hors du foyer garde tout pour lui : ça se dit ici, pas seulement dans les Réglages
          (audit du 28/12 : un nouveau téléphone est resté seul onze jours sans que personne le voie). */}
      {direRelier && (
        <p className="autre-fait a-voir">Ce téléphone n'est pas relié au foyer : {noms[lautre]} ne voit pas ce que tu notes ici.{" "}
          <button type="button" className="bouton-texte" onClick={onRelier}>Relier</button>{" "}
          <button type="button" className="bouton-texte discret" onClick={() => poserReglage("relierPlusTard", now.getTime())}>Plus tard</button>
        </p>
      )}
      {parLautre.length > 0 && (
        <p className="autre-fait" key={`${parLautre[0].id}-${parLautre.length}`}>{deHier ? "Hier, " : ""}{noms[lautre]} a fait « {parLautre[0].titre} »{parLautre.length > 1 ? ` et ${parLautre.length - 1} autre${parLautre.length > 2 ? "s" : ""} chose${parLautre.length > 2 ? "s" : ""}` : ""}.{" "}
          {sansMerci.length > 0 ? <button type="button" className="bouton-texte" onClick={() => void direMerci(sansMerci, noms[lautre])}>Merci</button> : <small className="merci-dit">Merci dit.</small>}
        </p>
      )}
      {mercis.length > 0 && (
        <p className="autre-fait merci-recu" key={`merci-${mercis[0].id}`}>{noms[lautre]} te dit merci pour « {mercis[0].titre} »{mercis.length > 1 ? ` et ${mercis.length - 1} autre${mercis.length > 2 ? "s" : ""} chose${mercis.length > 2 ? "s" : ""}` : ""}.</p>
      )}
      {proposeSemaine && (
        <p className="autre-fait a-voir">La semaine à venir, en cinq minutes à deux ?{" "}
          <button type="button" className="bouton-texte" onClick={ouvrirSemaine}>Regarder</button>{" "}
          <button type="button" className="bouton-texte discret" onClick={() => poserReglage(REGLAGE_SEMAINE_VUE, today)}>Passer</button>
        </p>
      )}
      {/* Un horaire corrigé après coup, dit une fois avec ce qu'il touche (V2, AG2). « Vu » le range pour de bon sur ce téléphone. */}
      {changement && (
        <p className="autre-fait a-voir" key={changement.cle}>{changement.texte} <button type="button" className="bouton-texte" onClick={() => poserReglage("horairesChangesVus", [...vusChangements, changement.cle].slice(-40))}>Vu</button></p>
      )}
      {/* Une tâche donnée par l'autre arrive comme une question (V2, VD2) : on la prend, ou on la rend.
          Une seule à la fois : la suivante vient après la réponse, pour que l'accueil reste calme. */}
      {propositions.length > 0 && (
        <section className="proposition" key={propositions[0].id} aria-label={`Ce que ${noms[lautre]} te propose`}>
          <button type="button" className="proposition-texte" onClick={() => onOuvrir(propositions[0])}>{phraseProposition(propositions[0], noms, now)} Tu prends ?</button>
          <span className="proposition-gestes">
            {propositions.length > 1 && <small>et {propositions.length - 1} autre{propositions.length > 2 ? "s" : ""} ensuite</small>}
            <button type="button" className="bouton second petit" onClick={() => prendre(propositions[0])}>Je prends</button>
            <button type="button" className="bouton-texte" onClick={() => rendre(propositions[0], noms[lautre])}>Pas moi</button>
          </span>
        </section>
      )}
      {rendues.length > 0 && (
        <p className="autre-fait a-voir" key={`rendue-${rendues[0].id}-${rendues.length}`}>
          {noms[lautre]} te rend « {rendues[0].titre} »{rendues.length > 1 ? ` et ${rendues.length - 1} autre${rendues.length > 2 ? "s" : ""}` : ""}. {rendues.length > 1 ? "Elles sont de nouveau dans ta journée." : "Elle est de nouveau dans ta journée."}{" "}
          <button type="button" className="bouton-texte" onClick={() => { for (const t of rendues) vuRendue(t); }}>Vu</button>
        </p>
      )}
      {travail && codeDuJour && <p className={`travail-accueil code-${codeDuJour.toLowerCase()}`}>{travail}{pars ? `, ${pars}` : ""}</p>}
      <LigneDuTemps aHeure={aHeure} travail={codeDuJour} trajets={trajetsDuJour} nowMin={nowMin} onOuvrir={onOuvrir} />
      {taches.some((t) => t.ex) && (
        <div className="exemples">
          <span>Exemples pour essayer. Glisse une tâche vers la droite pour la monter, vers la gauche pour la descendre.</span>
          <button className="bouton-texte" onClick={() => quandFait(effacerExemples(), "Exemples effacés", "Pas effacé. Réessaie.")}>Effacer</button>
        </div>
      )}

      {premiere ? (
        <CartePremier key={premiere.id} t={premiere} noms={noms} proprio={proprio} now={now} respire={respire === premiere.id} onFait={faitPremiere} onOuvrir={onOuvrir} />
      ) : panier.length ? (
        <section className="g vide">
          <span className="vide-icone" aria-hidden="true"><Moon size={26} strokeWidth={1.5} /></span>
          <h2>Rien avant ce soir</h2>
          <p>Ce qui reste attend le soir, juste en dessous.</p>
        </section>
      ) : faites.length ? (
        <section className="g vide fini" aria-live="polite">
          <svg className="sceau" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" pathLength={1} /><path d="M15 24.5l6 6 12-13" pathLength={1} /></svg>
          <h2>Tout est fait</h2>
          <p>{pourDemain.length ? "La journée est libre. Demain est juste en dessous." : av?.prochain || av?.avance.length ? "La journée est libre." : "La journée est libre. Rien ne presse pour demain non plus."}</p>
          <JourLibre taches={taches} now={now} proprio={proprio} onOuvrir={onOuvrir} />
        </section>
      ) : (
        <section className="g vide">
          <span className="vide-icone" aria-hidden="true"><Sun size={26} strokeWidth={1.5} /></span>
          <h2>{rdvDuJour ? "Journée calme" : "Journée libre"}</h2>
          <p>{rdvDuJour ? "Rien à faire, juste un rendez-vous. Ajoute une chose, ou dis-la à Echo avec l'étoile en bas." : "Rien n'est prévu aujourd'hui. Ajoute une chose, ou dis-la à Echo avec l'étoile en bas."}</p>
          <JourLibre taches={taches} now={now} proprio={proprio} onOuvrir={onOuvrir} />
        </section>
      )}
      {/* Ajouter sans passer par Echo : un bouton visible, sous la carte du moment. */}
      <button type="button" className="lt-ajout" onClick={onCreer}><Plus size={18} strokeWidth={2.4} />Ajouter une tâche</button>

      </div>
      <div className="volet v-d deux">
      {(resteTout.length > 0 || faites.length > 0) && (
        <section className="g journee" aria-labelledby="lab-journee">
          <div className="taches-tete"><span className="lab" id="lab-journee">Ensuite</span>{faites.length > 0 && <span className="compte"><Chiffre valeur={faites.length} /> sur <Chiffre valeur={total} /> faites</span>}</div>
          {/* La barre n'arrive qu'avec la première chose faite : au réveil, pas de « 0 sur 6 » qui pèse. */}
          {faites.length > 0 && <div className="barre" aria-hidden="true"><i style={{ width: pct + "%" }} /></div>}
          {resteTout.length > 0 && (
            <div className="puces filtre-qui" role="group" aria-label="Montrer les tâches de">
              {([["tout", "Tout"], ["moi", "Moi"], ["autre", noms[lautre]]] as Array<[Filtre, string]>).map(([k, l]) => (
                <button key={k} type="button" className={`puce${k === "autre" && lautre === "elle" ? " p-elle" : ""}`} aria-pressed={filtre === k} onClick={() => poserReglage("filtreQui", k)}>{l}</button>
              ))}
            </div>
          )}
          {resteTout.length > 0 && !reste.length && <p className="filtre-vide">{filtre === "moi" ? "Rien d'autre pour toi aujourd'hui." : `Rien d'autre pour ${noms[lautre]} aujourd'hui.`}</p>}
          {montres.length > 0 && <ul className="taches">{montres.map(ligne)}</ul>}
          {reste.length > VISIBLES && (
            <button className="bouton-texte voir-plus" onClick={() => setToutVoir((v) => !v)}>
              {toutVoir ? "Montrer moins" : `Voir les ${reste.length - VISIBLES} autres`}
            </button>
          )}
          {faites.length > 0 && (
            <details className="faites">
              <summary>{faites.length} fait{faites.length > 1 ? "s" : ""} aujourd'hui</summary>
              <ul className="taches">{faites.map(ligne)}</ul>
            </details>
          )}
        </section>
      )}

      {/* Le panier « Ce soir » (V2, AU3), tant que le point du soir n'est pas là : ensuite, c'est lui qui le montre. */}
      {listeSoir && !pointSoir && (
        <section className="g journee panier-soir" aria-labelledby="lab-ce-soir">
          <div className="taches-tete"><span className="lab" id="lab-ce-soir"><Moon size={15} strokeWidth={1.6} animated={false} /> Ce soir</span><span className="compte">{panier.length}</span></div>
          {listeSoir}
        </section>
      )}
      {/* Le point du soir vient sous la journée : les blocs du haut gardent leur place à toute heure (V2, AU1). */}
      {pointSoir && <PointDuSoir today={today} faites={faitesMiennes} reste={resteSoir} avecBudget={avecBudget} onDepense={noterDepense} onFermer={() => setSoirDemande(false)}>{listeSoir}</PointDuSoir>}
      {/* Le foyer en direct : une carte vivante par module (glisser pour passer de l'une à l'autre). Les cartes gardent leur place ;
          la bande s'ouvre une fois sur la carte urgente (CarteVivante).
          Un module sans carte garde sa ligne calme de la journée. */}
      {modules.some((m) => m.Carte && m.etat === "construit") && (
        <section className="foyer-direct" aria-label="Le foyer en direct">
          {modules.filter((m) => m.Carte && m.etat === "construit").map((m) => { const C = m.Carte!; return <C key={m.id} noms={noms} proprio={proprio} now={now} aller={onAller} ouvrir={onOuvrir} />; })}
        </section>
      )}
      {modules.filter((m) => m.Journee && !m.Carte && m.etat === "construit").map((m) => { const J = m.Journee!; return <J key={m.id} noms={noms} proprio={proprio} now={now} aller={onAller} ouvrir={onOuvrir} />; })}

      {pourDemain.length > 0 && (
        <section className="g demain" aria-labelledby="lab-demain">
          <div className="taches-tete"><span className="lab" id="lab-demain"><CalendarClock size={15} strokeWidth={1.5} animated={false} /> Demain</span><span className="compte">{pourDemain.length}</span></div>
          <ul className="demain-liste">
            {pourDemain.slice(0, 3).map((t) => (
              <li key={t.id}><button onClick={() => onOuvrir(t)}><span>{t.titre}</span>{t.heure && <small>{heureFr(t.heure)}</small>}</button></li>
            ))}
          </ul>
          {pourDemain.length > 3 && <p className="demain-plus">et {pourDemain.length - 3} autre{pourDemain.length - 3 > 1 ? "s" : ""}</p>}
        </section>
      )}

      {cetteSemaine.length > 0 && (
        <section className="g demain" aria-labelledby="lab-semaine">
          <div className="taches-tete"><span className="lab" id="lab-semaine"><CalendarDays size={15} strokeWidth={1.5} animated={false} /> Cette semaine</span><span className="compte">{cetteSemaine.length}</span></div>
          <ul className="demain-liste">
            {cetteSemaine.slice(0, 3).map((t) => (
              <li key={t.id}><button onClick={() => onOuvrir(t)}><span>{t.titre}</span><small>{nomJour(t.jour)}{t.heure ? `, ${heureFr(t.heure)}` : ""}</small></button></li>
            ))}
          </ul>
          {cetteSemaine.length > 3 && <p className="demain-plus">et {cetteSemaine.length - 3} autre{cetteSemaine.length - 3 > 1 ? "s" : ""}</p>}
        </section>
      )}
      </div>
    </>
  );
}
