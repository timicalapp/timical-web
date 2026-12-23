cd "$(dirname "$0")"; R=$(cd .. && pwd); B=/usr/lib/postgresql/16/bin; D=$(mktemp -d); sed 's/^create extension if not exists http .*//' $R/supabase/schema.sql > $D/schema.sql
git -C $R show 40bf383:supabase/schema.sql | sed 's/^create extension if not exists http .*//' > $D/viejo.sql
cp stubs.sql casos.sql $D; chown -R postgres $D
su postgres -c "$B/initdb -A trust -D $D/d >/dev/null 2>&1; $B/pg_ctl -D $D/d -o '-p 5499 -k $D' -l $D/log -w start >/dev/null
psql -q -p 5499 -h $D -v ON_ERROR_STOP=1 -f $D/stubs.sql -f $D/viejo.sql -f $D/schema.sql -f $D/schema.sql 2>&1 | grep -v NOTICE
psql -q -p 5499 -h $D -f $D/casos.sql 2>&1
psql -q -p 5499 -h $D -v ON_ERROR_STOP=1 -f $D/viejo.sql 2>&1 | grep -v NOTICE
psql -q -p 5499 -h $D -c \"set t.uid='00000000-0000-0000-0000-000000000001'; select 'vuelta atrás: '||(fichar()->>'mensaje')\"
$B/pg_ctl -D $D/d stop >/dev/null"
