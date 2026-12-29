# Bilan (Phase 4)

## Phase 3 arrêtée : une capacité manque

L'essai par ablation a été pré-enregistré et commité (`audit/preregistration.md`) avant tout lancement. Il s'est arrêté au pilote, comme le pré-enregistrement le prévoit :

- **Fuites invérifiables.** Les sous-agents lancés par l'outil Agent ne laissent aucune transcription lisible dans ce conteneur (aucun fichier `.jsonl` de sous-agent sous `~/.claude/projects` après les deux premiers lancements). Impossible donc de relever les fichiers lus par chaque lancement.
- **Pas d'autre moyen ici.** `claude -p` en mode sans interface (qui écrirait un journal complet par lancement) échoue dans ce conteneur (`terminal_reason: api_error`, pas d'accès à l'API pour une session enfant).
- Le juge d'un autre modèle était disponible, mais noter des lancements sans contrôle des fuites serait simuler un résultat. Rien n'a été noté.

Deux lancements pilotes ont eu lieu (T2, conditions tirées au hasard) ; ils ne sont **pas** comptés : 111 k et 123 k jetons, 20 et 21 appels d'outils, 2 min 49 et 2 min 37. Les deux ont fini, tests au vert d'après leur propre compte rendu (non vérifié par le juge).

**Pour finir la Phase 3**, il faut un environnement où chaque répétition est une session Claude Code à part avec sa transcription lisible (par exemple `claude -p --output-format stream-json` dans des conteneurs séparés, ou 30 sessions web lancées sur la branche avec les dossiers de `/tmp/abl` reconstruits par `audit/preregistration.md`). Tout le reste est prêt : énoncés (`audit/tache-T1.md`, `audit/tache-T2.md`), consigne (`audit/prompt-agent.txt`), grille, règle d'élagage.

## Reprise du 11/12 au soir (« Continue ») : arrêtée à nouveau, pour contamination

Avec l'amendement 2, 5 lancements ont tourné un par un avec le journal des fichiers ouverts (T2-B, T2-C, T1-A, T2-C, T1-A). Le journal ne montre **aucune** ouverture hors du dossier de chaque lancement. Mais le 5e agent a écrit : « Le dépôt n'a pas de CLAUDE.md. J'ai suivi les règles du CLAUDE.md d'Echo qui m'a été donné dans le contexte. »

Vérifié par un agent témoin : **chaque sous-agent reçoit d'office le `CLAUDE.md` élagué que la session principale a chargé** (`/home/user/echo-/CLAUDE.md`, version complète de `pruned`). Ce texte reste en mémoire de la session même après que le fichier a disparu du disque (dépôt remis sur `baseline-docs`). Les conditions A et C ont donc reçu le texte B, et B a reçu la version non expurgée (qui nomme `--m-sortie`, un indice pour T1). Aucun journal de fichiers ne peut voir cette fuite.

Les 5 lancements sont **exclus**. Rien n'est noté. Coût : environ 650 000 jetons (5 × 113 k à 160 k).

**Ce qui marcherait** : une session neuve dont le dossier de travail n'a jamais contenu de `CLAUDE.md` (la branche `main` du dépôt n'en a pas), qui construit les dossiers de lancement depuis les objets git (`git archive`) sans jamais extraire `pruned`, puis lance les agents un par un avec `audit/guet.py`. Les énoncés, la consigne et la grille sont prêts dans `audit/`.

## Règle d'élagage

Non appliquée : pas de données. L'état `pruned` (Phase 2) reste celui de la branche ; il découle de l'inventaire (R cités, E remplacés par des contrôles), pas de l'essai.

## Avant / après (Phase 2)

| | Avant (`baseline-docs`) | Après (`pruned`) |
| --- | --- | --- |
| Texte pour agents | `docs/MODULES.md` 46 050 o + `docs/REGLES-UI.md` 13 811 o + `README.md` 1 832 o = **61 693 o (≈ 15 000 jetons)**, lus à la demande | `CLAUDE.md` 3 122 o + `README.md` 1 893 o = **5 015 o (≈ 1 250 jetons)**, CLAUDE.md chargé à chaque session |
| Texte pour humains | (mêlé au reste) | `docs/historique/etat-et-decisions.md` 7 579 o (32 lignes reprises mot pour mot) |
| Contrôles | `npm run verifier` : 13 px, emoji | + E1 modules qui s'importent, E2 ordre `-webkit-backdrop-filter`, E3 courbes à rebond, E4 appui ≥ 0,95 ; `genres.regles.test.ts` : E5 préfixe des tables, E6 pas de `fusion` au Budget |
| Fichiers supprimés | | `docs/MODULES.md`, `docs/REGLES-UI.md` |

Le texte pour agents passe de ≈ 15 000 à ≈ 1 250 jetons (−92 %). Il est maintenant chargé d'office ; avant, il fallait penser à l'ouvrir.

## Ce que l'audit a trouvé en passant

- **Les nouveaux contrôles auraient vu le problème corrigé par la PR #93.** Sur le code d'avant cette PR, `npm run verifier` relève 6 courbes à rebond écrites à la main et 13 appuis sous 0,95. La règle était écrite, mais rien ne la vérifiait.
- **Règle contredite par le code** : « Pas OK ni Valider » (REGLES-UI.md:82), alors que « Valider » est à l'écran dans Cuisine et Maison.
- **Règle 1 des modules déjà enfreinte** : 3 liens d'import entre modules (planning↔horaires, maison→budget). Ils sont listés comme exceptions dans le contrôle E1, qui refuse tout nouveau lien.
- **Textes périmés** : README et le tableau d'état de MODULES.md disaient « pas encore construit » pour des modules en ligne.
- **Hors dépôt, plus gros que tout le reste** : la mémoire du projet (`MEMORY.md` ≈ 18 Ko, chargée dans chaque fil). Ce skill ne la touche pas. Beaucoup de ses lignes sont du même genre (R ou H) : un même tri la réduirait fortement.
