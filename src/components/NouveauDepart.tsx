import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { toast } from "sonner";
import { Bell, Calendar, CircleCheck, Rocket, ShoppingBasket, Sparkles, Users, Wallet } from "pulsoicon-react";
import { db } from "../data/db";
import { effacerExemples } from "../data/actions";
import { poserReglage, useHoraires, useReglage } from "../data/hooks";
import { RAPPELS_DEFAUT, type Rappels } from "../data/rappels";
import { DEPART, routines } from "../lib/depart";
import { bilanMois } from "../lib/horaires";
import { auJour, nouvelId, plusJours } from "../lib/dates";
import { echecEcriture } from "../lib/messages";
import { autre, type Noms, type Personne } from "../lib/types";
import { InterrupteursEcho, SectionFoyer, SectionNotifications } from "../pages/Reglages";
import { SectionTrajets } from "./Trajets";
import { SectionIcloud } from "./Icloud";
import { ReglagesCuisine } from "../modules/cuisine/ReglagesCuisine";
import { demarrerMois } from "../modules/budget/actions";
import { lirePostes } from "../modules/budget/calendrier";
import {
  AVANCE_MAX, COMPTES_SOLDE, DEBUT, JOURS_MIN, RETARD_MAX, aRemplir, bilan, bornes, chf, debutAccepte, debutDuMois, dernierSolde, jourLong, lireMontant, moisDe, nomMois, plusMoisB,
  type CompteSolde, type Solde,
} from "../modules/budget/donnees";
import type { Module } from "../modules/contrat";
import type { Foyer } from "../sync/moteur";

// Le « Nouveau départ » (bêta 1) : Echo s'ouvre comme au premier jour, mais avec vos données déjà dedans.
// Chaque étape montre ce qu'Echo sait : on valide d'un geste ou on corrige. Rien n'est obligatoire, tout se retrouve dans les Réglages.
// Une fois par téléphone (réglage « depart », src/lib/depart.ts). L'étape en cours est gardée : fermer Echo au milieu, c'est reprendre là.

type Icone = ComponentType<{ size?: number; strokeWidth?: number; play?: boolean; autoAnimated?: boolean }>;
interface Etape { id: string; Icone: Icone; titre: string; corps: ReactNode }
const NOM_SOLDE: Record<CompteSolde, string> = { commun: "Compte commun", facture: "Compte facture", epargne: "Épargne" };

export function NouveauDepart({ noms, proprio, actifs, now, onRelier, onFini }: {
  noms: Noms; proprio: Personne; actifs: Module[]; now: Date; onRelier: () => void; onFini: () => void;
}) {
  const sauvee = useLiveQuery(async () => ((await db.reglages.get("departEtape"))?.valeur as string | undefined) ?? "", []);
  const relie = !!useReglage<Foyer | null>("foyer", null);
  const r = useReglage<Rappels>("rappels", RAPPELS_DEFAUT);
  const soleil = useReglage("resumeMatin", true);
  const habituels = useReglage("cuisineHabituels", true);
  const echo = { actif: useReglage("assistantEcho", true), seul: useReglage("echoSeul", false) };
  const [occupe, setOccupe] = useState(false);
  const cadre = useRef<HTMLDivElement>(null);
  const a = (id: string) => actifs.some((m) => m.id === id && m.etat === "construit");
  // Le mois de budget, lu après le calendrier des mois (un début choisi à la main le change) : le même que l'étape Budget.
  const moisLu = useLiveQuery(async () => { await lirePostes(); return moisDe(auJour(0, now)); }, [now]);
  const toi = noms[proprio], mois = moisLu ?? moisDe(auJour(0, now));

  const etapes: Etape[] = [
    { id: "accueil", Icone: Rocket, titre: "On repart de zéro", corps: <>
      <p>Echo garde ce qui est juste : vous deux, vos horaires, le budget, l'agenda iCloud et les tâches à venir.</p>
      <p>Les essais de ces derniers jours sont retirés, et ce téléphone range ses tâches d'exemple et vide sa corbeille.</p>
      <p>La Maison est éteinte pour l'instant. Ses corvées sont gardées pour plus tard.</p>
      <p>Quelques étapes pour tout relire, puis Echo se lance.</p>
    </> },
    { id: "foyer", Icone: Users, titre: "Vous deux", corps: <SectionFoyer noms={noms} proprio={proprio} onRelier={onRelier} /> },
    { id: "notifications", Icone: Bell, titre: "Tes rappels", corps: <>
      <p>Allume les notifications sur ce téléphone et choisis l'heure du résumé du matin.</p>
      <SectionNotifications noms={noms} proprio={proprio} />
    </> },
    { id: "agenda", Icone: Calendar, titre: "Ton agenda", corps: <><Horaires noms={noms} now={now} /><SectionTrajets /><SectionIcloud relie={relie} /></> },
    ...(a("budget") ? [{ id: "budget", Icone: Wallet, titre: `Le budget de ${nomMois(mois).toLowerCase()}`, corps: <BudgetDepart noms={noms} now={now} /> }] : []),
    ...(a("cuisine") ? [{ id: "cuisine", Icone: ShoppingBasket, titre: "La cuisine", corps: <>
      <p>Echo apprend vos achats habituels au fil des tickets, et il retient les goûts de chacun pour proposer les repas.</p>
      <ReglagesCuisine noms={noms} proprio={proprio} now={now} aller={() => {}} ouvrir={() => {}} />
    </> }] : []),
    { id: "echo", Icone: Sparkles, titre: "Echo, ton assistant", corps: <>
      <p>Choisis jusqu'où Echo peut aller seul. Il demande toujours dès que ça touche à l'argent.</p>
      <section className="g reglages"><InterrupteursEcho autre={noms[autre(proprio)]} /></section>
    </> },
    { id: "fin", Icone: CircleCheck, titre: "C'est parti", corps: <>
      <p>Voici ce qui tourne à partir de maintenant :</p>
      <ul className="nd-routines">
        {routines({ rappels: r, soleil, habituels: a("cuisine") ? habituels : null, echo,
          budget: a("budget") ? { mois: nomMois(mois).toLowerCase(), jusquA: jourLong(bornes(mois).au) } : null }).map((t) => <li key={t}>{t}</li>)}
      </ul>
      <p className="bv-petit">Tout se change ensuite dans les Réglages.</p>
    </> },
  ];

  if (sauvee === undefined) return null;
  // Une étape gardée qui n'existe plus (module éteint entre-temps) : on reprend après l'accueil, sans refaire le ménage.
  const k = etapes.findIndex((e) => e.id === sauvee), i = k >= 0 ? k : sauvee ? 1 : 0;
  const e = etapes[i], derniere = i === etapes.length - 1;
  const aller = (n: number) => poserReglage("departEtape", etapes[n].id).then(() => cadre.current?.scrollTo(0, 0), (err) => toast(echecEcriture(err), { duration: 7000 }));

  // Au début, une seule fois (revenir à l'accueil ne le refait pas) : le téléphone fait son ménage (exemples, corbeille)
  // et la Maison s'éteint, ses données restent (demande de Dany, 29/11).
  const commencer = async () => {
    setOccupe(true);
    try {
      if (!(await db.reglages.get("departNettoye"))?.valeur) {
        await effacerExemples();
        await db.corbeille.clear();
        const masques = ((await db.reglages.get("modulesMasques"))?.valeur as string[] | undefined) ?? [];
        if (!masques.includes("maison")) await poserReglage("modulesMasques", [...masques, "maison"]);
        await poserReglage("departNettoye", true);
      }
      await aller(1);
    } catch (err) { toast(echecEcriture(err), { duration: 7000 }); }
    finally { setOccupe(false); }
  };
  const finir = async () => {
    setOccupe(true);
    try { await poserReglage("depart", DEPART); await db.reglages.bulkDelete(["departEtape", "departNettoye"]); onFini(); }
    catch (err) { toast(echecEcriture(err), { duration: 7000 }); setOccupe(false); }
  };

  return (
    <div className="bienvenue nd" role="dialog" aria-modal="true" aria-labelledby="nd-titre" ref={cadre}>
      <div className="bv-corps" key={e.id}>
        <span className="bv-icone" aria-hidden="true"><e.Icone size={30} strokeWidth={2} autoAnimated={false} play /></span>
        <h1 id="nd-titre">{e.titre}</h1>
        {e.corps}
      </div>
      <div className="bv-pied">
        <div className="bv-points" aria-label={`Étape ${i + 1} sur ${etapes.length}`}>
          {etapes.map((x, k) => <i key={x.id} className={k === i ? "on" : undefined} />)}
        </div>
        <div className="bv-boutons">
          {i > 0 && <button type="button" className="bouton-texte" disabled={occupe} onClick={() => aller(i - 1)}>Retour</button>}
          <button type="button" className="bouton" disabled={occupe} onClick={() => (i === 0 ? commencer() : derniere ? finir() : aller(i + 1))}>
            {occupe ? "Un instant…" : i === 0 ? "Commencer" : derniere ? `C'est parti, ${toi} !` : "Suivant"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Les horaires déjà notés (la fiche, ou les horaires fixes) : ce mois-ci et le suivant, pour chacun.
function Horaires({ noms, now }: { noms: Noms; now: Date }) {
  const horaires = useHoraires();
  const mois = [0, 1].map((n) => { const d = new Date(now.getFullYear(), now.getMonth() + n, 1, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; });
  const nom = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "long" }).replace(/^./, (c) => c.toUpperCase());
  const lignes = (["moi", "elle"] as Personne[]).flatMap((qui) => {
    const parMois = mois.map((m) => ({ m, n: bilanMois(horaires.filter((h) => h.qui === qui), m).travail })).filter((x) => x.n > 0);
    return parMois.length ? [{ qui, texte: parMois.map(({ m, n }) => `${nom(m)} : ${n} jour${n > 1 ? "s" : ""} de travail`).join(" · ") }] : [];
  });
  return (
    <section className="g reglages">
      <span className="lab">Horaires</span>
      {lignes.length ? <ul className="nd-liste">{lignes.map((l) => <li key={l.qui}><b>{noms[l.qui]}</b><small>{l.texte}</small></li>)}</ul>
        : <p>Pas encore d'horaires. Ils se notent dans Agenda, Mes horaires.</p>}
      {lignes.length > 0 && <p className="aide-champ">Pour les changer : Agenda, Mes horaires.</p>}
    </section>
  );
}

// Le budget du mois qui commence : les grands chiffres à relire, puis les soldes d'aujourd'hui (le dernier noté est proposé).
// Seuls les comptes touchés sont notés : écrits, ou « Garder » (le dernier solde, confirmé pour aujourd'hui). Un champ laissé tel quel
// ne change rien, sinon un vieux solde redeviendrait celui du jour et l'estimation oublierait les dépenses notées depuis.
// Étape à deux : l'autre téléphone voit les soldes déjà notés aujourd'hui.
function BudgetDepart({ noms, now }: { noms: Noms; now: Date }) {
  const d = useLiveQuery(async () => ({ postes: await lirePostes(), soldes: await db.budget_soldes.toArray() }), [], undefined);
  const [saisies, setSaisies] = useState<Partial<Record<CompteSolde, string | number>>>({}); // un nombre : le dernier solde, gardé
  const [occupe, setOccupe] = useState(false);
  if (!d) return null;
  const today = auJour(0, now), mois = moisDe(today), { du, au } = bornes(mois);
  const avant = nomMois(plusMoisB(mois, -1)).toLowerCase();
  if (!d.postes.length) return <section className="g reglages"><p>Le budget n'est pas encore rempli. Ouvre Budget après le parcours pour y mettre salaires et charges.</p></section>;
  const b = bilan(d.postes, mois), vides = d.postes.filter((p) => aRemplir(p, mois)).length;
  const texte = (k: CompteSolde) => { const x = saisies[k]; return typeof x === "number" ? chf(x) : x ?? ""; };
  const montant = (k: CompteSolde) => { const x = saisies[k]; return typeof x === "number" ? x : lireMontant((x ?? "").trim()); };
  const noter = async () => {
    const lus = COMPTES_SOLDE.filter((k) => saisies[k] !== undefined && texte(k).trim());
    if (!lus.length) { toast("Écris d'abord au moins un solde, ou touche « Garder »."); return; }
    if (lus.some((k) => montant(k) === null)) { toast("Un montant ne se lit pas. Écris-le en francs, par exemple 1250.50"); return; }
    setOccupe(true);
    // Les soldes notés ensemble, comme « Noter le solde » du Budget, mais avec un seul message (et un seul Annuler).
    const lignes: Solde[] = lus.map((k) => ({ id: nouvelId(), compte: k, c: montant(k)!, jour: today, cree: Date.now() }));
    try {
      await db.budget_soldes.bulkAdd(lignes);
      setSaisies({});
      toast(lignes.length > 1 ? "Soldes notés pour aujourd'hui" : "Solde noté pour aujourd'hui",
        { action: { label: "Annuler", onClick: () => { db.budget_soldes.bulkDelete(lignes.map((l) => l.id)).catch((err) => toast(echecEcriture(err), { duration: 7000 })); } } });
    } catch (err) { toast(echecEcriture(err), { duration: 7000 }); }
    finally { setOccupe(false); }
  };
  const ligne = (titre: string, c: number, detail?: string) => (
    <li><span className="stock-ligne"><b>{titre}{detail && <small>{detail}</small>}</b><span className="compte">{chf(c)}</span></span></li>
  );
  return (
    <>
      <p>{nomMois(mois)} va du {jourLong(du)} au {jourLong(au)}, avec les salaires de {avant}.</p>
      <section className="g liste-stock budget-liste">
        <ul>
          {ligne("Salaires", b.revenu.moi + b.revenu.elle, `${noms.moi} ${chf(b.revenu.moi)} · ${noms.elle} ${chf(b.revenu.elle)}`)}
          {ligne("Vers le compte commun", b.entree)}
          {ligne("Charges du foyer", b.foyer)}
          {ligne("Reste au commun", b.resteCommun)}
        </ul>
      </section>
      <p className="aide-champ">{vides ? `${vides} montant${vides > 1 ? "s" : ""} encore à remplir : tu le feras dans Budget.` : "Si un montant a changé, corrige-le dans Budget après le parcours."}</p>
      <PremierJour key={mois} mois={mois} today={today} />
      <section className="g reglages">
        <span className="lab">Les soldes d'aujourd'hui</span>
        <p>Regarde tes comptes, écris le solde du jour ou garde le dernier noté. Echo part de ces chiffres pour estimer la suite.</p>
        {COMPTES_SOLDE.map((k) => {
          const s = dernierSolde(d.soldes, k);
          return (
            <div key={k} className="nd-compte">
              <label className="champ">{NOM_SOLDE[k]}
                <input className="saisie" inputMode="decimal" autoComplete="off" placeholder={s ? chf(s.c) : "Montant en francs"} value={texte(k)} disabled={occupe}
                  onChange={(ev) => setSaisies((x) => ({ ...x, [k]: ev.target.value }))} />
              </label>
              <div className="nd-solde">
                <small className="aide-champ">{!s ? "Pas encore noté" : s.jour === today ? "Noté aujourd'hui" : `Dernier noté : ${chf(s.c)} le ${jourLong(s.jour)}`}</small>
                {s && s.jour !== today && saisies[k] === undefined && <button type="button" className="bouton-texte" disabled={occupe} onClick={() => setSaisies((x) => ({ ...x, [k]: s.c }))}>Garder {chf(s.c)}</button>}
              </div>
            </div>
          );
        })}
        <div className="rangee"><button type="button" className="bouton second" disabled={occupe} onClick={noter}>{occupe ? "Un instant…" : "Noter ces soldes"}</button></div>
      </section>
      <p className="aide-champ">Le demi 13e salaire : le jour où il arrive, dans Budget, touche « Il te reste », puis « Ton demi 13e salaire est arrivé ». Vous choisissez alors : dans le mois, à l'épargne ou moitié au commun. Rien n'est ajouté avant.</p>
    </>
  );
}

// Le mois démarre le jour où le salaire est arrivé (cette fois plus tôt, ou plus tard que le 25) : partagé, tous les calculs du Budget suivent.
// Un jour passé ou aujourd'hui seulement : le salaire est déjà là.
function PremierJour({ mois, today }: { mois: string; today: string }) {
  const d = debutDuMois(mois);
  const [jour, setJour] = useState(d.jour);
  const [occupe, setOccupe] = useState(false);
  const max = [plusJours(d.habituel, RETARD_MAX), today].sort()[0];
  const possible = jour <= today && debutAccepte(mois, jour), pret = possible && jour !== d.jour;
  const lancer = async () => {
    setOccupe(true);
    try { if (!(await demarrerMois(mois, jour))) toast(`Ce jour ne va pas. Choisis un jour plus proche du ${DEBUT}.`); }
    catch (err) { toast(echecEcriture(err), { duration: 7000 }); }
    finally { setOccupe(false); }
  };
  return (
    <section className="g reglages">
      <span className="lab">Le premier jour</span>
      <p>{nomMois(mois)} commence le {jourLong(d.jour)}{d.change ? ", choisi à la main" : ", jour des salaires"}. Le salaire est arrivé un autre jour ? Choisis ce jour : {nomMois(plusMoisB(mois, -1)).toLowerCase()} finira la veille, pour vous deux.</p>
      <label className="champ">Le salaire est arrivé le
        <input className="saisie" type="date" value={jour} min={plusJours(d.habituel, -AVANCE_MAX)} max={max} disabled={occupe} onChange={(e) => { if (e.target.value) setJour(e.target.value); }} />
      </label>
      {jour !== d.jour && !possible && <p className="aide-champ" role="alert">Ce jour ne va pas : un jour passé, entre {AVANCE_MAX} jours avant le {DEBUT} et {RETARD_MAX} jours après, et chaque mois garde au moins {JOURS_MIN} jours.</p>}
      {pret && <div className="rangee"><button type="button" className="bouton second" disabled={occupe} onClick={lancer}>{occupe ? "Un instant…" : `Démarrer ${nomMois(mois).toLowerCase()} le ${jourLong(jour)}`}</button></div>}
    </section>
  );
}
