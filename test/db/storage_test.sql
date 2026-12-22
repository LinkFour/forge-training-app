\set ON_ERROR_STOP 1
\set QUIET 1
\set a '00000000-0000-0000-0002-000000000001'
\set b '00000000-0000-0000-0002-000000000002'
\set c '00000000-0000-0000-0002-000000000003'
\warn '--- zdjęcia postów'
insert into auth.users (id) values (:'a'), (:'b'), (:'c');
alter table profiles disable trigger user;
insert into profiles (user_id, nick, share, lvl) values (:'a', 'Foto_A', false, 5), (:'b', 'Foto_B', false, 5), (:'c', 'Foto_C', false, 5);
alter table profiles enable trigger user;
insert into friendships (a, b, requester, status) values (:'a', :'b', :'a', 'accepted');
select t.ok((select not public from storage.buckets where id = 'posts'), 'folder ze zdjęciami jest zamknięty');
set role authenticated;
select set_config('request.uid', :'a', false) \gset
insert into storage.objects (bucket_id, name) values ('posts', :'a' || '/0123456789abcdef.jpg'), ('posts', :'a' || '/aaaaaaaaaaaaaaaa.jpg');
select t.fails(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'posts', :'b' || '/0123456789abcdef.jpg'), 'row-level', 'nie da się wgrać do cudzego folderu');
select t.fails(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'posts', :'a' || '/../x.html'), 'row-level', 'tylko poprawna nazwa pliku');
insert into posts (wkey, at, title, data, img) values ('foto1', now(), 'Trening', '{"min":30,"sets":10,"vol":1000,"ex":[],"prs":[]}', '0123456789abcdef');
select t.fails($q$insert into posts (wkey, at, title, data, img) values ('foto2', now(), 'T', '{"min":30,"sets":10,"vol":1000,"ex":[],"prs":[]}', '"><script>')$q$, 'posts_img_ok', 'zła nazwa zdjęcia w poście odrzucona');
select t.ok((select count(*) = 2 from storage.objects), 'autor widzi swoje zdjęcia');
select set_config('request.uid', :'b', false) \gset
select t.ok((select count(*) = 1 and bool_and(name like '%0123456789abcdef.jpg') from storage.objects), 'znajomy widzi tylko zdjęcie z posta');
select t.ok((select img = '0123456789abcdef' from feed_list() where title = 'Trening' and user_id = :'a'), 'zdjęcie jest na liście aktywności');
delete from storage.objects; 
select set_config('request.uid', :'c', false) \gset
select t.ok((select count(*) = 0 from storage.objects), 'obcy nie widzi żadnego zdjęcia');
select t.ok(not post_img_can(:'a' || '/0123456789abcdef.jpg') and not post_img_can('zzz') and not post_img_can(null), 'zgadywanie nazwy nic nie daje');
select set_config('request.uid', :'a', false) \gset
select t.ok((select count(*) = 2 from storage.objects), 'znajomy nie usunie cudzego zdjęcia');
update posts set vis = 'me' where wkey = 'foto1';
select set_config('request.uid', :'b', false) \gset
select t.ok((select count(*) = 0 from storage.objects), 'post zmieniony na „tylko ja” od razu odcina znajomego');
select set_config('request.uid', :'a', false) \gset
update posts set vis = 'friends' where wkey = 'foto1';
select fr_remove(:'b');
select set_config('request.uid', :'b', false) \gset
select t.ok((select count(*) = 0 from storage.objects), 'po usunięciu ze znajomych zdjęcie znika');
select set_config('request.uid', :'a', false) \gset
reset role;
insert into storage.objects (bucket_id, name) select 'posts', :'a' || '/' || lpad(to_hex(i), 16, '0') || '.jpg' from generate_series(1, 20) i;
set role authenticated;
select t.fails(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'posts', :'a' || '/bbbbbbbbbbbbbbbb.jpg'), 'row-level', 'limit 20 zdjęć na dobę');
delete from storage.objects where bucket_id = 'posts';
select t.ok((select count(*) = 0 from storage.objects), 'autor usuwa swoje zdjęcia');
reset role; select set_config('request.uid', '', false) \gset
set role anon;
select t.ok((select count(*) = 0 from storage.objects), 'niezalogowany nic nie widzi');
reset role;
