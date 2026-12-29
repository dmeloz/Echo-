# Echo : ce qui ne se vérifie pas tout seul

Les contrôles font foi : `npm run lint`, `npm test`, `npm run verifier`, `npm run paquets`, `npm run verrous`, `npm run build`, puis `npm run accessibilite` et `npm run duo`. Ce qu'ils tiennent n'est pas redit ici ; le contrat des modules est dans `src/modules/contrat.ts`.

Une nouvelle fonction commence par sa fiche en français simple (« Ce que ça doit faire », `.github/pull_request_template.md`), puis les tests, puis le code. Sur chaque proposition, le travail « ecrans » montre les écrans changés dans WebKit : les regarder avant de demander la mise en ligne.

## Modules et données
- Pas de faux boutons : ce qui n'est pas construit est absent de l'écran, ou marqué « Pas encore construit ».
- Synchro : `fusion: true` (src/sync/genres.ts) seulement si chaque champ a un sens seul (un article, une corvée, un papier de la Maison, montant compris), jamais si les champs vont ensemble (un repas et ses ingrédients, un poste ou une dépense du Budget).
- Une table qui range ses lignes par personne (`qui`, `par`, `pris`…) va aussi dans l'échange des places de `entrer()` (src/sync/moteur.ts).
- Des tâches montrées avec les horaires passent par `sansDoublons` (src/lib/doublons.ts).
- Budget : chaque montant est daté (une valeur « à partir de tel mois ») et aucun total n'est gardé ; un geste écrit dans les lignes, tout se recalcule. Les postes se lisent par `lirePostes()`.
- Un nouvel outil d'Echo : `OUTILS_ECHO` (supabase/functions/_shared/echo-outils.ts), son exécutant dans `outils` du module, une phrase dans `essais/echo.essais.ts`, puis `npm run essais`.
- Echo ne paie rien, ne change ni salaire ni charge ; il demande toujours ce qui coûte de l'argent ou efface.
- Une nouvelle table naît fermée : la migration écrit ses `grant` et ses règles d'accès, puis `supabase/essais/verrous.sql` essaie d'y entrer depuis un autre foyer.
- Mise en ligne côté serveur : la migration, puis la fonction Supabase (redéployée depuis `base-app-aujourdhui`), puis l'app. Les secrets restent dans Supabase, jamais dans l'app ni le dépôt.

## Interface (thème Givre lagon)
- Préférer les jetons du haut de `src/styles.css` à une couleur ou une durée écrite. Un mot bleu sur le fond prend `var(--accent-texte)` ; `--bleu` sert aux boutons pleins, icônes et bords.
- Une seule chose forte par écran, calme par défaut (la couleur vient avec l'urgence), chaque info une seule fois, une phrase plutôt qu'un chiffre seul.
- Tout se défait : chaque action montre « Annuler » ; ce qui efface demande deux touches.
- Ce qui enregistre reste collé en bas de la feuille. Pour choisir entre deux ou trois vues : des mots sur la page et une goutte de verre, jamais une bande grise.
- Mouvement : seulement `transform`, `translate`, `scale`, `opacity` ; ce qui s'en va part plus vite (`--m-sortie`) ; suivre « Réduire les animations » ; `will-change` seulement pendant un geste ; pas d'animation sans fin sur un écran au repos (sauf la banderole de l'accueil, voulue par Dany) ; le verre (flou) seulement sur ce qui flotte. Ne jamais compter sur la vibration pour dire quelque chose.
- Sous-page : pastille `.retour`, fermeture sur l'événement `echo-retour`, flèches avec `data-va="avant"` / `"apres"`, une `key` sur ce qui change de jour ou de mois ; ne pas remettre la page en haut au retour.
- États : une page vide a un pictogramme, un titre et une phrase pour commencer (jamais « Aucun élément ») ; un chargement montre un squelette ; une erreur dit le geste qui débloque.
- iPhone Duo (`src/duo.css`, `src/lib/duo.ts`) : la capsule devient une barre sur la ligne de la caméra, à l'opposé d'elle, l'étoile la plus loin, jamais à côté de l'île (iOS y garde les touchers). Un bouton du haut de page va dans `.entete-droite` ou `#entete-module`, le rond d'un module dans `<DansLaBarre>`, et ils la rejoignent seuls. Ouvert en paysage, une page de module se partage en `<div className="volet v-g">` et `"volet v-d"` (les deux pages, rien sur le pli) ; ailleurs ces volets ne se voient pas. Les nombres viennent du vrai téléphone : ne pas les changer sans essai réel.
- Langue : tutoiement, phrases courtes, dates en clair (« demain », « jeudi »), un bouton dit ce qu'il fait, les mêmes noms partout, « Tu as fait… » sur son propre téléphone.

## Guides web (Modern Web Guidance)
- Avant d'écrire du HTML, du CSS ou du JS côté navigateur, chercher le guide : `npx -y modern-web-guidance@1.0.4 search "<2 à 5 mots en anglais>"`, puis `retrieve "<id>"`. Toujours la version 1.0.4, jamais `@latest`, même si le skill du plugin le demande : une nouvelle version se relit, puis se change ici.
- Navigateurs visés : Baseline Widely available (le défaut des guides), ce qui couvre Safari sur iPhone. Garder les solutions de repli que le guide demande pour ce qui est plus récent.
