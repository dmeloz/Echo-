import { toast } from "sonner";
import { nouvelId } from "../../lib/dates";
import type { Personne } from "../../lib/types";
import { db } from "../../data/db";
import { apresAchat, apresRefus, cleDe, habituelsDus, lireArticles, lireQuantite, nouvelArticle, versBasique, type Article, type Batch, type Boite, type Gouts, type Habitude, type Lieu, type Produit, type Recette, type Repas, type Reste, type Lu, type Rayon, type Usage } from "./donnees";

// Les gestes du module Cuisine sur ses propres tables. Tout ce qui retire montre « Annuler ».

const proprio = async () => ((await db.reglages.get("proprio"))?.valeur as Personne | undefined) ?? "moi";

// Ajouter un ou plusieurs articles. Un article déjà dans la liste n'est pas doublé (« déjà là » n'est pas une erreur).
export async function ajouterArticles(lus: Lu[], silencieux = false) {
  const ajoutes: Article[] = [];
  let deja = 0;
  await db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, db.reglages, async () => {
    const par = await proprio();
    const habitudes = await db.cuisine_habitudes.toArray();
    const courses = await db.cuisine_courses.toArray();
    for (const [i, lu] of lus.entries()) {
      const cle = cleDe(lu.nom);
      const present = [...courses, ...ajoutes].find((a) => cleDe(a.nom) === cle);
      if (present) {
        deja++;
        // Déjà cochée : elle revient dans la liste. Une nouvelle quantité remplace l'ancienne.
        if (present.fait || lu.qte) await db.cuisine_courses.update(present.id, { fait: null, faitPar: undefined, ...(lu.qte ? { qte: lu.qte } : {}) });
        continue;
      }
      const connu = habitudes.find((h) => h.cle === cle);
      const a = nouvelArticle({ nom: lu.nom, qte: lu.qte || connu?.qte || "" }, par, habitudes, i);
      ajoutes.push(a);
    }
    await db.cuisine_courses.bulkAdd(ajoutes);
  });
  if (silencieux) return ajoutes;
  if (!ajoutes.length) toast(deja > 1 ? "Déjà dans la liste" : `${lus[0]?.nom ?? "C'est"} est déjà dans la liste`);
  else toast(ajoutes.length > 1 ? `${ajoutes.length} articles ajoutés` : `${ajoutes[0].nom} : ajouté aux courses`,
    { action: { label: "Annuler", onClick: () => db.cuisine_courses.bulkDelete(ajoutes.map((a) => a.id)) } });
  return ajoutes;
}

// « Vos basiques » : les basiques cochés vont dans la liste, et comptent tout de suite comme achats habituels
// (Echo les remettra une semaine après l'achat, sans attendre trois achats). « Annuler » défait les deux.
export async function ajouterBasiques(noms: string[]) {
  const ajoutes: Article[] = [], avant = new Map<string, Habitude | undefined>();
  await db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, db.reglages, async () => {
    const par = await proprio();
    const habitudes = await db.cuisine_habitudes.toArray();
    const presents = new Set((await db.cuisine_courses.toArray()).map((a) => cleDe(a.nom)));
    for (const [i, nom] of noms.entries()) {
      const cle = cleDe(nom);
      if (!cle || avant.has(cle)) continue;
      const h = habitudes.find((x) => x.cle === cle);
      const a = nouvelArticle({ nom, qte: h?.qte ?? "" }, par, habitudes, i);
      avant.set(cle, h);
      await db.cuisine_habitudes.put(versBasique(h, a));
      if (!presents.has(cle)) ajoutes.push(a);
    }
    await db.cuisine_courses.bulkAdd(ajoutes);
  });
  if (!avant.size) return ajoutes;
  toast(ajoutes.length > 1 ? `${ajoutes.length} basiques ajoutés. Echo les remettra tout seul.` : "Basique ajouté. Echo le remettra tout seul.", {
    action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, async () => {
      await db.cuisine_courses.bulkDelete(ajoutes.map((a) => a.id));
      for (const [cle, h] of avant) { if (h) await db.cuisine_habitudes.put(h); else await db.cuisine_habitudes.delete(cle); }
    }) },
  });
  return ajoutes;
}

// Cocher ou décocher (sans message : on voit la case changer). Un article qui correspond à un produit suivi presque fini
// ou à racheter (V2, CU5) : une fois coché, un message propose de le remettre au stock d'un geste.
export async function cocherArticle(id: string) {
  const suivi = await db.transaction("rw", db.cuisine_courses, db.cuisine_stock, db.reglages, async () => {
    const a = await db.cuisine_courses.get(id);
    if (!a) return null;
    await db.cuisine_courses.update(id, a.fait ? { fait: null, faitPar: undefined } : { fait: Date.now(), faitPar: await proprio() });
    if (a.fait) return null;
    return (await db.cuisine_stock.toArray()).find((p) => p.suivi && (p.vide || p.reste === "peu") && cleDe(p.nom) === cleDe(a.nom)) ?? null;
  });
  if (suivi) toast(`${suivi.nom} : acheté`, { action: { label: "+ au stock", onClick: () => noterReste(suivi.id, "plein") } });
}

// Suivre un produit (« toujours à la maison ») ou ne plus le suivre. Un produit déjà fini qu'on ne suit plus sort du stock.
export async function suivreProduit(id: string, oui: boolean) {
  const p = await db.cuisine_stock.get(id);
  if (!p || p.repas || !!p.suivi === oui) return;
  if (!oui && p.vide) await db.cuisine_stock.delete(id);
  else await db.cuisine_stock.update(id, oui ? { suivi: true } : { suivi: undefined, vide: undefined });
  toast(oui ? `${p.nom} : toujours à la maison` : `${p.nom} : plus suivi`, { action: { label: "Annuler", onClick: () => db.cuisine_stock.put(p) } });
}
// Suivre un produit par son nom (les suggestions) : celui du stock s'il y est déjà, sinon un nouveau, plein.
export async function suivreNouveau(nom: string, lieu: Lieu) {
  const n = nom.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!n) return;
  const deja = (await db.cuisine_stock.toArray()).find((p) => !p.repas && cleDe(p.nom) === cleDe(n));
  if (deja) return suivreProduit(deja.id, true);
  const p: Produit = { id: nouvelId(), nom: n[0].toUpperCase() + n.slice(1), lieu, suivi: true, cree: Date.now() };
  await db.cuisine_stock.add(p);
  toast(`${p.nom} : toujours à la maison`, { action: { label: "Annuler", onClick: () => db.cuisine_stock.delete(p.id) } });
}

export const changerArticle = (id: string, x: Partial<Pick<Article, "nom" | "qte">>) => db.cuisine_courses.update(id, x);

// Changer de rayon à la main : Echo s'en souvient pour la prochaine fois.
export const rangerArticle = (a: Article, rayon: Rayon) => db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, async () => {
  await db.cuisine_courses.update(a.id, { rayon });
  const cle = cleDe(a.nom), h = await db.cuisine_habitudes.get(cle);
  await db.cuisine_habitudes.put(h ? { ...h, rayon } : { cle, nom: a.nom, qte: a.qte, rayon, achats: [], refus: 0 });
});

// Retirer un article. Si c'est Echo qui l'avait remis, il comprend : il attend plus longtemps la prochaine fois.
export async function retirerArticle(a: Article) {
  const cle = cleDe(a.nom);
  let avant: Habitude | undefined;
  await db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, async () => {
    await db.cuisine_courses.delete(a.id);
    if (a.par !== "echo") return;
    const h = await db.cuisine_habitudes.get(cle);
    if (h) { avant = h; await db.cuisine_habitudes.put(apresRefus(h, Date.now())); }
  });
  toast(a.par === "echo" ? "Retiré. Je le proposerai moins souvent." : "Retiré de la liste", {
    action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, async () => {
      await db.cuisine_courses.put(a);
      const h = avant;
      if (h) await db.cuisine_habitudes.put(h);
    }) },
  });
}

// Ranger les courses faites : ce qui est coché quitte la liste et Echo retient l'achat.
// Tout seul au bout de 12 h, ou tout de suite avec « Courses finies ».
export const DELAI_RANGEMENT = 12 * 3600_000;
export async function rangerFaits(tout = false, now = Date.now()) {
  let n = 0;
  await db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, async () => {
    const faits = (await db.cuisine_courses.toArray()).filter((a) => a.fait && (tout || now - a.fait > DELAI_RANGEMENT));
    for (const a of faits) await db.cuisine_habitudes.put(apresAchat(await db.cuisine_habitudes.get(cleDe(a.nom)), a));
    await db.cuisine_courses.bulkDelete(faits.map((a) => a.id));
    n = faits.length;
  });
  return n;
}

// Remettre dans la liste les achats habituels dont c'est le moment (réglage « Achats habituels »).
export async function remettreHabituels(now = Date.now()) {
  if ((await db.reglages.get("cuisineHabituels"))?.valeur === false) return 0;
  let n = 0;
  await db.transaction("rw", db.cuisine_courses, db.cuisine_habitudes, async () => {
    const dus = habituelsDus(await db.cuisine_habitudes.toArray(), await db.cuisine_courses.toArray(), now);
    await db.cuisine_courses.bulkPut(dus);
    n = dus.length;
  });
  return n;
}

export const oublierHabitude = (cle: string) => db.cuisine_habitudes.delete(cle);

/* ---------- Semaine, stock, goûts (formes simples du lot 1) ---------- */

// Les articles qu'Echo avait mis aux courses pour le repas d'un jour repartent avec lui (sauf ceux déjà pris,
// ou qui servent aussi à un autre repas). Renvoie de quoi les remettre.
export async function retirerCoursesDe(jour: string) {
  const touches = (await db.cuisine_courses.toArray()).filter((a) => a.pour?.includes(jour));
  for (const a of touches) {
    const pour = a.pour!.filter((j) => j !== jour);
    if (!pour.length && !a.fait) await db.cuisine_courses.delete(a.id);
    else await db.cuisine_courses.update(a.id, { pour: pour.length ? pour : undefined });
  }
  return touches;
}

// Écrire soi-même le repas d'un jour (ou le retirer). Un plat écrit à la main n'est plus une proposition d'Echo
// et n'a plus ses ingrédients : ceux qu'il avait mis aux courses repartent. Annuler remet tout.
export async function poserRepas(jour: string, plat: string) {
  const p = plat.trim().slice(0, 80);
  let avant: Repas | undefined, courses: Article[] = [];
  await db.transaction("rw", db.cuisine_repas, db.cuisine_courses, async () => {
    avant = await db.cuisine_repas.get(jour);
    if (!p && !avant) return;
    courses = await retirerCoursesDe(jour);
    if (p) await db.cuisine_repas.put({ jour, plat: p }); else await db.cuisine_repas.delete(jour);
  });
  const ancien = avant;
  if (!ancien || (p && !courses.length)) return;
  toast(p ? "Repas changé, courses mises à jour" : `${ancien.plat} retiré`, { action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_repas, db.cuisine_courses, async () => {
    await db.cuisine_repas.put(ancien);
    await db.cuisine_courses.bulkPut(courses);
  }) } });
}

export async function ajouterProduit(nom: string, lieu: Lieu, avant = "") {
  // Plusieurs d'un coup (« sel, poivre »). « 6 crèmes » : le nombre devant devient le compteur du produit.
  const lus = lireArticles(nom).filter((l) => l.nom.trim()), quand = Date.now();
  await db.cuisine_stock.bulkAdd(lus.map((lu, i) => {
    const n = lu.nom.trim().slice(0, 60);
    return { id: nouvelId(), nom: n.charAt(0).toUpperCase() + n.slice(1), lieu, ...(avant ? { avant } : {}), ...lireQuantite(lu.qte), cree: quand + i };
  }));
}
export async function retirerProduit(id: string) {
  const p = await db.cuisine_stock.get(id);
  if (!p) return;
  await db.cuisine_stock.delete(id);
  toast(`${p.nom} retiré du stock`, { action: { label: "Annuler", onClick: () => db.cuisine_stock.put(p) } });
}

// Dire ce qu'il reste d'un produit. « Presque fini » le remet aux courses ; « fini » le sort du stock et le remet aux courses.
// Annuler remet le produit comme il était et retire l'article que ce geste avait ajouté.
// Un produit suivi (« toujours à la maison », V2 CU5) qui finit reste dans la liste, vide, jusqu'à ce qu'on le rachète.
export async function noterReste(id: string, reste: Reste | "plein" | "fini") {
  const p = await db.cuisine_stock.get(id);
  if (!p || (reste !== "fini" && !p.vide && (p.reste ?? "plein") === reste) || (reste === "fini" && p.vide)) return;
  let ajoutes: Article[] = [];
  if (p.repas) { // une boîte du batch : on ne rachète pas un plat cuisiné
    if (reste !== "fini") return;
    await db.cuisine_stock.delete(id);
    toast(`${p.nom} : fini`, { action: { label: "Annuler", onClick: () => db.cuisine_stock.put(p) } });
    return;
  }
  if (reste === "fini" && p.suivi) await db.cuisine_stock.update(id, { vide: true, reste: undefined, nb: undefined, avant: undefined });
  else if (reste === "fini") await db.cuisine_stock.delete(id);
  else await db.cuisine_stock.update(id, { reste: reste === "plein" ? undefined : reste, vide: undefined });
  if (reste === "plein" && p.vide) { toast(`${p.nom} : de nouveau à la maison`, { action: { label: "Annuler", onClick: () => db.cuisine_stock.put(p) } }); return; }
  if (reste === "fini" || reste === "peu") ajoutes = await ajouterArticles([{ nom: p.nom, qte: "" }], true);
  if (reste !== "fini" && reste !== "peu") return;
  const debut = reste === "fini" ? `${p.nom} : fini` : `${p.nom} : presque fini`;
  toast(ajoutes.length ? `${debut}, ajouté aux courses` : `${debut}, déjà dans les courses`, { action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_stock, db.cuisine_courses, async () => {
    await db.cuisine_stock.put(p);
    await db.cuisine_courses.bulkDelete(ajoutes.map((a) => a.id));
  }) } });
}

// Compter les unités : une de moins, une de plus. À la dernière, le produit est remis aux courses ; à zéro, il est fini.
export async function compterProduit(id: string, delta: number) {
  // Lire et écrire d'un seul geste : deux touchers rapides enlèvent bien deux unités.
  const [p, n] = await db.transaction("rw", db.cuisine_stock, async () => {
    const p = await db.cuisine_stock.get(id);
    const n = p ? Math.min(99, (p.nb ?? 1) + delta) : 0;
    if (p && n > 0) await db.cuisine_stock.update(id, { nb: n, reste: undefined });
    return [p, n] as const;
  });
  if (!p) return;
  if (n <= 0) return noterReste(id, "fini");
  if (n !== 1 || delta >= 0 || p.repas) return;
  const ajoutes = await ajouterArticles([{ nom: p.nom, qte: "" }], true);
  toast(ajoutes.length ? `${p.nom} : plus qu'un, ajouté aux courses` : `${p.nom} : plus qu'un, déjà dans les courses`, { action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_stock, db.cuisine_courses, async () => {
    await db.cuisine_stock.put(p);
    await db.cuisine_courses.bulkDelete(ajoutes.map((a) => a.id));
  }) } });
}

export const enregistrerGouts = (g: Omit<Gouts, "maj">) => db.cuisine_gouts.put({ ...g, maj: Date.now() });

/* ---------- Le batch du dimanche ---------- */

export const cocherEtape = (semaine: string, i: number) => db.transaction("rw", db.cuisine_batch, async () => {
  const b = await db.cuisine_batch.get(semaine);
  if (!b?.etapes[i]) return;
  await db.cuisine_batch.put({ ...b, etapes: b.etapes.map((e, k) => (k === i ? { texte: e.texte, minutes: e.minutes, ...(e.fait ? {} : { fait: true }) } : e)) });
});

// « Batch terminé » : les boîtes entrent au stock (une par plat, avec ses portions et son jour), et ce qui a servi est décompté
// comme on l'a dit : fini = le produit sort du stock (ou une unité de moins), il en reste = un produit plein passe à moitié.
// L'id d'une boîte dépend de son jour : ranger deux fois (ou sur les deux téléphones) ne crée pas deux boîtes.
export async function finirBatch(semaine: string, boites: Boite[], usages: Array<{ id: string; usage: Usage }>, now = Date.now()) {
  const avant: Produit[] = [], aRacheter: string[] = [];
  let remplacees: Produit[] = [], batchAvant: Batch | undefined;
  const ids = boites.map((b) => `boite-${b.jour}`);
  await db.transaction("rw", db.cuisine_stock, db.cuisine_batch, async () => {
    remplacees = (await db.cuisine_stock.bulkGet(ids)).filter((p): p is Produit => !!p);
    await db.cuisine_stock.bulkPut(boites.map((b, i): Produit => ({ id: ids[i], nom: b.plat.slice(0, 60), lieu: b.lieu, ...(b.portions >= 2 ? { nb: b.portions } : {}), repas: b.jour, cree: now + i })));
    batchAvant = await db.cuisine_batch.get(semaine);
    // Déjà rangé (deux touchers, ou l'autre téléphone) : les boîtes sont reposées, le stock n'est pas décompté deux fois.
    for (const { id, usage } of batchAvant?.fini ? [] : usages) {
      const p = await db.cuisine_stock.get(id);
      if (!p || usage === "rien") continue;
      avant.push(p);
      // Un produit suivi (« toujours à la maison ») qui finit reste dans la liste, vide, et repart aux courses (comme noterReste).
      if (usage === "fini") {
        if (p.nb && p.nb > 1) await db.cuisine_stock.update(id, { nb: p.nb - 1 });
        else if (p.suivi && !p.vide) { await db.cuisine_stock.update(id, { vide: true, reste: undefined, nb: undefined, avant: undefined }); aRacheter.push(p.nom); }
        else await db.cuisine_stock.delete(id);
      }
      else if (!p.nb && !p.reste) await db.cuisine_stock.update(id, { reste: "moitie" });
    }
    const base: Batch = batchAvant ?? { semaine, etapes: [], duree: 0, cree: now };
    await db.cuisine_batch.put({ ...base, fini: now });
  });
  const ajoutes = aRacheter.length ? await ajouterArticles(aRacheter.map((nom) => ({ nom, qte: "" })), true) : [];
  const n = boites.length;
  toast(`${n} boîte${n > 1 ? "s" : ""} rangée${n > 1 ? "s" : ""}, stock mis à jour${ajoutes.length ? `, ${ajoutes.map((a) => a.nom).join(", ")} aux courses` : ""}`, { duration: 6000, action: { label: "Annuler", onClick: () => db.transaction("rw", db.cuisine_stock, db.cuisine_batch, db.cuisine_courses, async () => {
    await db.cuisine_courses.bulkDelete(ajoutes.map((a) => a.id));
    await db.cuisine_stock.bulkDelete(ids);
    await db.cuisine_stock.bulkPut([...remplacees, ...avant]);
    const b = batchAvant;
    if (b) await db.cuisine_batch.put(b); else await db.cuisine_batch.delete(semaine);
  }) } });
}

// Une boîte du batch quitte le stock toute seule le surlendemain de son repas (le lendemain, il peut rester la gamelle).
export async function rangerBoites(hier: string) {
  const passees = (await db.cuisine_stock.toArray()).filter((p) => p.repas && p.repas < hier);
  await db.cuisine_stock.bulkDelete(passees.map((p) => p.id));
  return passees.length;
}

/* ---------- Le livre de recettes ---------- */

// Le pouce après un repas : en haut, le plat entre dans le livre ; en bas, Echo ne le propose plus.
// Le même pouce pour le même repas défait ce vote (et seulement lui) ; pour un repas plus récent, c'est une fois de plus.
export async function noterRepas(r: Repas, avis: 1 | -1) {
  const cle = cleDe(r.plat);
  if (!cle) return;
  const avant = await db.cuisine_recettes.get(cle);
  const remettre = () => (avant ? db.cuisine_recettes.put(avant) : db.cuisine_recettes.delete(cle));
  if (avant?.avis === avis && avant.dernier === r.jour) {
    if (avis === 1 && avant.fois > 1) {
      const { precedent, ...reste } = avant;
      await db.cuisine_recettes.put({ ...reste, fois: avant.fois - 1, dernier: precedent ?? "", maj: Date.now() });
      toast(`${r.plat} : avis retiré`, { action: { label: "Annuler", onClick: remettre } });
      return;
    }
    await db.cuisine_recettes.delete(cle);
    toast(avis === 1 ? `${r.plat} retiré du livre` : `Echo pourra reproposer ${r.plat}`, { action: { label: "Annuler", onClick: remettre } });
    return;
  }
  if (avant?.avis === avis && r.jour < avant.dernier) { toast(avis === 1 ? `${avant.plat} est déjà dans le livre` : `Echo ne propose déjà plus ${avant.plat}`); return; }
  const ingredients = r.ingredients?.length ? r.ingredients : avant?.ingredients;
  const precedent = avant && avant.dernier && avant.dernier !== r.jour ? avant.dernier : avant?.precedent;
  const recette: Recette = { cle, plat: avant?.plat ?? r.plat, ...(ingredients ? { ingredients } : {}), ...(r.congele || avant?.congele ? { congele: true } : {}),
    avis, fois: avant ? avant.fois + (avant.dernier === r.jour ? 0 : 1) : 1, dernier: r.jour, ...(precedent ? { precedent } : {}), maj: Date.now() };
  await db.cuisine_recettes.put(recette);
  toast(avis === 1 ? `${r.plat} : dans le livre de recettes` : `${r.plat} : Echo ne le proposera plus`, { action: { label: "Annuler", onClick: remettre } });
}
export async function oublierRecette(cle: string) {
  const r = await db.cuisine_recettes.get(cle);
  if (!r) return;
  await db.cuisine_recettes.delete(cle);
  toast(r.avis === 1 ? `${r.plat} retiré du livre` : `Echo pourra reproposer ${r.plat}`, { action: { label: "Annuler", onClick: () => db.cuisine_recettes.put(r) } });
}

// Une recette ajoutée à la main dans le livre (sans passer par la semaine ni par Echo).
// plus : les étapes et les portions d'une recette importée (V2, CU1).
export async function ajouterRecette(plat: string, ingredients: Lu[], lien: string, plus: { etapes?: string[]; portions?: number } = {}) {
  const nom = plat.trim().slice(0, 80), cle = cleDe(nom);
  if (!cle) return false;
  const avant = await db.cuisine_recettes.get(cle);
  const recette: Recette = { ...(avant ?? { fois: 1, dernier: "" }), cle, plat: avant?.plat ?? nom, avis: 1, maj: Date.now(),
    ...(ingredients.length ? { ingredients: ingredients.slice(0, 20) } : {}), ...(lien ? { lien } : {}),
    ...(plus.etapes?.length ? { etapes: plus.etapes.slice(0, 12) } : {}), ...(plus.portions ? { portions: plus.portions } : {}) } as Recette;
  await db.cuisine_recettes.put(recette);
  toast(`${recette.plat} : dans le livre de recettes`, { action: { label: "Annuler", onClick: () => (avant ? db.cuisine_recettes.put(avant) : db.cuisine_recettes.delete(cle)) } });
  return true;
}
