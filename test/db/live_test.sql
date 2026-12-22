-- Testy treningu na żywo (4.11).
\set h '00000000-0000-0000-0000-000000000011'
\set i '00000000-0000-0000-0000-000000000012'
\set j '00000000-0000-0000-0000-000000000013'

\warn '--- trening na żywo: H i I znajomi z udostępnianiem, J obcy'
set role authenticated;
select set_config('request.uid', :'h', false) \gset
insert into profiles (nick, share) values ('Hania', true);
select set_config('request.uid', :'i', false) \gset
insert into profiles (nick, share) values ('Igor', true);
select set_config('request.uid', :'j', false) \gset
insert into profiles (nick, share) values ('Jan', true);
reset role; select code as code_h from profiles where user_id = :'h' \gset
set role authenticated; select set_config('request.uid', :'i', false) \gset
select fr_request(:'code_h');
select set_config('request.uid', :'h', false) \gset
select fr_answer(:'i', true);

select t.ok(live_set('Push A', 'Wyciskanie leżąc', 3) = 0, 'start statusu');
select t.ok(live_set(repeat('x', 200), repeat('y', 200), 500) = 0, 'za długie teksty i numer serii są przycinane');
select t.fails('select * from live', 'permission denied', 'tabela statusów niedostępna wprost');

select set_config('request.uid', :'i', false) \gset
select t.ok((select count(*) = 0 from live_list()) and live_cheer(:'h') = 'no', 'trening włączony przed chwilą jeszcze się nie pokazuje i nie zbiera dopingu');
reset role; update live set started = now() - interval '5 minutes' where user_id = :'h'; set role authenticated;
select t.ok((select count(*) = 1 from live_list()), 'znajomy widzi, że ćwiczę');
reset role; update live set started = now() - interval '2 hours', at = now() - interval '35 minutes' where user_id = :'h'; set role authenticated;
select t.ok((select count(*) = 0 from live_list()), 'po 30 minutach bez odświeżenia status znika (porzucony trening)');
reset role; update live set at = now() where user_id = :'h'; set role authenticated;
select t.ok(live_cheer(:'h') = 'ok', 'Dawaj! wysłane');
select t.ok(live_cheer(:'h') = 'slow', 'drugi doping od razu zablokowany');
select t.ok(live_cheer(:'i') = 'no', 'nie da się kibicować sobie');

select set_config('request.uid', :'j', false) \gset
select t.ok((select count(*) = 0 from live_list()), 'obcy nie widzi statusu');
select t.ok(live_cheer(:'h') = 'no', 'obcy nie kibicuje');

select set_config('request.uid', :'h', false) \gset
select t.ok(live_set('Push A', 'Rozpiętki', 1) = 1, 'ćwiczący dostaje liczbę dopingów');
select t.ok((select count(*) = 1 and min(nick) = 'Igor' from live_cheers(null)), 'ćwiczący widzi, kto kibicował');
select t.ok((select count(*) = 0 from live_cheers(now() + interval '1 minute')), 'tylko nowe dopingi');
select set_config('request.uid', :'i', false) \gset
select t.ok((select count(*) = 0 from live_cheers(null)), 'cudzych dopingów nie widać');
select set_config('request.uid', :'h', false) \gset
select live_end();
select set_config('request.uid', :'i', false) \gset
select t.ok((select count(*) = 0 from live_list()), 'po zakończeniu treningu status znika');
select set_config('request.uid', :'h', false) \gset
select live_set('Pull', 'Wiosłowanie', 2, (extract(epoch from now() - interval '1 hour') * 1000)::bigint);
select set_config('request.uid', :'i', false) \gset
select t.ok((select count(*) = 1 from live_list()), 'nowy trening znów widać');
select set_config('request.uid', :'h', false) \gset
insert into posts (wkey, at, vis, title, data) values ('live-test Pull', now(), 'friends', 'Pull', '{"min":55,"sets":16,"vol":8200,"ex":[{"i":"bench","kg":100,"r":5,"n":4}],"prs":[]}');
select set_config('request.uid', :'i', false) \gset
select t.ok((select count(*) = 0 from live_list()), 'po zapisaniu treningu status znika, nawet gdy telefon nie wysłał „koniec”');
select set_config('request.uid', :'h', false) \gset
select live_end();
select set_config('request.uid', :'h', false) \gset
select live_set('Nogi', 'Przysiad', 1);
reset role; alter table profiles disable trigger user; update profiles set updated_at = now() - interval '1 minute' where user_id = :'h'; alter table profiles enable trigger user;
set role authenticated; select set_config('request.uid', :'h', false) \gset
update profiles set share = false where user_id = :'h';
select t.ok(live_set('Nogi', 'Przysiad', 2) = 0, 'bez udostępniania status znika');
select set_config('request.uid', :'i', false) \gset
select t.ok((select count(*) = 0 from live_list()), 'po wyłączeniu udostępniania nic nie widać');
reset role;
update live set at = now() - interval '4 hours';
set role anon;
select t.fails('select * from live_list()', 'permission denied', 'anon nie widzi, kto ćwiczy');
select t.fails($q$select live_cheer('00000000-0000-0000-0000-000000000011')$q$, 'permission denied', 'anon nie kibicuje');
select t.fails('select * from live_cheers(null)', 'permission denied', 'anon nie czyta dopingów');
select t.fails('select * from live_cheer_ev', 'permission denied', 'tabela dopingów niedostępna');
reset role;
