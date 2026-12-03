-- Forge 4.0: znajomi i rankingi.
-- Wklej całość w Supabase → SQL Editor → New query → Run (po schema.sql). Można uruchamiać wielokrotnie.
--
-- Zasady prywatności zapisane w bazie:
--  * profil (nick, kod, statystyki) czyta i zmienia tylko jego właściciel,
--  * znajomych dodaje się wyłącznie kodem, druga osoba musi zaakceptować,
--  * statystyki znajomego widać tylko, gdy obie strony mają włączone udostępnianie,
--  * usunięcie konta usuwa profil i wszystkie znajomości (on delete cascade).

-- Kod do zapraszania: 6 znaków bez mylących liter i cyfr (0/O, 1/I).
create or replace function public.fr_code() returns text language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text := ''; i int;
begin
  for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
  return c;
end $$;

create table if not exists public.profiles (
  user_id    uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  nick       text        not null check (char_length(btrim(nick)) between 2 and 24),
  code       text        not null unique default public.fr_code(),
  share      boolean     not null default false,
  stats      jsonb       check (stats is null or octet_length(stats::text) < 20000),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
drop policy if exists "profiles_own" on public.profiles;
create policy "profiles_own" on public.profiles for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.profiles from anon, authenticated;
grant select, delete on public.profiles to authenticated;
-- kod nadaje baza, użytkownik nie może go zmienić ani podszyć się pod cudzy
grant insert (nick, share, stats), update (nick, share, stats) on public.profiles to authenticated;

create or replace function public.profiles_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.code := old.code; new.user_id := old.user_id; end if;
  if not new.share then new.stats := null; end if;  -- bez zgody nie trzymamy statystyk
  return new;
end $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before insert or update on public.profiles for each row execute function public.profiles_touch();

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

-- Zaproszenie kodem. Jeśli druga osoba już zaprosiła nas, znajomość od razu jest zaakceptowana.
create or replace function public.fr_request(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid; r public.friendships;
begin
  if me is null then return 'auth'; end if;
  if not exists (select 1 from public.profiles where user_id = me) then return 'noprofile'; end if;
  select user_id into other from public.profiles where code = upper(btrim(p_code));
  if other is null then return 'notfound'; end if;
  if other = me then return 'self'; end if;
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
create or replace function public.fr_list()
returns table (user_id uuid, nick text, status text, incoming boolean, share boolean, stats jsonb, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select p.user_id, p.share from public.profiles p where p.user_id = auth.uid())
  select o.user_id, o.nick, f.status, (f.requester <> auth.uid()),
         (f.status = 'accepted' and o.share),
         case when f.status = 'accepted' and o.share and coalesce((select share from me), false) then o.stats end,
         case when f.status = 'accepted' and o.share and coalesce((select share from me), false) then o.updated_at end
  from public.friendships f
  join public.profiles o on o.user_id = case when f.a = auth.uid() then f.b else f.a end
  where auth.uid() in (f.a, f.b);
$$;

revoke all on function public.fr_code() from public, anon;
revoke all on function public.fr_request(text), public.fr_answer(uuid, boolean), public.fr_remove(uuid), public.fr_list() from public, anon;
grant execute on function public.fr_request(text), public.fr_answer(uuid, boolean), public.fr_remove(uuid), public.fr_list() to authenticated;
grant execute on function public.fr_code() to authenticated;
