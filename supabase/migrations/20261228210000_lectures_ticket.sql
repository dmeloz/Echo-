-- La lecture d'un ticket de caisse continue quand le téléphone quitte Echo : le serveur garde le résultat une heure,
-- et le téléphone vient le reprendre avec la clé qu'il a tirée au sort. La photo, elle, n'est jamais gardée.
create table if not exists prive.lectures (
  qui text not null,                      -- comme dans prive.appels : « u:<compte> » ou « code »
  cle text not null,                      -- tirée au sort par le téléphone, connue de lui seul
  resultat jsonb,                         -- vide tant que la lecture tourne ; ensuite { statut, corps }
  quand timestamptz not null default now(),
  primary key (qui, cle)
);
alter table prive.lectures enable row level security;
revoke all on prive.lectures from public, anon, authenticated;

-- Note une lecture qui commence (p_resultat vide) ou qui finit. Réservée au serveur.
create or replace function public.garder_lecture(p_qui text, p_cle text, p_resultat jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into prive.lectures (qui, cle, resultat) values (p_qui, p_cle, p_resultat)
    on conflict (qui, cle) do update set resultat = excluded.resultat, quand = now();
  delete from prive.lectures where quand < now() - interval '1 hour';
end $$;
revoke all on function public.garder_lecture(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.garder_lecture(text, text, jsonb) to service_role;

-- Rend null si la lecture est inconnue ou trop vieille, { fini: false } si elle tourne encore, { fini: true, resultat } sinon. Réservée au serveur.
create or replace function public.prendre_lecture(p_qui text, p_cle text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when l.resultat is null then jsonb_build_object('fini', false) else jsonb_build_object('fini', true, 'resultat', l.resultat) end
  from prive.lectures l where l.qui = p_qui and l.cle = p_cle and l.quand > now() - interval '1 hour'
$$;
revoke all on function public.prendre_lecture(text, text) from public, anon, authenticated;
grant execute on function public.prendre_lecture(text, text) to service_role;
