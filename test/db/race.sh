#!/usr/bin/env bash
# Jednoczesne dołączanie do ekipy: 23 osoby naraz i jedna osoba do dwóch ekip. Woła run.sh, baza w $1.
set -euo pipefail
Q="psql -q -X -A -t -d $1"
u() { printf '00000000-0000-0000-0001-%012d' "$1"; }
$Q -c "alter table profiles disable trigger user; insert into auth.users (id) select ('00000000-0000-0000-0001-' || lpad(i::text, 12, '0'))::uuid from generate_series(1, 30) i;
 insert into profiles (user_id, nick, share, lvl) select ('00000000-0000-0000-0001-' || lpad(i::text, 12, '0'))::uuid, 'Race_' || i, false, 20 from generate_series(1, 30) i; alter table profiles enable trigger user;
 create function zz_slow() returns trigger language plpgsql as \$\$ begin perform pg_sleep(0.05); return new; end \$\$; create trigger zz_slow before insert on team_members for each row execute function zz_slow();"
for n in 1 2; do $Q -c "select set_config('request.uid', '$(u $n)', false)" -c "select team_create('Race $n', '{\"s\":\"hex\",\"c\":\"blue\",\"y\":\"bolt\"}')" >/dev/null; done
c1=$($Q -c "select code from teams where name = 'Race 1'"); c2=$($Q -c "select code from teams where name = 'Race 2'")
join() { $Q -c "select set_config('request.uid', '$(u "$1")', false)" -c "select team_join('$2')" >/dev/null; }
join 28 "$c1" & join 28 "$c2" &
for i in $(seq 3 25); do join "$i" "$c1" & done
wait
n=$($Q -c "select count(*) from team_members m join teams t on t.id = m.team_id where t.name = 'Race 1'")
d=$($Q -c "select count(*) from (select 1 from team_members m join teams t on t.id = m.team_id where t.name like 'Race %' group by m.user_id having count(*) > 1) x")
[ "$n" = 10 ] || { echo "BŁĄD: $n osób w ekipie, limit 10"; exit 1; }
[ "$d" = 0 ] || { echo "BŁĄD: ktoś jest w dwóch ekipach"; exit 1; }
echo "ok  jednoczesne dołączanie: limit 10 osób i jedna ekipa na osobę"
