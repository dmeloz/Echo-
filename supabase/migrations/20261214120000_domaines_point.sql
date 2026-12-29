-- V2, lot 3 : deux nouvelles sortes de lignes synchronisées entre les deux téléphones.
-- domaine : un domaine de la Maison et la personne qui s'en occupe (MA3). budget_point : le « vu » de chacun sur le point du mois (BU5).
alter table public.elements drop constraint elements_genre_check;
alter table public.elements add constraint elements_genre_check
  check (genre in ('tache', 'horaire', 'course', 'habitude', 'repas', 'stock', 'gout', 'ticket', 'journal', 'memoire', 'batch', 'recette', 'corvee', 'corvee_faite', 'reparation', 'appareil', 'contact', 'papier',
    'budget_poste', 'budget_depense', 'budget_categorie', 'budget_solde', 'budget_apayer', 'domaine', 'budget_point'));
