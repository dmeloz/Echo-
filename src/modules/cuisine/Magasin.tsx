import { useLiveQuery } from "dexie-react-hooks";
import { Plus, RotateCcw, X } from "pulsoicon-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useEcranAllume, vibrer } from "../../lib/gestes";
import { cocherArticle, rangerFaits } from "./actions";
import { Coche } from "../../components/Coche";
import { db } from "../../data/db";
import { poserReglage, useReglage } from "../../data/hooks";
import { cleDe, dansLOrdre, magasinHabituel, magasinsConnus, nettoyerOrdres, nomMagasin, ordreAppris, parRayon, type Article, type LectureTicket, type Rayon } from "./donnees";
import { PhotoTicket } from "./Ticket";

// Le mode « Au magasin » : gros articles, un rayon à la fois, l'écran reste allumé.
// On dit où l'on est (les magasins des tickets, ou un magasin ajouté à la main) : ce qui s'achète d'habitude ailleurs passe en bas,
// et les rayons suivent l'ordre de ce magasin. Cet ordre s'apprend seul, sur ce téléphone : c'est l'ordre où l'on coche (V2, CU3).
const DUREE_PART = 3000;

export function Magasin({ courses, onQuitter, onTicket }: { courses: Article[]; onQuitter: () => void; onTicket: (lu: LectureTicket) => void }) {
  const [choisi, setChoisi] = useState<Rayon | null>(null);
  const habitudes = useLiveQuery(() => db.cuisine_habitudes.toArray(), [], []);
  const ajoutes = useReglage<unknown>("cuisineMagasinsPlus", []);
  const plus = (Array.isArray(ajoutes) ? ajoutes : []).map((m) => nomMagasin(String(m))).filter(Boolean);
  const connus = magasinsConnus(habitudes);
  const magasins = [...new Set([...connus, ...plus])].slice(0, 8);
  const garde = useReglage<string>("cuisineMagasin", "");
  const ou = magasins.includes(garde) ? garde : "";
  const ordres = nettoyerOrdres(useReglage<unknown>("cuisineOrdreRayons", {}));
  // Les rayons où l'on a coché cette fois, dans l'ordre.
  const passage = useRef<Rayon[]>([]);
  const [nouveau, setNouveau] = useState<string | null>(null);
  // V2 (CU8) : un article coché reste barré à sa place environ 3 secondes (un deuxième toucher le remet), puis s'en va.
  // « Récents » garde ce qu'on vient de prendre : un toucher le remet dans la liste.
  const [partent, setPartent] = useState<ReadonlyMap<string, number>>(new Map());
  const [recents, setRecents] = useState<string[]>([]);
  useEffect(() => {
    if (!partent.size) return;
    const premier = Math.min(...partent.values());
    const t = setTimeout(() => setPartent((m) => new Map([...m].filter(([, quand]) => Date.now() - quand < DUREE_PART))), Math.max(0, premier + DUREE_PART - Date.now()) + 20);
    return () => clearTimeout(t);
  }, [partent]);
  const remettre = (liste: string[], choix: string) => () => { poserReglage("cuisineMagasinsPlus", liste); poserReglage("cuisineMagasin", choix); };
  const ajouterMagasin = () => {
    const nom = nomMagasin(nouveau ?? "");
    if (!nom) { toast("Écris le nom du magasin."); return; }
    const neuf = !magasins.includes(nom);
    if (neuf) poserReglage("cuisineMagasinsPlus", [...plus, nom].slice(-6));
    poserReglage("cuisineMagasin", nom);
    setNouveau(null);
    if (neuf) toast(`Magasin ajouté : ${nom}.`, { duration: 8000, action: { label: "Annuler", onClick: remettre(plus, ou) } });
  };
  // Un magasin ajouté à la main se retire (ceux des tickets viennent des achats, ils restent).
  const aLaMain = !!ou && plus.includes(ou) && !connus.includes(ou);
  const retirerMagasin = () => {
    passage.current = [];
    poserReglage("cuisineMagasinsPlus", plus.filter((m) => m !== ou));
    poserReglage("cuisineMagasin", "");
    toast(`${ou} n'est plus dans tes magasins.`, { duration: 8000, action: { label: "Annuler", onClick: remettre(plus, ou) } });
  };
  const habituel = (a: Article) => magasinHabituel(habitudes.find((h) => h.cle === cleDe(a.nom)));
  const ailleurs = ou ? courses.filter((a) => !a.fait && habituel(a) && habituel(a) !== ou) : [];
  const ici = ailleurs.length ? courses.filter((a) => !ailleurs.includes(a)) : courses;
  const groupes = dansLOrdre(parRayon(ici), ou ? ordres[ou] : undefined);
  const visible = (a: Article) => !a.fait || partent.has(a.id);
  const ouverts = groupes.filter((g) => g.articles.some(visible));
  const finis = groupes.filter((g) => !g.articles.some(visible));
  const pris = recents.map((id) => courses.find((a) => a.id === id)).filter((a): a is Article => !!a?.fait && !partent.has(a.id)).slice(0, 6);
  const total = ici.length, reste = ici.filter((a) => !a.fait).length;
  const rayon = ouverts.find((g) => g.rayon === choisi) ?? ouverts[0];
  const suivant = ouverts[(ouverts.indexOf(rayon) + 1) % Math.max(1, ouverts.length)];

  useEcranAllume();

  // L'ordre des rayons de ce magasin : retenu dès qu'on en a traversé au moins deux.
  const apprendre = () => {
    const appris = !!ou && new Set(passage.current).size > 1;
    if (appris) poserReglage("cuisineOrdreRayons", { ...ordres, [ou]: ordreAppris(passage.current, ordres[ou]) });
    return appris;
  };
  // Finir par le ticket : l'ordre des rayons est retenu aussi ; les articles pris restent cochés pour que le ticket les relie.
  const parTicket = (lu: LectureTicket) => { apprendre(); onTicket(lu); };
  const finir = async () => {
    const appris = apprendre();
    const n = await rangerFaits(true);
    onQuitter();
    toast(n ? `Courses rangées. Echo retient ce que vous achetez${appris ? `, et l'ordre de tes rayons chez ${ou}` : ""}.` : "Mode magasin fermé");
  };
  const cocher = (a: Article) => {
    vibrer();
    if (!a.fait && !passage.current.includes(a.rayon)) passage.current.push(a.rayon);
    setPartent((m) => { const n = new Map(m); if (a.fait) n.delete(a.id); else n.set(a.id, Date.now()); return n; });
    if (!a.fait) setRecents((l) => [a.id, ...l.filter((x) => x !== a.id)].slice(0, 12));
    cocherArticle(a.id);
  };
  const Ligne = ({ a, lieu }: { a: Article; lieu?: string }) => (
    <button type="button" className={`art-magasin${a.fait ? " fait" : ""}${partent.has(a.id) ? " part" : ""}`} role="checkbox" aria-checked={!!a.fait} onClick={() => cocher(a)}>
      <span className={`case${a.fait ? " cochee" : ""}`} aria-hidden="true">{a.fait && <Coche />}</span>
      <span className="art-nom">{a.nom}</span>{(lieu || a.qte) && <span className="qte">{lieu || a.qte}</span>}
    </button>
  );

  return (
    <div className="magasin">
      <div className="magasin-tete">
        <button type="button" className="loupe-ouvrir" aria-label="Quitter le mode magasin" onClick={onQuitter}><X size={20} strokeWidth={2.2} /></button>
        <div><b>Au magasin</b><span>{reste ? `Reste ${reste} sur ${total}${ou ? ` chez ${ou}` : ""}` : ailleurs.length ? `Tout est pris chez ${ou}` : "Tout est pris"}</span></div>
      </div>
      <div className="magasin-barre" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={total - reste} aria-label="Articles pris"><i style={{ width: `${total ? ((total - reste) / total) * 100 : 0}%` }} /></div>

      <div className="rayons" role="group" aria-label="On va où ?">
        {magasins.length > 0 && ["", ...magasins].map((m) => <button key={m} type="button" className="ray" aria-pressed={ou === m} onClick={() => { passage.current = []; poserReglage("cuisineMagasin", m); }}>{m || "Partout"}</button>)}
        {nouveau === null && magasins.length < 8 && <button type="button" className="ray ray-plus" onClick={() => setNouveau("")}><Plus size={15} strokeWidth={2.4} animated={false} />{magasins.length ? "Magasin" : "Dire dans quel magasin"}</button>}
      </div>
      {aLaMain && nouveau === null && <button type="button" className="bouton-texte magasin-retirer" onClick={retirerMagasin}>Retirer {ou} de mes magasins</button>}
      {nouveau !== null && (
        <form className="champ magasin-nouveau" onSubmit={(e) => { e.preventDefault(); ajouterMagasin(); }}>
          <label className="vh" htmlFor="magasin-nom">Nom du magasin</label>
          <input id="magasin-nom" className="saisie" autoFocus maxLength={20} enterKeyHint="done" placeholder="Nom du magasin" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
          <button type="submit" className="bouton-texte">Ajouter</button>
          <button type="button" className="bouton-texte" onClick={() => setNouveau(null)}>Annuler</button>
        </form>
      )}

      {rayon ? (
        <>
          {ouverts.length > 1 && (
            <div className="rayons" role="tablist" aria-label="Rayons">
              {ouverts.map((g) => <button key={g.rayon} type="button" role="tab" aria-selected={g === rayon} className="ray" onClick={() => setChoisi(g.rayon)}>{g.nom} <b>{g.reste}</b></button>)}
            </div>
          )}
          <section className="g liste-magasin" aria-label={rayon.nom}>
            <h2>{rayon.nom}</h2>
            {rayon.articles.filter(visible).map((a) => <Ligne key={a.id} a={a} />)}
          </section>
          {pris.length > 0 && (
            <div className="rayons recents" role="group" aria-label="Pris à l'instant : toucher pour remettre">
              <span className="lab">Récents</span>
              {pris.map((a) => <button key={a.id} type="button" className="ray" onClick={() => cocher(a)}><RotateCcw size={14} strokeWidth={2.4} animated={false} aria-hidden="true" />{a.nom}</button>)}
            </div>
          )}
          {suivant && suivant !== rayon && (
            <>
              <span className="lab magasin-lab">Ensuite : {suivant.nom}</span>
              <section className="g liste-magasin ensuite" aria-label={`Ensuite, ${suivant.nom}`}>{suivant.articles.filter((a) => !a.fait).map((a) => <Ligne key={a.id} a={a} />)}</section>
            </>
          )}
        </>
      ) : (
        <section className="g vide">
          <svg className="sceau" width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true"><circle cx="28" cy="28" r="24" pathLength={1} /><path d="M18 28.5l7 7 13-14" pathLength={1} /></svg>
          <h2>{ailleurs.length ? `Tout est pris chez ${ou}` : "Tout est pris"}</h2>
          <p>{ailleurs.length ? `Il reste ${ailleurs.length} article${ailleurs.length > 1 ? "s" : ""} à prendre ailleurs.` : "Le ticket de caisse remplit le stock d'un coup, sinon tu peux ranger le téléphone."}</p>
          {/* Le ticket là où les courses finissent (audit du 28/12) : plus besoin de revenir, puis d'ouvrir le Stock. */}
          {!ailleurs.length && <PhotoTicket onLu={parTicket} />}
        </section>
      )}

      {ailleurs.length > 0 && (
        <>
          <span className="lab magasin-lab">D'habitude ailleurs</span>
          <section className="g liste-magasin ensuite" aria-label="D'habitude achetés ailleurs">
            {ailleurs.map((a) => <Ligne key={a.id} a={a} lieu={habituel(a)} />)}
          </section>
        </>
      )}

      {finis.length > 0 && (
        <>
          <span className="lab magasin-lab">Déjà pris</span>
          <section className="g deja-magasin">
            {finis.map((g) => <div key={g.rayon}><span className="case cochee" aria-hidden="true"><Coche /></span><b>{g.nom}</b><span>{g.articles.length} article{g.articles.length > 1 ? "s" : ""}</span></div>)}
          </section>
        </>
      )}
      <div className="rangee centre"><button type="button" className="bouton second" onClick={finir}>Courses finies</button></div>
    </div>
  );
}
