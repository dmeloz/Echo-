# Les modules

L'app = **une base** + **des modules**.

- **La base** : l'accueil Aujourd'hui (les tâches), le menu glissant, les réglages, et plus tard
  la synchro à deux, les notifications et l'assistant IA.
- **Un module** : une partie de la vie du foyer (Cuisine, Maison, Budget…), construite et testée
  une à la fois. On peut en ajouter d'autres plus tard.

Chaque module se branche de la même façon, par le contrat de `src/modules/contrat.ts` :

| Ce que le module donne | Où ça apparaît |
| --- | --- |
| `libelle` | une entrée dans le menu glissant |
| `Page` | sa page (adresse `#<id>`) |
| `Carte` | sa carte du « Foyer en direct » sur l'accueil : ce qui compte maintenant, un geste sur place (remplace sa ligne `Journee` sur l'accueil) |
| `Tuile` (ou `resume`) | sa tuile : plus montrée sur l'accueil depuis le 2026-11-29 (les modules s'ouvrent par le menu) |
| `Reglages` | une ligne à son nom dans le sommaire des Réglages, et sa sous-page |
| `comprendre` | une phrase de la barre d'Echo que le module prend pour lui (« plus de lait » va aux courses, pas dans les tâches) |
| `matin` | ses phrases dans le résumé du matin (2 au plus) |
| `avantToutEffacer` | « Tout effacer » (Réglages) : prépare avant que les tables soient vidées, et rend ce qu'il faut faire après (ex. Maison retire les photos des papiers du serveur du foyer) |
| `etat: "bientot"` + `prevu` | une page « Pas encore construit » qui dit ce qui viendra |

Chaque module peut être masqué dans **Réglages → Modules**.

Règles :
1. Les modules ne s'appellent pas entre eux. S'ils doivent partager quelque chose (par exemple
   « une tâche pour la Maison »), ça passe par la base.
2. Un module garde ses propres données (tables Dexie préfixées par son id, par exemple `cuisine_courses`).
3. Pas de faux boutons : tant qu'une fonction n'est pas construite, elle est marquée comme telle.

## Les modules aujourd'hui

| Module | État |
| --- | --- |
| Agenda (id planning) | construit : aujourd'hui et les six jours suivants, vue Jour et vue Semaine, idée pour alléger le jour le plus chargé. Il lit les tâches de la base (pas de table à lui). |
| Cuisine | lots 1 (courses) et 2 (semaine proposée par Echo) construits, plus la photo du ticket de caisse : voir « Cuisine » plus bas. Batch du dimanche, stock décompté et livre de recettes construits (2026-11-27). |
| Budget | lot 1 construit (2026-11-27) : voir « Budget » plus bas. Entre nous, liens Cuisine et Agenda, Echo : lots suivants. |
| Maison | corvées, entretien et papiers construits : voir « Maison » plus bas. |

## Ajouter un module

1. Créer `src/modules/<id>/index.ts` qui exporte un objet `Module`.
2. L'ajouter à la liste `MODULES` de `src/modules/registre.ts`.
3. Passer `etat` à `"construit"` et fournir `Page` (et `Tuile` si besoin) quand il est prêt.

## La synchro à deux : ce qu'elle garantit (2026-11-27)

Le moteur est dans `src/sync/` (`moteur.ts`, `file.ts`, `fusion.ts`, `genres.ts`). Les tests sont dans `src/sync/fiable.test.ts`, contre un faux serveur (`faux-serveur.ts`).

- **Deux changements sur la même ligne** : au premier changement fait sur un téléphone, la file garde « la base » (la ligne d'avant). Avant d'envoyer, le moteur relit la ligne du foyer ; si l'autre l'a changée entre-temps, les champs sont fusionnés un par un (les étapes d'une tâche, une par une). Le même champ changé des deux côtés : la version de celui qui envoie est gardée, et il est prévenu par un message. Effacée ici mais changée par l'autre : sa version revient, avec un message.
- La fusion vaut pour les tâches et pour les genres marqués `fusion: true` dans `genres.ts`. **Pour un nouveau genre** : mettre `fusion: true` seulement si chaque champ veut dire quelque chose tout seul (un article, une corvée, un papier). Pas pour une ligne dont les champs vont ensemble (un repas et ses ingrédients, un poste de budget et ses montants) : là, la dernière version arrivée gagne en entier.
- **Entrer dans le foyer** (`entrer` puis `partager`) : le téléphone envoie seulement ce que le foyer n'a pas. Ce que le foyer a déjà, même supprimé, gagne. Une table qui range ses lignes par personne (`qui`, `par`) doit être ajoutée à l'échange des places dans `entrer`.
- **Inviter quelqu'un** (Réglages → Foyer, ou juste après « Créer notre foyer ») : un code à 6 chiffres (1 heure, une fois), envoyé par la feuille de partage du téléphone, seul ou dans un lien `…/Echo-/#rejoindre=<code>` (`src/lib/invitation.ts`). Le code reste dans le « # » : il ne part jamais au serveur des pages. Ouvert dans Safari sur iPhone, le lien montre d'abord comment installer Echo (l'app de l'écran d'accueil ne voit rien de Safari, le code passe par « Copier ») ; ailleurs, il ouvre « Rejoindre » avec le code déjà écrit. Le code est oublié dès que le téléphone rejoint, crée un foyer ou dit « Plus tard ».
- **Une ligne refusée par le serveur** (genre oublié dans la migration, donnée trop grande) ne bloque plus rien : les autres partent, la réception continue, et la ligne refusée repart à son prochain changement ou au prochain lancement.
- Une ligne reçue illisible (tâche, horaire, module) est ignorée : elle n'efface jamais celle du téléphone.

## Agenda · Mes horaires (2026-11-26)

Troisième vue du Planning. Un code de travail par jour et par personne (table Dexie `horaires`, clé `[qui+jour]`), repris de la fiche du chef de Melo :
C1 coupé 9 h – 14 h et 18 h 30 – 22 h 30, C5 8 h – 16 h 30 (lundi et mardi), C6 12 h – 21 h, Repos, Vacances, Congé (CHR) ; codes rares C2, C3, C4. FOR, EPM et Nyon de la fiche ne sont pas gardés (choix de Melo).
La fiche sépare matin et après-midi : l'app garde un seul code pour la journée (choix de Melo).
On remplit le mois en touchant les jours, ou en écrivant tous les codes d'un coup. Les horaires s'affichent dans les vues Jour et Semaine et dans le résumé du matin.
Les codes et leurs heures sont dans `src/lib/horaires.ts`.

Depuis le 2026-11-29, « Mes horaires » (sous-page de l'Agenda) a deux écrans (`src/modules/horaires/`) :
- la feuille du mois (`Feuille.tsx`), figée, pour regarder : toucher un jour montre ses heures, rien ne change par erreur ;
- la saisie d'un mois entier (`VueHoraires`, ouverte par « Entrer décembre » ou « Refaire tout décembre ») : pinceaux, mois d'un coup, photo.
Un imprévu : « Mon horaire a changé » sur un jour de la feuille, ou en touchant le bandeau de travail de la vue Jour (`changerHoraire`).
Le jour corrigé garde `change: true` (petit point sur la feuille) ; il le perd quand ce jour est saisi à nouveau (un tiret dans « le mois d'un coup » laisse le jour, et son point, tels quels).

### Lecture de la fiche par photo

« Prendre la fiche en photo » envoie la photo (réduite à 2400 px) à la fonction Supabase `lire-horaires` (projet echo, code dans `supabase/functions/lire-horaires/`), qui la fait lire par Claude et renvoie un code par jour pour le nom donné. L'app montre un aperçu (jours douteux en pointillés), on corrige, puis on enregistre.
Secrets de la fonction (dans Supabase, jamais dans l'app) : `ANTHROPIC_API_KEY` et `ECHO_CODE`. Le téléphone garde le nom sur la fiche et le code Echo (réglages `nomFiche`, `codeEcho`, exclus de la sauvegarde).

## Agenda · Événements et iCloud (2026-11-26)

- Un événement est une tâche avec `evt: true` (et `fin` en option) : pas de case à cocher, absent des listes de l'accueil (seul le prochain du jour est dit dans la phrase), visible dans l'Agenda et le résumé du matin.
- iCloud dans les deux sens par la fonction serveur `icloud` (CalDAV). Secrets à poser dans Supabase : `ICLOUD_IDENTIFIANT` (identifiant Apple) et `ICLOUD_MOT_DE_PASSE` (mot de passe pour app, créé sur account.apple.com). Seuls les foyers de `prive.icloud_foyers` y ont droit.
- Lire (`src/sync/icloud.ts`) : une semaine en arrière, trois mois devant, à l'ouverture de l'app (au plus toutes les 5 min). Écrire : file d'attente sur le téléphone, envoyée 1,5 s après un changement d'événement. Les occurrences d'une série (ou d'un événement sur plusieurs jours) sont en lecture seule.

### Travail et repos écrits deux fois (2026-11-30, audit UX)

`src/lib/doublons.ts`, fonction `sansDoublons(taches, horaires)` : à appeler partout où l'on montre des tâches avec les horaires (Agenda, sa tuile et sa carte ; à brancher aussi dans l'accueil et le résumé du matin).
- Un jour qui a un horaire cache les événements iCloud de ce jour nommés « Travail », « Travail — C5 » ou « Repos » (formes courtes seulement : « Travail — réunion parents » reste visible).
- Un événement iCloud d'une journée entière nommé « Repos » ou « Congé » devient la pastille du jour au lieu d'une ligne. Il passe devant un horaire calculé (horaires fixes). Si un horaire saisi à la main dit « travail » ce jour-là, la ligne iCloud reste visible.
- Une pastille venue d'iCloud ne propose pas « Mon horaire a changé » dans la vue Jour.
- Rien n'est effacé, ni dans iCloud ni sur le téléphone. Les tâches et les événements créés dans Echo ne sont jamais cachés.
La vue Mois complète sa dernière semaine avec les premiers jours du mois suivant (plus clairs, touchables). La vue Semaine écrit « 4 pour Dany · 4 pour Sarah ».

## Cuisine · lot 1, les courses (2026-11-26)

Page à trois parties : Semaine, Courses, Stock (elle s'ouvre sur Courses le vendredi et le samedi).

- **Courses** : on écrit plusieurs articles d'un coup (« 2 citrons, du lait »), ou on dicte. Chaque article est rangé dans son rayon par des mots connus (`donnees.ts`) ; un rayon corrigé à la main est retenu. Un carrousel montre une carte par rayon ; un rayon terminé sort du carrousel. Toucher la case coche, toucher le nom ouvre quantité, rayon et « Retirer » (pas de glisser sur une ligne : le glisser sert au carrousel). Le carrousel et les pilules des rayons sont exclus du geste qui ouvre le menu (`MenuGlissant.tsx`).
- **Au magasin** (bouton dans l'en-tête, par `#entete-module`) : gros articles, un rayon à la fois, écran qui reste allumé. « Courses finies » range ce qui est coché.
- **Achats habituels** : ce qui est coché quitte la liste au bout de 12 h (ou avec « Courses finies ») et l'achat est retenu (`cuisine_habitudes`). À partir de trois achats réguliers, Echo remet l'article tout seul (pastille E). Le retirer = il attend un tour de plus, et arrête au troisième refus. Réglage dans Réglages → Cuisine.
- **Barre d'Echo** : « plus de lait », « des œufs aux courses », « courses : pain, riz » vont à la liste sans passer par l'assistant.
- **Goûts** : questionnaire en popup à la première ouverture, par personne (`cuisine_gouts`), modifiable dans Réglages → Cuisine. Pas de porc pour le foyer.
- **Semaine** et **Stock** : formes simples, à la main, en attendant les lots suivants.
- **Synchro** : les tables `cuisine_*` partent au foyer par `src/sync/genres.ts` (genres `course`, `habitude`, `repas`, `stock`, `gout` de la table `elements`). La migration `20261127090000_cuisine.sql` doit être appliquée au projet « echo » avant la mise en ligne.
- Pas encore construits (donc absents de l'écran) : code-barres, plusieurs magasins, batch cooking, livre de recettes.

## Cuisine · lot 2, la semaine proposée par Echo (2026-11-27)

- **Semaine** : « Cette semaine » ou « La prochaine » (ouverte du vendredi au dimanche). Un jour = une ligne ; toucher un jour montre les portions du soir, la gamelle, les ingrédients, et « Changer », « Écrire », « Retirer ».
- **« Prévoir ma semaine »** : l'app calcule les besoins (`besoins` dans `donnees.ts`) à partir des horaires : 2 portions le soir, 1 quand quelqu'un travaille après 20 h, et une gamelle le midi pour la personne aux horaires fixes. Elle envoie à la fonction serveur `cuisine` les jours à prévoir (lundi à vendredi, pas encore passés, sans repas), les goûts, le stock, les plats récents. Samedi et dimanche restent libres.
- La fonction `cuisine` (`supabase/functions/cuisine/`, Claude Haiku 5.5, mêmes droits et compteur que `echo`) renvoie un plat par jour, ses ingrédients, s'il vient du congélateur (jeudi, vendredi) et la gamelle. Jamais de porc : c'est dans la consigne et vérifié à la sortie.
- Les repas reçus sont une **proposition** (`propose: true`, barre « Proposition d'Echo ») jusqu'à **Valider**. Valider ajoute aux courses les ingrédients qui ne sont pas au stock (`manquants`), avec « Annuler ». « Changer » redemande un seul jour.
- Secret nécessaire : `ANTHROPIC_API_KEY` (le même que pour `echo`). Sans lui, l'app le dit et on peut toujours écrire les repas à la main.

## Cuisine · la photo du ticket de caisse (2026-11-27)

- Où : bouton « Prendre le ticket en photo » en haut du Stock, et lien « Cocher avec le ticket de caisse » sous les courses.
- Chemin : la photo est réduite sur le téléphone (`lib/lecture.ts`), part vers la fonction Supabase `lire-ticket` avec les articles encore à prendre, et n'est gardée nulle part. La fonction rend le magasin, le jour, le total et une ligne par produit : nom en clair, quantité, prix, endroit (frigo, congélateur, placard, maison ou « pas au stock »), jours de conservation estimés pour le frais, et l'article de la liste qui correspond.
- Rien n'est écrit avant « Ranger » : l'écran « Ton ticket » permet de décocher une ligne fausse et de changer l'endroit d'un toucher.
- « Ranger » (`ticket.ts`) : ajoute au stock (un produit déjà au même endroit n'est pas doublé, sa date est rafraîchie), coche les articles de la liste, garde le ticket dans `cuisine_tickets` (genre `ticket`, synchronisé : magasin, jour, total, prix par ligne, pour le budget plus tard). Le message propose « Annuler », qui remet tout.
- La réponse du serveur est nettoyée deux fois (fonction, puis `nettoyerLecture`) : tailles bornées, lieux connus, un article de la liste coché une seule fois et seulement s'il a été envoyé.
- Mise en service : migration `20261127150000_cuisine_ticket.sql` (genre `ticket`), fonction `lire-ticket` à déployer, secret `ANTHROPIC_API_KEY` posé.

## Cuisine · ce qu'il reste d'un produit, et Echo qui part du stock (2026-11-27)

- Dans un endroit du Stock, toucher un produit ouvre « Il en reste » : Plein, À moitié, Presque fini, Fini. Une petite jauge à trois traits le montre sur la ligne.
- « Presque fini » remet le produit aux courses ; « Fini » le sort du stock et le remet aux courses (`noterReste` dans `actions.ts`, avec « Annuler »). « Retirer sans racheter » l'enlève seulement.
- Un produit presque fini ne compte plus comme « au stock » pour la semaine d'Echo. Racheté par un ticket, il redevient plein.
- La semaine d'Echo part du stock : l'app envoie ce qui se mange (frigo d'abord, ce qui presse en tête, puis congélateur et placard), la date du jour et le jour où l'on cuisine. La fonction `cuisine` construit les plats autour de ces produits et dit pour chaque plat ce qu'il prend au stock (`duStock`, affiché « Avec ton stock : … »).
- Un produit qui se compte a un compteur (`nb`, et `qte` = la taille d'une unité) : « 6 x 25 cl » lu sur le ticket, « 6 crèmes » écrit à la main, ou « J'en ai plusieurs ». Moins un à chaque fois (`compterProduit`) : au dernier il est remis aux courses, à zéro il sort du stock. Un rachat s'ajoute à ce qu'il reste.
- Pas encore construits (donc absents de l'écran) : code-barres, photo du ticket, plusieurs magasins, repas proposés par Echo, batch cooking.

## Echo qui agit (lot 1 du moteur, 2026-11-27)

L'assistant Echo n'est plus seulement un lecteur de phrases : il travaille en boucle (au plus 6 tours) avec une **liste fermée d'outils**.

- La liste : `supabase/functions/_shared/echo-outils.ts` (nom, description, schéma, genre `lire` / `petit` / `gros`, la consigne, et `demandeTour`, la demande envoyée à Claude). Lue par le serveur et par l'app.
- Le serveur (`supabase/functions/echo`, mode `agent`) : garde la clé, vérifie le foyer, compte la dépense du jour (`prive.depenses_echo`, plafond `ECHO_BUDGET_JOUR`, 0,50 $ sinon) et passe la conversation à Claude Haiku 5.5. Il ne touche à aucune donnée du foyer.
- L'app (`src/lib/echo/`) : `boucle.ts` fait les tours, `outils.ts` exécute les outils de la base (tâches, agenda, horaires). Un outil qui change quelque chose prépare une action, montrée à la fin avec « Oui / Non ». Réglage « Petites choses sans demander » (`echoSeul`, éteint par défaut) : les actions `petit` sont faites tout de suite, avec Annuler. Effacer, et toucher aux choses de l'autre, restent toujours demandés.
- Le journal (`echo_journal`, genre de synchro `journal`) : une ligne par action faite, visible dans Réglages → Echo.

Donner des outils à un module :
1. Décrire l'outil dans `OUTILS_ECHO` (supabase/functions/_shared/echo-outils.ts), avec son genre.
2. Fournir son exécutant dans le champ `outils` du module (`lire` ou `preparer`, voir `Executant` dans src/lib/echo/outils.ts).
3. Ajouter un cas aux phrases d'essai (`essais/echo.essais.ts`) et lancer `ANTHROPIC_API_KEY=… npm run essais` avant la mise en ligne.

## Cuisine · batch du dimanche, stock à jour tout seul, livre de recettes (2026-11-27)

- **Batch du dimanche** (`Batch.tsx`, table `cuisine_batch`, clé = le lundi de la semaine) : dès que deux repas validés restent à manger, la Semaine montre la ligne « Batch du dimanche ». La page calcule les boîtes (`boites()` : portions du soir, plus une si le lendemain il y a une gamelle) et demande le plan de cuisson à la fonction `cuisine` (`mode: "batch"`) : des étapes à cocher, l'écran reste allumé.
- **Stock à jour tout seul** : « Batch terminé » (`finirBatch`) range une boîte par plat au stock (id `boite-<jour>`, champ `repas`) et décompte ce qui a servi (`utilises()`), selon ce qu'on confirme : fini, il en reste, pas touché. Une boîte sort du stock le surlendemain de son repas (`rangerBoites`). Les boîtes ne sont pas envoyées à Echo comme ingrédients.
- **Livre de recettes** (`Livre.tsx`, table `cuisine_recettes`, clé = nom simplifié du plat) : pouce en haut ou en bas dans le détail d'un jour passé ou d'aujourd'hui. Les plats aimés partent dans `aimes`, les refusés dans `eviter` de la demande de semaine. « Prévoir » pose la recette au premier soir libre et met aux courses ce qu'il manque.
- **Accueil** : à partir de 17 h, une ligne du jour dit « À sortir du congélateur » si le plat de demain en vient.
- Avant la mise en ligne : migration `20261127200000_cuisine_batch_recettes.sql` (genres `batch` et `recette`), puis redéployer la fonction `cuisine`.


## Cuisine · entrée « Ce soir », code-barres, plusieurs magasins (2026-11-27)

- **Entrée de Cuisine** (`Page.tsx`, `Accueil`) : plus de barre d'onglets. La page s'ouvre sur la carte « Ce soir » (le repas, la boîte à sortir du congélateur pour demain, ce qu'il faut manger vite), puis trois lignes : Stock, Courses, Semaine. Chaque partie a son retour « Cuisine » (bouton, glisser vers la droite, ou rechoisir Cuisine dans le menu).
- **Code-barres** (`Scanner.tsx`, `codeBarres.ts`) : Stock → « Scanner un code-barres ». La caméra lit le code (lecteur du téléphone s'il existe, sinon la bibliothèque `barcode-detector`, chargée seulement ici, avec son fichier `.wasm` servi par l'app). Le nom vient d'Open Food Facts : seul le numéro du code part sur internet. Un code inconnu se nomme à la main et reste dans `cuisine_codes` (table gardée sur le téléphone, pas envoyée au foyer). Le même produit scanné deux fois compte pour deux.
- **Plusieurs magasins** : en rangeant un ticket, Echo note l'enseigne de chaque produit dans son habitude (`Habitude.ou`, `nomMagasin()` = premier mot du magasin). Dès que deux enseignes sont connues, le mode « Au magasin » propose de dire où l'on est : ce qui s'achète d'habitude ailleurs passe en bas, sous « D'habitude ailleurs ».
- Rien à changer côté serveur pour ce lot.
## Cuisine · vos basiques et le rappel des repas (2026-11-30, audit UX)

- **Vos basiques** (`Courses.tsx`, `Basiques`) : sous « La liste est vide », des puces à cocher (lait, pain, café, œufs…) et un bouton « Ajouter N à la liste ». « Modifier » change la liste proposée (réglage `cuisineBasiques`, gardé sur le téléphone, `nettoyerBasiques`).
- **Comptés tout de suite comme habituels** : `ajouterBasiques` pose `base: true` sur l'habitude (`versBasique`). `rythmeDe` donne une semaine à un basique acheté au moins une fois, puis son vrai rythme dès trois achats. Les autres produits attendent toujours trois achats. Dans Réglages → Cuisine, un basique pas encore acheté s'affiche aussi, avec « Oublier ».
- **Rappel « On prévoit les repas ? »** : colonne `abonnements.repas` (0 = dimanche … 6 = samedi, vide = jamais, migration `rappel_repas`). La colonne est vide au départ : chaque téléphone y pose son jour (dimanche par défaut) à son lancement, et le retire quand Cuisine est masquée (`suivreRepas` dans `src/data/rappels.ts`, appelé au démarrage de la synchro et quand on allume ou masque Cuisine). La fonction `rappels` l'envoie à 17 h le jour choisi (`quoi.ts`, `repasDu`, `HEURE_REPAS`), sauf si 4 soirs ou plus des sept jours suivants ont déjà un repas (`ASSEZ_DE_REPAS`). Réglage : Réglages → Notifications → « Prévoir les repas » (seulement si Cuisine est allumée).
- **Une notification qui ouvre un endroit** : l'envoi porte `ouvrir: "cuisine/semaine"`. `public/push.js` ouvre Echo à `#cuisine/semaine`, ou prévient l'app déjà ouverte ; `src/lib/ouverture.ts` garde seulement `#cuisine` dans l'adresse (sans trace dans l'historique) et la page du module lit la partie (`lireOuverture`). Un autre module peut s'en servir de la même façon.
- **Ordre de mise en ligne** : appliquer la migration, puis déployer la fonction `rappels`, puis l'app. (La fonction et l'app marchent aussi sans la colonne : les autres rappels partent quand même.)

## Maison · lot 1, les corvées (2026-11-27)

Plan et maquette : voir le fil « Construire le module Maison ». Trois parties prévues (Corvées, Entretien, Papiers) ; seules les corvées sont construites, donc seules à l'écran.

- **Une corvée** (`maison_corvees`) revient « tous les N jours » à partir de la dernière fois où elle a été faite (`jourDu` dans `donnees.ts`), pas à date fixe. Jamais faite : elle arrive à mi-chemin de son rythme, pour que tout ne tombe pas le premier jour.
- **L'état d'une corvée** s'écrit en un mot à droite de la ligne (`besoin`, `deborde`) : rien tant qu'elle peut attendre, « Bientôt », « À faire », puis « Attend » en orange quand elle attend depuis plus de la moitié de son rythme. Pas de jauge ici (dans le Stock de Cuisine, une jauge pleine veut dire « il en reste ») et pas de liste « en retard ».
- **Qui** (choix de Dany, 2026-11-27) : « Libre » par défaut, celui qui la fait la coche et l'app retient qui (`par`, et une ligne dans `maison_faits`) ; ou donnée à une personne. `pour()` rend la personne ou `null`, `pourMoi()` = libre ou à moi. Les anciennes valeurs « tour » et « echo » se lisent comme libres. La page montre « À faire » (libres et miennes) et « Pour l'autre ».
- **L'équilibre** : chaque corvée faite laisse une ligne dans `maison_faits` (qui, quand, minutes selon la taille : 5, 15 ou 40), gardée 60 jours. La barre montre la part de chacun sur 4 semaines. Pas de points ni de classement (choix du plan). Réglage « Montrer l'équilibre » dans Réglages → Maison.
- **La page** : « Pour toi », « Pour l'autre », puis « N autres peuvent attendre ». Toucher le rond = c'est fait (avec Annuler) ; toucher le nom ouvre le rythme, la taille, qui, « l'autre l'a fait », « Pas cette fois » (repousse d'un quart du rythme, sans compter pour personne) et « Retirer ».
- **Le premier jour** : une liste toute prête à toucher (`DEPART`). Ensuite on ajoute en une phrase : « litière tous les 2 jours » (`lireCorvee`).
- **Barre d'Echo** : « j'ai passé l'aspi » coche la corvée sans passer par l'assistant (`ditFait` + `trouverCorvees`) ; « corvée : … » en ajoute une.
- **Outils d'Echo** : `voir_maison` (lire), `corvee_faite` et `ajouter_corvee` (petites choses ; cocher pour l'autre est toujours demandé).
- **Synchro** : genres `corvee` et `corvee_faite`. Avant la mise en ligne : migration `20261127220000_maison_corvees.sql`, puis redéployer la fonction `echo` (sa liste d'outils a grandi).
- **Entretien** (lot 2, `Entretien.tsx`) : deuxième partie de la page (réglage `maisonPartie`). « À réparer » = `maison_reparations` (à faire, en cours, réparé ; une réparation finie quitte la liste et reste un an dans l'histoire de son appareil). « À entretenir » = des corvées marquées `entretien: true` (même jauge, même rond, même équilibre), rangées hors de la liste des corvées. « Appareils et contacts » = `maison_appareils` (pièce, date d'achat, garantie en mois, gestes habituels proposés par `gestesPour`, sans IA) et `maison_contacts` (une ligne écrite : « plombier Martin 079… »).
- Outil d'Echo en plus : `noter_reparation` ; `voir_maison` rend aussi `aReparer`. Synchro : genres `reparation`, `appareil`, `contact` (migration `20261127230000_maison_entretien.sql`, puis redéployer `echo`).

## Budget · lot 1, le budget partagé sans Echo (2026-11-27)

Page à trois parties (les mêmes onglets que l'Agenda) : Mois, Charges, Comptes. Le bouton « Dépense » est dans l'en-tête.

Deux règles tiennent le module (`donnees.ts`) :
1. **Chaque montant est daté.** Un poste (`budget_postes`) garde une liste de valeurs « à partir de tel mois » (ou « seulement ce mois »). Changer une valeur ajoute une ligne ; les mois d'avant ne bougent pas.
2. **Aucun total n'est saisi.** `bilan(postes, mois)` recalcule tout : ce qui reste à chacun (salaire − charges perso − virement), ce qui arrive au compte commun, les charges du foyer, le reste commun et son partage plaisir / épargne.

- **Le mois de budget** commence le 25 et porte le nom du mois où il finit (« Décembre » = 25 novembre – 24 décembre). Montants en centimes entiers.
- **Sortes de postes** : `revenu`, `perso` (payé par chacun), `virement` (vers le compte commun), `foyer` (compte `commun` ou `facture`), `part` (le pour cent du reste commun qui va au plaisir). Un poste `rythme: "an"` met un douzième de côté par mois ; `groupe` réunit plusieurs postes dans une bulle (« Véhicules »).
- **Mois** : deux tuiles (ce qui reste à chacun, toucher = le détail de la personne), le reste du commun partagé, les enveloppes (une charge du foyer liée à une catégorie : Courses, Frais divers ; Plaisir = sa part du reste), les factures à payer, les dépenses du mois.
- **Charges** : le total, puis une mosaïque de bulles dont la taille suit le poids. Toucher une bulle ouvre « Changer une valeur » : nouveau montant, à partir de quand, **ce que ça change** (calculé avant de valider par `effets`), l'historique, « Revenir à la valeur d'avant ».
- **Virements** : posés à la main ; la feuille montre le calcul d'Echo (même total, réparti selon les salaires, `proposerVirements`) et « Prendre ce calcul ». Une correction à la main est une valeur comme une autre : elle devient la base.
- **Comptes** : les vrais soldes de l'épargne et du compte facture, notés à la main (`budget_soldes`), et les provisions à l'année.
- **Dépenses** (`budget_depenses`) : montant, quoi, catégorie, qui a payé. Trois catégories de base ; les nouvelles (`budget_categories`, clé = nom simplifié) sont gardées pour le foyer.
- **Premier jour** : « Commencer » pose les lignes de départ sans montant (ids fixes, donc pas de doublon entre deux téléphones). Aucun chiffre du foyer n'est dans le code.
- **Pour le module Maison (Papiers)** : `ajouterAPayer(ligne)` (le même id deux fois ne double rien et ne défait pas un paiement), `marquerPaye`, `estPaye(id)` dans `actions.ts`, table `budget_apayer`.
- **Synchro** : genres `budget_poste`, `budget_depense`, `budget_categorie`, `budget_solde`, `budget_apayer`. La migration `20261128090000_budget.sql` doit être appliquée au projet « echo » avant la mise en ligne.
- Pas encore construits (donc absents de l'écran) : outils d'Echo et point du mois, relevé bancaire.

## Budget · lot 2, les liens (2026-11-27)

- **Tickets de caisse** : le Budget lit la table `cuisine_tickets` (il ne copie rien et n'appelle pas le code de Cuisine). Un ticket en francs avec un total devient une dépense « Courses » payée par le compte commun (`depenseDuTicket`, id `ticket:<id>`). Toucher la ligne permet de dire que l'un des deux a payé : une ligne `budget_depenses` du même id est alors gardée et passe devant (`avecTickets`). Un ticket retiré de Cuisine ne compte plus.
- **Entre nous** (le rond à droite des onglets, avec un point quand quelque chose est à rendre) : une dépense du foyer payée par l'un des deux avec son argent est due par le compte commun (`avances`, `duA`). « C'est rendu » pose `rembourse: <jour>` sur ses dépenses (avec Annuler). Rendue ou non, la dépense reste comptée dans son enveloppe.
- **Agenda et accueil** : `JourneeBudget` (champ `Journee` du contrat) montre ce qui est à payer le jour regardé : factures de `budget_apayer` (celles en retard aussi, aujourd'hui) et charges à l'année dont la date est notée (`echeancesDu`). Le contrat passe maintenant le jour regardé (`ctx.jour`) : la vue Jour de l'Agenda montre les lignes des modules pour n'importe quel jour ; celle de Maison ne vaut que pour aujourd'hui.
- **Papiers** (lot 3, `Papiers.tsx`, 2026-11-27) : l'administration du foyer. Un papier (`maison_papiers`) a un dossier (Impôts, Logement, Assurances, Santé, Véhicule, Abonnements, Identité, Garanties, Autre ; deviné depuis le titre par `devinerDossier`, sans IA), parfois une chose à faire (`quoi` : payer, renouveler, résilier, répondre) avec une échéance, un montant en centimes de franc et une répétition (mois, trimestre, an). La page montre « Bientôt » (30 jours, et ce qui est passé) puis les dossiers ; la barre du haut ajoute (« facture Swisscom 89.90 le 15.12 », lu par `lirePapier`) ou cherche, et son bouton photo crée un papier depuis une photo. Cocher = fait ; une chose qui revient repart à la prochaine échéance (`apresFait`).
- **Photos des papiers** (`photosPapiers.ts`) : gardées sur le téléphone (table `photos`, clé `papier:<id>`) et sur le serveur du foyer, seau privé `papiers`, dossier `<id du foyer>/` (choix de Dany : sur le serveur, à sécuriser ou migrer plus tard). Seuls les membres du foyer y ont accès (règles dans la migration). Le papier ne porte que les noms des photos.
- **Lien avec Budget** : Maison garde le papier, Budget s'occupera de l'argent. `aPayer(papier)` rend la ligne convenue avec le fil Budget (id `papier:<id>`, titre, émetteur, montant, échéance, répétition, dossier, payé). Le lien est dans `lienBudget.ts` : à chaque geste sur un papier à payer (ajouter, changer, cocher, retirer), Maison appelle `ajouterAPayer` / `marquerPaye` / `retirerAPayer` du Budget, jamais en réaction à la synchro. Une chose qui revient a une ligne par échéance (`papier:<id>:<AAAA-MM-JJ>`). Dans l'autre sens, `suivreBudget` regarde `budget_apayer` : une ligne payée dans le Budget coche le papier, et l'annulation le remet.
- **Rappels des papiers** (lot 4) : la ligne de la journée « Papiers » (`Journee.tsx`, `papiersDu`) montre ce qui tombe le jour regardé et les retards, sauf les factures chiffrées que le Budget annonce déjà. Le matin, la fonction serveur `rappels` envoie une notification 7 jours avant, la veille et le jour même de l'échéance (`quoi.ts`, `AVANT_PAPIER`), à chaque personne du foyer qui a le résumé du matin.
- **Résumé du matin** : un module peut y parler par le champ `matin` du contrat (`({ jour, demain }) => Promise<string[]>`) : de courtes phrases, 2 au plus sont montrées sous le nom du module, rien si la liste est vide. Maison y dit ses papiers (`matinPapiers`) : ce qui tombe le jour raconté, puis ce qui traîne. Le Budget y dit ses échéances (`matinBudget`) sans redire les factures venues d'un papier (lignes `papier:<id>`), sauf si la Maison est masquée.
- **Répartir la semaine** (bouton sous les corvées) : `repartition.ts` propose qui prend chaque corvée libre des 7 jours, d'après le temps libre de chacun (horaires de travail) et ce que chacun a fait ces 4 semaines ; une corvée donnée pour de bon ne bouge pas. On change une ligne en touchant le prénom, puis « Valider » écrit `pris` et `prisJusqu` sur la corvée (Annuler possible). Après ce jour, elle redevient libre ; choisir « Qui s'en occupe » à la main efface la répartition. Echo le fait aussi avec l'outil `repartir_semaine` (genre « gros », toujours confirmé) : la même proposition, plus les changements demandés dans la phrase. `pris` suit la personne quand on entre dans un foyer (échange des places dans `entrer`).
- Outils d'Echo en plus : `voir_papiers` (lire), `ranger_papier` (petite chose). Phrase directe : « facture : … », « papier : … », « à payer : … ». Synchro : genre `papier`. Avant la mise en ligne : migration `20261127240000_maison_papiers.sql` (genre + seau de photos), puis redéployer `echo`.

## Budget · lot 3, Echo et le point du mois (2026-11-27)

- **Le point du mois** (`pointDuMois` dans `donnees.ts`, écran `PointDuMois` ouvert par la ligne « Le point de … » au bas de Mois) : dépensé en tout et par catégorie, comparé au mois d'avant (rien à comparer le premier mois du budget), les enveloppes tenues ou dépassées, ce qui reste à chacun et ce qui part à l'épargne, les factures encore à payer jusqu'à la fin du mois, les montants qui ne sont plus ceux du mois d'avant. Rien n'est gardé : tout est recalculé, comme le reste.
- **Outils d'Echo** (`outilsEcho.ts`, décrits dans `supabase/functions/_shared/echo-outils.ts`) : `voir_budget` (lire), `point_du_mois` (lire, ce mois ou le mois d'avant) et `ajouter_depense` (petite chose : une dépense déjà faite, dans une catégorie qui existe, annulable). Echo reçoit des prénoms et des montants écrits (« 1 200 CHF »), jamais les places ni des centimes.
- **Ce qu'Echo ne fait pas** (décidé pour la bêta 1) : il ne paie rien, ne coche aucune facture comme payée, ne change ni salaire, ni charge, ni virement, et ne crée pas de catégorie. Il dit où le faire dans Budget.
- Avant la mise en ligne d'un changement de ces outils : redéployer la fonction `echo` depuis `base-app-aujourdhui` (voir la partie Echo).
- **Résumé du matin** (`matinBudget`, champ `matin` du contrat) : au plus deux phrases, ce qui est à payer le jour raconté (factures de « À payer », charges à l'année dont la date est notée), puis ce qui est en retard. Les lignes `papier:…` ne sont pas redites (la Maison les dit déjà), sauf si la Maison est masquée ; une charge à l'année déjà suivie par une facture des Papiers n'est pas dite en plus.
- **Synchro à deux** : les tables du Budget qui ont une personne (postes : `qui` et `valeurs[].par` ; dépenses : `qui`, donc « Entre nous » ; à payer : `compte` quand c'est une personne) sont dans l'échange des places d'`entrer()`. Catégories et soldes ne sont à personne. Aucun genre du Budget n'a `fusion` : un montant daté ou une dépense n'a de sens qu'en entier.

## Budget · tout se touche (2026-11-29)

Demande de Dany après l'essai de Sarah : tout ce qui se modifie se touche, sans Echo, et une modification à un endroit change tous les chiffres.

- **Règle** : rien n'est gardé en total. Enveloppes, Entre nous, reste du commun, point du mois sont recalculés depuis les mêmes lignes (`budget_postes`, `budget_depenses`, `budget_apayer`). Un geste écrit donc toujours dans ces lignes, jamais dans un chiffre.
- **Une dépense déjà notée** : la toucher (liste du mois, enveloppe, Entre nous) ouvre `FeuilleDepense` en modification (`modifierDepense` : montant, nom, catégorie, qui a payé, jour avec « Aujourd'hui », « Hier » ou une date ; « Retirer cette dépense »). Un ticket de Cuisine ne change que de catégorie et de payeur. Changer le payeur efface un « rendu » déjà noté.
- **Une enveloppe** (Courses, Plaisir, Frais divers, ou une catégorie dépensée sans budget, `sansBudget`) ouvre `DetailEnveloppe` : ses dépenses du mois, « Ajouter une dépense » (catégorie déjà choisie), « Changer le budget » (sa ligne du foyer), « Changer la part du plaisir » (Plaisir sans ligne) ou « Lui donner un budget » (une ligne du foyer avec `cat`, comptée dans les charges).
- **Autres entrées** : la part du plaisir (poste `part-plaisir`) depuis la carte du commun ; Épargne mène à Comptes ; la phrase des charges mène à Charges ; une facture de « À payer » dit qui la paie (`changerCompteAPayer`) ; les puces du compte facture et les lignes du point du mois s'ouvrent.

## Budget · lot A, Echo prévient avant (2026-11-29)

- **Fin de mois prévue** (`projection`, `tropVite`) : à partir du 5e jour, une enveloppe qui finirait le mois à plus de 105 % de son budget montre « À ce rythme, environ … à la fin du mois » (carte et détail).
- **Résumé du matin** (`alertesBudget`, le matin seulement ; le résumé garde 2 phrases par module : une facture puis une alerte quand il y a les deux) : la première semaine du mois de budget, le point du mois fini et une enveloppe trop petite ; une enveloppe à 80 % ou dépassée, ou qui va trop vite (une fois par mois) ; Entre nous, une avance qui attend depuis 2 semaines, puis chaque semaine. Chaque alerte a une clé ; `ditsBudget` (index.ts, localStorage `echo-budget-dits`, par téléphone) ne la redit pas un autre jour, et une alerte d'un jour sans résumé est dite au suivant.
- **Enveloppe trop petite** (`enveloppesTropPetites`) : dépassée les 3 mois finis d'avant (budget du foyer déjà ouvert) ; le détail du mois en cours propose « Passer à … » = la dépense moyenne de ces mois, arrondie à 10 francs au-dessus ; le conseil se tait dès que le budget y est. Pas pour le Plaisir sans ligne ni une ligne à l'année.
- À faire au lot B (choix de Dany) : à la fin du mois, laisser choisir si le reste d'une enveloppe va à l'épargne ou au mois suivant.

## Budget · lot B, des chiffres vrais (2026-11-29)

- **Entrée ponctuelle** (13e salaire, extra) : depuis le détail de chacun, une ligne « revenu » avec `fin` = le mois suivant (compte un seul mois).
- **Fin du mois** (`finsAChoisir`, `choisirFin`, champ `fins` du poste porteur : la charge de l'enveloppe, ou `part-plaisir` pour le Plaisir) : sur Mois, tant que ce n'est pas choisi, le reste (ou le dépassement) de chaque enveloppe du mois fini va « à l'épargne » ou « au mois suivant ». Choix de Dany : vous choisissez à chaque fois. Un report change seulement le budget de l'enveloppe du mois suivant (`reportVers`), jamais le bilan ; un choix « épargne » passe dans le solde estimé le jour du choix.
- **Payé ce mois** (Charges, mois en cours) : les charges fixes du foyer (pas les enveloppes, pas les charges à l'année) se cochent (`cocherCharge`, champ `payes` : mois → jour).
- **Solde estimé** (`soldeEstime`, Comptes et Echo) : à partir du dernier solde noté (compte commun ajouté aux soldes) ; le 25, les virements entrent au commun, la part du compte facture et l'épargne en sortent ; les charges fixes sortent quand elles sont cochées (ou une fois leur mois passé) ; les dépenses du compte commun ; les remboursements d'Entre nous ; les factures « À payer » payées par ce compte ; une charge à l'année le jour de son échéance (sauf la même facture déjà dans À payer ; sans échéance, elle n'est pas retirée).
- Synchro : `fins`, `payes` et le solde « commun » passent par `nettoyerPoste` / `nettoyerSolde` (pas de migration : la table `elements` garde la ligne entière).

## Budget · lot C, ranger et noter vite (2026-11-29)

- **Chercher** (bouton « Chercher » des dépenses du mois, vue `Recherche`, `chercher`) : un mot (sans accents), une catégorie, qui a payé, sur tous les mois ; total des trouvées ; 100 lignes au plus.
- **Catégories** (`FeuilleCategories`, `renommerCategorie`, `retirerCategorie`) : renommer une catégorie créée ; le nom d'une autre catégorie les fond ensemble (dépenses et budget passent à l'autre) ; retirer = fondre dans Frais divers. Les trois de base restent. Refusé si les deux ont chacune un budget. « Annuler » remet seulement les lignes pas rechangées depuis.
- **Souvent** (`frequentes`) : dans une nouvelle dépense, les dépenses au même nom et dans la même catégorie au moins deux fois en 90 jours (pas les tickets), avec le dernier montant.
- **Accueil** (`JourneeBudget`, pas dans l'Agenda) : « noter une dépense » en un geste (ligne seule, ou rond « + » à côté de la ligne des factures) ; le Budget s'ouvre avec la feuille (`OUVRIR_DEPENSE` dans sessionStorage, lu comme état de départ).

## Budget · démarrer un mois à la main, demi 13e salaire (2026-11-29)

- **Début d'un mois** (`demarrerMois(mois, jour | null)` dans actions.ts, `FeuilleDebut`) : un mois peut démarrer un autre jour que le 25 (le salaire arrive plus tôt) ; le mois d'avant finit la veille. `null` le remet au 25. Gardé dans `debuts` (mois → jour) sur la Part du plaisir, donc partagé entre les deux téléphones (`nettoyerPoste` le garde seulement là). Limites : 20 jours avant le 25 à 10 jours après (`debutPossible`), et chaque mois garde au moins 15 jours. « Annuler » remet l'ancien début si personne n'a rechoisi.
- **Calendrier** (`poserDebuts`, `calendrier.ts`) : `moisDe` et `bornes` lisent les débuts posés ; toute lecture des postes du module passe par `lirePostes()` (qui les pose), et `suivreCalendrier()` (index.ts) les suit aussi Budget fermé. Donc la période, l'avancée, les enveloppes, le point du mois, les alertes, la fin du mois et Echo suivent sans autre changement.
- **Écran** : dans les 12 derniers jours du mois en cours, la carte « Le salaire est arrivé ? » propose de démarrer le mois suivant aujourd'hui ; toucher le nom du mois en haut ouvre la même feuille pour n'importe quel mois (« début choisi » s'affiche alors à côté de la période).
- **Demi 13e salaire** (`ajouterTreizieme`, `FeuilleTreizieme`, dans « Il te reste ») : le montant et un choix obligatoire, rien n'est ajouté avant : « Dans le mois » (une entrée de ce mois), « À l'épargne » (l'entrée + « 13e mis de côté » en charge perso, le reste ne bouge pas), « Moitié au commun » (l'entrée + un virement de la moitié au commun, partagé épargne/plaisir comme le reste du commun). Lignes d'un seul mois (`fin`), id commençant par `treizieme-` ; « Recalculer les virements » ne touche jamais la part du 13e. « Annuler » retire toutes les lignes.

## Budget · Janvier ouvre l'année, clôture de l'année (2026-11-29)

- Le mois garde le nom du mois où il finit (décision de Dany) : la période du salaire de décembre est « Janvier », et Janvier ouvre l'année du budget. Le titre affiche l'année pour Janvier (« Janvier 2027 »).
- **Clôture** (`clotureAnnee(postes, depenses, annee, today, categories)`, vue `ClotureAnnee`) : en Janvier, la carte « 2027 commence · Clôture 2026 » ouvre le résumé de l'année d'avant, depuis le début du budget : dépensé (par catégorie, mois le plus cher), salaires et entrées, mis de côté (part du commun + restes d'enveloppes envoyés à l'épargne), plaisir, et combien de mois chaque enveloppe a tenu. Tout est recalculé, rien n'est figé.

## Budget · la phrase « par jour » et la forme des chiffres (2026-11-30, audit UX point 6)

- **En haut du mois en cours** (`parJourDuMois`, `parJour`) : « Courses : 16 par jour · Plaisir : 8 par jour, jusqu'au 24 décembre ». Les Courses d'abord, puis le Plaisir, puis les autres enveloppes avec un budget ; deux au plus. Une enveloppe dépassée (même sous zéro par un report) dit « dépassé de … » ; moins d'un franc par jour ou le dernier jour, elle dit ce qui reste. Le même calcul (`parJour`) sert sous chaque enveloppe.
- **Une seule forme pour les montants** : `chf` écrit le montant exact (centimes seulement s'il y en a) avec une espace insécable normale pour les milliers (l'espace fine se voyait à peine : « 3300 ») ; `chfRond` donne les francs ronds. Les grands chiffres (`Chf grand`) sont en francs ronds, sauf Entre nous (`exact` : c'est ce qu'on vire). Le détail garde les centimes.

## Budget · des graphiques lisibles (2026-12-01, UI UX Pro Max, partie graphiques)

- **Le bon type** : chaque barre d'enveloppe est une barre de progression (dépensé sur budget) ; « le reste du commun » et « les charges par compte » sont des barres à 100 % en deux parts ; la mosaïque des charges est une carte proportionnelle (la taille suit le poids). Pas de camembert (deux parts se lisent mieux en barre), pas de bibliothèque : du CSS.
- **Pas la couleur seule** : la 2e part d'une barre est rayée et son point de légende est carré (plaisir, compte facture) ; une enveloppe dépassée est rayée en plus d'être rouge, et le texte le dit.
- **Libellés** : la légende redit chaque part en mots, en % et en francs, juste sous la barre.
- **Contraste** : les tracés sont en turquoise foncé (`--turquoise-texte`, 4,5:1) au lieu du turquoise clair (2,8:1 sur le fond).
- **VoiceOver** : chaque barre en deux parts a une phrase (« Le reste du commun se partage : 75 % à l'épargne… ») ; la barre d'une enveloppe est cachée (son texte dit déjà tout) ; chaque bulle des charges se lit en une phrase (nom, montant, compte, part des charges).

