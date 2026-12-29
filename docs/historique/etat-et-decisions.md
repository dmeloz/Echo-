# État et décisions (historique, pour les humains)

Lignes reprises mot pour mot de `docs/MODULES.md` et `docs/REGLES-UI.md` (tag `baseline-docs`) lors de l'audit du 11/12/2026 :
le pourquoi des choix et l'état daté des modules. Ce n'est pas une consigne pour l'agent : les règles sont dans `CLAUDE.md`, le reste est dans le code.

## Depuis docs/MODULES.md

<!-- docs/MODULES.md:34 -->
| Module | État |

<!-- docs/MODULES.md:36 -->
| Agenda (id planning) | construit : aujourd'hui et les six jours suivants, vue Jour et vue Semaine, idée pour alléger le jour le plus chargé. Il lit les tâches de la base (pas de table à lui). |

<!-- docs/MODULES.md:37 -->
| Cuisine | lots 1 (courses) et 2 (semaine proposée par Echo) construits, plus la photo du ticket de caisse : voir « Cuisine » plus bas. Batch du dimanche, stock décompté et livre de recettes construits (2026-11-27). |

<!-- docs/MODULES.md:38 -->
| Budget | lot 1 construit (2026-11-27) : voir « Budget » plus bas. Entre nous, liens Cuisine et Agenda, Echo : lots suivants. |

<!-- docs/MODULES.md:39 -->
| Maison | corvées, entretien et papiers construits : voir « Maison » plus bas. |

<!-- docs/MODULES.md:62 -->
La fiche sépare matin et après-midi : l'app garde un seul code pour la journée (choix de Melo).

<!-- docs/MODULES.md:170 -->
Plan et maquette : voir le fil « Construire le module Maison ». Trois parties prévues (Corvées, Entretien, Papiers) ; seules les corvées sont construites, donc seules à l'écran.

<!-- docs/MODULES.md:174 -->
- **Qui** (choix de Dany, 2026-11-27) : « Libre » par défaut, celui qui la fait la coche et l'app retient qui (`par`, et une ligne dans `maison_faits`) ; ou donnée à une personne. `pour()` rend la personne ou `null`, `pourMoi()` = libre ou à moi. Les anciennes valeurs « tour » et « echo » se lisent comme libres. La page montre « À faire » (libres et miennes) et « Pour l'autre ».

<!-- docs/MODULES.md:175 -->
- **L'équilibre** : chaque corvée faite laisse une ligne dans `maison_faits` (qui, quand, minutes selon la taille : 5, 15 ou 40), gardée 60 jours. La barre montre la part de chacun sur 4 semaines. Pas de points ni de classement (choix du plan). Réglage « Montrer l'équilibre » dans Réglages → Maison.

<!-- docs/MODULES.md:210 -->
- **Photos des papiers** (`photosPapiers.ts`) : gardées sur le téléphone (table `photos`, clé `papier:<id>`) et sur le serveur du foyer, seau privé `papiers`, dossier `<id du foyer>/` (choix de Dany : sur le serveur, à sécuriser ou migrer plus tard). Seuls les membres du foyer y ont accès (règles dans la migration). Le papier ne porte que les noms des photos.

<!-- docs/MODULES.md:228 -->
Demande de Dany après l'essai de Sarah : tout ce qui se modifie se touche, sans Echo, et une modification à un endroit change tous les chiffres.

<!-- docs/MODULES.md:240 -->
- À faire au lot B (choix de Dany) : à la fin du mois, laisser choisir si le reste d'une enveloppe va à l'épargne ou au mois suivant.

<!-- docs/MODULES.md:245 -->
- **Fin du mois** (`finsAChoisir`, `choisirFin`, champ `fins` du poste porteur : la charge de l'enveloppe, ou `part-plaisir` pour le Plaisir) : sur Mois, tant que ce n'est pas choisi, le reste (ou le dépassement) de chaque enveloppe du mois fini va « à l'épargne » ou « au mois suivant ». Choix de Dany : vous choisissez à chaque fois. Un report change seulement le budget de l'enveloppe du mois suivant (`reportVers`), jamais le bilan ; un choix « épargne » passe dans le solde estimé le jour du choix.

<!-- docs/MODULES.md:266 -->
- Le mois garde le nom du mois où il finit (décision de Dany) : la période du salaire de décembre est « Janvier », et Janvier ouvre l'année du budget. Le titre affiche l'année pour Janvier (« Janvier 2027 »).

<!-- docs/MODULES.md:272 -->
- **Une seule forme pour les montants** : `chf` écrit le montant exact (centimes seulement s'il y en a) avec une espace insécable normale pour les milliers (l'espace fine se voyait à peine : « 3300 ») ; `chfRond` donne les francs ronds. Les grands chiffres (`Chf grand`) sont en francs ronds, sauf Entre nous (`exact` : c'est ce qu'on vire). Le détail garde les centimes.

<!-- docs/MODULES.md:276 -->
- **Le bon type** : chaque barre d'enveloppe est une barre de progression (dépensé sur budget) ; « le reste du commun » et « les charges par compte » sont des barres à 100 % en deux parts ; la mosaïque des charges est une carte proportionnelle (la taille suit le poids). Pas de camembert (deux parts se lisent mieux en barre), pas de bibliothèque : du CSS.

## Depuis docs/REGLES-UI.md

<!-- docs/REGLES-UI.md:3 -->
Reprises du document « Les axes UI/UX de Kora », sans ses couleurs : Echo garde son thème clair **Givre lagon**.

<!-- docs/REGLES-UI.md:20 -->
Pas de système de cartes à la Kora. L'accueil ne liste pas les modules (demande de Dany, 2026-11-29) : ils s'ouvrent par le menu glissant ; un module y pose sa **carte vivante** (`Carte` : ce qui compte maintenant, un geste sur place, l'urgente passe devant) ou, à défaut, une ligne calme pour la journée (`Journee`). Deux règles :

<!-- docs/REGLES-UI.md:23 -->
- **Seule la carte « En premier » se retourne** (idée de Kora, validée par Melo) : devant la tâche, au dos ses étapes, sa note et les gestes rapides « À demain », « Pour l'autre », « Modifier ».

<!-- docs/REGLES-UI.md:64 -->
Echo **garde** la barre d'ajout « + » (rangée derrière l'étoile Echo), le résumé du matin (voulu par Melo), et la capsule menu + Echo en bas **à droite**. Les interrupteurs sont « liquides » (la couleur se verse) ; la loupe de l'en-tête cherche dans les tâches (titre, note, étapes).

<!-- docs/REGLES-UI.md:90 -->
- **Trois niveaux d'autonomie**, choisis par chacun : *Il observe* / *Il propose* (défaut) / *Il agit, puis te dit*.

<!-- docs/REGLES-UI.md:92 -->
- **Journal du jour** : tout ce qu'il a fait, chaque ligne avec « Annuler » ; oublié au bout de 7 jours.

<!-- docs/REGLES-UI.md:93 -->
- **Heures calmes** 22 h – 7 h : ce qui arrive la nuit attend le matin (sauf urgence).

<!-- docs/REGLES-UI.md:94 -->
- Il ne répète pas ce qu'une carte montre déjà, ne dérange pas pendant qu'on touche ou écrit.

<!-- docs/REGLES-UI.md:95 -->
- Les cartes qu'il vient de toucher **respirent** l'une après l'autre (110 ms, trois au plus).

<!-- docs/REGLES-UI.md:96 -->
- Différence avec Kora : Echo **garde le résumé du matin** (voulu par Melo).

<!-- docs/REGLES-UI.md:97 -->
- Ce qu'il ne sait pas faire devient une idée notée, pas un échec muet.

<!-- docs/REGLES-UI.md:102 -->
- [ ] Les zones ne se marchent pas dessus : à vérifier page par page

<!-- docs/REGLES-UI.md:104 -->
- [ ] Le même trait pour toutes les icônes (1,5) : appliqué aux nouvelles icônes, les anciennes à reprendre

<!-- docs/REGLES-UI.md:105 -->
- [ ] Arrondis concentriques : jetons posés (4 / 12 / 22 / 28), à appliquer partout

<!-- docs/REGLES-UI.md:121 -->
5. **Le guide** ne se remontre que si l'allure de l'app change vraiment.

<!-- docs/REGLES-UI.md:126 -->
Outil de travail de Melo, **hors de l'app** : une page du projet Claude qui montre la vraie app dans un cadre et permet de régler couleurs, tailles et espaces sans code. `npm run atelier` construit `dist-atelier/` (l'app en `app.html`, la page en `page.html`) ; Claude publie ce dossier. « Envoyer à Claude » range le design dans la base de la page (`atelier/design`) ; Claude le relit et l'écrit dans `src/styles.css`. À republier quand l'app change.
