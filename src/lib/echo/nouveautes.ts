// Les mises à jour d'Echo, pour la page Réglages → Echo : ce qui a changé, dit simplement, la plus récente d'abord.
// À chaque changement d'Echo mis en ligne, ajouter une entrée EN HAUT de la liste (une date, un titre, une à trois phrases).
export interface Nouveaute { jour: string; titre: string; points: string[] }

export const NOUVEAUTES: Nouveaute[] = [
  {
    jour: "2026-12-29", titre: "Un Stock plus simple",
    points: [
      "Cuisine, Stock : Frigo, Congélateur, Placard et Ménage sont tout en haut. Touche-en un pour voir ce qu'il y a dedans.",
      "« À manger vite » tient en une ligne qui ouvre une petite fenêtre ; « Mangé » retire le produit sans l'ajouter aux courses. Ticket et Code-barres sont deux petits boutons.",
      "« Toujours à la maison » est retiré. Un produit marqué « Fini » sort du stock et va aux courses.",
    ],
  },
  {
    jour: "2026-12-29", titre: "Ajouter en une ligne, un accueil plus court, un ticket mieux rangé",
    points: [
      "Ajouter une tâche : tu tapes, Entrée ajoute, et tu peux enchaîner. Toucher ailleurs enregistre aussi ; le « i » ouvre la fiche complète.",
      "Aujourd'hui : une journée sans rien tient en une ligne. Agenda, Cuisine, Maison et Budget forment une pile à glisser, et « Demain » et « Cette semaine » défilent sur une ligne.",
      "Ticket de caisse : tu vérifies la liste, puis Echo demande « Combien ? » pour ce que le ticket ne dit pas, et s'en souvient. Chaque produit garde un seul nom.",
    ],
  },
  {
    jour: "2026-12-29", titre: "Plus de « qui a fait quoi »",
    points: [
      "Quand l'un de vous coche ou ajoute quelque chose, l'app ne dit plus qui l'a fait ni quand : plus de « fait par… », plus de message ni de « Merci » sur l'accueil, plus d'initiale sur les courses.",
      "Maison : plus de barre d'équilibre ni de « Sarah l'a fait » ou « Fait à deux ». Répartir la semaine ne regarde plus que vos horaires.",
    ],
  },
  {
    jour: "2026-12-23", titre: "Comment chaque charge se paie",
    points: [
      "Budget, Charges : touche une charge pour noter si elle se paie par eBill, ordre permanent, QR-facture, TWINT, carte ou prélèvement (LSV).",
      "« Comment chaque charge se paie », en bas des Charges, les range par façon de payer. Les prélèvements LSV passent en premier : les banques les arrêtent le 30 septembre 2028.",
    ],
  },
  {
    jour: "2026-12-23", titre: "Un document devient des rendez-vous",
    points: [
      "Agenda, « Ajouter depuis un document » : une photo, un PDF ou le texte d'un mail. Echo relève les dates, tu vérifies la liste, et rien n'est ajouté avant ton toucher.",
      "Il te montre ce qui est à vérifier, déjà passé ou déjà dans l'Agenda. « Annuler » retire tout d'un coup.",
      "Mes horaires : la fiche peut aussi venir d'un PDF ou d'une photo déjà prise.",
    ],
  },
  {
    jour: "2026-12-22", titre: "Plus lisible, et un Echo plus sobre",
    points: [
      "Le résumé du matin dit ce qu'Echo a fait depuis hier, pour vous deux. Rien ne sonne : ça se lit quand tu l'ouvres.",
      "En haut de la page, ce qui défile s'efface mieux sous l'heure. « Verre plus opaque » enlève maintenant tous les flous, et l'iPhone n'assombrit plus Echo de lui-même.",
      "Echo répond plus simplement, sans compliments, et dit en mots quand il n'est pas sûr.",
    ],
  },
  {
    jour: "2026-12-22", titre: "Plus sûr, et des lectures mieux vérifiées",
    points: [
      "Photo de tes horaires : chaque case est contrôlée, et une case lue de deux façons t'est montrée comme incertaine.",
      "Budget : une QR-facture avec l'ancien format d'adresse affiche un avis, car ta banque peut la refuser.",
      "Les données du foyer ont des verrous de plus, essayés automatiquement avant chaque mise en ligne.",
    ],
  },
  {
    jour: "2026-12-14", titre: "Couleurs, vie à deux et iPad",
    points: [
      "Le turquoise est seulement la couleur de Sarah ; ce qui avance est gris foncé. Partout, un état se dit pareil : « Bientôt », « C'est le moment » ou « Dépassé ». Le Budget n'a plus de rouge : une enveloppe trop dépensée dit « X de plus que prévu ».",
      "Vie à deux : l'Agenda montre l'initiale de chacun et filtre « Moi · Sarah · Nous ». Le détail d'une tâche dit qui l'a ajoutée et qui l'a faite. Maison : une corvée peut se cocher « Fait à deux », et l'équilibre se compare à ce que vous avez convenu (Réglages → Maison).",
      "Le texte suit la taille choisie dans l'iPhone (Réglages → Luminosité et affichage → Taille du texte). En haut, une bande givrée apparaît quand la page descend. Sur iPad en paysage, le menu est une barre à gauche et le détail s'ouvre à droite.",
    ],
  },
  {
    jour: "2026-12-14", titre: "La maison et la vie à deux",
    points: [
      "Le dimanche, l'accueil propose « La semaine à venir » : le travail de chacun, vos moments libres à deux, ce qui coince, les repas et les factures. Un « Merci » répond à ce que l'autre a fait. L'Agenda dit aussi quand vous êtes libres tous les deux.",
      "Cuisine : « Toujours à la maison » suit le café, le lait ou le papier toilette et les remet aux courses quand c'est fini. « Cuisiner » montre une recette une étape à la fois, avec ses minuteurs et les quantités pour le nombre de portions.",
      "Budget : le point du mois se fait à deux, une dépense dit pour qui elle est, et le relevé de la banque (CAMT.053 ou CSV) coche les charges et les factures payées. Maison, quand elle est allumée : les tâches de saison, qui s'occupe de quoi, le carnet des appareils, et un rappel six semaines avant la fin d'un contrat.",
    ],
  },
  {
    jour: "2026-12-14", titre: "Moins de gestes",
    points: [
      "Écris « dentiste jeudi 15 h » : la barre montre ce qu'elle a lu, et un mot touché redevient du texte. « Ce soir » range la chose pour le soir. Dans l'Agenda, une phrase en haut place la chose, et un appui long la porte à un autre jour.",
      "Cuisine : un article coché reste 3 secondes, « Récents » le remet ; un appui long change son rayon ; « Garder ces repas » demande quoi acheter. Budget : un trait sur chaque enveloppe montre où tu devrais en être.",
      "Echo : une ligne dit ce qu'il fait, et l'étoile l'arrête. La date, l'heure ou la somme d'une proposition se touchent pour les changer. Il dit d'où vient ce qu'il sait (« d'après… »), et sa mémoire se met en pause dans Réglages → Echo. En dictée : glisse l'étoile vers le haut pour parler longtemps, vers la gauche pour annuler.",
    ],
  },
  {
    jour: "2026-12-14", titre: "Moins de saisie",
    points: [
      "Une photo suffit : un flyer, une lettre ou une facture depuis l'Agenda et le Budget, et Echo montre chaque chose trouvée, à accepter une par une. Le Budget lit aussi le code QR d'une facture suisse.",
      "Cuisine : une recette s'importe par son lien, un texte ou une photo ; les quantités s'additionnent (500 g et 1 kg) ; la liste suit l'ordre de tes rayons et se copie en texte ; ce qui est déjà au stock n'est pas racheté.",
      "Budget : « Il reste ce mois » en premier, ce qui arrive dans les 30 jours, et chaque charge se partage selon les salaires, à moitié ou autrement.",
    ],
  },
  {
    jour: "2026-12-14", titre: "Proposer plutôt qu'attribuer",
    points: [
      "Une tâche donnée à l'autre lui arrive comme une question, « tu prends ? », sur son accueil et dans son résumé, sans notification. « Pas moi » la rend.",
      "Un horaire corrigé après coup est dit une fois sur l'accueil, avec ce qui tombe pendant le travail.",
      "Réglages → Echo : chaque chose retenue dit de qui elle parle et se corrige ; le journal dit ce qui a été lu sur une photo ou dit à la voix.",
    ],
  },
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
