import { ChevronLeft, FileUp } from "pulsoicon-react";
import { useEffect, useState } from "react";
import { vibrer } from "../../lib/gestes";
import { noterReleve, type ChoixReleve } from "./actions";
import { chf, debutBudget, jourLong, toutesCategories, type APayer, type Categorie, type Compte, type Depense, type Poste } from "./donnees";
import { lireReleve, trierReleve, type Mouvement, type Tri } from "./releve";

// Importer le relevé de la banque (V2, BU7). Le fichier est lu sur le téléphone : rien ne part, rien n'en est gardé.
// Echo trie chaque mouvement (déjà noté, charge fixe, facture, dépense, entrée) ; on décoche ce qui ne va pas, puis tout s'écrit d'un coup.
const NOM_COMPTE: Record<Compte, string> = { commun: "Compte commun", facture: "Compte facture" };

// Ce qui part coché : une facture reconnue, une charge dont le nom se retrouve dans le relevé, une dépense du compte commun.
// Le compte facture paie surtout des charges : ses autres sorties partent décochées.
const cocheeAuDepart = (t: Tri, compte: Compte) =>
  t.sorte === "facture" || (t.sorte === "charge" && t.nomOk) || (t.sorte === "depense" && compte === "commun");

export function Releve({ postes, depenses, categories, apayer, today, onRetour }: {
  postes: Poste[]; depenses: Depense[]; categories: Categorie[]; apayer: APayer[]; today: string; onRetour: () => void;
}) {
  const [compte, setCompte] = useState<Compte>("commun");
  const [lus, setLus] = useState<Mouvement[] | null>(null);
  const [erreur, setErreur] = useState("");
  // Les choix faits à la main, par mouvement (son rang dans le fichier) : coché ou non, et la catégorie d'une dépense.
  const [choix, setChoix] = useState<Map<number, boolean>>(new Map());
  const [cats, setCats] = useState<Map<number, string>>(new Map());
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    addEventListener("echo-retour", onRetour);
    return () => removeEventListener("echo-retour", onRetour);
  }, [onRetour]);

  const lire = async (f: File | undefined) => {
    if (!f) return;
    setErreur("");
    // Un relevé d'un mois tient en quelques centaines de ko ; au-delà, ce n'est pas un relevé.
    if (f.size > 5_000_000) { setErreur("Ce fichier est trop gros pour un relevé. Choisis le relevé d'un mois, au format CAMT.053 ou CSV."); return; }
    const texte = await f.text().catch(() => "");
    const mvts = lireReleve(texte);
    if (!mvts.length) { setErreur("Echo n'a trouvé aucun mouvement dans ce fichier. Dans ton e-banking, télécharge le relevé au format CAMT.053 (XML) ou CSV, puis choisis-le ici."); return; }
    vibrer(8);
    setChoix(new Map()); setCats(new Map()); setLus(mvts);
  };

  // Ce qui est d'avant le début du budget, ou pas encore passé, reste de côté.
  const debut = debutBudget(postes) ?? "";
  const gardes = (lus ?? []).filter((m) => m.jour >= debut && m.jour <= today);
  const avantDebut = (lus ?? []).filter((m) => m.jour < debut).length, pasPasses = (lus ?? []).filter((m) => m.jour > today).length;
  const tri = lus ? trierReleve(gardes, depenses, postes, apayer, categories, compte) : [];
  const coche = (i: number) => choix.get(i) ?? cocheeAuDepart(tri[i], compte);
  const basculer = (i: number) => { vibrer(4); setChoix(new Map(choix).set(i, !coche(i))); };
  const toutes = toutesCategories(categories);
  const rangs = (sorte: Tri["sorte"]) => tri.map((t, i) => [t, i] as const).filter(([t]) => t.sorte === sorte);
  const doublons = rangs("doublon"), charges = rangs("charge"), factures = rangs("facture"), aAjouter = rangs("depense"), entrees = rangs("entree");
  const nbCoches = [...charges, ...factures, ...aAjouter].filter(([, i]) => coche(i)).length;

  const noter = async () => {
    const x: ChoixReleve = { compte, charges: [], factures: [], depenses: [] };
    tri.forEach((t, i) => {
      if (!coche(i)) return;
      if (t.sorte === "charge") x.charges.push({ posteId: t.poste.id, mois: t.mois, jour: t.m.jour });
      else if (t.sorte === "facture") x.factures.push({ id: t.facture.id, jour: t.m.jour });
      else if (t.sorte === "depense") x.depenses.push({ c: t.m.c, quoi: t.m.texte, cat: cats.get(i) ?? t.cat, jour: t.m.jour });
    });
    setEnvoi(true);
    const n = await noterReleve(x).catch(() => -1);
    setEnvoi(false);
    if (n < 0) { setErreur("Pas enregistré. Réessaie ; rien n'a changé."); return; }
    onRetour();
  };

  const ligne = (t: Tri, i: number, detail: string) => (
    <li key={i}>
      <label>
        <input type="checkbox" checked={coche(i)} onChange={() => basculer(i)} />
        <span><b>{t.m.texte || "Sans texte"}</b><small className="releve-detail">{detail}</small></span>
        <small className="releve-montant">{chf(t.m.c)}</small>
      </label>
    </li>
  );

  return (
    <>
      <button type="button" className="retour-agenda" onClick={onRetour}><ChevronLeft size={18} strokeWidth={2} animated={false} /> Budget</button>
      {!lus ? (
        <section className="g vide releve-depart">
          <span className="vide-icone" aria-hidden="true"><FileUp size={24} strokeWidth={1.8} animated={false} /></span>
          <h2>Importer un relevé</h2>
          <p>Télécharge le relevé du mois dans ton e-banking (fichier CAMT.053 ou CSV), puis choisis-le ici. Echo coche les charges et les factures payées, et propose le reste en dépenses. Le fichier reste sur ce téléphone.</p>
          <div className="puces" role="group" aria-label="Le compte du relevé">
            {(["commun", "facture"] as Compte[]).map((c) => <button key={c} type="button" className="puce" aria-pressed={compte === c} onClick={() => { vibrer(4); setCompte(c); }}>{NOM_COMPTE[c]}</button>)}
          </div>
          <label className="bouton">Choisir le relevé
            <input type="file" accept=".xml,.csv,.txt,text/csv,text/xml,application/xml,text/plain" className="vh" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void lire(f); }} />
          </label>
          {erreur && <p className="aide-champ danger" role="alert">{erreur}</p>}
        </section>
      ) : (
        <>
          <p className="phrase">
            <b>{NOM_COMPTE[compte]}.</b> {tri.length > 1 ? `${tri.length} mouvements lus` : tri.length ? "1 mouvement lu" : "Aucun mouvement à noter"}{tri.length ? ` du ${jourLong(tri[0].m.jour)} au ${jourLong(tri[tri.length - 1].m.jour)}` : ""}. Décoche ce qui ne va pas, puis note le tout.
          </p>
          {charges.length > 0 && (
            <section className="g releve-groupe"><span className="lab">Charges fixes payées</span>
              <ul className="a-acheter">{charges.map(([t, i]) => t.sorte === "charge" && ligne(t, i, `${t.poste.nom}, le ${jourLong(t.m.jour)}${t.nomOk ? "" : " : même montant, vérifie que c'est bien elle"}`))}</ul>
            </section>
          )}
          {factures.length > 0 && (
            <section className="g releve-groupe"><span className="lab">Factures payées</span>
              <ul className="a-acheter">{factures.map(([t, i]) => t.sorte === "facture" && ligne(t, i, `${t.facture.titre}, le ${jourLong(t.m.jour)}`))}</ul>
            </section>
          )}
          {aAjouter.length > 0 && (
            <section className="g releve-groupe"><span className="lab">Dépenses à ajouter</span>
              {compte === "facture" && <p className="aide-champ">Le compte facture paie surtout des charges : coche seulement ce qui est une vraie dépense.</p>}
              <ul className="a-acheter">{aAjouter.map(([t, i]) => t.sorte === "depense" && (
                <li key={i}>
                  <label>
                    <input type="checkbox" checked={coche(i)} onChange={() => basculer(i)} />
                    <span><b>{t.m.texte || "Sans texte"}</b><small className="releve-detail">{jourLong(t.m.jour)}</small></span>
                    <small className="releve-montant">{chf(t.m.c)}</small>
                  </label>
                  {coche(i) && (
                    <select className="releve-cat" aria-label={`Catégorie de ${t.m.texte || "cette dépense"}`} value={cats.get(i) ?? t.cat} onChange={(e) => setCats(new Map(cats).set(i, e.target.value))}>
                      {toutes.map((k) => <option key={k.id} value={k.id}>{k.nom}</option>)}
                    </select>
                  )}
                </li>
              ))}</ul>
            </section>
          )}
          {(doublons.length > 0 || entrees.length > 0 || avantDebut > 0 || pasPasses > 0) && (
            <section className="g releve-groupe"><span className="lab">Laissé de côté</span>
              <ul className="releve-cote">
                {doublons.length > 0 && <li>{doublons.length > 1 ? `${doublons.length} dépenses sont déjà notées` : "1 dépense est déjà notée"} dans le Budget (même montant, à trois jours près).</li>}
                {entrees.length > 0 && <li>{entrees.length > 1 ? `${entrees.length} entrées d'argent` : "1 entrée d'argent"} (salaire, remboursement) : le Budget compte déjà les salaires.</li>}
                {avantDebut > 0 && <li>{avantDebut > 1 ? `${avantDebut} mouvements sont` : "1 mouvement est"} d'avant le début du budget.</li>}
                {pasPasses > 0 && <li>{pasPasses > 1 ? `${pasPasses} mouvements ne sont` : "1 mouvement n'est"} pas encore passé{pasPasses > 1 ? "s" : ""} : réimporte le relevé plus tard.</li>}
              </ul>
            </section>
          )}
          {erreur && <p className="aide-champ danger" role="alert">{erreur}</p>}
          <div className="ticket-pied releve-pied">
            <button type="button" className="bouton" disabled={!nbCoches || envoi} onClick={() => void noter()}>{nbCoches ? `Noter ${nbCoches > 1 ? `ces ${nbCoches} lignes` : "cette ligne"}` : "Rien à noter"}</button>
          </div>
          <button type="button" className="bouton-texte gauche" onClick={() => { setLus(null); setErreur(""); }}>Choisir un autre relevé</button>
        </>
      )}
    </>
  );
}
