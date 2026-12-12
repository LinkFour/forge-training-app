-- Imitacja środowiska Supabase dla testów: role, schemat auth i auth.uid() z ustawienia request.uid.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'a@test'), ('00000000-0000-0000-0000-00000000000b', 'b@test'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test'), ('00000000-0000-0000-0000-00000000000d', 'd@test'),
  ('00000000-0000-0000-0000-00000000000e', 'e@test'), ('00000000-0000-0000-0000-00000000000f', 'f@test'), ('00000000-0000-0000-0000-000000000010', 'g@test'),
  ('00000000-0000-0000-0000-000000000011', 'h@test'), ('00000000-0000-0000-0000-000000000012', 'i@test'), ('00000000-0000-0000-0000-000000000013', 'j@test')
on conflict do nothing;

-- narzędzia testowe
create schema if not exists t;
grant usage on schema t to anon, authenticated;
create or replace function t.ok(cond boolean, name text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'NIE PRZESZŁO: %', name; end if; raise notice 'ok  %', name; end $$;
-- oczekuje błędu zawierającego wzorzec (np. permission denied, violates)
create or replace function t.fails(q text, pattern text, name text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm ~* pattern then raise notice 'ok  %', name; return; end if;
    raise exception 'NIE PRZESZŁO: % (inny błąd: %)', name, sqlerrm;
  end;
  raise exception 'NIE PRZESZŁO: % (zapytanie się udało, a nie powinno)', name;
end $$;
grant execute on all functions in schema t to anon, authenticated;
-- cofnięcie czasu (tylko w testach, jako administrator): ostatnia zmiana profilu i punkty odniesienia anti-cheatu
create or replace function t.age(u uuid, secs numeric) returns void language plpgsql as $$
declare b jsonb; k text; v jsonb; n jsonb := '{}';
begin
  alter table public.profiles disable trigger profiles_guard;
  update public.profiles set updated_at = updated_at - make_interval(secs => secs::double precision) where user_id = u;
  alter table public.profiles enable trigger profiles_guard;
  select base into b from public.fr_guard where user_id = u;
  if b is not null then
    for k, v in select * from jsonb_each(b) loop n := n || jsonb_build_object(k, jsonb_build_array(v->0, (v->>1)::numeric - secs)); end loop;
    update public.fr_guard set base = n where user_id = u;
  end if;
end $$;
