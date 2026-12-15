-- Testy aktywności znajomych: posty, reakcje, komentarze.
\set e '00000000-0000-0000-0000-00000000000e'
\set f '00000000-0000-0000-0000-00000000000f'
\set g '00000000-0000-0000-0000-000000000010'
\set pd '{"min":55,"sets":16,"vol":8200,"ex":[{"i":"bench","kg":100,"r":5,"n":4}],"prs":["bench"]}'

\warn '--- aktywność: przygotowanie (E i F znajomi, G obcy)'
set role authenticated;
select set_config('request.uid', :'e', false) \gset
insert into profiles (nick, share) values ('Ewa', false);
select set_config('request.uid', :'f', false) \gset
insert into profiles (nick, share) values ('Filip', false);
select set_config('request.uid', :'g', false) \gset
insert into profiles (nick, share) values ('Obcy', false);
reset role; select code as code_e from profiles where user_id = :'e' \gset
set role authenticated; select set_config('request.uid', :'f', false) \gset
select fr_request(:'code_e');
select set_config('request.uid', :'e', false) \gset
select fr_answer(:'f', true);

\warn '--- posty'
insert into posts (wkey, at, vis, title, note, data) values ('2026-12-04 18:00 Push', now(), 'friends', 'Push', 'Dobry dzień', :'pd') returning id as post_e \gset
insert into posts (wkey, at, vis, title, data) values ('2026-12-04 19:00 Tajne', now(), 'me', 'Tajne', :'pd') returning id as post_me \gset
select t.fails(format('insert into posts (wkey, at, title, data) values (%L, now(), %L, %L)', 'x', 'X', jsonb_set(:'pd'::jsonb, '{bw}', '80')), 'posts_data_check', 'masa ciała w poście odrzucona');
select t.fails(format('insert into posts (wkey, at, title, data) values (%L, now(), %L, %L)', 'y', 'Y', jsonb_set(:'pd'::jsonb, '{vol}', '9999999')), 'posts_data_check', 'nierealna objętość odrzucona');
select t.fails(format('insert into posts (wkey, at, title, data) values (%L, now(), %L, %L)', 'z', 'Z', jsonb_set(:'pd'::jsonb, '{ex,0,i}', '"<script>"')), 'posts_data_check', 'kod zamiast ćwiczenia odrzucony');
select t.fails(format('insert into posts (wkey, at, title, data) values (%L, now(), %L, %L)', 'w', 'K.u.r.w.a mać', :'pd'), 'bad_words', 'wulgaryzm w nazwie treningu odrzucony');
select t.fails(format('select feed_comment(%s, %L)', :post_e, 'ty chuju'), 'bad_words', 'wulgarny komentarz odrzucony');
select t.fails(format('insert into posts (wkey, at, vis, title, data) values (%L, now(), %L, %L, %L)', 'p', 'public', 'P', :'pd'), 'posts_vis_check', 'nie ma postów publicznych');
select t.fails(format('insert into posts (wkey, at, title, note, data) values (%L, now(), %L, %L, %L)', 'n', 'N', repeat('a', 281), :'pd'), 'posts_note_check', 'za długi opis odrzucony');
select t.fails(format('insert into posts (wkey, at, title, data) values (%L, now() - interval %L, %L, %L)', 'old', '10 days', 'Stary', :'pd'), 'post_time', 'nie da się publikować wstecz');
select t.fails(format('insert into posts (user_id, wkey, at, title, data) values (%L, %L, now(), %L, %L)', :'f', 'cudzy', 'C', :'pd'), 'permission denied', 'nie da się publikować za kogoś');
select t.fails(format('update posts set data = %L', jsonb_set(:'pd'::jsonb, '{vol}', '9999999')), 'posts_data_check', 'edycja treningu też przechodzi walidację');
select t.fails(format('update posts set user_id = %L', :'f'), 'permission denied', 'nie da się przepisać posta na kogoś');
update posts set title = 'Push A', data = jsonb_set(:'pd'::jsonb, '{vol}', '1') where id = :post_e;
select t.ok((select title = 'Push A' and (data->>'vol')::int = 1 and wkey = '2026-12-04 18:00 Push' from posts where id = :post_e), 'autor zmienia tytuł i trening, klucz zostaje');
select t.ok((select count(*) = 2 from feed_list()), 'autor widzi swoje posty, także „tylko ja”');

select set_config('request.uid', :'f', false) \gset
select t.ok((select count(*) = 1 and bool_and(title = 'Push A') from feed_list()), 'znajomy widzi tylko post dla znajomych');
select t.ok((select count(*) = 0 from posts), 'tabela postów niedostępna wprost dla cudzych');
update posts set title = 'Hack';
select t.ok((select bool_and(title <> 'Hack') from feed_list()), 'nie da się edytować cudzego posta');
select set_config('request.uid', :'g', false) \gset
select t.ok((select count(*) = 0 from feed_list()), 'obcy nie widzi niczego');
select t.fails(format('select feed_like(%s, %L)', :post_e, 'heart'), 'not_found', 'obcy nie może reagować');
select t.fails(format('select feed_comment(%s, %L)', :post_e, 'hej'), 'not_found', 'obcy nie może komentować');
select t.ok((select count(*) = 0 from feed_comments(:post_e)), 'obcy nie czyta komentarzy');

\warn '--- reakcje'
select set_config('request.uid', :'f', false) \gset
select t.ok(feed_like(:post_e, 'heart') = '{"heart": 1}', 'serce');
select t.ok(feed_like(:post_e, 'fire') = '{"fire": 1}', 'zmiana na ogień (jedna reakcja na osobę)');
select t.fails(format('select feed_like(%s, %L)', :post_e, 'poop'), 'kind', 'nieznana reakcja odrzucona');
select t.ok((select my_react = 'fire' and likes = 1 from feed_list() where id = :post_e), 'feed pokazuje moją reakcję');
select t.fails(format('select feed_like(%s, %L)', :post_me, 'heart'), 'not_found', 'nie da się reagować na post „tylko ja”');
select set_config('request.uid', :'e', false) \gset
select t.ok(feed_like(:post_e, 'muscle') = '{"fire": 1, "muscle": 1}', 'autor też może zareagować');
select t.ok(feed_like(:post_e, null) = '{"fire": 1}', 'cofnięcie reakcji');

\warn '--- komentarze'
select set_config('request.uid', :'f', false) \gset
select feed_comment(:post_e, '  Mocno!  ') as c1 \gset
select t.fails(format('select feed_comment(%s, %L)', :post_e, '   '), 'comment_len', 'pusty komentarz odrzucony');
select t.fails(format('select feed_comment(%s, %L)', :post_e, repeat('x', 281)), 'comment_len', 'za długi komentarz odrzucony');
select t.ok((select count(*) = 1 and bool_and(body = 'Mocno!') from feed_comments(:post_e)), 'komentarz zapisany bez spacji na końcach');
select set_config('request.uid', :'e', false) \gset
select feed_comment(:post_e, 'Dzięki') as c2 \gset
select t.ok((select comments = 2 from feed_list() where id = :post_e), 'licznik komentarzy');
select set_config('request.uid', :'f', false) \gset
select feed_uncomment(:c2);
select t.ok((select count(*) = 2 from feed_comments(:post_e)), 'nie da się usunąć cudzego komentarza pod cudzym postem');
select set_config('request.uid', :'e', false) \gset
select feed_uncomment(:c1);
select t.ok((select count(*) = 1 from feed_comments(:post_e)), 'autor posta może usunąć komentarz pod swoim postem');
select set_config('request.uid', :'f', false) \gset
select count(*) from (select feed_comment(:post_e, 'spam ' || i) from generate_series(1, 30) i) x \gset
select t.fails(format('select feed_comment(%s, %L)', :post_e, 'jeszcze'), 'comment_limit', 'limit komentarzy na godzinę');

\warn '--- odpowiedzi, autor i powiadomienia'
select id as cf from feed_comments(:post_e) where user_id = :'f' order by at limit 1 \gset
select set_config('request.uid', :'e', false) \gset
select feed_comment(:post_e, 'Dzięki!', :cf) as cr \gset
select t.ok((select reply_to = :cf and author from feed_comments(:post_e) where id = :cr), 'odpowiedź zapamiętuje komentarz i ma znacznik autora');
select t.ok((select not author from feed_comments(:post_e) where id = :cf), 'komentarz znajomego bez znacznika autora');
select t.fails(format('select feed_comment(%s, %L, %s)', :post_e, 'x', 999999), 'not_found', 'odpowiedź do nieistniejącego komentarza odrzucona');
select t.ok((select count(*) filter (where kind = 'react') = 1 and count(*) filter (where kind = 'comment') >= 1 and bool_and(unread) and bool_and(user_id = :'f') from feed_notifs(50)), 'autor posta widzi reakcje i komentarze znajomego jako nowe');
select feed_seen();
select t.ok((select not bool_or(unread) from feed_notifs()), 'po otwarciu powiadomień nic nie jest nowe');
select set_config('request.uid', :'f', false) \gset
select t.ok((select count(*) = 1 and bool_and(kind = 'reply' and body = 'Dzięki!' and unread) from feed_notifs()), 'znajomy dostaje powiadomienie o odpowiedzi na swój komentarz');

\warn '--- koniec znajomości i usuwanie'
set role authenticated; select set_config('request.uid', :'f', false) \gset
select fr_remove(:'e');
select t.ok((select count(*) = 0 from feed_list()), 'po usunięciu ze znajomych posty znikają');
reset role;
delete from auth.users where id = :'e';
select t.ok((select count(*) = 0 from posts where user_id = :'e') and (select count(*) = 0 from comments where post_id = :post_e) and (select count(*) = 0 from likes where post_id = :post_e), 'usunięcie konta kasuje posty, reakcje i komentarze');

set role anon;
select t.fails('select * from feed_list()', 'permission denied', 'anon nie czyta aktywności');
select t.fails('select * from feed_notifs()', 'permission denied', 'anon nie czyta powiadomień');
reset role;
\warn 'WSZYSTKIE TESTY BAZY PRZESZŁY'
