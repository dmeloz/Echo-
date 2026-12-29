-- Le point du soir : l'heure de la notification du soir pour chaque téléphone (null = pas de notification du soir).
-- Les abonnements déjà là prennent 20 h 30, l'heure choisie par Dany.
alter table public.abonnements add column if not exists soir text default '20:30';
