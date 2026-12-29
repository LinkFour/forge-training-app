-- Ekipy (4.16): małe grupy do 10 osób z herbem, rangami, wspólnym celem tygodnia, serią ekipy i rankingiem.
-- Uruchom po friends.sql. Plik można uruchamiać wielokrotnie.
-- Wszystkie zapisy idą przez funkcje (security definer), które sprawdzają członkostwo i uprawnienia rangi.

-- Treningi w tym tygodniu przy profilu: widzą je osoby z tej samej ekipy (ranking ekipy, cel tygodnia).
alter table public.profiles add column if not exists wk smallint;
alter table public.profiles add column if not exists wkd date;
alter table public.profiles drop constraint if exists profiles_wk_ok;
alter table public.profiles add constraint profiles_wk_ok check (wk is null or wk between 0 and 21);
grant insert (wk), update (wk) on public.profiles to authenticated;

-- Początek bieżącego tygodnia (poniedziałek) w czasie polskim.
create or replace function public.team_week() returns date language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'Europe/Warsaw')::date;
$$;

-- Liczba treningów rośnie najwyżej o 3 na jeden zapis i najwyżej do 21 w tygodniu. Nowy tydzień liczy od nowa.
create or replace function public.profiles_wk() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w date := public.team_week(); prev smallint;
begin
  if new.wk is null then return new; end if;
  prev := case when tg_op = 'UPDATE' and old.wkd = w then coalesce(old.wk, 0) else 0 end;
  if new.wk > prev + 3 then new.wk := prev + 3; end if;
  new.wkd := w;
  return new;
end $$;
drop trigger if exists profiles_wk on public.profiles;
create trigger profiles_wk before insert or update of wk on public.profiles for each row execute function public.profiles_wk();

create table if not exists public.teams (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  crest      jsonb       not null,
  code       text        not null unique,
  privacy    text        not null default 'invite' check (privacy in ('invite', 'request')),
  goal       smallint    not null default 12 check (goal between 1 and 200),
  created_at timestamptz not null default now()
);
alter table public.teams drop constraint if exists teams_name_ok;
alter table public.teams add constraint teams_name_ok check (name = btrim(name) and name ~ '^[[:alnum:] _.!&-]{3,24}$' and name !~ '  ');
create unique index if not exists teams_name_uq on public.teams (lower(name));
-- Cel ekipy: ppg treningów na osobę w tygodniu (1-7), cel tygodnia = ppg × liczba osób biorących udział.
alter table public.teams add column if not exists ppg smallint not null default 2;
alter table public.teams drop constraint if exists teams_ppg_ok;
alter table public.teams add constraint teams_ppg_ok check (ppg between 1 and 7);
-- Kod zaproszenia działa 7 dni od wygenerowania.
alter table public.teams add column if not exists code_at timestamptz not null default now();

-- Rangi: 0 Rekrut, 1 Członek, 2 Weteran, 3 Trener, 4 Herszt (właściciel, zawsze dokładnie jeden).
create table if not exists public.team_members (
  team_id   uuid        not null references public.teams (id) on delete cascade,
  user_id   uuid        not null references auth.users (id) on delete cascade,
  rank      smallint    not null default 0 check (rank between 0 and 4),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists team_members_user on public.team_members (user_id);
-- Treningi osoby w tygodniu dołączenia, zanim dołączyła (nie liczą się do ekipy).
alter table public.team_members add column if not exists wk0 smallint not null default 0;
-- Od kiedy liczy się tydzień Rekruta (degradacja nie zmienia daty dołączenia).
alter table public.team_members add column if not exists rank_at timestamptz;
create unique index if not exists team_members_owner on public.team_members (team_id) where rank = 4;

-- Nazwy i uprawnienia rang ustawia Herszt. Bity uprawnień:
-- 1 zaprasza i przyjmuje prośby, 2 ustawia cel i wyzwania, 4 pilnuje czatu, 8 przypina wiadomości,
-- 16 zmienia herb i nazwę, 32 usuwa osoby z niższą rangą, 64 nadaje rangi niższe od swojej.
create table if not exists public.team_ranks (
  team_id uuid     not null references public.teams (id) on delete cascade,
  rank    smallint not null check (rank between 0 and 3),
  name    text     check (name is null or (name = btrim(name) and name ~ '^[[:alnum:] _.-]{2,16}$')),
  perms   smallint not null check (perms between 0 and 127),
  primary key (team_id, rank)
);

-- Zaproszenia od członków ekipy i prośby o dołączenie.
create table if not exists public.team_requests (
  team_id uuid        not null references public.teams (id) on delete cascade,
  user_id uuid        not null references auth.users (id) on delete cascade,
  kind    text        not null check (kind in ('invite', 'ask')),
  by_user uuid        references auth.users (id) on delete set null,
  at      timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- Tygodnie ekipy: suma treningów członków i cel w danym tygodniu (z tego liczy się seria ekipy).
create table if not exists public.team_weeks (
  team_id uuid     not null references public.teams (id) on delete cascade,
  wk      date     not null,
  total   smallint not null default 0,
  goal    smallint not null,
  primary key (team_id, wk)
);

-- Znaki i kolory tylko dla wybranych ekip (np. 'y:pig', 'c:pink'). Dodaje je tylko administrator bazy.
create table if not exists public.team_syms (
  sym     text not null,
  team_id uuid not null references public.teams (id) on delete cascade,
  primary key (sym, team_id)
);

-- Dziennik prób dołączania kodem (ochrona przed zgadywaniem kodów).
create table if not exists public.team_log (
  user_id uuid        not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists team_log_user on public.team_log (user_id, at);

-- Wyzwanie tygodnia: partia losowana raz na tydzień (kto pierwszy otworzy ekipę, ten kręci) i bonus tygodnia.
create table if not exists public.team_ch (
  team_id uuid        not null references public.teams (id) on delete cascade,
  wk      date        not null,
  part    text        not null check (part in ('klata', 'plecy', 'barki', 'rece', 'nogi', 'tyl', 'brzuch')),
  mod     text        not null check (mod in ('klasyk', 'rekordy', 'odkrywca', 'razem', 'zloty')),
  by_user uuid        references auth.users (id) on delete set null,
  at      timestamptz not null default now(),
  primary key (team_id, wk)
);
-- Punkty w wyzwaniu: liczy je aplikacja z treningów tygodnia, baza pilnuje granic.
create table if not exists public.team_pts (
  team_id uuid        not null references public.teams (id) on delete cascade,
  wk      date        not null,
  user_id uuid        not null references auth.users (id) on delete cascade,
  pts     smallint    not null default 0 check (pts between 0 and 400),
  d       jsonb,
  at      timestamptz not null default now(),
  primary key (team_id, wk, user_id)
);
alter table public.team_ch enable row level security;
alter table public.team_pts enable row level security;
revoke all on public.team_ch, public.team_pts from anon, authenticated;

-- Czat ekipy: wiadomości i wpisy systemowe (dołączenie, awans, wyjście). Starsze niż 90 dni znikają same.
create table if not exists public.team_msgs (
  id      bigint      generated always as identity primary key,
  team_id uuid        not null references public.teams (id) on delete cascade,
  user_id uuid        references auth.users (id) on delete set null,
  kind    text        not null default 'msg' check (kind in ('msg', 'sys')),
  body    text        not null check (char_length(body) between 1 and 500),
  at      timestamptz not null default now()
);
create index if not exists team_msgs_team on public.team_msgs (team_id, id desc);
create index if not exists team_msgs_user on public.team_msgs (user_id, at);
alter table public.team_msgs enable row level security;
revoke all on public.team_msgs from anon, authenticated;

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_ranks enable row level security;
alter table public.team_requests enable row level security;
alter table public.team_weeks enable row level security;
alter table public.team_syms enable row level security;
alter table public.team_log enable row level security;
revoke all on public.teams, public.team_members, public.team_ranks, public.team_requests, public.team_weeks, public.team_syms, public.team_log from anon, authenticated;

-- Domyślne uprawnienia rang, gdy Herszt ich nie zmienił.
create or replace function public.team_def_perms(r smallint) returns smallint language sql immutable set search_path = '' as $$
  select (case r when 4 then 127 when 3 then 1 + 2 + 4 + 8 + 32 when 2 then 1 + 8 when 1 then 1 else 0 end)::smallint;
$$;

-- Wpis systemowy w czacie ekipy (body: join, leave, kick, rank:N).
create or replace function public.team_sys(p_team uuid, p_user uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.teams t where t.id = p_team) then
    insert into public.team_msgs (team_id, user_id, kind, body) values (p_team, p_user, 'sys', p_body);
  end if;
end $$;

-- Ranga z automatycznym awansem: Rekrut po 7 dniach jest Członkiem.
create or replace function public.team_rank_of(p_team uuid, p_user uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select case when m.rank = 0 and coalesce(m.rank_at, m.joined_at) < now() - interval '7 days' then 1 else m.rank end::smallint
  from public.team_members m where m.team_id = p_team and m.user_id = p_user;
$$;

create or replace function public.team_perms(p_team uuid, p_user uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  with r as (select public.team_rank_of(p_team, p_user) as rk)
  select case when (select rk from r) is null then 0::smallint
              when (select rk from r) = 4 then 127::smallint
              else coalesce((select t.perms from public.team_ranks t where t.team_id = p_team and t.rank = (select rk from r)),
                            public.team_def_perms((select rk from r))) end;
$$;

create or replace function public.team_code() returns text language plpgsql volatile set search_path = '' as $$
declare c text; abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    c := '';
    for i in 1..7 loop c := c || substr(abc, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from public.teams where code = c);
  end loop;
  return c;
end $$;

-- Herb: kształt, kolor i znak z listy albo własne zdjęcie (img: nazwa pliku w kubełku crests, fit: zmieszczone albo wypełnione).
-- Znaki i kolory dla wybranych ekip tylko z team_syms.
create or replace function public.team_crest_ok(p_team uuid, c jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare s text; col text; y text; img text; fit text;
begin
  if c is null or jsonb_typeof(c) <> 'object' or octet_length(c::text) > 200 then return false; end if;
  if exists (select 1 from jsonb_object_keys(c) k where k not in ('s', 'c', 'y', 'img', 'fit')) then return false; end if;
  s := c->>'s'; col := c->>'c'; y := c->>'y'; img := c->>'img'; fit := c->>'fit';
  if s is null or s not in ('shield', 'hex', 'dia', 'round') then return false; end if;
  if col is null or (col not in ('copper', 'gold', 'green', 'blue', 'violet', 'silver', 'red')
     and not exists (select 1 from public.team_syms t where t.team_id = p_team and t.sym = 'c:' || col)) then return false; end if;
  if img is not null then
    if p_team is null or img !~ '^[0-9a-f]{16}$' or coalesce(fit, 'fill') not in ('fit', 'fill') then return false; end if;
  elsif fit is not null then return false;
  end if;
  if y is null and img is null then return false; end if;
  if y is not null and y not in ('wolf', 'bear', 'bull', 'eagle', 'kettlebell', 'dumbbell', 'bolt', 'flame', 'mountain', 'fist', 'anvil', 'phoenix')
     and not exists (select 1 from public.team_syms t where t.team_id = p_team and t.sym = 'y:' || y) then return false; end if;
  return true;
end $$;

-- Aktualizacja tygodnia ekipy: suma treningów członków w bieżącym tygodniu.
-- Początek tygodnia jako chwila w czasie i granica udziału: kto dołączy od soboty, bierze udział od poniedziałku.
create or replace function public.team_w0() returns timestamptz language sql stable set search_path = '' as $$
  select (public.team_week()::timestamp at time zone 'Europe/Warsaw');
$$;
create or replace function public.team_in(p_joined timestamptz) returns boolean language sql stable set search_path = '' as $$
  select p_joined < public.team_w0() + interval '5 days';
$$;
-- Wkład osoby w cel ekipy w tym tygodniu: treningi od dołączenia, zero dla dołączających od soboty.
create or replace function public.team_contrib(p_joined timestamptz, p_wk0 smallint, p_wk smallint, p_wkd date) returns int
language sql stable set search_path = '' as $$
  select case when p_wkd is distinct from public.team_week() or not public.team_in(p_joined) then 0
              else greatest(0, coalesce(p_wk, 0) - case when p_joined >= public.team_w0() then p_wk0 else 0 end) end;
$$;

-- Tydzień ekipy: suma wkładów i cel = treningi na osobę × osoby biorące udział. Zrobiony cel już nie rośnie.
create or replace function public.team_touch(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare w date := public.team_week(); tot int; g int;
begin
  select coalesce(sum(public.team_contrib(m.joined_at, m.wk0, p.wk, p.wkd)), 0), count(*) filter (where public.team_in(m.joined_at))
    into tot, g from public.team_members m join public.profiles p on p.user_id = m.user_id where m.team_id = p_team;
  select g * t.ppg into g from public.teams t where t.id = p_team;
  if g is null then return; end if;
  insert into public.team_weeks (team_id, wk, total, goal) values (p_team, w, least(tot, 32000), greatest(1, least(g, 32000)))
  on conflict (team_id, wk) do update set total = greatest(public.team_weeks.total, excluded.total),
    goal = case when public.team_weeks.total >= public.team_weeks.goal then public.team_weeks.goal else excluded.goal end;
end $$;

-- Po zapisie treningów w profilu: odśwież tygodnie wszystkich ekip tej osoby.
create or replace function public.profiles_team_touch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if new.wk is distinct from old.wk or new.wkd is distinct from old.wkd then
    for t in select m.team_id from public.team_members m where m.user_id = new.user_id loop perform public.team_touch(t); end loop;
  end if;
  return null;
end $$;
drop trigger if exists profiles_team_touch on public.profiles;
create trigger profiles_team_touch after update of wk, wkd on public.profiles for each row execute function public.profiles_team_touch();

-- Seria ekipy: ile tygodni z rzędu ekipa osiągnęła wspólny cel. Bieżący tydzień jej nie przerywa.
create or replace function public.team_streak(p_team uuid) returns int
language plpgsql stable security definer set search_path = '' as $$
declare w date := public.team_week(); n int := 0; r record; exp date;
begin
  if exists (select 1 from public.team_weeks x where x.team_id = p_team and x.wk = w and x.total >= x.goal) then n := 1; end if;
  exp := w - 7;
  for r in select x.wk, x.total, x.goal from public.team_weeks x where x.team_id = p_team and x.wk < w order by x.wk desc loop
    exit when r.wk <> exp or r.total < r.goal;
    n := n + 1; exp := exp - 7;
  end loop;
  return n;
end $$;

-- Założenie ekipy: od 10 poziomu, najwyżej 3 ekipy na osobę.
create or replace function public.team_create(p_name text, p_crest jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); lv int; t uuid;
begin
  if me is null then raise exception 'auth' using errcode = 'P0001'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('team_user:' || me::text, 0));
  select coalesce(p.lvl, 0) into lv from public.profiles p where p.user_id = me;
  if lv is null then raise exception 'noprofile' using errcode = 'P0001'; end if;
  if lv < 10 then raise exception 'level' using errcode = 'P0001'; end if;
  if exists (select 1 from public.team_members m where m.user_id = me) then raise exception 'limit' using errcode = 'P0001'; end if;
  p_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  if p_name !~ '^[[:alnum:] _.!&-]{3,24}$' then raise exception 'name' using errcode = 'P0001'; end if;
  if exists (select 1 from public.teams x where lower(x.name) = lower(p_name)) then raise exception 'taken' using errcode = 'P0001'; end if;
  if not public.team_crest_ok(null, p_crest) then raise exception 'crest' using errcode = 'P0001'; end if;
  insert into public.teams (name, crest, code) values (p_name, p_crest, public.team_code()) returning id into t;
  insert into public.team_members (team_id, user_id, rank) values (t, me, 4);
  perform public.team_touch(t);
  return t;
end $$;

drop function if exists public.team_mine();
drop function if exists public.team_mine_q();
-- Moje ekipy: herb, liczba osób, treningi w tym tygodniu, cel i seria ekipy.
create or replace function public.team_mine_q()
returns table (id uuid, name text, crest jsonb, members int, total int, goal smallint, streak int, my_rank smallint, nicks text[], ch_part text, ch_mod text, board jsonb, last_msg bigint, my_joined timestamptz, my_in boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.crest,
         (select count(*)::int from public.team_members m where m.team_id = t.id),
         coalesce((select tw.total::int from public.team_weeks tw where tw.team_id = t.id and tw.wk = public.team_week()), 0),
         coalesce((select tw.goal from public.team_weeks tw where tw.team_id = t.id and tw.wk = public.team_week()), t.ppg), public.team_streak(t.id), public.team_rank_of(t.id, auth.uid()),
         array(select p.nick from public.team_members m join public.profiles p on p.user_id = m.user_id
                where m.team_id = t.id and m.user_id <> auth.uid() order by m.rank desc, m.joined_at limit 3),
         (select c.part from public.team_ch c where c.team_id = t.id and c.wk = public.team_week()),
         (select c.mod from public.team_ch c where c.team_id = t.id and c.wk = public.team_week()),
         (select coalesce(jsonb_agg(jsonb_build_object('u', m.user_id, 'n', p.nick, 'p', coalesce(x.pts, 0)) order by coalesce(x.pts, 0) desc), '[]'::jsonb)
            from public.team_members m join public.profiles p on p.user_id = m.user_id
            left join public.team_pts x on x.team_id = t.id and x.wk = public.team_week() and x.user_id = m.user_id
           where m.team_id = t.id),
         (select max(x.id) from public.team_msgs x where x.team_id = t.id and (x.user_id is distinct from auth.uid() or x.kind = 'sys')),
         (select m.joined_at from public.team_members m where m.team_id = t.id and m.user_id = auth.uid()),
         (select public.team_in(m.joined_at) from public.team_members m where m.team_id = t.id and m.user_id = auth.uid())
  from public.teams t
  where exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = auth.uid())
  order by t.created_at;
$$;

-- Moje ekipy: najpierw ustala partię tygodnia tam, gdzie jej jeszcze nie ma, potem zwraca listę.
create or replace function public.team_mine()
returns table (id uuid, name text, crest jsonb, members int, total int, goal smallint, streak int, my_rank smallint, nicks text[], ch_part text, ch_mod text, board jsonb, last_msg bigint, my_joined timestamptz, my_in boolean)
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  for t in select m.team_id from public.team_members m where m.user_id = auth.uid() loop perform public.team_draw(t); perform public.team_touch(t); end loop;
  return query select * from public.team_mine_q();
end $$;

-- Ekipa: dane i członkowie (tylko dla członków). Ranking według treningów w tym tygodniu.
create or replace function public.team_get(p_team uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.teams; w date := public.team_week(); out jsonb;
begin
  if not exists (select 1 from public.team_members m where m.team_id = p_team and m.user_id = me) then return null; end if;
  perform public.team_draw(p_team);
  perform public.team_touch(p_team);
  select * into t from public.teams x where x.id = p_team;
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'crest', t.crest, 'privacy', t.privacy, 'ppg', t.ppg, 'created_at', t.created_at,
    'goal', coalesce((select tw.goal from public.team_weeks tw where tw.team_id = t.id and tw.wk = w), t.ppg),
    'total', coalesce((select tw.total from public.team_weeks tw where tw.team_id = t.id and tw.wk = w), 0),
    'code', case when public.team_perms(t.id, me) & 1 > 0 then t.code end,
    'code_exp', case when public.team_perms(t.id, me) & 1 > 0 then t.code_at + interval '7 days' end,
    'streak', public.team_streak(t.id), 'my_rank', public.team_rank_of(t.id, me), 'my_perms', public.team_perms(t.id, me),
    'ranks', (select coalesce(jsonb_agg(jsonb_build_object('rank', r.rank, 'name', r.name, 'perms', r.perms) order by r.rank), '[]'::jsonb)
                from public.team_ranks r where r.team_id = t.id),
    'syms', (select coalesce(jsonb_agg(s.sym), '[]'::jsonb) from public.team_syms s where s.team_id = t.id),
    'ch', (select jsonb_build_object('part', c.part, 'mod', c.mod, 'at', c.at, 'by_nick', (select p.nick from public.profiles p where p.user_id = c.by_user))
             from public.team_ch c where c.team_id = t.id and c.wk = w),
    'pts', (select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'pts', x.pts, 'd', x.d)), '[]'::jsonb)
              from public.team_pts x where x.team_id = t.id and x.wk = w),
    'prev', (select jsonb_build_object('wk', c.wk, 'part', c.part, 'mod', c.mod,
               'top', (select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'nick', p.nick, 'av', p.av, 'lvl', p.lvl, 'pts', x.pts, 'd', x.d) order by x.pts desc, x.at), '[]'::jsonb)
                         from public.team_pts x join public.profiles p on p.user_id = x.user_id where x.team_id = t.id and x.wk = c.wk and x.pts > 0))
             from public.team_ch c where c.team_id = t.id and c.wk = w - 7),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'nick', p.nick, 'lvl', p.lvl, 'strk', p.strk, 'av', p.av,
        'wk', public.team_contrib(m.joined_at, m.wk0, p.wk, p.wkd), 'late', not public.team_in(m.joined_at),
        'rank', public.team_rank_of(t.id, p.user_id), 'joined_at', m.joined_at,
        'pts_sum', (select coalesce(sum(x.pts), 0) from public.team_pts x where x.team_id = t.id and x.user_id = p.user_id
                      and x.wk >= date_trunc('week', m.joined_at at time zone 'Europe/Warsaw')::date),
        'friend', exists (select 1 from public.friendships f where f.a = least(me, p.user_id) and f.b = greatest(me, p.user_id) and f.status = 'accepted'),
        'pending', exists (select 1 from public.friendships f where f.a = least(me, p.user_id) and f.b = greatest(me, p.user_id) and f.status = 'pending'))
        order by public.team_contrib(m.joined_at, m.wk0, p.wk, p.wkd) desc, m.rank desc, m.joined_at), '[]'::jsonb)
      from public.team_members m join public.profiles p on p.user_id = m.user_id where m.team_id = t.id),
    'requests', case when public.team_perms(t.id, me) & 1 > 0 then
      (select coalesce(jsonb_agg(jsonb_build_object('user_id', q.user_id, 'nick', p.nick, 'lvl', p.lvl, 'at', q.at) order by q.at), '[]'::jsonb)
         from public.team_requests q join public.profiles p on p.user_id = q.user_id where q.team_id = t.id and q.kind = 'ask') end,
    'invited', case when public.team_perms(t.id, me) & 1 > 0 then
      (select coalesce(jsonb_agg(jsonb_build_object('user_id', q.user_id, 'nick', p.nick, 'lvl', p.lvl, 'at', q.at) order by q.at), '[]'::jsonb)
         from public.team_requests q join public.profiles p on p.user_id = q.user_id where q.team_id = t.id and q.kind = 'invite') end
  ) into out;
  return out;
end $$;

-- Wejście do ekipy (wspólne dla kodu, zaproszenia i przyjętej prośby).
create or replace function public.team_add(p_team uuid, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  -- blokady do końca transakcji: jednoczesne dołączanie nie przekroczy 10 osób ani jednej ekipy na osobę
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('team_user:' || p_user::text, 0));
  perform 1 from public.teams t where t.id = p_team for update;
  if exists (select 1 from public.team_members m where m.team_id = p_team and m.user_id = p_user) then return 'already'; end if;
  if (select count(*) from public.team_members m where m.team_id = p_team) >= 10 then return 'full'; end if;
  if exists (select 1 from public.team_members m where m.user_id = p_user) then return 'limit'; end if;
  insert into public.team_members (team_id, user_id, rank, wk0)
    select p_team, p_user, 0, case when p.wkd = public.team_week() then coalesce(p.wk, 0) else 0 end from public.profiles p where p.user_id = p_user;
  delete from public.team_requests q where q.user_id = p_user;
  perform public.team_sys(p_team, p_user, 'join');
  perform public.team_touch(p_team);
  return 'joined';
end $$;

-- Dołączenie kodem albo linkiem z kodem.
create or replace function public.team_join(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t uuid; r text;
begin
  if me is null then return jsonb_build_object('r', 'auth'); end if;
  if not exists (select 1 from public.profiles p where p.user_id = me) then return jsonb_build_object('r', 'noprofile'); end if;
  if p_code is null or char_length(p_code) > 12 then return jsonb_build_object('r', 'notfound'); end if;
  delete from public.team_log l where l.user_id = me and l.at < now() - interval '1 day';
  if (select count(*) from public.team_log l where l.user_id = me and l.at > now() - interval '1 hour') >= 20 then return jsonb_build_object('r', 'slow'); end if;
  insert into public.team_log (user_id) values (me);
  select x.id into t from public.teams x where x.code = upper(btrim(p_code));
  if t is null then return jsonb_build_object('r', 'notfound'); end if;
  if (select x.code_at from public.teams x where x.id = t) < now() - interval '7 days' then return jsonb_build_object('r', 'expired'); end if;
  r := public.team_add(t, me);
  return jsonb_build_object('r', r, 'id', t);
end $$;

-- Zaproszenie znajomego do ekipy (uprawnienie 1).
create or replace function public.team_invite(p_team uuid, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if public.team_perms(p_team, me) & 1 = 0 then return 'perm'; end if;
  if not exists (select 1 from public.friendships f where f.a = least(me, p_user) and f.b = greatest(me, p_user) and f.status = 'accepted') then return 'notfriend'; end if;
  if exists (select 1 from public.team_members m where m.team_id = p_team and m.user_id = p_user) then return 'already'; end if;
  if (select count(*) from public.team_requests q where q.team_id = p_team and q.kind = 'invite') >= 20 then return 'limit'; end if;
  insert into public.team_requests (team_id, user_id, kind, by_user) values (p_team, p_user, 'invite', me)
    on conflict (team_id, user_id) do update set kind = 'invite', by_user = me, at = now();
  return 'sent';
end $$;

-- Prośba o dołączenie do ekipy „na prośbę” (widocznej dla znajomych jej członków).
create or replace function public.team_ask(p_team uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.teams t where t.id = p_team and t.privacy = 'request') then return 'notfound'; end if;
  if not exists (select 1 from public.profiles p where p.user_id = me) then return 'noprofile'; end if;
  if exists (select 1 from public.team_members m where m.team_id = p_team and m.user_id = me) then return 'already'; end if;
  if exists (select 1 from public.team_members m where m.user_id = me) then return 'limit'; end if;
  if exists (select 1 from public.team_requests q where q.team_id = p_team and q.user_id = me and q.kind = 'invite') then
    return public.team_add(p_team, me);
  end if;
  if (select count(*) from public.team_requests q where q.user_id = me and q.kind = 'ask') >= 5 then return 'limit'; end if;
  insert into public.team_requests (team_id, user_id, kind) values (p_team, me, 'ask') on conflict do nothing;
  return 'sent';
end $$;

-- Odpowiedź na prośbę (uprawnienie 1).
create or replace function public.team_answer(p_team uuid, p_user uuid, p_ok boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if public.team_perms(p_team, auth.uid()) & 1 = 0 then return 'perm'; end if;
  if not exists (select 1 from public.team_requests q where q.team_id = p_team and q.user_id = p_user and q.kind = 'ask') then return 'notfound'; end if;
  if p_ok then return public.team_add(p_team, p_user); end if;
  delete from public.team_requests q where q.team_id = p_team and q.user_id = p_user;
  return 'declined';
end $$;

-- Cofnięcie zaproszenia (uprawnienie 1).
create or replace function public.team_uninvite(p_team uuid, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if public.team_perms(p_team, auth.uid()) & 1 = 0 then return 'perm'; end if;
  delete from public.team_requests q where q.team_id = p_team and q.user_id = p_user and q.kind = 'invite';
  return 'ok';
end $$;

-- Moje zaproszenia do ekip.
create or replace function public.team_invites()
returns table (team_id uuid, name text, crest jsonb, members int, by_nick text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.crest, (select count(*)::int from public.team_members m where m.team_id = t.id), p.nick, q.at
  from public.team_requests q join public.teams t on t.id = q.team_id left join public.profiles p on p.user_id = q.by_user
  where q.user_id = auth.uid() and q.kind = 'invite' order by q.at desc;
$$;

create or replace function public.team_invite_answer(p_team uuid, p_ok boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.team_requests q where q.team_id = p_team and q.user_id = auth.uid() and q.kind = 'invite') then return 'notfound'; end if;
  if p_ok then return public.team_add(p_team, auth.uid()); end if;
  delete from public.team_requests q where q.team_id = p_team and q.user_id = auth.uid();
  return 'declined';
end $$;

-- Ekipy „na prośbę”, w których są moi znajomi (do odkrycia na liście ekip).
create or replace function public.team_discover()
returns table (id uuid, name text, crest jsonb, members int, friends text[], asked boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.crest, (select count(*)::int from public.team_members m where m.team_id = t.id),
         array(select p.nick from public.team_members m join public.profiles p on p.user_id = m.user_id
                join public.friendships f on f.status = 'accepted' and f.a = least(auth.uid(), m.user_id) and f.b = greatest(auth.uid(), m.user_id)
                where m.team_id = t.id limit 3),
         exists (select 1 from public.team_requests q where q.team_id = t.id and q.user_id = auth.uid())
  from public.teams t
  where t.privacy = 'request'
    and not exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = auth.uid())
    and exists (select 1 from public.team_members m join public.friendships f on f.status = 'accepted'
                 and f.a = least(auth.uid(), m.user_id) and f.b = greatest(auth.uid(), m.user_id) where m.team_id = t.id)
  limit 20;
$$;

-- Wszystkie ekipy otwarte na prośby i moja: średnia treningów na osobę w tym tygodniu.
create or replace function public.team_all()
returns table (id uuid, name text, crest jsonb, members int, avg numeric, mine boolean, asked boolean, friends text[])
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.crest, s.n, round(s.tot::numeric / greatest(s.n, 1), 1),
         exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = auth.uid()),
         exists (select 1 from public.team_requests q where q.team_id = t.id and q.user_id = auth.uid() and q.kind = 'ask'),
         array(select p.nick from public.team_members m join public.profiles p on p.user_id = m.user_id
                join public.friendships f on f.status = 'accepted' and f.a = least(auth.uid(), m.user_id) and f.b = greatest(auth.uid(), m.user_id)
                where m.team_id = t.id limit 3)
  from public.teams t
  cross join lateral (select count(*)::int as n, coalesce(sum(p.wk) filter (where p.wkd = public.team_week()), 0)::int as tot
                        from public.team_members m join public.profiles p on p.user_id = m.user_id where m.team_id = t.id) s
  where t.privacy = 'request' or exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = auth.uid())
  order by 5 desc, s.n desc, t.created_at
  limit 50;
$$;

-- Zmiany ekipy: nazwa i herb (uprawnienie 16), cel (2), prywatność (tylko Herszt).
create or replace function public.team_update(p_team uuid, p_name text, p_crest jsonb, p_goal int, p_privacy text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); pm smallint := public.team_perms(p_team, me);
begin
  if public.team_rank_of(p_team, me) is null then return 'perm'; end if;
  if p_name is not null or p_crest is not null then
    if pm & 16 = 0 then return 'perm'; end if;
    if p_name is not null then
      p_name := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
      if p_name !~ '^[[:alnum:] _.!&-]{3,24}$' then return 'name'; end if;
      if exists (select 1 from public.teams x where lower(x.name) = lower(p_name) and x.id <> p_team) then return 'taken'; end if;
      update public.teams set name = p_name where id = p_team;
    end if;
    if p_crest is not null then
      if not public.team_crest_ok(p_team, p_crest) then return 'crest'; end if;
      update public.teams set crest = p_crest where id = p_team;
    end if;
  end if;
  if p_goal is not null then
    if pm & 2 = 0 then return 'perm'; end if;
    if p_goal < 1 or p_goal > 7 then return 'goal'; end if;
    update public.teams set ppg = p_goal where id = p_team;
    perform public.team_touch(p_team);
  end if;
  if p_privacy is not null then
    if public.team_rank_of(p_team, me) <> 4 then return 'perm'; end if;
    if p_privacy not in ('invite', 'request') then return 'privacy'; end if;
    update public.teams set privacy = p_privacy where id = p_team;
  end if;
  return 'ok';
end $$;

-- Zaproszenie do znajomych osoby z tej samej ekipy (bez wymiany kodów).
create or replace function public.team_friend(p_team uuid, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.friendships;
begin
  if p_user = me or public.team_rank_of(p_team, me) is null or public.team_rank_of(p_team, p_user) is null or public.blocked(me, p_user) then return 'notfound'; end if;
  select * into r from public.friendships f where f.a = least(me, p_user) and f.b = greatest(me, p_user);
  if found then
    if r.status = 'accepted' then return 'already'; end if;
    if r.requester = me then return 'pending'; end if;
    update public.friendships set status = 'accepted' where a = r.a and b = r.b;
    return 'accepted';
  end if;
  if (select count(*) from public.friendships f where f.requester = me and f.status = 'pending') >= 30 then return 'limit'; end if;
  if (select count(*) from public.friendships f where me in (f.a, f.b)) >= 200 then return 'limit'; end if;
  insert into public.friendships (a, b, requester) values (least(me, p_user), greatest(me, p_user), me);
  return 'sent';
end $$;

-- Nowy kod (stary przestaje działać), uprawnienie 1.
create or replace function public.team_new_code(p_team uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if public.team_perms(p_team, auth.uid()) & 1 = 0 then return null; end if;
  c := public.team_code(); update public.teams set code = c, code_at = now() where id = p_team; return c;
end $$;

-- Nadanie rangi: uprawnienie 64, tylko osobie z niższą rangą i tylko rangę niższą od własnej.
-- Herszt może przekazać ekipę (ranga 4): sam zostaje Trenerem.
create or replace function public.team_set_rank(p_team uuid, p_user uuid, p_rank int) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine smallint := public.team_rank_of(p_team, me); theirs smallint := public.team_rank_of(p_team, p_user);
begin
  if mine is null or theirs is null or p_user = me then return 'perm'; end if;
  if p_rank = 4 then
    if mine <> 4 then return 'perm'; end if;
    update public.team_members set rank = 3 where team_id = p_team and user_id = me;
    update public.team_members set rank = 4 where team_id = p_team and user_id = p_user;
    perform public.team_sys(p_team, p_user, 'rank:4');
    return 'ok';
  end if;
  if p_rank < 0 or p_rank > 3 then return 'rank'; end if;
  if public.team_perms(p_team, me) & 64 = 0 or theirs >= mine or p_rank >= mine then return 'perm'; end if;
  update public.team_members set rank = p_rank, rank_at = case when p_rank = 0 then now() else rank_at end
   where team_id = p_team and user_id = p_user;
  if p_rank > theirs then perform public.team_sys(p_team, p_user, 'rank:' || p_rank); end if;
  return 'ok';
end $$;

-- Nazwa i uprawnienia rangi (tylko Herszt). Rangi nie mogą dawać więcej, niż ma ranga wyżej.
create or replace function public.team_rank_cfg(p_team uuid, p_rank int, p_name text, p_perms int) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if public.team_rank_of(p_team, auth.uid()) is distinct from 4::smallint then return 'perm'; end if;
  if p_rank < 0 or p_rank > 3 or p_perms < 0 or p_perms > 127 then return 'rank'; end if;
  p_name := nullif(btrim(coalesce(p_name, '')), '');
  if p_name is not null and p_name !~ '^[[:alnum:] _.-]{2,16}$' then return 'name'; end if;
  insert into public.team_ranks (team_id, rank, name, perms) values (p_team, p_rank, p_name, p_perms)
    on conflict (team_id, rank) do update set name = excluded.name, perms = excluded.perms;
  return 'ok';
end $$;

-- Usunięcie osoby z niższą rangą (uprawnienie 32).
create or replace function public.team_kick(p_team uuid, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if p_user = me or public.team_perms(p_team, me) & 32 = 0
     or coalesce(public.team_rank_of(p_team, p_user), 9) >= coalesce(public.team_rank_of(p_team, me), -1) then return 'perm'; end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
  perform public.team_sys(p_team, p_user, 'kick');
  perform public.team_touch(p_team);
  return 'ok';
end $$;

-- Wyjście z ekipy. Herszt przekazuje ekipę osobie z najwyższą rangą (najdłużej w ekipie). Ostatnia osoba zamyka ekipę.
create or replace function public.team_leave(p_team uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); mine smallint := public.team_rank_of(p_team, me); nxt uuid;
begin
  if mine is null then return 'notmember'; end if;
  delete from public.team_members where team_id = p_team and user_id = me;
  if not exists (select 1 from public.team_members m where m.team_id = p_team) then
    delete from public.teams where id = p_team; return 'closed';
  end if;
  if mine = 4 then
    select m.user_id into nxt from public.team_members m where m.team_id = p_team order by m.rank desc, m.joined_at limit 1;
    update public.team_members set rank = 4 where team_id = p_team and user_id = nxt;
  end if;
  perform public.team_sys(p_team, me, 'leave');
  perform public.team_touch(p_team);
  return 'left';
end $$;

-- Gdy Herszt usunie konto: ekipę przejmuje następna osoba.
create or replace function public.team_members_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nxt uuid;
begin
  if old.rank = 4 and exists (select 1 from public.teams t where t.id = old.team_id) then
    if not exists (select 1 from public.team_members m where m.team_id = old.team_id and m.rank = 4) then
      select m.user_id into nxt from public.team_members m where m.team_id = old.team_id order by m.rank desc, m.joined_at limit 1;
      if nxt is null then delete from public.teams where id = old.team_id;
      else update public.team_members set rank = 4 where team_id = old.team_id and user_id = nxt; end if;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists team_members_owner on public.team_members;
create trigger team_members_owner after delete on public.team_members for each row execute function public.team_members_owner();

revoke all on function public.team_week(), public.profiles_wk(), public.team_def_perms(smallint), public.team_rank_of(uuid, uuid),
  public.team_perms(uuid, uuid), public.team_code(), public.team_crest_ok(uuid, jsonb), public.team_touch(uuid), public.profiles_team_touch(),
  public.team_streak(uuid), public.team_add(uuid, uuid), public.team_members_owner() from public, anon, authenticated;
revoke all on function public.team_create(text, jsonb), public.team_mine(), public.team_get(uuid), public.team_join(text),
  public.team_invite(uuid, uuid), public.team_ask(uuid), public.team_answer(uuid, uuid, boolean), public.team_invites(),
  public.team_invite_answer(uuid, boolean), public.team_discover(), public.team_update(uuid, text, jsonb, int, text),
  public.team_new_code(uuid), public.team_set_rank(uuid, uuid, int), public.team_rank_cfg(uuid, int, text, int),
  public.team_kick(uuid, uuid), public.team_leave(uuid), public.team_friend(uuid, uuid), public.team_uninvite(uuid, uuid), public.team_all() from public, anon;
grant execute on function public.team_create(text, jsonb), public.team_mine(), public.team_get(uuid), public.team_join(text),
  public.team_invite(uuid, uuid), public.team_ask(uuid), public.team_answer(uuid, uuid, boolean), public.team_invites(),
  public.team_invite_answer(uuid, boolean), public.team_discover(), public.team_update(uuid, text, jsonb, int, text),
  public.team_new_code(uuid), public.team_set_rank(uuid, uuid, int), public.team_rank_cfg(uuid, int, text, int),
  public.team_kick(uuid, uuid), public.team_leave(uuid), public.team_friend(uuid, uuid), public.team_uninvite(uuid, uuid), public.team_all() to authenticated;

-- Losowanie: każda ekipa ma partię i bonus ustalone na cały tydzień, zanim ktokolwiek zakręci (animacja w aplikacji tylko je odsłania).
-- Partia inna niż w dwóch poprzednich tygodniach, bonus z rzadkością (55% klasyk, po 15% rekordy i odkrywca, 10% razem, 5% złoty).
create or replace function public.team_draw(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare w date := public.team_week(); v_part text; v_mod text; r float8;
begin
  if exists (select 1 from public.team_ch x where x.team_id = p_team and x.wk = w) then return; end if;
  select p into v_part from unnest(array['klata', 'plecy', 'barki', 'rece', 'nogi', 'tyl', 'brzuch']) p
    where p not in (select x.part from public.team_ch x where x.team_id = p_team and x.wk >= w - 14 and x.wk < w) order by random() limit 1;
  r := random();
  v_mod := case when r < .55 then 'klasyk' when r < .70 then 'rekordy' when r < .85 then 'odkrywca' when r < .95 then 'razem' else 'zloty' end;
  insert into public.team_ch (team_id, wk, part, mod) values (p_team, w, v_part, v_mod) on conflict do nothing;
end $$;

create or replace function public.team_spin(p_team uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.team_ch;
begin
  if public.team_rank_of(p_team, me) is null then return null; end if;
  perform public.team_draw(p_team);
  select * into c from public.team_ch x where x.team_id = p_team and x.wk = public.team_week();
  return jsonb_build_object('part', c.part, 'mod', c.mod, 'at', c.at);
end $$;

-- Czat: wysłanie wiadomości (najwyżej 15 na minutę), odczyt nowszych niż ostatnio widziana, usuwanie.
create or replace function public.team_say(p_team uuid, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v bigint;
begin
  if public.team_rank_of(p_team, me) is null then raise exception 'perm' using errcode = 'P0001'; end if;
  p_body := btrim(regexp_replace(coalesce(p_body, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]', '', 'g'));
  if char_length(p_body) < 1 then raise exception 'empty' using errcode = 'P0001'; end if;
  if char_length(p_body) > 500 then raise exception 'long' using errcode = 'P0001'; end if;
  if (select count(*) from public.team_msgs x where x.user_id = me and x.kind = 'msg' and x.at > now() - interval '1 minute') >= 15 then raise exception 'slow' using errcode = 'P0001'; end if;
  insert into public.team_msgs (team_id, user_id, body) values (p_team, me, p_body) returning id into v;
  delete from public.team_msgs x where x.team_id = p_team and x.at < now() - interval '90 days';
  return v;
end $$;

create or replace function public.team_chat(p_team uuid, p_after bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.team_rank_of(p_team, auth.uid()) is null then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'u', z.user_id, 'n', p.nick, 'av', p.av, 'k', z.kind, 'b', z.body, 'at', z.at) order by z.id), '[]'::jsonb)
    from (select * from public.team_msgs x where x.team_id = p_team and x.id > coalesce(p_after, 0)
        and (x.kind <> 'msg' or (not exists (select 1 from public.blocks k where k.src = auth.uid() and k.dst = x.user_id) and not public.content_hidden('msg', x.id, x.user_id)))
      order by x.id desc limit 80) z
    left join public.profiles p on p.user_id = z.user_id);
end $$;

-- Usuwa autor albo osoba z uprawnieniem 4 (pilnuje czatu) i wyższą rangą niż autor.
create or replace function public.team_msg_del(p_team uuid, p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); a uuid; k text;
begin
  select x.user_id, x.kind into a, k from public.team_msgs x where x.id = p_id and x.team_id = p_team;
  if not found or k <> 'msg' then return 'notfound'; end if;
  if a is distinct from me and (public.team_perms(p_team, me) & 4 = 0 or coalesce(public.team_rank_of(p_team, a), -1) >= coalesce(public.team_rank_of(p_team, me), -1)) then return 'perm'; end if;
  delete from public.team_msgs where id = p_id;
  return 'ok';
end $$;
revoke all on function public.team_say(uuid, text), public.team_chat(uuid, bigint), public.team_msg_del(uuid, bigint) from public, anon;
grant execute on function public.team_say(uuid, text), public.team_chat(uuid, bigint), public.team_msg_del(uuid, bigint) to authenticated;

-- Zapis punktów: tylko członek, tylko w tygodniu z wylosowaną partią, najwyżej +150 na jeden zapis.
create or replace function public.team_score(p_team uuid, p_pts int, p_d jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); w date := public.team_week(); old int; v int;
begin
  if public.team_rank_of(p_team, me) is null then return null; end if;
  if not public.team_in((select m.joined_at from public.team_members m where m.team_id = p_team and m.user_id = me)) then return null; end if;
  perform public.team_draw(p_team);
  if p_d is not null and (jsonb_typeof(p_d) <> 'object' or octet_length(p_d::text) > 300) then p_d := null; end if;
  select x.pts into old from public.team_pts x where x.team_id = p_team and x.wk = w and x.user_id = me;
  v := greatest(0, least(coalesce(p_pts, 0), 400, coalesce(old, 0) + 150));
  insert into public.team_pts (team_id, wk, user_id, pts, d, at) values (p_team, w, me, v, p_d, now())
    on conflict (team_id, wk, user_id) do update set pts = excluded.pts, d = excluded.d, at = now();
  return v;
end $$;
revoke all on function public.team_draw(uuid), public.team_mine_q(), public.team_sys(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.team_contrib(timestamptz, smallint, smallint, date) from public, anon, authenticated;
revoke all on function public.team_spin(uuid), public.team_score(uuid, int, jsonb) from public, anon;
grant execute on function public.team_spin(uuid), public.team_score(uuid, int, jsonb) to authenticated;

-- Aktywność: wpisy okolicznościowe (Król partii). Ta sama funkcja co w feed.sql, tu z obsługą pola occ.
create or replace function public.feed_valid(d jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare v jsonb; n int;
begin
  if jsonb_typeof(d) <> 'object' then return false; end if;
  if d ? 'occ' then
    -- 4.16: wpis okolicznościowy (Król partii w ekipie): tylko pole occ z krótkim opisem
    v := d->'occ';
    if exists (select 1 from jsonb_object_keys(d) x where x <> 'occ') or jsonb_typeof(v) <> 'object' or octet_length(v::text) > 400 then return false; end if;
    if exists (select 1 from jsonb_object_keys(v) x where x not in ('k', 'p', 't', 'pts', 'c')) then return false; end if;
    if (v->>'k') is distinct from 'king' or coalesce(v->>'p', '') !~ '^[a-z]{3,10}$' or jsonb_typeof(v->'pts') <> 'number'
       or (v->>'pts')::numeric not between 0 and 1000 or char_length(coalesce(v->>'t', '')) not between 3 and 24 or jsonb_typeof(v->'c') <> 'object' then return false; end if;
    return true;
  end if;
  if exists (select 1 from jsonb_object_keys(d) x where x not in ('min', 'sets', 'vol', 'ex', 'prs')) then return false; end if;
  if jsonb_typeof(d->'min') <> 'number' or (d->>'min')::numeric not between 0 and 600 then return false; end if;
  if jsonb_typeof(d->'sets') <> 'number' or (d->>'sets')::numeric not between 0 and 200 then return false; end if;
  if jsonb_typeof(d->'vol') <> 'number' or (d->>'vol')::numeric not between 0 and 200000 then return false; end if;
  if jsonb_typeof(d->'ex') <> 'array' or jsonb_typeof(d->'prs') <> 'array' then return false; end if;
  select count(*) into n from jsonb_array_elements(d->'ex'); if n > 30 then return false; end if;
  for v in select * from jsonb_array_elements(d->'ex') loop
    if jsonb_typeof(v) <> 'object' or exists (select 1 from jsonb_object_keys(v) x where x not in ('i', 'kg', 'r', 'n')) then return false; end if;
    if jsonb_typeof(v->'i') <> 'string' or (v->>'i') !~ '^[a-z][a-z0-9_]{0,39}$' then return false; end if;
    if jsonb_typeof(v->'kg') <> 'number' or (v->>'kg')::numeric not between 0 and 600 then return false; end if;
    if jsonb_typeof(v->'r') <> 'number' or (v->>'r')::numeric not between 0 and 3600 then return false; end if;
    if jsonb_typeof(v->'n') <> 'number' or (v->>'n')::numeric not between 0 and 50 then return false; end if;
  end loop;
  select count(*) into n from jsonb_array_elements(d->'prs'); if n > 30 then return false; end if;
  if exists (select 1 from jsonb_array_elements(d->'prs') p where jsonb_typeof(p) <> 'string' or (p #>> '{}') !~ '^[a-z][a-z0-9_]{0,39}$') then return false; end if;
  return true;
end $$;

-- Wpis Króla w Aktywności: tylko prawdziwy zwycięzca wyzwania z poprzedniego tygodnia; nazwę, punkty i herb wpisuje baza.
create or replace function public.posts_king() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o jsonb := new.data->'occ'; n text; c jsonb; v int;
begin
  if o is null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.data->'occ' is null then raise exception 'king' using errcode = 'P0001'; end if;
    new.data := old.data; return new;
  end if;
  select t.name, t.crest, x.pts into n, c, v
    from public.team_pts x join public.teams t on t.id = x.team_id
    join public.team_ch h on h.team_id = x.team_id and h.wk = x.wk
   where x.user_id = new.user_id and x.wk = public.team_week() - 7 and x.pts > 0 and h.part = o->>'p' and t.name = o->>'t'
     and x.pts = (select max(y.pts) from public.team_pts y where y.team_id = x.team_id and y.wk = x.wk) limit 1;
  if n is null then raise exception 'king' using errcode = 'P0001'; end if;
  new.data := jsonb_build_object('occ', jsonb_build_object('k', 'king', 'p', o->>'p', 't', n, 'pts', v, 'c', c));
  return new;
end $$;
drop trigger if exists posts_king on public.posts;
create trigger posts_king before insert or update on public.posts for each row execute function public.posts_king();
revoke all on function public.posts_king() from public, anon, authenticated;

-- Tytuły Króla na profilu: ostatni zwycięzca danej partii w ekipie nosi tytuł, dopóki ktoś inny nie wygra tej samej partii.
-- Tydzień bez punktów nikogo nie strąca. Tytuł znika z profilu, gdy Król odejdzie z ekipy. Nazwę ekipy widzi tylko on, jego znajomi i ekipa.
create or replace function public.prof_titles(p_user uuid)
returns table (part text, wk date, pts smallint, team text)
language sql stable security definer set search_path = '' as $$
  select k.part, k.wk, k.pts,
         case when p_user = auth.uid()
                or exists (select 1 from public.team_members v where v.team_id = k.team_id and v.user_id = auth.uid())
                or exists (select 1 from public.friendships f where f.a = least(p_user, auth.uid()) and f.b = greatest(p_user, auth.uid()) and f.status = 'accepted')
              then t.name end
    from (select distinct on (c.team_id, c.part) c.team_id, c.part, c.wk, x.user_id, x.pts
            from public.team_members m
            join public.team_ch c on c.team_id = m.team_id and c.wk < public.team_week()
            join public.team_pts x on x.team_id = c.team_id and x.wk = c.wk and x.pts > 0
           where m.user_id = p_user
           order by c.team_id, c.part, c.wk desc, x.pts desc, x.at) k
    join public.teams t on t.id = k.team_id
   where k.user_id = p_user and auth.uid() is not null
     and not exists (select 1 from public.blocks b where b.src = p_user and b.dst = auth.uid())
   order by k.wk desc, k.part;
$$;
revoke all on function public.prof_titles(uuid) from public, anon;
grant execute on function public.prof_titles(uuid) to authenticated;

-- „Możesz znać” (5.2). Osoby z moich ekip (i tak się widzimy) oraz znajomi znajomych, ale tylko gdy obie strony
-- włączyły podpowiedzi. Bez zablokowanych, obecnych znajomych i czekających zaproszeń.
create or replace function public.people_pool(p_me uuid) returns table (user_id uuid, mutual int, team text)
language sql stable security definer set search_path = '' as $$
  with fr as (select case when f.a = p_me then f.b else f.a end u from public.friendships f where p_me in (f.a, f.b) and f.status = 'accepted'),
  any_f as (select case when f.a = p_me then f.b else f.a end u from public.friendships f where p_me in (f.a, f.b)),
  fof as (
    select z.u, count(*)::int n from (
      select case when f.a = fr.u then f.b else f.a end u from fr join public.friendships f on fr.u in (f.a, f.b) and f.status = 'accepted') z
    group by z.u),
  tm as (select m.user_id u, min(t.name) team from public.team_members me join public.team_members m on m.team_id = me.team_id
           join public.teams t on t.id = m.team_id where me.user_id = p_me group by m.user_id),
  c as (select coalesce(fof.u, tm.u) u, fof.n, tm.team from fof full join tm on tm.u = fof.u)
  select c.u,
         case when o.sug and (select x.sug from public.profiles x where x.user_id = p_me) then coalesce(c.n, 0) else 0 end, c.team
  from c join public.profiles o on o.user_id = c.u
  where c.u <> p_me and c.u not in (select u from any_f) and not public.blocked(p_me, c.u)
    and (c.team is not null or (o.sug and (select x.sug from public.profiles x where x.user_id = p_me)));
$$;
create or replace function public.people_maybe() returns table (user_id uuid, nick text, lvl smallint, strk smallint, mutual int, team text)
language sql stable security definer set search_path = '' as $$
  select o.user_id, o.nick, o.lvl, o.strk, q.mutual, q.team
  from public.people_pool(auth.uid()) q join public.profiles o on o.user_id = q.user_id
  order by q.mutual desc, (q.team is not null) desc, o.nick limit 30;
$$;
-- Zaproszenie z podpowiedzi: działa tylko dla osoby, którą naprawdę mam w podpowiedziach.
create or replace function public.people_ask(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.friendships;
begin
  if me is null then return 'auth'; end if;
  select * into r from public.friendships f where f.a = least(me, p_user) and f.b = greatest(me, p_user);
  if found then
    if r.status = 'accepted' then return 'already'; end if;
    if r.requester = me then return 'pending'; end if;
    update public.friendships set status = 'accepted' where a = r.a and b = r.b;
    return 'accepted';
  end if;
  if not exists (select 1 from public.people_pool(me) q where q.user_id = p_user) then return 'notfound'; end if;
  if (select count(*) from public.friendships f where f.requester = me and f.status = 'pending') >= 30 then return 'limit'; end if;
  if (select count(*) from public.friendships f where me in (f.a, f.b)) >= 200 then return 'limit'; end if;
  insert into public.friendships (a, b, requester) values (least(me, p_user), greatest(me, p_user), me) on conflict do nothing;
  return 'sent';
end $$;
revoke all on function public.people_pool(uuid) from public, anon, authenticated;
revoke all on function public.people_maybe(), public.people_ask(uuid) from public, anon;
grant execute on function public.people_maybe(), public.people_ask(uuid) to authenticated;

-- Powiadomienia push ekipy (rodzaj 'team'): nowa osoba i zrobiony cel tygodnia. Bez push.sql nic nie wysyłają.
create or replace function public.team_push(p_team uuid, p_skip uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if to_regprocedure('public.push_send(uuid,text,text,text,text)') is null then return; end if;
  for u in select m.user_id from public.team_members m where m.team_id = p_team and m.user_id is distinct from p_skip loop
    perform public.push_send(u, 'team', p_title, p_body, '#znajomi');
  end loop;
exception when others then return;
end $$;
create or replace function public.team_on_join() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'sys' and new.body = 'join' then
    perform public.team_push(new.team_id, new.user_id, 'Nowa osoba w ekipie',
      coalesce((select p.nick from public.profiles p where p.user_id = new.user_id), 'Ktoś') || ' dołącza do ' || (select t.name from public.teams t where t.id = new.team_id) || '.');
  end if;
  return null;
end $$;
drop trigger if exists team_on_join on public.team_msgs;
create trigger team_on_join after insert on public.team_msgs for each row execute function public.team_on_join();
create or replace function public.team_on_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.wk = public.team_week() and new.total >= new.goal and (tg_op = 'INSERT' or old.total < old.goal) then
    perform public.team_push(new.team_id, auth.uid(), 'Cel ekipy zrobiony!',
      (select t.name from public.teams t where t.id = new.team_id) || ': ' || new.total || ' z ' || new.goal || ' treningów w tym tygodniu.');
  end if;
  return null;
end $$;
drop trigger if exists team_on_goal on public.team_weeks;
create trigger team_on_goal after insert or update on public.team_weeks for each row execute function public.team_on_goal();
revoke all on function public.team_push(uuid, uuid, text, text), public.team_on_join(), public.team_on_goal() from public, anon, authenticated;

-- Indeksy pod klucze obce: szybsze listy i usuwanie konta.
create index if not exists team_requests_user on public.team_requests (user_id);
create index if not exists team_pts_user on public.team_pts (user_id);
create index if not exists friendships_b on public.friendships (b);
create index if not exists likes_user on public.likes (user_id);
create index if not exists comments_user on public.comments (user_id);
create index if not exists comments_reply on public.comments (reply_to);

-- Storage: publiczny kubełek na zdjęcia herbów (JPEG do 100 KB), folder ekipy, najwyżej 3 pliki na ekipę.
-- Wgrywa i usuwa osoba z uprawnieniem 16 (herb i nazwa). Na czystym PostgreSQL (testy) ten fragment się pomija.
do $do$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('crests', 'crests', true, 102400, array['image/jpeg'])
      on conflict (id) do update set public = true, file_size_limit = 102400, allowed_mime_types = array['image/jpeg'];
    create or replace function public.team_crest_can(p_name text, p_new boolean) returns boolean
      language plpgsql stable security definer set search_path = '' as $f$
      declare t uuid;
      begin
        if p_name !~ '^[0-9a-f-]{36}/[0-9a-f]{16}\.jpg$' then return false; end if;
        t := split_part(p_name, '/', 1)::uuid;
        if public.team_perms(t, auth.uid()) & 16 = 0 then return false; end if;
        if p_new and (select count(*) from storage.objects o where o.bucket_id = 'crests' and o.name like t::text || '/%') >= 3 then return false; end if;
        return true;
      exception when invalid_text_representation then return false;
      end $f$;
    revoke all on function public.team_crest_can(text, boolean) from public, anon;
    grant execute on function public.team_crest_can(text, boolean) to authenticated;
    drop policy if exists "crests_ins" on storage.objects;
    drop policy if exists "crests_sel" on storage.objects;
    drop policy if exists "crests_del" on storage.objects;
    create policy "crests_ins" on storage.objects for insert to authenticated
      with check (bucket_id = 'crests' and public.team_crest_can(name, true));
    create policy "crests_sel" on storage.objects for select to authenticated
      using (bucket_id = 'crests' and public.team_crest_can(name, false));
    create policy "crests_del" on storage.objects for delete to authenticated
      using (bucket_id = 'crests' and public.team_crest_can(name, false));
  end if;
end
$do$;
