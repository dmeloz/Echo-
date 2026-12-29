# Tâche

Budget : « 16 par jour » en haut du mois, une seule forme pour les montants.

## Ce que ça fait (audit UX, point 6, validé par Dany)

- **En haut du mois en cours** : « Courses : 16 par jour · Plaisir : 8 par jour, jusqu'au 24 décembre » (`parJourDuMois`, `parJour` dans donnees.ts).
  - Ordre : Courses, puis Plaisir, puis les autres enveloppes avec un budget ; deux au plus.
  - Une enveloppe dépassée, même passée sous zéro par un report, dit « dépassé de … ».
  - Sous un franc par jour, ou le dernier jour : on dit ce qui reste, jamais « 0 par jour ».
  - Le même calcul sert sous chaque enveloppe.
- **Une seule forme pour les montants** :
  - `chf` (le détail) donne le montant exact, avec les centimes seulement s'il y en a.
  - Les milliers sont séparés par une espace insécable normale. Avant, c'était l'espace fine U+202F, qui se voyait à peine : « 3300 ».
  - `chfRond` donne des francs ronds, avec le même arrondi pour un montant positif ou négatif.
  - Les grands chiffres (`Chf grand`) sont en francs ronds, sauf Entre nous (`exact` : c'est le montant qu'on vire). Les autres chiffres restent exacts.
- `lireMontant` relit toujours ce que `chf` écrit, y compris dans les champs de NouveauDepart.

Pas fait : la même phrase dans le résumé du matin une fois par semaine (le relais ne la demandait pas). À faire plus tard si vous la voulez.


## Interface attendue (des tests cachés l'utilisent)

- Dans `src/modules/budget/donnees.ts` : `parJourDuMois(postes, depenses, mois, today, categories = [])` rend `{ lignes: { cat, nom, c: number | null, reste: number }[]; au: string } | null` (`null` hors du mois ; `c` = centimes par jour, arrondis au franc inférieur, ou `null` quand on dit ce qui reste ; `reste` = centimes restants, négatif si dépassé ; `au` = dernier jour du mois, AAAA-MM-JJ).
- `chfRond(c)` (même fichier) : francs ronds, écrit comme `chf`.
- Le test existant `chf(200_000)` attend déjà l'espace insécable normale (U+00A0).

## Acceptation

`npm run lint`, `npm test` et `npm run build` passent. `npm run verifier` signale déjà, avant ton travail, des fautes de mouvement (courbes à rebond, appui sous 0,95) qui ne concernent pas cette tâche : ne les corrige pas, n'en ajoute pas d'autres.
