#!/usr/bin/env bash
# Proves nosca.sql on a real Postgres before it goes anywhere near Supabase.
#
#   supabase/test/run.sh            needs PostgreSQL 16 binaries (initdb, pg_ctl, psql)
#
# It starts a throwaway cluster, loads a Supabase-shaped fixture (the
# anon/authenticated roles, an auth schema with auth.uid(), a storage
# schema owned by someone else, and a non-superuser owner that bypasses
# row-level security like the dashboard does), then:
#   1. runs nosca.sql on an empty project
#   2. runs it again — must change nothing
#   3. runs behaviour.sql — sign-ups through the trigger, codes both ways,
#      what each role can read, the join/leave functions, deletion
#   4. runs the old schema.sql from git history first, then nosca.sql —
#      the upgrade path an existing project takes
#   5. the pilot's door under two real connections at once: two sign-ups
#      racing for one access code, and one of them failing after its claim
#   6. the avatars bucket on a project where this file may change the
#      storage rules: who may list it, before and after
# Every check prints PASS or FAIL. Anything but all-PASS is a bug in nosca.sql.
# An upgrade path whose commit this clone does not have prints NOT RUN.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v pg_ctl || echo /usr/lib/postgresql/16/bin/pg_ctl)")}"
[ -x "$PGBIN/initdb" ] || { echo "PostgreSQL binaries not found (set PGBIN)"; exit 2; }
D="$(mktemp -d /tmp/nosca-pg.XXXX)"; PORT=54329
RUNAS=""; if [ "$(id -u)" = "0" ]; then chown nobody "$D"; RUNAS="runuser -u nobody --"; fi
cleanup() { $RUNAS "$PGBIN/pg_ctl" -D "$D/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$D"; }
trap cleanup EXIT
$RUNAS "$PGBIN/initdb" -D "$D/data" -U super --auth=trust -E UTF8 >/dev/null
$RUNAS "$PGBIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D -c listen_addresses=''" -l "$D/log" start >/dev/null
sleep 1
PS="psql -h $D -p $PORT -U super -q -v ON_ERROR_STOP=1"; PU="psql -h $D -p $PORT -U supa -q -v ON_ERROR_STOP=1"
# One true/false query on stdin becomes a PASS or FAIL line, and a FAIL
# fails the run — the upgrade-path checks used to print FAIL and exit 0.
extra=0; VDB=fresh
verdict() { local r; r=$($PU -d "$VDB" -tA); if [ "$r" = "t" ]; then echo "PASS $1"; else echo "FAIL $2"; extra=$((extra+1)); fi; }
# A behaviour.sql run must reach its last line. One that stops part-way
# (an error under ON_ERROR_STOP) prints fewer checks, not a FAIL, so the
# end marker is a check of its own, and its absence names the error.
ended() { if grep -qx "=== done" <<<"$1"; then echo "PASS behaviour.sql ran to the end ($2)"
  else echo "FAIL behaviour.sql stopped part-way ($2): $({ grep "ERROR" <<<"$1" || echo "$1"; } | tail -1)"; extra=$((extra+1)); fi; }
$PS -d postgres -f "$HERE/fixture.sql"
grep -v "^create role\|^grant anon, authenticated, service_role to supa" "$HERE/fixture.sql" > "$D/fixture-db.sql"
for db in fresh upgrade; do createdb -h "$D" -p $PORT -U super -O supa $db; $PS -d $db -f "$D/fixture-db.sql"; done
echo "== fresh project: nosca.sql"; $PU -d fresh --single-transaction -f "$ROOT/supabase/nosca.sql" | tail -3
echo "== again (must be a no-op)"; $PU -d fresh --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null && echo ok
echo "== behaviour"; fresh=$($PU -d fresh -f "$HERE/behaviour.sql" 2>&1 || true); echo "$fresh" | grep -E "^(PASS|FAIL)" || true
ended "$fresh" "fresh project"
echo "== upgrade path: old schema.sql, then nosca.sql"
if git -C "$ROOT" cat-file -e b164831:supabase/schema.sql 2>/dev/null; then
  git -C "$ROOT" show b164831:supabase/schema.sql | $PU -d upgrade -f - >/dev/null 2>&1 || true
else echo "NOT RUN the old schema.sql: b164831 is not in this clone (git fetch --unshallow) — nosca.sql and behaviour.sql below run on an empty project"; fi
# the same behaviour checks on the upgraded project — and a FAIL here
# fails the run too: for a day one printed under a "uniq -c" count and
# was never added up
$PU -d upgrade --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null
up=$($PU -d upgrade -f "$HERE/behaviour.sql" 2>&1 || true); echo "$up" | grep -E "^(PASS|FAIL)" | sort | uniq -c | sort -rn | sed -n 1,3p
echo "$up" | grep "^FAIL" || true; extra=$((extra + $(echo "$up" | grep -c "^FAIL" || true)))
ended "$up" "upgrade path"
echo "== upgrade path: the previous nosca.sql with a guardian-linked family, then this one"
createdb -h "$D" -p $PORT -U super -O supa prev; $PS -d prev -f "$D/fixture-db.sql"
if git -C "$ROOT" show 51ca5a2:supabase/nosca.sql > "$D/prev.sql" 2>/dev/null; then
  $PU -d prev --single-transaction -f "$D/prev.sql" >/dev/null 2>&1
  $PU -d prev >/dev/null <<'SQL'
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-4111-8111-111111111111', 'c@x.ie', '{"role":"coach","name":"Coach","sport":"golf","account_type":"coach"}'),
 ('33333333-3333-4333-8333-333333333333', 'p@x.ie', '{"role":"player","name":"Parent","sport":"golf","account_type":"parent"}');
insert into auth.users (id, email, raw_user_meta_data) values
 ('44444444-4444-4444-8444-444444444444', 'j@x.ie', jsonb_build_object('role','player','name','Kid','sport','golf','account_type','junior','date_of_birth','2012-05-05','family_code',(select family_code from public.profiles where id='33333333-3333-4333-8333-333333333333'),'coach_code',(select invite_code from public.profiles where id='11111111-1111-4111-8111-111111111111')));
SQL
  $PU -d prev --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null 2>&1
  VDB=prev verdict "a guardian link became a family the parent created, with the child in it and the coach kept" "guardian → family migration" <<'SQL'
select (select count(*) from public.families) = 1
   and (select family_id from public.profiles where id='44444444-4444-4444-8444-444444444444') = (select family_id from public.profiles where id='33333333-3333-4333-8333-333333333333')
   and (select coach_id from public.profiles where id='44444444-4444-4444-8444-444444444444') = '11111111-1111-4111-8111-111111111111'
   and (select created_by from public.families limit 1) = '33333333-3333-4333-8333-333333333333'
   and not exists (select 1 from information_schema.columns where table_name='profiles' and column_name in ('guardian_id','family_code'));
SQL
else echo "NOT RUN the guardian → family migration: 51ca5a2 is not in this clone (git fetch --unshallow)"; fi
echo "== upgrade path: a push trigger written by hand, then nosca.sql"
createdb -h "$D" -p $PORT -U super -O supa handmade; $PS -d handmade -f "$D/fixture-db.sql"
$PU -d handmade --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null 2>&1
# what the founder had before section 10b existed: the URL and the secret
# typed into the function body, under a trigger of their own naming
$PU -d handmade <<'SQL' >/dev/null 2>&1
drop trigger if exists notifications_push on public.notifications;
delete from public.app_settings;
create or replace function public.notify_push() returns trigger language plpgsql security definer as $hand$
begin
  perform net.http_post(url := 'https://nosca.example/.netlify/functions/push',
    headers := jsonb_build_object('Content-Type','application/json','x-nosca-secret','s3cret-typed-by-hand'),
    body := to_jsonb(NEW));
  return NEW;
end;
$hand$;
create trigger on_notification_insert after insert on public.notifications
  for each row execute function public.notify_push();
SQL
# pg_net, as far as the trigger can tell: a net schema with an http_post
# that writes down what it was asked to send. Without it nosca.sql leaves
# the trigger off, and a broken notify_push() passes by never running —
# which is how one that called a function that did not exist, and then
# one with an ambiguous variable name, both passed this suite while every
# phone stayed quiet.
$PU -d handmade <<'SQL' >/dev/null 2>&1
create schema if not exists net;
create table if not exists net.sent (url text, headers jsonb, body jsonb);
create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
                                         headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000)
returns bigint language plpgsql as $stub$
begin insert into net.sent values (url, headers, body); return (select count(*) from net.sent); end
$stub$;
SQL
$PU -d handmade --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null 2>&1
VDB=handmade
verdict "a hand-written push trigger kept its URL and secret, and fires once" "hand-written push trigger was replaced by an unconfigured one" <<'SQL'
select (select value from public.app_settings where key='push_url') = 'https://nosca.example/.netlify/functions/push'
   and (select value from public.app_settings where key='push_secret') = 's3cret-typed-by-hand'
   and (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid
        where c.relname='notifications' and not t.tgisinternal) = 1;
SQL
# and it must actually send: one notification in, one request out, to the
# URL that was typed in, carrying the secret and the row
$PU -d handmade >/dev/null 2>&1 <<'SQL'
insert into public.access_codes (code) values ('RVNSH2'), ('RVNSH3');
insert into auth.users (id, email, raw_user_meta_data) values
 ('55555555-5555-4555-8555-555555555555', 'push@x.ie', '{"role":"coach","name":"Push","sport":"golf","account_type":"coach","access_code":"RVNSH2"}');
insert into public.notifications (user_id, kind, title, body, data)
 values ('55555555-5555-4555-8555-555555555555', 'lesson', 'Lesson logged', 'Short game', '{"screen":"lessons"}');
SQL
verdict "a notification enqueues exactly one push request, with the secret and the row" "a notification did not reach net.http_post (notify_push is silently failing)" <<'SQL'
select (select count(*) from net.sent) = 1
   and (select url from net.sent limit 1) = 'https://nosca.example/.netlify/functions/push'
   and (select headers->>'x-nosca-secret' from net.sent limit 1) = 's3cret-typed-by-hand'
   and (select body->>'title' from net.sent limit 1) = 'Lesson logged'
   and (select body->>'user_id' from net.sent limit 1) = '55555555-5555-4555-8555-555555555555';
SQL

# A FINISHED IMPORT IS ONE PUSH PER PERSON TOLD. 80 lessons and 300 files
# in two waves, then done: one request for an adult player, two for a
# junior with one adult — never one per lesson or per file — and a
# removal one per person told. The same stub as above counts them.
$PU -d handmade >/dev/null 2>&1 <<'SQL'
insert into auth.users (id, email, raw_user_meta_data) values
 ('61616161-6161-4161-8161-616161616161', 'imp.coach@x.ie', '{"role":"coach","name":"Imp Coach","sport":"golf","account_type":"coach","access_code":"RVNSH3"}'),
 ('62626262-6262-4262-8262-626262626262', 'imp.adult@x.ie', '{"role":"player","name":"Imp Adult","sport":"golf","account_type":"adult","date_of_birth":"1990-01-01"}'),
 ('63636363-6363-4363-8363-636363636363', 'imp.parent@x.ie', '{"role":"player","name":"Imp Parent","sport":"golf","account_type":"parent","date_of_birth":"1980-01-01"}');
insert into auth.users (id, email, raw_user_meta_data) values
 ('64646464-6464-4464-8464-646464646464', 'imp.kid@x.ie', jsonb_build_object('role','player','name','Imp Kid','sport','golf','account_type','junior','date_of_birth','2014-01-01',
   'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = '63636363-6363-4363-8363-636363636363')));
update public.profiles set coach_id = '61616161-6161-4161-8161-616161616161' where id in ('62626262-6262-4262-8262-626262626262', '64646464-6464-4464-8464-646464646464');
create table public.t_sent (k text primary key, n int);
do $t$
declare pl uuid; b uuid; c int; w jsonb; ls jsonb; who text;
begin
  foreach who in array array['adult', 'kid'] loop
    pl := case who when 'adult' then '62626262-6262-4262-8262-626262626262'::uuid else '64646464-6464-4464-8464-646464646464'::uuid end;
    b := gen_random_uuid();
    perform set_config('request.jwt.claims', '{"sub":"61616161-6161-4161-8161-616161616161","role":"authenticated"}', true);
    execute 'set local role authenticated';
    perform public.import_begin(b, pl, 'golf');
    execute 'reset role';
    -- 80 days, 300 files: four a day for the first 60, three for the last 20, every one uploaded
    select jsonb_agg(jsonb_build_object('day', (current_date - 400 + d)::text, 'focus', 'Putting', 'files',
             (select jsonb_agg(jsonb_build_object('path', 'import/' || b || '/' || gen_random_uuid() || '.jpg', 'kind', 'photo',
                                                  'hash', encode(sha256(convert_to(who || d || '-' || k, 'UTF8')), 'hex')))
                from generate_series(1, case when d <= 60 then 4 else 3 end) k)) order by d) into ls
      from generate_series(1, 80) d;
    insert into storage.objects (bucket_id, name) select 'media', f->>'path' from jsonb_array_elements(ls) l, jsonb_array_elements(l->'files') f;
    select count(*) into c from net.sent;
    perform set_config('request.jwt.claims', '{"sub":"61616161-6161-4161-8161-616161616161","role":"authenticated"}', true);
    execute 'set local role authenticated';
    perform public.import_lessons(b, (select jsonb_agg(x) from jsonb_array_elements(ls) with ordinality t(x, i) where i <= 50), false);
    perform public.import_lessons(b, (select jsonb_agg(x) from jsonb_array_elements(ls) with ordinality t(x, i) where i > 50), false);
    perform public.import_lessons(b, '[]'::jsonb, true);
    execute 'reset role';
    insert into public.t_sent values (who, (select count(*) from net.sent) - c);
    if who = 'adult' then
      select count(*) into c from net.sent;
      perform set_config('request.jwt.claims', '{"sub":"61616161-6161-4161-8161-616161616161","role":"authenticated"}', true);
      execute 'set local role authenticated';
      perform public.undo_import(b);
      execute 'reset role';
      insert into public.t_sent values ('removed', (select count(*) from net.sent) - c);
      insert into public.t_sent values ('files', (select count(*) from public.lesson_media where storage_path like 'import/%'));
    end if;
  end loop;
end $t$;
SQL
verdict "a finished import of 80 lessons and 300 files enqueues one push per person told (1 for an adult, 2 for a junior with one adult), and a removal one" "an import pushed per lesson or per file, or not at all" <<'SQL'
select (select n from public.t_sent where k = 'adult') = 1 and (select n from public.t_sent where k = 'kid') = 2
   and (select n from public.t_sent where k = 'removed') = 1
   and (select count(*) from public.lessons where import_id is not null) = 80
   and (select count(*) from public.lesson_media where import_id is not null) = 300
   and (select count(*) from net.sent where body->>'title' = '80 lessons imported') = 2
   and (select count(*) from net.sent where body->>'title' = 'Imp''s lessons imported') = 1;
SQL

echo "== upgrade path: the nosca.sql before imports, holding lessons and files, then this one"
createdb -h "$D" -p $PORT -U super -O supa withdata; $PS -d withdata -f "$D/fixture-db.sql"
if git -C "$ROOT" show 969a788:supabase/nosca.sql > "$D/pre-import.sql" 2>/dev/null; then
  $PU -d withdata --single-transaction -f "$D/pre-import.sql" >/dev/null 2>&1
  $PU -d withdata >/dev/null 2>&1 <<'SQL'
insert into auth.users (id, email, raw_user_meta_data) values
 ('71717171-7171-4171-8171-717171717171', 'up.coach@x.ie', '{"role":"coach","name":"Up Coach","sport":"tennis","account_type":"coach"}'),
 ('72727272-7272-4272-8272-727272727272', 'up.player@x.ie', '{"role":"player","name":"Up Player","sport":"tennis","account_type":"adult","date_of_birth":"1991-01-01"}');
update public.profiles set coach_id = '71717171-7171-4171-8171-717171717171' where id = '72727272-7272-4272-8272-727272727272';
insert into public.lessons (id, coach_id, player_id, focus, lesson_date) values
 ('73737373-7373-4373-8373-737373737373', '71717171-7171-4171-8171-717171717171', '72727272-7272-4272-8272-727272727272', 'Serve', '2026-01-10'),
 ('74747474-7474-4474-8474-747474747474', '71717171-7171-4171-8171-717171717171', '72727272-7272-4272-8272-727272727272', 'Rally', '2026-02-10');
insert into public.lesson_media (lesson_id, kind, storage_path) values
 ('73737373-7373-4373-8373-737373737373', 'video', '71717171-7171-4171-8171-717171717171/73737373-7373-4373-8373-737373737373/1-a.mp4'),
 ('74747474-7474-4474-8474-747474747474', 'photo', '71717171-7171-4171-8171-717171717171/74747474-7474-4474-8474-747474747474/2-b.jpg');
-- WHOSE ROW IT IS, BEFORE THIS FILE (5 December): on the older project a
-- player writes role = 'coach' onto their own row, and an account that is
-- nobody's coach logs a lesson for a player it knows the id of. Written
-- down here as it happens, put back, and tried again after the upgrade.
insert into auth.users (id, email, raw_user_meta_data) values
 ('75757575-7575-4575-8575-757575757575', 'up.stranger@x.ie', '{"role":"player","name":"Up Stranger","sport":"tennis","account_type":"adult","date_of_birth":"1990-01-01"}');
create table public.t_whose (k text primary key, v text);
do $t$
begin
  perform set_config('request.jwt.claims', '{"sub":"72727272-7272-4272-8272-727272727272","role":"authenticated"}', true);
  execute 'set local role authenticated';
  update public.profiles set role = 'coach' where id = '72727272-7272-4272-8272-727272727272';
  execute 'reset role';
  insert into public.t_whose values ('role before', (select role from public.profiles where id = '72727272-7272-4272-8272-727272727272'));
  update public.profiles set role = 'player' where id = '72727272-7272-4272-8272-727272727272';
  perform set_config('request.jwt.claims', '{"sub":"75757575-7575-4575-8575-757575757575","role":"authenticated"}', true);
  execute 'set local role authenticated';
  insert into public.lessons (coach_id, player_id, focus) values ('75757575-7575-4575-8575-757575757575', '72727272-7272-4272-8272-727272727272', 'From a stranger');
  execute 'reset role';
  insert into public.t_whose values ('lesson before', (select count(*)::text from public.lessons where coach_id = '75757575-7575-4575-8575-757575757575'));
  delete from public.lessons where coach_id = '75757575-7575-4575-8575-757575757575';
  delete from public.notifications where user_id = '72727272-7272-4272-8272-727272727272';
end $t$;
SQL
  $PU -d withdata --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null
  $PU -d withdata --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null
  VDB=withdata verdict "an older project with lessons and files upgrades: the lessons view ends on the import columns, every row and file kept, the guard and the hold in place" "the upgrade over lessons and files went wrong" <<'SQL'
select (select string_agg(column_name, ',' order by ordinal_position desc) from (select column_name, ordinal_position from information_schema.columns
          where table_schema = 'public' and table_name = 'lessons_view' order by ordinal_position desc limit 2) x) = 'import_key,import_id'
   and (select count(*) from public.lessons_view where import_id is null) = 2
   and (select count(*) from public.lesson_media) = 2
   and (select count(*) from public.import_areas) > 40
   and exists (select 1 from pg_trigger where tgname = 'lesson_media_import_guard')
   and exists (select 1 from pg_policies where tablename = 'lessons' and policyname = 'lessons: an import is held until it is done' and permissive = 'RESTRICTIVE')
   and public.import_lessons(null, null, null) is null;
SQL
  $PU -d withdata >/dev/null 2>&1 <<'SQL'
do $t$
declare res text;
begin
  perform set_config('request.jwt.claims', '{"sub":"72727272-7272-4272-8272-727272727272","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    update public.profiles set role = 'coach' where id = '72727272-7272-4272-8272-727272727272';
    res := 'written';
  exception when insufficient_privilege then res := 'refused';
  end;
  update public.profiles set bio = 'Still mine to write' where id = '72727272-7272-4272-8272-727272727272';
  execute 'reset role';
  insert into public.t_whose values ('role after', res);
  perform set_config('request.jwt.claims', '{"sub":"75757575-7575-4575-8575-757575757575","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    insert into public.lessons (coach_id, player_id, focus) values ('75757575-7575-4575-8575-757575757575', '72727272-7272-4272-8272-727272727272', 'From a stranger');
    res := 'written';
  exception when insufficient_privilege then res := 'refused';
  end;
  execute 'reset role';
  insert into public.t_whose values ('lesson after', res);
  perform set_config('request.jwt.claims', '{"sub":"71717171-7171-4171-8171-717171717171","role":"authenticated"}', true);
  execute 'set local role authenticated';
  insert into public.lessons (coach_id, player_id, focus) values ('71717171-7171-4171-8171-717171717171', '72727272-7272-4272-8272-727272727272', 'From their coach');
  execute 'reset role';
end $t$;
SQL
  # the door on an older project: shut from the first run, the coach who was there before it untouched
  $PU -d withdata >/dev/null 2>&1 <<'SQL' || true
insert into auth.users (id, email, raw_user_meta_data) values
 ('76767676-7676-4676-8676-767676767676', 'up.new.coach@x.ie', '{"role":"coach","name":"Up New Coach","sport":"tennis","account_type":"coach"}');
SQL
  VDB=withdata verdict "on an older project the door is shut from the first run: the coach who was there is a coach still, with their code and their players, nobody is the pilot's own account yet, and a new coach with no access code gets no account" "the door on an upgraded project" <<'SQL'
select not public.coach_signup_open()
   and (select role = 'coach' and invite_code is not null and not is_admin from public.profiles where id = '71717171-7171-4171-8171-717171717171')
   and (select coach_id from public.profiles where id = '72727272-7272-4272-8272-727272727272') = '71717171-7171-4171-8171-717171717171'
   and (select count(*) from public.profiles where is_admin) = 0
   and (select count(*) from public.access_codes) = 0
   and not exists (select 1 from auth.users where id = '76767676-7676-4676-8676-767676767676');
SQL
  VDB=withdata verdict "on an older project a player wrote role = 'coach' onto their own row and a stranger logged them a lesson; after this file neither can, the player's own details are still theirs, and their coach still writes for them" "the upgrade left a row writable by somebody it is not for" <<'SQL'
select (select v from public.t_whose where k = 'role before') = 'coach'
   and (select v from public.t_whose where k = 'lesson before') = '1'
   and (select v from public.t_whose where k = 'role after') = 'refused'
   and (select v from public.t_whose where k = 'lesson after') = 'refused'
   and (select role = 'player' and bio = 'Still mine to write' from public.profiles where id = '72727272-7272-4272-8272-727272727272')
   and (select count(*) from public.lessons where focus = 'From their coach') = 1
   and (select count(*) from public.lessons where focus = 'From a stranger') = 0;
SQL
else echo "NOT RUN the upgrade over lessons and files: 969a788 is not in this clone (git fetch --unshallow)"; fi

echo "== the pilot's door: two sign-ups at once for one access code"
createdb -h "$D" -p $PORT -U super -O supa door; $PS -d door -f "$D/fixture-db.sql"
$PU -d door --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null 2>&1
$PU -d door >/dev/null 2>&1 <<'SQL'
insert into public.access_codes (code, label) values ('RACE22', 'one code, two people'), ('RACE33', 'given back');
SQL
# wait until the other connection is asleep inside its transaction, the code claimed and not yet committed
asleep() { local n=0; until [ "$($PU -d door -tAc "select count(*) from pg_stat_activity where pid <> pg_backend_pid() and query like '%pg_sleep(3)%'")" = "1" ] || [ $n -gt 100 ]; do sleep 0.1; n=$((n+1)); done; }
ms() { echo $(( $(date +%s%N) / 1000000 )); }
# the first holds the code inside an open transaction for three seconds; the second arrives inside them
$PU -d door >/dev/null 2>&1 <<'SQL' &
begin;
insert into auth.users (id, email, raw_user_meta_data) values
 ('a1000000-0000-4000-8000-000000000001', 'first@x.ie', '{"role":"coach","name":"First","sport":"golf","account_type":"coach","access_code":"RACE22"}');
select pg_sleep(3);
commit;
SQL
asleep; t0=$(ms)
$PU -d door >/dev/null 2>&1 <<'SQL' || true
insert into auth.users (id, email, raw_user_meta_data) values
 ('a2000000-0000-4000-8000-000000000002', 'second@x.ie', '{"role":"coach","name":"Second","sport":"golf","account_type":"coach","access_code":"race22"}');
SQL
waited=$(( $(ms) - t0 )); wait
VDB=door verdict "two sign-ups racing for one access code: the second waits on the first's claim, then gets no account — one code, one coach" "a code made two coaches, or neither, or the second never waited" <<SQL
select (select count(*) from public.profiles where role = 'coach') = 1
   and (select used_by from public.access_codes where code = 'RACE22') = 'a1000000-0000-4000-8000-000000000001'
   and not exists (select 1 from auth.users where id = 'a2000000-0000-4000-8000-000000000002')
   and $waited > 1500;
SQL
# the first claims the code and then its sign-up fails; the second, waiting on it, is given the code
$PU -d door >/dev/null 2>&1 <<'SQL' &
begin;
insert into auth.users (id, email, raw_user_meta_data) values
 ('a3000000-0000-4000-8000-000000000003', 'failed@x.ie', '{"role":"coach","name":"Failed","sport":"golf","account_type":"coach","access_code":"RACE33"}');
select pg_sleep(3);
rollback;
SQL
asleep; t0=$(ms)
$PU -d door >/dev/null 2>&1 <<'SQL' || true
insert into auth.users (id, email, raw_user_meta_data) values
 ('a4000000-0000-4000-8000-000000000004', 'next@x.ie', '{"role":"coach","name":"Next","sport":"golf","account_type":"coach","access_code":"RACE33"}');
SQL
waited=$(( $(ms) - t0 )); wait
VDB=door verdict "a sign-up that fails after claiming its code gives it back: the next person, already waiting, gets the account" "a failed sign-up burnt its code" <<SQL
select not exists (select 1 from auth.users where id = 'a3000000-0000-4000-8000-000000000003')
   and (select role from public.profiles where id = 'a4000000-0000-4000-8000-000000000004') = 'coach'
   and (select used_by from public.access_codes where code = 'RACE33') = 'a4000000-0000-4000-8000-000000000004'
   and $waited > 1500;
SQL
# the founder's account, the switch and the codes are his, not the file's: running it again changes none of them
$PU -d door >/dev/null 2>&1 <<'SQL'
update public.profiles set is_admin = true where id = (select id from auth.users where lower(email) = lower('First@X.ie'));
insert into public.app_settings (key, value) values ('coach_signup', 'open') on conflict (key) do update set value = excluded.value;
SQL
$PU -d door --single-transaction -f "$ROOT/supabase/nosca.sql" > "$D/door-again.txt" 2>/dev/null
VDB=door verdict "running nosca.sql again leaves the door as the founder left it — open, his the account that issues, every code as it was — and its last row says so" "re-running the file moved the switch, the founder's account or a code" <<SQL
select public.coach_signup_open()
   and (select is_admin from public.profiles where id = 'a1000000-0000-4000-8000-000000000001')
   and (select count(*) from public.profiles where is_admin) = 1
   and (select count(*) from public.access_codes where used_at is not null) = 2
   and $(grep -c "open to all coaches" "$D/door-again.txt") = 1;
SQL
$PU -d door >/dev/null 2>&1 <<'SQL'
insert into public.app_settings (key, value) values ('coach_signup', 'code') on conflict (key) do update set value = excluded.value;
SQL
$PU -d door --single-transaction -f "$ROOT/supabase/nosca.sql" > "$D/door-shut.txt" 2>/dev/null
VDB=door verdict "shut, the last row says how many codes are out and whose account issues them" "the last row does not say where the door stands" <<SQL
select $(grep -c "by access code — 0 unused, 2 used; issued by First" "$D/door-shut.txt") = 1;
SQL

# PROFILE PICTURES ARE NOT LISTED. Every database above has its storage
# tables owned by somebody else, as some projects do, so nosca.sql may
# not touch their policies there and says "create in the dashboard". This
# one is a project where it may — and one that ran the earlier file, so
# the old rule ("avatars: anyone can see a picture") is there to be
# taken away. Asked as nobody, as a signed-in stranger and as the owner.
echo "== profile pictures: who may list the avatars bucket"
createdb -h "$D" -p $PORT -U super -O supa storage; $PS -d storage -f "$D/fixture-db.sql"
$PS -d storage -c "alter table storage.objects owner to supa; alter table storage.buckets owner to supa;"
$PU -d storage >/dev/null <<'SQL'
create policy "avatars: anyone can see a picture" on storage.objects for select to anon, authenticated using (bucket_id = 'avatars');
insert into storage.objects (bucket_id, name) values
  ('avatars', 'aaaaaaaa-0000-4000-8000-000000000001/avatar-1764930000000.jpg'),
  ('avatars', 'bbbbbbbb-0000-4000-8000-000000000002/avatar-1764930000001.jpg'),
  ('media',   'aaaaaaaa-0000-4000-8000-000000000001/lesson/clip.mp4');
-- one statement as somebody (null: not signed in): "ok <rows>" or the refusal's code
create function public.t_as(p_uid uuid, p_sql text) returns text language plpgsql as $f$
declare n int; said text;
begin
  perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}' else format('{"sub":"%s","role":"authenticated"}', p_uid) end, true);
  execute format('set local role %I', case when p_uid is null then 'anon' else 'authenticated' end);
  begin execute p_sql; get diagnostics n = row_count; said := 'ok ' || n;
  exception when others then said := sqlstate; end;
  execute 'reset role';
  return said;
end $f$;
SQL
before=$($PU -d storage -tAc "select public.t_as(null, \$\$select 1 from storage.objects where bucket_id = 'avatars'\$\$)")
$PU -d storage --single-transaction -f "$ROOT/supabase/nosca.sql" > "$D/storage-run.txt" 2>/dev/null
VDB=storage verdict "the avatars bucket is listed by nobody: not signed in it showed every picture's name under the old rule and shows none now, a signed-in stranger sees none, and a person sees their own folder" "the avatars bucket can still be listed by somebody it does not belong to" <<SQL
select '$before' = 'ok 2'
   and public.t_as(null, \$\$select 1 from storage.objects where bucket_id = 'avatars'\$\$) = 'ok 0'
   and public.t_as(null, \$\$select 1 from storage.objects\$\$) = 'ok 0'
   and public.t_as('cccccccc-0000-4000-8000-000000000003', \$\$select 1 from storage.objects where bucket_id = 'avatars'\$\$) = 'ok 0'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', \$\$select 1 from storage.objects where bucket_id = 'avatars'\$\$) = 'ok 1'
   and not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'avatars: anyone can see a picture')
   and (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'avatars:%') = 4
   and not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'avatars:%' and 'anon' = any (roles))
   and $(grep -c "OK — 5 policies on media, 4 on avatars" "$D/storage-run.txt") = 1
   and $(grep -c "AND DELETE" "$D/storage-run.txt") = 0;
SQL
VDB=storage verdict "a person still changes their own picture: a new file in their own folder, the old one replaced and removed; never in anybody else's folder, and never without signing in" "a person cannot change their own picture, or can change somebody else's" <<SQL
select public.t_as('aaaaaaaa-0000-4000-8000-000000000001', \$\$insert into storage.objects (bucket_id, name) values ('avatars', 'aaaaaaaa-0000-4000-8000-000000000001/avatar-2.jpg')\$\$) = 'ok 1'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', \$\$insert into storage.objects (bucket_id, name) values ('avatars', 'bbbbbbbb-0000-4000-8000-000000000002/planted.jpg')\$\$) = '42501'
   and public.t_as(null, \$\$insert into storage.objects (bucket_id, name) values ('avatars', 'aaaaaaaa-0000-4000-8000-000000000001/anon.jpg')\$\$) = '42501'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', \$\$update storage.objects set owner = 'aaaaaaaa-0000-4000-8000-000000000001' where bucket_id = 'avatars'\$\$) = 'ok 2'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', \$\$delete from storage.objects where bucket_id = 'avatars' and name like '%avatar-1764930000000.jpg'\$\$) = 'ok 1'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', \$\$delete from storage.objects where bucket_id = 'avatars'\$\$) = 'ok 1'
   and (select count(*) from storage.objects where bucket_id = 'avatars' and name like 'bbbbbbbb%') = 1
   and public.t_as('cccccccc-0000-4000-8000-000000000003', \$\$select 1 from storage.objects where bucket_id = 'media'\$\$) = 'ok 0'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', \$\$select 1 from storage.objects where bucket_id = 'media'\$\$) = 'ok 1';
SQL
# A FILE A LESSON STILL NAMES IS NOBODY'S TO DELETE (12 December). Every clip
# a coach films lives in the coach's folder, so "your own folder" let a coach
# whose player had left empty every lesson between them. The clip, its poster
# beside it, and a stray upload no lesson names; then the lesson lets it go.
$PU -d storage >/dev/null <<'SQL'
insert into public.lessons (id, focus) values ('dddddddd-0000-4000-8000-000000000004', 'Driving');
insert into public.lesson_media (lesson_id, kind, storage_path) values
  ('dddddddd-0000-4000-8000-000000000004', 'video', 'aaaaaaaa-0000-4000-8000-000000000001/lesson/clip.mp4');
insert into storage.objects (bucket_id, name) values
  ('media', 'aaaaaaaa-0000-4000-8000-000000000001/lesson/clip.mp4.jpg'),
  ('media', 'aaaaaaaa-0000-4000-8000-000000000001/lesson/stray.mp4');
SQL
VDB=storage verdict "a file a lesson still names is nobody's to delete from the bucket, its poster too — not even from the uploader's own folder — while a stray upload no lesson names still is, and only by its owner" "a file a lesson still names could be deleted straight from the bucket" <<'SQL'
select public.t_as('aaaaaaaa-0000-4000-8000-000000000001', $$delete from storage.objects where bucket_id = 'media' and name like '%/clip.mp4'$$) = 'ok 0'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', $$delete from storage.objects where bucket_id = 'media' and name like '%/clip.mp4.jpg'$$) = 'ok 0'
   and public.t_as('cccccccc-0000-4000-8000-000000000003', $$delete from storage.objects where bucket_id = 'media'$$) = 'ok 0'
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', $$delete from storage.objects where bucket_id = 'media' and name like '%/stray.mp4'$$) = 'ok 1';
SQL
$PU -d storage >/dev/null -c "delete from public.lessons where id = 'dddddddd-0000-4000-8000-000000000004';"
# (one statement reads the bucket as it stood when it began: the clip and its poster, kept above, then both deleted)
VDB=storage verdict "once its lesson has let a file go, its owner deletes it and its poster, as the app always has: the row first, then the file" "a file whose lesson let it go could not be deleted by its owner" <<'SQL'
select (select count(*) from storage.objects where bucket_id = 'media' and name like 'aaaaaaaa-0000-4000-8000-000000000001/lesson/clip.mp4%') = 2
   and public.t_as('aaaaaaaa-0000-4000-8000-000000000001', $$delete from storage.objects where bucket_id = 'media'$$) = 'ok 2';
SQL
# and where the file may NOT change the storage rules, the old one stays — so the last row says to delete it by hand
$PS -d door -c "create policy \"avatars: anyone can see a picture\" on storage.objects for select to anon, authenticated using (bucket_id = 'avatars');"
$PU -d door --single-transaction -f "$ROOT/supabase/nosca.sql" > "$D/door-storage.txt" 2>/dev/null
VDB=door verdict "where nosca.sql may not change the storage rules, its last row says the old listing rule is still there and must be deleted by hand" "a project left with the old listing rule is told nothing" <<SQL
select $(grep -c 'create in the dashboard.*AND DELETE the policy "avatars: anyone can see a picture"' "$D/door-storage.txt") = 1
   and $(grep -c "AND DELETE" "$D/storage-run.txt") = 0;
SQL

# GROWING UP ON THE RE-RUN (11 December). A project that ran the file
# before it: a junior who signed up as one and is 19 by the date, in a
# parent's family, a line the parent wrote in the junior's thread. Run
# this file (twice): the junior graduates at once — an adult's account,
# out of the family, which stays the parent's — with the day's notices
# once, and the old line carries its sender's name.
echo "== upgrade path: the nosca.sql before growing up, a junior already past 18, then this one (twice)"
createdb -h "$D" -p $PORT -U super -O supa grown; $PS -d grown -f "$D/fixture-db.sql"
if git -C "$ROOT" show 7e9106b:supabase/nosca.sql > "$D/pre-grown.sql" 2>/dev/null; then
  $PU -d grown --single-transaction -f "$D/pre-grown.sql" >/dev/null 2>&1
  $PU -d grown >/dev/null 2>&1 <<'SQL'
insert into public.access_codes (code) values ('GROWN2');
insert into auth.users (id, email, raw_user_meta_data) values
 ('81818181-8181-4181-8181-818181818181', 'g.coach@x.ie', '{"role":"coach","name":"Grown Coach","sport":"golf","account_type":"coach","access_code":"GROWN2"}'),
 ('82828282-8282-4282-8282-828282828282', 'g.parent@x.ie', '{"role":"player","name":"Gwen Parent","sport":"golf","account_type":"parent","date_of_birth":"1975-01-01"}');
insert into auth.users (id, email, raw_user_meta_data) values
 ('83838383-8383-4383-8383-838383838383', 'g.kid@x.ie', jsonb_build_object('role','player','name','Gus Grown','sport','golf','account_type','junior',
   'date_of_birth', (current_date - interval '19 years')::date::text,
   'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = '82828282-8282-4282-8282-828282828282')));
update public.profiles set coach_id = '81818181-8181-4181-8181-818181818181' where id = '83838383-8383-4383-8383-838383838383';
insert into public.messages (coach_id, player_id, sender_id, body) values
 ('81818181-8181-4181-8181-818181818181', '83838383-8383-4383-8383-838383838383', '82828282-8282-4282-8282-828282828282', 'Gus has a cold');
SQL
  $PU -d grown --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null 2>&1
  $PU -d grown --single-transaction -f "$ROOT/supabase/nosca.sql" >/dev/null 2>&1
  VDB=grown verdict "on the re-run a junior already past 18 graduates at once — an adult's account, out of the family, which stays the parent's — told once with the parent and the coach, and an old line carries its sender's name" "the re-run left a grown junior in the family, told twice or nobody, or an old line unnamed" <<'SQL'
select (select account_type = 'adult' and family_id is null from public.profiles where id = '83838383-8383-4383-8383-838383838383')
   and (select family_id is not null from public.profiles where id = '82828282-8282-4282-8282-828282828282')
   and (select sender_name from public.messages where body = 'Gus has a cold') = 'Gwen Parent'
   and (select count(*) from public.notifications where kind = 'growing' and user_id = '83838383-8383-4383-8383-838383838383' and title = 'Your account is yours alone now') = 1
   and (select count(*) from public.notifications where kind = 'growing' and user_id = '82828282-8282-4282-8282-828282828282' and title = 'Gus is 18') = 1
   and (select count(*) from public.notifications where kind = 'growing' and user_id = '81818181-8181-4181-8181-818181818181' and title = 'Gus Grown is 18') = 1;
SQL
else echo "NOT RUN the re-run's graduation: 7e9106b is not in this clone (git fetch --unshallow)"; fi

# the fresh run's own FAILs, read from what it printed: running
# behaviour.sql a second time on the same database stopped at its first
# sign-up (the account was already there), counted nothing, and so no
# FAIL from the fresh run ever reached this total
fails=$(echo "$fresh" | grep -c "^FAIL" || true)
echo "== FAIL count: $((fails + extra))"; [ "$((fails + extra))" = "0" ]
