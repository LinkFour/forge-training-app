-- Ekipy: zakładanie, dołączanie, rangi, uprawnienia, cel i seria ekipy.
\set ON_ERROR_STOP 1
\set QUIET 1
\set e '00000000-0000-0000-0000-00000000000e'
\set f '00000000-0000-0000-0000-00000000000f'
\set g '00000000-0000-0000-0000-000000000010'
\set h '00000000-0000-0000-0000-000000000011'
\set j '00000000-0000-0000-0000-000000000013'
\set cr '{"s":"shield","c":"copper","y":"wolf"}'

\warn '--- ekipy: zakładanie'
reset role;
insert into auth.users (id) values (:'e'), (:'f'), (:'g'), (:'h'), (:'j') on conflict do nothing;
alter table profiles disable trigger user;
insert into profiles (user_id, nick, share, lvl) values (:'e', 'Ekipa_E', false, 12), (:'f', 'Ekipa_F', false, 5), (:'g', 'Ekipa_G', false, 20), (:'h', 'Ekipa_H', false, 3), (:'j', 'Ekipa_J', false, 30)
  on conflict (user_id) do update set lvl = excluded.lvl, nick = excluded.nick;
alter table profiles enable trigger user;
delete from friendships where :'e' in (a, b);
insert into friendships (a, b, requester, status) values (least(:'e'::uuid, :'f'::uuid), greatest(:'e'::uuid, :'f'::uuid), :'e', 'accepted'),
  (least(:'e'::uuid, :'h'::uuid), greatest(:'e'::uuid, :'h'::uuid), :'e', 'accepted');
set role authenticated;
select t.fails('select * from teams', 'permission denied', 'tabela ekip niedostępna wprost');
select t.fails('select * from team_members', 'permission denied', 'członkowie niedostępni wprost');
select t.fails('insert into team_syms values ($$y:pig$$, gen_random_uuid())', 'permission denied', 'nie da się dodać sobie znaku tylko dla wybranych');
select t.fails('select team_touch(gen_random_uuid())', 'permission denied', 'funkcje wewnętrzne niedostępne');
select set_config('request.uid', :'f', false) \gset
select t.fails(format('select team_create(%L, %L)', 'Za Mali', :'cr'), 'level', 'ekipę zakłada się od 10 poziomu');
select set_config('request.uid', :'e', false) \gset
select t.fails(format('select team_create(%L, %L)', '<b>x</b>', :'cr'), 'name', 'nazwa z kodem HTML odrzucona');
select t.fails($q$select team_create('Wilki', '{"s":"shield","c":"pink","y":"pig"}')$q$, 'crest', 'znak tylko dla wybranych niedostępny dla innych');
select t.fails($q$select team_create('Wilki', '{"s":"shield","c":"copper","y":"wolf","x":"<script>"}')$q$, 'crest', 'herb z dodatkowym polem odrzucony');
select team_create('Wilki z Zielonej', :'cr') as tid \gset
select t.ok((select count(*) = 1 from team_mine() where name = 'Wilki z Zielonej' and my_rank = 4), 'założyciel jest Hersztem');
select t.ok((select (team_get(:'tid')->>'code') ~ '^[A-Z2-9]{7}$'), 'ekipa ma 7-znakowy kod');
select team_get(:'tid')->>'code' as code \gset
select set_config('request.uid', :'g', false) \gset
select t.fails(format('select team_create(%L, %L)', 'WILKI Z ZIELONEJ', :'cr'), 'taken', 'nazwa zajęta bez względu na wielkość liter');
select t.ok(team_get(:'tid') is null, 'obcy nie widzi ekipy');
select t.ok(team_update(:'tid', 'Przejęte', null, null, null) = 'perm', 'obcy nie zmienia ekipy');

\warn '--- ekipy: dołączanie'
select t.ok((team_join('ZLYKOD1')->>'r') = 'notfound', 'zły kod nie działa');
reset role; update teams set code_at = now() - interval '8 days' where id = :'tid'; set role authenticated;
select t.ok((team_join(:'code')->>'r') = 'expired', 'kod po 7 dniach nie działa');
reset role; update teams set code_at = now() where id = :'tid'; set role authenticated;
select t.ok((team_join(:'code')->>'r') = 'joined', 'dołączenie kodem działa');
select t.ok((team_get(:'tid')->>'my_rank')::int = 0, 'nowa osoba jest Rekrutem');
select t.ok((team_get(:'tid')->>'code') is null, 'Rekrut nie widzi kodu');
select t.ok(team_invite(:'tid', :'h') = 'perm', 'Rekrut nie zaprasza');
select t.ok(team_friend(:'tid', :'e') = 'sent', 'zaproszenie do znajomych osoby z ekipy');
select t.ok(team_friend(:'tid', :'j') = 'notfound', 'obcej osoby spoza ekipy nie da się tak dodać');
select t.ok(team_kick(:'tid', :'e') = 'perm', 'Rekrut nie usuwa Herszta');
select t.ok(team_set_rank(:'tid', :'g', 3) = 'perm', 'nie da się nadać sobie rangi');
select set_config('request.uid', :'e', false) \gset
select t.ok(team_friend(:'tid', :'g') = 'accepted', 'odwzajemnione zaproszenie od razu przyjęte');
select t.ok(team_invite(:'tid', :'j') = 'notfriend', 'zaprosić można tylko znajomego');
select t.ok(team_invite(:'tid', :'h') = 'sent', 'Herszt zaprasza znajomego');
select set_config('request.uid', :'h', false) \gset
select t.ok((select count(*) = 1 from team_invites() where team_id = :'tid'), 'zaproszony widzi zaproszenie');
select t.ok(team_invite_answer(:'tid', true) = 'joined', 'przyjęcie zaproszenia działa');
select t.ok(team_invite_answer(:'tid', true) = 'notfound', 'zaproszenie działa raz');

\warn '--- ekipy: prośby i prywatność'
select set_config('request.uid', :'f', false) \gset
select t.ok((select count(*) = 0 from team_discover()), 'ekipa tylko z zaproszenia jest niewidoczna');
select t.ok(team_ask(:'tid') = 'notfound', 'o ekipę tylko z zaproszenia nie da się prosić');
select set_config('request.uid', :'g', false) \gset
select t.ok(team_update(:'tid', null, null, null, 'request') = 'perm', 'prywatność zmienia tylko Herszt');
select set_config('request.uid', :'e', false) \gset
select t.ok(team_update(:'tid', null, null, null, 'request') = 'ok', 'Herszt zmienia prywatność');
select set_config('request.uid', :'j', false) \gset
select t.ok((select count(*) = 0 from team_discover()), 'ekipę na prośbę widzą tylko znajomi członków');
select t.ok(team_ask(:'tid') = 'notfound', 'obcy nie prosi o dołączenie');
select set_config('request.uid', :'f', false) \gset
select t.ok((select count(*) = 1 from team_discover() where id = :'tid'), 'znajomy członka widzi ekipę na prośbę');
select t.ok(team_ask(:'tid') = 'sent', 'prośba o dołączenie wysłana');
select set_config('request.uid', :'h', false) \gset
select t.ok(team_answer(:'tid', :'f', true) = 'perm', 'Rekrut nie przyjmuje próśb');
select set_config('request.uid', :'e', false) \gset
select t.ok(jsonb_array_length(team_get(:'tid')->'requests') = 1, 'Herszt widzi prośbę');
select t.ok(team_answer(:'tid', :'f', true) = 'joined', 'Herszt przyjmuje prośbę');
select t.ok((team_get(:'tid')->'members') @> jsonb_build_array(jsonb_build_object('nick', 'Ekipa_F')), 'nowa osoba na liście członków');

\warn '--- ekipy: rangi'
select t.ok(team_set_rank(:'tid', :'g', 3) = 'ok', 'Herszt mianuje Trenera');
select set_config('request.uid', :'g', false) \gset
select t.ok(team_get(:'tid')->>'code' is not null, 'Trener widzi kod');
select t.ok(team_set_rank(:'tid', :'h', 3) = 'perm', 'Trener nie nadaje rangi równej swojej');
select t.ok(team_rank_cfg(:'tid', 3, 'Szef', 127) = 'perm', 'uprawnienia rang ustawia tylko Herszt');
select t.ok(team_kick(:'tid', :'h') = 'ok', 'Trener usuwa Rekruta');
select t.ok(team_kick(:'tid', :'e') = 'perm', 'Trener nie usuwa Herszta');
select set_config('request.uid', :'e', false) \gset
select t.ok(team_rank_cfg(:'tid', 3, 'Kapitan', 0) = 'ok', 'Herszt zmienia nazwę i uprawnienia rangi');
select t.ok(team_rank_cfg(:'tid', 3, '<img>', 0) = 'name', 'nazwa rangi z kodem odrzucona');
select set_config('request.uid', :'g', false) \gset
select t.ok(team_kick(:'tid', :'f') = 'perm', 'po odebraniu uprawnień Trener nie usuwa');
reset role; update team_members set joined_at = now() - interval '8 days' where user_id = :'f'; set role authenticated;
select set_config('request.uid', :'f', false) \gset
select t.ok((team_get(:'tid')->>'my_rank')::int = 1, 'Rekrut po tygodniu jest Członkiem');

\warn '--- ekipy: cel i seria'
select set_config('request.uid', :'e', false) \gset
select t.ok(team_update(:'tid', null, null, 3, null) = 'ok', 'Herszt ustawia cel tygodnia');
reset role; select t.age(:'e', 10); set role authenticated;
update profiles set wk = 50 where user_id = :'e';
select t.ok((select wk = 3 from profiles where user_id = :'e'), 'treningi rosną najwyżej o 3 na zapis');
select t.ok((select streak = 1 and total = 3 from team_mine() where id = :'tid'), 'osiągnięty cel nabija serię ekipy');
reset role;
insert into team_weeks (team_id, wk, total, goal) values (:'tid', team_week() - 7, 5, 3), (:'tid', team_week() - 14, 1, 3);
set role authenticated;
select t.ok((select streak = 2 from team_mine() where id = :'tid'), 'seria liczy tygodnie z rzędu i przerywa się na tygodniu bez celu');
select t.ok((select (m->>'wk')::int = 3 from jsonb_array_elements(team_get(:'tid')->'members') m where m->>'nick' = 'Ekipa_E'), 'ranking ekipy widzi treningi w tygodniu');

\warn '--- ekipy: wyzwanie tygodnia'
select t.ok((select ch_part is not null and ch_mod is not null from team_mine() where id = :'tid'), 'partia i bonus ustalone, zanim ktokolwiek zakręci');
select team_spin(:'tid') as sp \gset
select t.ok((:'sp'::jsonb->>'part') = (select ch_part from team_mine() where id = :'tid'), 'kręcenie odsłania już ustaloną partię');
select set_config('request.uid', :'f', false) \gset
select t.ok((team_spin(:'tid')->>'part') = (:'sp'::jsonb->>'part'), 'każdy w ekipie kręci i dostaje ten sam wynik');
select t.fails('select team_draw(gen_random_uuid())', 'permission denied', 'losowania nie da się wymusić z aplikacji');
select t.ok(team_score(:'tid', 999, '{"s":3}') = 150, 'punkty rosną najwyżej o 150 na zapis');
select t.ok(team_score(:'tid', 999, null) = 300, 'kolejny zapis dalej z limitem');
select t.ok(team_score(:'tid', 40, null) = 40, 'punkty mogą spaść po usunięciu treningu');
select t.ok((select (x->>'pts')::int = 40 from jsonb_array_elements(team_get(:'tid')->'pts') x where x->>'user_id' = :'f'), 'ekipa widzi punkty');
select t.ok((select ch_part = (:'sp'::jsonb->>'part') from team_mine() where id = :'tid'), 'lista ekip zna partię tygodnia');
select t.ok((select (board->0->>'p')::int = 40 and board->0->>'n' = 'Ekipa_F' from team_mine() where id = :'tid'), 'lista ekip ma tabelę punktów');
select set_config('request.uid', :'j', false) \gset
select t.ok(team_spin(:'tid') is null, 'obcy nie losuje');
select t.ok(team_score(:'tid', 10, null) is null, 'obcy nie dopisuje punktów');
reset role;
delete from team_ch where team_id = :'tid';
delete from team_pts where team_id = :'tid';
insert into team_ch (team_id, wk, part, mod) values (:'tid', team_week() - 7, 'klata', 'klasyk'), (:'tid', team_week() - 14, 'plecy', 'klasyk');
insert into team_pts (team_id, wk, user_id, pts) values (:'tid', team_week() - 7, :'f', 55);
set role authenticated;
select set_config('request.uid', :'e', false) \gset
select t.ok((team_spin(:'tid')->>'part') not in ('klata', 'plecy'), 'partia nie powtarza się z dwóch poprzednich tygodni');
select t.ok((team_get(:'tid')->'prev'->'top'->0->>'pts')::int = 55, 'wyniki poprzedniego tygodnia do ceremonii');

\warn '--- ekipy: herb i znaki tylko dla wybranych'
select t.fails($q$select team_create('Druga', '{"s":"shield","c":"pink","y":"pig"}')$q$, 'crest', 'świnka niedostępna przy zakładaniu');
reset role; insert into team_syms values ('y:pig', :'tid'), ('c:pink', :'tid'); set role authenticated;
select t.ok(team_update(:'tid', null, '{"s":"round","c":"pink","y":"pig"}', null, null) = 'ok', 'ekipa z przydziałem może mieć świnkę');
select t.ok(team_update(:'tid', null, '{"s":"hex","c":"gold","img":"0123456789abcdef","fit":"fit"}', null, null) = 'ok', 'herb z własnym zdjęciem');
select t.ok(team_update(:'tid', null, '{"s":"hex","c":"gold","img":"../../etc/passwd"}', null, null) = 'crest', 'zła nazwa zdjęcia odrzucona');
select t.ok(team_update(:'tid', null, '{"s":"hex","c":"gold"}', null, null) = 'crest', 'herb bez znaku i zdjęcia odrzucony');
select set_config('request.uid', :'f', false) \gset
select t.ok(team_update(:'tid', 'Moje', null, null, null) = 'perm', 'Członek nie zmienia nazwy');

\warn '--- ekipy: wyjście i przekazanie'
select set_config('request.uid', :'e', false) \gset
select t.ok(team_leave(:'tid') = 'left', 'Herszt wychodzi');
select set_config('request.uid', :'g', false) \gset
select t.ok((team_get(:'tid')->>'my_rank')::int = 4, 'ekipę przejmuje osoba z najwyższą rangą');
select team_leave(:'tid') \gset
select set_config('request.uid', :'f', false) \gset
select t.ok(team_leave(:'tid') = 'closed', 'ostatnia osoba zamyka ekipę');
reset role;
select t.ok((select count(*) = 0 from teams where id = :'tid'), 'zamknięta ekipa znika z bazy');
set role anon;
select t.fails('select team_mine()', 'permission denied', 'anon nie widzi ekip');
reset role;

\warn '--- ekipy: wpis okolicznościowy w Aktywności'
select t.ok(feed_valid('{"occ":{"k":"king","p":"plecy","t":"Wilki","pts":88,"c":{"s":"shield","c":"copper","y":"wolf"}}}'), 'wpis Króla partii przechodzi');
select t.ok(not feed_valid('{"occ":{"k":"king","p":"plecy","t":"Wilki","pts":88,"c":{}},"min":5}'), 'wpis okolicznościowy bez dodatkowych pól');
select t.ok(not feed_valid('{"occ":{"k":"hack","p":"plecy","t":"Wilki","pts":88,"c":{}}}'), 'tylko znane rodzaje wpisów');
select t.ok(not feed_valid('{"occ":{"k":"king","p":"<b>x</b>","t":"Wilki","pts":88,"c":{}}}'), 'partia tylko jako krótki kod');
select t.ok(feed_valid('{"min":30,"sets":10,"vol":1000,"ex":[],"prs":[]}'), 'zwykły trening dalej przechodzi');
