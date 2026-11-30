-- Le rappel « On prévoit les repas ? » (module Cuisine) : le jour de la semaine choisi sur ce téléphone,
-- 0 = dimanche … 6 = samedi. Vide = pas de rappel. Dimanche par défaut, aussi pour les téléphones déjà inscrits.
alter table public.abonnements add column repas smallint default 0 check (repas between 0 and 6);
