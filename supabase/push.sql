-- Forge 4.13: powiadomienia push (Firebase Cloud Messaging) przy zamkniętej aplikacji.
-- Uruchom w Supabase (SQL Editor) po friends.sql, feed.sql i live.sql. Bezpieczne do ponownego uruchomienia.
--
-- Jak to działa: zdarzenie w bazie (zaproszenie, komentarz, reakcja, doping) woła funkcję push_send,
-- która przez pg_net wysyła krótką prośbę do funkcji brzegowej „push” (supabase/functions/push).
-- Funkcja brzegowa ma klucz Firebase w sekretach i wysyła powiadomienie na telefony użytkownika.
-- Żadnych kluczy w tym pliku: wspólne hasło między bazą a funkcją leży w Vault (nazwa push_hook_secret).
-- Bez pg_net albo bez sekretu w Vault wszystko działa jak wcześniej, tylko bez powiadomień.

do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net niedostępne, powiadomienia push wyłączone'; end $$;

-- Telefony użytkownika i rodzaje powiadomień, które chce dostawać.
create table if not exists public.push_devices (
  token      text        primary key check (char_length(token) between 20 and 4096),
  user_id    uuid        not null references auth.users (id) on delete cascade,
  kinds      text[]      not null default array['invite','accept','comment','react','cheer','team'],
  updated_at timestamptz not null default now()
);
alter table public.push_devices alter column kinds set default array['invite','accept','comment','react','cheer','team'];
create index if not exists push_devices_user on public.push_devices (user_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;

-- Ostatnie powiadomienie o reakcji na post (najwyżej jedno na post co 10 minut).
create table if not exists public.push_react_log (
  post_id bigint      primary key,
  at      timestamptz not null default now()
);
alter table public.push_react_log enable row level security;
revoke all on public.push_react_log from anon, authenticated;

-- Rejestracja telefonu. Token należy zawsze do zalogowanej osoby; najwyżej 5 telefonów na konto.
create or replace function public.push_reg(p_token text, p_kinds text[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
  k text[] := coalesce((select array_agg(x) from unnest(p_kinds) x where x in ('invite','accept','comment','react','cheer','team')),
                       array['invite','accept','comment','react','cheer','team']);
begin
  if me is null or p_token is null or char_length(p_token) not between 20 and 4096 then return; end if;
  insert into public.push_devices (token, user_id, kinds, updated_at) values (p_token, me, k, now())
    on conflict (token) do update set user_id = me, kinds = k, updated_at = now();
  delete from public.push_devices where user_id = me and token in (
    select token from public.push_devices where user_id = me order by updated_at desc offset 5);
end $$;

create or replace function public.push_unreg(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_devices where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.push_reg(text, text[]) from public, anon;
revoke all on function public.push_unreg(text) from public, anon;
grant execute on function public.push_reg(text, text[]) to authenticated;
grant execute on function public.push_unreg(text) to authenticated;

-- Wysyłka: tylko gdy odbiorca ma telefon z tym rodzajem powiadomień. Błędy nigdy nie blokują zapisu w bazie.
create or replace function public.push_send(p_user uuid, p_kind text, p_title text, p_body text, p_url text default '#znajomi')
returns void language plpgsql security definer set search_path = '' as $$
declare sec text; toks jsonb;
begin
  if p_user is null then return; end if;
  -- telefony odbiorcy z włączonym tym rodzajem: idą w prośbie, funkcja nie musi czytać bazy
  select jsonb_agg(token) into toks from public.push_devices where user_id = p_user and p_kind = any (kinds);
  if toks is null then return; end if;
  if to_regnamespace('net') is null or to_regnamespace('vault') is null then return; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''push_hook_secret'' limit 1' into sec;
  if sec is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://rkwvcngoovbiexqkknyd.supabase.co/functions/v1/push',
          jsonb_build_object('user_id', p_user, 'tokens', toks, 'kind', p_kind, 'title', left(p_title, 80), 'body', left(coalesce(p_body, ''), 160), 'url', p_url),
          jsonb_build_object('Content-Type', 'application/json', 'x-forge-hook', sec,
                             -- klucz publiczny (ten sam co w aplikacji): bramka Supabase wymaga go przy każdym wywołaniu funkcji
                             'apikey', 'sb_publishable_JtBWdOdQne39xM88vDdy9w_YeCDcMim', 'Authorization', 'Bearer sb_publishable_JtBWdOdQne39xM88vDdy9w_YeCDcMim');
exception when others then
  return;
end $$;
revoke all on function public.push_send(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.push_nick(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nick from public.profiles where user_id = p_user), 'Ktoś');
$$;
revoke all on function public.push_nick(uuid) from public, anon, authenticated;

-- Zaproszenie i przyjęcie zaproszenia.
create or replace function public.push_on_friend() returns trigger
language plpgsql security definer set search_path = '' as $$
declare other uuid;
begin
  other := case when new.requester = new.a then new.b else new.a end;
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.push_send(other, 'invite', 'Zaproszenie do znajomych', public.push_nick(new.requester) || ' chce dodać Cię do znajomych.');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform public.push_send(new.requester, 'accept', 'Nowy znajomy', public.push_nick(other) || ' przyjął zaproszenie. Trenujecie razem.');
  end if;
  return new;
end $$;
drop trigger if exists push_on_friend on public.friendships;
create trigger push_on_friend after insert or update on public.friendships for each row execute function public.push_on_friend();

-- Komentarz pod treningiem i odpowiedź na komentarz.
create or replace function public.push_on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare au uuid; ttl text; ru uuid;
begin
  select user_id, title into au, ttl from public.posts where id = new.post_id;
  if new.reply_to is not null then
    select user_id into ru from public.comments where id = new.reply_to;
    if ru is not null and ru <> new.user_id and not public.blocked(ru, new.user_id) then
      perform public.push_send(ru, 'comment', public.push_nick(new.user_id) || ' odpowiedział Ci', new.body);
    end if;
  end if;
  if au is not null and au <> new.user_id and au is distinct from ru and not public.blocked(au, new.user_id) then
    perform public.push_send(au, 'comment', public.push_nick(new.user_id) || ' skomentował „' || coalesce(ttl, 'trening') || '”', new.body);
  end if;
  return new;
end $$;
drop trigger if exists push_on_comment on public.comments;
create trigger push_on_comment after insert on public.comments for each row execute function public.push_on_comment();

-- Reakcja na trening: najwyżej jedno powiadomienie na trening co 10 minut.
create or replace function public.push_on_like() returns trigger
language plpgsql security definer set search_path = '' as $$
declare au uuid; ttl text;
begin
  select user_id, title into au, ttl from public.posts where id = new.post_id;
  if au is null or au = new.user_id then return new; end if;
  if exists (select 1 from public.push_react_log where post_id = new.post_id and at > now() - interval '10 minutes') then return new; end if;
  insert into public.push_react_log (post_id, at) values (new.post_id, now()) on conflict (post_id) do update set at = now();
  perform public.push_send(au, 'react',
    public.push_nick(new.user_id) || ' ' || case new.kind when 'fire' then '🔥' when 'muscle' then '💪' else '❤️' end,
    'Reakcja na „' || coalesce(ttl, 'trening') || '”');
  return new;
end $$;
drop trigger if exists push_on_like on public.likes;
create trigger push_on_like after insert on public.likes for each row execute function public.push_on_like();

-- Doping w trakcie treningu.
create or replace function public.push_on_cheer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.push_send(new.dst, 'cheer', public.push_nick(new.src) || ' Cię dopinguje 🔥', 'Doping w trakcie treningu', '#trening');
  return new;
end $$;
drop trigger if exists push_on_cheer on public.live_cheer_ev;
create trigger push_on_cheer after insert on public.live_cheer_ev for each row execute function public.push_on_cheer();

-- Funkcje wyzwalaczy nie są do wołania z zewnątrz.
revoke all on function public.push_on_friend(), public.push_on_comment(), public.push_on_like(), public.push_on_cheer() from public, anon, authenticated;
