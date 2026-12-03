-- Le rappel « On prévoit les repas ? » (module Cuisine) : le jour de la semaine choisi sur ce téléphone,
-- 0 = dimanche … 6 = samedi. Vide = pas de rappel. Vide au départ : chaque téléphone pose son jour lui-même
-- (dimanche par défaut) à son prochain lancement, seulement si Cuisine y est allumée.
alter table public.abonnements add column repas smallint check (repas between 0 and 6);
