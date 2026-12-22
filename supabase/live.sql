-- Forge 4.11: trening na żywo dla znajomych.
-- Uruchom w Supabase (SQL Editor) po friends.sql. Bezpieczne do ponownego uruchomienia.
-- Widoczność: tylko zaakceptowani znajomi i tylko gdy obie strony udostępniają statystyki (share).
-- Status znika po zakończeniu treningu albo po 3 godzinach bez aktualizacji.

create table if not exists public.live (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  title      text        not null check (char_length(title) between 1 and 60),
  ex         text        not null default '' check (char_length(ex) <= 60),
  setno      smallint    not null default 0 check (setno between 0 and 99),
  cheers     integer     not null default 0 check (cheers between 0 and 100000),
  at         timestamptz not null default now()
);
alter table public.live enable row level security;
revoke all on public.live from anon, authenticated;

-- Kto komu kibicował ostatnio (ochrona przed spamem: raz na 30 sekund na parę).
create table if not exists public.live_cheer_log (
  src uuid not null references auth.users (id) on delete cascade,
  dst uuid not null references auth.users (id) on delete cascade,
  at  timestamptz not null default now(),
  primary key (src, dst)
);
alter table public.live_cheer_log enable row level security;
revoke all on public.live_cheer_log from anon, authenticated;

-- Czy dwie osoby są zaakceptowanymi znajomymi i obie udostępniają statystyki.
create or replace function public.live_ok(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.a = least(p_a, p_b) and f.b = greatest(p_a, p_b) and f.status = 'accepted'
  ) and coalesce((select share from public.profiles where user_id = p_a), false)
    and coalesce((select share from public.profiles where user_id = p_b), false);
$$;
revoke all on function public.live_ok(uuid, uuid) from public, anon, authenticated;

-- 4.12.3: początek treningu. Gdy po nim pojawił się post z tym treningiem, trening jest skończony,
-- nawet jeśli telefon nie zdążył wysłać „koniec” (np. brak internetu na siłowni).
alter table public.live add column if not exists started timestamptz not null default now();

-- Ustawia (albo odświeża) mój status. Zwraca liczbę dopingów w tym treningu.
-- p_t0: początek treningu w ms (od 4.12.3); starsze wersje aplikacji go nie wysyłają.
drop function if exists public.live_set(text, text, int);
create or replace function public.live_set(p_title text, p_ex text, p_set int, p_t0 bigint default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c integer;
  t0 timestamptz := case when p_t0 between 0 and 4102444800000 then least(now(), to_timestamp(p_t0 / 1000.0)) end;
begin
  if me is null then return 0; end if;
  if not coalesce((select share from public.profiles where user_id = me), false) then
    delete from public.live where user_id = me; return 0;
  end if;
  insert into public.live as l (user_id, title, ex, setno, at, started)
  values (me, left(coalesce(nullif(btrim(p_title), ''), 'Trening'), 60), left(coalesce(btrim(p_ex), ''), 60),
          greatest(0, least(99, coalesce(p_set, 0))), now(), coalesce(t0, now()))
  on conflict (user_id) do update
    set title = excluded.title, ex = excluded.ex, setno = excluded.setno,
        cheers = case when l.at < now() - interval '1 hour' or (t0 is not null and t0 <> l.started) then 0 else l.cheers end,
        started = case when t0 is not null then t0 when l.at < now() - interval '1 hour' then now() else l.started end,
        at = now()
  returning cheers into c;
  return c;
end $$;

-- Koniec treningu: status znika od razu.
create or replace function public.live_end() returns void
language sql security definer set search_path = '' as $$
  delete from public.live where user_id = auth.uid();
$$;

-- Znajomi, którzy teraz ćwiczą. Status znika po 30 minutach bez odświeżenia,
-- a pojawia się dopiero po 2 minutach treningu: włączony na chwilę i zamknięty nikomu się nie pokaże.
create or replace function public.live_list()
returns table (user_id uuid, nick text, title text, ex text, setno smallint, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.user_id, p.nick, l.title, l.ex, l.setno, l.at
  from public.live l
  join public.profiles p on p.user_id = l.user_id
  where l.user_id <> auth.uid()
    and l.at > now() - interval '30 minutes' and l.at >= l.started + interval '2 minutes'
    and public.live_ok(auth.uid(), l.user_id)
    and not exists (select 1 from public.posts po where po.user_id = l.user_id and po.created_at > l.started)
  order by l.at desc
  limit 50;
$$;

-- „Dawaj!” dla ćwiczącego znajomego. Zwraca 'ok', 'slow' albo 'no'.
create or replace function public.live_cheer(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_user is null or p_user = me then return 'no'; end if;
  if not public.live_ok(me, p_user) then return 'no'; end if;
  if not exists (select 1 from public.live where user_id = p_user and at > now() - interval '30 minutes' and at >= started + interval '2 minutes') then return 'no'; end if;
  if exists (select 1 from public.live_cheer_log where src = me and dst = p_user and at > now() - interval '30 seconds') then return 'slow'; end if;
  insert into public.live_cheer_log (src, dst, at) values (me, p_user, now())
    on conflict (src, dst) do update set at = now();
  update public.live set cheers = least(cheers + 1, 100000) where user_id = p_user;
  return 'ok';
end $$;

revoke all on function public.live_set(text, text, int, bigint) from public, anon;
revoke all on function public.live_end() from public, anon;
revoke all on function public.live_list() from public, anon;
revoke all on function public.live_cheer(uuid) from public, anon;
grant execute on function public.live_set(text, text, int, bigint) to authenticated;
grant execute on function public.live_end() to authenticated;
grant execute on function public.live_list() to authenticated;
grant execute on function public.live_cheer(uuid) to authenticated;

-- 4.11.4: kto kibicował. Ćwiczący widzi imiona osób, które wysłały mu „Dawaj!”.
create table if not exists public.live_cheer_ev (
  id  bigserial   primary key,
  src uuid        not null references auth.users (id) on delete cascade,
  dst uuid        not null references auth.users (id) on delete cascade,
  at  timestamptz not null default now()
);
create index if not exists live_cheer_ev_dst on public.live_cheer_ev (dst, at);
alter table public.live_cheer_ev enable row level security;
revoke all on public.live_cheer_ev from anon, authenticated;

create or replace function public.live_cheer(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_user is null or p_user = me then return 'no'; end if;
  if not public.live_ok(me, p_user) then return 'no'; end if;
  if not exists (select 1 from public.live where user_id = p_user and at > now() - interval '30 minutes' and at >= started + interval '2 minutes') then return 'no'; end if;
  if exists (select 1 from public.live_cheer_log where src = me and dst = p_user and at > now() - interval '30 seconds') then return 'slow'; end if;
  insert into public.live_cheer_log (src, dst, at) values (me, p_user, now())
    on conflict (src, dst) do update set at = now();
  update public.live set cheers = least(cheers + 1, 100000) where user_id = p_user;
  insert into public.live_cheer_ev (src, dst) values (me, p_user);
  delete from public.live_cheer_ev where at < now() - interval '1 day';
  return 'ok';
end $$;

-- Dopingi dla mnie od podanego momentu (najwyżej z ostatnich 3 godzin).
create or replace function public.live_cheers(p_since timestamptz) returns table (id bigint, nick text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, p.nick, e.at
  from public.live_cheer_ev e
  join public.profiles p on p.user_id = e.src
  where e.dst = auth.uid()
    and e.at > greatest(coalesce(p_since, now() - interval '3 hours'), now() - interval '3 hours')
  order by e.at
  limit 30;
$$;
revoke all on function public.live_cheers(timestamptz) from public, anon;
grant execute on function public.live_cheers(timestamptz) to authenticated;
