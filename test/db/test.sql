-- Testy bezpieczeństwa i anti-cheatu bazy Forge. Każda próba obejścia musi zostać zablokowana.
\set ON_ERROR_STOP 1
\set QUIET 1
\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'
\set st '{"v":1,"nr":5,"t":3.2,"lvl":4,"mus":{"chest":3.5,"lats":2},"ex":{"bench":{"s":3.4,"e1":80,"r":0},"squat":{"s":3,"e1":100,"r":0}},"wk":3}'

\warn '--- profile i dostęp'
set role authenticated; select set_config('request.uid', :'a', false) \gset
insert into profiles (nick, share, stats) values ('Kuba', true, :'st');
select t.ok((select char_length(code) = 6 from profiles), 'baza nadaje 6-znakowy kod');
select t.fails($q$update profiles set code = 'AAAAAA'$q$, 'permission denied', 'nie da się zmienić kodu');
select t.fails($q$insert into profiles (user_id, nick) values ('00000000-0000-0000-0000-00000000000b', 'Fake')$q$, 'permission denied', 'nie da się założyć profilu za kogoś');
select t.fails('select * from friendships', 'permission denied', 'tabela znajomości niedostępna wprost');
select t.fails('select * from fr_guard', 'permission denied', 'punkty anti-cheatu niedostępne');
select t.fails('select * from fr_log', 'permission denied', 'dziennik prób niedostępny');
select t.fails('select * from docs where false; update fr_guard set base = $${}$$', 'permission denied', 'wstrzyknięcie zapytania w zapytanie');
select set_config('request.uid', :'b', false) \gset
select t.ok((select count(*) = 0 from profiles), 'nie widać cudzych profili');
select t.ok((select count(*) = 0 from docs), 'nie widać cudzych danych treningowych');
update profiles set nick = 'Hacker' where user_id = :'a';
reset role; select t.ok((select nick = 'Kuba' from profiles where user_id = :'a'), 'nie da się zmienić cudzego nicku'); set role authenticated;

\warn '--- nick'
select t.fails($q$insert into profiles (nick, share) values ('KUBA', false)$q$, 'profiles_nick_uq', 'nick zajęty bez względu na wielkość liter');
select t.fails($q$insert into profiles (nick, share) values ('x''; drop table profiles;--', false)$q$, 'profiles_nick_ok', 'nick z kodem SQL odrzucony');
select t.fails($q$insert into profiles (nick, share) values ('<img src=x onerror=alert(1)>', false)$q$, 'profiles_nick_ok', 'nick z kodem HTML odrzucony');
select t.fails($q$insert into profiles (nick, share) values (' Ania', false)$q$, 'profiles_nick_ok', 'nick ze spacją na początku odrzucony');
select t.fails($q$insert into profiles (nick, share) values ('A', false)$q$, 'profiles_nick_ok', 'za krótki nick odrzucony');
select t.fails($q$insert into profiles (nick, share) values ('Abcdefghijklmnopq', false)$q$, 'profiles_nick_ok', 'nick dłuższy niż 16 znaków odrzucony');
select t.fails($q$insert into profiles (nick, share, pin) values ('Pinek', false, '<b>')$q$, 'profiles_pin_ok', 'przypięta odznaka w złym formacie odrzucona');
select t.fails($q$insert into profiles (nick, share) values ('Kuuurwa1', false)$q$, 'bad_words', 'wulgarny nick odrzucony');
select t.fails($q$insert into profiles (nick, share, bio) values ('Grzeczny', false, 'j3bać to')$q$, 'bad_words', 'wulgarny opis odrzucony, także z cyframi');
reset role;
select t.ok(not bad_text('Nigeria') and not bad_text('fagot') and not bad_text('ciotka') and not bad_text('Hubert') and not bad_text('skurcz łydki'), 'zwykłe słowa przechodzą przez filtr');
set role authenticated; select set_config('request.uid', :'b', false) \gset
insert into profiles (nick, share) values ('Łukasz Ż_1', false);
select t.fails($q$insert into profiles (nick, share, lvl) values ('Poziomek', false, 999)$q$, 'profiles_lvl_ok', 'nierealny poziom odrzucony');
select t.ok(true, 'polskie litery w nicku działają');

\warn '--- kształt i zakresy statystyk'
reset role; select t.age(:'b', 10); set role authenticated;
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{hack}', '1')), 'stats_invalid', 'nieznane pole odrzucone');
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{t}', '50')), 'stats_invalid', 'ranga 50/10 odrzucona');
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{ex,__proto__}', '{"s":1,"e1":1,"r":0}')), 'stats_invalid', 'klucz __proto__ odrzucony');
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{ex,bench,e1}', '5000')), 'stats_invalid', '1RM 5000 kg odrzucony');
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{mus,chest}', '"<b>"')), 'stats_invalid', 'tekst zamiast liczby odrzucony');
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{wk}', '30')), 'stats_invalid', '30 treningów w tygodniu odrzucone');
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{nw}', '"9"')), 'stats_invalid', 'liczba treningów jako tekst odrzucona');
select t.fails(format('update profiles set share = true, stats = %L', jsonb_set(:'st'::jsonb, '{nw}', '99999')), 'stats_invalid', '99999 treningów odrzucone');
update profiles set share = false, stats = :'st';
select t.ok((select stats is null from profiles), 'bez zgody statystyki nie są zapisywane');
select t.fails('update profiles set nick = $$Lukasz2$$', 'too_fast', 'zbyt częste zmiany zablokowane');

\warn '--- zaproszenia i wzajemna zgoda'
select set_config('request.uid', :'c', false) \gset
select t.ok(fr_request('ABCDEF') = 'noprofile', 'bez profilu nie da się zapraszać');
insert into profiles (nick, share, stats, lvl, strk) values ('Zosia', true, :'st', 7, 4);
reset role; select code as code_a from profiles where user_id = :'a' \gset
select code as code_b from profiles where user_id = :'b' \gset
set role authenticated;
select t.ok(fr_request($$' or 1=1;--$$) = 'notfound', 'wstrzyknięcie SQL w kod = nie znaleziono');
select t.ok(fr_request(repeat('A', 5000)) = 'notfound', 'bardzo długi kod = nie znaleziono');
select t.ok(fr_request(lower(:'code_a')) = 'sent', 'zaproszenie kodem (małe litery też działają)');
select t.ok(fr_request(:'code_a') = 'pending', 'drugie zaproszenie czeka');
select t.ok((select count(*) = 1 and bool_and(stats is null) from fr_list()), 'przed akceptacją nie widać statystyk');
select fr_answer(:'a', true);
select t.ok((select status = 'pending' from fr_list()), 'zapraszający nie może sam przyjąć swojego zaproszenia');
select t.ok((select count(*) = 1 and bool_and(not incoming and card is null) from fr_invites()), 'wysłane zaproszenie widać bez wizytówki');

select set_config('request.uid', :'a', false) \gset
select t.ok((select incoming and stats is null from fr_list() where user_id = :'c'), 'zaproszony widzi zaproszenie bez statystyk');
select t.ok((select lvl = 7 from fr_invites() where user_id = :'c'), 'poziom zapraszającego widać przy zaproszeniu');
select t.ok((select lvl = 7 and strk = 4 from fr_list() where user_id = :'c'), 'poziom i seria widać na liście znajomych');
select t.ok((select (card->>'t')::numeric = 3.2 and card ? 'nw' and not card ? 'mus' from fr_invites() where user_id = :'c'), 'przy wzajemnej zgodzie wizytówka: ranga i liczba treningów, nic więcej');
reset role; select t.age(:'a', 10); set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set share = false;
select t.ok((select incoming and card is null from fr_invites() where user_id = :'c'), 'bez własnej zgody nie widać wizytówki zapraszającego');
reset role; select t.age(:'a', 10); set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set share = true, stats = :'st';
select fr_answer(:'c', true);
select t.ok((select status = 'accepted' and stats is not null from fr_list() where user_id = :'c'), 'po akceptacji obie strony z zgodą widzą statystyki');
select set_config('request.uid', :'c', false) \gset
select t.ok((select stats is not null from fr_list() where user_id = :'a'), 'działa w obie strony');

\warn '--- profil: opis, zdjęcie, podgląd'
reset role; select t.age(:'c', 10); set role authenticated; select set_config('request.uid', :'c', false) \gset
update profiles set bio = 'Siłownia 4x w tygodniu', av = '0123456789abcdef';
reset role; select t.age(:'c', 10); set role authenticated; select set_config('request.uid', :'c', false) \gset
select t.fails($q$update profiles set bio = repeat('x', 121)$q$, 'profiles_bio_ok', 'za długi opis odrzucony');
select t.fails($q$update profiles set av = '../../a.jpg'$q$, 'profiles_av_ok', 'zła nazwa zdjęcia odrzucona');
select t.fails($q$update profiles set bio = E'linia\nnowa'$q$, 'profiles_bio_ok', 'znaki sterujące w opisie odrzucone');
select set_config('request.uid', :'a', false) \gset
select t.ok((select rel = 'accepted' and bio = 'Siłownia 4x w tygodniu' and av = '0123456789abcdef' and stats is not null from prof_view(:'c')), 'znajomy z wzajemną zgodą widzi profil ze statystykami');
select t.ok((select rel = 'me' and stats is not null from prof_view(:'a')), 'własny profil ze statystykami');
select set_config('request.uid', :'b', false) \gset
select t.ok((select coalesce(rel, '') not in ('accepted', 'me') and nick = 'Zosia' and av = '0123456789abcdef' and stats is null from prof_view(:'c')), 'obcy widzi nick, opis i zdjęcie, bez statystyk');
select t.ok((select pin is null from prof_view(:'c')), 'profil zwraca przypiętą odznakę (pustą, gdy brak)');
select t.ok((select count(*) = 1 from prof_mini(array[:'c', :'a']::uuid[])), 'lista zdjęć zwraca tylko osoby ze zdjęciem');
select t.ok((select count(*) = 1 from prof_mini(array(select :'c'::uuid from generate_series(1, 150)))), 'lista zdjęć działa przy wielu id');

\warn '--- zgłoszenia profili'
select t.fails($q$select prof_report('00000000-0000-0000-0000-00000000000b', 'photo')$q$, 'self', 'nie można zgłosić siebie');
select t.fails($q$select prof_report('00000000-0000-0000-0000-00000000000c', 'xxx')$q$, 'bad_reason', 'zły powód odrzucony');
select t.ok(prof_report(:'c', 'photo') = 'ok', 'zgłoszenie przyjęte');
select t.ok(prof_report(:'c', 'text') = 'ok', 'ponowne zgłoszenie tej samej osoby tylko zmienia powód');
select t.fails('select * from reports', 'permission denied', 'zgłoszeń nie da się czytać z aplikacji');
reset role; insert into reports (reporter, target, reason) values (:'a', :'c', 'photo'), ('00000000-0000-0000-0000-00000000000d', :'c', 'photo') on conflict do nothing; set role authenticated;
select t.ok((select av is null and bio is null and nick = 'Zosia' from prof_view(:'c')), 'po 3 zgłoszeniach zdjęcie i opis ukryte');
select t.ok((select count(*) = 0 from prof_mini(array[:'c']::uuid[])), 'ukryte zdjęcie znika z list');
select set_config('request.uid', :'c', false) \gset
select t.ok((select av is not null from prof_view(:'c')), 'właściciel nadal widzi swoje zdjęcie');
reset role; delete from reports where target = :'c'; set role authenticated;
select set_config('request.uid', :'b', false) \gset
select t.ok((select av is not null from prof_view(:'c')), 'po usunięciu zgłoszeń zdjęcie wraca');

\warn '--- wycofanie zgody'
select set_config('request.uid', :'a', false) \gset
reset role; select t.age(:'a', 10); set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set share = false;
reset role; select t.ok((select stats is null from profiles where user_id = :'a'), 'wyłączenie zgody kasuje statystyki z serwera'); set role authenticated;
select set_config('request.uid', :'c', false) \gset
select t.ok((select stats is null and not share from fr_list() where user_id = :'a'), 'znajomy przestaje widzieć statystyki');
select set_config('request.uid', :'a', false) \gset
select t.ok((select stats is null from fr_list() where user_id = :'c'), 'kto nie udostępnia, ten nie widzi cudzych');
reset role; select t.age(:'a', 10); set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set share = true, stats = :'st';

\warn '--- anti-cheat'
reset role; select t.age(:'a', 10); set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set stats = '{"v":1,"nr":5,"t":9,"lvl":4,"mus":{"chest":9.5,"lats":2.3},"ex":{"bench":{"s":9.9,"e1":250,"r":0},"squat":{"s":3.6,"e1":110,"r":0},"deadlift":{"s":9,"e1":300,"r":0}},"wk":3}';
reset role;
select t.ok((select (stats->>'t')::numeric <= 4.3 from profiles where user_id = :'a'), 'skok rangi ogólnej z 3,2 na 9 przycięty');
select t.ok((select not (stats->'ex' ? 'bench') from profiles where user_id = :'a'), 'skok w wyciskaniu z 3,4 na 9,9 wstrzymany');
select t.ok((select not (stats->'ex' ? 'deadlift') from profiles where user_id = :'a'), 'nowe ćwiczenie od razu na 9 wstrzymane');
select t.ok((select (stats->'ex'->'squat'->>'s')::numeric = 3.6 from profiles where user_id = :'a'), 'uczciwy postęp o 0,6 przechodzi');
select t.ok((select not (stats->'mus' ? 'chest') from profiles where user_id = :'a'), 'skok partii wstrzymany');
-- po 25 dniach ten sam wynik jest już wiarygodny (1 + 0,3 × 25 = 8,5 rangi zapasu)
select t.age(:'a', 25 * 86400);
set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set stats = '{"v":1,"nr":5,"t":4,"lvl":4,"mus":{"chest":9.5,"lats":2.3},"ex":{"bench":{"s":9.9,"e1":250,"r":0},"squat":{"s":3.6,"e1":110,"r":0}},"wk":3}';
reset role;
select t.ok((select (stats->'ex'->'bench'->>'s')::numeric = 9.9 from profiles where user_id = :'a'), 'po odpowiednim czasie wynik trafia do rankingu');
-- usunięcie i ponowne założenie profilu nie zeruje anti-cheatu
set role authenticated; select set_config('request.uid', :'a', false) \gset
delete from profiles;
insert into profiles (nick, share, stats) values ('Kuba', true, '{"v":1,"nr":5,"t":4,"lvl":4,"mus":{},"ex":{"bench":{"s":9.9,"e1":250,"r":0},"row":{"s":9.5,"e1":200,"r":0}},"wk":3}');
reset role;
select t.ok((select not (stats->'ex' ? 'row') from profiles where user_id = :'a'), 'nowy profil nie omija anti-cheatu');

\warn '--- limity'
set role authenticated; select set_config('request.uid', :'b', false) \gset
select count(*) from (select fr_request('ZZZZZ' || i) from generate_series(1, 20) i) x \gset
select t.ok(fr_request('QQQQQQ') = 'slow', 'zgadywanie kodów zablokowane po 20 próbach w godzinę');

\warn '--- usuwanie'
select set_config('request.uid', :'c', false) \gset
select fr_remove(:'a');
select t.ok((select count(*) = 0 from fr_list()), 'usunięcie znajomego działa');
reset role;
delete from auth.users where id = :'c';
select t.ok((select count(*) = 0 from profiles where user_id = :'c') and (select count(*) = 0 from public.friendships where :'c' in (a, b)) and (select count(*) = 0 from fr_guard where user_id = :'c'), 'usunięcie konta kasuje profil, znajomości i dane anti-cheatu');

set role authenticated; select set_config('request.uid', :'d', false) \gset
insert into docs (path, data) values ('meta', '{"n":1}');
select t.fails($q$insert into docs (user_id, path, data) values ('00000000-0000-0000-0000-00000000000a', 'x', '{}')$q$, 'row-level security', 'nie da się zapisać treningów na cudze konto');
select delete_my_account();
reset role;
select t.ok((select count(*) = 0 from auth.users where id = :'d') and (select count(*) = 0 from docs where user_id = :'d'), '„Usuń konto” kasuje konto i dane z chmury');

reset role; select t.age(:'a', 10); set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set lvl = 5, strk = 2 where user_id = :'a';
reset role; select t.age(:'a', 10); set role authenticated; select set_config('request.uid', :'a', false) \gset
update profiles set lvl = 400, strk = 300 where user_id = :'a';
select t.ok((select lvl between 5 and 9 and strk between 2 and 4 from profiles where user_id = :'a'), 'poziom i seria nie skaczą nierealnie');
reset role;

\warn '--- bez logowania'
set role anon;
select t.fails('select * from profiles', 'permission denied', 'anon nie czyta profili');
select t.fails('select * from docs', 'permission denied', 'anon nie czyta treningów');
select t.fails('select fr_list()', 'permission denied', 'anon nie wywoła funkcji znajomych');
select t.fails('select fr_invites()', 'permission denied', 'anon nie widzi zaproszeń');
select t.fails($q$select prof_view('00000000-0000-0000-0000-00000000000a')$q$, 'permission denied', 'anon nie widzi profili');
select t.fails($q$select prof_mini(array['00000000-0000-0000-0000-00000000000a']::uuid[])$q$, 'permission denied', 'anon nie widzi zdjęć');
select t.fails($q$select prof_report('00000000-0000-0000-0000-00000000000a', 'spam')$q$, 'permission denied', 'anon nie zgłasza');
select t.fails($q$select fr_request('AAAAAA')$q$, 'permission denied', 'anon nie zaprasza');
reset role;
