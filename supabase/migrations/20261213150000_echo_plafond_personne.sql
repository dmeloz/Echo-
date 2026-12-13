-- V2 (AS4) : chacun son plafond par jour. Un membre du foyer ne peut pas utiliser à lui seul tout le budget du jour d'Echo :
-- l'autre en garde toujours une part (voir PART_PERSONNE dans supabase/functions/echo/index.ts).
-- Ce qu'Echo a dépensé pour chaque membre, par jour (heure de Zurich), en micro-dollars. Réservé au serveur.
-- qui : « u:<id du compte> », comme dans prive.appels.
create table if not exists prive.depenses_echo_qui (
  jour date not null,
  qui text not null check (qui ~ '^u:[0-9a-f-]{36}$'),
  micro bigint not null default 0,
  primary key (jour, qui)
);
alter table prive.depenses_echo_qui enable row level security;

create or replace function public.depense_echo_de(p_qui text)
returns bigint language sql security definer set search_path = '' as $$
  select coalesce((select d.micro from prive.depenses_echo_qui d
    where d.jour = (now() at time zone 'Europe/Zurich')::date and d.qui = p_qui), 0);
$$;
revoke all on function public.depense_echo_de(text) from public, anon, authenticated;
grant execute on function public.depense_echo_de(text) to service_role;

create or replace function public.noter_depense_echo_de(p_qui text, p_micro bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_micro is null or p_micro <= 0 or p_qui is null or p_qui !~ '^u:[0-9a-f-]{36}$' then return; end if;
  insert into prive.depenses_echo_qui (jour, qui, micro) values ((now() at time zone 'Europe/Zurich')::date, p_qui, p_micro)
  on conflict (jour, qui) do update set micro = prive.depenses_echo_qui.micro + excluded.micro;
  delete from prive.depenses_echo_qui where jour < (now() at time zone 'Europe/Zurich')::date - 40;
end $$;
revoke all on function public.noter_depense_echo_de(text, bigint) from public, anon, authenticated;
grant execute on function public.noter_depense_echo_de(text, bigint) to service_role;
