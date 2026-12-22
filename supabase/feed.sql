-- Forge 4.3: aktywność znajomych (treningi na profilu, reakcje, komentarze, od 5.1 zdjęcia dla znajomych).
-- Wklej całość w Supabase → SQL Editor → New query → Run (po schema.sql i friends.sql). Można uruchamiać wielokrotnie.
--
-- Zasady:
--  * post to podsumowanie treningu (bez masy ciała, pomiarów i notatek do ćwiczeń); zdjęcie tylko, gdy ktoś sam je udostępni,
--  * widoczność: 'me' (tylko ja) albo 'friends' (zaakceptowani znajomi). Nie ma postów publicznych,
--  * posty i serduszka czyta się wyłącznie przez funkcje poniżej, które sprawdzają znajomość,
--  * usunięcie konta usuwa posty, serduszka i komentarze (on delete cascade).

-- Kształt danych posta: tylko znane pola i realne liczby.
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

create table if not exists public.posts (
  id         bigint generated always as identity primary key,
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  wkey       text        not null check (char_length(wkey) <= 120),
  at         timestamptz not null,
  vis        text        not null default 'friends' check (vis in ('me', 'friends')),
  title      text        not null check (char_length(title) between 1 and 60),
  note       text        check (note is null or char_length(note) <= 280),
  data       jsonb       not null check (octet_length(data::text) < 8000 and public.feed_valid(data)),
  created_at timestamptz not null default now(),
  unique (user_id, wkey)
);
alter table public.posts drop column if exists photo;
-- zdjęcie posta (5.1): nazwa pliku w zamkniętym kubełku posts. Zdjęcia „tylko ja” zostają na telefonie i tu ich nie ma.
alter table public.posts add column if not exists img text;
alter table public.posts drop constraint if exists posts_img_ok;
alter table public.posts add constraint posts_img_ok check (img is null or img ~ '^[0-9a-f]{16}$');
create index if not exists posts_img_idx on public.posts (user_id, img) where img is not null;
create index if not exists posts_feed_idx on public.posts (at desc);

alter table public.posts enable row level security;
drop policy if exists "posts_own" on public.posts;
create policy "posts_own" on public.posts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.posts from anon, authenticated;
grant select, delete on public.posts to authenticated;
grant insert (wkey, at, vis, title, note, data, img), update (vis, title, note, data, img) on public.posts to authenticated;

-- limity: post nie z przyszłości, najwyżej 15 postów na dobę.
-- Edycja (4.4): tytuł, opis, widoczność i dane treningu (edycja w historii); data i klucz zostają, dane przechodzą tę samą walidację.
create or replace function public.posts_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.user_id := old.user_id; new.wkey := old.wkey; new.at := old.at; new.created_at := old.created_at; return new; end if;
  if new.at > now() + interval '1 hour' or new.at < now() - interval '2 days' then raise exception 'post_time' using errcode = 'P0001'; end if;
  if (select count(*) from public.posts where user_id = new.user_id and created_at > now() - interval '1 day') >= 15 then raise exception 'post_limit' using errcode = 'P0001'; end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists posts_guard on public.posts;
create trigger posts_guard before insert or update on public.posts for each row execute function public.posts_guard();

create table if not exists public.likes (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid   not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (post_id, user_id)
);
-- reakcja: serce (domyślnie, dotknięcie), ogień albo biceps (przytrzymanie)
alter table public.likes add column if not exists kind text not null default 'heart';
alter table public.likes drop constraint if exists likes_kind_ok;
alter table public.likes add constraint likes_kind_ok check (kind in ('heart', 'fire', 'muscle'));
alter table public.likes enable row level security;
revoke all on public.likes from anon, authenticated;

create table if not exists public.comments (
  id      bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid   not null references auth.users (id) on delete cascade,
  body    text   not null check (char_length(btrim(body)) between 1 and 280),
  at      timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, at);
-- odpowiedź na komentarz (4.4)
alter table public.comments add column if not exists reply_to bigint references public.comments (id) on delete set null;
alter table public.comments enable row level security;
revoke all on public.comments from anon, authenticated;

-- czy ja mogę zobaczyć ten post: mój albo znajomego z widocznością 'friends'
create or replace function public.feed_can_see(p public.posts) returns boolean language sql stable security definer set search_path = '' as $$
  select p.user_id = auth.uid() or (p.vis = 'friends' and exists (
    select 1 from public.friendships f where f.status = 'accepted' and f.a = least(auth.uid(), p.user_id) and f.b = greatest(auth.uid(), p.user_id)));
$$;

drop function if exists public.feed_list(timestamptz, uuid, int);
-- Zgłoszenia treści (5.2): post, zdjęcie, komentarz, wiadomość w ekipie. Przeglądasz je w Table Editor (tabela content_reports),
-- razem z treścią z chwili zgłoszenia. Zgłoszona treść znika tylko u zgłaszającego. O reszcie decyduje człowiek: wpisz w kolumnie
-- verdict 'hide', żeby ukryć treść wszystkim poza autorem, albo 'ok', gdy jest w porządku. Nic nie ukrywa się samo.
create table if not exists public.content_reports (
  kind     text        not null check (kind in ('post', 'comment', 'msg')),
  ref      bigint      not null,
  reporter uuid        not null references auth.users (id) on delete cascade,
  target   uuid        not null references auth.users (id) on delete cascade,
  reason   text        not null check (reason in ('abuse', 'sex', 'spam', 'other')),
  body     text,
  at       timestamptz not null default now(),
  primary key (kind, ref, reporter)
);
alter table public.content_reports add column if not exists verdict text check (verdict in ('hide', 'ok'));
create index if not exists content_reports_who on public.content_reports (reporter, at);
create index if not exists content_reports_target on public.content_reports (target);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;

create or replace function public.content_hidden(p_kind text, p_ref bigint, p_author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_author is distinct from auth.uid() and (
    exists (select 1 from public.content_reports r where r.kind = p_kind and r.ref = p_ref and r.reporter = auth.uid())
    or exists (select 1 from public.content_reports r where r.kind = p_kind and r.ref = p_ref and r.verdict = 'hide'));
$$;
revoke all on function public.content_hidden(text, bigint, uuid) from public, anon, authenticated;

-- aktywność: moje posty i posty znajomych, najnowsze najpierw. p_user zawęża do jednej osoby (profil).
create or replace function public.feed_list(p_before timestamptz default null, p_user uuid default null, p_limit int default 20)
returns table (id bigint, user_id uuid, nick text, at timestamptz, vis text, title text, note text, data jsonb, likes int, reacts jsonb, my_react text, mine boolean, comments int, lvl smallint, strk smallint, img text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.user_id, pr.nick, p.at, p.vis, p.title, p.note, p.data,
         (select count(*)::int from public.likes l where l.post_id = p.id),
         coalesce((select jsonb_object_agg(k.kind, k.n) from (select l.kind, count(*) n from public.likes l where l.post_id = p.id group by l.kind) k), '{}'::jsonb),
         (select l.kind from public.likes l where l.post_id = p.id and l.user_id = auth.uid()),
         p.user_id = auth.uid(),
         (select count(*)::int from public.comments c where c.post_id = p.id and not public.blocked(c.user_id, auth.uid()) and not public.content_hidden('comment', c.id, c.user_id)),
         pr.lvl, pr.strk, p.img
  from public.posts p join public.profiles pr on pr.user_id = p.user_id
  where public.feed_can_see(p) and not public.content_hidden('post', p.id, p.user_id)
    and (p_before is null or p.at < p_before)
    and (p_user is null or p.user_id = p_user)
  order by p.at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- reakcja: tylko na post, który widzę. p_kind = null usuwa moją reakcję. Zwraca liczby reakcji.
drop function if exists public.feed_like(bigint, boolean);
create or replace function public.feed_like(p_post bigint, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.posts;
begin
  if auth.uid() is null then raise exception 'auth' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_post;
  if not found or not public.feed_can_see(p) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_kind is null then delete from public.likes where post_id = p_post and user_id = auth.uid();
  elsif p_kind in ('heart', 'fire', 'muscle') then
    insert into public.likes (post_id, user_id, kind) values (p_post, auth.uid(), p_kind)
      on conflict (post_id, user_id) do update set kind = excluded.kind, at = now();
  else raise exception 'kind' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_object_agg(k.kind, k.n) from (select l.kind, count(*) n from public.likes l where l.post_id = p_post group by l.kind) k), '{}'::jsonb);
end $$;

-- komentarze: tylko pod postem, który widzę
drop function if exists public.feed_comments(bigint);
create or replace function public.feed_comments(p_post bigint)
returns table (id bigint, user_id uuid, nick text, body text, at timestamptz, mine boolean, lvl smallint, author boolean, reply_to bigint)
language plpgsql stable security definer set search_path = '' as $$
declare p public.posts;
begin
  select * into p from public.posts where posts.id = p_post;
  if not found or not public.feed_can_see(p) then return; end if;
  return query select c.id, c.user_id, pr.nick, c.body, c.at, (c.user_id = auth.uid() or p.user_id = auth.uid()), pr.lvl, c.user_id = p.user_id, c.reply_to
    from public.comments c join public.profiles pr on pr.user_id = c.user_id where c.post_id = p_post
      and not public.blocked(c.user_id, auth.uid()) and not public.content_hidden('comment', c.id, c.user_id) order by c.at limit 200;
end $$;

drop function if exists public.feed_comment(bigint, text);
drop function if exists public.feed_comment(bigint, text, bigint);
create or replace function public.feed_comment(p_post bigint, p_body text, p_reply bigint default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare p public.posts; nid bigint; b text := btrim(coalesce(p_body, ''));
begin
  if auth.uid() is null then raise exception 'auth' using errcode = 'P0001'; end if;
  if char_length(b) not between 1 and 280 then raise exception 'comment_len' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where user_id = auth.uid()) then raise exception 'noprofile' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_post;
  if not found or not public.feed_can_see(p) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if (select count(*) from public.comments where user_id = auth.uid() and at > now() - interval '1 hour') >= 30 then raise exception 'comment_limit' using errcode = 'P0001'; end if;
  if p_reply is not null and not exists (select 1 from public.comments where id = p_reply and post_id = p_post) then raise exception 'not_found' using errcode = 'P0001'; end if;
  insert into public.comments (post_id, user_id, body, reply_to) values (p_post, auth.uid(), b, p_reply) returning id into nid;
  return nid;
end $$;

-- usunąć może autor komentarza albo autor posta
create or replace function public.feed_uncomment(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  delete from public.comments c using public.posts p
  where c.id = p_id and p.id = c.post_id and auth.uid() in (c.user_id, p.user_id);
$$;

-- Powiadomienia w aplikacji (4.4): reakcje i komentarze innych pod moimi postami oraz odpowiedzi na moje komentarze. Czytam tylko swoje.
create table if not exists public.notif_seen (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
alter table public.notif_seen enable row level security;
revoke all on public.notif_seen from anon, authenticated;
create index if not exists likes_at_idx on public.likes (at desc);

create or replace function public.feed_notifs(p_limit int default 30)
returns table (kind text, post_id bigint, title text, user_id uuid, nick text, lvl smallint, react text, body text, at timestamptz, unread boolean)
language sql stable security definer set search_path = '' as $$
  with seen as (select coalesce((select s.at from public.notif_seen s where s.user_id = auth.uid()), '-infinity'::timestamptz) t),
  n as (
    select 'react'::text k, p.id pid, p.title, l.user_id uid, l.kind rk, null::text b, l.at
      from public.likes l join public.posts p on p.id = l.post_id
      where p.user_id = auth.uid() and l.user_id <> auth.uid()
    union all
    select 'comment', p.id, p.title, c.user_id, null, c.body, c.at
      from public.comments c join public.posts p on p.id = c.post_id
      where p.user_id = auth.uid() and c.user_id <> auth.uid()
    union all
    select 'reply', p.id, p.title, c.user_id, null, c.body, c.at
      from public.comments c join public.comments m on m.id = c.reply_to join public.posts p on p.id = c.post_id
      where m.user_id = auth.uid() and p.user_id <> auth.uid() and c.user_id <> auth.uid()
  )
  select n.k, n.pid, n.title, n.uid, pr.nick, pr.lvl, n.rk, n.b, n.at, n.at > (select t from seen)
  from n join public.profiles pr on pr.user_id = n.uid
  where not public.blocked(n.uid, auth.uid())
  order by n.at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

create or replace function public.feed_seen() returns void
language sql security definer set search_path = '' as $$
  insert into public.notif_seen (user_id, at) values (auth.uid(), now())
  on conflict (user_id) do update set at = now();
$$;

revoke all on function public.feed_comments(bigint), public.feed_comment(bigint, text, bigint), public.feed_uncomment(bigint) from public, anon;
revoke all on function public.feed_notifs(int), public.feed_seen() from public, anon;
grant execute on function public.feed_notifs(int), public.feed_seen() to authenticated;
grant execute on function public.feed_comments(bigint), public.feed_comment(bigint, text, bigint), public.feed_uncomment(bigint) to authenticated;

revoke all on function public.feed_valid(jsonb), public.posts_guard(), public.feed_can_see(public.posts) from public, anon;
revoke all on function public.feed_list(timestamptz, uuid, int), public.feed_like(bigint, text) from public, anon;
grant execute on function public.feed_valid(jsonb), public.feed_can_see(public.posts) to authenticated;
grant execute on function public.feed_list(timestamptz, uuid, int), public.feed_like(bigint, text) to authenticated;

-- Zdjęcia postów: czy zalogowana osoba może otworzyć plik '<autor>/<nazwa>.jpg'.
-- Swoje zawsze, cudze tylko, gdy należy do posta, który widzi (znajomy i widoczność 'friends').
create or replace function public.post_img_can(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare u uuid; k text;
begin
  if auth.uid() is null or p_name is null or p_name !~ '^[0-9a-f-]{36}/[0-9a-f]{16}\.jpg$' then return false; end if;
  u := split_part(p_name, '/', 1)::uuid; k := substr(p_name, 38, 16);
  if u = auth.uid() then return true; end if;
  return exists (select 1 from public.posts p where p.user_id = u and p.img = k and public.feed_can_see(p) and not public.content_hidden('post', p.id, p.user_id));
exception when invalid_text_representation then return false;
end $$;
revoke all on function public.post_img_can(text) from public, anon;
grant execute on function public.post_img_can(text) to authenticated;

-- Zgłoszenie treści, którą widzę. Zapisuje kopię tekstu, żeby usunięcie wpisu nie zacierało śladu.
create or replace function public.content_report(p_kind text, p_ref bigint, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); u uuid; b text; t uuid; p public.posts;
begin
  if me is null then return 'auth'; end if;
  if p_reason is null or p_reason not in ('abuse', 'sex', 'spam', 'other') then return 'reason'; end if;
  if p_kind = 'post' then
    select * into p from public.posts where id = p_ref;
    if not found or not public.feed_can_see(p) then return 'notfound'; end if;
    u := p.user_id; b := p.title || coalesce(E'\n' || p.note, '') || coalesce(E'\nzdjęcie: ' || p.user_id || '/' || p.img || '.jpg', '');
  elsif p_kind = 'comment' then
    select c.user_id, c.body into u, b from public.comments c where c.id = p_ref;
    if not found then return 'notfound'; end if;
    select x.* into p from public.posts x join public.comments c on c.post_id = x.id where c.id = p_ref;
    if not public.feed_can_see(p) then return 'notfound'; end if;
  elsif p_kind = 'msg' and to_regclass('public.team_msgs') is not null then
    select m.user_id, m.body, m.team_id into u, b, t from public.team_msgs m where m.id = p_ref and m.kind = 'msg';
    if not found or not exists (select 1 from public.team_members m where m.team_id = t and m.user_id = me) then return 'notfound'; end if;
  else return 'notfound'; end if;
  if u is null or u = me then return 'self'; end if;
  if (select count(*) from public.content_reports where reporter = me and at > now() - interval '1 day') >= 20 then return 'limit'; end if;
  insert into public.content_reports (kind, ref, reporter, target, reason, body) values (p_kind, p_ref, me, u, p_reason, left(b, 1000))
    on conflict (kind, ref, reporter) do update set reason = excluded.reason;
  return 'ok';
end $$;
revoke all on function public.content_report(text, bigint, text) from public, anon;
grant execute on function public.content_report(text, bigint, text) to authenticated;

-- Storage: zamknięty kubełek (public = false), JPEG do 300 KB, najwyżej 150 zdjęć na osobę i 20 na dobę.
do $do$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('posts', 'posts', false, 307200, array['image/jpeg'])
      on conflict (id) do update set public = false, file_size_limit = 307200, allowed_mime_types = array['image/jpeg'];
    create or replace function public.post_img_room() returns boolean
      language sql stable security definer set search_path = '' as $f$
        select count(*) < 150 and count(*) filter (where o.created_at > now() - interval '1 day') < 20
          from storage.objects o where o.bucket_id = 'posts' and o.name like auth.uid()::text || '/%';
      $f$;
    revoke all on function public.post_img_room() from public, anon;
    grant execute on function public.post_img_room() to authenticated;
    drop policy if exists "posts_ins" on storage.objects;
    drop policy if exists "posts_sel" on storage.objects;
    drop policy if exists "posts_del" on storage.objects;
    create policy "posts_ins" on storage.objects for insert to authenticated
      with check (bucket_id = 'posts' and name ~ ('^' || auth.uid()::text || '/[0-9a-f]{16}\.jpg$') and public.post_img_room());
    create policy "posts_sel" on storage.objects for select to authenticated
      using (bucket_id = 'posts' and public.post_img_can(name));
    create policy "posts_del" on storage.objects for delete to authenticated
      using (bucket_id = 'posts' and name like auth.uid()::text || '/%');
  end if;
end
$do$;
