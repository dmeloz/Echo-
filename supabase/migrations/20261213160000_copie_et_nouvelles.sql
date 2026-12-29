-- V2 (TE4) : une copie de chaque foyer chaque semaine, et la date des dernières nouvelles de chaque téléphone.

-- 1. La copie de la semaine : tout ce que le foyer a écrit (table « elements », lignes effacées comprises) et ses membres,
--    en JSON, gardée 8 semaines. Réservée au serveur (aucune règle d'accès : seul le rôle du serveur la lit).
--    Elle protège d'une erreur qui effacerait ou abîmerait des lignes ; les photos restent dans leur stockage.
create table if not exists prive.copies (
  semaine date not null,
  foyer_id uuid not null,
  quand timestamptz not null default now(),
  contenu jsonb not null,
  primary key (semaine, foyer_id)
);
alter table prive.copies enable row level security;

create or replace function prive.faire_copie()
returns void language plpgsql security definer set search_path = '' as $$
declare
  aujourdhui date := (now() at time zone 'Europe/Zurich')::date;
begin
  insert into prive.copies (semaine, foyer_id, contenu)
  select date_trunc('week', aujourdhui)::date, f.id, jsonb_build_object(
    'membres', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'prenom', m.prenom, 'place', m.place)), '[]'::jsonb)
                from public.membres m where m.foyer_id = f.id),
    'elements', (select coalesce(jsonb_agg(jsonb_build_object('genre', e.genre, 'cle', e.cle, 'data', e.data, 'supprime', e.supprime, 'par', e.par, 'maj', e.maj)), '[]'::jsonb)
                 from public.elements e where e.foyer_id = f.id))
  from public.foyers f
  on conflict (semaine, foyer_id) do update set contenu = excluded.contenu, quand = now();
  delete from prive.copies where semaine < aujourdhui - 56;
end $$;
revoke all on function prive.faire_copie() from public, anon, authenticated;

-- Chaque dimanche à 3 h (heure UTC), quand personne n'écrit.
select cron.schedule('echo-copie', '0 3 * * 0', 'select prive.faire_copie()');

-- 2. Les dernières nouvelles d'un téléphone : la dernière synchro réussie, notée par l'app (au plus une fois par heure).
--    Le serveur des rappels prévient ce téléphone une fois quand il n'a plus donné de nouvelles depuis 48 h.
--    La règle d'accès « mes abonnements » laisse chacun écrire seulement sur ses propres lignes.
alter table public.abonnements add column if not exists vu timestamptz;
