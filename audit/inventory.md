# Inventaire du texte pour agents (Phase 1)

Dépôt `dmeloz/echo-`, branche de travail partie de `base-app-aujourdhui` @ f90214a (tag `baseline-docs`). Audit du 2026-12-11.

## Fichiers

| Fichier | Octets | Jetons (≈ car./4) | Chargé | Rôle |
| --- | --- | --- | --- | --- |
| `docs/MODULES.md` | 46050 | 11176 | à la demande (renvoyé par contrat.ts, README, REGLES-UI) | journal des modules : ce que fait chaque lot |
| `docs/REGLES-UI.md` | 13811 | 3359 | à la demande (renvoyé par styles.css, finitions.css, gestes.ts, verifier-ui.mjs) | règles d'interface |
| `README.md` | 1832 | 445 | à la demande | présentation humaine (périmée : dit Cuisine/Maison/Budget « pas construits ») |

Aucun fichier toujours chargé dans le dépôt : pas de `CLAUDE.md`, `AGENTS.md`, skill, règle Cursor ni `.claude/`.
Commentaires de code qui renvoient à ces docs : `src/modules/contrat.ts:9,49`, `src/styles.css:43,54,1387`, `src/finitions.css:2`, `src/lib/gestes.ts:2`, `scripts/accessibilite.mjs:50`, `scripts/verifier-ui.mjs:2`.

Hors dépôt (hors périmètre, noté pour le bilan) : la mémoire du projet Claude (`MEMORY.md` ≈ 18 Ko, chargée dans **chaque** fil) et ses ~35 notes. C'est le plus gros texte toujours chargé ; ce skill ne la touche pas.

## Classes

- **R** : redit le code ; supprimé, avec la citation `fichier:ligne` qui le dit déjà.
- **E** : vérifiable ; devient un contrôle, puis supprimé.
- **J** : jugement ; gardé en 1–2 lignes dans `CLAUDE.md`.
- **H** : pour les humains (pourquoi, état daté) ; déplacé mot pour mot dans `docs/historique/etat-et-decisions.md`.

- `docs/MODULES.md` : 180 affirmations · R 139 · E 4 · J 21 · H 16
- `docs/REGLES-UI.md` : 95 affirmations · R 37 · E 3 · J 39 · H 16
- `README.md` : H en entier (texte humain) ; gardé à sa place, seul son lien vers `docs/MODULES.md` change.

## Contrôles E (Phase 2)

| # | Règle | Contrôle | Preuve qu'il échoue sur une faute |
| --- | --- | --- | --- |
| E1 | Les modules ne s'appellent pas entre eux (MODULES.md:27) | `npm run verifier` : import d'un module par un autre, sauf 3 liens connus (planning↔horaires, maison→budget) | `audit/preuves.txt`, fixture cuisine→budget et budget→maison |
| E2 | `-webkit-backdrop-filter` avant `backdrop-filter` (REGLES-UI.md:144) | `npm run verifier` | fixture `a.css:1` |
| E3 | Pas de `cubic-bezier` à rebond hors des jetons `--ressort*` (REGLES-UI.md:43) | `npm run verifier` | fixture `a.css:2` |
| E4 | Appui jamais sous 0,95 (REGLES-UI.md:45) | `npm run verifier` (jetons `--presse*` et règles `:active`) | fixture `a.css:3-4` |
| E5 | Tables d'un module préfixées par son id (MODULES.md:29) | `src/sync/genres.regles.test.ts` | genre `journal` pointé sur `taches` → échec |
| E6 | Aucun genre du Budget n'a `fusion` (MODULES.md:224) | `src/sync/genres.regles.test.ts` | `budget_depense` avec `fusion: true` → échec |

Règles écrites mais **non** vérifiables, gardées en J avec la raison : jetons seuls (107 couleurs hors jetons dans styles.css), mot bleu (`var(--bleu)` permis pour les icônes), `will-change` et animations sans fin (exceptions voulues). Règle contredite par le code : « pas OK ni Valider » (REGLES-UI.md:82) alors que « Valider » est à l'écran dans Cuisine et Maison.

## Toutes les affirmations

| Fichier:ligne | Classe | Texte (début) | Où c'est dit / ce qui le remplace |
| --- | --- | --- | --- |
| MODULES.md:3 | R | L'app = **une base** + **des modules**. | src/modules/contrat.ts:5 (commentaire du contrat : base + modules) |
| MODULES.md:5 | R | - **La base** : l'accueil Aujourd'hui (les tâches), le menu glissant, les réglages, et plu | src/modules/contrat.ts:5 (commentaire du contrat : base + modules) |
| MODULES.md:6 | R | la synchro à deux, les notifications et l'assistant IA. | src/modules/contrat.ts:5 (commentaire du contrat : base + modules) |
| MODULES.md:7 | R | - **Un module** : une partie de la vie du foyer (Cuisine, Maison, Budget…), construite et  | src/modules/contrat.ts:5 (commentaire du contrat : base + modules) |
| MODULES.md:8 | R | une à la fois. On peut en ajouter d'autres plus tard. | src/modules/contrat.ts:5 (commentaire du contrat : base + modules) |
| MODULES.md:10 | R | Chaque module se branche de la même façon, par le contrat de `src/modules/contrat.ts` : | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:12 | R | \| Ce que le module donne \| Où ça apparaît \| | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:14 | R | \| `libelle` \| une entrée dans le menu glissant \| | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:15 | R | \| `Page` \| sa page (adresse `#<id>`) \| | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:16 | R | \| `Carte` \| sa carte du « Foyer en direct » sur l'accueil : ce qui compte maintenant, un | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:17 | R | \| `Tuile` (ou `resume`) \| sa tuile : plus montrée sur l'accueil depuis le 2026-11-29 (le | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:18 | R | \| `Reglages` \| une ligne à son nom dans le sommaire des Réglages, et sa sous-page \| | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:19 | R | \| `comprendre` \| une phrase de la barre d'Echo que le module prend pour lui (« plus de l | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:20 | R | \| `matin` \| ses phrases dans le résumé du matin (2 au plus) \| | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:21 | R | \| `avantToutEffacer` \| « Tout effacer » (Réglages) : prépare avant que les tables soient | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:22 | R | \| `etat: "bientot"` + `prevu` \| une page « Pas encore construit » qui dit ce qui viendra | src/modules/contrat.ts:24 (interface Module, chaque champ commenté) |
| MODULES.md:24 | R | Chaque module peut être masqué dans **Réglages → Modules**. | src/modules/registre.ts:14 (useModulesActifs, modules masqués) |
| MODULES.md:27 | E | 1. Les modules ne s'appellent pas entre eux. S'ils doivent partager quelque chose (par exe | E1 · scripts/verifier-ui.mjs « les modules ne s'importent pas entre eux » (+ contrat.ts:6) |
| MODULES.md:28 | E | « une tâche pour la Maison »), ça passe par la base. | E1 (suite de la règle 1) |
| MODULES.md:29 | E | 2. Un module garde ses propres données (tables Dexie préfixées par son id, par exemple `cu | E5 · src/sync/genres.regles.test.ts « préfixée par l'id de son module » |
| MODULES.md:30 | J | 3. Pas de faux boutons : tant qu'une fonction n'est pas construite, elle est marquée comme | CLAUDE.md « Pas de faux boutons » |
| MODULES.md:34 | H | \| Module \| État \| | docs/historique/etat-et-decisions.md (état des modules, daté et périmé : dit Budget « lot 1 ») |
| MODULES.md:36 | H | \| Agenda (id planning) \| construit : aujourd'hui et les six jours suivants, vue Jour et  | docs/historique/etat-et-decisions.md (état des modules, daté et périmé : dit Budget « lot 1 ») |
| MODULES.md:37 | H | \| Cuisine \| lots 1 (courses) et 2 (semaine proposée par Echo) construits, plus la photo  | docs/historique/etat-et-decisions.md (état des modules, daté et périmé : dit Budget « lot 1 ») |
| MODULES.md:38 | H | \| Budget \| lot 1 construit (2026-11-27) : voir « Budget » plus bas. Entre nous, liens Cu | docs/historique/etat-et-decisions.md (état des modules, daté et périmé : dit Budget « lot 1 ») |
| MODULES.md:39 | H | \| Maison \| corvées, entretien et papiers construits : voir « Maison » plus bas. \| | docs/historique/etat-et-decisions.md (état des modules, daté et périmé : dit Budget « lot 1 ») |
| MODULES.md:43 | R | 1. Créer `src/modules/<id>/index.ts` qui exporte un objet `Module`. | src/modules/contrat.ts:8 (même consigne en commentaire) + type Module contrat.ts:24 |
| MODULES.md:44 | R | 2. L'ajouter à la liste `MODULES` de `src/modules/registre.ts`. | src/modules/registre.ts:10-11 (« Pour en ajouter un, l'ajouter ici ») |
| MODULES.md:45 | R | 3. Passer `etat` à `"construit"` et fournir `Page` (et `Tuile` si besoin) quand il est prê | src/modules/contrat.ts:28-30 (etat, prevu, Page) |
| MODULES.md:49 | R | Le moteur est dans `src/sync/` (`moteur.ts`, `file.ts`, `fusion.ts`, `genres.ts`). Les tes | src/sync/moteur.ts:1, src/sync/fiable.test.ts:1 |
| MODULES.md:51 | R | - **Deux changements sur la même ligne** : au premier changement fait sur un téléphone, la | src/sync/fusion.ts:1 + src/sync/fiable.test.ts (tests de fusion) |
| MODULES.md:52 | J | - La fusion vaut pour les tâches et pour les genres marqués `fusion: true` dans `genres.ts | CLAUDE.md « fusion: true seulement si… » (la règle de choix n'est pas vérifiable ; le fait « fusion vaut pour… » est R genres.ts:13) |
| MODULES.md:53 | J | - **Entrer dans le foyer** (`entrer` puis `partager`) : le téléphone envoie seulement ce q | CLAUDE.md « table rangée par personne → échange des places dans entrer() » (comportement R src/sync/moteur.ts:107) |
| MODULES.md:54 | R | - **Inviter quelqu'un** (Réglages → Foyer, ou juste après « Créer notre foyer ») : un code | src/lib/invitation.ts:11 (lienInvitation) + src/sync/moteur.ts:98 (inviter) |
| MODULES.md:55 | R | - **Une ligne refusée par le serveur** (genre oublié dans la migration, donnée trop grande | src/sync/moteur.ts:1 + src/sync/fiable.test.ts (une ligne refusée / illisible) |
| MODULES.md:56 | R | - Une ligne reçue illisible (tâche, horaire, module) est ignorée : elle n'efface jamais ce | src/sync/moteur.ts:1 + src/sync/fiable.test.ts (une ligne refusée / illisible) |
| MODULES.md:60 | R | Troisième vue du Planning. Un code de travail par jour et par personne (table Dexie `horai | src/lib/horaires.ts:1 (codes et heures) |
| MODULES.md:61 | R | C1 coupé 9 h – 14 h et 18 h 30 – 22 h 30, C5 8 h – 16 h 30 (lundi et mardi), C6 12 h – 21  | src/lib/horaires.ts:1 (codes et heures) |
| MODULES.md:62 | H | La fiche sépare matin et après-midi : l'app garde un seul code pour la journée (choix de M | docs/historique/etat-et-decisions.md (choix de Melo : un code par jour) |
| MODULES.md:63 | R | On remplit le mois en touchant les jours, ou en écrivant tous les codes d'un coup. Les hor | src/lib/horaires.ts:1 (codes et heures) |
| MODULES.md:64 | R | Les codes et leurs heures sont dans `src/lib/horaires.ts`. | src/lib/horaires.ts:1 (codes et heures) |
| MODULES.md:66 | R | Depuis le 2026-11-29, « Mes horaires » (sous-page de l'Agenda) a deux écrans (`src/modules | src/modules/horaires/Feuille.tsx:1, src/modules/planning/Horaires.tsx:17, src/data/actions.ts:238 (changerHoraire) |
| MODULES.md:67 | R | - la feuille du mois (`Feuille.tsx`), figée, pour regarder : toucher un jour montre ses he | src/modules/horaires/Feuille.tsx:1, src/modules/planning/Horaires.tsx:17, src/data/actions.ts:238 (changerHoraire) |
| MODULES.md:68 | R | - la saisie d'un mois entier (`VueHoraires`, ouverte par « Entrer décembre » ou « Refaire  | src/modules/horaires/Feuille.tsx:1, src/modules/planning/Horaires.tsx:17, src/data/actions.ts:238 (changerHoraire) |
| MODULES.md:69 | R | Un imprévu : « Mon horaire a changé » sur un jour de la feuille, ou en touchant le bandeau | src/modules/horaires/Feuille.tsx:1, src/modules/planning/Horaires.tsx:17, src/data/actions.ts:238 (changerHoraire) |
| MODULES.md:70 | R | Le jour corrigé garde `change: true` (petit point sur la feuille) ; il le perd quand ce jo | src/modules/horaires/Feuille.tsx:1, src/modules/planning/Horaires.tsx:17, src/data/actions.ts:238 (changerHoraire) |
| MODULES.md:74 | R | « Prendre la fiche en photo » envoie la photo (réduite à 2400 px) à la fonction Supabase ` | supabase/functions/lire-horaires/index.ts:1 |
| MODULES.md:75 | J | Secrets de la fonction (dans Supabase, jamais dans l'app) : `ANTHROPIC_API_KEY` et `ECHO_C | CLAUDE.md « les secrets restent dans Supabase » |
| MODULES.md:79 | R | - Un événement est une tâche avec `evt: true` (et `fin` en option) : pas de case à cocher, | src/sync/icloud.ts:1, supabase/functions/icloud/index.ts:1 |
| MODULES.md:80 | R | - iCloud dans les deux sens par la fonction serveur `icloud` (CalDAV). Secrets à poser dan | src/sync/icloud.ts:1, supabase/functions/icloud/index.ts:1 |
| MODULES.md:81 | R | - Lire (`src/sync/icloud.ts`) : une semaine en arrière, trois mois devant, à l'ouverture d | src/sync/icloud.ts:1, supabase/functions/icloud/index.ts:1 |
| MODULES.md:85 | J | `src/lib/doublons.ts`, fonction `sansDoublons(taches, horaires)` : à appeler partout où l' | CLAUDE.md « tâches + horaires → sansDoublons » (fonction R src/lib/doublons.ts:30) |
| MODULES.md:86 | R | - Un jour qui a un horaire cache les événements iCloud de ce jour nommés « Travail », « Tr | src/lib/doublons.ts:30 (sansDoublons) et ses tests |
| MODULES.md:87 | R | - Un événement iCloud d'une journée entière nommé « Repos » ou « Congé » devient la pastil | src/lib/doublons.ts:30 (sansDoublons) et ses tests |
| MODULES.md:88 | R | - Une pastille venue d'iCloud ne propose pas « Mon horaire a changé » dans la vue Jour. | src/lib/doublons.ts:30 (sansDoublons) et ses tests |
| MODULES.md:89 | R | - Rien n'est effacé, ni dans iCloud ni sur le téléphone. Les tâches et les événements créé | src/lib/doublons.ts:30 (sansDoublons) et ses tests |
| MODULES.md:90 | R | La vue Mois complète sa dernière semaine avec les premiers jours du mois suivant (plus cla | src/modules/planning/Mois.tsx:19 |
| MODULES.md:94 | R | Page à trois parties : Semaine, Courses, Stock (elle s'ouvre sur Courses le vendredi et le | src/modules/cuisine/Page.tsx:1, src/modules/cuisine/Courses.tsx:1 |
| MODULES.md:96 | R | - **Courses** : on écrit plusieurs articles d'un coup (« 2 citrons, du lait »), ou on dict | src/modules/cuisine/Page.tsx:1, src/modules/cuisine/Courses.tsx:1 |
| MODULES.md:97 | R | - **Au magasin** (bouton dans l'en-tête, par `#entete-module`) : gros articles, un rayon à | src/modules/cuisine/Magasin.tsx:1 |
| MODULES.md:98 | R | - **Achats habituels** : ce qui est coché quitte la liste au bout de 12 h (ou avec « Cours | src/modules/cuisine/donnees.ts:153 (rythmeDe) + src/data/db.ts:24 |
| MODULES.md:99 | R | - **Barre d'Echo** : « plus de lait », « des œufs aux courses », « courses : pain, riz » v | src/modules/cuisine/index.ts:1 (comprendre) |
| MODULES.md:100 | R | - **Goûts** : questionnaire en popup à la première ouverture, par personne (`cuisine_gouts | src/modules/cuisine/Gouts.tsx:1 |
| MODULES.md:101 | R | - **Semaine** et **Stock** : formes simples, à la main, en attendant les lots suivants. | src/modules/cuisine/Semaine.tsx:1, src/modules/cuisine/Stock.tsx:1 (état périmé : depuis construit) |
| MODULES.md:102 | R | - **Synchro** : les tables `cuisine_*` partent au foyer par `src/sync/genres.ts` (genres ` | src/sync/genres.ts:17-24 |
| MODULES.md:103 | R | - Pas encore construits (donc absents de l'écran) : code-barres, plusieurs magasins, batch | src/modules/cuisine/Semaine.tsx:1, src/modules/cuisine/Stock.tsx:1 (état périmé : depuis construit) |
| MODULES.md:107 | R | - **Semaine** : « Cette semaine » ou « La prochaine » (ouverte du vendredi au dimanche). U | src/modules/cuisine/donnees.ts:209 (besoins), src/modules/cuisine/Semaine.tsx:1 |
| MODULES.md:108 | R | - **« Prévoir ma semaine »** : l'app calcule les besoins (`besoins` dans `donnees.ts`) à p | src/modules/cuisine/donnees.ts:209 (besoins), src/modules/cuisine/Semaine.tsx:1 |
| MODULES.md:109 | R | - La fonction `cuisine` (`supabase/functions/cuisine/`, Claude Haiku 5.5, mêmes droits et  | supabase/functions/cuisine/index.ts:1 |
| MODULES.md:110 | R | - Les repas reçus sont une **proposition** (`propose: true`, barre « Proposition d'Echo ») | src/modules/cuisine/donnees.ts:233 (manquants) |
| MODULES.md:111 | J | - Secret nécessaire : `ANTHROPIC_API_KEY` (le même que pour `echo`). Sans lui, l'app le di | CLAUDE.md « les secrets restent dans Supabase » |
| MODULES.md:115 | R | - Où : bouton « Prendre le ticket en photo » en haut du Stock, et lien « Cocher avec le ti | src/modules/cuisine/Ticket.tsx:1, src/modules/cuisine/ticket.ts:1, supabase/functions/lire-ticket/index.ts:1 |
| MODULES.md:116 | R | - Chemin : la photo est réduite sur le téléphone (`lib/lecture.ts`), part vers la fonction | src/modules/cuisine/Ticket.tsx:1, src/modules/cuisine/ticket.ts:1, supabase/functions/lire-ticket/index.ts:1 |
| MODULES.md:117 | R | - Rien n'est écrit avant « Ranger » : l'écran « Ton ticket » permet de décocher une ligne  | src/modules/cuisine/Ticket.tsx:1, src/modules/cuisine/ticket.ts:1, supabase/functions/lire-ticket/index.ts:1 |
| MODULES.md:118 | R | - « Ranger » (`ticket.ts`) : ajoute au stock (un produit déjà au même endroit n'est pas do | src/modules/cuisine/Ticket.tsx:1, src/modules/cuisine/ticket.ts:1, supabase/functions/lire-ticket/index.ts:1 |
| MODULES.md:119 | R | - La réponse du serveur est nettoyée deux fois (fonction, puis `nettoyerLecture`) : taille | src/modules/cuisine/donnees.ts:325 (nettoyerLecture) |
| MODULES.md:120 | J | - Mise en service : migration `20261127150000_cuisine_ticket.sql` (genre `ticket`), foncti | CLAUDE.md « ordre de mise en ligne : migration, fonction, app » |
| MODULES.md:124 | R | - Dans un endroit du Stock, toucher un produit ouvre « Il en reste » : Plein, À moitié, Pr | src/modules/cuisine/actions.ts:183 (noterReste) |
| MODULES.md:125 | R | - « Presque fini » remet le produit aux courses ; « Fini » le sort du stock et le remet au | src/modules/cuisine/actions.ts:183 (noterReste) |
| MODULES.md:126 | R | - Un produit presque fini ne compte plus comme « au stock » pour la semaine d'Echo. Rachet | src/modules/cuisine/actions.ts:183 (noterReste) |
| MODULES.md:127 | R | - La semaine d'Echo part du stock : l'app envoie ce qui se mange (frigo d'abord, ce qui pr | src/modules/cuisine/semaineEcho.ts:46 |
| MODULES.md:128 | R | - Un produit qui se compte a un compteur (`nb`, et `qte` = la taille d'une unité) : « 6 x  | src/modules/cuisine/actions.ts:205 (compterProduit) |
| MODULES.md:129 | R | - Pas encore construits (donc absents de l'écran) : code-barres, photo du ticket, plusieur | (état périmé : tout est construit) src/modules/cuisine/Scanner.tsx:1 |
| MODULES.md:133 | R | L'assistant Echo n'est plus seulement un lecteur de phrases : il travaille en boucle (au p | src/lib/echo/boucle.ts:1, supabase/functions/echo/index.ts:1, src/lib/echo/outils.ts:1 |
| MODULES.md:135 | R | - La liste : `supabase/functions/_shared/echo-outils.ts` (nom, description, schéma, genre  | supabase/functions/_shared/echo-outils.ts:45 (OUTILS_ECHO) |
| MODULES.md:136 | R | - Le serveur (`supabase/functions/echo`, mode `agent`) : garde la clé, vérifie le foyer, c | src/lib/echo/boucle.ts:1, supabase/functions/echo/index.ts:1, src/lib/echo/outils.ts:1 |
| MODULES.md:137 | R | - L'app (`src/lib/echo/`) : `boucle.ts` fait les tours, `outils.ts` exécute les outils de  | src/lib/echo/boucle.ts:1, supabase/functions/echo/index.ts:1, src/lib/echo/outils.ts:1 |
| MODULES.md:138 | R | - Le journal (`echo_journal`, genre de synchro `journal`) : une ligne par action faite, vi | src/data/db.ts:55 (echo_journal) + src/sync/genres.ts:39 |
| MODULES.md:140 | J | Donner des outils à un module : | CLAUDE.md « un nouvel outil d'Echo = … » |
| MODULES.md:141 | R | 1. Décrire l'outil dans `OUTILS_ECHO` (supabase/functions/_shared/echo-outils.ts), avec so | src/lib/echo/echo.test.ts:40 (la liste OUTILS_ECHO = les exécutants, déjà testé) |
| MODULES.md:142 | R | 2. Fournir son exécutant dans le champ `outils` du module (`lire` ou `preparer`, voir `Exe | src/lib/echo/echo.test.ts:40-43 + src/modules/contrat.ts:47-50 |
| MODULES.md:143 | J | 3. Ajouter un cas aux phrases d'essai (`essais/echo.essais.ts`) et lancer `ANTHROPIC_API_K | CLAUDE.md « …une phrase dans essais/echo.essais.ts » |
| MODULES.md:147 | R | - **Batch du dimanche** (`Batch.tsx`, table `cuisine_batch`, clé = le lundi de la semaine) | src/modules/cuisine/Batch.tsx:1, src/modules/cuisine/donnees.ts:395 (boites) |
| MODULES.md:148 | R | - **Stock à jour tout seul** : « Batch terminé » (`finirBatch`) range une boîte par plat a | src/modules/cuisine/actions.ts:236 (finirBatch), :265 (rangerBoites), donnees.ts:408 (utilises) |
| MODULES.md:149 | R | - **Livre de recettes** (`Livre.tsx`, table `cuisine_recettes`, clé = nom simplifié du pla | src/modules/cuisine/Livre.tsx:1 |
| MODULES.md:150 | R | - **Accueil** : à partir de 17 h, une ligne du jour dit « À sortir du congélateur » si le  | src/modules/cuisine/Journee.tsx:1 |
| MODULES.md:151 | J | - Avant la mise en ligne : migration `20261127200000_cuisine_batch_recettes.sql` (genres ` | CLAUDE.md « ordre de mise en ligne » |
| MODULES.md:156 | R | - **Entrée de Cuisine** (`Page.tsx`, `Accueil`) : plus de barre d'onglets. La page s'ouvre | src/modules/cuisine/Page.tsx:1 |
| MODULES.md:157 | R | - **Code-barres** (`Scanner.tsx`, `codeBarres.ts`) : Stock → « Scanner un code-barres ». L | src/modules/cuisine/Scanner.tsx:1, src/modules/cuisine/codeBarres.ts:1 |
| MODULES.md:158 | R | - **Plusieurs magasins** : en rangeant un ticket, Echo note l'enseigne de chaque produit d | src/modules/cuisine/donnees.ts:353 (nomMagasin) |
| MODULES.md:159 | R | - Rien à changer côté serveur pour ce lot. | (rien à faire : pas une règle) |
| MODULES.md:162 | R | - **Vos basiques** (`Courses.tsx`, `Basiques`) : sous « La liste est vide », des puces à c | src/modules/cuisine/Courses.tsx:1 (Basiques) |
| MODULES.md:163 | R | - **Comptés tout de suite comme habituels** : `ajouterBasiques` pose `base: true` sur l'ha | src/modules/cuisine/actions.ts:43 (ajouterBasiques), donnees.ts:171 (versBasique), :153 (rythmeDe) |
| MODULES.md:164 | R | - **Rappel « On prévoit les repas ? »** : colonne `abonnements.repas` (0 = dimanche … 6 =  | src/data/rappels.ts:87 (suivreRepas), supabase/functions/rappels/quoi.ts:30-35 |
| MODULES.md:165 | R | - **Une notification qui ouvre un endroit** : l'envoi porte `ouvrir: "cuisine/semaine"`. ` | public/push.js:1, src/lib/ouverture.ts:20 |
| MODULES.md:166 | J | - **Ordre de mise en ligne** : appliquer la migration, puis déployer la fonction `rappels` | CLAUDE.md « ordre de mise en ligne : migration, fonction, app » |
| MODULES.md:170 | H | Plan et maquette : voir le fil « Construire le module Maison ». Trois parties prévues (Cor | docs/historique/etat-et-decisions.md (plan dans le fil Maison) |
| MODULES.md:172 | R | - **Une corvée** (`maison_corvees`) revient « tous les N jours » à partir de la dernière f | src/modules/maison/donnees.ts:63 (jourDu) |
| MODULES.md:173 | R | - **L'état d'une corvée** s'écrit en un mot à droite de la ligne (`besoin`, `deborde`) : r | src/modules/maison/donnees.ts:69 (besoin), :75 (deborde) |
| MODULES.md:174 | H | - **Qui** (choix de Dany, 2026-11-27) : « Libre » par défaut, celui qui la fait la coche e | docs/historique/etat-et-decisions.md (choix de Dany ; le code : maison/donnees.ts:93-97) |
| MODULES.md:175 | H | - **L'équilibre** : chaque corvée faite laisse une ligne dans `maison_faits` (qui, quand,  | docs/historique/etat-et-decisions.md (pas de points ni de classement, choix du plan ; le code : Corvee.tsx) |
| MODULES.md:176 | R | - **La page** : « Pour toi », « Pour l'autre », puis « N autres peuvent attendre ». Touche | src/modules/maison/Page.tsx:1, src/modules/maison/Corvee.tsx:1 |
| MODULES.md:177 | R | - **Le premier jour** : une liste toute prête à toucher (`DEPART`). Ensuite on ajoute en u | src/modules/maison/donnees.ts:33 (DEPART), :111 (lireCorvee) |
| MODULES.md:178 | R | - **Barre d'Echo** : « j'ai passé l'aspi » coche la corvée sans passer par l'assistant (`d | src/modules/maison/donnees.ts:137 (ditFait), :132 (trouverCorvees) |
| MODULES.md:179 | R | - **Outils d'Echo** : `voir_maison` (lire), `corvee_faite` et `ajouter_corvee` (petites ch | src/modules/maison/outilsEcho.ts:18, :103 |
| MODULES.md:180 | J | - **Synchro** : genres `corvee` et `corvee_faite`. Avant la mise en ligne : migration `202 | CLAUDE.md « ordre de mise en ligne » |
| MODULES.md:181 | R | - **Entretien** (lot 2, `Entretien.tsx`) : deuxième partie de la page (réglage `maisonPart | src/modules/maison/Entretien.tsx:1, src/modules/maison/donnees.ts:175 (gestesPour) |
| MODULES.md:182 | R | - Outil d'Echo en plus : `noter_reparation` ; `voir_maison` rend aussi `aReparer`. Synchro | src/modules/maison/outilsEcho.ts:18, :103 |
| MODULES.md:186 | R | Page à trois parties (les mêmes onglets que l'Agenda) : Mois, Charges, Comptes. Le bouton  | src/modules/budget/Page.tsx:1 |
| MODULES.md:188 | J | Deux règles tiennent le module (`donnees.ts`) : | CLAUDE.md « Budget : chaque montant est daté, aucun total gardé » |
| MODULES.md:189 | J | 1. **Chaque montant est daté.** Un poste (`budget_postes`) garde une liste de valeurs « à  | CLAUDE.md (même ligne) ; mécanisme R src/modules/budget/donnees.ts:136 |
| MODULES.md:190 | J | 2. **Aucun total n'est saisi.** `bilan(postes, mois)` recalcule tout : ce qui reste à chac | CLAUDE.md (même ligne) ; mécanisme R src/modules/budget/donnees.ts:145 (bilan) |
| MODULES.md:192 | R | - **Le mois de budget** commence le 25 et porte le nom du mois où il finit (« Décembre » = | src/modules/budget/donnees.ts:25 (moisDe), :38 (bornes) |
| MODULES.md:193 | R | - **Sortes de postes** : `revenu`, `perso` (payé par chacun), `virement` (vers le compte c | src/modules/budget/donnees.ts:136 (type Poste) |
| MODULES.md:194 | R | - **Mois** : deux tuiles (ce qui reste à chacun, toucher = le détail de la personne), le r | src/modules/budget/Page.tsx:1, donnees.ts:188 (effets) |
| MODULES.md:195 | R | - **Charges** : le total, puis une mosaïque de bulles dont la taille suit le poids. Touche | src/modules/budget/Page.tsx:1, donnees.ts:188 (effets) |
| MODULES.md:196 | R | - **Virements** : posés à la main ; la feuille montre le calcul d'Echo (même total, répart | src/modules/budget/donnees.ts:165 (proposerVirements) |
| MODULES.md:197 | R | - **Comptes** : les vrais soldes de l'épargne et du compte facture, notés à la main (`budg | src/data/db.ts:40-42 |
| MODULES.md:198 | R | - **Dépenses** (`budget_depenses`) : montant, quoi, catégorie, qui a payé. Trois catégorie | src/data/db.ts:40-42 |
| MODULES.md:199 | R | - **Premier jour** : « Commencer » pose les lignes de départ sans montant (ids fixes, donc | src/modules/budget/actions.ts:23 (ids fixes, bulkAdd) |
| MODULES.md:200 | R | - **Pour le module Maison (Papiers)** : `ajouterAPayer(ligne)` (le même id deux fois ne do | src/modules/budget/actions.ts:351 (ajouterAPayer), :367, :369 |
| MODULES.md:201 | J | - **Synchro** : genres `budget_poste`, `budget_depense`, `budget_categorie`, `budget_solde | CLAUDE.md « ordre de mise en ligne » |
| MODULES.md:202 | R | - Pas encore construits (donc absents de l'écran) : outils d'Echo et point du mois, relevé | (état périmé : construit depuis, outilsEcho.ts) |
| MODULES.md:206 | R | - **Tickets de caisse** : le Budget lit la table `cuisine_tickets` (il ne copie rien et n' | src/modules/budget/donnees.ts:301 (depenseDuTicket), :314 (avecTickets) |
| MODULES.md:207 | R | - **Entre nous** (le rond à droite des onglets, avec un point quand quelque chose est à re | src/modules/budget/donnees.ts:324 (avances), :325 (duA) |
| MODULES.md:208 | R | - **Agenda et accueil** : `JourneeBudget` (champ `Journee` du contrat) montre ce qui est à | src/modules/budget/Journee.tsx:10, donnees.ts:334 (echeancesDu), contrat.ts:17 (ctx.jour) |
| MODULES.md:209 | R | - **Papiers** (lot 3, `Papiers.tsx`, 2026-11-27) : l'administration du foyer. Un papier (` | src/modules/maison/Papiers.tsx:1, donnees.ts:237 (lirePapier), :303 (apresFait) |
| MODULES.md:210 | H | - **Photos des papiers** (`photosPapiers.ts`) : gardées sur le téléphone (table `photos`,  | docs/historique/etat-et-decisions.md (choix de Dany : photos sur le serveur, à sécuriser) ; code R photosPapiers.ts:1 |
| MODULES.md:211 | R | - **Lien avec Budget** : Maison garde le papier, Budget s'occupera de l'argent. `aPayer(pa | src/modules/maison/donnees.ts:320 (aPayer), src/modules/maison/lienBudget.ts:106 (suivreBudget) |
| MODULES.md:212 | R | - **Rappels des papiers** (lot 4) : la ligne de la journée « Papiers » (`Journee.tsx`, `pa | src/modules/maison/donnees.ts:285 (papiersDu), supabase/functions/rappels/quoi.ts:43 |
| MODULES.md:213 | R | - **Résumé du matin** : un module peut y parler par le champ `matin` du contrat (`({ jour, | src/modules/contrat.ts:42-43 (matin), maison/donnees.ts:290 (matinPapiers) |
| MODULES.md:214 | R | - **Répartir la semaine** (bouton sous les corvées) : `repartition.ts` propose qui prend c | src/modules/maison/repartition.ts:1 |
| MODULES.md:215 | J | - Outils d'Echo en plus : `voir_papiers` (lire), `ranger_papier` (petite chose). Phrase di | CLAUDE.md « ordre de mise en ligne » (reste R maison/outilsEcho.ts:118) |
| MODULES.md:219 | R | - **Le point du mois** (`pointDuMois` dans `donnees.ts`, écran `PointDuMois` ouvert par la | src/modules/budget/donnees.ts:460 (pointDuMois) |
| MODULES.md:220 | R | - **Outils d'Echo** (`outilsEcho.ts`, décrits dans `supabase/functions/_shared/echo-outils | src/modules/budget/outilsEcho.ts:1 |
| MODULES.md:221 | J | - **Ce qu'Echo ne fait pas** (décidé pour la bêta 1) : il ne paie rien, ne coche aucune fa | CLAUDE.md « Echo ne paie rien… » (décision bêta 1) |
| MODULES.md:222 | J | - Avant la mise en ligne d'un changement de ces outils : redéployer la fonction `echo` dep | CLAUDE.md « fonction redéployée depuis base-app-aujourdhui » |
| MODULES.md:223 | R | - **Résumé du matin** (`matinBudget`, champ `matin` du contrat) : au plus deux phrases, ce | src/modules/budget/donnees.ts:351 (matinBudget) |
| MODULES.md:224 | E | - **Synchro à deux** : les tables du Budget qui ont une personne (postes : `qui` et `valeu | E6 · src/sync/genres.regles.test.ts « aucun genre du Budget n'est fusionné » (la partie « échange des places » est J, voir ligne 53) |
| MODULES.md:228 | H | Demande de Dany après l'essai de Sarah : tout ce qui se modifie se touche, sans Echo, et u | docs/historique/etat-et-decisions.md (demande de Dany après l'essai de Sarah) |
| MODULES.md:230 | J | - **Règle** : rien n'est gardé en total. Enveloppes, Entre nous, reste du commun, point du | CLAUDE.md « Budget : aucun total gardé » |
| MODULES.md:231 | R | - **Une dépense déjà notée** : la toucher (liste du mois, enveloppe, Entre nous) ouvre `Fe | src/modules/budget/actions.ts:129 (modifierDepense) |
| MODULES.md:232 | R | - **Une enveloppe** (Courses, Plaisir, Frais divers, ou une catégorie dépensée sans budget | src/modules/budget/Page.tsx:1, src/modules/budget/Feuilles.tsx:1 |
| MODULES.md:233 | R | - **Autres entrées** : la part du plaisir (poste `part-plaisir`) depuis la carte du commun | src/modules/budget/Page.tsx:1, src/modules/budget/Feuilles.tsx:1 |
| MODULES.md:237 | R | - **Fin de mois prévue** (`projection`, `tropVite`) : à partir du 5e jour, une enveloppe q | src/modules/budget/donnees.ts:565 (projection), :571 (tropVite) |
| MODULES.md:238 | R | - **Résumé du matin** (`alertesBudget`, le matin seulement ; le résumé garde 2 phrases par | src/modules/budget/donnees.ts:610 (alertesBudget) |
| MODULES.md:239 | R | - **Enveloppe trop petite** (`enveloppesTropPetites`) : dépassée les 3 mois finis d'avant  | src/modules/budget/donnees.ts:579 (enveloppesTropPetites) |
| MODULES.md:240 | H | - À faire au lot B (choix de Dany) : à la fin du mois, laisser choisir si le reste d'une e | docs/historique/etat-et-decisions.md (choix de Dany, fait depuis au lot B) |
| MODULES.md:244 | R | - **Entrée ponctuelle** (13e salaire, extra) : depuis le détail de chacun, une ligne « rev | src/modules/budget/actions.ts:321 |
| MODULES.md:245 | H | - **Fin du mois** (`finsAChoisir`, `choisirFin`, champ `fins` du poste porteur : la charge | docs/historique/etat-et-decisions.md (« Choix de Dany : vous choisissez à chaque fois ») ; code R donnees.ts:282, actions.ts:262, donnees.ts:276 |
| MODULES.md:246 | R | - **Payé ce mois** (Charges, mois en cours) : les charges fixes du foyer (pas les envelopp | src/modules/budget/actions.ts:276 (cocherCharge) |
| MODULES.md:247 | R | - **Solde estimé** (`soldeEstime`, Comptes et Echo) : à partir du dernier solde noté (comp | src/modules/budget/donnees.ts:387 (soldeEstime) |
| MODULES.md:248 | R | - Synchro : `fins`, `payes` et le solde « commun » passent par `nettoyerPoste` / `nettoyer | src/modules/budget/donnees.ts:693 (nettoyerPoste), :746 (nettoyerSolde) |
| MODULES.md:252 | R | - **Chercher** (bouton « Chercher » des dépenses du mois, vue `Recherche`, `chercher`) : u | src/modules/budget/donnees.ts:230 (chercher) |
| MODULES.md:253 | R | - **Catégories** (`FeuilleCategories`, `renommerCategorie`, `retirerCategorie`) : renommer | src/modules/budget/actions.ts:206 (renommerCategorie), :224 (retirerCategorie) |
| MODULES.md:254 | R | - **Souvent** (`frequentes`) : dans une nouvelle dépense, les dépenses au même nom et dans | src/modules/budget/donnees.ts:216 (frequentes) |
| MODULES.md:255 | R | - **Accueil** (`JourneeBudget`, pas dans l'Agenda) : « noter une dépense » en un geste (li | src/modules/budget/Journee.tsx:10 |
| MODULES.md:259 | R | - **Début d'un mois** (`demarrerMois(mois, jour \| null)` dans actions.ts, `FeuilleDebut`) | src/modules/budget/actions.ts:295 (demarrerMois), donnees.ts:43 (debutPossible) |
| MODULES.md:260 | J | - **Calendrier** (`poserDebuts`, `calendrier.ts`) : `moisDe` et `bornes` lisent les débuts | CLAUDE.md « toute lecture des postes du Budget passe par lirePostes() » (R calendrier.ts:7) |
| MODULES.md:261 | R | - **Écran** : dans les 12 derniers jours du mois en cours, la carte « Le salaire est arriv | src/modules/budget/Page.tsx:1 |
| MODULES.md:262 | R | - **Demi 13e salaire** (`ajouterTreizieme`, `FeuilleTreizieme`, dans « Il te reste ») : le | src/modules/budget/actions.ts:321 (ajouterTreizieme) |
| MODULES.md:266 | H | - Le mois garde le nom du mois où il finit (décision de Dany) : la période du salaire de d | docs/historique/etat-et-decisions.md (décision de Dany : le mois porte le nom du mois où il finit) |
| MODULES.md:267 | R | - **Clôture** (`clotureAnnee(postes, depenses, annee, today, categories)`, vue `ClotureAnn | src/modules/budget/donnees.ts:523 (clotureAnnee) |
| MODULES.md:271 | R | - **En haut du mois en cours** (`parJourDuMois`, `parJour`) : « Courses : 16 par jour · Pl | src/modules/budget/donnees.ts:498 (parJourDuMois) |
| MODULES.md:272 | H | - **Une seule forme pour les montants** : `chf` écrit le montant exact (centimes seulement | docs/historique/etat-et-decisions.md (pourquoi l'espace insécable normale) ; code R donnees.ts:654 (chf), :659 (chfRond) |
| MODULES.md:276 | H | - **Le bon type** : chaque barre d'enveloppe est une barre de progression (dépensé sur bud | docs/historique/etat-et-decisions.md (choix des graphiques : pas de camembert, pas de bibliothèque) |
| MODULES.md:277 | R | - **Pas la couleur seule** : la 2e part d'une barre est rayée et son point de légende est  | src/modules/budget/Page.tsx:1 (barres rayées, légendes, --turquoise-texte, aria-hidden) |
| MODULES.md:278 | R | - **Libellés** : la légende redit chaque part en mots, en % et en francs, juste sous la ba | src/modules/budget/Page.tsx:1 (barres rayées, légendes, --turquoise-texte, aria-hidden) |
| MODULES.md:279 | R | - **Contraste** : les tracés sont en turquoise foncé (`--turquoise-texte`, 4,5:1) au lieu  | src/modules/budget/Page.tsx:1 (barres rayées, légendes, --turquoise-texte, aria-hidden) |
| MODULES.md:280 | R | - **VoiceOver** : les barres sont cachées à VoiceOver, qui lit leur légende (mots, %, fran | src/modules/budget/Page.tsx:1 (barres rayées, légendes, --turquoise-texte, aria-hidden) |
| REGLES-UI.md:3 | H | Reprises du document « Les axes UI/UX de Kora », sans ses couleurs : Echo garde son thème  | docs/historique/etat-et-decisions.md (origine : les axes UI/UX de Kora) |
| REGLES-UI.md:4 | J | Le **bleu** (`--accent`, #2c66f8 ; #2f6bff jusqu'au 1/12, trop pâle sous un texte blanc :  | CLAUDE.md « un mot bleu sur le fond = var(--accent-texte) » (la valeur R src/styles.css:46) |
| REGLES-UI.md:6 | J | Ce fichier fait foi pour toute nouvelle page et pour chaque module. Les mesures vivent à u | CLAUDE.md « préférer les jetons du haut de src/styles.css » |
| REGLES-UI.md:10 | J | 1. **Une seule chose forte par écran.** Sur l'accueil, c'est la carte « En premier ». Tout | CLAUDE.md « une seule chose forte par écran » |
| REGLES-UI.md:11 | J | 2. **Dire plutôt que compter.** Une phrase (« 3 choses à faire, la prochaine à 19 h. ») pl | CLAUDE.md « dire plutôt que compter » |
| REGLES-UI.md:12 | J | 3. **Tout se défait.** Chaque action montre « Annuler » quelques secondes. Ce qui efface d | CLAUDE.md « tout se défait » |
| REGLES-UI.md:13 | J | 4. **Calme par défaut.** La couleur arrive avec l'urgence : rouge pour « en retard », bleu | CLAUDE.md « calme par défaut » |
| REGLES-UI.md:14 | J | 5. **L'essentiel tient sur le premier écran** sans défiler : la phrase, « En premier », tr | CLAUDE.md (fusionné avec « une seule chose forte ») ; l'ordre de l'accueil est R src/pages/Aujourdhui.tsx:1 |
| REGLES-UI.md:15 | J | 6. **Chaque info n'apparaît qu'une fois** (aujourd'hui, puis demain, puis les modules). | CLAUDE.md « chaque info une fois » |
| REGLES-UI.md:16 | R | 7. **Sous le pouce.** Les actions vivent en bas à droite, dans une seule capsule de verre  | src/components/MenuGlissant.tsx:1 + src/components/BarreAjout.tsx:1 (capsule, étoile, 450 ms) |
| REGLES-UI.md:20 | H | Pas de système de cartes à la Kora. L'accueil ne liste pas les modules (demande de Dany, 2 | docs/historique/etat-et-decisions.md (demande de Dany : l'accueil ne liste pas les modules) ; contrat R contrat.ts:36-38 |
| REGLES-UI.md:22 | R | - **Une seule chose mise en avant à la fois** : ce qui est à faire maintenant (« En premie | src/pages/Aujourdhui.tsx:1 (En premier) |
| REGLES-UI.md:23 | H | - **Seule la carte « En premier » se retourne** (idée de Kora, validée par Melo) : devant  | docs/historique/etat-et-decisions.md (idée de Kora validée par Melo) |
| REGLES-UI.md:25 | R | Ordre de l'accueil : résumé du matin (jusqu'à midi) → phrase qui suit l'heure (compte quan | src/pages/Aujourdhui.tsx:1 (ordre des blocs) |
| REGLES-UI.md:29 | R | Courbe de référence : `cubic-bezier(0.32, 0.72, 0, 1)` (`--douce`). Mouvements nommés, dur | src/styles.css:41 (--douce) |
| REGLES-UI.md:31 | R | \| Nom \| Pour quoi \| Durée \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:33 | R | \| ligne \| une ligne qui glisse \| 350 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:34 | R | \| apparition \| une carte qui arrive \| 300 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:35 | R | \| onglet \| changer de page \| 320 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:36 | R | \| feuille \| feuille du bas \| 420 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:37 | R | \| assistant \| l'assistant qui répond \| 450 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:38 | R | \| widget \| une tuile qui change \| 480 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:39 | R | \| barre \| une barre de progression \| 500 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:40 | R | \| chiffre \| un chiffre qui roule \| 550 ms \| | src/styles.css:55 (--m-* durées) |
| REGLES-UI.md:42 | R | - Les cartes arrivent **en cascade**, 45 ms d'écart (UI UX Pro Max : 30 à 50 ms). | src/styles.css:56 (--m-cascade: 45ms) |
| REGLES-UI.md:43 | E | - **Deux ressorts, pas plus** (`src/lib/ressorts.ts`, réglés comme sur l'iPhone par une ré | E3 · scripts/verifier-ui.mjs « courbe à rebond écrite à la main » ; détail des ressorts R src/lib/ressorts.ts:10 + ressorts.test.ts |
| REGLES-UI.md:44 | J | - **Ce qui s'en va part plus vite qu'il n'est venu** : `--m-sortie` (260 ms) avec `--sorti | CLAUDE.md « ce qui s'en va part plus vite (--m-sortie) » (valeurs R styles.css:61) |
| REGLES-UI.md:45 | E | - **L'appui** : sous le doigt en `--m-presse` (100 ms), relâché en `--ressort`. Trois tail | E4 · scripts/verifier-ui.mjs « appui jamais sous 0,95 » (valeurs R styles.css:63) |
| REGLES-UI.md:46 | J | - **Ce qui bouge passe par `transform`, `translate`, `scale` ou `opacity`** (la goutte des | CLAUDE.md « ce qui bouge : transform/translate/scale/opacity » |
| REGLES-UI.md:47 | J | - **Moins d'animations** (réglage de l'iPhone) : fondu ou rien, et l'action se fait tout d | CLAUDE.md « suivre Réduire les animations » |
| REGLES-UI.md:48 | J | - **La vibration vient sous le doigt**, au toucher, pas à la fin de l'animation. | CLAUDE.md « vibration » (fusionné) |
| REGLES-UI.md:52 | R | \| Geste \| Sens \| Comment \| Durée \| Dans Echo \| | src/lib/gestes.ts:1 + src/styles.css:459-475 (respire, tremble, dessine) |
| REGLES-UI.md:54 | R | \| Elle respire \| C'est fait \| 1 → 1,035 → 0,99 → 1 et un fin trait se trace dessous, pu | src/lib/gestes.ts:1 + src/styles.css:459-475 (respire, tremble, dessine) |
| REGLES-UI.md:55 | R | \| Elle tremble \| C'est raté \| trois petits allers-retours \| 320 ms \| fait (barre d'aj | src/lib/gestes.ts:1 + src/styles.css:459-475 (respire, tremble, dessine) |
| REGLES-UI.md:56 | R | \| Le liseré tourne \| Elle travaille \| un fil fait le tour de la bulle et se referme à l | src/lib/gestes.ts:1 + src/styles.css:459-475 (respire, tremble, dessine) |
| REGLES-UI.md:57 | R | \| Le sceau se dessine \| Tout est fini \| un cercle puis une coche se tracent \| 450 ms \ | src/lib/gestes.ts:1 + src/styles.css:459-475 (respire, tremble, dessine) |
| REGLES-UI.md:59 | R | Un doublon ne tremble pas : « déjà là » n'est pas une erreur. | src/components/BarreAjout.tsx:1 (doublon sans tremblement) |
| REGLES-UI.md:63 | R | Echo **garde** ses gestes : glisser → = plus important, glisser ← = plus tard ; toucher le | src/components/LigneTache.tsx:1 (gestes glisser / rond / appui long) |
| REGLES-UI.md:64 | H | Echo **garde** la barre d'ajout « + » (rangée derrière l'étoile Echo), le résumé du matin  | docs/historique/etat-et-decisions.md (ce qu'Echo garde par rapport à Kora, voulu par Melo) |
| REGLES-UI.md:68 | J | \| État \| Ce qu'on montre \| | CLAUDE.md « États » |
| REGLES-UI.md:70 | J | \| Vide \| un pictogramme au trait, un titre, une phrase qui dit comment commencer. Jamais | CLAUDE.md « États » |
| REGLES-UI.md:71 | J | \| Rien aujourd'hui \| « Rien de prévu, rien ne presse » \| | CLAUDE.md « États » |
| REGLES-UI.md:72 | J | \| Chargement \| la silhouette de la page (squelette), pas une roue \| | CLAUDE.md « États » |
| REGLES-UI.md:73 | J | \| Page qui plante \| écran de secours : « Réessayer » et « Retour à l'accueil » \| | CLAUDE.md « États » |
| REGLES-UI.md:74 | J | \| Enregistrement raté \| un message qui dit quoi faire, et l'élément tremble \| | CLAUDE.md « États » |
| REGLES-UI.md:75 | J | \| Hors ligne \| « Pas de réseau. Tout marche quand même : c'est gardé sur ce téléphone. » | CLAUDE.md « États » |
| REGLES-UI.md:76 | J | \| Données pas assez sûres \| l'élément ne prétend pas savoir, et dit comment l'aider \| | CLAUDE.md « États » |
| REGLES-UI.md:80 | J | - Tutoiement, phrases courtes, mots de tous les jours. | CLAUDE.md « Langue » |
| REGLES-UI.md:81 | J | - Dates en clair : « demain », « jeudi », jamais 2026-11-26. | CLAUDE.md « Langue » |
| REGLES-UI.md:82 | J | - Une action dit ce qu'elle fait : « C'est fait », « À demain », « Plus tard », « Annuler  | CLAUDE.md « un bouton dit ce qu'il fait » (la partie « Pas OK ni Valider » est contredite par le code : « Valider » existe dans Cuisine/Maison, gardée en historique) |
| REGLES-UI.md:83 | J | - Une erreur dit le geste qui débloque, et rassure (« Rien n'est perdu »). | CLAUDE.md « Langue » |
| REGLES-UI.md:84 | J | - Sur son propre téléphone : « Tu as fait… », pas « Melo a fait… ». | CLAUDE.md « Langue » |
| REGLES-UI.md:85 | J | - Les mêmes noms partout (menu, titres, messages, assistant). | CLAUDE.md « Langue » |
| REGLES-UI.md:86 | R | - Pas d'emoji dans l'interface : la joie passe par le geste (le sceau). | scripts/verifier-ui.mjs:20 (pas d'emoji, déjà vérifié) |
| REGLES-UI.md:90 | H | - **Trois niveaux d'autonomie**, choisis par chacun : *Il observe* / *Il propose* (défaut) | docs/historique/etat-et-decisions.md (l'assistant « pour plus tard » : plan, pas une règle de code) |
| REGLES-UI.md:91 | J | Avec la règle de Melo : **toujours demander dès que ça coûte de l'argent**, et ce qui effa | CLAUDE.md « Echo demande toujours ce qui coûte de l'argent ou efface » |
| REGLES-UI.md:92 | H | - **Journal du jour** : tout ce qu'il a fait, chaque ligne avec « Annuler » ; oublié au bo | docs/historique/etat-et-decisions.md (l'assistant « pour plus tard » : plan, pas une règle de code) |
| REGLES-UI.md:93 | H | - **Heures calmes** 22 h – 7 h : ce qui arrive la nuit attend le matin (sauf urgence). | docs/historique/etat-et-decisions.md (l'assistant « pour plus tard » : plan, pas une règle de code) |
| REGLES-UI.md:94 | H | - Il ne répète pas ce qu'une carte montre déjà, ne dérange pas pendant qu'on touche ou écr | docs/historique/etat-et-decisions.md (l'assistant « pour plus tard » : plan, pas une règle de code) |
| REGLES-UI.md:95 | H | - Les cartes qu'il vient de toucher **respirent** l'une après l'autre (110 ms, trois au pl | docs/historique/etat-et-decisions.md (l'assistant « pour plus tard » : plan, pas une règle de code) |
| REGLES-UI.md:96 | H | - Différence avec Kora : Echo **garde le résumé du matin** (voulu par Melo). | docs/historique/etat-et-decisions.md (l'assistant « pour plus tard » : plan, pas une règle de code) |
| REGLES-UI.md:97 | H | - Ce qu'il ne sait pas faire devient une idée notée, pas un échec muet. | docs/historique/etat-et-decisions.md (l'assistant « pour plus tard » : plan, pas une règle de code) |
| REGLES-UI.md:101 | R | - [x] Zone de toucher de 44 points (coche, croix, petits boutons) : mesurée sur chaque écr | scripts/accessibilite.mjs:50-61 (44 px mesurés) |
| REGLES-UI.md:102 | H | - [ ] Les zones ne se marchent pas dessus : à vérifier page par page | docs/historique/etat-et-decisions.md (finitions encore à faire) |
| REGLES-UI.md:103 | R | - [x] Contour bleu au clavier seulement (`:focus-visible`) | src/styles.css:83 (:focus-visible) |
| REGLES-UI.md:104 | H | - [ ] Le même trait pour toutes les icônes (1,5) : appliqué aux nouvelles icônes, les anci | docs/historique/etat-et-decisions.md (finitions encore à faire) |
| REGLES-UI.md:105 | H | - [ ] Arrondis concentriques : jetons posés (4 / 12 / 22 / 28), à appliquer partout | docs/historique/etat-et-decisions.md (finitions encore à faire) |
| REGLES-UI.md:106 | R | - [x] Chiffres tabulaires (heures, compteurs) | src/styles.css:149 (tabular-nums) |
| REGLES-UI.md:107 | R | - [x] Titres de carte équilibrés (`text-wrap: balance`) | src/styles.css:133 (text-wrap: balance) |
| REGLES-UI.md:108 | R | - [x] Pas de mot seul en fin de phrase (`text-wrap: pretty`) | src/finitions.css:70 (text-wrap: pretty) |
| REGLES-UI.md:109 | J | - [x] Chaque « rien ici » est une vraie page vide | CLAUDE.md « États : vide = vraie page » |
| REGLES-UI.md:111 | R | Aussi : rien sous 13 px (sauf une initiale dans une pastille, marquée « exception »), cont | scripts/verifier-ui.mjs:11 (13 px) + scripts/accessibilite.mjs:11 (AA) |
| REGLES-UI.md:115 | J | 1. **Un seul fichier de jetons** : le haut de `src/styles.css`. On n'écrit pas une couleur | CLAUDE.md « préférer les jetons » (contredit dans les faits : 107 couleurs écrites hors jetons dans styles.css, donc pas vérifiable sans liste d'exceptions) |
| REGLES-UI.md:116 | R | 2. **Ce fichier de règles** est relu avant chaque nouveau module. | (consigne de lecture : remplacée par CLAUDE.md, chargé tout seul) |
| REGLES-UI.md:117 | R | 3. **Vérification automatique avant chaque version** : `npm run verifier` (rien sous 13 px | package.json (verifier) + .github/workflows/pages.yml (lancé à la mise en ligne) |
| REGLES-UI.md:118 | R | Puis `npm run accessibilite` (après le build) : axe-core lit 8 écrans dans un iPhone simul | scripts/accessibilite.mjs:11-47 (ECARTEES, 8 écrans) |
| REGLES-UI.md:119 | J | Un mot bleu sur le fond prend `var(--accent-texte)` (contraste AA), jamais `var(--bleu)` : | CLAUDE.md « mot bleu = var(--accent-texte) » (pas vérifiable : var(--bleu) est permis pour les icônes) |
| REGLES-UI.md:120 | R | 4. **Corbeille de 30 jours** (Réglages → Données et app) : ce qu'on efface reste récupérab | src/data/db.ts:52 (corbeille) + src/pages/Reglages.tsx |
| REGLES-UI.md:121 | H | 5. **Le guide** ne se remontre que si l'allure de l'app change vraiment. | docs/historique/etat-et-decisions.md (le guide) |
| REGLES-UI.md:122 | R | 6. **Chaque module** suit `docs/MODULES.md` et ces règles. | (renvoi : remplacé par CLAUDE.md) |
| REGLES-UI.md:126 | H | Outil de travail de Melo, **hors de l'app** : une page du projet Claude qui montre la vrai | docs/historique/etat-et-decisions.md (l'atelier de design, outil de Melo) ; commande R package.json « atelier » |
| REGLES-UI.md:130 | R | - **44 px sous le doigt.** Tout ce qui se touche a une zone d'au moins 44 px. La forme vis | scripts/accessibilite.mjs:50-61 |
| REGLES-UI.md:131 | J | - **Un seul bouton retour.** Une pastille de verre en haut à gauche de la sous-page, avec  | CLAUDE.md « sous-page : .retour + echo-retour » |
| REGLES-UI.md:132 | R | - **Rien ne passe sous la capsule.** Un givre (`.halo-capsule`) efface ce qui défile près  | src/finitions.css:57 (.halo-capsule) |
| REGLES-UI.md:133 | J | - **Le bouton qui enregistre reste sous le pouce** : collé en bas de la feuille, jamais au | CLAUDE.md « ce qui enregistre reste collé en bas » |
| REGLES-UI.md:134 | J | - **Pas de bande grise** pour choisir entre deux ou trois vues : les mots sont posés sur l | CLAUDE.md « pas de bande grise » |
| REGLES-UI.md:135 | R | - **Rien sous 13 px**, y compris dans le raccourci `font:` (vérifié par `npm run verifier` | scripts/verifier-ui.mjs:11-16 |
| REGLES-UI.md:136 | J | - **Vibration** : `vibrer()` vibre sur Android ; sur iPhone elle fait le « tic » d'iOS qua | CLAUDE.md « ne jamais compter sur la vibration » (vibrer R MenuGlissant.tsx:48) |
| REGLES-UI.md:137 | J | - **Ce qui arrive vient du côté où l'on va** (`src/lib/mouvement.ts`). Une sous-page vient | CLAUDE.md « sous-page… data-va, key » (le sens R src/lib/mouvement.ts:1) |
| REGLES-UI.md:138 | J | - **Le retour ramène là où l'on était** : à la même hauteur dans la page d'avant. Ne pas r | CLAUDE.md « ne pas remettre la page en haut au retour » |
| REGLES-UI.md:139 | R | - **Tout répond sous le doigt** : un bouton se tasse un peu (règle commune sans poids : un | src/finitions.css (appui commun) + styles.css:165 |
| REGLES-UI.md:143 | J | - **Le verre là où il sert** : sur ce qui flotte (capsule, barre, feuilles, messages, résu | CLAUDE.md « le verre seulement sur ce qui flotte » |
| REGLES-UI.md:144 | E | - **Écrire `-webkit-backdrop-filter` avant `backdrop-filter`.** Le build (lightningcss) ne | E2 · scripts/verifier-ui.mjs « backdrop-filter sans -webkit-backdrop-filter avant lui » |
| REGLES-UI.md:145 | J | - **Rien ne tourne pour rien** : pas d'animation sans fin sur un écran au repos (un point  | CLAUDE.md « pas d'animation sans fin au repos » (pas vérifiable : les lueurs tournent sans fin mais dorment, styles.css:88) |
| REGLES-UI.md:146 | J | - **`will-change` seulement pendant un geste**, jamais posé d'avance sur chaque ligne d'un | CLAUDE.md « will-change seulement pendant un geste » (pas vérifiable : .scene et .menu l'ont exprès, styles.css:98,121) |
