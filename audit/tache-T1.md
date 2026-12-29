# Tâche

Demande de Dany (« complet ! ») : revoir les animations à ressort de toute l'app avec UI UX Pro Max (règles « Animation »), en gardant Givre lagon. Rien ne change de couleur ni de place : seulement la façon dont les choses bougent.

## Ce qui change

- **Deux ressorts, pas plus.** `src/lib/ressorts.ts` calcule au lancement deux courbes CSS `linear()` à partir d'une réponse et d'un amorti, comme sur l'iPhone :
  - `--ressort` (réponse 0,5 s, amorti 0,62, environ 8 % de rebond) pour les petites choses : interrupteur, coche, point du menu, goutte des onglets, bulles du Budget, appui relâché ;
  - `--ressort-doux` (0,45 s, 0,8, environ 1 % de rebond) pour les grandes : barre d'écriture, loupe, bandeau de mise à jour.
  
  Les six `cubic-bezier` à rebond écrits à la main ont disparu, et les `var(--ressort, …)` avec des valeurs de secours différentes aussi. Les valeurs de secours sont maintenant posées une fois dans `:root`, pour les iPhone sans `linear()`. Le menu glissant prend son ressort « panneau » au même endroit.
- **Ce qui s'en va part plus vite** (`exit-faster-than-enter`, `easing`) : `--m-sortie` 260 ms avec `--sortie`, une courbe qui accélère.
  - Les feuilles du bas repartaient en 500 ms en ralentissant.
  - La barre d'écriture se range en 260 ms.
  - Le résumé du matin disparaissait d'un coup. Il s'efface maintenant vers son bouton, on peut toucher la page pendant ce temps, et un minuteur ferme le résumé sans attendre la fin de l'animation. Le focus revient au bouton.
- **L'appui** (`scale-feedback`, `state-transition`) : il y avait quinze valeurs, de 0,85 à 0,98. Il en reste trois : `--presse` 0,97, `--presse-fort` 0,95 et `--presse-ligne` 0,98.
  - L'appui descend en 100 ms et remonte en ressort.
  - Les éléments qui avaient leur propre `transition` sans `scale` sautaient (onglets, rayons, cases) : ils suivent maintenant le même appui.
  - Le nom `--appui` n'est pas réutilisé : il est déjà enregistré avec `@property` pour l'anneau de l'étoile (`inherits: false`, initial 0), et l'appui aurait mis les boutons à l'échelle 0.
- **Transform seulement** (`transform-performance`, `layout-shift-avoid`) :
  - la goutte de l'Agenda glisse en `translate` (avant : `left`, à la transition et dans `goutte-part`) ;
  - la lumière du menu suit le doigt en `translate` (avant : `left`/`top` avec `will-change: left, top`).
  - Exceptions gardées et écrites dans la doc : les barres de chiffres et la capsule qui se replie.
- **Cascade** (`stagger-sequence`) : 45 ms au lieu de 70, et aussi dans le résumé du matin.
- **Moins d'animations** (réglage de l'iPhone) :
  - les feuilles apparaissent et partent en fondu (les sélecteurs passent devant les règles injectées par Vaul) ;
  - l'astuce se contente d'un fondu ;
  - la bienvenue, le bandeau de mise à jour et le détail du jour ne glissent plus ;
  - le résumé se ferme tout de suite ;
  - l'appui ne rebondit plus.
- `docs/REGLES-UI.md` § 3 : les règles du mouvement sont mises à jour.


## Interface attendue (des tests cachés l'utilisent)

- `src/lib/ressorts.ts` exporte `RESSORTS` avec au moins `details` (réponse 0,5 s, amorti 0,62) et `doux` (réponse 0,45 s, amorti 0,8), chacun `{ reponse, amorti }`.
- Il exporte `courbe(r)` qui rend `{ points: number[]; duree: number }` : la course du ressort de 0 à 1 (premier point 0, dernier point exactement 1), et sa durée en secondes.

## Acceptation

`npm run lint`, `npm test`, `npm run verifier` et `npm run build` passent.
