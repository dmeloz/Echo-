-- Les verrous de la base : un inconnu, un compte sans foyer et un autre foyer ne voient et ne touchent rien.
-- Chaque faute arrête l'essai avec sa raison. Lancé par scripts/verrous.mjs après toutes les migrations.

/* ---------- Ce qui vaut pour toute table, présente ou à venir ---------- */
do $$
declare t record; f record;
begin
  for t in select c.oid, n.nspname || '.' || c.relname as nom, n.nspname as schema, c.relrowsecurity as rls
           from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p') and n.nspname in ('public', 'prive') loop
    if not t.rls then raise exception 'La table % n''a pas de verrou (enable row level security)', t.nom; end if;
    if has_table_privilege('anon', t.oid, 'select, insert, update, delete, truncate') then raise exception 'La table % a des droits sans compte (anon)', t.nom; end if;
    if has_table_privilege('authenticated', t.oid, 'truncate') then raise exception 'La table % peut être vidée par un compte (truncate)', t.nom; end if;
    if t.schema = 'prive' and has_table_privilege('authenticated', t.oid, 'select, insert, update, delete') then raise exception 'La table % est réservée au serveur', t.nom; end if;
  end loop;
  -- Une vue lit avec les droits de qui l'a créée : elle passerait par-dessus les verrous.
  for t in select n.nspname || '.' || c.relname as nom from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where c.relkind in ('v', 'm') and n.nspname = 'public' and not coalesce(c.reloptions @> array['security_invoker=true'], false) loop
    raise exception 'La vue % passe par-dessus les verrous (security_invoker manque)', t.nom;
  end loop;
  for t in select schemaname || '.' || tablename as nom, policyname from pg_policies
           where schemaname in ('public', 'storage') and (trim(both '() ' from coalesce(qual, '')) = 'true' or trim(both '() ' from coalesce(with_check, '')) = 'true' or roles && array['anon', 'public']::name[]) loop
    raise exception 'La règle « % » de % laisse passer tout le monde', t.policyname, t.nom;
  end loop;
  -- Les fonctions qui passent par-dessus les verrous : aucune sans compte, et avec un compte seulement celles-ci.
  for f in select p.oid, n.nspname || '.' || p.proname as nom, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.prosecdef and n.nspname in ('public', 'prive') loop
    if not coalesce(array_to_string(f.proconfig, ',') like '%search_path=%', false) then raise exception 'La fonction % n''a pas de search_path fixé', f.nom; end if;
    if split_part(f.nom, '.', 1) = 'public' and has_function_privilege('anon', f.oid, 'execute') then raise exception 'La fonction % s''appelle sans compte', f.nom; end if;
    if has_function_privilege('authenticated', f.oid, 'execute') and f.nom not in
      ('public.creer_foyer', 'public.creer_invitation', 'public.rejoindre_foyer', 'public.icloud_place', 'public.cle_rappels', 'public.reprendre_abonnement', 'prive.mon_foyer')
      then raise exception 'La fonction % s''appelle avec n''importe quel compte : la réserver au serveur, ou l''ajouter ici après l''avoir relue', f.nom; end if;
  end loop;
end $$;

/* ---------- Deux foyers et un compte sans foyer ---------- */
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c');
insert into public.foyers (id) values ('10000000-0000-0000-0000-00000000000a'), ('10000000-0000-0000-0000-00000000000b');
insert into public.membres (foyer_id, user_id, prenom, place) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Alix', 'moi'), ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Bo', 'moi');
insert into public.elements (foyer_id, genre, cle, data) values ('10000000-0000-0000-0000-00000000000a', 'tache', 'secret', '{"titre":"Secret"}');
insert into public.abonnements (user_id, endpoint, p256dh, auth) values ('00000000-0000-0000-0000-00000000000a', 'https://exemple.ch/a', 'x', 'x');
insert into storage.objects (bucket_id, name) values ('papiers', '10000000-0000-0000-0000-00000000000a/bail.jpg');

-- Combien de lignes cette demande lit ou touche ; -1 si elle est refusée.
create function pg_temp.essai(demande text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute demande; get diagnostics n = row_count; return n;
exception when insufficient_privilege then return -1;
end $$;
create function pg_temp.rien(qui text, demande text) returns void language plpgsql as $$
declare n bigint := pg_temp.essai(demande);
begin if n > 0 then raise exception '% a pu faire : % (% ligne)', qui, demande, n; end if; end $$;
create function pg_temp.fait(qui text, demande text) returns void language plpgsql as $$
declare n bigint := pg_temp.essai(demande);
begin if n <> 1 then raise exception '% aurait dû pouvoir faire : % (reçu %)', qui, demande, n; end if; end $$;

create temp table demandes (d text);
insert into demandes values
  ('select * from public.foyers where id::text like ''%0a'''), ('select * from public.membres where prenom = ''Alix'''),
  ('select * from public.elements where cle = ''secret'''), ('select * from public.abonnements'), ('select * from public.invitations'), ('select * from public.rappels_envoyes'),
  ('select * from storage.objects'), ('select * from prive.copies'), ('select * from prive.lectures'), ('select public.prendre_lecture(''code'', ''x'')'), ('select public.garder_lecture(''code'', ''x'', null)'), ('select * from vault.decrypted_secrets'),
  ('insert into public.elements (foyer_id, genre, cle) values (''10000000-0000-0000-0000-00000000000a'', ''tache'', ''intrus'')'),
  ('update public.elements set data = null where cle = ''secret'''), ('delete from public.elements'),
  ('insert into public.membres (foyer_id, user_id, prenom, place) values (''10000000-0000-0000-0000-00000000000a'', ''00000000-0000-0000-0000-00000000000c'', ''Intrus'', ''elle'')'),
  ('update public.membres set prenom = ''Intrus'''), ('delete from public.membres'), ('delete from public.foyers'),
  ('insert into public.abonnements (user_id, endpoint, p256dh, auth) values (''00000000-0000-0000-0000-00000000000a'', ''https://exemple.ch/i'', ''x'', ''x'')'),
  ('insert into storage.objects (bucket_id, name) values (''papiers'', ''10000000-0000-0000-0000-00000000000a/intrus.jpg'')'), ('delete from storage.objects');
grant select on demandes to anon, authenticated;

set role anon;
select pg_temp.rien('Un inconnu', d) from demandes;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select pg_temp.rien('Un compte sans foyer', d) from demandes;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.rien('L''autre foyer', d) from demandes;
-- Pousser une de ses lignes chez l'autre foyer.
select pg_temp.fait('Bo', 'insert into public.elements (foyer_id, genre, cle) values (''10000000-0000-0000-0000-00000000000b'', ''tache'', ''a-moi'')');
select pg_temp.rien('L''autre foyer', 'update public.elements set foyer_id = ''10000000-0000-0000-0000-00000000000a'' where cle = ''a-moi''');

-- Et le membre du foyer, lui, y arrive toujours.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.fait('Alix', d) from (values ('select * from public.foyers'), ('select * from public.membres'), ('select * from public.elements'), ('select * from public.abonnements'), ('select * from storage.objects'),
  ('update public.elements set data = ''{}'' where cle = ''secret'''), ('update public.abonnements set maj = now()'),
  ('insert into storage.objects (bucket_id, name) values (''papiers'', ''10000000-0000-0000-0000-00000000000a/facture.jpg'')')) v(d);
reset role;

-- Une table créée demain, sans y penser, naît fermée.
create table public.demain (id int);
do $$ begin
  if has_table_privilege('anon', 'public.demain', 'select') or has_table_privilege('authenticated', 'public.demain', 'select') then raise exception 'Une nouvelle table naît ouverte'; end if;
end $$;
