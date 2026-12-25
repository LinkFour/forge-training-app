-- Blokowanie, zgłaszanie treści i „Możesz znać”.
\set ON_ERROR_STOP 1
\set QUIET 1
\set p1 '00000000-0000-0000-0000-0000000000a1'
\set p2 '00000000-0000-0000-0000-0000000000a2'
\set p3 '00000000-0000-0000-0000-0000000000a3'
\set p4 '00000000-0000-0000-0000-0000000000a4'
\set p5 '00000000-0000-0000-0000-0000000000a5'
\warn '--- ludzie: podpowiedzi'
reset role;
insert into auth.users (id) values (:'p1'), (:'p2'), (:'p3'), (:'p4'), (:'p5') on conflict do nothing;
alter table profiles disable trigger user;
insert into profiles (user_id, nick, share, code, updated_at) values (:'p1', 'Lud_1', true, 'LUDAA2', now() - interval '1 hour'), (:'p2', 'Lud_2', true, 'LUDBB2', now()), (:'p3', 'Lud_3', true, 'LUDCC2', now()), (:'p4', 'Lud_4', true, 'LUDDD2', now()), (:'p5', 'Lud_5', true, 'LUDEE2', now());
alter table profiles enable trigger user;
-- 1-2, 2-3, 2-4, 1-5, 5-3: osoby 3 (wspólne 2) i 4 (wspólny 1) są znajomymi znajomych osoby 1
insert into friendships (a, b, requester, status) values (:'p1', :'p2', :'p1', 'accepted'), (:'p2', :'p3', :'p2', 'accepted'), (:'p2', :'p4', :'p2', 'accepted'), (:'p1', :'p5', :'p1', 'accepted'), (:'p3', :'p5', :'p3', 'accepted');
set role authenticated;
select t.fails('select * from blocks', 'permission denied', 'blokady niedostępne wprost');
select t.fails('select * from content_reports', 'permission denied', 'zgłoszenia niedostępne wprost');
select t.fails('select * from people_pool(gen_random_uuid())', 'permission denied', 'cudze podpowiedzi niedostępne');
select t.fails('select blocked(gen_random_uuid(), gen_random_uuid())', 'permission denied', 'nie da się sprawdzić, kto kogo blokuje');
select set_config('request.uid', :'p1', false) \gset
select t.ok((select count(*) = 0 from people_maybe()), 'bez zgody nikt się nie podpowiada');
update profiles set sug = true where user_id = :'p1';
select t.ok((select count(*) = 0 from people_maybe()) and people_ask(:'p3') = 'notfound', 'sama moja zgoda nie wystarczy');
reset role; alter table profiles disable trigger user; update profiles set sug = true where user_id in (:'p3', :'p4', :'p5', :'p2'); alter table profiles enable trigger user; set role authenticated;
select t.ok((select string_agg(nick || mutual, ',') from people_maybe()) = 'Lud_32,Lud_41', 'znajomi znajomych według liczby wspólnych, bez obecnych znajomych i mnie');
select t.ok(people_ask(:'p4') = 'sent', 'zaproszenie z podpowiedzi wysłane');
select t.ok(people_ask(:'p4') = 'pending' and (select string_agg(nick, ',') from people_maybe()) = 'Lud_3', 'zaproszenie z podpowiedzi; zaproszona osoba znika z listy');
select t.ok(people_ask('00000000-0000-0000-0000-00000000000e') = 'notfound', 'obcej osoby nie da się zaprosić po samym id');
\warn '--- ludzie: zgłoszenia'
reset role;
insert into posts (user_id, wkey, at, vis, title, note, data) values (:'p2', 'lud1', now(), 'friends', 'Push', 'opis', '{"min":50,"sets":3,"vol":1000,"ex":[{"i":"bench","kg":60,"r":8,"n":3}],"prs":[]}') returning id as po \gset
insert into comments (post_id, user_id, body) values (:po, :'p3', 'brzydki komentarz') returning id as co \gset
set role authenticated;
select t.ok((select comments from feed_list() where id = :po) = 1 and (select count(*) = 1 from feed_comments(:po)), 'komentarz widać');
select t.ok(content_report('comment', :co, 'abuse') = 'ok', 'zgłoszenie komentarza');
select t.ok((select count(*) = 0 from feed_comments(:po)) and (select comments from feed_list() where id = :po) = 0, 'zgłoszony komentarz od razu znika u zgłaszającego');
select set_config('request.uid', :'p4', false) \gset
select t.ok((select count(*) = 1 from feed_comments(:po)), 'inni nadal go widzą po jednym zgłoszeniu');
select t.ok(content_report('comment', :co, 'zle') = 'reason' and content_report('inne', :co, 'abuse') = 'notfound' and content_report('comment', null, 'abuse') = 'notfound', 'błędne zgłoszenia odrzucone');
select set_config('request.uid', :'p3', false) \gset
select t.ok(content_report('comment', :co, 'abuse') = 'self', 'własnego nie zgłosisz');
select set_config('request.uid', '00000000-0000-0000-0000-00000000000e', false) \gset
select t.ok(content_report('comment', :co, 'abuse') = 'notfound' and content_report('post', :po, 'abuse') = 'notfound', 'nie zgłosisz treści, której nie widzisz');
reset role; select t.ok((select body from content_reports where ref = :co and kind = 'comment') = 'brzydki komentarz', 'zgłoszenie trzyma kopię treści');
insert into content_reports (kind, ref, reporter, target, reason) values ('post', :po, :'p3', :'p2', 'spam'), ('post', :po, :'p5', :'p2', 'spam'), ('post', :po, :'p4', :'p2', 'spam');
set role authenticated;
select set_config('request.uid', :'p1', false) \gset
select t.ok((select count(*) = 1 from feed_list() where id = :po), 'nawet 3 zgłoszenia niczego same nie ukrywają');
reset role; update content_reports set verdict = 'hide' where kind = 'post' and ref = :po and reporter = :'p3'; set role authenticated;
select t.ok((select count(*) = 0 from feed_list() where id = :po), 'po decyzji człowieka post znika u innych');
select set_config('request.uid', :'p2', false) \gset
select t.ok((select count(*) = 1 from feed_list() where id = :po), 'autor dalej widzi swój post');
reset role; delete from content_reports; set role authenticated;
\warn '--- ludzie: blokowanie'
select set_config('request.uid', :'p1', false) \gset
select t.ok(block_set(:'p1', true) = 'self' and block_set(gen_random_uuid(), true) = 'notfound', 'nie zablokujesz siebie ani nieistniejącej osoby');
select t.ok(block_set(:'p3', true) = 'ok', 'blokada');
select t.ok((select string_agg(nick, ',') from block_list()) = 'Lud_3', 'blokada i lista zablokowanych');
select t.ok((select count(*) = 0 from people_maybe() where nick = 'Lud_3') and (select count(*) = 0 from feed_comments(:po)), 'zablokowany znika z podpowiedzi i komentarzy');
select t.ok(fr_request('LUDCC2') = 'notfound', 'nie zaprosisz zablokowanego kodem');
select set_config('request.uid', :'p3', false) \gset
select t.ok(fr_request('LUDAA2') = 'notfound' and people_ask(:'p1') = 'notfound', 'zablokowany nie zaprosi kodem ani z podpowiedzi');
select t.ok((select count(*) = 0 from prof_view(:'p1')) and (select count(*) = 0 from block_list()), 'zablokowany nie widzi profilu i nie dostaje informacji o blokadzie');
select set_config('request.uid', :'p1', false) \gset
select t.ok((select count(*) = 1 from prof_view(:'p3')), 'blokujący widzi profil, żeby móc odblokować');
select t.ok(block_set(:'p2', true) = 'ok', 'blokada znajomego');
select t.ok((select count(*) = 0 from fr_list() where nick = 'Lud_2') and (select count(*) = 0 from feed_list() where id = :po), 'blokada znajomego kończy znajomość i chowa jego posty');
reset role; insert into friendships (a, b, requester) values (:'p1', :'p2', :'p1');
select t.ok((select count(*) = 0 from friendships where a = :'p1' and b = :'p2'), 'znajomość z blokadą nie powstanie żadną drogą'); set role authenticated;
select t.ok(block_set(:'p3', false) = 'ok', 'odblokowanie');
select t.ok(fr_request('LUDCC2') = 'sent', 'po odblokowaniu można zaprosić');
\warn '--- ludzie: czat ekipy'
reset role;
insert into teams (name, crest, code) values ('LudEkipa', '{"s":"shield","c":"copper","y":"wolf"}', 'LUDEKI2') returning id as tid \gset
insert into team_members (team_id, user_id, rank) values (:'tid', :'p4', 4), (:'tid', :'p5', 0), (:'tid', :'p2', 0) on conflict do nothing;
insert into team_msgs (team_id, user_id, body) values (:'tid', :'p2', 'spam spam') returning id as ms \gset
insert into friendships (a, b, requester, status) values (:'p4', :'p5', :'p4', 'pending') on conflict do nothing;
set role authenticated;
select set_config('request.uid', :'p5', false) \gset
select t.ok((select mutual || team from people_maybe() where nick = 'Lud_2') = '1LudEkipa', 'osoba z ekipy ma nazwę ekipy w podpowiedzi');
select t.ok(team_chat(:'tid', 0)::text like '%spam spam%' and content_report('msg', :ms, 'spam') = 'ok', 'zgłoszenie wiadomości');
select t.ok(team_chat(:'tid', 0)::text not like '%spam spam%', 'zgłoszona wiadomość znika u zgłaszającego');
select set_config('request.uid', :'p4', false) \gset
select t.ok(team_chat(:'tid', 0)::text like '%spam spam%' and block_set(:'p2', true) = 'ok', 'blokada osoby z ekipy');
select t.ok(team_chat(:'tid', 0)::text not like '%spam spam%', 'wiadomości zablokowanej osoby znikają z czatu');
select t.ok(team_friend(:'tid', :'p2') = 'notfound', 'zablokowanego nie zaprosisz przez ekipę');
select set_config('request.uid', :'p1', false) \gset
select t.ok(content_report('msg', :ms, 'spam') = 'notfound', 'spoza ekipy nie zgłosisz wiadomości');
reset role;
\warn '--- podsumowanie roku'
select t.ok(feed_valid('{"min":0,"sets":0,"vol":0,"ex":[],"prs":[]}'), 'wpis z samą grafiką (podsumowanie roku) przechodzi kontrolę');
