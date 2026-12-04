-- Forge 4.3: aktywność znajomych (treningi na profilu i serduszka).
-- Wklej całość w Supabase → SQL Editor → New query → Run (po schema.sql i friends.sql). Można uruchamiać wielokrotnie.
--
-- Zasady:
--  * post to podsumowanie treningu (bez masy ciała, pomiarów, zdjęć i notatek do ćwiczeń),
--  * widoczność: 'me' (tylko ja) albo 'friends' (zaakceptowani znajomi). Nie ma postów publicznych,
--  * posty i serduszka czyta się wyłącznie przez funkcje poniżej, które sprawdzają znajomość,
--  * usunięcie konta usuwa posty i serduszka (on delete cascade).

-- Kształt danych posta: tylko znane pola i realne liczby.
create or replace function public.feed_valid(d jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare v jsonb; n int;
begin
  if jsonb_typeof(d) <> 'object' then return false; end if;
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
  photo      boolean     not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, wkey)
);
alter table public.posts add column if not exists photo boolean not null default false;
create index if not exists posts_feed_idx on public.posts (at desc);

alter table public.posts enable row level security;
drop policy if exists "posts_own" on public.posts;
create policy "posts_own" on public.posts for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.posts from anon, authenticated;
grant select, delete on public.posts to authenticated;
grant insert (wkey, at, vis, title, note, data), update (vis, title, note, photo) on public.posts to authenticated;

-- limity: post nie z przyszłości, najwyżej 15 postów na dobę
create or replace function public.posts_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.user_id := old.user_id; new.wkey := old.wkey; new.at := old.at; new.data := old.data; new.created_at := old.created_at; return new; end if;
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
alter table public.likes enable row level security;
revoke all on public.likes from anon, authenticated;

-- czy ja mogę zobaczyć ten post: mój albo znajomego z widocznością 'friends'
create or replace function public.feed_can_see(p public.posts) returns boolean language sql stable security definer set search_path = '' as $$
  select p.user_id = auth.uid() or (p.vis = 'friends' and exists (
    select 1 from public.friendships f where f.status = 'accepted' and f.a = least(auth.uid(), p.user_id) and f.b = greatest(auth.uid(), p.user_id)));
$$;

-- aktywność: moje posty i posty znajomych, najnowsze najpierw. p_user zawęża do jednej osoby (profil).
create or replace function public.feed_list(p_before timestamptz default null, p_user uuid default null, p_limit int default 20)
returns table (id bigint, user_id uuid, nick text, at timestamptz, vis text, title text, note text, data jsonb, photo boolean, likes int, liked boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.user_id, pr.nick, p.at, p.vis, p.title, p.note, p.data, p.photo,
         (select count(*)::int from public.likes l where l.post_id = p.id),
         exists (select 1 from public.likes l where l.post_id = p.id and l.user_id = auth.uid()),
         p.user_id = auth.uid()
  from public.posts p join public.profiles pr on pr.user_id = p.user_id
  where public.feed_can_see(p)
    and (p_before is null or p.at < p_before)
    and (p_user is null or p.user_id = p_user)
  order by p.at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- serduszko: tylko na post, który widzę; zwraca nową liczbę serduszek
create or replace function public.feed_like(p_post bigint, p_on boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare p public.posts;
begin
  if auth.uid() is null then raise exception 'auth' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_post;
  if not found or not public.feed_can_see(p) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_on then insert into public.likes (post_id, user_id) values (p_post, auth.uid()) on conflict do nothing;
  else delete from public.likes where post_id = p_post and user_id = auth.uid(); end if;
  return (select count(*)::int from public.likes where post_id = p_post);
end $$;

revoke all on function public.feed_valid(jsonb), public.posts_guard(), public.feed_can_see(public.posts) from public, anon;
revoke all on function public.feed_list(timestamptz, uuid, int), public.feed_like(bigint, boolean) from public, anon;
grant execute on function public.feed_valid(jsonb), public.feed_can_see(public.posts) to authenticated;
grant execute on function public.feed_list(timestamptz, uuid, int), public.feed_like(bigint, boolean) to authenticated;

-- Zdjęcia do postów: prywatny kosz 'posts', plik <user_id>/<post_id>.jpg, najwyżej 400 KB, tylko JPEG.
-- Zdjęcie widzi ten, kto widzi post (właściciel albo znajomy przy widoczności 'friends').
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('posts', 'posts', false, 409600, array['image/jpeg']) on conflict (id) do update set public = false, file_size_limit = 409600, allowed_mime_types = array['image/jpeg'];
    execute 'drop policy if exists "posts_photo_read" on storage.objects';
    execute 'drop policy if exists "posts_photo_write" on storage.objects';
    execute 'drop policy if exists "posts_photo_update" on storage.objects';
    execute 'drop policy if exists "posts_photo_delete" on storage.objects';
    execute $p$create policy "posts_photo_read" on storage.objects for select to authenticated using (
      bucket_id = 'posts' and exists (select 1 from public.posts p
        where p.user_id::text = (storage.foldername(name))[1] and p.id::text = split_part(storage.filename(name), '.', 1) and public.feed_can_see(p)))$p$;
    execute $p$create policy "posts_photo_write" on storage.objects for insert to authenticated with check (
      bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text and storage.filename(name) ~ '^[0-9]+\.jpg$'
      and exists (select 1 from public.posts p where p.user_id = auth.uid() and p.id::text = split_part(storage.filename(name), '.', 1)))$p$;
    execute $p$create policy "posts_photo_update" on storage.objects for update to authenticated using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "posts_photo_delete" on storage.objects for delete to authenticated using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;
