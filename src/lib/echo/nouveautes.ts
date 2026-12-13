// Les mises à jour d'Echo, pour la page Réglages → Echo : ce qui a changé, dit simplement, la plus récente d'abord.
// À chaque changement d'Echo mis en ligne, ajouter une entrée EN HAUT de la liste (une date, un titre, une à trois phrases).
export interface Nouveaute { jour: string; titre: string; points: string[] }

export const NOUVEAUTES: Nouveaute[] = [
  {
    jour: "2026-12-14", titre: "Echo plus sûr et plus lisible",
    points: [
      "Les boutons d'Echo disent ce qu'ils font (« Ajouter les 3 », « Enregistrer 42.50 CHF »). L'argent et ce qui efface se confirment un par un, et ce qu'Echo a deviné est écrit sous sa proposition.",
      "Après chaque action, une ligne dit ce qui a été fait, avec Annuler. Réglages → Echo montre aussi ce qu'Echo a fait seul, et jusqu'à quand on peut l'annuler.",
      "Réglages → Données et app : « Verre plus opaque » rend les cartes blanches, plus faciles à lire.",
    ],
  },
  {
    jour: "2026-12-13", titre: "Echo plus calme",
    points: [
      "Le résumé du matin montre d'abord ta journée, puis le foyer, et se termine par « C'est tout pour aujourd'hui ».",
      "Une dépense, une facture, un oubli ou ce qu'Echo lit sur une photo attendent toujours ton oui, même avec « Petites choses sans demander ».",
      "Si un téléphone ne donne plus de nouvelles depuis 2 jours, Echo le prévient une fois.",
    ],
  },
  {
    jour: "2026-12-13", titre: "Echo plus fiable",
    points: [
      "Les nouvelles versions s'installent seules quand tu quittes Echo, sauf si tu étais en train d'écrire.",
      "Les notifications sont vérifiées à chaque ouverture : si l'iPhone les coupe, l'accueil propose de les rallumer. Réglages → Notifications envoie aussi une notification test.",
      "Réglages → Données et app montre l'état d'Echo (synchro, ce qui n'est pas encore parti, notifications) et exporte le budget en tableur.",
    ],
  },
  {
    jour: "2026-11-30", titre: "Le nouveau départ",
    points: [
      "Echo repart de zéro avec vos vraies données : un court parcours fait relire le foyer, les rappels, l'agenda, le budget et la cuisine.",
      "La Maison est éteinte pour l'instant, ses corvées sont gardées. Elle se rallume dans Réglages → Modules.",
    ],
  },
  {
    jour: "2026-11-28", titre: "Inviter par un lien",
    points: [
      "Dans Réglages → Foyer, « Envoyer le lien » : l'autre le touche et Echo s'ouvre avec le code déjà écrit.",
      "Sur iPhone, le lien explique d'abord comment mettre Echo sur l'écran d'accueil, et le code se copie d'un geste.",
    ],
  },
  {
    jour: "2026-11-27", titre: "Le temps qu'il fait",
    points: [
      "Le résumé du matin et le petit mot d'Echo disent le temps en quelques mots.",
      "À moto, s'il neige ou si la route gèle à l'heure de partir, l'accueil propose les transports. Ça se règle dans Réglages → Agenda → Trajets.",
    ],
  },
  {
    jour: "2026-11-27", titre: "Echo regarde une photo",
    points: [
      "Touche l'appareil photo dans la barre d'Echo et montre-lui un courrier, une facture, le frigo ou une liste écrite à la main.",
      "Il te dit ce qu'il y lit et propose quoi en faire. La photo n'est gardée nulle part.",
    ],
  },
  {
    jour: "2026-11-27", titre: "Annuler une action d'Echo pendant 7 jours",
    points: ["Dans Réglages → Echo, « Ce qu'Echo a fait » : chaque action a son bouton Annuler, sur le téléphone qui l'a demandée."],
  },
  {
    jour: "2026-11-27", titre: "L'heure de départ au travail",
    points: ["Sur l'accueil, le travail du jour affiche « pars à… ». Tes adresses se règlent dans Réglages → Agenda, et restent sur ton téléphone."],
  },
  {
    jour: "2026-11-27", titre: "Echo répond en direct et prend l'initiative",
    points: [
      "Sa réponse s'écrit sous tes yeux.",
      "Il te dit un mot le matin, et te prévient quand l'autre ajoute ou finit quelque chose (un point sur l'étoile). Ça se coupe ici, dans « Echo prend l'initiative ».",
    ],
  },
  {
    jour: "2026-11-27", titre: "Echo connaît la Maison",
    points: ["Il sait noter une corvée faite, une chose à réparer, et ranger un papier (facture, contrat, échéance)."],
  },
  {
    jour: "2026-11-27", titre: "Echo discute, organise et se souvient",
    points: [
      "Tu lui parles comme à quelqu'un : il organise une journée ou une semaine, ajoute aux courses, et te demande avant de changer quoi que ce soit.",
      "Il garde en mémoire ce que tu lui dis de retenir, et tes discussions restent à relire.",
    ],
  },
  {
    jour: "2026-11-26", titre: "Echo comprend tes phrases",
    points: ["Une phrase écrite ou dictée devient une tâche ou un rendez-vous, avec le jour, l'heure et la personne."],
  },
];
