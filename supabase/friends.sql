-- Forge 4.0: znajomi i rankingi.
-- Wklej całość w Supabase → SQL Editor → New query → Run (po schema.sql). Można uruchamiać wielokrotnie.
--
-- Zasady prywatności zapisane w bazie:
--  * profil (nick, kod, statystyki) czyta i zmienia tylko jego właściciel,
--  * znajomych dodaje się wyłącznie kodem, druga osoba musi zaakceptować,
--  * statystyki znajomego widać tylko, gdy obie strony mają włączone udostępnianie,
--  * usunięcie konta usuwa profil i wszystkie znajomości (on delete cascade),
--  * zapytania idą wyłącznie przez parametry (PostgREST i funkcje bez dynamicznego SQL), więc wstrzyknięcie SQL nie jest możliwe,
--  * baza sama sprawdza nick i kształt statystyk oraz przycina nierealne skoki wyników (anti-cheat niżej).

-- Kod do zapraszania: 6 znaków bez mylących liter i cyfr (0/O, 1/I).
create or replace function public.fr_code() returns text language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text := ''; i int;
begin
  for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
  return c;
end $$;

-- Kontrola kształtu statystyk: tylko znane pola, liczby w realnych zakresach. Wszystko inne baza odrzuca.
create or replace function public.fr_valid(s jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; n int;
begin
  if jsonb_typeof(s) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(s) x where x not in ('v','nr','t','lvl','mus','ex','wk','nw')) then return false; end if;
  -- nw (od 4.3.2): liczba wszystkich treningów, pole opcjonalne
  if s ? 'nw' and (jsonb_typeof(s->'nw') <> 'number' or (s->>'nw')::numeric not between 0 and 20000) then return false; end if;
  if jsonb_typeof(s->'t') <> 'number' or (s->>'t')::numeric not between 0 and 10 then return false; end if;
  if jsonb_typeof(s->'nr') <> 'number' or (s->>'nr')::numeric not between 0 and 30 then return false; end if;
  if jsonb_typeof(s->'lvl') <> 'number' or (s->>'lvl')::numeric not between 1 and 500 then return false; end if;
  if jsonb_typeof(s->'wk') <> 'number' or (s->>'wk')::numeric not between 0 and 14 then return false; end if;
  if jsonb_typeof(s->'mus') <> 'object' or jsonb_typeof(s->'ex') <> 'object' then return false; end if;
  select count(*) into n from jsonb_object_keys(s->'mus'); if n > 30 then return false; end if;
  for k, v in select * from jsonb_each(s->'mus') loop
    if k !~ '^[a-z]{2,12}$' or jsonb_typeof(v) <> 'number' or v::text::numeric not between 0 and 10 then return false; end if;
  end loop;
  select count(*) into n from jsonb_object_keys(s->'ex'); if n > 40 then return false; end if;
  for k, v in select * from jsonb_each(s->'ex') loop
    if k !~ '^[a-z][a-z0-9_]{0,39}$' or jsonb_typeof(v) <> 'object' then return false; end if;
    if exists (select 1 from jsonb_object_keys(v) x where x not in ('s','e1','r')) then return false; end if;
    if jsonb_typeof(v->'s') <> 'number' or (v->>'s')::numeric not between 0 and 10 then return false; end if;
    if jsonb_typeof(v->'e1') <> 'number' or (v->>'e1')::numeric not between 0 and 600 then return false; end if;
    if jsonb_typeof(v->'r') <> 'number' or (v->>'r')::numeric not between 0 and 300 then return false; end if;
  end loop;
  return true;
end $$;

create table if not exists public.profiles (
  user_id    uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  nick       text        not null,
  code       text        not null unique default public.fr_code(),
  share      boolean     not null default false,
  stats      jsonb,
  updated_at timestamptz not null default now()
);
-- Poziom (4.4): widoczny przy nicku u znajomych i zapraszanych, niezależnie od udostępniania statystyk.
alter table public.profiles add column if not exists lvl smallint;
alter table public.profiles drop constraint if exists profiles_lvl_ok;
alter table public.profiles add constraint profiles_lvl_ok check (lvl is null or lvl between 1 and 500);
-- Seria (4.4): ile tygodni z rzędu co najmniej 3 treningi. Też widoczna przy nicku.
-- 5.2: zgoda na podpowiedzi „Możesz znać” u znajomych moich znajomych (null = nie widział jeszcze informacji; aplikacja włącza je razem z nią)
alter table public.profiles add column if not exists sug boolean;
alter table public.profiles add column if not exists strk smallint;
alter table public.profiles drop constraint if exists profiles_strk_ok;
alter table public.profiles add constraint profiles_strk_ok check (strk is null or strk between 0 and 520);

-- Przypięta odznaka (4.8): widoczna na profilu dla każdego zalogowanego. Format: id kategorii i numer poziomu, np. 'tr.3'.
alter table public.profiles add column if not exists pin text;
alter table public.profiles drop constraint if exists profiles_pin_ok;
alter table public.profiles add constraint profiles_pin_ok check (pin is null or pin ~ '^[a-z]{2}\.[0-9]{1,2}$');

-- Nick: 2–16 znaków (od 4.7, wcześniej 24), litery (także polskie), cyfry, spacja, _ . -, bez spacji na końcach. Unikalny bez względu na wielkość liter.
-- Dłuższe nicki z wcześniejszych wersji skracamy do 16 znaków; gdy skrót jest zajęty, na końcu dochodzi cyfra.
alter table public.profiles drop constraint if exists profiles_nick_ok;
do $$
declare r record; cand text; i int;
begin
  -- skrócenie nicku to nie zmiana użytkownika: bez limitu zmian i bez przeliczania statystyk
  alter table public.profiles disable trigger user;
  for r in select user_id, nick from public.profiles where char_length(nick) > 16 loop
    cand := btrim(left(r.nick, 16)); i := 1;
    while char_length(cand) < 2 or cand !~ '^[[:alnum:]_ .-]+$' or cand <> btrim(cand)
      or exists (select 1 from public.profiles p where lower(p.nick) = lower(cand) and p.user_id <> r.user_id) loop
      cand := btrim(left(r.nick, 16 - char_length(i::text))) || i; i := i + 1;
    end loop;
    begin
      update public.profiles set nick = cand where user_id = r.user_id;
    exception when others then raise notice 'nie skrócono nicku %: %', r.nick, sqlerrm;
    end;
  end loop;
  alter table public.profiles enable trigger user;
end $$;
alter table public.profiles add constraint profiles_nick_ok check (nick = btrim(nick) and nick ~ '^[[:alnum:]_ .-]{2,16}$') not valid;
alter table public.profiles validate constraint profiles_nick_ok;
create unique index if not exists profiles_nick_uq on public.profiles (lower(nick));
alter table public.profiles drop constraint if exists profiles_stats_ok;
alter table public.profiles add constraint profiles_stats_ok check (stats is null or (octet_length(stats::text) < 20000 and public.fr_valid(stats)));

alter table public.profiles enable row level security;
drop policy if exists "profiles_own" on public.profiles;
create policy "profiles_own" on public.profiles for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.profiles from anon, authenticated;
grant select, delete on public.profiles to authenticated;
-- kod nadaje baza, użytkownik nie może go zmienić ani podszyć się pod cudzy
-- Profil (4.5): krótki opis i zdjęcie profilowe (losowa nazwa pliku w Storage, 16 znaków hex).
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists av text;
alter table public.profiles drop constraint if exists profiles_bio_ok;
alter table public.profiles add constraint profiles_bio_ok check (bio is null or (char_length(bio) <= 120 and bio !~ '[[:cntrl:]]'));
alter table public.profiles drop constraint if exists profiles_av_ok;
alter table public.profiles add constraint profiles_av_ok check (av is null or av ~ '^[0-9a-f]{16}$');
revoke insert, update on public.profiles from authenticated;
grant insert (nick, share, stats, lvl, strk, bio, av, pin, sug), update (nick, share, stats, lvl, strk, bio, av, pin, sug) on public.profiles to authenticated;

-- Anti-cheat: punkt odniesienia dla każdego wyniku, niedostępny dla użytkownika.
-- Wynik może urosnąć o 1 rangę od razu i o kolejne 0,3 rangi na każdy dzień od ostatniego wzrostu.
-- Nagły skok (np. z Brązu na Legendę w jeden dzień) nie trafia do rankingu, dopóki nie minie tyle dni, ile wymaga ten próg.
-- Nowe ćwiczenie może mieć najwyżej rangę ogólną + 2. Pierwsze wysłanie statystyk ustala punkt odniesienia.
create table if not exists public.fr_guard (
  user_id uuid primary key references auth.users (id) on delete cascade,
  base    jsonb not null default '{}'::jsonb
);
alter table public.fr_guard enable row level security;
revoke all on public.fr_guard from anon, authenticated;

create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b jsonb; first boolean; k text; v jsonb; s numeric; p jsonb; lim numeric; t0 numeric; nowe numeric := extract(epoch from now());
  allow constant numeric := 1.0; perday constant numeric := 0.3;
begin
  if tg_op = 'UPDATE' then
    new.code := old.code; new.user_id := old.user_id;
    if old.updated_at > now() - interval '3 seconds' then raise exception 'too_fast' using errcode = 'P0001'; end if;
  end if;
  new.updated_at := now();
  if not new.share then new.stats := null; end if;  -- bez zgody nie trzymamy statystyk

  select g.base into b from public.fr_guard g where g.user_id = new.user_id;
  first := b is null; b := coalesce(b, '{}'::jsonb);
  -- 4.12.3: poziom i seria tygodni rosną najwyżej w rozsądnym tempie (poziom: 3 + 5 na dobę, seria: 1 + 1 na tydzień).
  -- Pierwszy zapis dopuszcza wysokie wartości z importu historii, ale nie dowolne.
  p := b->'lvl';
  if new.lvl is not null then
    lim := case when p is null then 80 else (p->>0)::numeric + 3 + 5 * (nowe - (p->>1)::numeric) / 86400 end;
    if new.lvl > lim and new.lvl <= 500 then new.lvl := floor(lim)::smallint; end if;
    if p is null or new.lvl > (p->>0)::numeric then b := jsonb_set(b, '{lvl}', jsonb_build_array(new.lvl, nowe)); end if;
  end if;
  p := b->'strk';
  if new.strk is not null then
    lim := case when p is null then 260 else (p->>0)::numeric + 1 + (nowe - (p->>1)::numeric) / 604800 end;
    if new.strk > lim and new.strk <= 520 then new.strk := floor(lim)::smallint; end if;
    if p is null or new.strk > (p->>0)::numeric then b := jsonb_set(b, '{strk}', jsonb_build_array(new.strk, nowe)); end if;
  end if;
  if new.stats is null then
    insert into public.fr_guard (user_id, base) values (new.user_id, b) on conflict (user_id) do update set base = excluded.base;
    return new;
  end if;
  if not public.fr_valid(new.stats) then raise exception 'stats_invalid' using errcode = 'P0001'; end if;
  if (new.stats->>'lvl') is not null and new.lvl is not null and (new.stats->>'lvl')::numeric > new.lvl then new.stats := jsonb_set(new.stats, '{lvl}', to_jsonb(new.lvl)); end if;
  -- ranga ogólna: przycinana do dozwolonego wzrostu
  s := (new.stats->>'t')::numeric; p := b->'t';
  if not first and p is not null then
    lim := (p->>0)::numeric + allow + perday * (nowe - (p->>1)::numeric) / 86400;
    if s > lim then s := round(lim, 2); new.stats := jsonb_set(new.stats, '{t}', to_jsonb(s)); end if;
  end if;
  if p is null or s > (p->>0)::numeric then b := jsonb_set(b, '{t}', jsonb_build_array(s, nowe)); end if;
  t0 := s;
  -- partie i ćwiczenia: podejrzane wpisy są pomijane, dopóki nie minie wymagany czas
  for k, v in select * from jsonb_each(new.stats->'mus') loop
    s := v::text::numeric; p := b->('m:' || k);
    lim := case when first then 10 when p is null then t0 + 2 else (p->>0)::numeric + allow + perday * (nowe - (p->>1)::numeric) / 86400 end;
    if s > lim then new.stats := new.stats #- array['mus', k];
    elsif p is null or s > (p->>0)::numeric then b := jsonb_set(b, array['m:' || k], jsonb_build_array(s, nowe)); end if;
  end loop;
  for k, v in select * from jsonb_each(new.stats->'ex') loop
    s := (v->>'s')::numeric; p := b->('e:' || k);
    lim := case when first then 10 when p is null then t0 + 2 else (p->>0)::numeric + allow + perday * (nowe - (p->>1)::numeric) / 86400 end;
    if s > lim then new.stats := new.stats #- array['ex', k];
    elsif p is null or s > (p->>0)::numeric then b := jsonb_set(b, array['e:' || k], jsonb_build_array(s, nowe)); end if;
  end loop;
  insert into public.fr_guard (user_id, base) values (new.user_id, b)
    on conflict (user_id) do update set base = excluded.base;
  return new;
end $$;
drop trigger if exists profiles_touch on public.profiles;
drop function if exists public.profiles_touch();
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before insert or update on public.profiles for each row execute function public.profiles_guard();

-- Dziennik prób dodania znajomego (ochrona przed zgadywaniem kodów).
create table if not exists public.fr_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists fr_log_idx on public.fr_log (user_id, at);
alter table public.fr_log enable row level security;
revoke all on public.fr_log from anon, authenticated;

-- Znajomości: jedna para = jeden wiersz (a < b). Dostęp tylko przez funkcje poniżej.
create table if not exists public.friendships (
  a          uuid        not null references auth.users (id) on delete cascade,
  b          uuid        not null references auth.users (id) on delete cascade,
  requester  uuid        not null,
  status     text        not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b),
  check (requester in (a, b))
);
alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;

-- Blokowanie (5.2): działa w obie strony i po cichu. Zablokowana osoba nie dostaje żadnej informacji.
create table if not exists public.blocks (
  src uuid not null references auth.users (id) on delete cascade,
  dst uuid not null references auth.users (id) on delete cascade,
  at  timestamptz not null default now(),
  primary key (src, dst),
  check (src <> dst)
);
create index if not exists blocks_dst on public.blocks (dst);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;

-- czy między dwiema osobami jest blokada (w którąkolwiek stronę)
create or replace function public.blocked(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (src = p_a and dst = p_b) or (src = p_b and dst = p_a));
$$;
revoke all on function public.blocked(uuid, uuid) from public, anon, authenticated;

-- Ostatnia linia obrony: znajomość z blokadą nigdy nie powstanie, niezależnie od drogi (kod, ekipa, podpowiedź).
create or replace function public.friendships_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.blocked(new.a, new.b) then return null; end if;
  return new;
end $$;
drop trigger if exists friendships_block on public.friendships;
create trigger friendships_block before insert on public.friendships for each row execute function public.friendships_block();
revoke all on function public.friendships_block() from public, anon, authenticated;

-- Blokuje (p_on = true) albo odblokowuje. Blokada usuwa znajomość i czekające zaproszenia.
create or replace function public.block_set(p_user uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then return 'auth'; end if;
  if p_user is null or p_user = me then return 'self'; end if;
  if not coalesce(p_on, false) then
    delete from public.blocks where src = me and dst = p_user; return 'ok';
  end if;
  if not exists (select 1 from public.profiles where user_id = p_user) then return 'notfound'; end if;
  if (select count(*) from public.blocks where src = me) >= 500 then return 'limit'; end if;
  insert into public.blocks (src, dst) values (me, p_user) on conflict do nothing;
  delete from public.friendships where a = least(me, p_user) and b = greatest(me, p_user);
  if to_regclass('public.team_requests') is not null then
    execute 'delete from public.team_requests where kind = ''invite'' and ((user_id = $1 and by_user = $2) or (user_id = $2 and by_user = $1))' using me, p_user;
  end if;
  return 'ok';
end $$;

create or replace function public.block_list() returns table (user_id uuid, nick text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.dst, p.nick, b.at from public.blocks b join public.profiles p on p.user_id = b.dst where b.src = auth.uid() order by b.at desc;
$$;
revoke all on function public.block_set(uuid, boolean), public.block_list() from public, anon;
grant execute on function public.block_set(uuid, boolean), public.block_list() to authenticated;

-- Zaproszenie kodem. Jeśli druga osoba już zaprosiła nas, znajomość od razu jest zaakceptowana.
create or replace function public.fr_request(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid; r public.friendships;
begin
  if me is null then return 'auth'; end if;
  if not exists (select 1 from public.profiles where user_id = me) then return 'noprofile'; end if;
  if p_code is null or char_length(p_code) > 12 then return 'notfound'; end if;
  delete from public.fr_log where user_id = me and at < now() - interval '1 day';
  if (select count(*) from public.fr_log where user_id = me and at > now() - interval '1 hour') >= 20 then return 'slow'; end if;
  insert into public.fr_log (user_id) values (me);
  select user_id into other from public.profiles where code = upper(btrim(p_code));
  if other is null then return 'notfound'; end if;
  if other = me then return 'self'; end if;
  if public.blocked(me, other) then return 'notfound'; end if;
  select * into r from public.friendships where a = least(me, other) and b = greatest(me, other);
  if found then
    if r.status = 'accepted' then return 'already'; end if;
    if r.requester = me then return 'pending'; end if;
    update public.friendships set status = 'accepted' where a = r.a and b = r.b;
    return 'accepted';
  end if;
  if (select count(*) from public.friendships where requester = me and status = 'pending') >= 30 then return 'limit'; end if;
  if (select count(*) from public.friendships where me in (a, b)) >= 200 then return 'limit'; end if;
  insert into public.friendships (a, b, requester) values (least(me, other), greatest(me, other), me);
  return 'sent';
end $$;

-- Odpowiedź na zaproszenie: p_ok = true akceptuje, false odrzuca.
create or replace function public.fr_answer(p_other uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if p_ok then
    update public.friendships set status = 'accepted'
     where a = least(me, p_other) and b = greatest(me, p_other) and requester = p_other and status = 'pending';
  else
    delete from public.friendships
     where a = least(me, p_other) and b = greatest(me, p_other) and requester = p_other and status = 'pending';
  end if;
end $$;

-- Usunięcie znajomego albo anulowanie wysłanego zaproszenia.
create or replace function public.fr_remove(p_other uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships where a = least(auth.uid(), p_other) and b = greatest(auth.uid(), p_other);
$$;

-- Lista znajomych i zaproszeń. Statystyki tylko przy wzajemnej zgodzie.
drop function if exists public.fr_list();
create or replace function public.fr_list()
returns table (user_id uuid, nick text, status text, incoming boolean, share boolean, stats jsonb, updated_at timestamptz, lvl smallint, strk smallint)
language sql stable security definer set search_path = '' as $$
  with me as (select p.user_id, p.share from public.profiles p where p.user_id = auth.uid())
  select o.user_id, o.nick, f.status, (f.requester <> auth.uid()),
         (f.status = 'accepted' and o.share),
         case when f.status = 'accepted' and o.share and coalesce((select share from me), false) then o.stats end,
         case when f.status = 'accepted' and o.share and coalesce((select share from me), false) then o.updated_at end,
         o.lvl, o.strk
  from public.friendships f
  join public.profiles o on o.user_id = case when f.a = auth.uid() then f.b else f.a end
  where auth.uid() in (f.a, f.b);
$$;

-- Zaproszenia (4.3.2): wysłane i przychodzące. Przy przychodzących krótka wizytówka zapraszającego
-- (ranga, poziom, liczba treningów), tylko gdy obie strony udostępniają statystyki.
drop function if exists public.fr_invites();
create or replace function public.fr_invites()
returns table (user_id uuid, nick text, incoming boolean, at timestamptz, card jsonb, lvl smallint, strk smallint)
language sql stable security definer set search_path = '' as $$
  with me as (select p.share from public.profiles p where p.user_id = auth.uid())
  select o.user_id, o.nick, (f.requester <> auth.uid()), f.created_at,
         case when f.requester <> auth.uid() and o.share and o.stats is not null and coalesce((select share from me), false)
              then jsonb_build_object('nr', o.stats->'nr', 't', o.stats->'t', 'lvl', o.stats->'lvl', 'nw', o.stats->'nw') end,
         o.lvl, o.strk
  from public.friendships f
  join public.profiles o on o.user_id = case when f.a = auth.uid() then f.b else f.a end
  where auth.uid() in (f.a, f.b) and f.status = 'pending'
  order by f.created_at desc;
$$;

revoke all on function public.fr_code(), public.fr_valid(jsonb), public.profiles_guard() from public, anon;
grant execute on function public.fr_valid(jsonb) to authenticated;
revoke all on function public.fr_request(text), public.fr_answer(uuid, boolean), public.fr_remove(uuid), public.fr_list(), public.fr_invites() from public, anon;
grant execute on function public.fr_request(text), public.fr_answer(uuid, boolean), public.fr_remove(uuid), public.fr_list(), public.fr_invites() to authenticated;
grant execute on function public.fr_code() to authenticated;

-- Profil (4.5): podgląd profilu. Nick, poziom, seria, opis i zdjęcie widzi każdy zalogowany.
-- Rangi i rekordy tylko znajomi, gdy obie strony udostępniają statystyki (jak w porównaniu).
drop function if exists public.prof_view(uuid);
create or replace function public.prof_view(p_user uuid)
returns table (user_id uuid, nick text, lvl smallint, strk smallint, bio text, av text, rel text, share boolean, stats jsonb, pin text)
language sql stable security definer set search_path = '' as $$
  with me as (select p.share from public.profiles p where p.user_id = auth.uid()),
       f as (select fr.status from public.friendships fr where auth.uid() in (fr.a, fr.b) and p_user in (fr.a, fr.b) and p_user <> auth.uid())
  select o.user_id, o.nick, o.lvl, o.strk, o.bio, o.av,
         case when o.user_id = auth.uid() then 'me' else (select status from f) end,
         o.share,
         case when o.user_id = auth.uid() then o.stats
              when (select status from f) = 'accepted' and o.share and coalesce((select share from me), false) then o.stats end,
         o.pin
  from public.profiles o
  where o.user_id = p_user and auth.uid() is not null;
$$;

-- Zdjęcia profilowe do list (aktywność, komentarze, ranking): tylko klucz pliku, najwyżej 100 osób naraz.
create or replace function public.prof_mini(p_ids uuid[])
returns table (user_id uuid, av text)
language sql stable security definer set search_path = '' as $$
  select o.user_id, o.av from public.profiles o
  where auth.uid() is not null and o.av is not null and o.user_id = any (p_ids[1:100]);
$$;
revoke all on function public.prof_view(uuid), public.prof_mini(uuid[]) from public, anon;
grant execute on function public.prof_view(uuid), public.prof_mini(uuid[]) to authenticated;

-- Zgłoszenia profili (4.5). Przeglądasz je w Table Editor (tabela reports). Po 3 zgłoszeniach od różnych osób
-- zdjęcie i opis są ukrywane, dopóki nie usuniesz zgłoszeń tej osoby (wtedy wracają same).
create table if not exists public.reports (
  reporter uuid not null references auth.users on delete cascade,
  target uuid not null references auth.users on delete cascade,
  reason text not null check (reason in ('photo', 'text', 'spam', 'other')),
  at timestamptz not null default now(),
  primary key (reporter, target)
);
create index if not exists reports_target_idx on public.reports (target);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

create or replace function public.prof_report(p_user uuid, p_reason text)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_user = auth.uid() then raise exception 'self'; end if;
  if p_reason not in ('photo', 'text', 'spam', 'other') then raise exception 'bad_reason'; end if;
  if not exists (select 1 from public.profiles where user_id = p_user) then raise exception 'not_found'; end if;
  if (select count(*) from public.reports where reporter = auth.uid() and at > now() - interval '1 day') >= 10 then raise exception 'too_many'; end if;
  insert into public.reports (reporter, target, reason) values (auth.uid(), p_user, p_reason)
    on conflict (reporter, target) do update set reason = excluded.reason, at = now();
  return 'ok';
end $$;
revoke all on function public.prof_report(uuid, text) from public, anon;
grant execute on function public.prof_report(uuid, text) to authenticated;

create or replace function public.prof_hidden(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.reports r where r.target = p_user) >= 3;
$$;
revoke all on function public.prof_hidden(uuid) from public, anon;

drop function if exists public.prof_view(uuid);
create or replace function public.prof_view(p_user uuid)
returns table (user_id uuid, nick text, lvl smallint, strk smallint, bio text, av text, rel text, share boolean, stats jsonb, pin text)
language sql stable security definer set search_path = '' as $$
  with me as (select p.share from public.profiles p where p.user_id = auth.uid()),
       f as (select fr.status from public.friendships fr where auth.uid() in (fr.a, fr.b) and p_user in (fr.a, fr.b) and p_user <> auth.uid()),
       h as (select o.user_id <> auth.uid() and public.prof_hidden(o.user_id) as hid from public.profiles o where o.user_id = p_user)
  select o.user_id, o.nick, o.lvl, o.strk,
         case when (select hid from h) then null else o.bio end,
         case when (select hid from h) then null else o.av end,
         case when o.user_id = auth.uid() then 'me' else (select status from f) end,
         o.share,
         case when o.user_id = auth.uid() then o.stats
              when (select status from f) = 'accepted' and o.share and coalesce((select share from me), false) then o.stats end,
         o.pin
  from public.profiles o
  where o.user_id = p_user and auth.uid() is not null
    and not exists (select 1 from public.blocks b where b.src = p_user and b.dst = auth.uid());
$$;
revoke all on function public.prof_view(uuid) from public, anon;
grant execute on function public.prof_view(uuid) to authenticated;
create or replace function public.prof_mini(p_ids uuid[])
returns table (user_id uuid, av text)
language sql stable security definer set search_path = '' as $$
  select o.user_id, o.av from public.profiles o
  where auth.uid() is not null and o.av is not null and o.user_id = any (p_ids[1:100])
    and (o.user_id = auth.uid() or not public.prof_hidden(o.user_id));
$$;

-- Storage: publiczny kubełek na zdjęcia profilowe (JPEG do 100 KB). Każdy zapisuje i usuwa tylko pliki w swoim folderze.
-- Na czystym PostgreSQL (testy) schematu storage nie ma, więc ten fragment się pomija.
do $do$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('avatars', 'avatars', true, 102400, array['image/jpeg'])
      on conflict (id) do update set public = true, file_size_limit = 102400, allowed_mime_types = array['image/jpeg'];
    drop policy if exists "avatars_ins" on storage.objects;
    drop policy if exists "avatars_sel" on storage.objects;
    drop policy if exists "avatars_upd" on storage.objects;
    drop policy if exists "avatars_del" on storage.objects;
    -- najwyżej 3 pliki na osobę (bieżące zdjęcie + zapas na wymianę), żeby nikt nie zapchał miejsca
    create or replace function public.av_count(p_user uuid) returns int
      language sql stable security definer set search_path = '' as $f$
        select count(*)::int from storage.objects where bucket_id = 'avatars' and name like p_user::text || '/%';
      $f$;
    revoke all on function public.av_count(uuid) from public, anon;
    grant execute on function public.av_count(uuid) to authenticated;
    create policy "avatars_ins" on storage.objects for insert to authenticated
      with check (bucket_id = 'avatars' and name ~ ('^' || auth.uid()::text || '/[0-9a-f]{16}\.jpg$') and public.av_count(auth.uid()) < 3);
    create policy "avatars_sel" on storage.objects for select to authenticated
      using (bucket_id = 'avatars' and name like auth.uid()::text || '/%');
    create policy "avatars_upd" on storage.objects for update to authenticated
      using (bucket_id = 'avatars' and name like auth.uid()::text || '/%')
      with check (bucket_id = 'avatars' and name ~ ('^' || auth.uid()::text || '/[0-9a-f]{16}\.jpg$'));
    create policy "avatars_del" on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and name like auth.uid()::text || '/%');
  end if;
end
$do$;

drop function if exists public.bad_text(text);
