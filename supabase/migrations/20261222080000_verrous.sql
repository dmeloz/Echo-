-- Lot « Sûreté » (NV1) : trois verrous de plus. Aucune donnée n'était lisible ; ceci évite qu'un oubli futur en ouvre une.
-- 1. La seule table sans RLS (déjà hors de portée de l'app, faute de droits).
alter table prive.icloud_foyers enable row level security;

-- 2. Sans compte, aucun droit sur les abonnements (la règle d'accès ne laissait déjà rien voir), et personne ne vide une table d'un coup :
--    « truncate » ne passe pas par les règles d'accès.
revoke all on public.abonnements from anon;
revoke truncate, references, trigger on public.foyers, public.membres, public.elements, public.abonnements from authenticated;

-- 3. Supabase ouvre d'office chaque nouvelle table à tout le monde. Désormais une nouvelle table naît fermée :
--    la migration qui la crée doit écrire elle-même ses « grant » et ses règles d'accès.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
