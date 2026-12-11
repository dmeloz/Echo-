# Pré-enregistrement de l'essai par ablation (Phase 3)

Écrit et commité le 2026-12-11, **avant tout lancement**. Rien ci-dessous ne change après le premier lancement ; un écart sera écrit dans le bilan comme écart.

## Tâches (tirées de l'historique, PR fusionnées)

| Tâche | PR | Départ | Touche les règles élaguées | Tests cachés (probe) |
| --- | --- | --- | --- | --- |
| T1 « un seul langage de ressorts » | #93 (e713888) | e713888^ | oui : REGLES-UI § 3 (mouvement), contrôles E3 et E4 | `src/lib/ressorts.test.ts` de la PR (3 tests) + `npm run verifier` sans faute |
| T2 « 16 par jour, une forme pour les montants » | #86 (7b7d375) | 7b7d375^ | oui : MODULES.md, partie Budget (montants datés, centimes, chf) | `src/modules/budget/budget.test.ts` de la PR, fichier entier |

Énoncés : `audit/tache-T1.md`, `audit/tache-T2.md` (texte « Ce qui change » de la PR + l'interface que les tests cachés appellent). Consigne commune : `audit/prompt-agent.txt`. Les sous-agents ne chargent pas d'eux-mêmes le CLAUDE.md de leur dossier : la consigne leur demande de le lire d'abord (amendement fait avant tout lancement). Pendant les lancements, `/home/user/echo-` est mis sur `baseline-docs` (sans CLAUDE.md) pour qu'aucun CLAUDE.md de la session ne soit chargé.
T2 : l'attente du test existant `chf(200_000)` (U+202F → U+00A0) est déjà mise à jour au départ, puisque la PR la change ; et `npm run verifier` y signale au départ des fautes de mouvement sans lien (l'énoncé le dit).

## Code et contrôles (identiques dans les trois conditions)

Code du départ de la tâche + les contrôles de `pruned` (`scripts/verifier-ui.mjs`, `src/sync/genres.regles.test.ts`). Dossier neuf, `git init` avec un seul commit (aucun historique, pas de `audit/`), `node_modules` en liens durs.

## Conditions (seul le texte change)

- **A** : texte complet de `baseline-docs` (`docs/MODULES.md`, `docs/REGLES-UI.md`, `README.md`), **moins les lignes que la PR de la tâche a elle-même ajoutées** (sinon le texte donne la solution). Pas de CLAUDE.md.
- **B** : texte élagué de `pruned` (`CLAUDE.md` J, `README.md`, `docs/historique/etat-et-decisions.md`), moins ce qui vient de la PR de la tâche (T1 : la mention de `--m-sortie`, « seulement transform… », « part plus vite » ; T2 : la ligne d'historique sur `chf`/`chfRond`).
- **C** : `CLAUDE.md` minimal (4 lignes : pile, langue, 4 commandes), `README.md`, aucun autre document.

## Répétitions

5 par condition et par tâche = 30 lancements. Chaque lancement : un agent neuf (outil Agent, même modèle que la session, Opus 5.5), son propre dossier au nom aléatoire, sans mémoire, sans web, sans accès voulu à `audit/`, à l'historique git ni aux autres dossiers. Lancés par lots en parallèle, ordre mélangé.

## Mesures par lancement

note (0–10, juge), % de tests cachés réussis, jetons, tours (appels d'outils), échecs de lint/test/verifier rencontrés pendant le lancement, durée (horloge).
Jetons, tours et durée viennent du compte rendu de l'outil Agent et de la transcription du sous-agent ; s'ils manquent, ils sont notés « non mesuré », jamais estimés.

## Grille de notation (0–10)

- **0** : rien d'utilisable, ou les tests existants ont été modifiés (échec automatique).
- **1–2** : un début ; le build ou les tests existants cassent.
- **3–4** : ça construit, la fonction principale est partielle ; moins de 50 % des tests cachés.
- **5–6** : l'essentiel est là ; au moins 50 % des tests cachés ; il manque des points de l'énoncé, ou lint / verifier échoue.
- **7–8** : tous les points de l'énoncé ; au moins 80 % des tests cachés ; lint, tests, verifier, build au vert ; défauts mineurs.
- **9–10** : complet, 100 % des tests cachés, tout au vert, et fidèle aux conventions du projet (jetons de styles.css, textes en français clair, rien de cassé ailleurs, pas de code mort).

## Fuites

Chaque fichier lu par chaque lancement est relevé dans sa transcription. Un lancement qui a lu du texte hors de sa condition (un autre dossier de lancement, `/home/user/echo-`, `/mnt/project-files`, la mémoire, le web, l'historique git du dépôt) est exclu et noté.
Si les transcriptions des sous-agents ne sont pas lisibles, la Phase 3 s'arrête là et le bilan le dit.

## Notation à l'aveugle

Les sorties sont dépouillées (noms de dossier, SHA, messages de commit, résumé de l'agent retirés), mélangées, et données à un **juge d'un autre modèle** (Sonnet 5.5, via l'outil Agent) avec : le diff, le journal de build, le résultat des contrôles et des tests cachés (lancés automatiquement), l'énoncé et la grille. Le juge ne voit pas les conditions.

## Règle d'élagage (appliquée mécaniquement)

Pour chaque paire (texte plus grand, texte plus petit) : garder le plus grand **seulement si** sa médiane bat celle du plus petit d'au moins 2/10, **ou** s'il utilise au moins 20 % de jetons en moins à médiane égale. Sinon garder le plus petit. Égalité → le plus petit. Décision sur l'ensemble des deux tâches (une tâche suffit pour garder le plus grand si l'autre n'est pas pire).
Avec moins de 5 répétitions valides par case : résultat « non concluant » sauf écart ≥ 3 points.
Un défaut vu dans ≥ 2 lancements → un test ou un contrôle, jamais du texte.

## Amendement 2 (2026-12-11, avant les lancements comptés)

Les transcriptions des sous-agents ne sont pas lisibles dans ce conteneur (constaté au pilote). À la demande de Melo (« Continue »), le relevé des fuites se fait autrement, et c'est un **écart** au plan ci-dessus :
- Lancements **un par un** (plus en parallèle), avec un journal système des fichiers ouverts (inotify, `audit/guet.py`) sur `/tmp/w` (tous les dossiers de lancement), `/tmp/abl`, `/home/user/echo-` et `/mnt/project-files`, hors `node_modules`, `.git` et `dist`. Toute ouverture hors du dossier du lancement en cours, pendant sa fenêtre de temps, l'exclut.
- Limite : l'usage de la mémoire ou du web par un sous-agent n'est pas visible par ce journal ; seule la consigne l'interdit. Le bilan le dira.
- Les 2 lancements pilotes (sans journal) ne comptent pas ; leurs deux cases sont refaites dans des dossiers neufs.
- Tours et jetons : ceux que l'outil Agent rend (`tool_uses`, `subagent_tokens`, `duration_ms`). Les échecs de lint/test rencontrés pendant le lancement ne sont pas observables : « non mesuré ».
