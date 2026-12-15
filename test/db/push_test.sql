\warn '--- powiadomienia push'
\set h '00000000-0000-0000-0000-000000000011'
\set i '00000000-0000-0000-0000-000000000012'
set role authenticated; select set_config('request.uid', :'h', false) \gset
select push_reg('tok-hhhhhhhhhhhhhhhhhhhhhhhhhhhhhh', array['invite','comment','zly']);
reset role;
select t.ok((select kinds = array['invite','comment'] from push_devices where token = 'tok-hhhhhhhhhhhhhhhhhhhhhhhhhhhhhh'), 'rejestracja telefonu z wybranymi rodzajami');
select t.ok((select count(*) = 1 from push_devices where user_id = :'h'), 'telefon przypisany do zalogowanej osoby');
set role authenticated; select set_config('request.uid', :'i', false) \gset
select push_reg('tok-hhhhhhhhhhhhhhhhhhhhhhhhhhhhhh', null);
reset role;
select t.ok((select user_id = :'i' from push_devices where token = 'tok-hhhhhhhhhhhhhhhhhhhhhhhhhhhhhh'), 'ten sam telefon po zmianie konta należy do nowej osoby');
set role authenticated; select set_config('request.uid', :'i', false) \gset
select t.fails('select * from push_devices', 'permission denied', 'nie da się czytać cudzych tokenów');
select t.fails($q$select push_send('00000000-0000-0000-0000-000000000011', 'invite', 'x', 'y')$q$, 'permission denied', 'nie da się samemu wysłać powiadomienia');
insert into posts (wkey, at, vis, title, data) values ('push-test', now(), 'friends', 'Push', '{"min":55,"sets":16,"vol":8200,"ex":[{"i":"bench","kg":100,"r":5,"n":4}],"prs":[]}') returning id as pp \gset
select set_config('request.uid', :'h', false) \gset
select t.ok(feed_comment(:pp, 'Mocno!') > 0, 'komentarz zapisuje się także z wyzwalaczem powiadomień (bez pg_net)');
select push_unreg('tok-hhhhhhhhhhhhhhhhhhhhhhhhhhhhhh');
reset role;
select t.ok((select count(*) = 1 from push_devices where token = 'tok-hhhhhhhhhhhhhhhhhhhhhhhhhhhhhh'), 'cudzego telefonu nie da się wyrejestrować');
set role anon;
select t.fails($q$select push_reg('tok-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')$q$, 'permission denied', 'anon nie rejestruje telefonu');
reset role;
