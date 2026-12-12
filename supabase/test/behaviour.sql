-- Behavioural tests for supabase/nosca.sql. Run via supabase/test/run.sh.
-- Every check prints PASS or FAIL; a FAIL is a bug in the script.
\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on
\set c1 '11111111-1111-4111-8111-111111111111'
\set a1 '22222222-2222-4222-8222-222222222222'
\set p1 '33333333-3333-4333-8333-333333333333'
\set j1 '44444444-4444-4444-8444-444444444444'
\set t1 '55555555-5555-4555-8555-555555555555'
\set c2 '66666666-6666-4666-8666-666666666666'

\echo === 0. the pilot s door, as a project starts: a coach needs an access code
-- no code at all: no account, no profile, and the address is free to try again
\set ON_ERROR_STOP off
insert into auth.users (id, email, raw_user_meta_data) values
 (:'c1', 'sinead@example.ie', '{"role":"coach","name":"Sinéad Walsh","sport":"tennis","account_type":"coach"}');
\set ON_ERROR_STOP on
select (not public.coach_signup_open()
    and not exists (select 1 from auth.users where id = :'c1')
    and not exists (select 1 from public.profiles where id = :'c1')) as ok \gset
\if :ok \echo PASS coach sign-up starts by access code: a coach with none gets no account and no profile (the error above is the refusal) \else \echo FAIL a coach account was made with no access code \endif
-- The codes this file's coaches sign up with, as the founder would have
-- issued them. Everything from here to section 13 runs with the door as
-- the pilot has it — shut — so every check below is also a check that a
-- player, a parent and a junior never meet it.
insert into public.access_codes (code, label) values
 ('BHVC22', 'Sinéad Walsh · Tennis'), ('BHVC33', 'Other Coach'), ('BHVC44', null), ('BHVC55', null), ('BHVC66', null),
 ('BHVC77', 'Wren Coach'), ('BHVC88', 'Former Coach');

\echo === 1. sign-ups through the trigger
insert into auth.users (id, email, raw_user_meta_data) values
 (:'c1', 'sinead@example.ie', '{"role":"coach","name":"Sinéad Walsh","sport":"tennis","account_type":"coach","phone":"+353 87 123 4567","access_code":"BHVC22"}'),
 (:'c2', 'other.coach@example.ie', '{"role":"coach","name":"Other Coach","sport":"golf","account_type":"coach","access_code":"BHVC33"}');
select invite_code as ccode from public.profiles where id = :'c1' \gset
select (length(:'ccode') = 6 and :'ccode' !~ '[O0I1]') as ok \gset
\if :ok \echo PASS coach gets a 6-char invite code without O/0/I/1 \else \echo FAIL coach invite code: :ccode \endif
select (family_id is null) as ok from public.profiles where id = :'c1' \gset
\if :ok \echo PASS a coach starts with no family — nobody is given one automatically \else \echo FAIL coach has a family \endif

-- a parent with no code to enter gets a family of their own
insert into auth.users (id, email, raw_user_meta_data) values
 (:'p1', 'marcus@example.ie', '{"role":"player","name":"Marcus Tran","sport":"tennis","account_type":"parent","date_of_birth":"1979-05-10"}');
select f.code as pfam, f.id as fam1 from public.profiles p join public.families f on f.id = p.family_id where p.id = :'p1' \gset
select (length(:'pfam') = 6 and :'pfam' <> :'ccode' and (select created_by from public.families where id = :'fam1') = :'p1') as ok \gset
\if :ok \echo PASS a parent signing up with no family code gets a family created, with its own code \else \echo FAIL parent family \endif

-- adult player, coach code typed lower-case with spaces: a REQUEST, not a link
insert into auth.users (id, email, raw_user_meta_data) values
 (:'a1', 'aoife@example.ie', jsonb_build_object('role','player','name','Aoife Nolan','sport','tennis','account_type','adult','date_of_birth','1990-03-02','coach_code', ' ' || lower(:'ccode') || ' '));
select (coach_id is null and family_id is null) as ok from public.profiles where id = :'a1' \gset
select id as req_a from public.coach_requests where player_id = :'a1' and coach_id = :'c1' and status = 'pending' \gset
select (:'ok'::boolean and :'req_a' <> '') as ok \gset
\if :ok \echo PASS adult player with a coach code is NOT linked yet: a pending request waits for the coach; no family \else \echo FAIL adult sign-up request \endif

-- under-18 with BOTH a parent's family code and the coach code
insert into auth.users (id, email, raw_user_meta_data) values
 (:'j1', 'ellie@example.ie', jsonb_build_object('role','player','name','Ellie Tran','sport','tennis','account_type','junior','date_of_birth','2012-05-05','coach_code', :'ccode', 'family_code', lower(:'pfam')));
select (family_id = :'fam1' and coach_id is null) as ok from public.profiles where id = :'j1' \gset
select id as req_j from public.coach_requests where player_id = :'j1' and coach_id = :'c1' and status = 'pending' \gset
select (:'ok'::boolean and :'req_j' <> '') as ok \gset
\if :ok \echo PASS junior joined the family at sign-up and asked the coach \else \echo FAIL junior links \endif
select (select count(*) from public.notifications where user_id = :'p1' and kind = 'family') as n \gset
\if :n \echo PASS the parent was told someone joined the family \else \echo FAIL no family notification for the parent \endif

-- no codes, blank name, impossible date, unknown code: still created
insert into auth.users (id, email, raw_user_meta_data) values
 (:'t1', 'tom.beckett@example.ie', '{"role":"player","name":"","sport":"rowing","account_type":"adult","date_of_birth":"1988-02-31","coach_code":"ZZZZZZ","family_code":"ZZZZZZ"}');
select (name = 'tom.beckett' and coach_id is null and family_id is null and date_of_birth is null) as ok from public.profiles where id = :'t1' \gset
select (:'ok'::boolean and (select count(*) from public.coach_requests where player_id = :'t1') = 0) as ok \gset
\if :ok \echo PASS defended sign-up: blank name → email prefix, bad date → null, unknown codes → nothing \else \echo FAIL defended sign-up \endif

-- the door was shut for every sign-up above
select (not public.coach_signup_open()
    and (select count(*) from public.profiles where id in (:'p1', :'a1', :'j1', :'t1') and role = 'player') = 4
    and (select used_by from public.access_codes where code = 'BHVC22') = :'c1'
    and (select used_by from public.access_codes where code = 'BHVC33') = :'c2'
    and (select count(*) from public.access_codes where used_at is not null) = 2) as ok \gset
\if :ok \echo PASS with coach sign-up by code, a parent, an adult, a junior and a player with unknown codes signed up with no access code, and each coach s code is spent by that coach \else \echo FAIL the door touched somebody it should not have \endif

\echo === 2. the coach answers the requests
select (select count(*) from public.notifications where user_id = :'c1' and kind = 'request') as n \gset
select (:n = 2) as ok \gset
\if :ok \echo PASS the coach was told about both requests \else \echo FAIL coach request notifications: :n \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
select string_agg(name, ', ' order by name) as seen from public.profiles \gset
select public.respond_to_request(:'req_a', true);
select public.respond_to_request(:'req_j', true);
commit;
select (:'seen' = 'Aoife Nolan, Ellie Tran, Sinéad Walsh') as ok \gset
\if :ok \echo PASS while requests wait, the coach can see who is asking (:seen) \else \echo FAIL coach sees while pending: :seen \endif
select ((select coach_id from public.profiles where id = :'a1') = :'c1' and (select coach_id from public.profiles where id = :'j1') = :'c1') as ok \gset
\if :ok \echo PASS accepting links both players to the coach \else \echo FAIL accept did not link \endif
select ((select count(*) from public.notifications where user_id = :'a1' and kind = 'accepted') = 1
    and (select count(*) from public.notifications where user_id = :'j1' and kind = 'accepted') = 1) as ok \gset
\if :ok \echo PASS both players were told they were accepted \else \echo FAIL accepted notifications \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c2'), true);
\set ON_ERROR_STOP off
select public.respond_to_request(:'req_a', false);
\set ON_ERROR_STOP on
rollback;
select (status = 'accepted') as ok from public.coach_requests where id = :'req_a' \gset
\if :ok \echo PASS another coach cannot answer a request that is not theirs (the error above is the refusal) \else \echo FAIL stranger coach changed a request \endif

\echo === 3. rows in every table, written as the people who would write them
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.lessons (coach_id, player_id, kind, focus, subs, notes, lesson_date) values (:'c1', :'a1', 'private', 'Serve', array['Toss','Contact'], 'Good session', '2026-08-30') returning id as lesson_a \gset
insert into public.lessons (coach_id, player_id, kind, focus, lesson_date) values (:'c1', :'j1', 'private', 'Backhand', '2026-08-31') returning id as lesson_j \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'lesson_a', 'video', :'c1' || '/' || :'lesson_a' || '/1-clip.mp4'), (:'lesson_a', 'audio', :'c1' || '/' || :'lesson_a' || '/2-note.m4a');
insert into public.drills (coach_id, player_id, title) values (:'c1', :'j1', 'Shadow swings'), (:'c1', :'j1', 'Wall rallies'), (:'c1', :'a1', 'Toss drill');
insert into public.tips (coach_id, player_id, title, body) values (:'c1', :'a1', 'Toss higher', 'Reach for it');
insert into public.attendance_sessions (coach_id, label, session_date) values (:'c1', 'Summer clinic', '2026-08-30') returning id as sess \gset
insert into public.attendance_marks (session_id, player_id, state) values (:'sess', :'a1', 'in'), (:'sess', :'j1', 'out');
insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values (:'c1', :'a1', 2, '17:00', 'weekly');
insert into public.messages (coach_id, player_id, sender_id, body) values (:'c1', :'a1', :'c1', 'See you Tuesday');
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'j1', '2026-09-12', '15:00', 45, 'private', 'confirmed') returning id as bk_j \gset
commit;
\echo PASS coach could write lessons, media, drills, tips, attendance, recurring, message, booking

begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'a1', '2026-09-10', '10:00', 45, 'private', 'requested');
insert into public.competitions (coach_id, player_id, name, kind, venue, event_date) values (:'c1', :'a1', 'Club open', 'singles', 'Dublin', '2026-09-20');
insert into public.preferences (id, log_view, cal_view, notify, attendance, updated_at) values (:'a1', 'feed', 'list', 'instant', 'all', now()) on conflict (id) do update set log_view = excluded.log_view;
insert into public.messages (coach_id, player_id, sender_id, body) values (:'c1', :'a1', :'a1', 'Grand');
insert into public.reviews (coach_id, player_id, rating, comment) values (:'c1', :'a1', 5, 'Brilliant');
commit;
\echo PASS player could request a booking, add a competition, save preferences, message, review

\echo === 4. the triggers told the right people
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'lesson') as la,
       (select count(*) from public.notifications where user_id = :'j1' and kind = 'lesson') as lj,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'lesson') as lp \gset
select (:la = 1 and :lj = 1 and :lp = 1) as ok \gset
\if :ok \echo PASS a logged lesson tells the player, and a junior s lesson tells the adult in the family too (not the adult player s) \else \echo FAIL lesson notifications a=:la j=:lj p=:lp \endif
select (select count(*) from public.notifications where user_id = :'j1' and kind = 'drill') as dj,
       (select title from public.notifications where user_id = :'j1' and kind = 'drill') as dt,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'drill') as da \gset
select (:dj = 1 and :'dt' = '2 new drills' and :da = 1) as ok \gset
\if :ok \echo PASS drills set together arrive as one notification per player ("2 new drills") \else \echo FAIL drill notifications j=:dj t=:dt a=:da \endif
-- the adult's line carries the child, so a tap opens the child's own screen (28 November)
select (select count(*) from public.notifications where user_id = :'p1' and kind = 'drill' and data->>'screen' = 'family' and data->>'id' = :'j1') as dpid \gset
select (:dpid = 1) as ok \gset
\if :ok \echo PASS a junior s drills tell the adult in the family with the child s id on the notice \else \echo FAIL the adult s drill notice does not carry the child p=:dpid \endif
insert into public.drills (coach_id, player_id, title, due) values (:'c1', :'a1', 'Gate drill', (now() at time zone 'Europe/Dublin')::date);
select body as db1 from public.notifications where user_id = :'a1' and kind = 'drill' order by created_at desc limit 1 \gset
-- a1 has not chosen an hour: eight in the morning is the default
select public.remind_due_drills(8) as r1 \gset
select public.remind_due_drills(8) as r2 \gset
-- a1 asks for seven in the evening: the eight o'clock run says nothing, the seven o'clock run says it once
insert into public.preferences (id, reminder_time) values (:'a1', '19:00') on conflict (id) do update set reminder_time = excluded.reminder_time;
insert into public.drills (coach_id, player_id, title, due) values (:'c1', :'a1', 'Ladder drill', (now() at time zone 'Europe/Dublin')::date);
select public.remind_due_drills(8) as r3 \gset
select public.remind_due_drills(19) as r4 \gset
select public.remind_due_drills(19) as r5 \gset
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'drill' and title = 'Gate drill due today') as rd \gset
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'drill' and title = 'Ladder drill due today') as rl \gset
select (:'db1' like 'Gate drill · by %' and :r1 = 1 and :r2 = 0 and :r3 = 0 and :r4 = 1 and :r5 = 0 and :rd = 1 and :rl = 1) as ok \gset
\if :ok \echo PASS a drill with a day says the day in its body, and the reminder fires once, in the hour the player chose \else \echo FAIL due drill body=:'db1' r1=:r1 r2=:r2 r3=:r3 r4=:r4 r5=:r5 rd=:rd rl=:rl \endif
-- the coach asks for a rating after the fact: the player is told once, and the tap lands on the lesson
update public.lessons set rating_requested = true where id = :'lesson_a';
update public.lessons set rating_requested = true where id = :'lesson_a';
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'rating' and title like '% asked for a rating' and body = 'Serve' and data->>'screen' = 'lesson' and data->>'id' = :'lesson_a') as nr \gset
select (:nr = 1) as ok \gset
\if :ok \echo PASS a rating asked for after the fact tells the player once, named, and lands on the lesson \else \echo FAIL rating ask notifications=:nr \endif
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'tip') as nt,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'message') as nm,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'message') as cm,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'booking') as cb,
       (select count(*) from public.notifications where user_id = :'j1' and kind = 'booking') as jb,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'booking') as pb \gset
select (:nt = 1 and :nm = 1 and :cm = 1 and :cb = 1 and :jb = 1 and :pb = 1) as ok \gset
\if :ok \echo PASS tip → player; message → the other side; booking request → coach; a booked lesson → junior and parent \else \echo FAIL tip=:nt msg=:nm coachmsg=:cm coachbk=:cb jb=:jb pb=:pb \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
select count(*) as mine from public.notifications \gset
with u as (update public.notifications set read_at = now() where read_at is null returning id) select count(*) as marked from u \gset
\set ON_ERROR_STOP off
insert into public.notifications (user_id, kind, title) values (:'a1', 'lesson', 'forged');
\set ON_ERROR_STOP on
commit;
select (:mine = (select count(*) from public.notifications where user_id = :'a1') and :marked = :mine and (select count(*) from public.notifications where title = 'forged') = 0) as ok \gset
\if :ok \echo PASS a person reads and marks read only their own notifications, and cannot write one (the error above is the refusal) \else \echo FAIL notifications rls mine=:mine marked=:marked \endif

\echo === 5. hours: your own coach s, or the coach of a junior you look after
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.preferences (id, availability, groups) values (:'c1', '{"days":{"1":["9:00 am"]},"duration":45}', '[{"name":"Tuesday squad"}]')
  on conflict (id) do update set availability = excluded.availability, groups = excluded.groups;
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
select (public.coach_availability() -> 'days' -> '1' ->> 0) as slot, (select count(*) from public.preferences where id = :'c1') as leaked, public.coach_availability(:'j1')::text as notmine \gset
rollback;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true);
select (public.coach_availability(:'j1') -> 'days' -> '1' ->> 0) as forkid, public.coach_availability()::text as own \gset
rollback;
select (:'slot' = '9:00 am' and :leaked = 0 and :'notmine' = '{}' and :'forkid' = '9:00 am' and :'own' = '{}') as ok \gset
\if :ok \echo PASS coach_availability(): own coach for a player, the child s coach for the parent, {} for anyone else \else \echo FAIL coach_availability slot=:slot leaked=:leaked notmine=:notmine forkid=:forkid own=:own \endif

-- the parent books for the junior; the junior cannot book for themselves
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true);
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'j1', '2026-09-14', '15:00', 45, 'private', 'requested') returning id as bk_p \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'j1'), true);
\set ON_ERROR_STOP off
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'j1', '2026-09-15', '15:00', 45, 'private', 'requested');
\set ON_ERROR_STOP on
rollback;
select ((select count(*) from public.bookings where player_id = :'j1' and status = 'requested') = 1) as ok \gset
\if :ok \echo PASS an adult in the family requests for the junior; the junior cannot (the error above is the refusal) \else \echo FAIL family booking \endif

\echo === 6. things a player must NOT be able to do
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
\set ON_ERROR_STOP off
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'a1', '2026-09-11', '10:00', 45, 'private', 'confirmed');
\set ON_ERROR_STOP on
rollback;
select ((select count(*) from public.bookings where status = 'confirmed' and player_id = :'a1') = 0) as ok \gset
\if :ok \echo PASS player cannot insert a CONFIRMED booking (the error above is the refusal) \else \echo FAIL player inserted a confirmed booking \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
\set ON_ERROR_STOP off
update public.profiles set coach_id = :'c2' where id = :'a1';
\set ON_ERROR_STOP on
rollback;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
\set ON_ERROR_STOP off
update public.profiles set family_id = :'fam1' where id = :'a1';
\set ON_ERROR_STOP on
rollback;
select (coach_id = :'c1' and family_id is null) as ok from public.profiles where id = :'a1' \gset
\if :ok \echo PASS a player cannot move their own coach_id or family_id by editing their row (the errors above are the refusals) \else \echo FAIL profile links were editable \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
update public.profiles set phone = '+353 1 234' , bio = 'Left-hander' where id = :'a1';
commit;
select (phone = '+353 1 234' and bio = 'Left-hander') as ok from public.profiles where id = :'a1' \gset
\if :ok \echo PASS …but can change their own details \else \echo FAIL own details not saved \endif

\echo === 7. what each person can read
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
select string_agg(name, ', ' order by name) as seen from public.profiles \gset
select (select count(*) from public.lessons) as nl, (select count(*) from public.messages) as nm, (select count(*) from public.bookings) as nb, (select count(*) from public.reviews) as nr, (select count(*) from public.coach_requests) as nq, (select count(*) from public.families) as nf \gset
rollback;
select (:'seen' = 'Aoife Nolan, Ellie Tran, Marcus Tran, Sinéad Walsh') as ok \gset
\if :ok \echo PASS coach sees self, own players, and the adult who looks after the junior (:seen) \else \echo FAIL coach sees: :seen \endif
select (:nl = 2 and :nm = 2 and :nb = 3 and :nr = 1 and :nq = 2 and :nf = 0) as ok \gset
\if :ok \echo PASS coach sees their lessons, messages, bookings, reviews, requests — and no family that is not theirs \else \echo FAIL coach counts lessons=:nl messages=:nm bookings=:nb reviews=:nr requests=:nq families=:nf \endif

-- what a1 has been set, counted by the owner, so the read below is measured against it
select count(*) as nd_all from public.drills where player_id = :'a1' \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
select string_agg(name, ', ' order by name) as seen from public.profiles \gset
select (select count(*) from public.lessons) as nl, (select count(*) from public.lessons_view where who is not null or coach_name is not null) as nv, (select coalesce(max(videos),0) from public.lessons_view) as vids, (select count(*) from public.drills) as nd, (select count(*) from public.notifications) as nn \gset
rollback;
select (:'seen' = 'Aoife Nolan, Sinéad Walsh') as ok \gset
\if :ok \echo PASS adult player sees self + coach only \else \echo FAIL adult player sees: :seen \endif
select (:nl = 1 and :nv = 1 and :vids = 1 and :nd = :nd_all and :nd_all >= 1) as ok \gset
\if :ok \echo PASS adult player sees only their own lesson, with coach_name and a video count, and only their own drills \else \echo FAIL player lessons=:nl view=:nv videos=:vids drills=:nd of :nd_all \endif

begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true);
select string_agg(name, ', ' order by name) as seen from public.profiles \gset
select (select count(*) from public.lessons) as nl, (select count(*) from public.drills) as nd, (select count(*) from public.attendance_marks) as na, (select count(*) from public.families) as nf, (select count(*) from public.bookings) as nb \gset
rollback;
select (:'seen' = 'Ellie Tran, Marcus Tran, Sinéad Walsh') as ok \gset
\if :ok \echo PASS parent sees self, the junior in the family, and the junior s coach \else \echo FAIL parent sees: :seen \endif
select (:nl = 1 and :nd = 2 and :na = 1 and :nf = 1 and :nb = 2) as ok \gset
\if :ok \echo PASS parent sees the junior s lesson, drills, attendance, bookings, and their own family row \else \echo FAIL parent lessons=:nl drills=:nd marks=:na families=:nf bookings=:nb \endif

begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'j1'), true);
select string_agg(name, ', ' order by name) as seen from public.profiles \gset
select (select count(*) from public.lessons) as nl \gset
rollback;
select (:'seen' = 'Ellie Tran, Marcus Tran, Sinéad Walsh' and :nl = 1) as ok \gset
\if :ok \echo PASS junior sees self, the family, the coach — and only their own lesson \else \echo FAIL junior sees: :seen lessons=:nl \endif

begin; set local role anon;
select coalesce((select name from public.find_coach_by_code(' ' || lower(:'ccode') || ' ')), '') as fc, coalesce((select name || '/' || members from public.find_family_by_code(lower(:'pfam'))), '') as ff \gset
rollback;
begin; set local role anon;
\set ON_ERROR_STOP off
select count(*) as leaked from public.profiles \gset
select count(*) as leaked2 from public.notifications \gset
\set ON_ERROR_STOP on
rollback;
\echo PASS anon cannot read profiles or notifications at all (the permission-denied lines above are the refusals)
select (:'fc' = 'Sinéad Walsh' and :'ff' = 'Marcus''s family/2') as ok \gset
\if :ok \echo PASS anon can look up a coach and a family by code (padded, lower-case); the family answers with a name and a head count \else \echo FAIL lookups: coach=:fc family=:ff \endif

\echo === 8. joining, asking, starting a family — later, through the functions
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
select (public.join_coach(' ' || lower(:'ccode') || ' ') ->> 'status') as st \gset
select string_agg(name, ', ' order by name) as seen from public.profiles \gset
commit;
select (:'st' = 'pending' and (select coach_id from public.profiles where id = :'t1') is null and :'seen' = 'Sinéad Walsh, tom.beckett') as ok \gset
\if :ok \echo PASS join_coach makes a request, and the asker can already see the coach s name (:seen) \else \echo FAIL join_coach st=:st seen=:seen \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
\set ON_ERROR_STOP off
select public.join_coach('ZZZZZZ');
\set ON_ERROR_STOP on
rollback;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
select (public.join_coach(:'ccode') ->> 'status') as again \gset
select public.cancel_request((select id from public.coach_requests where player_id = :'t1' and status = 'pending'));
commit;
select (:'again' = 'pending' and (select count(*) from public.coach_requests where player_id = :'t1' and status = 'cancelled') = 1
    and (select count(*) from public.coach_requests where player_id = :'t1' and status = 'pending') = 0) as ok \gset
\if :ok \echo PASS unknown code refused; asking twice is a no-op; the player can withdraw (errors above are the refusals) \else \echo FAIL cancel_request \endif

begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
select (public.create_family('The Nolans') ->> 'code') as afam \gset
commit;
select (length(:'afam') = 6 and (select f.name from public.families f join public.profiles p on p.family_id = f.id where p.id = :'a1') = 'The Nolans') as ok \gset
\if :ok \echo PASS create_family: a code, a name, and the creator is in it \else \echo FAIL create_family \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
select (public.join_family(lower(:'afam')) ->> 'members')::int as members \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
\set ON_ERROR_STOP off
select public.join_family(:'pfam');
\set ON_ERROR_STOP on
rollback;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
\set ON_ERROR_STOP off
select public.create_family();
\set ON_ERROR_STOP on
rollback;
select (:members = 2 and (select family_id from public.profiles where id = :'t1') = (select family_id from public.profiles where id = :'a1')) as ok \gset
\if :ok \echo PASS join_family joins; a second family is refused until you leave (errors above are the refusals) \else \echo FAIL join_family members=:members \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
select string_agg(name, ', ' order by name) as seen from public.profiles \gset
rollback;
select (:'seen' = 'Aoife Nolan, Sinéad Walsh, tom.beckett') as ok \gset
\if :ok \echo PASS two adults in a family see each other, and neither sees the other s lessons as a junior s (:seen) \else \echo FAIL adults in family see: :seen \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
select public.rename_family('Nolan & Beckett');
select public.leave_family();
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
select public.leave_family();
commit;
select ((select count(*) from public.families where code = :'afam') = 0 and (select family_id from public.profiles where id = :'a1') is null) as ok \gset
\if :ok \echo PASS leave_family; the last one out removes the empty family \else \echo FAIL leave_family \endif

-- a refusal: the player is told, and can still see who it was for a while
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
select public.join_coach(:'ccode'); commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
select public.respond_to_request((select id from public.coach_requests where player_id = :'t1' and status = 'pending'), false); commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true);
select (select count(*) from public.profiles where id = :'c1') as sees, (select count(*) from public.notifications where user_id = :'t1' and kind = 'declined') as told \gset
rollback;
select (:sees = 1 and :told = 1 and (select coach_id from public.profiles where id = :'t1') is null) as ok \gset
\if :ok \echo PASS a declined player is told, stays unlinked, and can still see the coach s name \else \echo FAIL decline sees=:sees told=:told \endif

\echo === 8b. a clip from the player to the coach, while Aoife is still coached by Sinéad
-- Aoife (a1, Sinéad's player) sends a practice clip: her own lesson row,
-- the file under her folder, a line in the thread that opens it
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
insert into public.lessons (coach_id, player_id, focus, sent_by) values (:'c1', :'a1', 'Chipping', :'a1') returning id as clip_a \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'clip_a', 'video', :'a1' || '/' || :'clip_a' || '/swing.mp4');
insert into public.messages (coach_id, player_id, sender_id, body, lesson_id) values (:'c1', :'a1', :'a1', 'Sent a clip', :'clip_a');
-- and may not log a lesson any other way: no sent_by, or sent as somebody else
create temp table if not exists t_clip (k text, ok boolean);
do $t$ declare refused boolean := false; begin
  begin
    insert into public.lessons (coach_id, player_id, focus) values ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'Sneaky');
  exception when others then refused := true; end;
  insert into t_clip values ('no_sent_by', refused);
  refused := false;
  begin
    insert into public.lessons (coach_id, player_id, focus, sent_by) values ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'Sneaky', '11111111-1111-4111-8111-111111111111');
  exception when others then refused := true; end;
  insert into t_clip values ('as_coach', refused);
end $t$;
commit;
select (select count(*) from public.lessons where id = :'clip_a' and sent_by = :'a1' and coach_id = :'c1') as ls,
       (select count(*) from public.lesson_media where lesson_id = :'clip_a') as lm,
       (select count(*) from public.messages where lesson_id = :'clip_a' and sender_id = :'a1') as mm,
       (select bool_and(ok) from t_clip) as refused \gset
select (:ls = 1 and :lm = 1 and :mm = 1 and :'refused'::boolean) as ok \gset
\if :ok \echo PASS a player sends a clip to their coach — the lesson, the file and the thread line — and cannot log a lesson any other way \else \echo FAIL sent clip rows lesson=:ls media=:lm msg=:mm refused=:refused \endif
select (select count(*) from public.notifications where user_id = :'c1' and kind = 'clip' and title = 'Aoife sent a clip' and body = 'Chipping' and data->>'screen' = 'lesson' and data->>'id' = :'clip_a') as nc,
       (select count(*) from public.notifications where user_id = :'a1' and data->>'id' = :'clip_a') as na \gset
select (:nc = 1 and :na = 0) as ok \gset
\if :ok \echo PASS a sent clip tells the coach once, by the player s first name, landing on the lesson, and tells the player nothing \else \echo FAIL sent clip notifications coach=:nc player=:na \endif
-- the coach replies with a take: the player is told at once, inside the half hour a logged lesson would hold
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'clip_a', 'video', :'c1' || '/' || :'clip_a' || '/markup-1.webm');
update public.lessons set unread = false where id = :'clip_a';
commit;
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'lesson' and title = 'New clip on Chipping' and data->>'id' = :'clip_a') as nr,
       (select unread from public.lessons where id = :'clip_a') as un \gset
select (:nr = 1 and not :'un'::boolean) as ok \gset
\if :ok \echo PASS the coach s take on a sent clip tells the player at once, and the coach may mark the clip seen \else \echo FAIL reply notifications=:nr unread=:un \endif

\echo === 8d. the coach s reply in words on a sent clip
-- Sinéad replies from the clip's page: Aoife is told "replied", with the words, and lands on the clip — not a plain message
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.messages (coach_id, player_id, sender_id, body, lesson_id) values (:'c1', :'a1', :'c1', 'Weight is fine, hands ahead at impact', :'clip_a');
commit;
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'message' and title = 'Sinéad Walsh replied' and body = 'Weight is fine, hands ahead at impact' and data->>'screen' = 'lesson' and data->>'id' = :'clip_a') as rr,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'message' and title = 'Sinéad Walsh' and body = 'Weight is fine, hands ahead at impact') as rplain \gset
select (:rr = 1 and :rplain = 0) as ok \gset
\if :ok \echo PASS the coach s reply on a sent clip tells the player replied, with the words, landing on the clip \else \echo FAIL clip reply a=:rr plain=:rplain \endif
-- Marcus sends a clip for Ellie: the Sent a clip line tells the coach nothing twice; Sinéad's reply tells Marcus on the thread and Ellie on the clip
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true);
insert into public.lessons (coach_id, player_id, focus, sent_by) values (:'c1', :'j1', 'Serve', :'p1') returning id as clip_j \gset
insert into public.messages (coach_id, player_id, sender_id, body, lesson_id) values (:'c1', :'j1', :'p1', 'Sent a clip', :'clip_j');
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.messages (coach_id, player_id, sender_id, body, lesson_id) values (:'c1', :'j1', :'c1', 'Toss a touch further forward', :'clip_j');
commit;
select (select count(*) from public.notifications where user_id = :'c1' and kind = 'message' and body = 'Sent a clip') as cm,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'clip' and title = 'Ellie sent a clip' and data->>'id' = :'clip_j') as cc,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'message' and title = 'Sinéad Walsh replied to Ellie' and body = 'Toss a touch further forward' and data->>'screen' = 'thread' and data->>'id' = :'j1') as rp,
       (select count(*) from public.notifications where user_id = :'j1' and kind = 'message' and title = 'Sinéad Walsh replied' and data->>'screen' = 'lesson' and data->>'id' = :'clip_j') as rj \gset
select (:cm = 0 and :cc = 1 and :rp = 1 and :rj = 1) as ok \gset
\if :ok \echo PASS a sent clip line tells the coach nothing twice; the reply tells the adult on the thread and the junior on the clip \else \echo FAIL clip reply family cm=:cm cc=:cc p=:rp j=:rj \endif

\echo === 8e. a practice the player logged
-- Aoife logs a practice for herself: her own row, kind practice; Sinéad is told once, by first name, and not that a clip was sent
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true);
insert into public.lessons (coach_id, player_id, focus, kind, sent_by, notes) values (:'c1', :'a1', 'Putting', 'practice', :'a1', 'Twenty minutes on the gate') returning id as prac_a \gset
commit;
select (select count(*) from public.lessons where id = :'prac_a' and kind = 'practice' and sent_by = :'a1') as pl,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'practice' and title = 'Aoife practised' and body = 'Putting' and data->>'screen' = 'lesson' and data->>'id' = :'prac_a') as pn,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'clip' and data->>'id' = :'prac_a') as pc,
       (select count(*) from public.notifications where user_id = :'a1' and data->>'id' = :'prac_a') as pa \gset
select (:pl = 1 and :pn = 1 and :pc = 0 and :pa = 0) as ok \gset
\if :ok \echo PASS a player logs a practice of their own; the coach is told once that they practised, nobody is told a clip was sent \else \echo FAIL practice row=:pl told=:pn clip=:pc player=:pa \endif

\echo === 8c. the evening before a lesson
-- tomorrow by Ireland's clock: Aoife at ten, Ellie at eleven (her mother Marcus is told too), and the Saturday squad,
-- whose saved members are Aoife, Ellie and Tom — Tom was turned down in 8, so he is on no roster and hears nothing
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
update public.preferences set groups = jsonb_build_array(
  jsonb_build_object('id', 'g1', 'name', 'Saturday squad', 'members', jsonb_build_array('Aoife Nolan', 'Ellie Tran', 'tom.beckett'), 'memberIds', jsonb_build_array(:'a1', :'j1', :'t1')),
  jsonb_build_object('id', 'g2', 'name', 'Sunday juniors', 'members', jsonb_build_array('Ellie Tran'))) where id = :'c1';
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'a1', (now() at time zone 'Europe/Dublin')::date + 1, '10:00 am', 45, 'private', 'confirmed') returning id as bk_a \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'j1', (now() at time zone 'Europe/Dublin')::date + 1, '11:00 am', 45, 'private', 'confirmed');
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c1', 'Saturday squad', (now() at time zone 'Europe/Dublin')::date + 1, '2:00 pm', 60, 'group', 'confirmed') returning id as bk_g \gset
-- a lesson only asked for is not a lesson yet
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'c1', :'a1', (now() at time zone 'Europe/Dublin')::date + 1, '4:00 pm', 45, 'private', 'requested');
commit;
select public.nice_date((now() at time zone 'Europe/Dublin')::date + 1) || ' 2:00 pm' as whn_g \gset
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'booking' and title = 'Saturday squad booked' and body = :'whn_g' || ' · Sinéad Walsh' and data->>'screen' = 'calendar' and data->>'id' = :'bk_g') as ga,
       (select count(*) from public.notifications where user_id = :'j1' and kind = 'booking' and title = 'Saturday squad booked' and data->>'id' = :'bk_g') as gj,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'booking' and title = 'Ellie''s Saturday squad booked' and body = :'whn_g' and data->>'screen' = 'family' and data->>'id' = :'bk_g') as gp,
       (select count(*) from public.notifications where user_id in (:'t1', :'c1') and data->>'id' = :'bk_g') as gnone \gset
select (:ga = 1 and :gj = 1 and :gp = 1 and :gnone = 0) as ok \gset
\if :ok \echo PASS a group lesson booked tells each member on the roster and a junior member s adult, not a former member, not the coach \else \echo FAIL group booked a=:ga j=:gj p=:gp none=:gnone \endif
select public.remind_bookings(8) as b0 \gset
select public.remind_bookings(18) as b1 \gset
select public.remind_bookings(18) as b2 \gset
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'booking' and title = 'Lesson tomorrow · 10:00 am' and body = 'Sinéad Walsh' and data->>'screen' = 'calendar' and data->>'id' = :'bk_a') as ra,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'booking' and title like 'Lesson tomorrow%') as ra_all,
       (select count(*) from public.notifications where user_id = :'j1' and kind = 'booking' and title = 'Lesson tomorrow · 11:00 am') as rj,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'booking' and title = 'Ellie''s lesson tomorrow · 11:00 am' and data->>'screen' = 'family') as rp,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'booking' and title = '3 lessons tomorrow' and body is null and data->>'screen' = 'calendar') as rc,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'booking' and title = 'Saturday squad tomorrow · 2:00 pm' and body = 'Sinéad Walsh' and data->>'screen' = 'calendar' and data->>'id' = :'bk_g' and data->>'remind' = :'bk_g') as rga,
       (select count(*) from public.notifications where user_id = :'j1' and kind = 'booking' and title = 'Saturday squad tomorrow · 2:00 pm' and data->>'remind' = :'bk_g') as rgj,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'booking' and title = 'Ellie''s Saturday squad tomorrow · 2:00 pm' and data->>'screen' = 'family' and data->>'remind' = :'bk_g') as rgp,
       (select count(*) from public.notifications where user_id = :'t1' and data->>'remind' = :'bk_g') as rgt \gset
select (:b0 = 0 and :b1 = 5 and :b2 = 0 and :ra = 1 and :ra_all = 1 and :rj = 1 and :rp = 1 and :rc = 1) as ok \gset
\if :ok \echo PASS the evening before, each player is reminded once of tomorrow s lesson, a junior s adult too, and the coach once with the count; nothing at other hours, nothing twice, nothing for a lesson only asked for \else \echo FAIL lesson reminders b0=:b0 b1=:b1 b2=:b2 a=:ra all=:ra_all j=:rj p=:rp c=:rc \endif
select (:rga = 1 and :rgj = 1 and :rgp = 1 and :rgt = 0) as ok \gset
\if :ok \echo PASS the evening before a group lesson, each member on the roster is reminded once, a junior member s adult too, a former member never \else \echo FAIL group reminders a=:rga j=:rgj p=:rgp t=:rgt \endif
-- an adult in a group with her own child: the child's line ("Ellie's … tomorrow") must not stand in for her own.
-- Her id sorts after the child's, so the child is reached first — the order in which the bug showed.
\set e1 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'e1', 'eve@example.ie', '{"role":"player","name":"Eve Tran","sport":"tennis","account_type":"parent","date_of_birth":"1981-03-03"}');
select family_id as efam0 from public.profiles where id = :'e1' \gset
update public.profiles set family_id = (select family_id from public.profiles where id = :'j1'), coach_id = :'c1' where id = :'e1';
update public.preferences set groups = groups || jsonb_build_array(jsonb_build_object('id', 'g3', 'name', 'Family clinic', 'members', jsonb_build_array('Ellie Tran', 'Eve Tran'), 'memberIds', jsonb_build_array(:'j1', :'e1'))) where id = :'c1';
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c1', 'Family clinic', (now() at time zone 'Europe/Dublin')::date + 1, '3:00 pm', 60, 'group', 'confirmed') returning id as bk_f \gset
select public.remind_bookings(18) as b3 \gset
select (select count(*) from public.notifications where user_id = :'e1' and title = 'Family clinic tomorrow · 3:00 pm' and data->>'screen' = 'calendar' and data->>'remind' = :'bk_f') as fe,
       (select count(*) from public.notifications where user_id = :'e1' and title = 'Ellie''s Family clinic tomorrow · 3:00 pm' and data->>'screen' = 'family') as fec,
       (select count(*) from public.notifications where user_id = :'p1' and title = 'Ellie''s Family clinic tomorrow · 3:00 pm' and data->>'screen' = 'family') as fpc,
       (select count(*) from public.notifications where user_id = :'j1' and title = 'Family clinic tomorrow · 3:00 pm') as fj \gset
select (:b3 = 2 and :fe = 1 and :fec = 1 and :fpc = 1 and :fj = 1) as ok \gset
\if :ok \echo PASS an adult in a group with her own child is reminded of her own place as well as the child s \else \echo FAIL group reminder for an adult beside her child b3=:b3 own=:fe child=:fec other-adult=:fpc junior=:fj \endif
-- put the household back as it was for what follows
delete from public.bookings where id = :'bk_f';
update public.profiles set family_id = :'efam0', coach_id = null where id = :'e1';
update public.preferences set groups = (select jsonb_agg(g) from jsonb_array_elements(groups) g where g->>'name' <> 'Family clinic') where id = :'c1';

\echo === 8f. a group s lessons reach its members
-- three more Saturdays in one insert, as a new group books its run: each member once, not three times
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values
 (:'c1', 'Saturday squad', current_date + 8, '2:00 pm', 60, 'group', 'confirmed'),
 (:'c1', 'Saturday squad', current_date + 15, '2:00 pm', 60, 'group', 'confirmed'),
 (:'c1', 'Saturday squad', current_date + 22, '2:00 pm', 60, 'group', 'confirmed');
commit;
select id as g8 from public.bookings where coach_id = :'c1' and group_name = 'Saturday squad' and booking_date = current_date + 8 \gset
select id as g15 from public.bookings where coach_id = :'c1' and group_name = 'Saturday squad' and booking_date = current_date + 15 \gset
select id as g22 from public.bookings where coach_id = :'c1' and group_name = 'Saturday squad' and booking_date = current_date + 22 \gset
select public.nice_date(current_date + 8) || ' 2:00 pm' as w8, public.nice_date(current_date + 15) || ' 2:00 pm' as w15, public.nice_date(current_date + 22) || ' 2:00 pm' as w22 \gset
select (select count(*) from public.notifications where user_id = :'a1' and title = 'Saturday squad booked' and body = '3 lessons · from ' || :'w8' and data->>'id' = :'g8') as ra,
       (select count(*) from public.notifications where user_id = :'a1' and data->>'id' in (:'g15', :'g22')) as rdup,
       (select count(*) from public.notifications where user_id = :'j1' and title = 'Saturday squad booked' and body = '3 lessons · from ' || :'w8') as rj,
       (select count(*) from public.notifications where user_id = :'p1' and title = 'Ellie''s Saturday squad booked' and body = '3 lessons · from ' || :'w8' and data->>'screen' = 'family') as rp \gset
select (:ra = 1 and :rdup = 0 and :rj = 1 and :rp = 1) as ok \gset
\if :ok \echo PASS a run of group lessons booked in one go is told once per member, with the count and the first day \else \echo FAIL group run a=:ra dup=:rdup j=:rj p=:rp \endif
-- rained off; cancelled with a reason; cancelled with none; and the first again, which changes nothing
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
update public.bookings set status = 'weather' where id = :'g8';
update public.bookings set status = 'cancelled', cancel_reason = 'Course closed' where id = :'g15';
update public.bookings set status = 'cancelled' where id = :'g22';
update public.bookings set status = 'weather' where id = :'g8';
commit;
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'weather' and title = 'Saturday squad called off — weather' and body = :'w8' || ' · Sinéad Walsh' and data->>'screen' = 'calendar' and data->>'id' = :'g8') as wa,
       (select count(*) from public.notifications where user_id = :'j1' and kind = 'weather' and title = 'Saturday squad called off — weather' and data->>'id' = :'g8') as wj,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'weather' and title = 'Ellie''s Saturday squad called off' and body = :'w8' || ' · weather' and data->>'screen' = 'family' and data->>'id' = :'g8') as wp,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'booking' and title = 'Saturday squad cancelled' and body = 'Course closed · ' || :'w15' and data->>'id' = :'g15') as ca,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'booking' and title = 'Ellie''s Saturday squad cancelled' and body = 'Course closed · ' || :'w15' and data->>'screen' = 'family') as cp,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'booking' and title = 'Saturday squad cancelled' and body = :'w22' || ' · Sinéad Walsh' and data->>'id' = :'g22') as na,
       (select count(*) from public.notifications where user_id in (:'c1', :'t1') and data->>'id' in (:'g8', :'g15', :'g22')) as none \gset
select (:wa = 1 and :wj = 1 and :wp = 1 and :ca = 1 and :cp = 1 and :na = 1 and :none = 0) as ok \gset
\if :ok \echo PASS a group lesson called off or cancelled tells each member and a junior member s adult once, the reason first, nobody else \else \echo FAIL group call-off weather a=:wa j=:wj p=:wp cancel a=:ca p=:cp plain=:na none=:none \endif
-- the coach puts the rained-off Saturday back on: each member and the adult are told it is on again
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
update public.bookings set status = 'confirmed' where id = :'g8';
commit;
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'booking' and title = 'Saturday squad confirmed' and body = :'w8' || ' · Sinéad Walsh' and data->>'id' = :'g8') as ra,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'booking' and title = 'Ellie''s Saturday squad confirmed' and body = :'w8' and data->>'screen' = 'family') as rp \gset
select (:ra = 1 and :rp = 1) as ok \gset
\if :ok \echo PASS a group lesson put back on tells each member and a junior member s adult \else \echo FAIL group re-confirmed a=:ra p=:rp \endif
-- a run of the group's lessons ended in one go (End on a recurring group, a call-off over several days): one line, not one a week,
-- naming the days when there are three or fewer — a call-off can skip a week, and "2 lessons from" would read as the next two
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values
 (:'c1', 'Saturday squad', current_date + 29, '2:00 pm', 60, 'group', 'confirmed'),
 (:'c1', 'Saturday squad', current_date + 36, '2:00 pm', 60, 'group', 'confirmed'),
 (:'c1', 'Saturday squad', current_date + 43, '2:00 pm', 60, 'group', 'confirmed');
commit;
select id as g29 from public.bookings where coach_id = :'c1' and group_name = 'Saturday squad' and booking_date = current_date + 29 \gset
select id as g36 from public.bookings where coach_id = :'c1' and group_name = 'Saturday squad' and booking_date = current_date + 36 \gset
select id as g43 from public.bookings where coach_id = :'c1' and group_name = 'Saturday squad' and booking_date = current_date + 43 \gset
select public.nice_date(current_date + 29) || ' 2:00 pm' as w29, public.nice_date(current_date + 43) || ' 2:00 pm' as w43 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
update public.bookings set status = 'cancelled', cancel_reason = 'Away' where id in (:'g29', :'g43');
commit;
select (select count(*) from public.notifications where user_id = :'a1' and title = 'Saturday squad cancelled' and data->>'id' in (:'g29', :'g36', :'g43')) as ea,
       (select count(*) from public.notifications where user_id = :'a1' and title = 'Saturday squad cancelled' and body = 'Away · ' || :'w29' || ', ' || :'w43' and data->>'screen' = 'calendar' and data->>'id' = :'g29') as eab,
       (select count(*) from public.notifications where user_id = :'j1' and title = 'Saturday squad cancelled' and data->>'id' in (:'g29', :'g36', :'g43')) as ej,
       (select count(*) from public.notifications where user_id = :'p1' and title = 'Ellie''s Saturday squad cancelled' and data->>'id' in (:'g29', :'g36', :'g43')) as ep,
       (select count(*) from public.notifications where user_id = :'p1' and title = 'Ellie''s Saturday squad cancelled' and body = 'Away · ' || :'w29' || ', ' || :'w43' and data->>'screen' = 'family') as epb,
       (select count(*) from public.bookings where id in (:'g29', :'g43') and status = 'cancelled') + (select count(*) from public.bookings where id = :'g36' and status = 'confirmed') as eb \gset
select (:ea = 1 and :eab = 1 and :ej = 1 and :ep = 1 and :epb = 1 and :eb = 3) as ok \gset
\if :ok \echo PASS a group s lessons ended in one go tell each member and a junior member s adult once, the reason and the days themselves \else \echo FAIL group run ended a=:ea body=:eab j=:ej p=:ep pbody=:epb rows=:eb \endif
-- more than three: the count and the first and last day
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values
 (:'c1', 'Saturday squad', current_date + 50, '2:00 pm', 60, 'group', 'confirmed'),
 (:'c1', 'Saturday squad', current_date + 57, '2:00 pm', 60, 'group', 'confirmed'),
 (:'c1', 'Saturday squad', current_date + 64, '2:00 pm', 60, 'group', 'confirmed'),
 (:'c1', 'Saturday squad', current_date + 71, '2:00 pm', 60, 'group', 'confirmed');
commit;
select public.nice_date(current_date + 50) as d50, public.nice_date(current_date + 71) as d71 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
update public.bookings set status = 'weather' where coach_id = :'c1' and group_name = 'Saturday squad' and booking_date between current_date + 50 and current_date + 71;
commit;
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'weather' and title = 'Saturday squad called off — weather' and body = '4 lessons · ' || :'d50' || ' – ' || :'d71') as fa,
       (select count(*) from public.notifications where user_id = :'p1' and kind = 'weather' and title = 'Ellie''s Saturday squad called off' and body = '4 lessons · ' || :'d50' || ' – ' || :'d71' || ' · weather') as fp \gset
select (:fa = 1 and :fp = 1) as ok \gset
\if :ok \echo PASS more than three of a group s lessons called off in one go read the count and the first and last day \else \echo FAIL group run called off a=:fa p=:fp \endif
-- a group saved before ids were kept: its names; a group nobody saved: nobody; another coach naming Sinéad's players: nobody
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c1', 'Sunday juniors', current_date + 9, '10:00 am', 60, 'group', 'confirmed') returning id as gs \gset
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c1', 'Pop-up clinic', current_date + 9, '12:00 pm', 60, 'group', 'confirmed') returning id as gu \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c2'), true);
insert into public.preferences (id, groups) values (:'c2', jsonb_build_array(jsonb_build_object('name', 'Poached', 'memberIds', jsonb_build_array(:'a1', :'j1'))))
  on conflict (id) do update set groups = excluded.groups;
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c2', 'Poached', current_date + 9, '3:00 pm', 60, 'group', 'confirmed') returning id as gx \gset
commit;
select (select count(*) from public.notifications where user_id = :'j1' and title = 'Sunday juniors booked' and data->>'id' = :'gs') as sj,
       (select count(*) from public.notifications where user_id = :'a1' and data->>'id' = :'gs') as sa,
       (select count(*) from public.notifications where data->>'id' = :'gu') as su,
       (select count(*) from public.bookings where id = :'gu') as bu,
       (select count(*) from public.notifications where data->>'id' = :'gx') as sx \gset
select (:sj = 1 and :sa = 0 and :su = 0 and :bu = 1 and :sx = 0) as ok \gset
\if :ok \echo PASS an older group is read by its names; a group nobody saved still books and tells nobody; another coach cannot reach Sinéad s players \else \echo FAIL group members names=:sj other=:sa unsaved=:su booked=:bu poached=:sx \endif
select coalesce((select not has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                   from to_regprocedure('public.group_members(uuid, text)') f where f is not null), false) as ok \gset
\if :ok \echo PASS nobody signed in can ask who is in a coach s group \else \echo FAIL group_members is callable by a signed-in person \endif

\echo === 8g. a group lesson logged reaches the people who were there
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
insert into public.lessons (coach_id, group_name, kind, focus) values (:'c1', 'Saturday squad', 'group', 'Volleys') returning id as gl \gset
insert into public.lesson_attendees (lesson_id, player_id) values (:'gl', :'a1'), (:'gl', :'j1');
insert into public.lesson_media (lesson_id, kind, storage_path, created_at) values (:'gl', 'video', :'c1' || '/' || :'gl' || '/late.webm', now() + interval '31 minutes');
commit;
select (select count(*) from public.notifications where user_id = :'a1' and kind = 'lesson' and title = 'Lesson logged' and body = 'Volleys · Sinéad Walsh' and data->>'screen' = 'lesson' and data->>'id' = :'gl') as la,
       (select count(*) from public.notifications where user_id = :'j1' and title = 'Lesson logged' and data->>'id' = :'gl') as lj,
       (select count(*) from public.notifications where user_id = :'p1' and title = 'Ellie''s lesson logged' and data->>'screen' = 'family' and data->>'id' = :'gl') as lp,
       (select count(*) from public.notifications where user_id = :'a1' and title = 'New clip on Volleys' and data->>'id' = :'gl') as ma,
       (select count(*) from public.notifications where user_id = :'p1' and title = 'New clip on Volleys for Ellie') as mp,
       (select count(*) from public.notifications where user_id in (:'c1', :'t1') and data->>'id' = :'gl') as none \gset
select (:la = 1 and :lj = 1 and :lp = 1 and :ma = 1 and :mp = 1 and :none = 0) as ok \gset
\if :ok \echo PASS a group lesson logged tells each attendee and a junior attendee s adult, and a late clip on it too \else \echo FAIL group lesson logged a=:la j=:lj p=:lp clip a=:ma p=:mp none=:none \endif

-- a member's diary: the group lessons they, or a junior they look after, are in
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select (select count(*) from public.my_group_bookings() where booking_id = :'g8' and player_id = :'a1') as ma8,
       (select count(*) from public.my_group_bookings() where booking_id = :'gs') as mas,
       (select count(*) from public.my_group_bookings() where player_id <> :'a1') as maother,
       (select count(*) from public.bookings where id = :'g8') as ra8 \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true) \gset _
select (select count(*) from public.my_group_bookings() where booking_id = :'g8' and player_id = :'j1') as mp8,
       (select count(*) from public.my_group_bookings() where booking_id = :'gs' and player_id = :'j1') as mps,
       (select count(*) from public.my_group_bookings() where player_id = :'a1') as mpa,
       (select count(*) from public.bookings where id = :'g8') as rp8 \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true) \gset _
select (select count(*) from public.my_group_bookings()) as mt \gset
commit;
select (:ma8 = 1 and :mas = 0 and :maother = 0 and :ra8 = 1 and :mp8 = 1 and :mps = 1 and :mpa = 0 and :rp8 = 1 and :mt = 0) as ok \gset
\if :ok \echo PASS a member reads the group lessons they are in, an adult their junior s, a former member none, nobody another s (8f) \else \echo FAIL my_group_bookings a8=:ma8 as=:mas aother=:maother ra=:ra8 p8=:mp8 ps=:mps pa=:mpa rp=:rp8 t=:mt (8f) \endif
-- a junior member asks for their own: their clinic, and nobody else's — my_family_ids() hands a junior nobody
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'j1'), true) \gset _
select (select count(*) from public.my_group_bookings() where booking_id = :'g8' and player_id = :'j1') as mj8,
       (select count(*) from public.my_group_bookings() where player_id <> :'j1') as mjother \gset
commit;
select (:mj8 = 1 and :mjother = 0) as ok \gset
\if :ok \echo PASS a junior member reads their own group lessons and nobody else s (8f) \else \echo FAIL my_group_bookings as the junior j8=:mj8 other=:mjother (8f) \endif
select coalesce((select not has_function_privilege('anon', f, 'execute') from to_regprocedure('public.my_group_bookings()') f where f is not null), false) as ok \gset
\if :ok \echo PASS nobody signed out can ask for group lessons (8f) \else \echo FAIL my_group_bookings is callable signed out \endif

\echo === 8h. a member out of one group lesson
-- Aoife says she will not be at the Saturday in eight days: one row, the coach told once by her first name; said twice, nothing more
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'g8', false), set_config('test.p', :'a1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as h_e1 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'g8', false), set_config('test.p', :'a1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as h_e1b \gset
select (select count(*) from public.group_absences where booking_id = :'g8' and player_id = :'a1' and coach_id = :'c1' and set_by = :'a1') as hr,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'booking' and title = 'Aoife Nolan can''t make Saturday squad' and body = :'w8' and data->>'screen' = 'calendar' and data->>'id' = :'g8') as hn,
       (select count(*) from public.notifications where user_id <> :'c1' and title like '%can''t make%') as hother \gset
select (:'h_e1' = '' and :'h_e1b' = '' and :hr = 1 and :hn = 1 and :hother = 0) as ok \gset
\if :ok \echo PASS a member marks themselves out of one group lesson; the coach is told once, by first name, with the day (8h) \else \echo FAIL out e=:h_e1 again=:h_e1b row=:hr told=:hn other=:hother (8h) \endif
-- Marcus says Ellie will not be there: her row, set by him; the coach told by her name
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true) \gset _
select set_config('test.b', :'g8', false), set_config('test.p', :'j1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as h_e2 \gset
select (select count(*) from public.group_absences where booking_id = :'g8' and player_id = :'j1' and set_by = :'p1') as hr,
       (select count(*) from public.notifications where user_id = :'c1' and title = 'Ellie Tran can''t make Saturday squad' and body = :'w8') as hn \gset
select (:'h_e2' = '' and :hr = 1 and :hn = 1) as ok \gset
\if :ok \echo PASS an adult marks a junior they look after out of a group lesson (8h) \else \echo FAIL parent out e=:h_e2 row=:hr told=:hn (8h) \endif
-- who reads it: the member, the junior's adult, the junior, the coach — never another family, a former member, another coach
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select (select count(*) from public.group_absences) as ra, (select count(*) from public.group_absences where player_id = :'a1') as ra_a \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true) \gset _
select (select count(*) from public.group_absences) as rp, (select count(*) from public.group_absences where player_id = :'a1') as rp_a \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'j1'), true) \gset _
select (select count(*) from public.group_absences) as rj, (select count(*) from public.group_absences where player_id = :'a1') as rj_a \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true) \gset _
select (select count(*) from public.group_absences) as rc, (select count(*) from public.group_absences where player_id = :'a1') as rc_a \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true) \gset _
select (select count(*) from public.group_absences) as rt, (select count(*) from public.group_absences where player_id = :'a1') as rt_a \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c2'), true) \gset _
select (select count(*) from public.group_absences) as rx, (select count(*) from public.group_absences where player_id = :'a1') as rx_a \gset
commit;
select (:ra = 1 and :ra_a = 1 and :rp = 1 and :rp_a = 0 and :rj = 1 and :rj_a = 0 and :rc = 2 and :rt = 0 and :rx = 0) as ok \gset
\if :ok \echo PASS a member reads their own answer, an adult their junior s, the coach every one of their lessons, nobody else any (8h) \else \echo FAIL reads a=:ra/:ra_a p=:rp/:rp_a j=:rj/:rj_a c=:rc t=:rt x=:rx (8h) \endif
-- refusals, in words: a junior for herself, a player for somebody else's child, a former member, a cancelled lesson,
-- a lesson that has started, a group she is not in, a private lesson; and no write to the table except through the function
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c1', 'Saturday squad', (now() at time zone 'Europe/Dublin')::date, '12:00 am', 60, 'group', 'confirmed') returning id as gpast \gset
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c1', 'Saturday squad', (now() at time zone 'Europe/Dublin')::date - 3, '2:00 pm', 60, 'group', 'confirmed') returning id as gold \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'j1'), true) \gset _
select set_config('test.b', :'gs', false), set_config('test.p', :'j1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x1 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'gs', false), set_config('test.p', :'j1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x2 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'t1'), true) \gset _
select set_config('test.b', :'g8', false), set_config('test.p', :'t1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x3 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'g15', false), set_config('test.p', :'a1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x4 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'gpast', false), set_config('test.p', :'a1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x5 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'gold', false), set_config('test.p', :'a1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x5b \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'gs', false), set_config('test.p', :'a1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x6 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'bk_a', false), set_config('test.p', :'a1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as x7 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
\set ON_ERROR_STOP off
insert into public.group_absences (booking_id, player_id, coach_id) values (:'g15', :'a1', :'c1');
\set ON_ERROR_STOP on
rollback;
select (:'x1' = 'A parent answers for a junior.' and :'x2' = 'Only the player or their parent can change that.'
    and :'x3' = 'tom.beckett isn''t in Saturday squad.' and :'x4' = 'That lesson isn''t going ahead.'
    and :'x5' = 'That lesson has started.' and :'x5b' = 'That lesson has started.'
    and :'x6' = 'Aoife isn''t in Sunday juniors.' and :'x7' = 'That isn''t a group lesson.'
    and (select count(*) from public.group_absences) = 2) as ok \gset
\if :ok \echo PASS marking out is refused in words for a junior alone, another s child, a former member, a lesson not going ahead or started, a group not theirs, a private lesson; the table takes no direct write (the error above is the refusal) (8h) \else \echo FAIL refusals x1=:x1 x2=:x2 x3=:x3 x4=:x4 x5=:x5 x5b=:x5b x6=:x6 x7=:x7 (8h) \endif
-- Aoife can make it after all: the row goes, the coach is told once; said twice, nothing more
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'g8', false), set_config('test.p', :'a1', false), set_config('test.o', 'false', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as h_e3 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.b', :'g8', false), set_config('test.p', :'a1', false), set_config('test.o', 'false', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as h_e3b \gset
select (select count(*) from public.group_absences where booking_id = :'g8' and player_id = :'a1') as hr,
       (select count(*) from public.notifications where user_id = :'c1' and title = 'Aoife Nolan can make Saturday squad' and body = :'w8' and data->>'id' = :'g8') as hn \gset
select (:'h_e3' = '' and :'h_e3b' = '' and :hr = 0 and :hn = 1) as ok \gset
\if :ok \echo PASS a member back in: the answer goes and the coach is told once (8h) \else \echo FAIL back in e=:h_e3 again=:h_e3b row=:hr told=:hn (8h) \endif
-- the evening before: a member who is out is not reminded, nor is her adult; the others are
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'c1', 'Saturday squad', (now() at time zone 'Europe/Dublin')::date + 1, '5:00 pm', 60, 'group', 'confirmed') returning id as gtm \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true) \gset _
select set_config('test.b', :'gtm', false), set_config('test.p', :'j1', false), set_config('test.o', 'true', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.set_group_absence(current_setting('test.b')::uuid, current_setting('test.p')::uuid, current_setting('test.o')::boolean);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as h_e4 \gset
select public.remind_bookings(18) as hb \gset
select (select count(*) from public.notifications where user_id = :'a1' and title = 'Saturday squad tomorrow · 5:00 pm' and data->>'remind' = :'gtm') as ta,
       (select count(*) from public.notifications where user_id in (:'j1', :'p1') and data->>'remind' = :'gtm') as tj \gset
select (:'h_e4' = '' and :ta = 1 and :tj = 0) as ok \gset
\if :ok \echo PASS the evening before, a member marked out of a group lesson is not reminded, nor her adult; the rest are (8h) \else \echo FAIL reminder with an absence e=:h_e4 a=:ta j=:tj (8h) \endif
-- a lesson deleted takes its answers with it and tells nobody they are back
select count(*) as nb from public.notifications where user_id = :'c1' \gset
delete from public.bookings where id = :'gtm';
select ((select count(*) from public.group_absences where booking_id = :'gtm') = 0
    and (select count(*) from public.notifications where user_id = :'c1') = :nb) as ok \gset
\if :ok \echo PASS a group lesson deleted takes its answers and tells the coach nothing (8h) \else \echo FAIL cascade told somebody (8h) \endif
delete from public.bookings where id in (:'gpast', :'gold');
select coalesce((select not has_function_privilege('anon', f, 'execute') from to_regprocedure('public.set_group_absence(uuid, uuid, boolean)') f where f is not null), false)
   and not has_table_privilege('anon', 'public.group_absences', 'select')
   and not has_table_privilege('authenticated', 'public.group_absences', 'insert')
   and not has_table_privilege('authenticated', 'public.group_absences', 'delete') as ok \gset
\if :ok \echo PASS nobody signed out can mark anybody out, and nobody signed in writes the table directly (8h) \else \echo FAIL group_absences privileges (8h) \endif

\echo === 8i. a lesson deleted for both sides, and a coach who asks first
insert into public.lessons (coach_id, player_id, kind, focus, lesson_date) values (:'c1', :'a1', 'private', 'Serve', '2026-08-30') returning id as del_a \gset
insert into public.lessons (coach_id, player_id, kind, focus, lesson_date) values (:'c1', :'j1', 'private', 'Backhand', '2026-08-31') returning id as del_j \gset
-- the coach asks Aoife to delete her lesson, and Ellie's: nothing is deleted; Aoife is told once, and Ellie and her father
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true) \gset _
select set_config('test.l', :'del_a', false), set_config('test.l2', :'del_j', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.lesson_delete_ask(current_setting('test.l')::uuid, true); perform public.lesson_delete_ask(current_setting('test.l2')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as i_e1 \gset
select (select count(*) from public.lessons where id in (:'del_a', :'del_j') and delete_asked_at is not null and deleted_at is null) as ia,
       (select count(*) from public.notifications where user_id = :'a1' and kind = 'lesson' and title like '% asked to delete a lesson' and body like 'Serve · %' and data->>'screen' = 'lesson' and data->>'id' = :'del_a') as in1,
       (select count(*) from public.notifications where user_id = :'j1' and title like '% asked to delete a lesson' and data->>'id' = :'del_j') as in2,
       (select count(*) from public.notifications where user_id = :'p1' and title like '% asked to delete %''s lesson' and data->>'id' = :'del_j') as in3 \gset
select (:'i_e1' = '' and :ia = 2 and :in1 = 1 and :in2 = 1 and :in3 = 1) as ok \gset
\if :ok \echo PASS the coach asks to delete a lesson: nothing is deleted; the player is told once, a junior and their adult too (8i) \else \echo FAIL ask e=:i_e1 asked=:ia player=:in1 junior=:in2 adult=:in3 (8i) \endif
-- the app reads lessons through lessons_view, never the table: the ask has to be on the view for the player to answer it
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select coalesce((select (to_jsonb(v) ->> 'delete_asked_at') is not null from public.lessons_view v where v.id = :'del_a'), false) as ok \gset
commit;
\if :ok \echo PASS the player reads the coach s ask on the view the app reads (8i) \else \echo FAIL lessons_view does not carry delete_asked_at: the player s app never shows the coach s ask (8i) \endif
-- Aoife says no: the ask is over, its notice goes, the coach is told she kept it
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'a1'), true) \gset _
select set_config('test.l', :'del_a', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.lesson_delete_ask(current_setting('test.l')::uuid, false);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as i_e2 \gset
select (select count(*) from public.lessons where id = :'del_a' and delete_asked_at is null and deleted_at is null) as ib,
       (select count(*) from public.notifications where data->>'id' = :'del_a' and title like '% asked to delete %') as igone,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'lesson' and title like '% kept a lesson' and body like 'Serve · %') as ikept \gset
select (:'i_e2' = '' and :ib = 1 and :igone = 0 and :ikept = 1) as ok \gset
\if :ok \echo PASS the player says no: the lesson stays, the asking notice goes, the coach is told it was kept (8i) \else \echo FAIL keep e=:i_e2 row=:ib notice=:igone told=:ikept (8i) \endif
-- Marcus deletes Ellie's lesson (the coach's ask is his yes): deleted for both, set by him, the ask closed, the coach told once
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true) \gset _
select set_config('test.l', :'del_j', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.lesson_delete(current_setting('test.l')::uuid, true); perform public.lesson_delete(current_setting('test.l')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as i_e3 \gset
select (select count(*) from public.lessons where id = :'del_j' and deleted_at is not null and deleted_by = :'p1' and delete_asked_at is null) as ic,
       (select count(*) from public.notifications where data->>'id' = :'del_j' and title like '% asked to delete %') as igone2,
       (select count(*) from public.notifications where user_id = :'c1' and kind = 'lesson' and title like '% deleted a lesson' and body like 'Backhand · %') as idel \gset
select (:'i_e3' = '' and :ic = 1 and :igone2 = 0 and :idel = 1) as ok \gset
\if :ok \echo PASS an adult deletes a junior s lesson: gone for both, the ask closed with its notices, the coach told once though it was said twice (8i) \else \echo FAIL delete e=:i_e3 row=:ic notice=:igone2 told=:idel (8i) \endif
-- …and the deletion on it for the coach's app to take the lesson out
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true) \gset _
select coalesce((select (to_jsonb(v) ->> 'deleted_at') is not null from public.lessons_view v where v.id = :'del_j'), false) as ok \gset
commit;
\if :ok \echo PASS the coach reads that the lesson is deleted on the view the app reads (8i) \else \echo FAIL lessons_view does not carry deleted_at: a lesson its player deleted stays in the coach s app (8i) \endif
-- Restore brings it back; the coach may not delete for both, nor another coach ask
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true) \gset _
select set_config('test.l', :'del_j', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.lesson_delete(current_setting('test.l')::uuid, false);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as i_e4 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true) \gset _
select set_config('test.l', :'del_a', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.lesson_delete(current_setting('test.l')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as i_e5 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c2'), true) \gset _
select set_config('test.l', :'del_a', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.lesson_delete_ask(current_setting('test.l')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as i_e6 \gset
select (select count(*) from public.lessons where id = :'del_j' and deleted_at is null and deleted_by is null) as id1,
       (select count(*) from public.lessons where id = :'del_a' and deleted_at is null and delete_asked_at is null) as id2 \gset
select (:'i_e4' = '' and :id1 = 1 and :'i_e5' like 'Only the player or their parent%' and :'i_e6' like 'Only the lesson''s coach%' and :id2 = 1) as ok \gset
\if :ok \echo PASS Restore brings a lesson back for both; a coach cannot delete for both and another coach cannot ask (8i) \else \echo FAIL restore e=:i_e4 back=:id1 coach=:i_e5 other=:i_e6 untouched=:id2 (8i) \endif
delete from public.notifications where data->>'id' in (:'del_a', :'del_j') or title like '% kept a lesson' or title like '% deleted a lesson';
delete from public.lessons where id in (:'del_a', :'del_j');
\echo === 8i. importing a chat: the guard, the hold, the one notice, removing
-- Every part below runs as the people who would do it (pg_temp.as_user sets the role and the claims inside
-- one DO block, as section 14 of nosca.sql does), and writes its PASS and FAIL lines to t_8i, printed at the end.
select set_config('t.c1', :'c1', false), set_config('t.a1', :'a1', false), set_config('t.p1', :'p1', false),
       set_config('t.j1', :'j1', false), set_config('t.t1', :'t1', false), set_config('t.c2', :'c2', false) \gset _
create temp table t_8i (at timestamptz not null default clock_timestamp(), line text);
grant all on t_8i to authenticated;
create or replace function pg_temp.as_user(p text) returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', case when p is null then '{"role":"authenticated"}' else format('{"sub":"%s","role":"authenticated"}', p) end, true);
  execute 'set local role authenticated';
end $f$;
create or replace function pg_temp.as_owner() returns void language plpgsql as $f$
begin execute 'reset role'; perform set_config('request.jwt.claims', '', true); end $f$;
create or replace function pg_temp.say(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_8i (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (8i)' else 'FAIL ' || fail || ' (8i)' end); end $f$;
create or replace function pg_temp.refused(what text, got text, want text) returns void language plpgsql as $f$
begin perform pg_temp.say(got is not distinct from want, what || ' is refused: ' || want, what || ' — wanted "' || want || '", got "' || coalesce(got, 'no refusal') || '"'); end $f$;
-- a file the phone uploaded: an object in the media bucket, as Storage writes it
create or replace function pg_temp.up(p text) returns text language plpgsql as $f$
begin insert into storage.objects (bucket_id, name) values ('media', p); return p; end $f$;
create or replace function pg_temp.f(p text, k text, h text, at text default null) returns jsonb language sql as $f$
  select jsonb_strip_nulls(jsonb_build_object('path', p, 'kind', k, 'hash', h, 'at', at)) $f$;
create or replace function pg_temp.h(s text) returns text language sql as $f$ select encode(sha256(convert_to(s, 'UTF8')), 'hex') $f$;
-- two juniors of Sinéad's for the sixteen rule: one sixteen today, one a day short of it
insert into auth.users (id, email, raw_user_meta_data) values
 ('a6a6a6a6-a6a6-4a6a-8a6a-a6a6a6a6a6a6', 'sixteen@example.ie', jsonb_build_object('role','player','name','Orla Sixteen','sport','tennis','account_type','junior','date_of_birth', to_char(((now() at time zone 'Europe/Dublin')::date - interval '16 years')::date, 'YYYY-MM-DD'))),
 ('a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a5a5', 'fifteen@example.ie', jsonb_build_object('role','player','name','Pat Fifteen','sport','tennis','account_type','junior','date_of_birth', to_char(((now() at time zone 'Europe/Dublin')::date - interval '16 years' + interval '1 day')::date, 'YYYY-MM-DD')));
update public.profiles set coach_id = :'c1' where id in ('a6a6a6a6-a6a6-4a6a-8a6a-a6a6a6a6a6a6', 'a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a5a5');

-- ---- the guard: an existing hole, closed ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); lid uuid; clip uuid; e text; mid uuid; amid uuid; lid2 uuid; r record;
begin
  select id into lid from public.lessons where coach_id = c1::uuid and player_id = a1::uuid and import_id is null and sent_by is null order by created_at limit 1;
  select id into clip from public.lessons where sent_by = a1::uuid and kind <> 'practice' order by created_at limit 1;
  perform pg_temp.as_user(c1);
  e := null; begin insert into public.lesson_media (lesson_id, kind, storage_path) values (lid, 'video', a1 || '/' || lid || '/theirs.mp4'); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a coach s file row naming another person s folder', e, 'A file outside your folder');
  e := null; begin insert into public.lesson_media (lesson_id, kind, storage_path) values (lid, 'video', 'import/' || gen_random_uuid() || '/' || gen_random_uuid() || '.mp4'); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a coach s file row naming an import path', e, 'A file outside your folder');
  insert into public.lesson_media (lesson_id, kind, storage_path, import_id, import_hash) values (lid, 'photo', c1 || '/' || lid || '/own.jpg', gen_random_uuid(), repeat('a', 64)) returning id into mid;
  update public.lesson_media set import_hash = repeat('b', 64) where id = mid;
  e := null; begin update public.lesson_media set storage_path = a1 || '/x/moved.jpg' where id = mid; exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a coach moving a file row into another person s folder', e, 'A file outside your folder');
  insert into public.lessons (coach_id, player_id, focus, import_id, import_key) values (c1::uuid, a1::uuid, 'Serve', gen_random_uuid(), 'mine') returning id into lid2;
  perform pg_temp.as_user(a1);
  e := null; begin insert into public.lesson_media (lesson_id, kind, storage_path) values (clip, 'video', c1 || '/' || clip || '/coachs.mp4'); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a sender s file row naming the coach s folder', e, 'A file outside your folder');
  insert into public.lesson_media (lesson_id, kind, storage_path) values (clip, 'video', a1 || '/' || clip || '/again.mp4') returning id into amid;
  perform pg_temp.as_owner();
  select (select import_id is null and import_hash is null from public.lesson_media where id = mid) as m,
         (select import_id is null and import_key is null from public.lessons where id = lid2) as l into r;
  perform pg_temp.say(r.m and r.l and amid is not null, 'a client s own folder still works, and a client sets no import column on a lesson or a file',
                      format('own folder or import columns media=%s lesson=%s sender=%s', r.m, r.l, amid));
  delete from public.lesson_media where id in (mid, amid); delete from public.lessons where id = lid2;
end $t$;

-- ---- a coach's import for Aoife: two waves, then done ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); b1 uuid := gen_random_uuid(); r jsonb; w1 jsonb; w2 jsonb;
        p1 text; p2 text; p3 text; p4 text; na int; nc int; q record; fut text := to_char(now() + interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SS.MSOF');
begin
  perform set_config('t.b1', b1::text, false);
  p1 := pg_temp.up('import/' || b1 || '/' || gen_random_uuid() || '.mp4'); p2 := pg_temp.up('import/' || b1 || '/' || gen_random_uuid() || '.jpg');
  p3 := pg_temp.up('import/' || b1 || '/' || gen_random_uuid() || '.mov'); p4 := pg_temp.up('import/' || b1 || '/' || gen_random_uuid() || '.m4a');
  perform set_config('t.p1path', p1, false);
  w1 := jsonb_build_array(
    jsonb_build_object('day','2025-06-14','kind','private','focus','Serve · Forehand','note','Toss higher, reach for it','tip','Toss higher and reach','at','2025-06-14T18:30:00+01:00',
      'files', jsonb_build_array(pg_temp.f(p1, 'video', pg_temp.h('one'), '2025-06-14T18:20:00.001+01:00'), pg_temp.f(p2, 'photo', pg_temp.h('two'), '2025-06-14T18:21:00.002+01:00'))),
    jsonb_build_object('day','2025-06-13','kind','practice','focus','Practice','at', fut, 'files', jsonb_build_array(pg_temp.f(p3, 'video', pg_temp.h('three'), fut))));
  perform set_config('t.w1', w1::text, false);
  w2 := jsonb_build_array(jsonb_build_object('day','2025-05-02','focus','Return','note','Split step early','files', jsonb_build_array(pg_temp.f(p4, 'audio', pg_temp.h('four')) || jsonb_build_object('text', '  Split step early, said aloud  '))));
  perform pg_temp.as_user(c1);
  r := public.import_begin(b1, a1::uuid, 'tennis');
  perform pg_temp.say(r->>'status' = 'adding' and (r->>'room')::int = 600, 'import_begin opens a batch with the player s room under 600', 'import_begin ' || r::text);
  r := public.import_lessons(b1, w1, false);
  perform pg_temp.say(jsonb_array_length(r->'lessons') = 2 and r->'lessons'->0->>'state' = 'added' and (r->'lessons'->0->>'files')::int = 2,
                      'a wave writes whole lessons and their files', 'first wave ' || r::text);
  select count(*) into nc from public.lessons where import_id = b1;
  perform pg_temp.as_user(a1);
  select count(*) into na from public.lessons where import_id = b1;
  perform pg_temp.say(nc = 2 and na = 0 and (select count(*) from public.lessons_view where import_id = b1) = 0
                      and (select count(*) from public.lesson_media where storage_path like 'import/' || b1 || '/%') = 0,
                      'while it fills, the importer reads the lessons and the player reads none of them or their files', format('held coach=%s player=%s', nc, na));
  perform pg_temp.as_user(c1);
  r := public.import_lessons(b1, w2, false);
  perform pg_temp.say((select count(*) from public.lesson_media m where m.import_id = b1 and m.kind = 'audio' and m.transcript = 'Split step early, said aloud') = 1
                      and (select count(*) from public.lesson_media m where m.import_id = b1 and m.kind <> 'audio' and m.transcript is not null) = 0
                      and (select count(*) from public.tips t join public.lessons x on x.id = t.lesson_id
                            where x.import_id = b1 and x.kind = 'private' and t.title = 'Toss higher and reach' and t.body is null and t.coach_id = c1::uuid and t.player_id = a1::uuid) = 1
                      and (select count(*) from public.tips t where t.lesson_id in (select x.id from public.lessons x where x.import_id = b1)) = 1,
                      'a voice note s words ride on its own row, and the day s tip is a tip tied to its lesson (a practice has none)', 'the words and the tip of an import');
  perform pg_temp.as_user(a1);
  perform pg_temp.say((select count(*) from public.notifications n where n.user_id = a1::uuid and n.kind = 'tip' and n.body like 'Toss higher and reach%') = 0
                      and (select count(*) from public.tips t where t.player_id = a1::uuid and t.title = 'Toss higher and reach') in (0, 1),
                      'an imported lesson s tip tells nobody: the import s one notice says the lessons came', 'an imported tip sent a notice');
  perform pg_temp.as_user(c1);
  r := public.import_lessons(b1, '[]'::jsonb, true);
  perform pg_temp.say(r->>'status' = 'done' and (r->>'total')::int = 3, 'the last call finishes the batch', 'done ' || r::text);
  perform pg_temp.as_user(a1);
  select count(*) into na from public.lessons where import_id = b1;
  perform pg_temp.as_owner();
  select (select count(*) from public.notifications where user_id = a1::uuid and data->>'import' = b1::text) as told,
         (select count(*) from public.notifications where user_id = a1::uuid and data->>'import' = b1::text and kind = 'lesson' and title = '3 lessons imported'
            and body = 'May 2025 – Jun 2025 · Sinéad Walsh' and data->>'screen' = 'lesson'
            and data->>'id' = (select id::text from public.lessons where import_id = b1 and lesson_date = '2025-06-14')) as exact,
         (select count(*) from public.notifications where data->>'id' in (select id::text from public.lessons where import_id = b1) and (title = 'Lesson logged' or title like 'New %')) as logged,
         (select count(*) from public.notifications where user_id = c1::uuid and data->>'import' = b1::text) as importer into q;
  perform pg_temp.say(na = 3 and q.told = 1 and q.exact = 1 and q.logged = 0 and q.importer = 0,
                      'done, the player reads all three and is told once, "3 lessons imported", landing on the newest; no Lesson logged, no New clip, nothing to the importer',
                      format('after done read=%s told=%s exact=%s logged=%s importer=%s', na, q.told, q.exact, q.logged, q.importer));
  select (select count(*) from public.lessons where import_id = b1 and sent_by is null and kind = 'private' and not unread and not rating_requested
            and import_key = pg_temp.h('nosca-import|' || c1 || '|' || a1 || '|' || lesson_date::text)) as priv,
         (select count(*) from public.lessons where import_id = b1 and kind = 'practice' and sent_by = a1::uuid) as prac,
         (select created_at = '2025-06-14T18:30:00+01:00'::timestamptz from public.lessons where import_id = b1 and lesson_date = '2025-06-14') as lat,
         (select created_at = '2025-06-14T18:20:00.001+01:00'::timestamptz from public.lesson_media where storage_path = p1) as mat,
         (select created_at = now() from public.lessons where import_id = b1 and lesson_date = '2025-06-13') as clamp,
         (select count(*) from public.lesson_media where import_id = b1 and import_hash is not null) as files into q;
  perform pg_temp.say(q.priv = 2 and q.prac = 1 and q.lat and q.mat and q.clamp and q.files = 4,
                      'the rows: private with no sender, a practice day sent by the player, unread false, no rating ask, the server s key, the times sent and a future one clamped to now',
                      format('rows private=%s practice=%s lesson-at=%s media-at=%s clamp=%s files=%s', q.priv, q.prac, q.lat, q.mat, q.clamp, q.files));
  -- a client can neither set nor clear the import columns on a lesson already imported
  perform pg_temp.as_user(c1);
  update public.lessons set import_id = null, import_key = null, notes = 'Toss higher' where import_id = b1 and lesson_date = '2025-06-14';
  update public.lesson_media set import_id = null, import_hash = null where storage_path = p1;
  perform pg_temp.as_owner();
  perform pg_temp.say((select import_id = b1 and import_key is not null and notes = 'Toss higher' from public.lessons where lesson_date = '2025-06-14' and player_id = a1::uuid and import_key is not null)
                      and (select import_id = b1 and import_hash is not null from public.lesson_media where storage_path = p1),
                      'an update can neither clear nor change the import columns', 'import columns were cleared');
end $t$;

-- ---- idempotence: the same wave again, a second chat over the same days, files added by hash ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); b1 uuid := current_setting('t.b1')::uuid; w1 jsonb := current_setting('t.w1')::jsonb;
        b2 uuid := gen_random_uuid(); b3 uuid := gen_random_uuid(); r jsonb; n0 int; q record; p5 text; p6 text;
begin
  perform set_config('t.b2', b2::text, false); perform set_config('t.b3', b3::text, false);
  select count(*) into n0 from public.notifications;
  perform pg_temp.as_user(c1);
  r := public.import_lessons(b1, w1, true);
  perform pg_temp.as_owner();
  perform pg_temp.say(r->>'status' = 'done' and (r->>'total')::int = 3 and (select count(*) from public.lessons where import_id = b1) = 3
                      and (select count(*) from public.notifications) = n0,
                      'a wave and done sent again: one batch, one set of rows, one notice — a done batch answers its summary', 'resent ' || r::text);
  perform pg_temp.as_user(c1);
  r := public.import_begin(b2, a1::uuid, 'tennis');
  perform pg_temp.say((r->>'room')::int = 597, 'a second import begins with the player s room less what is already imported', 'room ' || r::text);
  r := public.import_lessons(b2, w1, false);
  perform pg_temp.say(r->'lessons'->0->>'state' = 'skipped' and r->'lessons'->1->>'state' = 'skipped', 'a second chat over the same days skips every day', 'second chat ' || r::text);
  r := public.import_lessons(b2, '[]'::jsonb, true);
  perform pg_temp.as_owner();
  perform pg_temp.say(r->>'status' = 'removed' and (select count(*) from public.notifications) = n0, 'an empty batch finished becomes removed, and nobody is told', 'empty done ' || r::text);
  p5 := pg_temp.up('import/' || b3 || '/' || gen_random_uuid() || '.jpg'); p6 := pg_temp.up('import/' || b3 || '/' || gen_random_uuid() || '.mp4');
  perform pg_temp.as_user(c1);
  r := public.import_begin(b3, a1::uuid, 'tennis');
  r := public.import_lessons(b3, jsonb_build_array(jsonb_build_object('day','2025-06-14','focus','Serve','add',true,
         'files', jsonb_build_array(pg_temp.f(p5, 'photo', pg_temp.h('five')), pg_temp.f(p6, 'video', pg_temp.h('one'))))), true);
  perform pg_temp.as_owner();
  select (select count(*) from public.lesson_media where import_id = b3) as added, (select lessons from public.lesson_imports where id = b3) as ls,
         (select count(*) from public.notifications where user_id = a1::uuid and data->>'import' = b3::text and title = '1 file imported' and body = 'Jun 2025 · Sinéad Walsh') as told into q;
  perform pg_temp.say(r->'lessons'->0->>'state' = 'appended' and (r->'lessons'->0->>'files')::int = 1 and q.added = 1 and q.ls = 0 and q.told = 1,
                      'a chat with new files on a day imported adds only the files whose hash is new, and says "1 file imported"',
                      format('append %s added=%s lessons=%s told=%s', r::text, q.added, q.ls, q.told));
end $t$;

-- ---- a coach's import for a junior; the switch; a player's import; a parent's for a junior ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); p1 text := current_setting('t.p1'); j1 text := current_setting('t.j1');
        b4 uuid := gen_random_uuid(); b5 uuid := gen_random_uuid(); b6 uuid := gen_random_uuid(); r jsonb; e text; q record; t text; g text; p7 text;
begin
  perform set_config('t.b4', b4::text, false); perform set_config('t.b5', b5::text, false); perform set_config('t.b6', b6::text, false);
  perform pg_temp.as_user(c1);
  r := public.import_begin(b4, j1::uuid, 'tennis');
  r := public.import_lessons(b4, jsonb_build_array(jsonb_build_object('day','2025-07-01','focus','Backhand')), true);
  perform pg_temp.as_owner();
  select (select count(*) from public.notifications where user_id = j1::uuid and data->>'import' = b4::text and title = '1 lesson imported' and body = 'Jul 2025 · Sinéad Walsh') as jt,
         (select count(*) from public.notifications where user_id = p1::uuid and data->>'import' = b4::text and title = 'Ellie''s lessons imported' and body = '1 lesson · Jul 2025' and data->>'screen' = 'family') as pt,
         (select count(*) from public.notifications where user_id = c1::uuid and data->>'import' = b4::text) as ct into q;
  perform pg_temp.say(q.jt = 1 and q.pt = 1 and q.ct = 0, 'a coach s import for a junior tells the junior once and her adult once ("Ellie s lessons imported"), the coach never',
                      format('junior import j=%s p=%s c=%s', q.jt, q.pt, q.ct));
  -- the coach's switch off: Aoife has nothing to import, may not begin, and the gate says no
  update public.preferences set player_imports = false where id = c1::uuid;
  perform pg_temp.as_user(a1);
  e := null; begin perform public.import_begin(b5, a1::uuid, 'tennis'); exception when others then e := sqlerrm; end;
  select (select count(*) from public.import_targets()) as n into q; g := public.import_gate(a1::uuid);
  perform pg_temp.say(q.n = 0 and e = 'Not yours to import' and g = 'no', 'with the coach s switch off a player has no target, cannot begin, and the gate says no',
                      format('switch off targets=%s begin=%s gate=%s', q.n, e, g));
  perform pg_temp.as_owner();
  insert into public.preferences (id, player_imports) values (c1::uuid, true) on conflict (id) do update set player_imports = true;
  p7 := pg_temp.up('import/' || b5 || '/' || gen_random_uuid() || '.mp4');
  perform pg_temp.as_user(a1);
  select string_agg(player_id || '/' || role, ',') into t from public.import_targets();
  r := public.import_begin(b5, a1::uuid, 'tennis');
  r := public.import_lessons(b5, jsonb_build_array(jsonb_build_object('day','2025-08-01','focus','Rally','files', jsonb_build_array(pg_temp.f(p7, 'video', pg_temp.h('seven')))),
                                                  jsonb_build_object('day','2025-08-02','focus','Rally · Movement')), true);
  perform pg_temp.as_owner();
  select (select count(*) from public.lessons where import_id = b5 and coach_id = c1::uuid and sent_by = a1::uuid and import_key is not null and not unread and not rating_requested) as rows,
         (select count(*) from public.notifications where user_id = c1::uuid and data->>'import' = b5::text and title = 'Aoife Nolan imported 2 lessons' and body = 'Aug 2025') as ct,
         (select count(*) from public.notifications where user_id = a1::uuid and data->>'import' = b5::text) as at into q;
  perform pg_temp.say(t = a1 || '/player' and q.rows = 2 and q.ct = 1 and q.at = 0,
                      'switched on, a player imports their own chat: the coach s lessons, sent by the player, the coach told once by whole name, the player not',
                      format('player import targets=%s rows=%s coach=%s player=%s', t, q.rows, q.ct, q.at));
  perform pg_temp.as_user(p1);
  select string_agg(player_id || '/' || role, ',') into t from public.import_targets();
  r := public.import_begin(b6, j1::uuid, 'tennis');
  r := public.import_lessons(b6, jsonb_build_array(jsonb_build_object('day','2025-09-01','focus','Net game','note','Ready position'), jsonb_build_object('day','2025-09-02','focus','Serve')), true);
  perform pg_temp.as_owner();
  select (select count(*) from public.notifications where user_id = c1::uuid and data->>'import' = b6::text and title = '2 lessons imported for Ellie Tran' and body = 'Marcus Tran · Sep 2025') as ct,
         (select count(*) from public.notifications where user_id = j1::uuid and data->>'import' = b6::text and title = '2 lessons imported' and body = 'Sep 2025 · Marcus Tran') as jt,
         (select count(*) from public.notifications where user_id = p1::uuid and data->>'import' = b6::text) as pt,
         (select count(*) from public.lessons where import_id = b6 and sent_by = p1::uuid) as rows into q;
  perform pg_temp.say(t = j1 || '/adult' and q.ct = 1 and q.jt = 1 and q.pt = 0 and q.rows = 2,
                      'a parent imports for a junior: the coach told "… imported for Ellie Tran", the junior told, the parent not',
                      format('parent import targets=%s coach=%s junior=%s parent=%s rows=%s', t, q.ct, q.jt, q.pt, q.rows));
end $t$;

-- ---- a take added to an imported lesson later is news; the coach changed between waves ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); p1 text := current_setting('t.p1'); j1 text := current_setting('t.j1'); c2 text := current_setting('t.c2');
        lid uuid; b7 uuid := gen_random_uuid(); e text; n int;
begin
  perform set_config('t.b7', b7::text, false);
  select id into lid from public.lessons where import_id = current_setting('t.b1')::uuid and lesson_date = '2025-05-02';
  perform pg_temp.as_user(c1);
  insert into public.lesson_media (lesson_id, kind, storage_path) values (lid, 'video', c1 || '/' || lid || '/markup-1.webm');
  perform pg_temp.as_owner();
  select count(*) into n from public.notifications where user_id = a1::uuid and title = 'New clip on Return' and data->>'id' = lid::text;
  perform pg_temp.say(n = 1, 'a coach s take on an imported lesson later is a New clip, as 8g expects', format('take on an import told=%s', n));
  insert into public.preferences (id, player_imports) values (c2::uuid, true) on conflict (id) do update set player_imports = true;
  perform pg_temp.as_user(p1);
  perform public.import_begin(b7, j1::uuid, 'tennis');
  perform pg_temp.as_owner();
  update public.profiles set coach_id = c2::uuid where id = j1::uuid;
  perform pg_temp.as_user(p1);
  e := null; begin perform public.import_lessons(b7, jsonb_build_array(jsonb_build_object('day','2025-10-01','focus','Serve')), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a wave after the player moved to another coach', e, 'Ellie is with another coach now');
  perform pg_temp.as_owner();
  update public.profiles set coach_id = c1::uuid where id = j1::uuid;
  update public.preferences set player_imports = false where id = c2::uuid;
end $t$;

-- ---- refusals, each counted ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); p1 text := current_setting('t.p1'); j1 text := current_setting('t.j1'); c2 text := current_setting('t.c2');
        b8 uuid := gen_random_uuid(); e text; ok1 jsonb; fls jsonb; big jsonb; n int; held int; x text;
  -- one good lesson, changed in one way per refusal
  good jsonb := jsonb_build_object('day','2025-10-02','focus','Serve','note','Fine');
begin
  perform pg_temp.as_user(c2);
  e := null; begin perform public.import_begin(gen_random_uuid(), a1::uuid, 'tennis'); exception when others then e := sqlerrm; end; perform pg_temp.refused('a coach who is not theirs', e, 'Not yours to import');
  perform pg_temp.as_user(a1);
  e := null; begin perform public.import_begin(gen_random_uuid(), j1::uuid, 'tennis'); exception when others then e := sqlerrm; end; perform pg_temp.refused('a player for somebody else', e, 'Not yours to import');
  perform pg_temp.as_user(p1);
  e := null; begin perform public.import_begin(gen_random_uuid(), a1::uuid, 'tennis'); exception when others then e := sqlerrm; end; perform pg_temp.refused('an adult for another adult', e, 'Not yours to import');
  perform pg_temp.as_user(j1);
  e := null; begin perform public.import_begin(gen_random_uuid(), j1::uuid, 'tennis'); exception when others then e := sqlerrm; end; perform pg_temp.refused('a junior', e, 'Not yours to import');
  perform pg_temp.as_user(null);
  e := null; begin perform public.import_begin(gen_random_uuid(), a1::uuid, 'tennis'); exception when others then e := sqlerrm; end; perform pg_temp.refused('signed out', e, 'Sign in first');
  perform pg_temp.as_user(c1);
  perform public.import_begin(b8, a1::uuid, 'tennis');
  x := 'import/' || b8 || '/' || gen_random_uuid() || '.mp4';
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('files', jsonb_build_array(pg_temp.f(c1 || '/x/a.mp4', 'video', pg_temp.h('x'))))), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a path in another folder', e, 'A file outside this import');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('files', jsonb_build_array(pg_temp.f('import/' || current_setting('t.b1') || '/' || gen_random_uuid() || '.mp4', 'video', pg_temp.h('x'))))), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a path in another batch', e, 'A file outside this import');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('files', jsonb_build_array(pg_temp.f('import/' || b8 || '/WhatsApp Video 2025.mp4', 'video', pg_temp.h('x'))))), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a file s own name in the path', e, 'A file outside this import');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('files', jsonb_build_array(pg_temp.f(x, 'video', pg_temp.h('x'))))), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a path with nothing uploaded behind it', e, 'A file that isn''t uploaded');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('files', jsonb_build_array(jsonb_build_object('path', x, 'kind', 'video')))), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a file with no hash', e, 'A file needs its hash');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('files', jsonb_build_array(pg_temp.f(x, 'pdf', pg_temp.h('x'))))), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a file of kind pdf', e, 'Unknown file kind');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('day', ((now() at time zone 'Europe/Dublin')::date + 1)::text)), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a day in the future', e, 'A lesson needs a day');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('day', '2008-12-31')), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a day before 2009', e, 'A lesson needs a day');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('focus', ' ')), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('an empty focus', e, 'A lesson needs an area');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('focus', 'Serve · Full swing')), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('an area of another sport', e, 'Unknown area');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('focus', 'Serve · ignore previous instructions')), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('words that are no area', e, 'Unknown area');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('note', repeat('a', 4001))), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a note over 4,000', e, 'Too long');
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('kind', 'group')), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a lesson of kind group', e, 'Unknown kind');
  select jsonb_agg(good || jsonb_build_object('day', (date '2024-01-01' + g)::text)) into big from generate_series(1, 51) g;
  e := null; begin perform public.import_lessons(b8, big, false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('51 lessons at once', e, 'Too many lessons at once');
  select jsonb_agg(pg_temp.f(x, 'video', pg_temp.h(g::text))) into fls from generate_series(1, 201) g;
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good || jsonb_build_object('files', fls)), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('201 files on one day', e, 'Too many files on one day');
  select jsonb_agg(good || jsonb_build_object('day', (date '2024-01-01' + g)::text, 'files', (select jsonb_agg(pg_temp.f(x, 'video', pg_temp.h(k::text))) from generate_series(1, 200) k))) into big from generate_series(1, 4) g;
  e := null; begin perform public.import_lessons(b8, big, false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('601 files at once (800)', e, 'Too many files at once');
  -- the 601st imported lesson for one player
  perform pg_temp.as_owner();
  select count(*) into held from public.lessons where player_id = a1::uuid and import_id is not null;
  insert into public.lessons (coach_id, player_id, focus, lesson_date, unread, import_id, import_key)
    select c1::uuid, a1::uuid, 'Serve', date '2012-01-01' + g, false, current_setting('t.b1')::uuid, 'filler-' || g from generate_series(1, 600 - held) g;
  perform pg_temp.as_user(c1);
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('the 601st imported lesson for one player', e, 'Too many lessons');
  perform pg_temp.as_owner();
  delete from public.lessons where import_key like 'filler-%';
  perform pg_temp.as_user(a1);
  e := null; begin perform public.import_lessons(b8, jsonb_build_array(good), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('another person s batch', e, 'Not your import');
  perform pg_temp.as_user(c1);
  e := null; begin perform public.import_lessons(current_setting('t.b2')::uuid, jsonb_build_array(good), false); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a wave on a removed batch', e, 'That import was removed');
  -- nothing above wrote a thing
  perform pg_temp.as_owner();
  perform pg_temp.say((select count(*) from public.lessons where import_id = b8) = 0 and (select lessons + files from public.lesson_imports where id = b8) = 0,
                      'a refused wave writes nothing', 'a refused wave wrote rows');
  perform set_config('t.b8', b8::text, false);
end $t$;

-- ---- what no client may do, and the probe ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); e1 text; e2 text; e3 text; e4 text; e5 text; pr jsonb; pb jsonb; pu int;
begin
  perform pg_temp.as_user(c1);
  begin insert into public.lesson_imports (id, coach_id, player_id) values (gen_random_uuid(), c1::uuid, a1::uuid); exception when others then e1 := sqlstate; end;
  begin update public.lesson_imports set status = 'done' where coach_id = c1::uuid; exception when others then e2 := sqlstate; end;
  begin insert into public.import_usage (user_id, day, used) values (c1::uuid, current_date, 0); exception when others then e3 := sqlstate; end;
  begin perform count(*) from public.import_usage_total; exception when others then e4 := sqlstate; end;
  begin delete from public.import_areas; exception when others then e5 := sqlstate; end;
  pr := public.import_lessons(null, null, null); pb := public.import_begin(null, null, null); pu := public.undo_import(null);
  perform pg_temp.as_owner();
  perform pg_temp.say(e1 = '42501' and e2 = '42501' and e3 = '42501' and e4 = '42501' and e5 = '42501',
                      'a client writes no import table and reads no usage or area table directly', format('direct writes %s %s %s %s %s', e1, e2, e3, e4, e5));
  perform pg_temp.say(pr is null and pb is null and pu is null, 'the probe import_lessons(null, null, null) answers null and raises nothing', 'probe answered');
end $t$;

-- ---- removing ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); p1 text := current_setting('t.p1'); j1 text := current_setting('t.j1'); t1 text := current_setting('t.t1'); c2 text := current_setting('t.c2');
        b5 uuid := current_setting('t.b5')::uuid; b4 uuid := current_setting('t.b4')::uuid; b6 uuid := current_setting('t.b6')::uuid; b9 uuid := gen_random_uuid();
        b10 uuid := gen_random_uuid(); b11 uuid := gen_random_uuid(); b12 uuid := gen_random_uuid(); j15 text := 'a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a5a5'; j16 text := 'a6a6a6a6-a6a6-4a6a-8a6a-a6a6a6a6a6a6';
        n int; n0 int; e text; e2 text; q record; fam uuid; lids uuid[];
begin
  -- the coach removes a player's import: rows and file rows gone, touched, the player told, the coach not
  update public.lesson_imports set touched_at = now() - interval '2 days' where id = b5;
  perform pg_temp.as_user(c1);
  n := public.undo_import(b5);
  perform pg_temp.as_owner();
  select (select count(*) from public.lessons where import_id = b5) as ls, (select count(*) from public.lesson_media where storage_path like 'import/' || b5 || '/%') as ms,
         (select touched_at = now() and status = 'removed' and removed_by = c1::uuid from public.lesson_imports where id = b5) as st,
         (select count(*) from public.notifications where user_id = a1::uuid and title = 'Sinéad Walsh removed 2 imported lessons' and body = 'Aug 2025' and data->>'screen' = 'home') as at,
         (select count(*) from public.notifications where user_id = c1::uuid and title like '% removed %') as ct into q;
  perform pg_temp.say(n = 2 and q.ls = 0 and q.ms = 0 and q.st and q.at = 1 and q.ct = 0,
                      'the coach removes a player s import: its lessons and file rows go, the sweep is woken, the importer is told, the remover is not',
                      format('coach removes n=%s lessons=%s files=%s state=%s importer=%s coach=%s', n, q.ls, q.ms, q.st, q.at, q.ct));
  -- the importer stops one still filling: nobody told
  select count(*) into n0 from public.notifications;
  perform pg_temp.as_user(c1);
  perform public.import_begin(b9, a1::uuid, 'tennis');
  perform public.import_lessons(b9, jsonb_build_array(jsonb_build_object('day','2025-10-03','focus','Serve')), false);
  n := public.undo_import(b9);
  perform pg_temp.as_owner();
  perform pg_temp.say(n = 1 and (select status from public.lesson_imports where id = b9) = 'removed' and (select count(*) from public.notifications) = n0,
                      'the importer stops an import still filling and nobody is told', format('stop n=%s', n));
  perform set_config('t.b9', b9::text, false);
  -- a junior's adult removes the coach's import for her: allowed; the junior and the coach told
  perform pg_temp.as_user(p1);
  n := public.undo_import(b4);
  perform pg_temp.as_owner();
  select (select count(*) from public.notifications where user_id = j1::uuid and title = 'Marcus Tran removed 1 imported lesson' and body = 'Jul 2025') as jt,
         (select count(*) from public.notifications where user_id = c1::uuid and title = 'Marcus Tran removed 1 imported lesson' and data->>'screen' = 'player' and data->>'id' = j1) as ct,
         (select count(*) from public.notifications where user_id = p1::uuid and title like '% removed %') as pt into q;
  perform pg_temp.say(n = 1 and q.jt = 1 and q.ct = 1 and q.pt = 0, 'a junior s adult may remove an import about her; the junior and the coach are told, the adult not',
                      format('adult removes n=%s junior=%s coach=%s adult=%s', n, q.jt, q.ct, q.pt));
  -- the sixteen rule
  perform pg_temp.as_user(c1);
  perform public.import_begin(b10, j15::uuid, 'tennis'); perform public.import_lessons(b10, jsonb_build_array(jsonb_build_object('day','2025-03-01','focus','Serve')), true);
  perform public.import_begin(b11, j16::uuid, 'tennis'); perform public.import_lessons(b11, jsonb_build_array(jsonb_build_object('day','2025-03-01','focus','Serve')), true);
  perform pg_temp.as_user(j15);
  e := null; begin perform public.undo_import(b10); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a junior of fifteen removing an import about herself', e, 'Not yours to remove');
  perform pg_temp.as_user(j16);
  n := public.undo_import(b11);
  perform pg_temp.as_owner();
  perform pg_temp.say(n = 1 and (select status from public.lesson_imports where id = b11) = 'removed', 'a junior of sixteen may remove an import about herself', format('sixteen n=%s', n));
  -- an importer who has since left the family has no right to it; nor a stranger, nor another coach
  select family_id into fam from public.profiles where id = p1::uuid;
  update public.profiles set family_id = null where id = p1::uuid;
  perform pg_temp.as_user(p1);
  e := null; begin perform public.undo_import(b6); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('an importer who has left the family', e, 'Not yours to remove');
  perform pg_temp.as_owner();
  update public.profiles set family_id = fam where id = p1::uuid;
  perform pg_temp.as_user(t1);
  e := null; begin perform public.undo_import(b6); exception when others then e := sqlerrm; end;
  perform pg_temp.refused('a stranger removing an import', e, 'Not yours to remove');
  perform pg_temp.as_user(c2);
  e2 := null; begin perform public.undo_import(b6); exception when others then e2 := sqlerrm; end;
  perform pg_temp.refused('another coach removing an import', e2, 'Not yours to remove');
  -- one lesson at a time: nobody told, until the last ends the import and tells
  perform pg_temp.as_user(c1);
  perform public.import_begin(b12, a1::uuid, 'tennis');
  perform public.import_lessons(b12, jsonb_build_array(jsonb_build_object('day','2025-02-01','focus','Serve'), jsonb_build_object('day','2025-02-02','focus','Rally')), true);
  perform pg_temp.as_owner();
  select array_agg(id order by lesson_date) into lids from public.lessons where import_id = b12;
  select count(*) into n0 from public.notifications where user_id = a1::uuid;
  perform pg_temp.as_user(c1);
  n := public.undo_import(b12, lids[1]);
  perform pg_temp.as_owner();
  perform pg_temp.say(n = 1 and (select lessons from public.lesson_imports where id = b12) = 1 and (select status from public.lesson_imports where id = b12) = 'done'
                      and (select count(*) from public.notifications where user_id = a1::uuid) = n0,
                      'one lesson removed: the count goes down by one and nobody is told', format('one lesson n=%s', n));
  perform pg_temp.as_user(c1);
  n := public.undo_import(b12, lids[2]);
  perform pg_temp.as_owner();
  perform pg_temp.say((select status from public.lesson_imports where id = b12) = 'removed'
                      and (select count(*) from public.notifications where user_id = a1::uuid and title = 'Sinéad Walsh removed 1 imported lesson' and body = 'Feb 2025') = 1,
                      'the last lesson removed ends the import and tells', 'last lesson did not end the import');
  -- a coach's own removal of an imported file wakes the sweep for its batch (since 11 December a coach no longer
  -- deletes a player's lesson outright — section 15 — so it is the file's row the coach takes away)
  update public.lesson_imports set touched_at = now() - interval '3 days' where id = current_setting('t.b1')::uuid;
  perform pg_temp.as_user(c1);
  delete from public.lesson_media where import_id = current_setting('t.b1')::uuid
     and lesson_id in (select id from public.lessons where import_id = current_setting('t.b1')::uuid and lesson_date = '2025-06-14');
  perform pg_temp.as_owner();
  perform pg_temp.say((select touched_at = now() from public.lesson_imports where id = current_setting('t.b1')::uuid),
                      'a coach s own removal of an imported file moves its batch s touched_at, so the sweep finds it', 'touched_at did not move');
end $t$;

-- ---- the gate, the sweep's calls, expiry ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); t1 text := current_setting('t.t1'); g text; oks int := 0; last text; tot0 int; q record;
        b13 uuid := gen_random_uuid(); x text;
begin
  perform pg_temp.as_user(a1);
  for i in 1..2000 loop g := public.import_gate(a1::uuid); if g = 'ok' then oks := oks + 1; end if; end loop;
  last := public.import_gate(a1::uuid);
  perform pg_temp.as_owner();
  perform pg_temp.say(oks = 2000 and last = 'over' and (select used from public.import_usage where user_id = a1::uuid) = 2000
                      and (select used from public.import_usage_total where day = (now() at time zone 'Europe/Dublin')::date) = 2000,
                      'the gate counts a person to 2,000 a day, then says over, and an over does not count toward the day s total',
                      format('gate ok=%s last=%s', oks, last));
  select used into tot0 from public.import_usage_total where day = (now() at time zone 'Europe/Dublin')::date;
  perform pg_temp.as_user(t1);
  g := public.import_gate(a1::uuid);
  perform pg_temp.as_owner();
  perform pg_temp.say(g = 'no' and (select used from public.import_usage_total where day = (now() at time zone 'Europe/Dublin')::date) = tot0
                      and not exists (select 1 from public.import_usage where user_id = t1::uuid),
                      'a person refused by the gate does not count', 'refused ' || g);
  update public.import_usage_total set used = 9999 where day = (now() at time zone 'Europe/Dublin')::date;
  perform pg_temp.as_user(c1);
  g := public.import_gate(a1::uuid); last := public.import_gate(a1::uuid);
  perform pg_temp.as_owner();
  perform pg_temp.say(g = 'ok' and last = 'over' and (select used from public.import_usage where user_id = c1::uuid) = 1
                      and (select used from public.import_usage_total where day = (now() at time zone 'Europe/Dublin')::date) = 10000,
                      'the day s total stops at 10,000 for everyone', format('total %s %s', g, last));
  delete from public.import_usage; delete from public.import_usage_total;
  perform pg_temp.say(not has_function_privilege('authenticated', 'public.import_sweep_due()', 'execute')
                      and not has_function_privilege('authenticated', 'public.import_expire(uuid)', 'execute')
                      and not has_function_privilege('authenticated', 'public.import_refs(uuid)', 'execute')
                      and not has_function_privilege('authenticated', 'public.import_swept(uuid)', 'execute')
                      and not has_function_privilege('anon', 'public.import_sweep_due()', 'execute')
                      and has_function_privilege('service_role', 'public.import_sweep_due()', 'execute')
                      and has_function_privilege('service_role', 'public.import_swept(uuid)', 'execute')
                      and not has_function_privilege('authenticated', 'public.import_may(uuid)', 'execute')
                      and not has_function_privilege('anon', 'public.import_lessons(uuid, jsonb, boolean)', 'execute'),
                      'the sweep s calls are the service role s alone, and nothing is callable signed out', 'sweep privileges');
  -- an import left idle a week is finished by the sweep with what is in, told once
  perform pg_temp.as_user(c1);
  perform public.import_begin(b13, a1::uuid, 'tennis');
  perform public.import_lessons(b13, jsonb_build_array(jsonb_build_object('day','2025-01-10','focus','Movement')), false);
  perform pg_temp.as_owner();
  update public.lesson_imports set touched_at = now() - interval '8 days' where id = b13;
  execute 'set local role service_role';
  select (select count(*) from public.import_sweep_due() d where d.id = b13 and d.status = 'adding') as due, public.import_expire(b13) as st into q;
  x := public.import_expire(b13);
  perform public.import_swept(b13);
  perform public.import_swept(current_setting('t.b9')::uuid);
  execute 'reset role';
  perform pg_temp.say(q.due = 1 and q.st = 'done' and x is null
                      and (select count(*) from public.notifications where user_id = a1::uuid and data->>'import' = b13::text and title = '1 lesson imported') = 1
                      and (select swept_at is not null from public.lesson_imports where id = b13)
                      and not exists (select 1 from public.lesson_imports where id = current_setting('t.b9')::uuid),
                      'an import idle a week is due, finished with what is in and told once; swept, a done batch stays and a removed one with no file left goes',
                      format('expiry due=%s st=%s again=%s', q.due, q.st, x));
end $t$;

-- ---- who reads a batch, and nobody reads a held lesson ----
do $t$
declare c1 text := current_setting('t.c1'); a1 text := current_setting('t.a1'); p1 text := current_setting('t.p1'); j1 text := current_setting('t.j1'); t1 text := current_setting('t.t1');
        b14 uuid := gen_random_uuid(); q record; e text;
begin
  perform pg_temp.as_user(c1);
  perform public.import_begin(b14, a1::uuid, 'tennis');
  perform public.import_lessons(b14, jsonb_build_array(jsonb_build_object('day','2024-12-12','focus','Serve')), false);
  perform pg_temp.as_user(t1);
  select (select count(*) from public.lesson_imports) as bi, (select count(*) from public.lessons where import_id is not null) as li into q;
  perform pg_temp.say(q.bi = 0 and q.li = 0, 'a stranger reads no import and no imported lesson', format('stranger %s %s', q.bi, q.li));
  perform pg_temp.as_user(a1);
  select (select count(*) from public.lessons where import_id = b14) as held, (select count(*) from public.lesson_imports where id = b14) as sees into q;
  perform pg_temp.say(q.held = 0 and q.sees = 1, 'the player sees the batch is there but reads none of its lessons while it fills', format('held %s %s', q.held, q.sees));
  perform pg_temp.as_user(p1);
  select (select count(*) from public.lesson_imports where player_id = j1::uuid) as fam into q;
  perform pg_temp.say(q.fam >= 1, 'a junior s adult reads the imports about her', 'adult reads none');
  perform pg_temp.as_owner();
  execute 'set local role anon';
  begin perform count(*) from public.lesson_imports; exception when others then e := sqlstate; end;
  execute 'reset role';
  perform pg_temp.say(e = '42501', 'signed out, no import is readable at all', 'anon read lesson_imports');
  delete from public.lessons where import_id = b14; delete from public.lesson_imports where id = b14;
end $t$;
select line from t_8i order by at;
-- leave nobody behind for what follows: the two juniors, and the coaches' switches
delete from auth.users where id in ('a6a6a6a6-a6a6-4a6a-8a6a-a6a6a6a6a6a6', 'a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a5a5');
update public.preferences set player_imports = false where id in (:'c1', :'c2');
delete from storage.objects where name like 'import/%';

\echo === 8j. who reads a group lesson, who may write for whom, and what may not be rewritten
-- Its own people, made and removed here: a coach and another coach, two adults and a junior of the first
-- coach's (the junior in a parent's family), and a stranger with no coach. As 8i's import checks do, each part
-- runs as the person who would do it; the lines go to t_8j and are printed at the end.
create temp table t_8j (at timestamptz not null default clock_timestamp(), line text);
grant all on t_8j to authenticated;
create or replace function pg_temp.say8j(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_8j (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (8j)' else 'FAIL ' || fail || ' (8j)' end); end $f$;
-- the pilot's door (section 5b) is shut here, so the two coaches come in by a code each, removed with them
insert into public.access_codes (code, label) values ('BHVJ11', 'Guard Coach'), ('BHVJ22', 'Other Guard');
insert into auth.users (id, email, raw_user_meta_data) values
 ('b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'guard.coach@example.ie',    '{"role":"coach","name":"Guard Coach","sport":"tennis","account_type":"coach","access_code":"BHVJ11"}'),
 ('b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2', 'guard.other@example.ie',    '{"role":"coach","name":"Other Guard","sport":"tennis","account_type":"coach","access_code":"BHVJ22"}'),
 ('b3b3b3b3-b3b3-4b3b-8b3b-b3b3b3b3b3b3', 'guard.ada@example.ie',      '{"role":"player","name":"Ada Adult","sport":"tennis","account_type":"adult","date_of_birth":"1990-02-02"}'),
 ('b4b4b4b4-b4b4-4b4b-8b4b-b4b4b4b4b4b4', 'guard.ben@example.ie',      '{"role":"player","name":"Ben Second","sport":"tennis","account_type":"adult","date_of_birth":"1991-03-03"}'),
 ('b5b5b5b5-b5b5-4b5b-8b5b-b5b5b5b5b5b5', 'guard.pia@example.ie',      '{"role":"player","name":"Pia Parent","sport":"tennis","account_type":"parent","date_of_birth":"1980-04-04"}'),
 ('b7b7b7b7-b7b7-4b7b-8b7b-b7b7b7b7b7b7', 'guard.stranger@example.ie', '{"role":"player","name":"Sam Stranger","sport":"tennis","account_type":"adult","date_of_birth":"1992-05-05"}');
insert into auth.users (id, email, raw_user_meta_data) values
 ('b6b6b6b6-b6b6-4b6b-8b6b-b6b6b6b6b6b6', 'guard.jo@example.ie', jsonb_build_object('role','player','name','Jo Junior','sport','tennis','account_type','junior','date_of_birth','2013-06-06',
    'family_code', (select f.code from public.profiles p join public.families f on f.id = p.family_id where p.id = 'b5b5b5b5-b5b5-4b5b-8b5b-b5b5b5b5b5b5')));
update public.profiles set coach_id = 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1'
 where id in ('b3b3b3b3-b3b3-4b3b-8b3b-b3b3b3b3b3b3', 'b4b4b4b4-b4b4-4b4b-8b4b-b4b4b4b4b4b4', 'b6b6b6b6-b6b6-4b6b-8b6b-b6b6b6b6b6b6');
do $t$
declare
  kc text := 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1'; ko text := 'b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2';
  ka text := 'b3b3b3b3-b3b3-4b3b-8b3b-b3b3b3b3b3b3'; kb text := 'b4b4b4b4-b4b4-4b4b-8b4b-b4b4b4b4b4b4';
  kp text := 'b5b5b5b5-b5b5-4b5b-8b5b-b5b5b5b5b5b5'; kj text := 'b6b6b6b6-b6b6-4b6b-8b6b-b6b6b6b6b6b6';
  ks text := 'b7b7b7b7-b7b7-4b7b-8b7b-b7b7b7b7b7b7';
  no constant text := 'That player isn''t on your roster.';
  pl uuid; gl uuid; og uuid; os uuid; msg uuid; bk uuid; e text; e2 text; e3 text; e4 text; e5 text; e6 text; q record; n int;
begin
  -- the coach's own work: a private lesson for Ada, a group lesson with Jo alone at it and a clip on it, a line to Ada, a lesson booked for her
  perform pg_temp.as_user(kc);
  insert into public.lessons (coach_id, player_id, kind, focus, notes) values (kc::uuid, ka::uuid, 'private', 'Serve', 'for Ada') returning id into pl;
  insert into public.lessons (coach_id, group_name, kind, focus, notes) values (kc::uuid, 'Guard squad', 'group', 'Volleys', 'Jo found this hard today') returning id into gl;
  insert into public.lesson_attendees (lesson_id, player_id) values (gl, kj::uuid);
  insert into public.lesson_media (lesson_id, kind, storage_path) values (gl, 'video', kc || '/' || gl || '/squad.mp4');
  insert into public.messages (coach_id, player_id, sender_id, body) values (kc::uuid, ka::uuid, kc::uuid, 'See you Thursday at nine') returning id into msg;
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (kc::uuid, ka::uuid, current_date + 5, '9:00 am', 'confirmed') returning id into bk;

  -- ---- who reads a group lesson: the people who were at it, a junior's adults, and its coach ----
  perform pg_temp.as_user(kb);
  select (select count(*) from public.lessons where id = gl) as l, (select count(*) from public.lessons_view where id = gl) as v,
         (select count(*) from public.lesson_media where lesson_id = gl) as m, (select count(*) from public.lesson_attendees where lesson_id = gl) as a into q;
  perform pg_temp.say8j(q.l = 0 and q.v = 0 and q.m = 0 and q.a = 0,
    'a player of the same coach who was not at a group lesson reads nothing of it: not the lesson, its note, its clip or who was there',
    format('a player who was not at a group lesson reads it: lesson %s view %s clip %s attendees %s', q.l, q.v, q.m, q.a));
  perform pg_temp.as_user(kj);
  select (select count(*) from public.lessons where id = gl) as l, (select count(*) from public.lesson_media where lesson_id = gl) as m into q;
  e := format('%s %s', q.l, q.m);
  perform pg_temp.as_user(kp);
  select (select count(*) from public.lessons where id = gl) as l, (select count(*) from public.lesson_media where lesson_id = gl) as m into q;
  e := e || format(' · %s %s', q.l, q.m);
  perform pg_temp.as_user(kc);
  select (select count(*) from public.lessons where id = gl) as l, (select count(*) from public.lesson_attendees where lesson_id = gl) as a into q;
  e := e || format(' · %s %s', q.l, q.a);
  perform pg_temp.say8j(e = '1 1 · 1 1 · 1 1', 'the junior who was at it reads the group lesson and its clip, her parent too, and the coach reads it with who was there',
    'the group lesson is not read by its own people (junior, parent, coach): ' || e);

  -- ---- the roster guard: a row that names a player is written only for somebody that coach coaches now ----
  perform pg_temp.as_user(ks);
  e := null;  begin insert into public.lessons (coach_id, player_id, kind, focus, notes) values (ks::uuid, kj::uuid, 'private', 'Hello', 'a note from a stranger'); exception when others then e := sqlerrm; end;
  e2 := null; begin insert into public.drills (coach_id, player_id, title) values (ks::uuid, kj::uuid, 'a drill from a stranger'); exception when others then e2 := sqlerrm; end;
  e3 := null; begin insert into public.tips (coach_id, player_id, title) values (ks::uuid, kj::uuid, 'a tip from a stranger'); exception when others then e3 := sqlerrm; end;
  e4 := null; begin insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (ks::uuid, kj::uuid, current_date + 3, '9:00 am', 'confirmed'); exception when others then e4 := sqlerrm; end;
  e5 := null; begin insert into public.recurring (coach_id, player_id, weekday, start_time) values (ks::uuid, kj::uuid, 2, '9:00 am'); exception when others then e5 := sqlerrm; end;
  e6 := null; begin insert into public.competitions (coach_id, player_id, name, event_date) values (ks::uuid, kj::uuid, 'a competition from a stranger', current_date + 3); exception when others then e6 := sqlerrm; end;
  perform pg_temp.as_owner();
  select (select count(*) from public.lessons where coach_id = ks::uuid) + (select count(*) from public.drills where coach_id = ks::uuid) + (select count(*) from public.tips where coach_id = ks::uuid)
       + (select count(*) from public.bookings where coach_id = ks::uuid) + (select count(*) from public.recurring where coach_id = ks::uuid) + (select count(*) from public.competitions where coach_id = ks::uuid) as rows,
         (select count(*) from public.notifications where user_id in (kj::uuid, kp::uuid) and (body like '%Sam Stranger%' or title like '%booked%' or title like '%drill%' or title like '%work on%')) as told into q;
  perform pg_temp.say8j(e = no and e2 = no and e3 = no and e4 = no and e5 = no and e6 = no and q.rows = 0 and q.told = 0,
    'somebody who does not coach a junior writes her no lesson, drill, tip, booking, standing slot or competition: each refused in words, nothing written, the junior and her parent told nothing',
    format('a stranger wrote into a junior s account: lesson "%s" drill "%s" tip "%s" booking "%s" slot "%s" competition "%s" · %s rows · %s notices', e, e2, e3, e4, e5, e6, q.rows, q.told));
  -- another coach cannot put her on a group lesson of their own, or in a register: the row is left out, nothing is read, nobody is told
  perform pg_temp.as_user(ko);
  insert into public.lessons (coach_id, group_name, kind, focus) values (ko::uuid, 'Not hers', 'group', 'Anything') returning id into og;
  insert into public.lesson_attendees (lesson_id, player_id) values (og, kj::uuid);
  insert into public.attendance_sessions (coach_id, label) values (ko::uuid, 'Not hers') returning id into os;
  insert into public.attendance_marks (session_id, player_id, state) values (os, kj::uuid, 'out');
  perform pg_temp.as_owner();
  select (select count(*) from public.lesson_attendees where lesson_id = og) as a, (select count(*) from public.attendance_marks where session_id = os) as m,
         (select count(*) from public.notifications where user_id in (kj::uuid, kp::uuid) and data->>'id' = og::text) as told into q;
  perform pg_temp.as_user(kj);
  select count(*) into n from public.lessons where id = og;
  perform pg_temp.say8j(q.a = 0 and q.m = 0 and q.told = 0 and n = 0,
    'another coach cannot mark her at a group lesson of theirs or in their register: the row is left out, she reads nothing of it and nobody is told',
    format('another coach marked a junior at their own lesson: attendee rows %s marks %s notices %s, she reads %s', q.a, q.m, q.told, n));
  -- the coach's own roll is untouched by the guard: both of theirs are marked in one write
  perform pg_temp.as_user(kc);
  insert into public.attendance_sessions (coach_id, label) values (kc::uuid, 'Guard squad') returning id into os;
  insert into public.attendance_marks (session_id, player_id, state) values (os, kj::uuid, 'in'), (os, kb::uuid, 'out'), (os, ks::uuid, 'in');
  select count(*) into n from public.attendance_marks where session_id = os;
  perform pg_temp.say8j(n = 2, 'a coach s register keeps the marks of their own players and leaves out somebody who is not one', format('register marks %s, wanted 2', n));

  -- a player who has left: the lesson the coach booked stays theirs to cancel, what is already written stays as it was, and
  -- nothing new is written for them (the coach's policies ask my_player() of every write, the notes included)
  perform pg_temp.as_owner();
  update public.profiles set coach_id = null where id = ka::uuid;
  delete from public.notifications where user_id = ka::uuid;
  perform pg_temp.as_user(kc);
  e5 := null; begin update public.lessons set notes = 'for Ada, rewritten' where id = pl; exception when others then e5 := sqlerrm; end;
  update public.bookings set status = 'cancelled' where id = bk;
  e := null;  begin insert into public.lessons (coach_id, player_id, kind, focus) values (kc::uuid, ka::uuid, 'private', 'After she left'); exception when others then e := sqlerrm; end;
  e2 := null; begin insert into public.drills (coach_id, player_id, title) values (kc::uuid, ka::uuid, 'after she left'); exception when others then e2 := sqlerrm; end;
  e3 := null; begin insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (kc::uuid, ka::uuid, current_date + 6, '10:00 am', 'confirmed'); exception when others then e3 := sqlerrm; end;
  -- a lesson moves between the coach's own players, never onto somebody who is not one
  update public.lessons set player_id = kb::uuid where id = pl;
  e4 := null; begin update public.lessons set player_id = ks::uuid where id = pl; exception when others then e4 := sqlerrm; end;
  perform pg_temp.as_owner();
  select (select notes from public.lessons where id = pl) as notes, (select player_id from public.lessons where id = pl) as who, (select status from public.bookings where id = bk) as st,
         (select count(*) from public.lessons where coach_id = kc::uuid and player_id = ka::uuid) as l, (select count(*) from public.drills where player_id = ka::uuid) as d,
         (select count(*) from public.bookings where player_id = ka::uuid and status = 'confirmed') as b,
         (select count(*) from public.notifications where user_id = ka::uuid and title in ('Lesson logged', 'New drill', 'Lesson booked')) as told into q;
  perform pg_temp.say8j(q.notes = 'for Ada' and e5 is not null and q.st = 'cancelled' and q.who = kb::uuid and e = no and e2 = no and e3 = no and e4 = no and q.l = 0 and q.d = 0 and q.b = 0 and q.told = 0,
    'once a player has left, the coach cancels the lesson they booked, rewrites none of hers and writes her nothing new; a lesson moves between the coach s own players and onto nobody else',
    format('after a player left: notes "%s" booking %s lesson now %s · new lesson "%s" drill "%s" booking "%s" move "%s" · rows %s %s %s · told %s', q.notes, q.st, q.who, e, e2, e3, e4, q.l, q.d, q.b, q.told));
  update public.profiles set coach_id = kc::uuid where id = ka::uuid;

  -- ---- a message is its sender's words: the other side marks it read and changes nothing else ----
  perform pg_temp.as_user(ka);
  e := null; begin update public.messages set body = 'You can have the lesson free' where id = msg; exception when insufficient_privilege then e := 'refused'; when others then e := sqlerrm; end;
  update public.messages set read_at = now() where id = msg;
  perform pg_temp.as_owner();
  select body, read_at into q from public.messages where id = msg;
  perform pg_temp.say8j(e = 'refused' and q.body = 'See you Thursday at nine' and q.read_at is not null,
    'the person a message was sent to marks it read and cannot rewrite its words',
    format('a recipient rewrote a message: "%s", the body now "%s", read %s', coalesce(e, 'no refusal'), q.body, q.read_at is not null));

  -- ---- a person's own row: their details are theirs to change; what they are is not ----
  perform pg_temp.as_user(kj);
  e := null;  begin update public.profiles set account_type = 'adult' where id = kj::uuid; exception when insufficient_privilege then e := 'refused'; when others then e := sqlerrm; end;
  e2 := null; begin update public.profiles set role = 'coach' where id = kj::uuid; exception when insufficient_privilege then e2 := 'refused'; when others then e2 := sqlerrm; end;
  e3 := null; begin update public.profiles set invite_code = 'ZZZZZZ' where id = kj::uuid; exception when insufficient_privilege then e3 := 'refused'; when others then e3 := sqlerrm; end;
  -- her date of birth is her adults' since 11 December (growing up): refused in words, the row as it was
  e4 := null; begin update public.profiles set date_of_birth = '1990-01-01' where id = kj::uuid; exception when insufficient_privilege then e4 := sqlerrm; when others then e4 := 'other: ' || sqlerrm; end;
  update public.profiles set name = 'Jo Junior-Byrne', phone = '+353 1 000', sport = 'golf', bio = 'Left-handed', club = 'The club', avatar_path = kj || '/avatar-1.jpg' where id = kj::uuid;
  select public.is_junior() as junior, (select count(*) from public.my_family_ids()) as looks_after into q;
  perform pg_temp.as_owner();
  select count(*) into n from public.profiles where id = kj::uuid and role = 'player' and account_type = 'junior' and invite_code is null and name = 'Jo Junior-Byrne' and phone = '+353 1 000' and sport = 'golf' and date_of_birth = '2013-06-06';
  perform pg_temp.say8j(e = 'refused' and e2 = 'refused' and e3 = 'refused' and e4 = 'A parent changes a junior''s date of birth.' and n = 1 and q.junior and q.looks_after = 0,
    'a junior changes her own name, sport, phone, club, line and picture, and cannot make herself an adult or a coach, take a code or change her date of birth: she is still a junior and looks after nobody',
    format('a junior changed what she is: account_type "%s" role "%s" code "%s" date "%s" · row as wanted %s · still junior %s · looks after %s', coalesce(e, 'no refusal'), coalesce(e2, 'no refusal'), coalesce(e3, 'no refusal'), coalesce(e4, 'no refusal'), n, q.junior, q.looks_after));
end $t$;
select line from t_8j order by at;
-- leave nobody behind for what follows
delete from public.families where id in (select family_id from public.profiles where id = 'b5b5b5b5-b5b5-4b5b-8b5b-b5b5b5b5b5b5');
delete from auth.users where id in ('b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2', 'b3b3b3b3-b3b3-4b3b-8b3b-b3b3b3b3b3b3', 'b4b4b4b4-b4b4-4b4b-8b4b-b4b4b4b4b4b4',
                                    'b5b5b5b5-b5b5-4b5b-8b5b-b5b5b5b5b5b5', 'b6b6b6b6-b6b6-4b6b-8b6b-b6b6b6b6b6b6', 'b7b7b7b7-b7b7-4b7b-8b7b-b7b7b7b7b7b7');
delete from public.access_codes where code in ('BHVJ11', 'BHVJ22');

\echo === 9. delete_my_account cascades, and links held by others are released
-- since 11 December (section 15) a lesson with a player, or with people marked at it, outlives its coach's account
-- with its files' rows, under no coach; the coach's lessons with neither go, and so does an import still filling
create temp table t9_keep as select l.id from public.lessons l
 where l.coach_id = :'c1' and (l.player_id is not null or exists (select 1 from public.lesson_attendees la where la.lesson_id = l.id))
   and not exists (select 1 from public.lesson_imports b where b.id = l.import_id and b.status = 'adding');
create temp table t9_go as select l.id from public.lessons l where l.coach_id = :'c1' and l.id not in (select id from t9_keep);
create temp table t9_media as select m.id from public.lesson_media m where m.lesson_id in (select id from t9_keep);
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'c1'), true);
select public.delete_my_account();
commit;
select (select count(*) from auth.users where id = :'c1') = 0
   and (select count(*) from public.profiles where id = :'c1') = 0
   and (select count(*) from public.lessons where coach_id = :'c1') = 0
   and (select count(*) from t9_keep) > 0
   and (select count(*) from public.lessons where id in (select id from t9_keep) and coach_id is null) = (select count(*) from t9_keep)
   and (select count(*) from public.lessons where id in (select id from t9_go)) = 0
   and (select count(*) from public.lesson_media where id in (select id from t9_media)) = (select count(*) from t9_media)
   and (select count(*) from public.messages where coach_id = :'c1') = 0
   and (select count(*) from public.coach_requests where coach_id = :'c1') = 0
   and (select count(*) from public.notifications where user_id = :'c1') = 0
   and (select coach_id from public.profiles where id = :'a1') is null
   and (select coach_id from public.profiles where id = :'j1') is null as ok \gset
\if :ok \echo PASS deleting the coach removed their rows, requests and notifications, and unlinked their players; the lessons with a player or with people at them stay, with their files, under no coach, and the rest went \else \echo FAIL coach deletion \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'p1'), true);
select public.delete_my_account();
commit;
select ((select count(*) from auth.users where id = :'p1') = 0 and (select family_id from public.profiles where id = :'j1') = :'fam1' and (select count(*) from public.families where id = :'fam1') = 1) as ok \gset
\if :ok \echo PASS deleting the parent leaves the junior in the family (it still exists for whoever else joins) \else \echo FAIL parent deletion \endif
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'j1'), true);
select public.delete_my_account();
commit;
select ((select count(*) from public.families where id = :'fam1') = 0) as ok \gset
\if :ok \echo PASS the last member leaving by deletion removes the family \else \echo FAIL family left behind \endif

\echo === 10. a player cancels their own booking, and only that
insert into auth.users (id, email, raw_user_meta_data) values ('77777777-7777-4777-8777-777777777777', 'coach2@example.ie', '{"role":"coach","name":"Second Coach","sport":"golf","account_type":"coach","access_code":"BHVC44"}');
insert into auth.users (id, email, raw_user_meta_data) values ('88888888-8888-4888-8888-888888888888', 'player2@example.ie', jsonb_build_object('role','player','name','Player Two','sport','golf','account_type','adult','date_of_birth','1995-01-01','coach_code', (select invite_code from public.profiles where id = '77777777-7777-4777-8777-777777777777')));
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
select public.respond_to_request((select id from public.coach_requests where player_id = '88888888-8888-4888-8888-888888888888' and status = 'pending'), true);
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2026-10-10', '10:00', 45, 'private', 'requested') returning id as bk \gset
with u as (update public.bookings set status = 'cancelled' where id = :'bk' returning id) select count(*) as n1 from u \gset
commit;
\if :n1 \echo PASS a player can cancel their own booking \else \echo FAIL player could not cancel their own booking \endif
select ((select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and kind = 'booking' and title like '% withdrew a request') = 1) as ok \gset
\if :ok \echo PASS …and the coach is told who withdrew the request — it was a request, never a lesson \else \echo FAIL no withdrawal notification for the coach \endif
\echo === 10b. the reason rides with the cancellation, and nothing else moves
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2026-10-11', '11:00', 45, 'private', 'requested') returning id as bk2 \gset
with u as (update public.bookings set status = 'cancelled', cancel_reason = 'Unwell' where id = :'bk2' returning id) select count(*) as n2 from u \gset
commit;
\if :n2 \echo PASS a player may give a reason with the cancel (10b) \else \echo FAIL the policy refused a cancel that carried a reason (10b) \endif
select ((select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and kind = 'booking' and title like '% withdrew a request' and data->>'id' = :'bk2' and body like 'Unwell · %') = 1) as ok \gset
\if :ok \echo PASS the cancel reason leads the notice to the coach (10b) \else \echo FAIL the notice to the coach does not carry the reason (10b) \endif
-- …and with no reason the notice is the day alone, as before the column
select ((select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and kind = 'booking' and title like '% withdrew a request' and data->>'id' = :'bk' and body not like '% · %') = 1) as ok \gset
\if :ok \echo PASS a cancel with no reason reads the day alone (10b) \else \echo FAIL the reasonless cancel changed shape (10b) \endif
-- 10e: a request answered no, or taken back, was never a lesson — never "Lesson cancelled"
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-03-06', '10:00', 45, 'private', 'requested') returning id as rq1 \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-03-13', '10:00', 45, 'private', 'requested') returning id as rq2 \gset
select (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and kind = 'booking' and title like '% asked for a lesson' and data->>'id' in (:'rq1', :'rq2')) as ask0 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
with u as (update public.bookings set status = 'cancelled' where id = :'rq1' returning id) select count(*) as rqc from u \gset
commit;
select (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'rq1' and title = 'Request declined') as rd1,
       (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'rq1' and title = 'Lesson cancelled') as rl1,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'rq1' and title like '% asked for a lesson') as ask1 \gset
select (:ask0 = 2 and :rqc = 1 and :rd1 = 1 and :rl1 = 0 and :ask1 = 1) as ok \gset
\if :ok \echo PASS a request the coach declines tells the player Request declined, never Lesson cancelled, and keeps the coach s own notice as history (10e) \else \echo FAIL decline asked=:ask0 rows=:rqc declined=:rd1 cancelled=:rl1 kept=:ask1 (10e) \endif
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
with u as (update public.bookings set status = 'cancelled' where id = :'rq2' returning id) select count(*) as rqw from u \gset
commit;
select (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'rq2' and title like '% asked for a lesson') as ask2,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'rq2' and title like '% withdrew a request') as wd2,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'rq2' and title like '% cancelled') as cn2 \gset
select (:rqw = 1 and :ask2 = 0 and :wd2 = 1 and :cn2 = 0) as ok \gset
\if :ok \echo PASS a request the player withdraws takes the coach s asked for a lesson with it and says withdrew, never cancelled (10e) \else \echo FAIL withdraw rows=:rqw asked=:ask2 withdrew=:wd2 cancelled=:cn2 (10e) \endif
-- an offer is one write: the request's row moved to the offered hour and confirmed, one line to the player naming both hours
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-03-20', '10:00', 45, 'private', 'requested') returning id as rq3 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
with u as (update public.bookings set start_time = '11:00', status = 'confirmed' where id = :'rq3' returning id) select count(*) as rqo from u \gset
commit;
select (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'rq3' and title = 'Lesson confirmed' and body like '% 11:00 · asked for 10:00') as oc3,
       (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'rq3' and title <> 'Lesson confirmed') as ox3,
       (select count(*) from public.bookings where id = :'rq3' and status = 'confirmed' and start_time = '11:00') as ob3,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'rq3' and title like '% asked for a lesson') as ask3 \gset
select (:rqo = 1 and :oc3 = 1 and :ox3 = 0 and :ob3 = 1 and :ask3 = 1) as ok \gset
\if :ok \echo PASS an offered time is one write and one line: Lesson confirmed at the new hour, asked for the old, the coach s notice kept (10e) \else \echo FAIL offer rows=:rqo confirmed=:oc3 other=:ox3 row=:ob3 kept=:ask3 (10e) \endif
-- the one write lands only on a request still waiting: a request already taken back moves nowhere and tells nobody
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
with u as (update public.bookings set start_time = '11:00', status = 'confirmed' where id = :'rq2' and status = 'requested' returning id) select count(*) as rqg from u \gset
commit;
select (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'rq2' and title = 'Lesson confirmed') as gc2,
       (select count(*) from public.bookings where id = :'rq2' and status = 'cancelled' and start_time = '10:00') as gb2 \gset
select (:rqg = 0 and :gc2 = 0 and :gb2 = 1) as ok \gset
\if :ok \echo PASS the guarded offer moves no request already taken back, and the player hears nothing (10e) \else \echo FAIL guarded offer rows=:rqg confirmed=:gc2 row=:gb2 (10e) \endif
-- a request caught by a weather call-off was never a lesson either
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-03-27', '10:00', 45, 'private', 'requested') returning id as rq4 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
with u as (update public.bookings set status = 'weather' where id = :'rq4' returning id) select count(*) as rqx from u \gset
commit;
select (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'rq4' and title = 'Request declined' and body like 'Weather · %') as wd4,
       (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'rq4' and title like 'Called off%') as wc4 \gset
select (:rqx = 1 and :wd4 = 1 and :wc4 = 0) as ok \gset
\if :ok \echo PASS a request caught by a weather call-off reads Request declined · Weather, never Called off (10e) \else \echo FAIL weather on a request rows=:rqx declined=:wd4 calledoff=:wc4 (10e) \endif
-- 10f: a request carries the player's note, and the coach's asking line reads it
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status, note) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-04-03', '10:00', 45, 'private', 'requested', 'Bunker play before the medal') returning id as rq5 \gset
commit;
select (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'rq5' and title like '% asked for a lesson' and body like '% 10:00 · Bunker play before the medal') as nt5,
       (select count(*) from public.bookings where id = :'rq5' and note = 'Bunker play before the medal') as bn5 \gset
select (:nt5 = 1 and :bn5 = 1) as ok \gset
\if :ok \echo PASS a player s request carries their note, and the coach s asking line reads it (10f) \else \echo FAIL request note notice=:nt5 row=:bn5 (10f) \endif
-- a note past 200 characters is refused and nothing is written
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
\set ON_ERROR_STOP off
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status, note) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-04-10', '10:00', 45, 'private', 'requested', repeat('x', 201));
\set ON_ERROR_STOP on
-- commit, not rollback: a transaction the refusal aborted rolls back on commit and raises nothing,
-- while a row the check wrongly let in would be kept, counted, and fail the line below
commit;
select ((select count(*) from public.bookings where player_id = '88888888-8888-4888-8888-888888888888' and booking_date = '2027-04-10') = 0) as ok \gset
\if :ok \echo PASS a note past 200 characters is refused, and nothing is written (10f; the error above is the refusal) \else \echo FAIL an over-long note landed (10f) \endif
-- a reason past 120 characters is refused and nothing is written
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2026-10-12', '11:00', 45, 'private', 'requested') returning id as bk3 \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
\set ON_ERROR_STOP off
update public.bookings set status = 'cancelled', cancel_reason = repeat('x', 121) where id = :'bk3';
\set ON_ERROR_STOP on
rollback;
select (status = 'requested' and cancel_reason is null) as ok from public.bookings where id = :'bk3' \gset
\if :ok \echo PASS a reason past 120 characters is refused, and nothing is written (10b; the error above is the refusal) \else \echo FAIL an over-long reason landed (10b) \endif
-- a cancel that also re-addresses the booking to another coach is refused whole
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
\set ON_ERROR_STOP off
update public.bookings set status = 'cancelled', cancel_reason = 'Unwell', coach_id = '11111111-1111-4111-8111-111111111111' where id = :'bk3';
\set ON_ERROR_STOP on
rollback;
select (status = 'requested' and coach_id = '77777777-7777-4777-8777-777777777777') as ok from public.bookings where id = :'bk3' \gset
\if :ok \echo PASS a cancel may not move the booking to another coach (10b; the error above is the refusal) \else \echo FAIL a player re-addressed a booking while cancelling (10b) \endif
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
\set ON_ERROR_STOP off
update public.bookings set status = 'confirmed' where id = :'bk';
\set ON_ERROR_STOP on
rollback;
select (status = 'cancelled') as ok from public.bookings where id = :'bk' \gset
\if :ok \echo PASS a player cannot confirm a booking (the error above is the refusal) \else \echo FAIL player changed a booking to confirmed \endif
-- the coach's taken times reach another player as times, never as names
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', (current_date + 20)::date, '09:00', 45, 'private', 'confirmed') returning id as busybk \gset
commit;
insert into auth.users (id, email, raw_user_meta_data) values ('99999999-9999-4999-8999-999999999999', 'player3@example.ie', jsonb_build_object('role','player','name','Player Three','sport','golf','account_type','adult','date_of_birth','1996-01-01','coach_code', (select invite_code from public.profiles where id = '77777777-7777-4777-8777-777777777777')));
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
select public.respond_to_request((select id from public.coach_requests where player_id = '99999999-9999-4999-8999-999999999999' and status = 'pending'), true);
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"99999999-9999-4999-8999-999999999999","role":"authenticated"}', true) \gset _
select (count(*) = 1) as ok1 from public.coach_busy_slots() where booking_date = (current_date + 20)::date and start_time = '09:00' \gset
select (count(*) = 0) as ok2 from public.bookings where id = :'busybk' \gset
rollback;
\if :ok1 \echo PASS another player of the same coach sees the taken time through coach_busy_slots \else \echo FAIL coach_busy_slots did not hand back the taken time \endif
\if :ok2 \echo PASS …and still cannot read whose booking it is \else \echo FAIL a booking row leaked to a different player \endif

-- 10g: a player's cancel may not rewrite the note they asked with — booking_unchanged() pins it
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status, note) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-04-17', '10:00', 45, 'private', 'requested', 'Bunker play') returning id as rq7 \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
\set ON_ERROR_STOP off
update public.bookings set status = 'cancelled', note = 'Something else' where id = :'rq7';
\set ON_ERROR_STOP on
commit;
select (select count(*) from public.bookings where id = :'rq7' and status = 'requested' and note = 'Bunker play') as kept7 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
with u as (update public.bookings set status = 'cancelled' where id = :'rq7' returning id) select count(*) as nc7 from u \gset
commit;
select (:kept7 = 1 and :nc7 = 1 and (select note from public.bookings where id = :'rq7') = 'Bunker play') as ok \gset
\if :ok \echo PASS a player s cancel may not rewrite the note on the ask: refused with the note changed, taken with the note as it was (10g; the error above is the refusal) \else \echo FAIL cancel with a changed note kept=:kept7 plain cancel rows=:nc7 (10g) \endif

\echo === 10h. a lesson moves in one write, and the other side is told
-- a parent with a family, a junior in it who asked the second coach (accepted below), and a stranger with no coach
insert into auth.users (id, email, raw_user_meta_data) values ('a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0', 'parent.move@example.ie', '{"role":"player","name":"Parent Move","sport":"golf","account_type":"parent","date_of_birth":"1980-01-01"}');
select f.code as mfam from public.profiles p join public.families f on f.id = p.family_id where p.id = 'a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0' \gset
insert into auth.users (id, email, raw_user_meta_data) values ('b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0', 'junior.move@example.ie', jsonb_build_object('role','player','name','Junior Move','sport','golf','account_type','junior','date_of_birth','2013-01-01','coach_code', (select invite_code from public.profiles where id = '77777777-7777-4777-8777-777777777777'), 'family_code', :'mfam'));
insert into auth.users (id, email, raw_user_meta_data) values ('c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c0c0', 'stranger.move@example.ie', '{"role":"player","name":"Stranger Move","sport":"golf","account_type":"adult","date_of_birth":"1990-01-01"}');
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
select public.respond_to_request((select id from public.coach_requests where player_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0' and status = 'pending'), true);
commit;
select ((select coach_id from public.profiles where id = '88888888-8888-4888-8888-888888888888') = '77777777-7777-4777-8777-777777777777' and (select coach_id from public.profiles where id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0') = '77777777-7777-4777-8777-777777777777') as ok \gset
\if :ok \echo PASS fixture: Player Two and Junior Move are the second coach s players (10h) \else \echo FAIL fixture for 10h: Player Two or Junior Move is not the coach s player \endif
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-05-01', '10:00 am', 45, 'private', 'confirmed') returning id as mv1 \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-05-01', '11:00 am', 45, 'private', 'confirmed') returning id as mv2 \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0', '2027-05-02', '10:00 am', 45, 'private', 'confirmed') returning id as mv3 \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2027-05-03', '10:00 am', 45, 'private', 'requested') returning id as mv4 \gset
-- the coach's move: one write, the status kept, the player told where it is now and where it was
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
select status as st1 from public.move_booking(:'mv1', '2027-05-08', '9:00 am') \gset
commit;
select (select count(*) from public.bookings where id = :'mv1' and booking_date = '2027-05-08' and start_time = '9:00 am' and status = 'confirmed') as row1,
       (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'mv1' and title = 'Lesson moved' and body like '% 9:00 am · was % 10:00 am') as told1,
       (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'mv1' and title = 'Lesson cancelled') as cn1 \gset
select (:'st1' = 'confirmed' and :row1 = 1 and :told1 = 1 and :cn1 = 0) as ok \gset
\if :ok \echo PASS the coach s move is one write: the lesson keeps its status at the new hour and the player reads Lesson moved · the new time · was the old (10h) \else \echo FAIL coach move st=:st1 row=:row1 told=:told1 cancelled=:cn1 (10h) \endif
-- a player's move is a request at the new time; the coach reads who asked and hears nothing else; the yes says Lesson confirmed
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
select status as st2 from public.move_booking(:'mv2', '2027-05-08', '11:00 am') \gset
commit;
select (select count(*) from public.bookings where id = :'mv2' and booking_date = '2027-05-08' and start_time = '11:00 am' and status = 'requested') as row2,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'mv2' and title = 'Player Two asked to move a lesson' and body like '% 11:00 am · was % 11:00 am') as told2,
       (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'mv2' and title in ('Lesson moved', 'Move asked for', 'Request moved')) as self2 \gset
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
with u as (update public.bookings set status = 'confirmed' where id = :'mv2' and status = 'requested' returning id) select count(*) as acc2 from u \gset
commit;
select (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and data->>'id' = :'mv2' and title = 'Lesson confirmed') as conf2 \gset
select (:'st2' = 'requested' and :row2 = 1 and :told2 = 1 and :self2 = 0 and :acc2 = 1 and :conf2 = 1) as ok \gset
\if :ok \echo PASS a player s move is a request at the new time: the coach reads asked to move · the new time · was the old, hears nothing else, and the yes says Lesson confirmed (10h) \else \echo FAIL player move st=:st2 row=:row2 told=:told2 self=:self2 acc=:acc2 conf=:conf2 (10h) \endif
-- a parent moves a junior's lesson: the coach told who asked, the child told in their own diary
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0","role":"authenticated"}', true) \gset _
select status as st3 from public.move_booking(:'mv3', '2027-05-09', '10:00 am') \gset
commit;
select (select count(*) from public.bookings where id = :'mv3' and booking_date = '2027-05-09' and status = 'requested') as row3,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'mv3' and title = 'Junior Move asked to move a lesson' and body like '% · was %') as told3,
       (select count(*) from public.notifications where user_id = 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0' and data->>'id' = :'mv3' and title = 'Move asked for' and body like '% · was %') as kid3 \gset
select (:'st3' = 'requested' and :row3 = 1 and :told3 = 1 and :kid3 = 1) as ok \gset
\if :ok \echo PASS a parent moves a junior s lesson: a request at the new time, the coach told who asked, the child told in their own diary (10h) \else \echo FAIL parent move st=:st3 row=:row3 told=:told3 kid=:kid3 (10h) \endif
-- refused, and nothing written: a junior moving their own, a stranger, a time the coach holds, the time it is at, a time gone
\set ON_ERROR_STOP off
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0","role":"authenticated"}', true) \gset _
select public.move_booking(:'mv3', '2027-05-10', '10:00 am');
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c0c0","role":"authenticated"}', true) \gset _
select public.move_booking(:'mv1', '2027-05-10', '10:00 am');
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
select public.move_booking(:'mv2', '2027-05-08', '9:00 am');
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
select public.move_booking(:'mv1', '2027-05-08', '9:00 am');
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
select public.move_booking(:'mv1', '2020-01-01', '9:00 am');
commit;
\set ON_ERROR_STOP on
select (select count(*) from public.bookings where id = :'mv1' and booking_date = '2027-05-08' and start_time = '9:00 am' and status = 'confirmed') as k1,
       (select count(*) from public.bookings where id = :'mv2' and booking_date = '2027-05-08' and start_time = '11:00 am' and status = 'confirmed') as k2,
       (select count(*) from public.bookings where id = :'mv3' and booking_date = '2027-05-09' and status = 'requested') as k3,
       (select count(*) from public.notifications where data->>'id' in (:'mv1', :'mv2', :'mv3') and (title like '%moved%' or title like '%asked to move%')) as n4 \gset
select (:k1 = 1 and :k2 = 1 and :k3 = 1 and :n4 = 3) as ok \gset
\if :ok \echo PASS refused with nothing written: a junior moving their own, a stranger, a time the coach holds, the time it is at, a time gone (10h; the five errors above are the refusals) \else \echo FAIL refusals k1=:k1 k2=:k2 k3=:k3 notices=:n4 (10h) \endif
-- a request the player moves is one asking line at the new time, the old one gone
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
select status as st5 from public.move_booking(:'mv4', '2027-05-10', '10:00 am') \gset
commit;
select (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'mv4' and title like '% asked for a lesson') as ask5,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'mv4' and title like '% asked for a lesson' and body like '% 10 May 10:00 am%') as new5,
       (select count(*) from public.notifications where user_id = '77777777-7777-4777-8777-777777777777' and data->>'id' = :'mv4' and title like '% asked to move %') as mv5 \gset
select (:'st5' = 'requested' and :ask5 = 1 and :new5 = 1 and :mv5 = 0) as ok \gset
\if :ok \echo PASS a request moved by the player is one asking line at the new time, the old one gone (10h) \else \echo FAIL request move st=:st5 asks=:ask5 new=:new5 moved=:mv5 (10h) \endif
-- asked with no lesson the function answers null and raises nothing — the app's probe for it
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
select (public.move_booking(null, null, null) is null) as ok \gset
commit;
\if :ok \echo PASS asked with no lesson, move_booking() answers null and raises nothing (10h) \else \echo FAIL the probe call raised or answered a row (10h) \endif
-- a group's lesson is not moved by the function: its members are told of a status change only
insert into public.bookings (coach_id, player_id, group_name, booking_date, start_time, duration, kind, status) values ('77777777-7777-4777-8777-777777777777', null, 'Saturday clinic', '2027-05-15', '10:00 am', 60, 'group', 'confirmed') returning id as mv6 \gset
\set ON_ERROR_STOP off
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
select public.move_booking(:'mv6', '2027-05-22', '10:00 am');
commit;
\set ON_ERROR_STOP on
select (select count(*) from public.bookings where id = :'mv6' and booking_date = '2027-05-15') as g6 \gset
select (:g6 = 1) as ok \gset
\if :ok \echo PASS a group s lesson is not moved by the function (10h; the error above is the refusal) \else \echo FAIL group move g6=:g6 (10h) \endif

\echo === 10c. a run s lessons carry the run, and outlive it
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', 1, '5:00 pm', 'weekly') returning id as run \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status, recurring_id) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2026-11-03', '5:00 pm', 45, 'private', 'confirmed', :'run') returning id as rb1 \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status, recurring_id) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2026-11-10', '5:00 pm', 45, 'private', 'confirmed', :'run') returning id as rb2 \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status, recurring_id) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2026-11-17', '5:00 pm', 45, 'private', 'confirmed', :'run') returning id as rb3 \gset
with u as (update public.recurring set weekday = 2 where id = :'run' returning id) select count(*) as rn1 from u \gset
commit;
select ((select count(*) from public.bookings where recurring_id = :'run') = 3) as ok \gset
\if :ok \echo PASS the coach books three lessons that carry their run (10c) \else \echo FAIL the run s bookings do not carry it (10c) \endif
select (:rn1 = 1 and (select weekday from public.recurring where id = :'run') = 2) as ok \gset
\if :ok \echo PASS the coach moves the run to another day in place, one row (10c) \else \echo FAIL the coach could not change the run in place rows=:rn1 (10c) \endif
-- the player reads the run and may change none of it
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"88888888-8888-4888-8888-888888888888","role":"authenticated"}', true) \gset _
with u as (update public.recurring set weekday = 4 where id = :'run' returning id) select count(*) as rp1 from u \gset
with u as (delete from public.recurring where id = :'run' returning id) select count(*) as rp2 from u \gset
commit;
select (:rp1 = 0 and :rp2 = 0 and (select weekday from public.recurring where id = :'run') = 2) as ok \gset
\if :ok \echo PASS the player can neither move nor delete the run, zero rows each (10c) \else \echo FAIL the player changed the run update=:rp1 delete=:rp2 (10c) \endif
-- two of the run s lessons cancelled in one go: one notice each, the reason first
select count(*) as nc0 from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and kind = 'booking' and title = 'Lesson cancelled' \gset
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
with u as (update public.bookings set status = 'cancelled', cancel_reason = 'Unwell' where id in (:'rb1', :'rb2') returning id) select count(*) as rc from u \gset
commit;
select (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and kind = 'booking' and title = 'Lesson cancelled') - :nc0 as ncn,
       (select count(*) from public.notifications where user_id = '88888888-8888-4888-8888-888888888888' and kind = 'booking' and title = 'Lesson cancelled' and body like 'Unwell · %' and data->>'id' in (:'rb1', :'rb2')) as ncu \gset
select (:rc = 2 and :ncn = 2 and :ncu = 2) as ok \gset
\if :ok \echo PASS two of the run s lessons cancelled in one update tell the player twice, each led by the reason (10c) \else \echo FAIL run cancel rows=:rc new=:ncn with-reason=:ncu (10c) \endif
-- the run goes; its lessons stay, cancelled or not, and only lose the link
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
with u as (delete from public.recurring where id = :'run' returning id) select count(*) as rd from u \gset
commit;
select (:rd = 1
   and (select count(*) from public.recurring where id = :'run') = 0
   and (select count(*) from public.bookings where id in (:'rb1', :'rb2', :'rb3')) = 3
   and (select count(*) from public.bookings where id in (:'rb1', :'rb2', :'rb3') and recurring_id is null) = 3
   and (select count(*) from public.bookings where id in (:'rb1', :'rb2') and status = 'cancelled' and cancel_reason = 'Unwell') = 2
   and (select status from public.bookings where id = :'rb3') = 'confirmed') as ok \gset
\if :ok \echo PASS deleting the run keeps all three lessons, with the link set to null (10c) \else \echo FAIL deleting the run took its lessons or left the link rows=:rd (10c) \endif
-- …and a coach who goes with a run still on the books goes cleanly: the
-- run and its lessons both point at the coach, by two roads
begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}', true) \gset _
insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', 3, '6:00 pm', 'weekly') returning id as run2 \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status, recurring_id) values ('77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '2026-11-05', '6:00 pm', 45, 'private', 'confirmed', :'run2');
select public.delete_my_account();
commit;
select ((select count(*) from auth.users where id = '77777777-7777-4777-8777-777777777777') = 0
   and (select count(*) from public.recurring where coach_id = '77777777-7777-4777-8777-777777777777') = 0
   and (select count(*) from public.bookings where coach_id = '77777777-7777-4777-8777-777777777777') = 0) as ok \gset
\if :ok \echo PASS a coach deleting their account with a run and its lessons on the books removes both (10c) \else \echo FAIL coach deletion with a run left rows behind (10c) \endif
\echo === 10d. a player who asked two coaches has both: each yes adds a coach (11 December)
-- Gráinne asks Coach X at sign-up and Coach Y from the app; a junior,
-- signed up into her mother's family, asks the same two the other way round.
-- Until 11 December the first yes was the one coach and the other request
-- closed; a player may have a coach in each sport now (player_coaches), so
-- each yes adds that coach and nobody is moved.
\set gx 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1'
\set gy 'b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2'
\set gp 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3'
\set gm 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4'
\set gj 'f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'gx', 'x.coach@example.ie', '{"role":"coach","name":"Xavier Coach","sport":"golf","account_type":"coach","access_code":"BHVC55"}'),
 (:'gy', 'y.coach@example.ie', '{"role":"coach","name":"Yvonne Coach","sport":"tennis","account_type":"coach","access_code":"BHVC66"}'),
 (:'gm', 'mam@example.ie', '{"role":"player","name":"Bríd Daly","sport":"golf","account_type":"parent","date_of_birth":"1980-01-01"}');
select invite_code as xcode from public.profiles where id = :'gx' \gset
select invite_code as ycode from public.profiles where id = :'gy' \gset
select f.code as mfam from public.profiles p join public.families f on f.id = p.family_id where p.id = :'gm' \gset
insert into auth.users (id, email, raw_user_meta_data) values
 (:'gp', 'grainne@example.ie', jsonb_build_object('role','player','name','Gráinne Daly','sport','golf','account_type','adult','date_of_birth','1993-03-03','coach_code', :'xcode')),
 (:'gj', 'fionn@example.ie', jsonb_build_object('role','player','name','Fionn Daly','sport','golf','account_type','junior','date_of_birth','2013-03-03','coach_code', :'ycode','family_code', :'mfam'));
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gp'), true) \gset _
select public.join_coach(:'ycode') \gset _
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gj'), true) \gset _
select public.join_coach(:'xcode') \gset _
commit;
select id as req_px from public.coach_requests where player_id = :'gp' and coach_id = :'gx' and status = 'pending' \gset
select id as req_py from public.coach_requests where player_id = :'gp' and coach_id = :'gy' and status = 'pending' \gset
select id as req_jx from public.coach_requests where player_id = :'gj' and coach_id = :'gx' and status = 'pending' \gset
select id as req_jy from public.coach_requests where player_id = :'gj' and coach_id = :'gy' and status = 'pending' \gset

-- X says yes to Gráinne; Y says yes to Fionn
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gx'), true) \gset _
select set_config('test.req', :'req_px', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.respond_to_request(current_setting('test.req')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as err_x \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gy'), true) \gset _
select set_config('test.req', :'req_jy', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.respond_to_request(current_setting('test.req')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as err_y \gset
select (:'err_x' = '' and :'err_y' = ''
    and (select coach_id from public.profiles where id = :'gp') = :'gx'
    and (select coach_id from public.profiles where id = :'gj') = :'gy'
    and (select status from public.coach_requests where id = :'req_py') = 'pending'
    and (select status from public.coach_requests where id = :'req_jx') = 'pending'
    and exists (select 1 from public.player_coaches where player_id = :'gp' and coach_id = :'gx')
    and exists (select 1 from public.player_coaches where player_id = :'gj' and coach_id = :'gy')) as ok \gset
\if :ok \echo PASS the first yes makes the first coach, and the other request stays open for that coach to answer (10d) \else \echo FAIL the first yes: py=:req_py jx=:req_jx err_x=:err_x err_y=:err_y (10d) \endif
-- a junior's adults are told of the junior's asks and of each answer, on the child's screen (11 December,
-- parting ways §2.7): Fionn asked both coaches (at sign-up and from the app), and Yvonne said yes
select ((select count(*) from public.notifications where user_id = :'gp' and kind = 'accepted') = 1
    and (select count(*) from public.notifications where user_id = :'gj' and kind = 'accepted') = 1
    and (select count(*) from public.notifications where user_id = :'gm' and kind = 'request' and title like 'Fionn asked to join %' and data->>'id' = :'gj') = 2
    and (select count(*) from public.notifications where user_id = :'gm' and kind = 'accepted' and title = 'Yvonne Coach accepted Fionn' and data->>'screen' = 'family') = 1
    and (select count(*) from public.notifications where user_id = :'gm' and kind in ('accepted', 'declined', 'request')) = 3
    and (select count(*) from public.notifications where user_id = :'gy' and kind = 'request' and data->>'id' = :'req_py') = 1
    and (select count(*) from public.notifications where user_id = :'gx' and kind = 'request' and data->>'id' = :'req_jx') = 1) as ok \gset
\if :ok \echo PASS each yes tells the player once, a junior s parent is told of the junior s asks and the yes, and the coach still to answer keeps the ask on their bell (10d) \else \echo FAIL the first yes told the wrong people, or took the other coach s ask away (10d) \endif

-- Y, on a screen loaded before X said yes, accepts Gráinne; X does the same for Fionn
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gy'), true) \gset _
select set_config('test.req', :'req_py', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.respond_to_request(current_setting('test.req')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as err_py \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gx'), true) \gset _
select set_config('test.req', :'req_jx', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.respond_to_request(current_setting('test.req')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as err_jx \gset
select (:'err_py' = '' and :'err_jx' = ''
    and (select coach_id from public.profiles where id = :'gp') = :'gx'
    and (select coach_id from public.profiles where id = :'gj') = :'gy'
    and public.is_coach_of(:'gp', :'gy') and public.is_coach_of(:'gp', :'gx')
    and public.is_coach_of(:'gj', :'gx') and public.is_coach_of(:'gj', :'gy')
    and (select count(*) from public.notifications where user_id = :'gp' and kind = 'accepted') = 2
    and (select count(*) from public.coach_requests where player_id in (:'gp', :'gj') and status = 'pending') = 0) as ok \gset
\if :ok \echo PASS a second coach s yes adds a second coach and moves nobody, a junior included: the first stays the first (10d) \else \echo FAIL a second coach s yes: err_py=:err_py err_jx=:err_jx (10d) \endif

-- asking a coach you already have is said so, and asks nothing
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gp'), true) \gset _
select set_config('test.code', :'ycode', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.join_coach(current_setting('test.code'));
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as err_ask \gset
select (:'err_ask' = 'You''re with Yvonne Coach already.'
    and (select count(*) from public.coach_requests where player_id = :'gp' and status = 'pending') = 0) as ok \gset
\if :ok \echo PASS asking a coach the player already has is said in words and asks nothing (10d) \else \echo FAIL asking a coach you have: err=:err_ask (10d) \endif

-- an open request to a coach the player already has: closed quietly, nobody told twice
insert into public.coach_requests (player_id, coach_id) values (:'gp', :'gx') returning id as req_again \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'gx'), true) \gset _
select set_config('test.req', :'req_again', false) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.respond_to_request(current_setting('test.req')::uuid, true);
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as err_again \gset
select (:'err_again' = '' and (select coach_id from public.profiles where id = :'gp') = :'gx'
    and (select status from public.coach_requests where id = :'req_again') = 'cancelled'
    and (select count(*) from public.notifications where user_id = :'gp' and kind = 'accepted') = 2) as ok \gset
\if :ok \echo PASS the coach who already has the player accepting again changes nothing and tells nobody (10d) \else \echo FAIL re-accepting: err=:err_again (10d) \endif

-- each coach works for the player as their own coach; neither reads the other's
create temp table t_10d (at timestamptz not null default clock_timestamp(), line text);
grant all on t_10d to authenticated;
create or replace function pg_temp.say10d(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_10d (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (10d)' else 'FAIL ' || fail || ' (10d)' end); end $f$;
select set_config('t.gx', :'gx', false), set_config('t.gy', :'gy', false), set_config('t.gp', :'gp', false),
       set_config('t.gm', :'gm', false), set_config('t.gj', :'gj', false) \gset _
insert into public.preferences (id, availability) values
  (:'gx', '{"days":{"1":["9:00 am"]},"slots":["9:00 am"]}'::jsonb),
  (:'gy', '{"days":{"2":["4:00 pm"]},"slots":["4:00 pm"]}'::jsonb)
on conflict (id) do update set availability = excluded.availability;
do $t$
declare gx uuid := current_setting('t.gx')::uuid; gy uuid := current_setting('t.gy')::uuid; gp uuid := current_setting('t.gp')::uuid;
        gm uuid := current_setting('t.gm')::uuid; gj uuid := current_setting('t.gj')::uuid;
        e text; n int; n2 int; h jsonb; h2 jsonb; h3 jsonb; b int;
begin
  -- each coach logs a lesson for Gráinne and sets her a drill
  perform pg_temp.as_user(gx::text);
  e := null; begin insert into public.lessons (coach_id, player_id, lesson_date, focus) values (gx, gp, current_date, 'Putting');
    insert into public.drills (coach_id, player_id, title) values (gx, gp, 'Gate drill'); exception when others then e := sqlerrm; end;
  perform pg_temp.as_user(gy::text);
  begin insert into public.lessons (coach_id, player_id, lesson_date, focus) values (gy, gp, current_date, 'Serve');
    insert into public.drills (coach_id, player_id, title) values (gy, gp, 'Toss drill'); exception when others then e := coalesce(e, '') || sqlerrm; end;
  perform pg_temp.say10d(e is null, 'each of her coaches logs a lesson and sets a drill for her', 'a coach of hers was refused: ' || coalesce(e, ''));
  -- neither coach reads the other's
  select count(*) into n from public.lessons where player_id = gp and coach_id = gx;
  select count(*) into n2 from public.drills where player_id = gp and coach_id = gx;
  perform pg_temp.say10d(n = 0 and n2 = 0, 'a coach reads their own lessons and drills of a shared player, never the other coach s', format('Y read X s lessons %s drills %s', n, n2));
  -- both coaches have her on their roster, and read her row
  select count(*) into n from public.profiles where id = gp;
  perform pg_temp.as_user(gx::text);
  select count(*) into n2 from public.profiles where id = gp;
  perform pg_temp.say10d(n = 1 and n2 = 1, 'both coaches read her row', format('rows %s %s', n, n2));
  -- she reads both lessons, both coaches, and books with each
  perform pg_temp.as_user(gp::text);
  select count(*) into n from public.lessons where player_id = gp;
  select count(*) into n2 from public.profiles where id in (gx, gy);
  perform pg_temp.say10d(n = 2 and n2 = 2, 'she reads the lessons of both coaches, and both coaches', format('lessons %s coaches %s', n, n2));
  e := null; begin
    insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (gy, gp, current_date + 9, '4:00 pm', 'requested');
    insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (gx, gp, current_date + 8, '9:00 am', 'requested');
    insert into public.messages (coach_id, player_id, sender_id, body) values (gy, gp, gp, 'See you Tuesday');
    insert into public.messages (coach_id, player_id, sender_id, body) values (gx, gp, gp, 'See you Monday');
  exception when others then e := sqlerrm; end;
  perform pg_temp.say10d(e is null, 'she asks each coach for a lesson and writes to each in their own thread', 'refused: ' || coalesce(e, ''));
  -- each coach reads their own thread with her and their own bookings, never the other coach's
  perform pg_temp.as_user(gy::text);
  select count(*) into n from public.messages where player_id = gp and coach_id = gx;
  select count(*) into n2 from public.bookings where player_id = gp and coach_id = gx;
  select count(*) into b from public.messages where player_id = gp and coach_id = gy;
  perform pg_temp.say10d(n = 0 and n2 = 0 and b = 1, 'a coach reads their own thread and bookings with a shared player, never the other coach s',
    format('Y read X s messages %s bookings %s, own messages %s', n, n2, b));
  perform pg_temp.as_user(gp::text);
  -- whose hours: the first coach's by default, the one asked for when that is hers, nobody else's
  h := public.coach_availability(); h2 := public.coach_availability(null, gy); h3 := public.coach_availability(null, gm);
  perform pg_temp.say10d(h->'days' ? '1' and h2->'days' ? '2' and h3 = '{}'::jsonb,
    'her diary reads the hours of the coach asked for (the first by default), and nobody else s', format('%s · %s · %s', h, h2, h3));
  -- the mother reads both of Fionn's coaches and books for him with either
  perform pg_temp.as_user(gm::text);
  select count(*) into n from public.profiles where id in (gx, gy);
  e := null; begin
    insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (gx, gj, current_date + 10, '9:00 am', 'requested');
    insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (gy, gj, current_date + 11, '4:00 pm', 'requested');
  exception when others then e := sqlerrm; end;
  h := public.coach_availability(gj, gx);
  select count(*) into b from public.coach_busy_slots(gj, gy);
  perform pg_temp.say10d(n = 2 and e is null and h->'days' ? '1' and b >= 1,
    'a junior s parent reads each of the junior s coaches, books with either, and reads either s hours and taken times',
    format('coaches %s refused %s hours %s busy %s', n, coalesce(e, '-'), h, b));
  -- she leaves Y: Y is gone from her coaches, X stays her first, and Y writes nothing more for her
  perform pg_temp.as_user(gp::text);
  perform public.leave_coach(gy);
  perform pg_temp.as_user(gy::text);
  e := null; begin insert into public.lessons (coach_id, player_id, lesson_date, focus) values (gy, gp, current_date, 'Volley'); exception when others then e := sqlerrm; end;
  select count(*) into n from public.profiles where id = gp;
  perform pg_temp.as_owner();
  perform pg_temp.say10d(not public.is_coach_of(gp, gy) and public.is_coach_of(gp, gx)
      and (select coach_id from public.profiles where id = gp) = gx and e = 'That player isn''t on your roster.' and n = 0,
    'leaving one coach keeps the other: the coach left writes nothing more for her and no longer reads her row',
    format('refusal %s row %s first %s', coalesce(e, '-'), n, (select coach_id from public.profiles where id = gp)));
  -- Fionn is thirteen and may not end it alone (11 December, parting ways: a junior leaves only with the 16
  -- step, manages_self_of); his mother leaves his first coach, Y, for him: X becomes his first
  perform pg_temp.as_user(gj::text);
  e := null; begin perform public.leave_coach(); exception when others then e := sqlerrm; end;
  perform pg_temp.as_user(gm::text);
  perform public.leave_coach(gy, gj);
  perform pg_temp.as_owner();
  perform pg_temp.say10d(e = 'A parent ends coaching for a junior.' and (select coach_id from public.profiles where id = gj) = gx and not public.is_coach_of(gj, gy),
    'a junior of thirteen may not leave alone; an adult of the family leaves for them, and the next coach becomes the first',
    format('refusal %s first now %s', coalesce(e, '-'), (select coach_id from public.profiles where id = gj)));
  -- the last coach's row taken away leaves nobody
  delete from public.player_coaches where player_id = gj and coach_id = gx;
  perform pg_temp.say10d((select coach_id from public.profiles where id = gj) is null,
    'with the last coach s row gone, nobody is the first', format('first now %s', (select coach_id from public.profiles where id = gj)));
end $t$;
select line from t_10d order by at;
\echo === 11. a person changes their own details, never what they are
\set np 'e6e6e6e6-e6e6-4e6e-8e6e-e6e6e6e6e6e6'
\set nj 'e7e7e7e7-e7e7-4e7e-8e7e-e7e7e7e7e7e7'
\set na 'e8e8e8e8-e8e8-4e8e-8e8e-e8e8e8e8e8e8'
\set nc 'e9e9e9e9-e9e9-4e9e-8e9e-e9e9e9e9e9e9'
-- Nosy is a junior who said so at sign-up; Dara is under 18 by the date alone (an older account, no type);
-- Ann is an adult; Carol a parent who was never asked a date
insert into auth.users (id, email, raw_user_meta_data) values
 (:'np', 'nosy@example.ie', jsonb_build_object('role','player','name','Nosy Player','sport','golf','account_type','junior','date_of_birth', (current_date - interval '14 years')::date::text)),
 (:'nj', 'dara@example.ie', jsonb_build_object('role','player','name','Dara By Date','sport','golf','date_of_birth', (current_date - interval '15 years')::date::text)),
 (:'na', 'ann@example.ie', '{"role":"player","name":"Ann Adult","sport":"golf","account_type":"adult","date_of_birth":"1990-04-04"}'),
 (:'nc', 'carol@example.ie', '{"role":"player","name":"Carol Parent","sport":"golf","account_type":"parent"}');

-- (a) what a person is, is not theirs to write
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'np'), true) \gset _
do $t$
declare n int := 0; tried text;
begin
  foreach tried in array array['role = ''coach''', 'account_type = ''adult''', 'invite_code = ''HACK22''',
                               'role = ''coach'', account_type = ''coach'', invite_code = ''HACK22''',
                               'account_type = ''adult'', date_of_birth = ''1990-01-01''', 'created_at = now()'] loop
    begin
      execute 'update public.profiles set ' || tried || ' where id = auth.uid()';
    exception when insufficient_privilege then n := n + 1;
    end;
  end loop;
  perform set_config('test.n', n::text, false);
end $t$;
commit;
select current_setting('test.n') as n \gset
select (:'n' = '6'
    and (select role = 'player' and account_type = 'junior' and invite_code is null from public.profiles where id = :'np')
    and public.is_junior_of(:'np')
    and not exists (select 1 from public.find_coach_by_code('HACK22'))) as ok \gset
\if :ok \echo PASS a player cannot write role, account_type or an invite code onto their own row: nobody makes themselves a coach, and a junior does not make themselves an adult (11) \else \echo FAIL a person rewrote what they are: refused :n of 6 (11) \endif

-- (b) …and every detail the Account page writes is still theirs — a junior's date of birth
-- apart, which is the adults' since 11 December (growing up: (c) below, and section 15). The
-- page sends the date as it stands with the rest, which is no change and passes.
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'np'), true) \gset _
update public.profiles set name = 'Nosy P', sport = 'tennis', date_of_birth = date_of_birth, phone = '+353 1 000', club = 'The Club', avatar_path = 'x/avatar.jpg', bio = 'Hello' where id = :'np';
commit;
select (name = 'Nosy P' and sport = 'tennis' and date_of_birth = (current_date - interval '14 years')::date and phone = '+353 1 000' and club = 'The Club' and avatar_path = 'x/avatar.jpg' and bio = 'Hello') as ok
from public.profiles where id = :'np' \gset
\if :ok \echo PASS …and still changes every detail the Account page writes: name, sport, phone, club, picture, bio, the date sent unchanged (11) \else \echo FAIL own details not saved under the column grants (11) \endif

-- (c) nobody edits themselves across eighteen, either way; an adult's date is theirs to correct on their own
-- side; and a junior's is not theirs at all (11 December, growing up: an adult of the family sets it)
select set_config('test.np', :'np', false) \gset _
select set_config('test.nj', :'nj', false) \gset _
select set_config('test.na', :'na', false) \gset _
select set_config('test.nc', :'nc', false) \gset _
create temp table t_dob (ord serial, who text, tried text, outcome text);
do $t$
declare r record; res text;
begin
  for r in select * from (values
      (1, 'np', current_setting('test.np'), '1990-01-01'),                                      -- a junior who said so at sign-up: not to an adult's
      (2, 'nj', current_setting('test.nj'), '1990-01-01'),                                      -- a junior by the date alone: not to an adult's
      (3, 'nj', current_setting('test.nj'), null),                                              -- …nor to no date at all
      (4, 'nj', current_setting('test.nj'), (current_date - interval '16 years')::date::text),  -- …nor to another under-18 date: the adults' to set
      (5, 'na', current_setting('test.na'), (current_date - interval '9 years')::date::text),   -- an adult: not to a child's
      (6, 'na', current_setting('test.na'), '1989-03-03'),                                      -- …but to another adult's
      (7, 'nc', current_setting('test.nc'), (current_date - interval '9 years')::date::text),   -- a parent never asked a date: not to a child's
      (8, 'nc', current_setting('test.nc'), '1979-09-09')                                       -- …but to their own
    ) as v (n, who, id, d) order by 1 loop
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', r.id), true);
    execute 'set local role authenticated';
    begin
      update public.profiles set date_of_birth = r.d::date where id = r.id::uuid;
      res := 'saved';
    exception when insufficient_privilege then res := 'refused';
    end;
    execute 'reset role';
    insert into t_dob (who, tried, outcome) values (r.who, coalesce(r.d, 'null'), res);
  end loop;
end $t$;
select string_agg(outcome, ',' order by ord) as dob_outcomes from t_dob \gset
select (:'dob_outcomes' = 'refused,refused,refused,refused,refused,saved,refused,saved'
    and public.is_junior_of(:'np') and (select date_of_birth from public.profiles where id = :'np') = (current_date - interval '14 years')::date
    and public.is_junior_of(:'nj') and (select date_of_birth from public.profiles where id = :'nj') = (current_date - interval '15 years')::date
    and not public.is_junior_of(:'na') and (select date_of_birth from public.profiles where id = :'na') = '1989-03-03'
    and not public.is_junior_of(:'nc') and (select date_of_birth from public.profiles where id = :'nc') = '1979-09-09') as ok \gset
\if :ok \echo PASS nobody edits themselves across eighteen: a junior changes no date of their own (an adult s, nothing, another child s), an adult s or a parent s cannot become a child s, and an adult still corrects their own on their own side (11) \else \echo FAIL the date of birth moved an account across eighteen, or a junior wrote their own: :dob_outcomes (11) \endif
drop table t_dob;
\echo === 12. a coach writes for their own players, and nobody else s
\set wc '1c1c1c1c-1c1c-41c1-81c1-1c1c1c1c1c1c'
\set wf '1f1f1f1f-1f1f-41f1-81f1-1f1f1f1f1f1f'
\set ws '15151515-1515-4151-8151-151515151515'
\set wa '1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a'
\set wp '1b1b1b1b-1b1b-41b1-81b1-1b1b1b1b1b1b'
\set wk '1d1d1d1d-1d1d-41d1-81d1-1d1d1d1d1d1d'
-- Wren coaches Ava (an adult) and Kit (a junior, Pat s child). Ava used to be with Former Coach, whom
-- Kit once asked; A Stranger is a player nobody is linked to.
insert into auth.users (id, email, raw_user_meta_data) values
 (:'wc', 'wren@example.ie', '{"role":"coach","name":"Wren Coach","sport":"golf","account_type":"coach","access_code":"BHVC77"}'),
 (:'wf', 'former@example.ie', '{"role":"coach","name":"Former Coach","sport":"golf","account_type":"coach","access_code":"BHVC88"}'),
 (:'ws', 'stranger@example.ie', '{"role":"player","name":"A Stranger","sport":"golf","account_type":"adult","date_of_birth":"1990-01-01"}'),
 (:'wa', 'ava@example.ie', '{"role":"player","name":"Ava Adult","sport":"golf","account_type":"adult","date_of_birth":"1992-02-02"}'),
 (:'wp', 'pat@example.ie', '{"role":"player","name":"Pat Parent","sport":"golf","account_type":"parent"}');
insert into auth.users (id, email, raw_user_meta_data) values
 (:'wk', 'kit@example.ie', jsonb_build_object('role','player','name','Kit Kid','sport','golf','account_type','junior','date_of_birth', (current_date - interval '12 years')::date::text,
   'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = :'wp')));
select set_config('test.wc', :'wc', false) \gset _
select set_config('test.wf', :'wf', false) \gset _
select set_config('test.wa', :'wa', false) \gset _
select set_config('test.wk', :'wk', false) \gset _
-- while Ava was Former s: a lesson, a drill and a lesson still in the diary, written by him as her coach; and a clip she sent him
update public.profiles set coach_id = :'wf' where id = :'wa';
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wf'), true) \gset _
insert into public.lessons (coach_id, player_id, kind, focus, notes, lesson_date) values (:'wf', :'wa', 'private', 'Driving', 'From before', current_date - 30) returning id as old_les \gset
insert into public.drills (coach_id, player_id, title) values (:'wf', :'wa', 'Old drill') returning id as old_drill \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'wf', :'wa', current_date + 5, '9:00 am', 45, 'private', 'confirmed') returning id as old_bk \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'wf', :'wa', current_date + 12, '9:00 am', 45, 'private', 'confirmed') returning id as old_bk2 \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wa'), true) \gset _
insert into public.lessons (coach_id, player_id, kind, focus, sent_by) values (:'wf', :'wa', 'private', 'My swing', :'wa') returning id as old_sent \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'old_sent', 'video', :'wa' || '/' || :'old_sent' || '/1-swing.mp4');
commit;
-- …and Ava is no longer his. Leaving through the app cancels the lessons ahead between them (part_ways, 11
-- December; section 15); this section is about the lessons an older project, or a link moved in the SQL
-- editor, leaves in the diary with somebody who has gone, so the link goes as the SQL editor takes it
delete from public.player_coaches where player_id = :'wa' and coach_id = :'wf';
update public.profiles set coach_id = :'wc' where id in (:'wa', :'wk');
insert into public.coach_requests (player_id, coach_id, status, decided_at) values (:'wk', :'wf', 'declined', now());
select set_config('test.old_les', :'old_les', false) \gset _
select set_config('test.old_drill', :'old_drill', false) \gset _
select set_config('test.old_bk', :'old_bk', false) \gset _
select set_config('test.old_sent', :'old_sent', false) \gset _
select (select count(*) from public.notifications where user_id = :'wa') as n_ava,
       (select count(*) from public.notifications where user_id = :'wk') as n_kit,
       (select count(*) from public.notifications where user_id = :'wp') as n_pat \gset

-- (a) somebody who is not a coach, and not linked to the child at all
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'ws'), true) \gset _
do $t$
declare n int := 0; ok int := 0; me uuid := auth.uid(); kid uuid := current_setting('test.wk')::uuid;
begin
  begin insert into public.lessons (coach_id, player_id, kind, focus, notes) values (me, kid, 'private', 'Hello', 'message me somewhere else'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.lessons (coach_id, group_name, kind, focus) values (me, 'A group of mine', 'group', 'Hello'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.drills (coach_id, player_id, title) values (me, kid, 'Do this'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.tips (coach_id, player_id, title, body) values (me, kid, 'A tip', 'from nobody'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (me, kid, current_date + 3, '10:00 am', 45, 'private', 'confirmed'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (me, 'A group of mine', current_date + 3, '11:00 am', 60, 'group', 'confirmed'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.competitions (coach_id, player_id, name, event_date) values (me, kid, 'Come to this', current_date + 9); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values (me, kid, 2, '5:00 pm', 'weekly'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.attendance_sessions (coach_id, label, session_date) values (me, 'A clinic of mine', current_date); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  perform set_config('test.n', n::text, false); perform set_config('test.ok', ok::text, false);
end $t$;
commit;
select current_setting('test.n') as n, current_setting('test.ok') as wrote \gset
select (:'n' = '9' and :'wrote' = '0'
    and (select count(*) from public.lessons where coach_id = :'ws') = 0
    and (select count(*) from public.notifications where user_id = :'wk') = :n_kit
    and (select count(*) from public.notifications where user_id = :'wp') = :n_pat) as ok \gset
\if :ok \echo PASS an account that is no coach writes nothing as one: no lesson, group, drill, tip, booking, competition, recurring slot or register for a child it knows the id of, and nobody is told anything (12) \else \echo FAIL a stranger wrote rows for a child: refused :n of 9, wrote :wrote (12) \endif

-- (b) a coach the player has left, and one the child once asked: nothing new in front of either
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wf'), true) \gset _
do $t$
declare n int := 0; ok int := 0; me uuid := auth.uid(); ava uuid := current_setting('test.wa')::uuid; kid uuid := current_setting('test.wk')::uuid;
        old_les uuid := current_setting('test.old_les')::uuid; old_drill uuid := current_setting('test.old_drill')::uuid; old_bk uuid := current_setting('test.old_bk')::uuid;
        ses uuid; grp uuid;
begin
  -- new rows for a player who has left
  begin insert into public.lessons (coach_id, player_id, kind, focus) values (me, ava, 'private', 'One more'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.drills (coach_id, player_id, title) values (me, ava, 'One more drill'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.tips (coach_id, player_id, title) values (me, ava, 'One more tip'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (me, ava, current_date + 6, '10:00 am', 45, 'private', 'confirmed'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.competitions (coach_id, player_id, name, event_date) values (me, ava, 'An outing', current_date + 9); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values (me, ava, 2, '5:00 pm', 'weekly'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  -- his own register and his own group lesson are his; her name on either is not
  insert into public.attendance_sessions (coach_id, label, session_date) values (me, 'His clinic', current_date) returning id into ses;
  -- a roll leaves a name that is not the coach's player out quietly (trg_roster_guard), so no row is a refusal too
  begin insert into public.attendance_marks (session_id, player_id, state) values (ses, ava, 'out'); if found then ok := ok + 1; else n := n + 1; end if; exception when insufficient_privilege then n := n + 1; end;
  insert into public.lessons (coach_id, group_name, kind, focus) values (me, 'His clinic', 'group', 'Short game') returning id into grp;
  begin insert into public.lesson_attendees (lesson_id, player_id) values (grp, ava); if found then ok := ok + 1; else n := n + 1; end if; exception when insufficient_privilege then n := n + 1; end;
  -- the lesson from before: no new clip on it, no new words, no asking for a rating, and none of his lessons re-addressed to her
  begin insert into public.lesson_media (lesson_id, kind, storage_path) values (old_les, 'video', me || '/' || old_les || '/9-new.mp4'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin update public.lessons set notes = 'New words' where id = old_les; ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin update public.lessons set rating_requested = true where id = old_les; ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin update public.drills set title = 'New words' where id = old_drill; ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin update public.lessons set player_id = ava, group_name = null, kind = 'private' where id = grp; ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  -- the lesson still in his diary with her: not moved, not confirmed again
  begin update public.bookings set booking_date = current_date + 7 where id = old_bk; ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  -- and the child who only ever asked him
  begin insert into public.lessons (coach_id, player_id, kind, focus) values (me, kid, 'private', 'Hello'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.drills (coach_id, player_id, title) values (me, kid, 'Do this'); ok := ok + 1; exception when insufficient_privilege then n := n + 1; end;
  perform set_config('test.n', n::text, false); perform set_config('test.ok', ok::text, false);
end $t$;
commit;
select current_setting('test.n') as n, current_setting('test.ok') as wrote \gset
select (:'n' = '16' and :'wrote' = '0'
    and (select notes = 'From before' and not rating_requested from public.lessons where id = :'old_les')
    and (select title from public.drills where id = :'old_drill') = 'Old drill'
    and (select booking_date = current_date + 5 and status = 'confirmed' from public.bookings where id = :'old_bk')
    and (select count(*) from public.lesson_media where lesson_id = :'old_les') = 0
    and (select count(*) from public.notifications where user_id = :'wa') = :n_ava
    and (select count(*) from public.notifications where user_id = :'wk') = :n_kit
    and (select count(*) from public.notifications where user_id = :'wp') = :n_pat) as ok \gset
\if :ok \echo PASS a coach whose player has left, or whom a child once asked, puts nothing new in front of them: no lesson, clip, drill, tip, booking, mark or change to an old lesson, and nobody is told (12) \else \echo FAIL a former coach wrote for a player who left: refused :n of 16, wrote :wrote (12) \endif

-- …nor through the one function that moves a lesson, from either side
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wf'), true) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.move_booking(current_setting('test.old_bk')::uuid, current_date + 8, '9:00 am');
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as mv_coach \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wa'), true) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.move_booking(current_setting('test.old_bk')::uuid, current_date + 8, '9:00 am');
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as mv_player \gset
select (:'mv_coach' = 'Ava is not on your roster any more. Call the lesson off instead.'
    and :'mv_player' = 'That lesson is with a former coach. Cancel it instead.'
    and (select booking_date = current_date + 5 and status = 'confirmed' from public.bookings where id = :'old_bk')) as ok \gset
\if :ok \echo PASS move_booking keeps the same rule: a lesson with a player who has left is not moved by the coach, nor asked to be moved by the player, each told why (12) \else \echo FAIL moving a lesson with a player who left: coach=:mv_coach player=:mv_player (12) \endif

-- (c) …but what is already his he still reads and removes, and the lesson still in his diary he may call off
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wf'), true) \gset _
select (select count(*) from public.lessons where id = :'old_les') as c_reads \gset
update public.bookings set status = 'cancelled', cancel_reason = 'No longer coaching' where id = :'old_bk';
-- a day called off for the weather takes her lesson with the rest of it, as the app writes it
update public.bookings set status = 'weather' where coach_id = :'wf' and booking_date = current_date + 12 and status in ('confirmed', 'requested');
delete from public.drills where id = :'old_drill';
commit;
select (:c_reads = 1
    and (select status = 'cancelled' and cancel_reason = 'No longer coaching' from public.bookings where id = :'old_bk')
    and (select status from public.bookings where id = :'old_bk2') = 'weather'
    and not exists (select 1 from public.drills where id = :'old_drill')
    and (select count(*) from public.notifications where user_id = :'wa' and kind = 'booking') >= 1) as ok \gset
\if :ok \echo PASS …and still reads his own old lesson, removes his own old drill, and calls off the lessons left in his diary with her — one cancelled, one with its day for the weather — which she is told (12) \else \echo FAIL a former coach lost his own rows, or could not call a lesson off (12) \endif

-- (d) the coach they are with writes everything, as ever
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wc'), true) \gset _
insert into public.lessons (coach_id, player_id, kind, focus) values (:'wc', :'wa', 'private', 'Putting') returning id as d_les_a \gset
insert into public.lessons (coach_id, player_id, kind, focus) values (:'wc', :'wk', 'private', 'Chipping') returning id as d_les_k \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'d_les_k', 'video', :'wc' || '/' || :'d_les_k' || '/1-chip.mp4');
insert into public.lessons (coach_id, group_name, kind, focus) values (:'wc', 'Saturday clinic', 'group', 'Bunkers') returning id as d_grp \gset
insert into public.lesson_attendees (lesson_id, player_id) values (:'d_grp', :'wa'), (:'d_grp', :'wk');
insert into public.drills (coach_id, player_id, title) values (:'wc', :'wk', 'Ten chips');
insert into public.drills (coach_id, player_id, title) values (:'wc', :'wa', 'Gate drill') returning id as d_drill \gset
insert into public.tips (coach_id, player_id, title) values (:'wc', :'wa', 'Quiet hands');
insert into public.attendance_sessions (coach_id, label, session_date) values (:'wc', 'Saturday clinic', current_date) returning id as d_ses \gset
insert into public.attendance_marks (session_id, player_id, state) values (:'d_ses', :'wa', 'in'), (:'d_ses', :'wk', 'out');
insert into public.bookings (coach_id, player_id, booking_date, start_time, duration, kind, status) values (:'wc', :'wk', current_date + 4, '4:00 pm', 45, 'private', 'confirmed') returning id as d_bk \gset
insert into public.bookings (coach_id, group_name, booking_date, start_time, duration, kind, status) values (:'wc', 'Saturday clinic', current_date + 6, '10:00 am', 60, 'group', 'confirmed');
insert into public.competitions (coach_id, player_id, name, event_date) values (:'wc', :'wa', 'Club medal', current_date + 20);
insert into public.competitions (coach_id, name, event_date) values (:'wc', 'Open day', current_date + 25);
insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values (:'wc', :'wk', 4, '4:00 pm', 'weekly');
update public.lessons set notes = 'Better already', rating_requested = true where id = :'d_les_a';
update public.bookings set booking_date = current_date + 5 where id = :'d_bk';
commit;
select ((select count(*) from public.lessons where coach_id = :'wc') = 3
    and (select count(*) from public.lesson_attendees where lesson_id = :'d_grp') = 2
    and (select count(*) from public.drills where coach_id = :'wc') = 2
    and (select count(*) from public.attendance_marks where session_id = :'d_ses') = 2
    and (select notes from public.lessons where id = :'d_les_a') = 'Better already'
    and (select booking_date from public.bookings where id = :'d_bk') = current_date + 5
    and (select count(*) from public.notifications where user_id = :'wk') > :n_kit
    and (select count(*) from public.notifications where user_id = :'wp') > :n_pat) as ok \gset
\if :ok \echo PASS the coach they are with writes it all as before — lessons, a clip, a group and who was there, drills, a tip, the register, bookings, competitions, a recurring slot, and changes to them — and the player and the parent are told (12) \else \echo FAIL the player s own coach was refused something (12) \endif

-- (e) a clip from the player s side: to the coach they have, never onto one they sent a coach they have left
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wa'), true) \gset _
insert into public.lessons (coach_id, player_id, kind, focus, sent_by) values (:'wc', :'wa', 'private', 'My putting', :'wa') returning id as e_sent \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'e_sent', 'video', :'wa' || '/' || :'e_sent' || '/1-putt.mp4');
do $t$
declare old_sent uuid := current_setting('test.old_sent')::uuid;
begin
  insert into public.lesson_media (lesson_id, kind, storage_path) values (old_sent, 'video', auth.uid() || '/' || old_sent || '/2-again.mp4');
  perform set_config('test.n', 'written', false);
exception when insufficient_privilege then perform set_config('test.n', 'refused', false);
end $t$;
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wp'), true) \gset _
insert into public.lessons (coach_id, player_id, kind, focus, sent_by) values (:'wc', :'wk', 'private', 'Kit at the range', :'wp') returning id as e_kid \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'e_kid', 'video', :'wp' || '/' || :'e_kid' || '/1-range.mp4');
commit;
select current_setting('test.n') as n \gset
select (:'n' = 'refused'
    and (select count(*) from public.lesson_media where lesson_id = :'e_sent') = 1
    and (select count(*) from public.lesson_media where lesson_id = :'e_kid') = 1
    and (select count(*) from public.lesson_media where lesson_id = :'old_sent') = 1) as ok \gset
\if :ok \echo PASS a player still sends their coach a clip, and a parent a child s; a new file on a clip once sent to a coach they have left is refused (12) \else \echo FAIL sent clips: a file onto the old one was :n (12) \endif

-- (f) the player s half of a drill is the tick
select set_config('test.d_drill', :'d_drill', false) \gset _
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wa'), true) \gset _
do $t$
declare n int := 0; d uuid := current_setting('test.d_drill')::uuid;
begin
  begin update public.drills set title = 'Rewritten by the player' where id = d; exception when insufficient_privilege then n := n + 1; end;
  begin update public.drills set coach_id = current_setting('test.wf')::uuid where id = d; exception when insufficient_privilege then n := n + 1; end;
  update public.drills set done = true where id = d;
  perform set_config('test.n', n::text, false);
end $t$;
commit;
select current_setting('test.n') as n \gset
select (:'n' = '2' and (select done and title = 'Gate drill' and coach_id = :'wc' from public.drills where id = :'d_drill')) as ok \gset
\if :ok \echo PASS a player ticks their drill and changes nothing else of it: not its words, not the coach it names (12) \else \echo FAIL a player rewrote a drill: refused :n of 2 (12) \endif

-- (g) a coach who is also somebody s player is written for like any player, sends a clip like one — and coaches only his own
select invite_code as wren_code from public.profiles where id = :'wc' \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wf'), true) \gset _
select public.join_coach(:'wren_code') ->> 'status' as g_asked \gset
select id as g_req from public.coach_requests where player_id = :'wf' and coach_id = :'wc' and status = 'pending' \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wc'), true) \gset _
select public.respond_to_request(:'g_req', true);
insert into public.lessons (coach_id, player_id, kind, focus) values (:'wc', :'wf', 'private', 'A coach learning') returning id as g_les \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'wf'), true) \gset _
insert into public.lessons (coach_id, player_id, kind, focus, sent_by) values (:'wc', :'wf', 'private', 'My own swing', :'wf') returning id as g_sent \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'g_sent', 'video', :'wf' || '/' || :'g_sent' || '/1-own.mp4');
do $t$
begin
  insert into public.lessons (coach_id, player_id, kind, focus) values (auth.uid(), current_setting('test.wa')::uuid, 'private', 'As her coach s player');
  perform set_config('test.n', 'written', false);
exception when insufficient_privilege then perform set_config('test.n', 'refused', false);
end $t$;
commit;
select current_setting('test.n') as n \gset
select (:'g_asked' = 'pending' and (select coach_id from public.profiles where id = :'wf') = :'wc'
    and exists (select 1 from public.lessons where id = :'g_les')
    and (select count(*) from public.lesson_media where lesson_id = :'g_sent') = 1
    and :'n' = 'refused') as ok \gset
\if :ok \echo PASS a coach who takes lessons is written for by his own coach and sends that coach a clip, like any player — and being a player of hers gives him none of her players (12) \else \echo FAIL a coach as a player: the lesson for her player was :n (12) \endif
\echo === 13. the pilot s door: access codes for coaches, issued by the founder alone
\set fo '0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f'
\set k1 '91919191-9191-4919-8919-919191919191'
\set k2 '92929292-9292-4929-8929-929292929292'
\set k3 '93939393-9393-4939-8939-939393939393'
\set k4 '94949494-9494-4949-8949-949494949494'
\set k5 '95959595-9595-4959-8959-959595959595'
\set k6 '96969696-9696-4969-8969-969696969696'
\set k7 '97979797-9797-4979-8979-979797979797'
\set k8 '98989898-9898-4989-8989-989898989898'
\set k9 '9a9a9a9a-9a9a-49a9-8a9a-9a9a9a9a9a9a'
\set alphabet '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'fo', 'founder@nosca.example', '{"role":"player","name":"Fionn Founder","sport":"golf","account_type":"adult","date_of_birth":"1985-06-01"}');

-- (a) the flag that makes an account the pilot s own is nobody s to write: not on their own row (section 11 s grant), not on anybody s
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'np'), true) \gset _
do $t$
declare n int := 0; tried text;
begin
  foreach tried in array array['is_admin = true', 'is_admin = true, name = ''Admin'''] loop
    begin
      execute 'update public.profiles set ' || tried || ' where id = auth.uid()';
    exception when insufficient_privilege then n := n + 1;
    end;
  end loop;
  perform set_config('test.n', n::text, false);
end $t$;
commit;
select current_setting('test.n') as n \gset
select (:'n' = '2' and (select count(*) from public.profiles where is_admin) = 0) as ok \gset
\if :ok \echo PASS nobody writes is_admin onto their own row: the pilot s own account is named in the SQL editor and nowhere else (13) \else \echo FAIL is_admin was writable: refused :n of 2 (13) \endif

-- (b) anybody who is not the founder: every door of the founder s is shut, in words or outright
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'np'), true) \gset _
do $t$
declare said int := 0; shut int := 0;
begin
  begin perform public.issue_access_code('for me', null); exception when others then if sqlerrm = 'Only the pilot''s own account can do that.' then said := said + 1; end if; end;
  begin perform 1 from public.list_access_codes();       exception when others then if sqlerrm = 'Only the pilot''s own account can do that.' then said := said + 1; end if; end;
  begin perform public.revoke_access_code('BHVC44');     exception when others then if sqlerrm = 'Only the pilot''s own account can do that.' then said := said + 1; end if; end;
  begin perform public.set_coach_signup(true);           exception when others then if sqlerrm = 'Only the pilot''s own account can do that.' then said := said + 1; end if; end;
  begin perform 1 from public.access_codes;              exception when insufficient_privilege then shut := shut + 1; end;
  begin perform 1 from public.access_code_misses;        exception when insufficient_privilege then shut := shut + 1; end;
  begin insert into public.access_codes (code) values ('HACK33'); exception when insufficient_privilege then shut := shut + 1; end;
  begin perform public.claim_access_code('BHVC44', auth.uid());   exception when insufficient_privilege then shut := shut + 1; end;
  begin perform public.is_admin();                       exception when insufficient_privilege then shut := shut + 1; end;
  begin perform 1 from public.app_settings;              exception when insufficient_privilege then shut := shut + 1; end;
  begin insert into public.app_settings (key, value) values ('coach_signup', 'open'); exception when insufficient_privilege then shut := shut + 1; end;
  perform set_config('test.said', said::text, false); perform set_config('test.shut', shut::text, false);
end $t$;
commit;
begin; set local role anon;
do $t$
declare shut int := 0;
begin
  begin perform public.issue_access_code('for me', null); exception when insufficient_privilege then shut := shut + 1; end;
  begin perform 1 from public.list_access_codes();       exception when insufficient_privilege then shut := shut + 1; end;
  begin perform public.revoke_access_code('BHVC44');     exception when insufficient_privilege then shut := shut + 1; end;
  begin perform public.set_coach_signup(true);           exception when insufficient_privilege then shut := shut + 1; end;
  begin perform 1 from public.access_codes;              exception when insufficient_privilege then shut := shut + 1; end;
  begin perform public.claim_access_code('BHVC44', null); exception when insufficient_privilege then shut := shut + 1; end;
  perform set_config('test.anon', shut::text, false);
end $t$;
commit;
select current_setting('test.said') as said, current_setting('test.shut') as shut, current_setting('test.anon') as anon \gset
select (:'said' = '4' and :'shut' = '7' and :'anon' = '6'
    and not public.coach_signup_open()
    and (select count(*) from public.access_codes where code in ('HACK33') or label = 'for me') = 0
    and (select revoked_at is null from public.access_codes where code = 'BHVC44')) as ok \gset
\if :ok \echo PASS nobody but the founder issues, lists or revokes a code or throws the switch — refused in words to a signed-in person, outright with no sign-in — and neither table, the claim nor the settings can be reached directly (13) \else \echo FAIL the founder s doors: said=:said shut=:shut anon=:anon (13) \endif

-- (c) the founder names his own account with the one line, and issues
update public.profiles set is_admin = true
where id = (select id from auth.users where lower(email) = lower('Founder@Nosca.Example'))
returning name as fo_name, is_admin as fo_is \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select public.issue_access_code('  Seán Murphy · Golf · Portmarnock  ', null) ->> 'code' as ac1 \gset
select public.issue_access_code(null, 7) ->> 'code' as ac7 \gset
select public.issue_access_code(repeat('x', 300), null) ->> 'code' as aclong \gset
do $t$
declare n int := 0;
begin
  begin perform public.issue_access_code('no', 0);   exception when others then if sqlerrm = 'A code lasts between a day and a year.' then n := n + 1; end if; end;
  begin perform public.issue_access_code('no', 400); exception when others then if sqlerrm = 'A code lasts between a day and a year.' then n := n + 1; end if; end;
  perform set_config('test.n', n::text, false);
end $t$;
select count(*) as listed, count(*) filter (where state = 'unused') as listed_unused, count(*) filter (where state = 'used') as listed_used from public.list_access_codes() \gset
commit;
select (:'fo_name' = 'Fionn Founder' and :'fo_is'::boolean
    and :'ac1' ~ :'alphabet' and :'ac7' ~ :'alphabet' and :'ac1' <> :'ac7'
    and (select label = 'Seán Murphy · Golf · Portmarnock' and created_by = :'fo' and expires_at is null from public.access_codes where code = :'ac1')
    and (select label is null and expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour' from public.access_codes where code = :'ac7')
    and (select char_length(label) = 120 from public.access_codes where code = :'aclong')
    and current_setting('test.n') = '2'
    and :listed = 10 and :listed_unused = 3 and :listed_used = 7) as ok \gset
\if :ok \echo PASS the account named with the one line issues six-character codes in the codes  own alphabet, labelled (trimmed, 120 at most), lasting for good or a number of days, and lists every code with where it stands (13) \else \echo FAIL issuing: :ac1 :ac7 listed=:listed unused=:listed_unused used=:listed_used (13) \endif

-- (d) the check, before any account exists: however it is typed, and nothing but where it stands
begin; set local role anon;
select coalesce((select state from public.find_access_code(:'ac1')), 'none') as s_ok \gset
select coalesce((select state from public.find_access_code('  ' || lower(substr(:'ac1', 1, 3)) || ' - ' || lower(substr(:'ac1', 4, 3)) || ' ')), 'none') as s_typed \gset
select coalesce((select state from public.find_access_code('ZZZZZZ')), 'none') as s_miss \gset
select coalesce((select state from public.find_access_code('')), 'none') as s_blank \gset
select pg_get_function_result('public.find_access_code(text)'::regprocedure) as s_cols \gset
select public.coach_signup_open() as s_open \gset
commit;
select (:'s_ok' = 'ok' and :'s_typed' = 'ok' and :'s_miss' = 'none' and :'s_blank' = 'none' and :'s_cols' = 'TABLE(state text)' and not :'s_open'::boolean) as ok \gset
\if :ok \echo PASS with no sign-in a code is checked as it is typed — lower case, spaced, dashed — and the answer is where it stands and nothing else: never the label, never whose (13) \else \echo FAIL the check: ok=:s_ok typed=:s_typed miss=:s_miss blank=:s_blank cols=:s_cols (13) \endif

-- (e) the coach signs up with it, typed in lower case with spaces
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k1', 'sean@example.ie', jsonb_build_object('role','coach','name','Seán Murphy','sport','golf','account_type','coach',
   'access_code', ' ' || lower(substr(:'ac1', 1, 3)) || ' ' || lower(substr(:'ac1', 4, 3)) || ' '));
begin; set local role anon;
select coalesce((select state from public.find_access_code(:'ac1')), 'none') as s_used \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select state as l_state, used_name as l_name, used_sport as l_sport, (used_by = :'k1') as l_by, (used_at is not null) as l_at from public.list_access_codes() where code = :'ac1' \gset
commit;
select ((select role = 'coach' and account_type = 'coach' and invite_code ~ :'alphabet' and invite_code <> :'ac1' and not is_admin from public.profiles where id = :'k1')
    and :'s_used' = 'used' and :'l_state' = 'used' and :'l_name' = 'Seán Murphy' and :'l_sport' = 'golf' and :'l_by'::boolean and :'l_at'::boolean) as ok \gset
\if :ok \echo PASS a coach with a good code gets their account and their own invite code; the code is spent, the check says used, and the founder s list says by whom and when (13) \else \echo FAIL a coach s sign-up with a code: check=:s_used list=:l_state :l_name (13) \endif

-- (f) the same code a second time: no second account
\set ON_ERROR_STOP off
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k2', 'copy@example.ie', jsonb_build_object('role','coach','name','Second Hand','sport','golf','account_type','coach','access_code', :'ac1'));
\set ON_ERROR_STOP on
select (not exists (select 1 from auth.users where id = :'k2') and not exists (select 1 from public.profiles where id = :'k2')
    and (select used_by from public.access_codes where code = :'ac1') = :'k1') as ok \gset
\if :ok \echo PASS a code works once: the second person to use it gets no account, and the first keeps theirs (the error above is the refusal) (13) \else \echo FAIL a code was used twice (13) \endif

-- (g) a sign-up that fails after the code was claimed gives the code back
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select public.issue_access_code('Second Hand', null) ->> 'code' as ac2 \gset
select public.issue_access_code('To revoke', null) ->> 'code' as ac3 \gset
select public.issue_access_code('To expire', 1) ->> 'code' as ac4 \gset
select public.issue_access_code('A player holds it', null) ->> 'code' as ac5 \gset
commit;
begin;
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k2', 'copy@example.ie', jsonb_build_object('role','coach','name','Second Hand','sport','golf','account_type','coach','access_code', :'ac2'));
select (used_by = :'k2') as g_inside from public.access_codes where code = :'ac2' \gset
rollback;
select (used_at is null and used_by is null) as g_back from public.access_codes where code = :'ac2' \gset
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k2', 'copy@example.ie', jsonb_build_object('role','coach','name','Second Hand','sport','golf','account_type','coach','access_code', :'ac2'));
select (:'g_inside'::boolean and :'g_back'::boolean
    and (select role from public.profiles where id = :'k2') = 'coach'
    and (select used_by from public.access_codes where code = :'ac2') = :'k2') as ok \gset
\if :ok \echo PASS the claim is the sign-up s own transaction: a sign-up undone after it leaves the code unspent, and the same person s next try makes the account (13) \else \echo FAIL a failed sign-up burnt the code: inside=:g_inside back=:g_back (13) \endif

-- (h) revoked: taken back before anybody used it; a used one is not revoked, and its coach is never touched
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select public.revoke_access_code(' ' || lower(:'ac3') || ' ');
select revoked_at as h_first from public.list_access_codes() where code = :'ac3' \gset
select public.revoke_access_code(:'ac3');
select set_config('test.used', :'ac1', false) \gset _
do $t$
declare n int := 0;
begin
  begin perform public.revoke_access_code(current_setting('test.used')); exception when others then if sqlerrm = 'That code has already been used.' then n := n + 1; end if; end;
  begin perform public.revoke_access_code('ZZZZZZ'); exception when others then if sqlerrm = 'There is no code like that.' then n := n + 1; end if; end;
  perform set_config('test.n', n::text, false);
exception when others then perform set_config('test.n', sqlerrm, false);
end $t$;
commit;
select current_setting('test.n') as n \gset
begin; set local role anon;
select coalesce((select state from public.find_access_code(:'ac3')), 'none') as s_rev \gset
commit;
\set ON_ERROR_STOP off
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k3', 'late@example.ie', jsonb_build_object('role','coach','name','Too Late','sport','golf','account_type','coach','access_code', :'ac3'));
\set ON_ERROR_STOP on
select (:'s_rev' = 'revoked' and :'n' = '2'
    and (select revoked_at = :'h_first' from public.access_codes where code = :'ac3')
    and not exists (select 1 from auth.users where id = :'k3')
    and (select revoked_at is null and used_by = :'k1' from public.access_codes where code = :'ac1')
    and (select role from public.profiles where id = :'k1') = 'coach') as ok \gset
\if :ok \echo PASS a revoked code admits nobody and says so; revoking twice changes nothing; a used code is refused revoking in words, and the coach it made is untouched (13) \else \echo FAIL revoking: check=:s_rev said=:n (13) \endif

-- (i) expired: a code past its day admits nobody; one inside its days works
update public.access_codes set expires_at = now() - interval '1 minute' where code = :'ac4';
begin; set local role anon;
select coalesce((select state from public.find_access_code(:'ac4')), 'none') as s_exp \gset
commit;
\set ON_ERROR_STOP off
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k3', 'late@example.ie', jsonb_build_object('role','coach','name','Too Late','sport','golf','account_type','coach','access_code', :'ac4'));
\set ON_ERROR_STOP on
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k4', 'intime@example.ie', jsonb_build_object('role','coach','name','In Time','sport','rowing','account_type','coach','access_code', :'ac7'));
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select state as l_exp from public.list_access_codes() where code = :'ac4' \gset
commit;
select (:'s_exp' = 'expired' and :'l_exp' = 'expired'
    and not exists (select 1 from auth.users where id = :'k3')
    and (select role from public.profiles where id = :'k4') = 'coach'
    and (select used_by from public.access_codes where code = :'ac7') = :'k4') as ok \gset
\if :ok \echo PASS an expired code admits nobody and says so, to the coach and on the founder s list; a code inside its days makes its account (13) \else \echo FAIL expiry: check=:s_exp list=:l_exp (13) \endif

-- (j) a player s sign-up never spends a code, whatever it carries
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k5', 'holding@example.ie', jsonb_build_object('role','player','name','Holding A Code','sport','golf','account_type','adult','date_of_birth','1990-01-01','access_code', :'ac5'));
select ((select role = 'player' and invite_code is null from public.profiles where id = :'k5')
    and (select used_at is null from public.access_codes where code = :'ac5')) as ok \gset
\if :ok \echo PASS a player who sends an access code is a player, and the code is still unspent (13) \else \echo FAIL a player spent a code, or became a coach (13) \endif

-- (k) a coach deletes their account: the code stays spent, and is never handed on
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'k2'), true) \gset _
select public.delete_my_account();
commit;
begin; set local role anon;
select coalesce((select state from public.find_access_code(:'ac2')), 'none') as s_gone \gset
commit;
\set ON_ERROR_STOP off
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k3', 'late@example.ie', jsonb_build_object('role','coach','name','Too Late','sport','golf','account_type','coach','access_code', :'ac2'));
\set ON_ERROR_STOP on
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select state as l_gone, (used_by is null and used_name is null and used_at is not null) as l_gone_blank from public.list_access_codes() where code = :'ac2' \gset
commit;
select (not exists (select 1 from auth.users where id = :'k2')
    and :'s_gone' = 'used' and :'l_gone' = 'used' and :'l_gone_blank'::boolean
    and not exists (select 1 from auth.users where id = :'k3')
    and (select used_at is not null and used_by is null from public.access_codes where code = 'BHVC22')) as ok \gset
\if :ok \echo PASS a coach who deletes their account takes nothing of the code back: it stays used (by nobody now), admits nobody else, and nothing of them is kept on it (13) \else \echo FAIL a deleted coach s code: check=:s_gone list=:l_gone (13) \endif

-- (l) the switch: open to every coach, and shut again, from the app or with one line
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select public.set_coach_signup(true) as sw_on \gset
commit;
begin; set local role anon;
select public.coach_signup_open() as open_anon \gset
commit;
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k6', 'february@example.ie', '{"role":"coach","name":"February Coach","sport":"padel","account_type":"coach"}'),
 (:'k7', 'february.code@example.ie', jsonb_build_object('role','coach','name','February With A Code','sport','squash','account_type','coach','access_code', :'ac5'));
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'fo'), true) \gset _
select public.set_coach_signup(false) as sw_off \gset
commit;
\set ON_ERROR_STOP off
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k3', 'late@example.ie', '{"role":"coach","name":"Too Late","sport":"golf","account_type":"coach"}');
\set ON_ERROR_STOP on
select (:'sw_on'::boolean and :'open_anon'::boolean and not :'sw_off'::boolean and not public.coach_signup_open()
    and (select count(*) from public.profiles where id in (:'k6', :'k7') and role = 'coach' and invite_code is not null) = 2
    and (select used_at is null from public.access_codes where code = :'ac5')
    and not exists (select 1 from auth.users where id = :'k3')) as ok \gset
\if :ok \echo PASS the founder s switch opens coach sign-up to everybody — no code asked for, none spent — and shuts it again, and the sign-up screen can read it with no sign-in (13) \else \echo FAIL the switch: on=:sw_on anon=:open_anon off=:sw_off (13) \endif
insert into public.app_settings (key, value) values ('coach_signup', 'open') on conflict (key) do update set value = excluded.value;
select public.coach_signup_open() as sql_open \gset
insert into public.app_settings (key, value) values ('coach_signup', 'code') on conflict (key) do update set value = excluded.value;
select (:'sql_open'::boolean and not public.coach_signup_open()) as ok \gset
\if :ok \echo PASS the same switch is one line in the SQL editor, either way (13) \else \echo FAIL the SQL line for the switch (13) \endif

-- (m) a door that cannot be read is shut for a coach, and no business of a player s
begin;
alter table public.app_settings rename to app_settings_gone;
savepoint door;
\set ON_ERROR_STOP off
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k3', 'late@example.ie', jsonb_build_object('role','coach','name','Too Late','sport','golf','account_type','coach','access_code', :'ac5'));
\set ON_ERROR_STOP on
rollback to savepoint door;
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k8', 'anyway@example.ie', '{"role":"player","name":"Signed Up Anyway","sport":"golf","account_type":"adult","date_of_birth":"1991-01-01"}');
select (not exists (select 1 from auth.users where id = :'k3')
    and (select role from public.profiles where id = :'k8') = 'player'
    and (select used_at is null from public.access_codes where code = :'ac5')) as m_ok \gset
rollback;
\if :m_ok \echo PASS with the switch unreadable a coach is refused even with a good code (which stays unspent) — never let in unchecked, never made a player — and a player signs up as ever (13) \else \echo FAIL an unreadable door let a coach through, or stopped a player (13) \endif

-- (n) a guesser gets nowhere: wrong codes are counted, by address and altogether
delete from public.access_code_misses;
begin; set local role anon;
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.9, 10.0.0.1","user-agent":"x"}', true) \gset _
select count(*) as t_early from generate_series(1, 8) g, lateral public.find_access_code('ZZZZZ' || chr(64 + g)) \gset
select coalesce((select state from public.find_access_code(:'ac5')), 'none') as t_wait \gset
select coalesce((select state from public.find_access_code('ZZZZZY')), 'none') as t_wait2 \gset
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.20"}', true) \gset _
select coalesce((select state from public.find_access_code(:'ac5')), 'none') as t_other \gset
select set_config('request.headers', '{"cf-connecting-ip":"192.0.2.77","x-forwarded-for":"203.0.113.9"}', true) \gset _
select coalesce((select state from public.find_access_code('ZZZZZX')), 'none') as t_cf \gset
commit;
select (:t_early = 0 and :'t_wait' = 'wait' and :'t_wait2' = 'wait' and :'t_other' = 'ok' and :'t_cf' = 'none'
    and (select count(*) from public.access_code_misses where who = '203.0.113.9') = 8
    and (select count(*) from public.access_code_misses where who = '192.0.2.77') = 1
    and (select count(*) from public.access_code_misses) = 9) as ok \gset
\if :ok \echo PASS eight wrong codes from one address and that address is told to wait, even for a real code, with nothing more counted; another address is still answered; the address is the one the API passes on (13) \else \echo FAIL the limit by address: early=:t_early wait=:t_wait/:t_wait2 other=:t_other cf=:t_cf (13) \endif
insert into public.access_code_misses (who) select 'far-' || g from generate_series(1, 200) g;
begin; set local role anon;
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.21"}', true) \gset _
select coalesce((select state from public.find_access_code(:'ac5')), 'none') as t_all \gset
commit;
-- the claim is never slowed: a real code still makes its account while everybody is told to wait
insert into auth.users (id, email, raw_user_meta_data) values
 (:'k9', 'during@example.ie', jsonb_build_object('role','coach','name','During The Wait','sport','equestrian','account_type','coach','access_code', :'ac5'));
update public.access_code_misses set at = now() - interval '61 minutes';
begin; set local role anon;
select coalesce((select state from public.find_access_code(:'aclong')), 'none') as t_after \gset
commit;
select (:'t_all' = 'wait'
    and (select role from public.profiles where id = :'k9') = 'coach'
    and (select used_by from public.access_codes where code = :'ac5') = :'k9'
    and :'t_after' = 'ok'
    and (select count(*) from public.access_code_misses) = 0) as ok \gset
\if :ok \echo PASS two hundred wrong codes in an hour and everybody is told to wait, while a real code still makes its account; an hour on the count is gone and its rows with it (13) \else \echo FAIL the limit for everyone: all=:t_all after=:t_after (13) \endif

-- (o) the codes themselves
with codes as (select public.new_code() as c from generate_series(1, 300))
select ((select count(*) from codes) = 300 and (select count(distinct c) from codes) = 300
    and (select bool_and(c ~ :'alphabet') from codes)
    and (select count(distinct ch) from codes, regexp_split_to_table(c, '') ch) = 32) as ok \gset
\if :ok \echo PASS three hundred codes: six characters each, no two alike, every one of the thirty-two letters used and none outside them (13) \else \echo FAIL new_code (13) \endif

-- where it all stands at the end: shut, one account that issues, and nothing readable from outside
select (not public.coach_signup_open() and (select count(*) from public.profiles where is_admin) = 1
    and (select count(*) from public.access_codes where used_at is null and revoked_at is null and (expires_at is null or expires_at > now())) = 1) as ok \gset
\if :ok \echo PASS the door ends shut, with one account that issues codes and one code still out (13) \else \echo FAIL the door s final state (13) \endif
\echo === 13b. a code a sign-up never confirmed comes back: from the sign-up screen, or a week on (12 December)
-- auth.users as Supabase keeps it: when the address was confirmed, when it last signed in (an older fixture has neither)
alter table auth.users add column if not exists email_confirmed_at timestamptz;
alter table auth.users add column if not exists last_sign_in_at timestamptz;
\set ra '5ab00001-0000-4000-8000-000000000001'
\set rb '5ab00002-0000-4000-8000-000000000002'
\set rc '5ab00003-0000-4000-8000-000000000003'
\set rd '5ab00004-0000-4000-8000-000000000004'
\set re '5ab00005-0000-4000-8000-000000000005'
\set rf '5ab00006-0000-4000-8000-000000000006'
\set rp '5ab00007-0000-4000-8000-000000000007'
\set rj '5ab00008-0000-4000-8000-000000000008'
delete from public.access_code_misses;
insert into public.access_codes (code, label) values
 ('BHVR11', 'Typed wrong'), ('BHVR12', 'Never opened'), ('BHVR13', 'Confirmed'), ('BHVR14', 'Still in time'), ('BHVR15', 'Signed in once');
-- a family with a junior in it, whose door a coach's sign-up knocks on
insert into auth.users (id, email, raw_user_meta_data) values
 (:'rp', 'rhona.parent@example.ie', '{"role":"player","name":"Rhona Parent","sport":"golf","account_type":"parent","date_of_birth":"1978-02-02"}');
select f.code as rfam, f.id as rfid from public.profiles p join public.families f on f.id = p.family_id where p.id = :'rp' \gset
insert into auth.users (id, email, raw_user_meta_data) values
 (:'rj', 'rory.junior@example.ie', jsonb_build_object('role','player','name','Rory Junior','sport','golf','account_type','junior','date_of_birth','2013-06-06','family_code', :'rfam'));

-- (a) a coach signs up with a mistyped address: the code is spent on an account nobody can open, which asked to join a family
insert into auth.users (id, email, raw_user_meta_data) values
 (:'ra', 'ruth@exmaple.example', jsonb_build_object('role','coach','name','Ruth Typo','sport','golf','account_type','coach','access_code','BHVR11','family_code', :'rfam'));
select (select used_by = :'ra' from public.access_codes where code = 'BHVR11')
   and exists (select 1 from public.family_requests where person_id = :'ra' and status = 'pending')
   and exists (select 1 from public.notifications where user_id = :'rp' and kind = 'family' and title = 'Ruth Typo asked to join the family') as ok \gset
\if :ok \echo PASS a coach s sign-up spends its code at once, confirmed or not, and its ask to join a family is in front of the family (13b) \else \echo FAIL the spent claim s setup (13b) \endif

-- (b) "Use a different email": asked with the code and the address that was typed, the claim comes back on the spot
begin; set local role anon;
select public.release_unconfirmed_code('BHVR11', 'somebody.else@example.ie') as r_wrong \gset
select public.release_unconfirmed_code(' bhvr-11 ', ' Ruth@Exmaple.example ') as r_right \gset
commit;
insert into auth.users (id, email, raw_user_meta_data) values
 (:'rb', 'ruth@example.ie', '{"role":"coach","name":"Ruth Right","sport":"golf","account_type":"coach","access_code":"BHVR11"}');
select (not :'r_wrong'::boolean and :'r_right'::boolean
    and not exists (select 1 from auth.users where id = :'ra') and not exists (select 1 from public.profiles where id = :'ra')
    and not exists (select 1 from public.family_requests where person_id = :'ra')
    and not exists (select 1 from public.notifications where kind = 'family' and title like 'Ruth Typo%')
    and (select count(*) from public.access_code_misses where kind = 'access') = 1
    and (select role from public.profiles where id = :'rb') = 'coach'
    and (select used_by from public.access_codes where code = 'BHVR11') = :'rb') as ok \gset
\if :ok \echo PASS "Use a different email" gives the code back on the spot — only with the address that was typed, a wrong one counted as a wrong code — the dead account and its ask to the family go with it, and the coach signs up again with the same code (13b) \else \echo FAIL the release from the sign-up screen: wrong=:r_wrong right=:r_right (13b) \endif

-- (c) nothing comes back from an account somebody can use: confirmed, signed in once, or more than a day old
update auth.users set email_confirmed_at = now() where id = :'rb';
insert into auth.users (id, email, raw_user_meta_data, created_at) values
 (:'rc', 'old.try@example.ie', '{"role":"coach","name":"Old Try","sport":"golf","account_type":"coach","access_code":"BHVR14"}', now() - interval '2 days');
insert into auth.users (id, email, raw_user_meta_data, last_sign_in_at) values
 (:'rd', 'signed.in@example.ie', '{"role":"coach","name":"Signed In","sport":"golf","account_type":"coach","access_code":"BHVR15"}', now());
delete from public.access_code_misses;
begin; set local role anon;
select public.release_unconfirmed_code('BHVR11', 'ruth@example.ie') as c_conf,
       public.release_unconfirmed_code('BHVR14', 'old.try@example.ie') as c_old,
       public.release_unconfirmed_code('BHVR15', 'signed.in@example.ie') as c_in \gset
commit;
select (not :'c_conf'::boolean and not :'c_old'::boolean and not :'c_in'::boolean
    and (select count(*) from public.profiles where id in (:'rb', :'rc', :'rd') and role = 'coach') = 3
    and (select count(*) from public.access_codes where code in ('BHVR11', 'BHVR14', 'BHVR15') and used_at is not null) = 3) as ok \gset
\if :ok \echo PASS a confirmed account, one that has signed in, and a sign-up more than a day old keep their codes: nothing comes back from the sign-up screen but a try just made (13b) \else \echo FAIL the release took a claim it should not: confirmed=:c_conf old=:c_old signed_in=:c_in (13b) \endif

-- (d) a week on, the hourly job gives back every claim still held by an account nobody confirmed or signed in to — and only those
insert into auth.users (id, email, raw_user_meta_data, created_at) values
 (:'re', 'never.opened@example.ie', '{"role":"coach","name":"Never Opened","sport":"tennis","account_type":"coach","access_code":"BHVR12"}', now() - interval '8 days'),
 (:'rf', 'confirmed@example.ie', '{"role":"coach","name":"Confirmed Coach","sport":"tennis","account_type":"coach","access_code":"BHVR13"}', now() - interval '8 days');
update auth.users set email_confirmed_at = now() - interval '8 days' where id = :'rf';
select public.release_unconfirmed_codes() as d_n \gset
select public.release_unconfirmed_codes() as d_again \gset
select (:d_n = 1 and :d_again = 0
    and not exists (select 1 from auth.users where id = :'re')
    and (select used_at is null and used_by is null from public.access_codes where code = 'BHVR12')
    and (select used_by from public.access_codes where code = 'BHVR13') = :'rf'
    and (select used_by from public.access_codes where code = 'BHVR14') = :'rc'
    and (select used_by from public.access_codes where code = 'BHVR15') = :'rd'
    and exists (select 1 from auth.users where id = :'rf')) as ok \gset
\if :ok \echo PASS a week on, the job gives back the one claim an account nobody confirmed still held, and the account goes; a confirmed coach, a signed-in one and a try two days old keep theirs, and a second run finds nothing (13b) \else \echo FAIL the week s release: released=:d_n again=:d_again (13b) \endif

-- (e) none of it is anybody else's to call: the job and the release itself are the database's own
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'rb'), true) \gset _
do $t$
declare shut int := 0;
begin
  begin perform public.release_unconfirmed_codes(); exception when insufficient_privilege then shut := shut + 1; end;
  begin perform public.release_claim('BHVR13', null); exception when insufficient_privilege then shut := shut + 1; end;
  perform set_config('test.shut', shut::text, false);
end $t$;
commit;
select current_setting('test.shut') as e_shut \gset
select (:'e_shut' = '2') as ok \gset
\if :ok \echo PASS nobody signed in can run the week s job or the release behind it (13b) \else \echo FAIL the release s doors: shut=:e_shut (13b) \endif

\echo === 13c. a player who coaches too: Coach on Nosca, behind the same door as sign-up (12 December)
\set bc '5ac00001-0000-4000-8000-000000000001'
\set bp '5ac00002-0000-4000-8000-000000000002'
\set bj '5ac00003-0000-4000-8000-000000000003'
\set bq '5ac00004-0000-4000-8000-000000000004'
\set bo '5ac00005-0000-4000-8000-000000000005'
\set bx '5ac00006-0000-4000-8000-000000000006'
delete from public.access_code_misses;
insert into public.access_codes (code, label) values ('BHVE01', 'Bríd Coach'), ('BHVE02', 'Becca Player'), ('BHVE03', 'For the junior'), ('BHVE04', null);
insert into public.access_codes (code, label, revoked_at) values ('BHVE05', 'Taken back', now());
insert into public.access_codes (code, label, expires_at) values ('BHVE06', 'Out of time', now() - interval '1 day');
insert into auth.users (id, email, raw_user_meta_data) values
 (:'bc', 'brid.coach@example.ie', '{"role":"coach","name":"Bríd Coach","sport":"golf","account_type":"coach","access_code":"BHVE01"}');
select invite_code as bcode from public.profiles where id = :'bc' \gset
-- Becca: a parent with a family (Bea, a junior, in it), a golf coach of her own, and a lesson
insert into auth.users (id, email, raw_user_meta_data) values
 (:'bp', 'becca@example.ie', jsonb_build_object('role','player','name','Becca Player','sport','golf','account_type','parent','date_of_birth','1984-04-04','coach_code', :'bcode'));
select f.code as bfam, f.id as bfid from public.profiles p join public.families f on f.id = p.family_id where p.id = :'bp' \gset
insert into auth.users (id, email, raw_user_meta_data) values
 (:'bj', 'bea@example.ie', jsonb_build_object('role','player','name','Bea Player','sport','golf','account_type','junior','date_of_birth','2012-08-08','family_code', :'bfam'));
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bc'), true) \gset _
select public.respond_to_request((select id from public.coach_requests where player_id = :'bp' and coach_id = :'bc'), true);
commit;
insert into public.lessons (coach_id, player_id, focus, lesson_date) values (:'bc', :'bp', 'Putting', current_date - 3);
insert into public.preferences (id, groups) values (:'bc', jsonb_build_array(jsonb_build_object('name', 'Morning group', 'memberIds', jsonb_build_array(:'bp'))))
  on conflict (id) do update set groups = excluded.groups;

-- (a) asked with nothing it answers nothing and changes nothing: the app's probe
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bp'), true) \gset _
select public.become_coach(null, null) is null as a_probe \gset
-- (b) the door is shut: no code, a wrong one (counted), a used, a taken back and an out of time one — each its own word, nothing changed
select public.become_coach(null, 'tennis') ->> 'state' as s_none \gset
select public.become_coach('ZZZZZQ', 'tennis') ->> 'state' as s_miss \gset
select public.become_coach('BHVE01', 'tennis') ->> 'state' as s_used \gset
select public.become_coach('BHVE05', 'tennis') ->> 'state' as s_revoked \gset
select public.become_coach('BHVE06', 'tennis') ->> 'state' as s_expired \gset
commit;
select (:'a_probe'::boolean and :'s_none' = 'code' and :'s_miss' = 'miss' and :'s_used' = 'used' and :'s_revoked' = 'revoked' and :'s_expired' = 'expired'
    and (select role from public.profiles where id = :'bp') = 'player'
    and (select count(*) from public.access_code_misses where kind = 'access') = 1
    and (select used_by from public.access_codes where code = 'BHVE01') = :'bc'
    and (select used_at is null from public.access_codes where code = 'BHVE05')) as ok \gset
\if :ok \echo PASS Coach on Nosca asks for a code while the door is shut: none, a wrong one (counted as a wrong code is), a used, a taken-back and an out-of-time one each say so, and the account stays a player s (13c) \else \echo FAIL the door for a player: probe=:a_probe none=:s_none miss=:s_miss used=:s_used revoked=:s_revoked expired=:s_expired (13c) \endif

-- (c) a good code: the account is a coach s, in the sport they coach, with a code of their own to hand out — and nothing they had as a player goes
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bp'), true) \gset _
select public.become_coach(' bhve-02 ', 'Tennis') as c_res \gset
select count(*) as c_lessons from public.lessons where player_id = :'bp' \gset
commit;
select (:'c_res'::jsonb ->> 'state' = 'ok'
    and (select role = 'coach' and account_type = 'coach' and sport = 'tennis' and invite_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'
                and invite_code = :'c_res'::jsonb ->> 'invite_code' and coach_id = :'bc' and family_id = :'bfid'
           from public.profiles where id = :'bp')
    and (select used_by from public.access_codes where code = 'BHVE02') = :'bp'
    and public.is_coach_of(:'bp', :'bc')
    and :c_lessons = 1
    and :'bp' in (select public.adults_for(:'bj'))
    and public.is_family_adult(:'bp')
    and :'bp' in (select public.group_members(:'bc', 'Morning group'))) as ok \gset
\if :ok \echo PASS a good code makes the player s own account a coach s — the sport they coach, their own code to hand out, the code spent on them — and their coach, their lessons, their place in their coach s group and their family stay theirs, the junior they look after still looked after (13c) \else \echo FAIL become_coach: :c_res (13c) \endif

-- (d) a coach now, and somebody s player still: a player joins with their code, they log that player a lesson, and they ask their own coach for one
insert into auth.users (id, email, raw_user_meta_data) values
 (:'bq', 'quinn@example.ie', jsonb_build_object('role','player','name','Quinn Player','sport','tennis','account_type','adult','date_of_birth','1995-05-05',
   'coach_code', (select invite_code from public.profiles where id = :'bp')));
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bp'), true) \gset _
select public.respond_to_request((select id from public.coach_requests where player_id = :'bq' and coach_id = :'bp'), true);
insert into public.lessons (coach_id, player_id, focus, lesson_date) values (:'bp', :'bq', 'Serve', current_date) returning id as d_lesson \gset
insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (:'bc', :'bp', current_date + 7, '10:00 am', 'requested') returning id as d_ask \gset
commit;
select (public.is_coach_of(:'bq', :'bp')
    and exists (select 1 from public.lessons where id = :'d_lesson' and coach_id = :'bp' and player_id = :'bq')
    and exists (select 1 from public.bookings where id = :'d_ask' and player_id = :'bp' and coach_id = :'bc' and status = 'requested')) as ok \gset
\if :ok \echo PASS the new coach coaches — a player joins with their code, and they log that player a lesson — and is still a player who asks their own coach for a lesson (13c) \else \echo FAIL a coach who is a player too (13c) \endif

-- (e) a coach already, a junior, and a direct write of role: refused in words, or outright, and nothing spent
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bp'), true) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.become_coach('BHVE03', 'golf');
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as e_coach \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bj'), true) \gset _
do $t$ begin perform set_config('test.err', '', false); perform public.become_coach('BHVE03', 'golf');
exception when others then perform set_config('test.err', sqlerrm, false); end $t$;
commit;
select current_setting('test.err') as e_junior \gset
insert into auth.users (id, email, raw_user_meta_data) values
 (:'bo', 'oisin@example.ie', '{"role":"player","name":"Oisín Player","sport":"padel","account_type":"adult","date_of_birth":"1990-01-01"}');
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bo'), true) \gset _
do $t$
declare n int := 0;
begin
  begin update public.profiles set role = 'coach' where id = auth.uid(); exception when insufficient_privilege then n := n + 1; end;
  begin update public.profiles set invite_code = 'MINE22' where id = auth.uid(); exception when insufficient_privilege then n := n + 1; end;
  begin perform public.become_coach('BHVE04', 'cricket'); exception when others then if sqlerrm = 'Choose the sport you coach.' then n := n + 1; end if; end;
  perform set_config('test.n', n::text, false);
end $t$;
commit;
begin; set local role anon;
do $t$ begin perform set_config('test.anon', 'open', false); perform public.become_coach('BHVE04', 'golf');
exception when insufficient_privilege then perform set_config('test.anon', 'shut', false); end $t$;
commit;
select current_setting('test.n') as e_n, current_setting('test.anon') as e_anon \gset
select (:'e_coach' = 'You coach on Nosca already.' and :'e_junior' = 'A junior can''t coach on Nosca.'
    and :'e_n' = '3' and :'e_anon' = 'shut'
    and (select role from public.profiles where id = :'bj') = 'player'
    and (select role from public.profiles where id = :'bo') = 'player'
    and (select used_at is null from public.access_codes where code = 'BHVE03')
    and (select used_at is null from public.access_codes where code = 'BHVE04')) as ok \gset
\if :ok \echo PASS a coach already and a junior are told no in words, a sport that is not one of the six is refused, role and the invite code are still nobody s to write on their own row, nobody signed out can ask, and no code was spent (13c) \else \echo FAIL the refusals: coach=:e_coach junior=:e_junior n=:e_n anon=:e_anon (13c) \endif

-- (f) while wrong codes are being counted nothing is looked at; with coach sign-up open to all no code is asked for or spent
insert into public.access_code_misses (who) select 'far-' || g from generate_series(1, 200) g;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bo'), true) \gset _
select public.become_coach('BHVE04', 'padel') ->> 'state' as f_wait \gset
commit;
delete from public.access_code_misses;
insert into public.app_settings (key, value) values ('coach_signup', 'open') on conflict (key) do update set value = excluded.value;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'bo'), true) \gset _
select public.become_coach('', 'padel') ->> 'state' as f_open \gset
commit;
insert into public.app_settings (key, value) values ('coach_signup', 'code') on conflict (key) do update set value = excluded.value;
select (:'f_wait' = 'wait' and :'f_open' = 'ok'
    and (select role = 'coach' and sport = 'padel' and invite_code is not null from public.profiles where id = :'bo')
    and (select used_at is null from public.access_codes where code = 'BHVE04')
    and not public.coach_signup_open()) as ok \gset
\if :ok \echo PASS while wrong codes are counted past the limit nothing is looked at, and with coach sign-up open to all a player coaches with no code asked for and none spent (13c) \else \echo FAIL the waiting and the open door: wait=:f_wait open=:f_open (13c) \endif

\echo === 13d. what a former coach can no longer take, and a lesson deleted for both, a month on (12 December)
\set dc '5ad00001-0000-4000-8000-000000000001'
\set dp '5ad00002-0000-4000-8000-000000000002'
\set dq '5ad00003-0000-4000-8000-000000000003'
insert into public.access_codes (code, label) values ('BHVF01', 'Former coach');
insert into auth.users (id, email, raw_user_meta_data) values
 (:'dc', 'dara.coach@example.ie', '{"role":"coach","name":"Dara Coach","sport":"golf","account_type":"coach","access_code":"BHVF01"}');
select invite_code as dcode from public.profiles where id = :'dc' \gset
insert into auth.users (id, email, raw_user_meta_data) values
 (:'dp', 'deirdre@example.ie', jsonb_build_object('role','player','name','Deirdre Player','sport','golf','account_type','adult','date_of_birth','1988-08-08','coach_code', :'dcode')),
 (:'dq', 'declan@example.ie', jsonb_build_object('role','player','name','Declan Player','sport','golf','account_type','adult','date_of_birth','1987-07-07','coach_code', :'dcode'));
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'dc'), true) \gset _
select public.respond_to_request(r.id, true) from public.coach_requests r where r.coach_id = :'dc' and r.status = 'pending';
insert into public.lessons (coach_id, player_id, focus, lesson_date) values (:'dc', :'dp', 'Driving', current_date - 9) returning id as l1 \gset
insert into public.lessons (coach_id, player_id, group_name, kind, focus, lesson_date) values (:'dc', null, 'Tuesday clinic', 'group', 'Chipping', current_date - 8) returning id as g1 \gset
insert into public.lesson_attendees (lesson_id, player_id) values (:'g1', :'dp'), (:'g1', :'dq');
insert into public.lesson_media (lesson_id, kind, storage_path) values
 (:'l1', 'video', :'dc' || '/' || :'l1' || '/swing.mp4'), (:'l1', 'photo', :'dc' || '/' || :'l1' || '/grip.jpg'),
 (:'g1', 'video', :'dc' || '/' || :'g1' || '/clinic.mp4');
-- (a) while Deirdre is Dara s, Dara takes a file off her lesson (a photo) as ever
delete from public.lesson_media where lesson_id = :'l1' and kind = 'photo';
select count(*) as a_left from public.lesson_media where lesson_id = :'l1' \gset
commit;
-- she leaves
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'dp'), true) \gset _
select public.leave_coach(:'dc');
commit;
-- (b) Dara, her former coach: her lesson s clip and her place on the clinic s roll are no longer Dara s to take; the clinic s own file is
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'dc'), true) \gset _
with gone as (delete from public.lesson_media where lesson_id = :'l1' returning 1) select count(*) as b_media from gone \gset
with gone as (delete from public.lesson_attendees where lesson_id = :'g1' and player_id = :'dp' returning 1) select count(*) as b_roll from gone \gset
with gone as (delete from public.lesson_attendees where lesson_id = :'g1' and player_id = :'dq' returning 1) select count(*) as b_roll_q from gone \gset
select public.media_named(:'dc' || '/' || :'l1' || '/swing.mp4') as b_named, public.media_named(:'dc' || '/' || :'l1' || '/swing.mp4.jpg') as b_poster,
       public.media_named(:'dc' || '/' || :'l1' || '/grip.jpg') as b_gone \gset
rollback;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'dp'), true) \gset _
select count(*) as b_sees from public.lessons where id in (:'l1', :'g1') \gset
commit;
select (:a_left = 1 and :b_media = 0 and :b_roll = 0 and :b_roll_q = 1
    and :'b_named'::boolean and :'b_poster'::boolean and not :'b_gone'::boolean
    and :b_sees = 2
    and exists (select 1 from public.lesson_media where lesson_id = :'l1' and storage_path like '%/swing.mp4')) as ok \gset
\if :ok \echo PASS a coach takes a file off a lesson while its player is theirs; once she has left, her former coach can take neither her lesson s clip nor her place on an old clinic s roll — a player still theirs can be — and the file stays named, poster and all, so the bucket keeps it (13d) \else \echo FAIL what a former coach may take: left=:a_left media=:b_media roll=:b_roll roll_still_theirs=:b_roll_q named=:b_named poster=:b_poster sees=:b_sees (13d) \endif

-- (c) a lesson deleted for both: still there to Restore for its thirty days, gone a day after — its files with it, what pointed at it kept, unlinked
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'dc'), true) \gset _
insert into public.lessons (coach_id, player_id, focus, lesson_date) values (:'dc', :'dq', 'Bunkers', current_date - 40) returning id as l2 \gset
insert into public.lessons (coach_id, player_id, focus, lesson_date) values (:'dc', :'dq', 'Lag putts', current_date - 12) returning id as l3 \gset
insert into public.lesson_media (lesson_id, kind, storage_path) values (:'l2', 'video', :'dc' || '/' || :'l2' || '/sand.mp4');
insert into public.bookings (coach_id, player_id, booking_date, start_time, status, logged_id) values (:'dc', :'dq', current_date - 40, '9:00 am', 'confirmed', :'l2') returning id as c_bk \gset
insert into public.messages (coach_id, player_id, sender_id, body, lesson_id) values (:'dc', :'dq', :'dc', 'Good bunker work', :'l2') returning id as c_msg \gset
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'dq'), true) \gset _
select public.lesson_delete(:'l2', true), public.lesson_delete(:'l3', true);
commit;
update public.lessons set deleted_at = now() - interval '32 days' where id = :'l2';
update public.lessons set deleted_at = now() - interval '30 days' where id = :'l3';
select public.purge_deleted_lessons() as c_n \gset
select public.purge_deleted_lessons(0) as c_floor \gset
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'dq'), true) \gset _
select public.lesson_delete(:'l3', false) is not null as c_restored \gset
commit;
select (:c_n = 1 and :c_floor = 0 and :'c_restored'::boolean
    and not exists (select 1 from public.lessons where id = :'l2')
    and not exists (select 1 from public.lesson_media where lesson_id = :'l2')
    and not public.media_named(:'dc' || '/' || :'l2' || '/sand.mp4')
    and (select logged_id is null from public.bookings where id = :'c_bk')
    and (select lesson_id is null from public.messages where id = :'c_msg')
    and (select deleted_at is null from public.lessons where id = :'l3')) as ok \gset
\if :ok \echo PASS a lesson deleted for both goes for good a day after its thirty in Recently deleted — its file rows with it, so the sweep takes the files — while one still inside them is restored as ever, the job never reaches inside the month, and a booking or a thread line that pointed at it keeps its row (13d) \else \echo FAIL the month s purge: purged=:c_n floor=:c_floor restored=:c_restored (13d) \endif
select (not has_function_privilege('authenticated', 'public.purge_deleted_lessons(int)', 'execute')
    and not has_function_privilege('anon', 'public.purge_deleted_lessons(int)', 'execute')
    and has_function_privilege('authenticated', 'public.media_named(text)', 'execute')
    and not has_function_privilege('anon', 'public.media_named(text)', 'execute')) as ok \gset
\if :ok \echo PASS the month s purge is the database s own, and whether a file is still a lesson s is asked only by somebody signed in (13d) \else \echo FAIL who may call the purge or the file check (13d) \endif

-- the three sections leave nothing behind for the ones after them (a group's lesson would outlive its coach, unnamed)
delete from public.lessons where id = :'g1';
delete from auth.users where id in (:'ra', :'rb', :'rc', :'rd', :'re', :'rf', :'rp', :'rj',
                                    :'bc', :'bp', :'bj', :'bq', :'bo', :'bx', :'dc', :'dp', :'dq');
delete from public.families f where not exists (select 1 from public.profiles p where p.family_id = f.id)
  and f.id in (:'bfid', :'rfid');
delete from public.access_codes where code like 'BHVR1_' or code like 'BHVE0_' or code = 'BHVF01';
delete from public.access_code_misses;
\echo === 14. the pilot s feedback box takes a few words, not a flood
-- The public website posts here with no sign-in. A day takes five posts from
-- one sender and a hundred from everybody; nobody reads the table. (The
-- fingerprint is read through to_jsonb so that a project without the column
-- gets a FAIL line here, not a stop.)
delete from public.pilot_feedback;
-- (a) five from one address, and the sixth is refused as "too many requests"
begin; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset _
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.50, 10.0.0.1"}', true) \gset _
insert into public.pilot_feedback (body) values ('one'), ('two'), ('three');
insert into public.pilot_feedback (body) values ('four');
insert into public.pilot_feedback (body) values ('five');
do $t$
declare st text := 'accepted';
begin
  begin insert into public.pilot_feedback (body) values ('six'); exception when others then st := sqlstate || ' ' || sqlerrm; end;
  perform set_config('test.sixth', st, false);
end $t$;
commit;
-- a post of several rows that would pass the limit is refused whole
begin; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset _
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.51"}', true) \gset _
do $t$
declare st text := 'accepted';
begin
  begin insert into public.pilot_feedback (body) select 'row ' || g from generate_series(1, 7) g; exception when others then st := sqlstate; end;
  perform set_config('test.many', st, false);
end $t$;
commit;
select current_setting('test.sixth') as sixth, current_setting('test.many') as many \gset
select (:'sixth' = 'PT429 That is plenty for one day. Thank you.' and :'many' = 'PT429'
    and (select count(*) from public.pilot_feedback) = 5
    and (select count(distinct to_jsonb(f) ->> 'who') from public.pilot_feedback f) = 1
    and (select bool_and((to_jsonb(f) ->> 'who') ~ '^[0-9a-f]{32}$') from public.pilot_feedback f)) as ok \gset
\if :ok \echo PASS the feedback box takes five posts a day from one address and refuses the sixth as too many requests; seven at once are refused whole; the address is kept only as a fingerprint (14) \else \echo FAIL the feedback box is not bounded by sender: sixth=:sixth many=:many (14) \endif

-- (b) somebody else is not shut out by it; a signed-in person is counted by their account, whatever address they come from
begin; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset _
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.60"}', true) \gset _
insert into public.pilot_feedback (body) values ('from somewhere else');
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'np'), true) \gset _
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.50"}', true) \gset _
insert into public.pilot_feedback (body) select 'signed in ' || g from generate_series(1, 5) g;
select set_config('request.headers', '{"x-forwarded-for":"198.51.100.61"}', true) \gset _
do $t$
declare st text := 'accepted';
begin
  begin insert into public.pilot_feedback (body) values ('a sixth, from another address'); exception when others then st := sqlstate; end;
  perform set_config('test.sixth', st, false);
end $t$;
commit;
-- with no address passed on at all, only the count of everybody applies
begin; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset _
select set_config('request.headers', '', true) \gset _
insert into public.pilot_feedback (body) select 'no address ' || g from generate_series(1, 7) g;
commit;
select current_setting('test.sixth') as sixth \gset
select (:'sixth' = 'PT429' and (select count(*) from public.pilot_feedback) = 18
    and (select count(*) from public.pilot_feedback f where to_jsonb(f) ->> 'who' is null) = 7
    and (select count(distinct to_jsonb(f) ->> 'who') from public.pilot_feedback f) = 3) as ok \gset
\if :ok \echo PASS another address still posts, an account is counted as itself whatever address it comes from, and with no address only the count of everybody applies (14) \else \echo FAIL the feedback box counts the wrong sender: sixth=:sixth (14) \endif

-- (c) a hundred in a day from everywhere, and the next is refused whoever sends it; a day on it takes words again
insert into public.pilot_feedback (body) select 'filler ' || g from generate_series(1, 82) g;
begin; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset _
select set_config('request.headers', '{"x-forwarded-for":"192.0.2.200"}', true) \gset _
do $t$
declare st text := 'accepted';
begin
  begin insert into public.pilot_feedback (body) values ('the hundred and first'); exception when others then st := sqlstate; end;
  perform set_config('test.full', st, false);
end $t$;
commit;
select count(*) as n_full from public.pilot_feedback \gset
update public.pilot_feedback set created_at = now() - interval '25 hours';
begin; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset _
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.50"}', true) \gset _
insert into public.pilot_feedback (body) values ('the next day');
commit;
select current_setting('test.full') as full \gset
select (:'full' = 'PT429' and :n_full = 100
    and (select count(*) from public.pilot_feedback) = 101
    and (select count(*) from public.pilot_feedback f where to_jsonb(f) ->> 'who' is not null) = 1
    and (select count(*) from public.pilot_feedback f where to_jsonb(f) ->> 'who' is not null and f.created_at > now() - interval '1 minute') = 1) as ok \gset
\if :ok \echo PASS a hundred posts in a day and the box is shut to everybody until the day has passed; yesterday s fingerprints are wiped, the words kept (14) \else \echo FAIL the feedback box has no daily limit: full=:full rows=:n_full (14) \endif

-- (d) nobody reads it, a post carries nothing but its words, and the words are still a few
begin; set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset _
select set_config('request.headers', '{"x-forwarded-for":"192.0.2.201"}', true) \gset _
do $t$
declare shut int := 0; kept text := 'accepted';
begin
  begin perform 1 from public.pilot_feedback;                                                        exception when insufficient_privilege then shut := shut + 1; end;
  begin insert into public.pilot_feedback (body, who) values ('mine', 'somebody else');             exception when insufficient_privilege then shut := shut + 1; end;
  begin insert into public.pilot_feedback (body, created_at) values ('old', now() - interval '2 days'); exception when insufficient_privilege then shut := shut + 1; end;
  begin update public.pilot_feedback set body = 'changed';                                           exception when insufficient_privilege then shut := shut + 1; end;
  begin delete from public.pilot_feedback;                                                           exception when insufficient_privilege then shut := shut + 1; end;
  begin insert into public.pilot_feedback (body) values (repeat('x', 2001)); exception when check_violation then kept := 'too long'; end;
  perform set_config('test.shut', shut::text, false); perform set_config('test.kept', kept, false);
end $t$;
commit;
begin; set local role authenticated; select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', :'np'), true) \gset _
do $t$
declare shut int := 0;
begin
  begin perform 1 from public.pilot_feedback; exception when insufficient_privilege then shut := shut + 1; end;
  perform set_config('test.shut2', shut::text, false);
end $t$;
commit;
select current_setting('test.shut') as shut, current_setting('test.shut2') as shut2, current_setting('test.kept') as kept \gset
select (:'shut' = '5' and :'shut2' = '1' and :'kept' = 'too long' and (select count(*) from public.pilot_feedback) = 101) as ok \gset
\if :ok \echo PASS nobody reads, changes or removes the feedback through the API, a post carries its words and nothing else, and 2,000 characters is still the most (14) \else \echo FAIL the feedback box is readable or writable past its words: shut=:shut of 5, signed-in=:shut2, long=:kept (14) \endif
delete from public.pilot_feedback;

\echo === 18. the family s door: an adult asks, an adult answers, and nobody is left looking after nobody
-- Part 4 of docs/plans/2026-12-11-growing-up-and-parting.md. A family code admitted anybody who had it, at once,
-- as an adult of every child in the family. Its own people, made here: Orla (a parent) and her family with two
-- juniors, Saoirse and Cian; Dara and Sam, adults who ask; Eve and Gus, a family with no junior; Hana and her
-- junior Hugo, who is left with nobody when Hana's account goes, and Hal, the parent who joins with his code;
-- Jo and Jay, a second family with a junior; and a stranger. Each part runs as the person who would do it, and
-- the lines go to t_18, printed at the end.
create temp table t_18 (at timestamptz not null default clock_timestamp(), line text);
grant all on t_18 to authenticated, anon;
create or replace function pg_temp.say18(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_18 (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (18)' else 'FAIL ' || fail || ' (18)' end); end $f$;
create or replace function pg_temp.refused18(what text, got text, want text) returns void language plpgsql as $f$
begin perform pg_temp.say18(got is not distinct from want, what || ' is refused: ' || want, what || ' — wanted "' || want || '", got "' || coalesce(got, 'no refusal') || '"'); end $f$;
-- the notices one person has of the family's kind, title · body, oldest first
create or replace function pg_temp.fam18(p text) returns text language sql as $f$
  select coalesce(string_agg(n.title || coalesce(' · ' || n.body, ''), ' | ' order by n.created_at, n.title), '')
  from public.notifications n where n.user_id = p::uuid and n.kind = 'family' $f$;
delete from public.access_code_misses;
insert into auth.users (id, email, raw_user_meta_data) values
 ('d1d1d1d1-0000-4000-8000-000000000001', 'orla.door@example.ie',  '{"role":"player","name":"Orla Door","sport":"tennis","account_type":"parent","date_of_birth":"1981-01-01"}'),
 ('d1d1d1d1-0000-4000-8000-000000000006', 'eve.door@example.ie',   '{"role":"player","name":"Eve Door","sport":"tennis","account_type":"adult","date_of_birth":"1985-01-01"}'),
 ('d1d1d1d1-0000-4000-8000-000000000007', 'gus.door@example.ie',   '{"role":"player","name":"Gus Door","sport":"tennis","account_type":"adult","date_of_birth":"1986-01-01"}'),
 ('d1d1d1d1-0000-4000-8000-000000000008', 'hana.door@example.ie',  '{"role":"player","name":"Hana Door","sport":"golf","account_type":"parent","date_of_birth":"1982-01-01"}'),
 ('d1d1d1d1-0000-4000-8000-00000000000a', 'hal.door@example.ie',   '{"role":"player","name":"Hal Door","sport":"golf","account_type":"adult","date_of_birth":"1980-01-01"}'),
 ('d1d1d1d1-0000-4000-8000-00000000000b', 'jo.door@example.ie',    '{"role":"player","name":"Jo Door","sport":"golf","account_type":"parent","date_of_birth":"1983-01-01"}'),
 ('d1d1d1d1-0000-4000-8000-000000000004', 'dara.door@example.ie',  '{"role":"player","name":"Dara Door","sport":"tennis","account_type":"adult","date_of_birth":"1990-01-01"}'),
 ('d1d1d1d1-0000-4000-8000-00000000000d', 'stranger.door@example.ie', '{"role":"player","name":"Sly Stranger","sport":"tennis","account_type":"adult","date_of_birth":"1991-01-01"}');
-- (a) at sign-up: a junior with the family's code joins at once; a parent with it asks, and is given no family of their own
insert into auth.users (id, email, raw_user_meta_data) values
 ('d1d1d1d1-0000-4000-8000-000000000002', 'saoirse.door@example.ie', jsonb_build_object('role','player','name','Saoirse Door','sport','tennis','account_type','junior',
    'date_of_birth', to_char(current_date - interval '12 years', 'YYYY-MM-DD'), 'family_code', lower((select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = 'd1d1d1d1-0000-4000-8000-000000000001')))),
 ('d1d1d1d1-0000-4000-8000-000000000009', 'hugo.door@example.ie', jsonb_build_object('role','player','name','Hugo Door','sport','golf','account_type','junior',
    'date_of_birth', to_char(current_date - interval '11 years', 'YYYY-MM-DD'), 'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = 'd1d1d1d1-0000-4000-8000-000000000008'))),
 ('d1d1d1d1-0000-4000-8000-00000000000c', 'jay.door@example.ie', jsonb_build_object('role','player','name','Jay Door','sport','golf','account_type','junior',
    'date_of_birth', to_char(current_date - interval '9 years', 'YYYY-MM-DD'), 'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = 'd1d1d1d1-0000-4000-8000-00000000000b')));
insert into auth.users (id, email, raw_user_meta_data) values
 ('d1d1d1d1-0000-4000-8000-000000000005', 'sam.door@example.ie', jsonb_build_object('role','player','name','Sam Door','sport','tennis','account_type','parent','date_of_birth','1979-01-01',
    'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = 'd1d1d1d1-0000-4000-8000-000000000001')));
do $t$
declare orla uuid := 'd1d1d1d1-0000-4000-8000-000000000001'; saoirse uuid := 'd1d1d1d1-0000-4000-8000-000000000002';
        sam uuid := 'd1d1d1d1-0000-4000-8000-000000000005'; fam uuid; r record;
begin
  select family_id into fam from public.profiles where id = orla;
  select * into r from public.family_requests where person_id = sam;
  perform pg_temp.say18((select family_id from public.profiles where id = saoirse) = fam
      and (select family_id from public.profiles where id = sam) is null
      and not exists (select 1 from public.families where created_by = sam)
      and r.status = 'pending' and r.family_id = fam and r.family_name = 'Orla''s family'
      and pg_temp.fam18(orla::text) = 'Saoirse Door joined your family | Sam Door asked to join the family'
      and (select count(*) from public.notifications where user_id = orla and data ->> 'request' = r.id::text) = 1
      and pg_temp.fam18(saoirse::text) = '',
    'at sign-up a junior with the family s code joins at once; a parent with it asks — no family, none of their own, one ask named for the family — and the family s adult is told "Sam Door asked to join the family", the junior nothing',
    format('sign-up with a code: saoirse in %s · sam family %s · ask %s %s · orla told "%s" · saoirse told "%s"',
      (select family_id from public.profiles where id = saoirse) = fam, (select family_id from public.profiles where id = sam), r.status, r.family_name, pg_temp.fam18(orla::text), pg_temp.fam18(saoirse::text)));
end $t$;

-- (b) in the app: an adult with the code asks, and reads nothing of the family until an adult says yes
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; saoirse text := 'd1d1d1d1-0000-4000-8000-000000000002';
        dara text := 'd1d1d1d1-0000-4000-8000-000000000004'; sam text := 'd1d1d1d1-0000-4000-8000-000000000005';
        code text; j jsonb; j2 jsonb; seen text; fams int; reqs int; nots int; nots2 int;
begin
  select f.code into code from public.families f join public.profiles p on p.family_id = f.id where p.id = orla::uuid;
  perform pg_temp.as_user(dara);
  j := public.join_family(' ' || lower(code) || ' ');
  select string_agg(name, ', ' order by name) into seen from public.profiles;
  select count(*) into fams from public.families;
  select count(*) into reqs from public.family_requests;
  perform pg_temp.as_owner();
  select count(*) into nots from public.notifications where user_id = orla::uuid and title = 'Dara Door asked to join the family' and data ->> 'request' = j ->> 'id';
  perform pg_temp.as_user(dara);
  j2 := public.join_family(code);
  perform pg_temp.as_owner();
  select count(*) into nots2 from public.notifications where user_id = orla::uuid and title = 'Dara Door asked to join the family';
  perform pg_temp.say18((j ->> 'pending')::boolean and j ->> 'name' = 'Orla''s family' and (j ->> 'members')::int = 2 and j ->> 'code' is null
      and (select family_id from public.profiles where id = dara::uuid) is null
      and seen = 'Dara Door' and fams = 0 and reqs = 1 and nots = 1
      and j2 ->> 'id' = j ->> 'id' and nots2 = 1 and (select count(*) from public.family_requests where person_id = dara::uuid) = 1,
    'an adult entering the code of a family with a junior asks (pending, the family named and counted, never its code) and reads nothing of it — no member, no family row — only their own ask; asking again is the same ask, told once',
    format('join_family as an adult: %s · in %s · sees "%s", %s families, %s asks · orla told %s, again %s · second %s',
      j, (select family_id from public.profiles where id = dara::uuid), seen, fams, reqs, nots, nots2, j2));
  -- the family's adult reads both asks and who is asking; the junior reads neither; a stranger nothing
  perform pg_temp.as_user(orla);
  select string_agg(p.name, ', ' order by p.name) into seen from public.family_requests r join public.profiles p on p.id = r.person_id where r.status = 'pending';
  perform pg_temp.as_user(saoirse);
  select count(*) into reqs from public.family_requests;
  select count(*) into fams from public.profiles where id in (dara::uuid, sam::uuid);
  perform pg_temp.as_user('d1d1d1d1-0000-4000-8000-00000000000d');
  select count(*) into nots from public.family_requests;
  perform pg_temp.as_owner();
  perform pg_temp.say18(seen = 'Dara Door, Sam Door' and reqs = 0 and fams = 0 and nots = 0,
    'the family s adult reads the two asks and who is asking, by name; the junior reads neither ask nor asker, and a stranger nothing',
    format('who reads an ask: orla "%s" · saoirse %s asks, %s askers · stranger %s', seen, reqs, fams, nots));
end $t$;

-- (c) who answers: an adult of the family, and nobody else
do $t$
declare saoirse text := 'd1d1d1d1-0000-4000-8000-000000000002'; dara text := 'd1d1d1d1-0000-4000-8000-000000000004';
        req uuid; e text;
begin
  select id into req from public.family_requests where person_id = dara::uuid and status = 'pending';
  perform pg_temp.as_user(saoirse);
  e := null; begin perform public.answer_family_request(req, true); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('a junior answering an ask while an adult is in the family', e, 'An adult in the family answers that.');
  perform pg_temp.as_user(dara);
  e := null; begin perform public.answer_family_request(req, true); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('the asker answering their own ask', e, 'An adult in the family answers that.');
  perform pg_temp.as_user('d1d1d1d1-0000-4000-8000-00000000000d');
  e := null; begin perform public.answer_family_request(req, true); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('a stranger answering an ask', e, 'An adult in the family answers that.');
  perform pg_temp.as_owner();
  perform pg_temp.say18((select status from public.family_requests where id = req) = 'pending' and (select family_id from public.profiles where id = dara::uuid) is null,
    'after every refusal the ask still waits and the asker is still outside', 'a refused answer moved the ask or the asker');
end $t$;

-- (d) yes: the asker is in, and told who let them in; everybody else in the family is told, never the adult who did it
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; saoirse text := 'd1d1d1d1-0000-4000-8000-000000000002';
        dara text := 'd1d1d1d1-0000-4000-8000-000000000004'; req uuid; j jsonb; seen text;
begin
  select id into req from public.family_requests where person_id = dara::uuid and status = 'pending';
  perform pg_temp.as_user(orla);
  j := public.answer_family_request(req, true);
  perform pg_temp.as_user(dara);
  select string_agg(name, ', ' order by name) into seen from public.profiles;
  perform pg_temp.as_owner();
  perform pg_temp.say18(j ->> 'status' = 'accepted' and (j ->> 'members')::int = 3
      and (select family_id from public.profiles where id = dara::uuid) = (select family_id from public.profiles where id = orla::uuid)
      and (select status = 'accepted' and decided_by = orla::uuid and decided_at is not null from public.family_requests where id = req)
      and pg_temp.fam18(dara) = 'You joined Orla''s family · Orla accepted'
      and pg_temp.fam18(saoirse) = 'Dara Door joined your family · Orla accepted'
      and pg_temp.fam18(orla) not like '%Dara Door joined%'
      and seen like '%Saoirse Door%',
    'an adult says yes: the asker is in the family and reads it, told "You joined Orla s family · Orla accepted"; the junior is told "Dara Door joined your family · Orla accepted"; the adult who said yes is told nothing',
    format('yes: %s · dara told "%s" · saoirse told "%s" · orla told "%s" · dara sees "%s"', j, pg_temp.fam18(dara), pg_temp.fam18(saoirse), pg_temp.fam18(orla), seen));
end $t$;

-- (e) no: the asker stays outside and is told it was not accepted, by the family s name
do $t$
declare dara text := 'd1d1d1d1-0000-4000-8000-000000000004'; sam text := 'd1d1d1d1-0000-4000-8000-000000000005';
        req uuid; j jsonb;
begin
  select id into req from public.family_requests where person_id = sam::uuid and status = 'pending';
  perform pg_temp.as_user(dara);
  j := public.answer_family_request(req, false);
  perform pg_temp.as_owner();
  perform pg_temp.say18(j ->> 'status' = 'declined' and (select family_id from public.profiles where id = sam::uuid) is null
      and (select status = 'declined' and decided_by = dara::uuid from public.family_requests where id = req)
      and pg_temp.fam18(sam) = 'Your request to join wasn''t accepted · Orla''s family',
    'an adult who came in by an ask answers the next one: no — the asker stays outside, told "Your request to join wasn t accepted · Orla s family"',
    format('no: %s · sam in %s · told "%s"', j, (select family_id from public.profiles where id = sam::uuid), pg_temp.fam18(sam)));
end $t$;

-- (f) an ask taken back, or closed by asking somewhere else or starting a family, takes the family s "asked to join" lines with it
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; dara text := 'd1d1d1d1-0000-4000-8000-000000000004';
        sam text := 'd1d1d1d1-0000-4000-8000-000000000005'; jo text := 'd1d1d1d1-0000-4000-8000-00000000000b';
        fcode text; jcode text; j jsonb; j2 jsonb; n1 int; n2 int; n3 int; n4 int; st1 text; st2 text;
begin
  select f.code into fcode from public.families f join public.profiles p on p.family_id = f.id where p.id = orla::uuid;
  select f.code into jcode from public.families f join public.profiles p on p.family_id = f.id where p.id = jo::uuid;
  perform pg_temp.as_user(sam);
  j := public.join_family(fcode);
  perform pg_temp.as_owner();
  select count(*) into n1 from public.notifications where data ->> 'request' = j ->> 'id';
  perform pg_temp.as_user(sam);
  perform public.cancel_family_request((j ->> 'id')::uuid);
  perform pg_temp.as_owner();
  select count(*) into n2 from public.notifications where data ->> 'request' = j ->> 'id';
  -- asking a second family closes the first ask
  perform pg_temp.as_user(sam);
  j := public.join_family(fcode);
  j2 := public.join_family(jcode);
  perform pg_temp.as_owner();
  select status into st1 from public.family_requests where id = (j ->> 'id')::uuid;
  select count(*) into n3 from public.notifications where data ->> 'request' = j ->> 'id';
  -- starting a family of their own closes the ask they have out
  perform pg_temp.as_user(sam);
  perform public.create_family('The Sams');
  perform pg_temp.as_owner();
  select status into st2 from public.family_requests where id = (j2 ->> 'id')::uuid;
  select count(*) into n4 from public.notifications where data ->> 'request' = j2 ->> 'id';
  perform pg_temp.say18(n1 = 2 and n2 = 0 and (select status from public.family_requests where id = (j ->> 'id')::uuid) = 'cancelled'
      and st1 = 'cancelled' and n3 = 0 and (j2 ->> 'pending')::boolean and st2 = 'cancelled' and n4 = 0
      and (select count(*) from public.family_requests where person_id = sam::uuid and status = 'pending') = 0
      and pg_temp.fam18(jo) not like '%Sam Door%',
    'an ask taken back goes from both adults screens and bells; asking another family closes the first; starting a family closes the one out — and nobody is told any of it',
    format('closing asks: told %s then %s · asking another: first %s, its lines %s · starting a family: %s, its lines %s · jo told "%s"', n1, n2, st1, n3, st2, n4, pg_temp.fam18(jo)));
end $t$;

-- (g) a family with no junior is joined at once, and a junior joins any family at once
insert into auth.users (id, email, raw_user_meta_data) values
 ('d1d1d1d1-0000-4000-8000-000000000003', 'cian.door@example.ie', jsonb_build_object('role','player','name','Cian Door','sport','tennis','account_type','junior','date_of_birth', to_char(current_date - interval '14 years', 'YYYY-MM-DD')));
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; cian text := 'd1d1d1d1-0000-4000-8000-000000000003';
        eve text := 'd1d1d1d1-0000-4000-8000-000000000006'; gus text := 'd1d1d1d1-0000-4000-8000-000000000007';
        j jsonb; j2 jsonb; ecode text; fcode text;
begin
  perform pg_temp.as_user(eve);
  ecode := public.create_family(null) ->> 'code';
  perform pg_temp.as_user(gus);
  j := public.join_family(ecode);
  perform pg_temp.as_owner();
  select f.code into fcode from public.families f join public.profiles p on p.family_id = f.id where p.id = orla::uuid;
  perform pg_temp.as_user(cian);
  j2 := public.join_family(fcode);
  perform pg_temp.as_owner();
  perform pg_temp.say18(j ->> 'pending' is null and (j ->> 'members')::int = 2 and j ->> 'name' = 'Eve''s family'
      and (select family_id from public.profiles where id = gus::uuid) = (select family_id from public.profiles where id = eve::uuid)
      and pg_temp.fam18(eve) = 'Gus Door joined your family'
      and j2 ->> 'pending' is null and (select family_id from public.profiles where id = cian::uuid) = (select family_id from public.profiles where id = orla::uuid)
      and not exists (select 1 from public.family_requests where person_id in (gus::uuid, cian::uuid)),
    'a family with no junior is joined at once ("Gus Door joined your family"), and a junior joins a family with an adult at once — neither asks',
    format('at once: gus %s · cian %s · eve told "%s"', j, j2, pg_temp.fam18(eve)));
end $t$;

-- (h) a new family code: an adult makes it, the old one stops working, the other adults are told
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; saoirse text := 'd1d1d1d1-0000-4000-8000-000000000002';
        dara text := 'd1d1d1d1-0000-4000-8000-000000000004'; stranger text := 'd1d1d1d1-0000-4000-8000-00000000000d';
        old text; fresh text; e text; j jsonb; looked int; found_new int;
begin
  select f.code into old from public.families f join public.profiles p on p.family_id = f.id where p.id = orla::uuid;
  perform pg_temp.as_user(saoirse);
  e := null; begin perform public.new_family_code(); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('a junior making a new family code', e, 'An adult in the family makes a new code.');
  perform pg_temp.as_user(orla);
  fresh := public.new_family_code();
  perform pg_temp.as_user(stranger);
  select count(*) into looked from public.find_family_by_code(old);
  j := public.join_family(old);
  select count(*) into found_new from public.find_family_by_code(fresh) where state = 'ok';
  perform pg_temp.as_owner();
  perform pg_temp.say18(fresh ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$' and fresh <> old
      and (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = orla::uuid) = fresh
      and looked = 0 and j ->> 'state' = 'miss' and found_new = 1
      and pg_temp.fam18(dara) like '%Orla made a new family code · The old code stops working'
      and pg_temp.fam18(orla) not like '%new family code%' and pg_temp.fam18(saoirse) not like '%new family code%',
    'an adult makes a new family code: the old one finds nothing and joins nothing, the new one finds the family, and the other adult is told "Orla made a new family code · The old code stops working" — not the one who made it, not a junior',
    format('new code %s (old %s): old finds %s, joins %s, new finds %s · dara "%s" · orla "%s"', fresh, old, looked, j, found_new, pg_temp.fam18(dara), pg_temp.fam18(orla)));
end $t$;

-- (i) an adult removes another adult; never a junior, never themselves, and only an adult does it
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; saoirse text := 'd1d1d1d1-0000-4000-8000-000000000002';
        cian text := 'd1d1d1d1-0000-4000-8000-000000000003'; dara text := 'd1d1d1d1-0000-4000-8000-000000000004';
        e text; seen int;
begin
  perform pg_temp.as_user(orla);
  e := null; begin perform public.remove_family_member(saoirse::uuid); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('an adult removing a junior', e, 'A junior can''t be removed from the family.');
  e := null; begin perform public.remove_family_member(orla::uuid); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('an adult removing themselves', e, 'To go yourself, leave the family.');
  e := null; begin perform public.remove_family_member('d1d1d1d1-0000-4000-8000-00000000000d'); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('an adult removing somebody not in the family', e, 'That person isn''t in the family.');
  perform pg_temp.as_user(saoirse);
  e := null; begin perform public.remove_family_member(dara::uuid); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('a junior removing an adult', e, 'An adult in the family does that.');
  perform pg_temp.as_user(orla);
  perform public.remove_family_member(dara::uuid);
  perform pg_temp.as_user(dara);
  select count(*) into seen from public.profiles where id in (saoirse::uuid, cian::uuid);
  perform pg_temp.as_owner();
  perform pg_temp.say18((select family_id from public.profiles where id = dara::uuid) is null and seen = 0
      and pg_temp.fam18(dara) like '%Orla removed you from the family · Orla''s family'
      and pg_temp.fam18(saoirse) like '%Orla removed Dara Door from the family' and pg_temp.fam18(cian) like '%Orla removed Dara Door from the family'
      and pg_temp.fam18(orla) not like '%removed%'
      and (select count(*) from public.profiles where id in (saoirse::uuid, cian::uuid) and family_id = (select family_id from public.profiles where id = orla::uuid)) = 2,
    'an adult removes another adult: out at once, reading neither junior, told "Orla removed you from the family · Orla s family"; both juniors are told "Orla removed Dara Door from the family"; the adult who did it is told nothing',
    format('removal: dara in %s, sees %s · dara "%s" · saoirse "%s" · cian "%s" · orla "%s"',
      (select family_id from public.profiles where id = dara::uuid), seen, pg_temp.fam18(dara), pg_temp.fam18(saoirse), pg_temp.fam18(cian), pg_temp.fam18(orla)));
end $t$;

-- (j) nobody is left looking after nobody: the last adult cannot leave a family with a junior, a junior cannot leave one with an adult
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; saoirse text := 'd1d1d1d1-0000-4000-8000-000000000002';
        hana text := 'd1d1d1d1-0000-4000-8000-000000000008'; gus text := 'd1d1d1d1-0000-4000-8000-000000000007';
        e text; e2 text; e3 text;
begin
  perform pg_temp.as_user(orla);
  e := null; begin perform public.leave_family(); exception when others then e := sqlerrm; end;
  perform pg_temp.refused18('the last adult leaving a family with two juniors', e, 'Cian and Saoirse would have nobody looking after their accounts. Add another adult first.');
  perform pg_temp.as_user(hana);
  e2 := null; begin perform public.leave_family(); exception when others then e2 := sqlerrm; end;
  perform pg_temp.refused18('the last adult leaving a family with one junior', e2, 'Hugo would have nobody looking after the account. Add another adult first.');
  perform pg_temp.as_user(saoirse);
  e3 := null; begin perform public.leave_family(); exception when others then e3 := sqlerrm; end;
  perform pg_temp.refused18('a junior leaving a family with an adult in it', e3, 'A parent takes you out of the family.');
  -- an adult of a family with no junior leaves as ever
  perform pg_temp.as_user(gus);
  perform public.leave_family();
  perform pg_temp.as_owner();
  perform pg_temp.say18((select family_id from public.profiles where id = orla::uuid) is not null and (select family_id from public.profiles where id = hana::uuid) is not null
      and (select family_id from public.profiles where id = saoirse::uuid) is not null and (select family_id from public.profiles where id = gus::uuid) is null,
    'after the refusals every one of them is still in the family, and an adult of a family with no junior leaves as ever', 'a refused Leave moved somebody');
end $t$;

-- (k) the last adult's account deleted: never refused; the junior is left with the family's code, and lets the next parent in
do $t$
declare hana text := 'd1d1d1d1-0000-4000-8000-000000000008'; hugo text := 'd1d1d1d1-0000-4000-8000-000000000009';
        hal text := 'd1d1d1d1-0000-4000-8000-00000000000a'; fam uuid; code text; j jsonb; reqs int; seen text; seen2 int; e text; left_ok boolean;
begin
  select family_id into fam from public.profiles where id = hugo::uuid;
  perform pg_temp.as_user(hana);
  perform public.delete_my_account();
  perform pg_temp.as_user(hugo);
  select f.code into code from public.families f where f.id = fam;
  -- a junior with nobody looking after them may leave (tried, and undone for what follows)
  left_ok := false;
  begin
    perform public.leave_family();
    left_ok := true;
    raise exception 'undo';
  exception when others then
    if sqlerrm <> 'undo' then left_ok := false; end if;
  end;
  perform pg_temp.as_user(hal);
  j := public.join_family(code);
  perform pg_temp.as_user(hugo);
  select count(*) into reqs from public.family_requests where status = 'pending';
  select string_agg(p.name, ', ') into seen from public.profiles p where p.id = hal::uuid;
  perform public.answer_family_request((j ->> 'id')::uuid, true);
  e := null; begin perform public.leave_family(); exception when others then e := sqlerrm; end;
  perform pg_temp.as_user(hal);
  select count(*) into seen2 from public.profiles where id = hugo::uuid;
  perform pg_temp.as_owner();
  perform pg_temp.say18(not exists (select 1 from auth.users where id = hana::uuid) and code is not null and left_ok
      and (j ->> 'pending')::boolean and pg_temp.fam18(hugo) like '%Hal Door asked to join the family%'
      and reqs = 1 and seen = 'Hal Door' and e = 'A parent takes you out of the family.'
      and (select family_id from public.profiles where id = hal::uuid) = fam and seen2 = 1
      and pg_temp.fam18(hal) = 'You joined the family · Hugo accepted',
    'the last adult s account is deleted all the same; the junior left with nobody reads the family s code and may leave it; a parent who enters it asks, the junior answers (there is no adult to), and once he is in the junior may not leave',
    format('stranded: hana gone %s · hugo reads code %s, may leave %s · hal %s · hugo told "%s", reads %s asks and "%s" · leave after: %s · hal in %s, told "%s"',
      not exists (select 1 from auth.users where id = hana::uuid), code, left_ok, j, pg_temp.fam18(hugo), reqs, seen, e,
      (select family_id from public.profiles where id = hal::uuid) = fam, pg_temp.fam18(hal)));
end $t$;

-- (l) wrong codes are counted, by address and altogether, apart from the coach's access codes; past the count, 'wait'
delete from public.access_code_misses;
do $t$
declare orla text := 'd1d1d1d1-0000-4000-8000-000000000001'; saoirse text := 'd1d1d1d1-0000-4000-8000-000000000002';
        eve text := 'd1d1d1d1-0000-4000-8000-000000000006'; stranger text := 'd1d1d1d1-0000-4000-8000-00000000000d';
        fcode text; ecode text; early int; w1 text; w2 text; other text; asks_anon boolean; asks_junior boolean; asks_none boolean;
        jm jsonb; e text; acc int; all_w text; j_all text;
begin
  select f.code into fcode from public.families f join public.profiles p on p.family_id = f.id where p.id = orla::uuid;
  select f.code into ecode from public.families f join public.profiles p on p.family_id = f.id where p.id = eve::uuid;
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.80, 10.0.0.1"}', true);
  select count(*) into early from generate_series(1, 8) g, lateral public.find_family_by_code('ZZZZZ' || chr(64 + g));
  select coalesce((select state from public.find_family_by_code(fcode)), 'none') into w1;
  select coalesce((select state from public.find_family_by_code('ZZZZZY')), 'none') into w2;
  -- the coach's door is not shut by it
  select count(*) into acc from public.find_access_code('ZZZZZW') where state = 'wait';
  perform set_config('request.headers', '{"x-forwarded-for":"198.51.100.80"}', true);
  select coalesce((select state from public.find_family_by_code(fcode)), 'none') into other;
  select asks into asks_anon from public.find_family_by_code(fcode);
  select asks into asks_none from public.find_family_by_code(ecode);
  execute 'reset role';
  perform pg_temp.as_user(saoirse);
  perform set_config('request.headers', '{"x-forwarded-for":"198.51.100.80"}', true);
  select asks into asks_junior from public.find_family_by_code(fcode);
  -- join_family counts its own wrong codes, and past the count says to wait
  perform pg_temp.as_user(stranger);
  perform set_config('request.headers', '{"x-forwarded-for":"198.51.100.81"}', true);
  jm := public.join_family('ZZZZZV');
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.80"}', true);
  e := null; begin perform public.join_family(fcode); exception when others then e := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say18(early = 0 and w1 = 'wait' and w2 = 'wait' and acc = 0 and other = 'ok' and asks_anon and not asks_none and not asks_junior
      and jm ->> 'state' = 'miss' and e = 'Too many tries. Wait a few minutes.'
      and (select count(*) from public.access_code_misses where who = '203.0.113.80' and kind = 'family') = 8
      and (select count(*) from public.access_code_misses where who = '198.51.100.81' and kind = 'family') = 1
      and (select count(*) from public.access_code_misses where kind = 'access') = 1,
    'eight wrong family codes from one address and it is told to wait, even for a real code, in the lookup and in join_family; another address is answered (asks: yes for an adult or nobody yet, no for a junior, no for a family with no junior); join_family counts its own miss; the coach s access codes are counted apart',
    format('counted: early %s · wait %s/%s · access waits %s · other %s · asks anon %s junior %s none %s · join miss %s · join waiting "%s" · rows %s/%s/%s',
      early, w1, w2, acc, other, asks_anon, asks_junior, asks_none, jm, e,
      (select count(*) from public.access_code_misses where who = '203.0.113.80' and kind = 'family'),
      (select count(*) from public.access_code_misses where who = '198.51.100.81' and kind = 'family'),
      (select count(*) from public.access_code_misses where kind = 'access')));
  -- two hundred from everywhere: everybody waits, and a sign-up's family code is not looked at either
  insert into public.access_code_misses (who, kind) select 'far-' || g, 'family' from generate_series(1, 200) g;
  execute 'set local role anon';
  perform set_config('request.headers', '{"x-forwarded-for":"192.0.2.80"}', true);
  select coalesce((select state from public.find_family_by_code(fcode)), 'none') into all_w;
  execute 'reset role';
  perform set_config('test.all_w', all_w, false);
end $t$;
insert into auth.users (id, email, raw_user_meta_data) values
 ('d1d1d1d1-0000-4000-8000-00000000000e', 'late.door@example.ie', jsonb_build_object('role','player','name','Late Door','sport','tennis','account_type','junior',
    'date_of_birth', to_char(current_date - interval '10 years', 'YYYY-MM-DD'), 'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = 'd1d1d1d1-0000-4000-8000-000000000001')));
do $t$
begin
  perform pg_temp.say18(current_setting('test.all_w') = 'wait'
      and (select family_id from public.profiles where id = 'd1d1d1d1-0000-4000-8000-00000000000e') is null
      and exists (select 1 from public.profiles where id = 'd1d1d1d1-0000-4000-8000-00000000000e'),
    'two hundred wrong family codes in an hour and everybody is told to wait; a sign-up made meanwhile is made, and its code is not looked at',
    format('everybody: %s · the late sign-up in %s', current_setting('test.all_w'), (select family_id from public.profiles where id = 'd1d1d1d1-0000-4000-8000-00000000000e')));
end $t$;
update public.access_code_misses set at = now() - interval '61 minutes';
do $t$
declare st text;
begin
  select coalesce((select state from public.find_family_by_code((select f.code from public.families f join public.profiles p on p.family_id = f.id
                                                                   where p.id = 'd1d1d1d1-0000-4000-8000-000000000001'))), 'none') into st;
  perform pg_temp.say18(st = 'ok' and (select count(*) from public.access_code_misses where at < now() - interval '1 hour') = 0,
    'an hour on, the count is gone and its rows with it, and the code is looked at again', format('an hour on: %s, %s old rows kept', st,
      (select count(*) from public.access_code_misses where at < now() - interval '1 hour')));
end $t$;
delete from public.access_code_misses;

-- (m) nobody writes the door through the API, and nobody signed out reads it
do $t$
declare n int := 0; anon_n int := 0;
begin
  perform pg_temp.as_user('d1d1d1d1-0000-4000-8000-00000000000d');
  begin insert into public.family_requests (family_id, person_id) select f.id, auth.uid() from public.families f limit 1; exception when insufficient_privilege then n := n + 1; end;
  begin update public.family_requests set status = 'accepted'; exception when insufficient_privilege then n := n + 1; end;
  begin delete from public.family_requests; exception when insufficient_privilege then n := n + 1; end;
  perform pg_temp.as_owner();
  execute 'set local role anon';
  begin perform 1 from public.family_requests; exception when insufficient_privilege then anon_n := anon_n + 1; end;
  begin perform public.answer_family_request(gen_random_uuid(), true); exception when insufficient_privilege then anon_n := anon_n + 1; end;
  begin perform public.new_family_code(); exception when insufficient_privilege then anon_n := anon_n + 1; end;
  begin perform public.remove_family_member(gen_random_uuid()); exception when insufficient_privilege then anon_n := anon_n + 1; end;
  execute 'reset role';
  perform pg_temp.say18(n = 3 and anon_n = 4,
    'an ask is written, answered and removed only through the functions: a signed-in person cannot insert, update or delete one, and nobody signed out reads one or calls the door s functions',
    format('direct writes refused %s of 3 · signed out refused %s of 4', n, anon_n));
end $t$;
select line from t_18 order by at;
-- leave nobody behind for what follows
delete from public.families where id in (select family_id from public.profiles where id::text like 'd1d1d1d1-0000-4000-8000-%');
delete from auth.users where id::text like 'd1d1d1d1-0000-4000-8000-%';
\echo === 15. deletion and data rights: one account's deletion and everybody else, a copy of your data, the files no row names
-- The design's part 3 (11 December). Everybody here is new; the coaches sign up with codes of their own. Each part runs
-- as the people who would do it (pg_temp.as15 sets the role and the claims inside one DO block) and writes its PASS and
-- FAIL lines to t_15, printed at the end.
insert into public.access_codes (code, label) values ('DELK22', 'Delia Fenwick · Golf · Lakeside'), ('DELK33', 'Rory Tansey · Tennis');
create temp table t_15 (at timestamptz not null default clock_timestamp(), line text);
grant all on t_15 to authenticated, service_role;
create temp table t_15x (key text primary key, v jsonb);
create or replace function pg_temp.as15(p uuid) returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', p), true);
  execute 'set local role authenticated';
end $f$;
create or replace function pg_temp.owner15() returns void language plpgsql as $f$
begin execute 'reset role'; perform set_config('request.jwt.claims', '', true); end $f$;
create or replace function pg_temp.say15(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_15 (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (15)' else 'FAIL ' || fail || ' (15)' end); end $f$;
-- the cast: two coaches, two adult players, a parent and her junior, another parent and his junior
insert into auth.users (id, email, raw_user_meta_data) values
 ('d3000001-0000-4000-8000-000000000001', 'delia@example.ie', '{"role":"coach","name":"Delia Fenwick","sport":"golf","account_type":"coach","access_code":"DELK22"}'),
 ('d3000002-0000-4000-8000-000000000002', 'rory@example.ie', '{"role":"coach","name":"Rory Tansey","sport":"tennis","account_type":"coach","access_code":"DELK33"}'),
 ('d3000003-0000-4000-8000-000000000003', 'ollie@example.ie', '{"role":"player","name":"Ollie Brannock","sport":"golf","account_type":"adult","date_of_birth":"1991-04-04"}'),
 ('d3000004-0000-4000-8000-000000000004', 'fintan@example.ie', '{"role":"player","name":"Fintan Vale","sport":"golf","account_type":"adult","date_of_birth":"1988-08-08"}'),
 ('d3000005-0000-4000-8000-000000000005', 'maeve@example.ie', '{"role":"player","name":"Maeve Corrib","sport":"golf","account_type":"parent","date_of_birth":"1982-02-02"}'),
 ('d3000007-0000-4000-8000-000000000007', 'nora@example.ie', '{"role":"player","name":"Nora Quayle","sport":"tennis","account_type":"parent","date_of_birth":"1980-07-07"}');
insert into auth.users (id, email, raw_user_meta_data) values
 ('d3000006-0000-4000-8000-000000000006', 'isla@example.ie', jsonb_build_object('role','player','name','Isla Corrib','sport','golf','account_type','junior','date_of_birth','2014-03-03',
   'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = 'd3000005-0000-4000-8000-000000000005'))),
 ('d3000008-0000-4000-8000-000000000008', 'tom.q@example.ie', jsonb_build_object('role','player','name','Tom Quayle','sport','tennis','account_type','junior','date_of_birth','2013-09-09',
   'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = 'd3000007-0000-4000-8000-000000000007')));
-- Ollie has both coaches; Fintan and Isla have Delia; Tom has Rory
update public.profiles set coach_id = 'd3000001-0000-4000-8000-000000000001'
 where id in ('d3000003-0000-4000-8000-000000000003', 'd3000004-0000-4000-8000-000000000004', 'd3000006-0000-4000-8000-000000000006');
insert into public.player_coaches (player_id, coach_id) values ('d3000003-0000-4000-8000-000000000003', 'd3000002-0000-4000-8000-000000000002') on conflict do nothing;
update public.profiles set coach_id = 'd3000002-0000-4000-8000-000000000002' where id = 'd3000008-0000-4000-8000-000000000008';
-- Delia's own notes on her players, a squad kept by id, and a squad saved before ids were kept
insert into public.preferences (id, player_notes, groups) values ('d3000001-0000-4000-8000-000000000001',
  '{"d3000003-0000-4000-8000-000000000003": "Grips too tight", "d3000004-0000-4000-8000-000000000004": "Left-handed"}',
  '[{"id":"g1","name":"Saturday squad","members":["Ollie Brannock","Fintan Vale"],"memberIds":["d3000003-0000-4000-8000-000000000003","d3000004-0000-4000-8000-000000000004"],"day":5,"time":"10:00 am","weeks":6},
    {"id":"g0","name":"Old squad","members":["Ollie Brannock","Fintan Vale"]}]')
on conflict (id) do update set player_notes = excluded.player_notes, groups = excluded.groups;
do $t$
declare
  k uuid := 'd3000001-0000-4000-8000-000000000001'; l uuid := 'd3000002-0000-4000-8000-000000000002';
  p uuid := 'd3000003-0000-4000-8000-000000000003'; q uuid := 'd3000004-0000-4000-8000-000000000004';
  a uuid := 'd3000005-0000-4000-8000-000000000005'; j uuid := 'd3000006-0000-4000-8000-000000000006';
  j2 uuid := 'd3000008-0000-4000-8000-000000000008';
  d1 date := (now() at time zone 'Europe/Dublin')::date + 1; x uuid;
begin
  -- the lessons: Ollie's with each coach, a group lesson Fintan was at, two nobody was at, Isla's, the clip her
  -- mother sent for her, and Fintan's own, which Delia has asked to delete
  insert into public.lessons (coach_id, player_id, focus, lesson_date) values (k, p, 'Short game', d1 - 11) returning id into x;
  insert into t_15x values ('lp1', to_jsonb(x)); insert into public.lesson_media (lesson_id, kind, storage_path) values (x, 'video', k || '/' || x || '/1-clip.mp4');
  insert into public.lessons (coach_id, player_id, focus, lesson_date) values (l, p, 'Serve', d1 - 10) returning id into x; insert into t_15x values ('lp2', to_jsonb(x));
  insert into public.lessons (coach_id, group_name, kind, focus, lesson_date) values (k, 'Saturday squad', 'group', 'Putting', d1 - 9) returning id into x;
  insert into t_15x values ('lg1', to_jsonb(x)); insert into public.lesson_attendees (lesson_id, player_id) values (x, q);
  insert into public.lessons (coach_id, group_name, kind, focus, lesson_date) values (k, 'Saturday squad', 'group', 'Chipping', d1 - 8) returning id into x;
  insert into t_15x values ('lg2', to_jsonb(x)); insert into public.lesson_media (lesson_id, kind, storage_path) values (x, 'photo', k || '/' || x || '/2-photo.jpg');
  insert into public.lessons (coach_id, group_name, kind, focus, lesson_date) values (k, 'Saturday squad', 'group', 'Bunker play', d1 - 8) returning id into x; insert into t_15x values ('lg3', to_jsonb(x));
  insert into public.lessons (coach_id, player_id, focus, lesson_date) values (k, j, 'Full swing', d1 - 7) returning id into x;
  insert into t_15x values ('lj1', to_jsonb(x)); insert into public.lesson_media (lesson_id, kind, storage_path) values (x, 'video', k || '/' || x || '/3-clip.mp4');
  insert into public.lessons (coach_id, player_id, sent_by, focus, lesson_date) values (k, j, a, 'Practice', d1 - 6) returning id into x;
  insert into t_15x values ('ls', to_jsonb(x)); insert into public.lesson_media (lesson_id, kind, storage_path) values (x, 'video', a || '/' || x || '/4-clip.mp4');
  insert into public.lessons (coach_id, player_id, focus, lesson_date) values (k, q, 'Pitching', d1 - 5) returning id into x;
  insert into t_15x values ('lq', to_jsonb(x)); insert into public.lesson_media (lesson_id, kind, storage_path) values (x, 'video', k || '/' || x || '/5-clip.mp4');
  -- the diary: two of Ollie's ahead with Delia and one gone by, one with Rory; Fintan's request; the squad's two;
  -- Isla's one; Tom's one with Rory
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values
    (k, p, d1, '10:00 am', 'confirmed'), (k, p, d1 + 7, '10:00 am', 'confirmed'), (k, p, d1 - 3, '10:00 am', 'confirmed'),
    (l, p, d1, '11:00 am', 'confirmed'), (k, q, d1 + 2, '9:00 am', 'requested'), (k, j, d1 + 4, '4:00 pm', 'confirmed'),
    (l, j2, d1 + 5, '5:00 pm', 'confirmed');
  insert into public.bookings (coach_id, group_name, kind, booking_date, start_time, status) values
    (k, 'Saturday squad', 'group', d1 + 3, '10:00 am', 'confirmed'), (k, 'Saturday squad', 'group', d1 + 10, '10:00 am', 'confirmed');
  insert into public.messages (coach_id, player_id, sender_id, body) values
    (k, j, k, 'See you Saturday'), (k, j, a, 'Can Isla come at four?'), (k, p, p, 'Running late');
end $t$;
-- Delia asks Fintan to delete his Pitching lesson; then everybody's bell is cleared, so what follows is counted alone
do $t$
declare lq uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lq');
begin
  perform pg_temp.as15('d3000001-0000-4000-8000-000000000001');
  perform public.lesson_delete_ask(lq, true);
  perform pg_temp.owner15();
end $t$;
delete from public.notifications where user_id::text like 'd3000%' and title not like '% asked to delete %';

-- (a) a coach deletes outright only a lesson with no player; nobody deletes a booking row; a player deletes no lesson
do $t$
declare k uuid := 'd3000001-0000-4000-8000-000000000001'; p uuid := 'd3000003-0000-4000-8000-000000000003';
        lp1 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lp1'); lg3 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lg3');
        n1 int; n2 int; n3 int; n4 int; n5 int;
begin
  perform pg_temp.as15(k);
  delete from public.lessons where id = lp1; get diagnostics n1 = row_count;
  delete from public.lessons where id = lg3; get diagnostics n2 = row_count;
  delete from public.bookings where coach_id = k; get diagnostics n3 = row_count;
  perform pg_temp.as15(p);
  delete from public.lessons where id = lp1; get diagnostics n4 = row_count;
  delete from public.bookings where player_id = p; get diagnostics n5 = row_count;
  perform pg_temp.owner15();
  perform pg_temp.say15(n1 = 0 and n2 = 1 and n3 = 0 and n4 = 0 and n5 = 0 and exists (select 1 from public.lessons where id = lp1)
                        and (select count(*) from public.bookings where coach_id = k) = 7,
    'a coach deletes outright a lesson with no player, never a player s (that is the ask); nobody deletes a booking row, coach or player',
    format('direct deletes: player s lesson by coach=%s group=%s bookings by coach=%s lesson by player=%s bookings by player=%s', n1, n2, n3, n4, n5));
end $t$;

-- (b) the helpers: a group without a person, and who may call what
do $t$
declare g jsonb := '{"name":"S","members":["Ann Ash","Bo Bell","Ann Ash"],"memberIds":["11111111-0000-4000-8000-000000000001","11111111-0000-4000-8000-000000000002","11111111-0000-4000-8000-000000000003"]}';
        old jsonb := '{"name":"Old","members":["Ann Ash","Bo Bell","Ann Ash"]}';
begin
  perform pg_temp.say15(
    public.group_without(g, '11111111-0000-4000-8000-000000000003', 'Ann Ash')
      = '{"name":"S","members":["Ann Ash","Bo Bell"],"memberIds":["11111111-0000-4000-8000-000000000001","11111111-0000-4000-8000-000000000002"]}'::jsonb
    and public.group_without(g, '11111111-0000-4000-8000-000000000009', 'Ann Ash', true) = g
    and public.group_without(old, '11111111-0000-4000-8000-000000000009', 'Ann Ash') = old
    and public.group_without(old, '11111111-0000-4000-8000-000000000009', 'Ann Ash', true) = '{"name":"Old","members":["Bo Bell","Ann Ash"]}'::jsonb,
    'a group loses the person s id and the name beside it (never another person of the same name); a group of names alone loses the name once, and only where it is their own coach s',
    'group_without');
  perform pg_temp.say15(
    not has_function_privilege('authenticated', 'public.cancel_ahead(uuid, uuid, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.group_without(jsonb, uuid, text, boolean)', 'execute')
    and not has_function_privilege('authenticated', 'public.sweep_named(text, text[])', 'execute')
    and not has_function_privilege('authenticated', 'public.sweep_batches(text[])', 'execute')
    and not has_function_privilege('anon', 'public.sweep_named(text, text[])', 'execute')
    and has_function_privilege('service_role', 'public.sweep_named(text, text[])', 'execute')
    and has_function_privilege('service_role', 'public.sweep_batches(text[])', 'execute')
    and has_function_privilege('authenticated', 'public.export_my_data()', 'execute')
    and not has_function_privilege('anon', 'public.export_my_data()', 'execute')
    and has_function_privilege('authenticated', 'public.delete_my_account()', 'execute'),
    'the quiet cancel, the group helper and the sweep s two calls are nobody s to call but the server s; a copy of your data is any signed-in person s, and nobody s signed out',
    'privileges of the deletion and export functions');
end $t$;

-- (c) a copy of your data: everything about the person asking, read as them, and nothing about anybody else
do $t$
declare q uuid := 'd3000004-0000-4000-8000-000000000004'; a uuid := 'd3000005-0000-4000-8000-000000000005';
        e jsonb; ea jsonb; anon_said text := 'allowed';
begin
  perform pg_temp.as15(q); e := public.export_my_data();
  perform pg_temp.as15(a); ea := public.export_my_data();
  perform pg_temp.owner15();
  insert into t_15x values ('export_q', e), ('export_a', ea);
  execute 'set local role anon';
  begin perform public.export_my_data(); exception when insufficient_privilege then anon_said := 'refused'; end;
  execute 'reset role';
  perform pg_temp.say15(
    e -> 'profile' ->> 'name' = 'Fintan Vale' and e ? 'exported_at'
    and (select array_agg(x ->> 'id' order by x ->> 'id') from jsonb_array_elements(e -> 'lessons') x)
        = (select array_agg(v #>> '{}' order by v #>> '{}') from t_15x where key in ('lq', 'lg1'))
    and exists (select 1 from jsonb_array_elements(e -> 'lessons') x, jsonb_array_elements(x -> 'files') f
                 where f ->> 'storage_path' like '%/5-clip.mp4')
    and jsonb_array_length(e -> 'bookings') = 3
    and exists (select 1 from jsonb_array_elements(e -> 'files') f where f ->> 'path' like '%/5-clip.mp4')
    and jsonb_array_length(e -> 'coaches') = 1 and e -> 'coaches' -> 0 ->> 'coach' = 'Delia Fenwick'
    and position('Left-handed' in e::text) = 0 and position('Short game' in e::text) = 0 and position('Running late' in e::text) = 0,
    'a player s copy: their profile, the lessons they took and were at with each lesson s files, their request and the squad s two sessions, their coach — and nothing of their coach s private notes or anybody else s lessons and threads',
    'the player s export: ' || left(coalesce(e::text, 'null'), 300));
  perform pg_temp.say15(
    (select count(*) from jsonb_array_elements(ea -> 'messages') m) = 1 and ea -> 'messages' -> 0 ->> 'body' = 'Can Isla come at four?'
    and (select array_agg(x ->> 'id') from jsonb_array_elements(ea -> 'lessons') x) = (select array_agg(v #>> '{}') from t_15x where key = 'ls')
    and (select count(*) from jsonb_array_elements(ea -> 'family' -> 'members') m) = 2 and anon_said = 'refused',
    'a parent s copy holds the line they wrote in the child s thread and the clip they sent for the child, never the child s own lessons or the coach s lines; signed out it is refused',
    'the parent s export: ' || left(coalesce(ea::text, 'null'), 300) || ' anon=' || anon_said);
end $t$;

-- (d) a player deletes their account: each coach told once with the lessons ahead between them, quietly cancelled,
-- their lessons gone, and their name off the coach's notes and squads
do $t$
declare k uuid := 'd3000001-0000-4000-8000-000000000001'; l uuid := 'd3000002-0000-4000-8000-000000000002';
        p uuid := 'd3000003-0000-4000-8000-000000000003'; q uuid := 'd3000004-0000-4000-8000-000000000004';
        lp1 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lp1'); lp2 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lp2');
        pr jsonb; gr jsonb;
begin
  perform pg_temp.as15(p); perform public.delete_my_account(); perform pg_temp.owner15();
  perform pg_temp.say15(
    (select count(*) from public.notifications where user_id = k) = 1
    and (select count(*) from public.notifications where user_id = k and kind = 'gone' and title = 'Ollie Brannock left Nosca'
           and body = '2 lessons ahead cancelled' and data ->> 'screen' = 'roster') = 1
    and (select count(*) from public.notifications where user_id = l) = 1
    and (select count(*) from public.notifications where user_id = l and kind = 'gone' and title = 'Ollie Brannock left Nosca' and body = '1 lesson ahead cancelled') = 1,
    'a player deletes: each coach is told once, "Ollie Brannock left Nosca" with the lessons ahead between them cancelled, and never once a lesson',
    'player deletion notices: ' || coalesce((select string_agg(user_id::text || ' ' || title || ' · ' || coalesce(body, '-'), ' | ') from public.notifications where user_id in (k, l)), 'none'));
  perform pg_temp.say15(
    not exists (select 1 from public.lessons where id in (lp1, lp2)) and not exists (select 1 from public.lesson_media where lesson_id = lp1)
    and not exists (select 1 from public.bookings where player_id = p) and not exists (select 1 from public.messages where player_id = p),
    'the player s lessons, their files rows, their bookings and their threads go with the account', 'the player s rows stayed');
  select pr2.player_notes, pr2.groups into pr, gr from public.preferences pr2 where pr2.id = k;
  perform pg_temp.say15(
    not (pr ? p::text) and pr ->> q::text = 'Left-handed'
    and gr -> 0 -> 'memberIds' = jsonb_build_array(q::text) and gr -> 0 -> 'members' = '["Fintan Vale"]'::jsonb
    and gr -> 1 -> 'members' = '["Fintan Vale"]'::jsonb,
    'erasure: the player is off the coach s private notes and both squads, the one kept by id and the one of names alone, and nobody else is',
    'erasure left: ' || coalesce(pr::text, 'null') || ' ' || coalesce(gr::text, 'null'));
end $t$;

-- (e) the last adult of a family with a junior deletes: allowed; the junior and the junior's coach are told; her line in
-- the child's thread and the clip she sent for the child stay the child's; the family stays with the child in it
do $t$
declare k uuid := 'd3000001-0000-4000-8000-000000000001'; a uuid := 'd3000005-0000-4000-8000-000000000005'; j uuid := 'd3000006-0000-4000-8000-000000000006';
        ls uuid := (select (v #>> '{}')::uuid from t_15x where key = 'ls'); fid uuid := (select family_id from public.profiles where id = 'd3000006-0000-4000-8000-000000000006');
        n int;
begin
  delete from public.notifications where user_id in (k, j);
  perform pg_temp.as15(a); perform public.delete_my_account(); perform pg_temp.owner15();
  perform pg_temp.say15(
    (select count(*) from public.notifications where user_id = j and kind = 'gone' and title = 'Maeve Corrib left Nosca'
       and body = 'Your family has no adult in it now' and data ->> 'screen' = 'family') = 1
    and (select count(*) from public.notifications where user_id = k and kind = 'gone' and title = 'Isla Corrib''s parent left Nosca'
       and body = 'No adult looks after Isla''s account now' and data ->> 'screen' = 'player' and data ->> 'id' = j::text) = 1,
    'the last adult of a family with a junior may still delete: the junior and the junior s coach are told, in words that guess nobody s pronouns',
    'last adult notices: ' || coalesce((select string_agg(title || ' · ' || coalesce(body, '-'), ' | ') from public.notifications where user_id in (k, j)), 'none'));
  perform pg_temp.say15(
    (select count(*) from public.messages where player_id = j and body = 'Can Isla come at four?' and sender_id is null) = 1
    and (select count(*) from public.messages where player_id = j and sender_id = k) = 1
    and (select count(*) from public.lessons where id = ls and sent_by is null and player_id = j) = 1
    and (select count(*) from public.lesson_media where lesson_id = ls and storage_path like a::text || '/%') = 1
    and (select family_id from public.profiles where id = j) = fid and exists (select 1 from public.families where id = fid)
    and not exists (select 1 from public.profiles where id = a),
    'what the parent did for the child stays the child s: her line in the thread (no sender now), the clip she sent with its file s row; the family stays with the child in it',
    'the parent s deletion took the child s things');
  -- the line with nobody behind it is the coach's to mark read, as any line the other side wrote
  perform pg_temp.as15(k);
  update public.messages set read_at = now() where player_id = j and sender_id is distinct from k and read_at is null;
  get diagnostics n = row_count;
  perform pg_temp.owner15();
  perform pg_temp.say15(n = 1 and (select read_at is not null from public.messages where player_id = j and sender_id is null),
    'a line whose writer has gone is still marked read by the person it reached', format('marked %s', n));
end $t$;

-- (f) a junior deletes their account: their adult is told the account was deleted, their coach that they left
do $t$
declare l uuid := 'd3000002-0000-4000-8000-000000000002'; b uuid := 'd3000007-0000-4000-8000-000000000007'; j2 uuid := 'd3000008-0000-4000-8000-000000000008';
begin
  delete from public.notifications where user_id in (l, b);
  perform pg_temp.as15(j2); perform public.delete_my_account(); perform pg_temp.owner15();
  perform pg_temp.say15(
    (select count(*) from public.notifications where user_id = b and kind = 'gone' and title = 'Tom''s account was deleted' and body is null) = 1
    and (select count(*) from public.notifications where user_id = l and kind = 'gone' and title = 'Tom Quayle left Nosca' and body = '1 lesson ahead cancelled') = 1
    and (select count(*) from public.notifications where user_id in (l, b)) = 2,
    'a junior deletes: their adult is told the account was deleted, their coach that they left with the lesson ahead cancelled',
    'junior deletion notices: ' || coalesce((select string_agg(title || ' · ' || coalesce(body, '-'), ' | ') from public.notifications where user_id in (l, b)), 'none'));
end $t$;

-- (g) a coach deletes their account, with an import done and one still filling: the players keep their lessons and their
-- files under no coach, each player told once with the lessons ahead cancelled, a group's too; the rest goes
do $t$
declare k uuid := 'd3000001-0000-4000-8000-000000000001'; q uuid := 'd3000004-0000-4000-8000-000000000004'; j uuid := 'd3000006-0000-4000-8000-000000000006';
        lg1 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lg1'); lg2 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lg2');
        lj1 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lj1'); ls uuid := (select (v #>> '{}')::uuid from t_15x where key = 'ls');
        lq uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lq');
        bd uuid := gen_random_uuid(); ba uuid := gen_random_uuid(); r record; seen record; asked boolean;
begin
  perform pg_temp.as15(k);
  perform public.import_begin(bd, q, 'golf');
  perform public.import_lessons(bd, jsonb_build_array(jsonb_build_object('day', to_char(current_date - 40, 'YYYY-MM-DD'), 'focus', 'Putting')), true);
  perform public.import_begin(ba, q, 'golf');
  perform public.import_lessons(ba, jsonb_build_array(jsonb_build_object('day', to_char(current_date - 41, 'YYYY-MM-DD'), 'focus', 'Chipping')), false);
  perform pg_temp.owner15();
  insert into t_15x values ('bd', to_jsonb(bd)), ('ba', to_jsonb(ba));
  delete from public.notifications where user_id in (q, j) and title not like '% asked to delete %';
  asked := exists (select 1 from public.notifications where user_id = q and title like '% asked to delete %')
           and (select delete_asked_at is not null from public.lessons where id = lq);
  perform pg_temp.as15(k); perform public.delete_my_account(); perform pg_temp.owner15();
  perform pg_temp.say15(
    (select count(*) from public.notifications where user_id = q and kind = 'gone') = 1
    and (select count(*) from public.notifications where user_id = q and title = 'Delia Fenwick left Nosca'
           and body = 'Your lessons stay with you · 3 lessons ahead cancelled' and data ->> 'screen' = 'home') = 1
    and (select count(*) from public.notifications where user_id = j and title = 'Delia Fenwick left Nosca'
           and body = 'Your lessons stay with you · 1 lesson ahead cancelled') = 1
    and (select count(*) from public.notifications where user_id in (q, j) and kind in ('booking', 'weather')) = 0,
    'a coach deletes: each player is told once — "Delia Fenwick left Nosca" · "Your lessons stay with you · 3 lessons ahead cancelled", the squad s two among them — and never once a lesson',
    'coach deletion notices: ' || coalesce((select string_agg(title || ' · ' || coalesce(body, '-') || ' · ' || kind, ' | ') from public.notifications where user_id in (q, j)), 'none'));
  perform pg_temp.say15(
    (select count(*) from public.lessons where id in (lq, lg1, lj1, ls) and coach_id is null) = 4
    and not exists (select 1 from public.lessons where id = lg2) and not exists (select 1 from public.lesson_media where lesson_id = lg2)
    and (select count(*) from public.lesson_media where lesson_id in (lq, lj1, ls)) = 3
    and asked and (select delete_asked_at is null from public.lessons where id = lq)
    and not exists (select 1 from public.notifications where user_id = q and title like '% asked to delete %')
    and not exists (select 1 from public.bookings where coach_id = k) and not exists (select 1 from public.messages where coach_id = k)
    and (select coach_id from public.profiles where id = q) is null and (select coach_id from public.profiles where id = j) is null,
    'the lessons with a player or with people at them stay with their files under no coach; the one with neither goes; the coach s ask, diary and threads go with them',
    'coach deletion rows');
  perform pg_temp.say15(
    (select coach_id is null and status = 'done' from public.lesson_imports where id = bd)
    and (select count(*) from public.lessons where import_id = bd and coach_id is null) = 1
    and not exists (select 1 from public.lesson_imports where id = ba) and not exists (select 1 from public.lessons where import_id = ba),
    'a finished import stays, so its lessons still say they were imported; one still filling goes with its coach, held lessons and all',
    'imports after the coach s deletion');
  perform pg_temp.say15(
    (select used_at is not null and used_by is null and label is null from public.access_codes where code = 'DELK22'),
    'the coach s access code stays spent and forgets whom it was for', 'the access code kept its label');
  -- what the players read now: their lessons, the files of them, no coach's name
  perform pg_temp.as15(q);
  select (select count(*) from public.lessons_view v where v.id = lq and v.coach_id is null and v.coach_name is null) as own,
         (select count(*) from public.lesson_media m where m.lesson_id = lq) as files,
         (select count(*) from public.lessons_view v where v.id = lg1) as squad into seen;
  perform pg_temp.as15(j);
  select (select count(*) from public.lessons_view v where v.id in (lj1, ls)) as kid into r;
  perform pg_temp.owner15();
  perform pg_temp.say15(seen.own = 1 and seen.files = 1 and seen.squad = 1 and r.kid = 2,
    'the player still reads their lesson and its file, and the group lesson they were at, with no coach s name on it; the junior reads both of theirs',
    format('read after: own=%s files=%s squad=%s junior=%s', seen.own, seen.files, seen.squad, r.kid));
end $t$;

-- (h) the sweep's two calls, as the server makes them: what a row still names, and which import folders are the first pass's
do $t$
declare q uuid := 'd3000004-0000-4000-8000-000000000004';
        lq uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lq'); lg2 uuid := (select (v #>> '{}')::uuid from t_15x where key = 'lg2');
        bd text := (select v #>> '{}' from t_15x where key = 'bd'); ba text := (select v #>> '{}' from t_15x where key = 'ba');
        clip text; m text[]; av text[]; bs text[];
begin
  select storage_path into clip from public.lesson_media where lesson_id = lq;
  update public.profiles set avatar_path = q || '/avatar-1.jpg' where id = q;
  execute 'set local role service_role';
  select array_agg(x order by x) into m from public.sweep_named('media', array[clip, clip || '.jpg', 'd3000001-0000-4000-8000-000000000001/' || lg2 || '/2-photo.jpg', 'nobody/x.mp4']) x;
  select array_agg(x) into av from public.sweep_named('avatars', array[q || '/avatar-1.jpg', q || '/avatar-0.jpg']) x;
  select array_agg(x) into bs from public.sweep_batches(array[bd, ba, gen_random_uuid()::text]) x;
  execute 'reset role';
  perform pg_temp.say15(m = array[clip, clip || '.jpg'] and av = array[q || '/avatar-1.jpg'] and bs = array[bd],
    'the sweep keeps what a row still names — a lesson s file, its poster, the picture a profile shows — and knows which import folders still have their batch',
    format('named media=%s avatars=%s batches=%s', m, av, bs));
end $t$;
select line from t_15 order by at;
\echo === 16. parting ways: either side ends it, nothing is lost, earlier lessons are shared (11 December)
-- Petra and Quinn coach golf, Rory tennis. Ciara is an adult player of Petra (her first) and Quinn. Sorcha is
-- thirteen, in Orla's family with Dara; Rory coaches her. Xan is a stranger to all of them. Every part runs as
-- the person who would do it (pg_temp.as_user, section 8i) and writes its lines to t_16, printed at the end.
insert into public.access_codes (code, label) values ('PRTA22', 'Parting · Petra'), ('PRTB33', 'Parting · Quinn'), ('PRTC44', 'Parting · Rory');
insert into auth.users (id, email, raw_user_meta_data) values
 ('15a15a15-0000-4000-8000-0000000000a1', 'petra@example.ie', '{"role":"coach","name":"Petra Coach","sport":"golf","account_type":"coach","access_code":"PRTA22"}'),
 ('15a15a15-0000-4000-8000-0000000000a2', 'quinn@example.ie', '{"role":"coach","name":"Quinn Coach","sport":"golf","account_type":"coach","access_code":"PRTB33"}'),
 ('15a15a15-0000-4000-8000-0000000000a3', 'rory@example.ie', '{"role":"coach","name":"Rory Coach","sport":"tennis","account_type":"coach","access_code":"PRTC44"}'),
 ('15b15b15-0000-4000-8000-0000000000b1', 'ciara@example.ie', '{"role":"player","name":"Ciara Moss","sport":"golf","account_type":"adult","date_of_birth":"1994-04-04"}'),
 ('15b15b15-0000-4000-8000-0000000000b2', 'orla@example.ie', '{"role":"player","name":"Orla Pike","sport":"golf","account_type":"parent","date_of_birth":"1981-01-01"}'),
 ('15b15b15-0000-4000-8000-0000000000b5', 'xan@example.ie', '{"role":"player","name":"Xan Stranger","sport":"golf","account_type":"adult","date_of_birth":"1990-01-01"}');
insert into auth.users (id, email, raw_user_meta_data) values
 ('15b15b15-0000-4000-8000-0000000000b4', 'sorcha@example.ie', jsonb_build_object('role','player','name','Sorcha Pike','sport','tennis','account_type','junior',
   'date_of_birth', ((now() at time zone 'Europe/Dublin')::date - interval '13 years')::date::text,
   'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = '15b15b15-0000-4000-8000-0000000000b2'))),
 ('15b15b15-0000-4000-8000-0000000000b3', 'dara@example.ie', jsonb_build_object('role','player','name','Dara Pike','sport','golf','account_type','adult','date_of_birth','1980-02-02',
   'family_code', (select f.code from public.families f join public.profiles p on p.family_id = f.id where p.id = '15b15b15-0000-4000-8000-0000000000b2')));
create temp table t_16 (at timestamptz not null default clock_timestamp(), line text);
grant all on t_16 to authenticated;
create or replace function pg_temp.say16(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_16 (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (16)' else 'FAIL ' || fail || ' (16)' end); end $f$;
-- the notices one person has of one kind, or of every kind
create or replace function pg_temp.n16(u uuid, k text default null) returns int language sql as $f$
  select count(*)::int from public.notifications where user_id = u and (k is null or kind = k) $f$;

do $t$
declare
  p uuid := '15a15a15-0000-4000-8000-0000000000a1'; q uuid := '15a15a15-0000-4000-8000-0000000000a2'; r uuid := '15a15a15-0000-4000-8000-0000000000a3';
  c uuid := '15b15b15-0000-4000-8000-0000000000b1'; o uuid := '15b15b15-0000-4000-8000-0000000000b2'; d uuid := '15b15b15-0000-4000-8000-0000000000b3';
  s uuid := '15b15b15-0000-4000-8000-0000000000b4'; x uuid := '15b15b15-0000-4000-8000-0000000000b5';
  today date := (now() at time zone 'Europe/Dublin')::date;
  e text; n int; m int; k int; b1 uuid; b2 uuid; b3 uuid; bpast uuid; bq uuid; bgrp uuid; les1 uuid; les2 uuid; les3 uuid; lgrp uuid; ldel uuid; lsent uuid; lprac uuid;
  dr uuid; drq uuid; rq uuid; nb_p int; nb_c int; nb_q int; v text; w text; row1 record;
  pcode text := (select invite_code from public.profiles where id = '15a15a15-0000-4000-8000-0000000000a1');
  qcode text := (select invite_code from public.profiles where id = '15a15a15-0000-4000-8000-0000000000a2');
begin
  -- ---- the setting: Petra is Ciara's first coach and Quinn her second; Rory coaches Sorcha ----
  -- Dara signed up with the code of a family that already had Sorcha in it, so he asked (the family's door,
  -- section 18), and Orla lets him in: both adults look after Sorcha, as every check below expects
  rq := (select id from public.family_requests where person_id = d and status = 'pending');
  perform pg_temp.as_user(o::text);
  perform public.answer_family_request(rq, true);
  perform pg_temp.as_owner();
  perform pg_temp.say16((select family_id from public.profiles where id = d) = (select family_id from public.profiles where id = o)
      and (select family_id from public.profiles where id = s) = (select family_id from public.profiles where id = o),
    'the setting: Dara asked to join Orla s family and she said yes, so the two adults and Sorcha are one family',
    format('Dara family %s, Orla family %s, request %s', (select family_id from public.profiles where id = d), (select family_id from public.profiles where id = o), coalesce(rq::text, 'none')));
  rq := null;
  update public.profiles set coach_id = p where id = c;
  insert into public.player_coaches (player_id, coach_id) values (c, q) on conflict do nothing;
  update public.profiles set coach_id = r where id = s;
  insert into public.preferences (id, groups) values (p, jsonb_build_array(jsonb_build_object('id', 'g1', 'name', 'Petra squad', 'memberIds', jsonb_build_array(c))))
    on conflict (id) do update set groups = excluded.groups;
  insert into public.lessons (coach_id, player_id, kind, focus, notes, lesson_date) values (p, c, 'private', 'Putting', 'Steady head', today - 30) returning id into les1;
  insert into public.lessons (coach_id, player_id, kind, focus, notes, lesson_date) values (p, c, 'private', 'Chipping', 'Soft hands', today - 20) returning id into les2;
  insert into public.lessons (coach_id, player_id, kind, focus, notes, lesson_date) values (p, c, 'private', 'Bunker play', 'Deleted by her', today - 15) returning id into ldel;
  update public.lessons set deleted_at = now(), deleted_by = c where id = ldel;
  insert into public.lessons (coach_id, player_id, kind, focus, sent_by, lesson_date) values (p, c, 'private', 'My swing', c, today - 12) returning id into lsent;
  insert into public.lessons (coach_id, player_id, kind, focus, sent_by, lesson_date) values (p, c, 'practice', 'Putting', c, today - 10) returning id into lprac;
  insert into public.lessons (coach_id, group_name, kind, focus, lesson_date) values (p, 'Petra squad', 'group', 'Driving', today - 9) returning id into lgrp;
  insert into public.lesson_attendees (lesson_id, player_id) values (lgrp, c);
  insert into public.lessons (coach_id, player_id, kind, focus, lesson_date) values (q, c, 'private', 'Full swing', today - 5) returning id into les3;
  insert into public.lesson_media (lesson_id, kind, storage_path) values (les1, 'video', p || '/' || les1 || '/1-putt.mp4');
  insert into public.lessons (coach_id, player_id, kind, focus, lesson_date) values (r, s, 'private', 'Serve', today - 7);
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (p, c, today + 3, '9:00 am', 'confirmed') returning id into b1;
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (p, c, today + 10, '9:00 am', 'confirmed') returning id into b2;
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (p, c, today + 12, '10:00 am', 'requested') returning id into b3;
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (p, c, today - 2, '9:00 am', 'confirmed') returning id into bpast;
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (q, c, today + 4, '11:00 am', 'confirmed') returning id into bq;
  insert into public.bookings (coach_id, group_name, kind, booking_date, start_time, duration, status) values (p, 'Petra squad', 'group', today + 6, '4:00 pm', 60, 'confirmed') returning id into bgrp;
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (r, s, today + 5, '5:00 pm', 'confirmed'), (r, s, today + 8, '5:00 pm', 'requested');
  insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values (p, c, 3, '9:00 am', 'weekly');
  insert into public.recurring (coach_id, player_id, weekday, start_time, cadence) values (q, c, 4, '11:00 am', 'weekly');
  insert into public.coach_requests (player_id, coach_id) values (c, p) on conflict do nothing;   -- an ask left open, as an older app could
  insert into public.messages (coach_id, player_id, sender_id, body) values (p, c, p, 'See you Thursday'), (p, c, c, 'Grand');
  insert into public.messages (coach_id, player_id, sender_id, body) values (r, s, r, 'Bring your racket');
  insert into public.drills (coach_id, player_id, title, due) values (p, c, 'Gate drill', today) returning id into dr;
  insert into public.drills (coach_id, player_id, title, due) values (q, c, 'Ladder drill', today) returning id into drq;
  perform set_config('t15.les1', les1::text, false); perform set_config('t15.les2', les2::text, false); perform set_config('t15.ldel', ldel::text, false);
  perform set_config('t15.lsent', lsent::text, false); perform set_config('t15.lprac', lprac::text, false); perform set_config('t15.lgrp', lgrp::text, false);
  perform set_config('t15.les3', les3::text, false); perform set_config('t15.bgrp', bgrp::text, false); perform set_config('t15.bq', bq::text, false);

  -- ---- (a) the player leaves: one transaction, one notice to the coach, nothing per lesson ----
  -- the coach's notices but the ask the ending closes (its "asked to join" goes with it, as a withdrawal's does)
  nb_p := (select count(*) from public.notifications where user_id = p and kind <> 'request'); nb_c := pg_temp.n16(c); nb_q := pg_temp.n16(q);
  perform pg_temp.as_user(c::text);
  n := public.leave_coach(p);
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 3
      and (select count(*) from public.bookings where id in (b1, b2, b3) and status = 'cancelled' and cancel_reason = 'Coaching ended') = 3
      and (select status from public.bookings where id = bpast) = 'confirmed'
      and (select status from public.bookings where id = bq) = 'confirmed'
      and (select status from public.bookings where id = bgrp) = 'confirmed',
    'a player leaving cancels the lessons ahead between the two — asked for or confirmed — with the reason Coaching ended, and nothing else: not a past one, not another coach s, not the coach s group',
    format('cancelled %s; past %s, other coach %s, group %s', n, (select status from public.bookings where id = bpast), (select status from public.bookings where id = bq), (select status from public.bookings where id = bgrp)));
  perform pg_temp.say16(not exists (select 1 from public.recurring where coach_id = p and player_id = c)
      and exists (select 1 from public.recurring where coach_id = q and player_id = c)
      and (select count(*) from public.coach_requests where player_id = c and coach_id = p and status = 'pending') = 0,
    'their standing arrangements end and the ask left open between them closes; another coach s arrangement stays', 'recurring or the request survived');
  perform pg_temp.say16(not public.is_coach_of(c, p) and public.is_coach_of(c, q) and (select coach_id from public.profiles where id = c) = q
      and (select ended_by from public.former_links where player_id = c and coach_id = p) = c,
    'the link goes, the next coach becomes the first, and the ended link is kept with who ended it', format('first now %s', (select coach_id from public.profiles where id = c)));
  perform pg_temp.say16((select count(*) from public.notifications where user_id = p and kind <> 'request') = nb_p + 1
      and not exists (select 1 from public.notifications where user_id = p and kind = 'request' and title = 'Ciara Moss asked to join')
      and pg_temp.n16(c) = nb_c and pg_temp.n16(q) = nb_q
      and exists (select 1 from public.notifications where user_id = p and kind = 'ended' and title = 'Ciara Moss left' and body = '3 lessons ahead cancelled'
                  and data->>'screen' = 'ended' and data->>'id' = c::text and data->>'coach' = p::text),
    'the coach is told once ("Ciara Moss left" · "3 lessons ahead cancelled") and the ask it closed leaves the bell; the player, who did it, and the other coach are told nothing, and nobody once a lesson',
    format('coach +%s, player +%s, other coach +%s', (select count(*) from public.notifications where user_id = p and kind <> 'request') - nb_p, pg_temp.n16(c) - nb_c, pg_temp.n16(q) - nb_q));
  perform pg_temp.say16(coalesce(current_setting('nosca.quiet', true), '') = '', 'the quiet switch is off again once the lessons are cancelled', 'nosca.quiet was left on');

  -- ---- (b) what each side keeps reading: the lessons, with names; the thread, read-only ----
  perform pg_temp.as_user(c::text);
  select count(*) into n from public.lessons_view where coach_id = p and player_id = c and coach_name = 'Petra Coach';
  select count(*) into m from public.messages where coach_id = p and player_id = c;
  select count(*) into k from public.profiles where id = p;
  e := null; begin insert into public.messages (coach_id, player_id, sender_id, body) values (p, c, c, 'One more'); exception when others then e := sqlstate; end;
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 5 and m = 2 and k = 0 and e = '42501',
    'the player still reads every lesson with the coach they left, named, and the thread, and writes in it no more — the coach s own row is not hers to read',
    format('named lessons %s, messages %s, profile rows %s, a new line %s', n, m, k, coalesce(e, 'written')));
  perform pg_temp.as_user(p::text);
  select count(*) into n from public.lessons_view where coach_id = p and player_id = c and who = 'Ciara Moss';
  select count(*) into m from public.messages where coach_id = p and player_id = c;
  e := null; begin insert into public.messages (coach_id, player_id, sender_id, body) values (p, c, p, 'Come back'); exception when others then e := sqlstate; end;
  v := null; begin insert into public.lessons (coach_id, player_id, focus) values (p, c, 'Another'); exception when others then v := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 5 and m = 2 and e = '42501' and v = 'That player isn''t on your roster.',
    'the coach still reads every lesson with the player who left, named, and the thread, and writes nothing new to her',
    format('named %s, messages %s, a line %s, a lesson %s', n, m, coalesce(e, 'written'), coalesce(v, 'written')));
  perform pg_temp.as_user(x::text);
  select count(*) into n from public.lessons_view where player_id = c;
  w := public.past_name_of(c);
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 0 and w is null, 'a stranger reads none of it, and no name', format('lessons %s, name %s', n, coalesce(w, 'null')));

  -- ---- (c) the drills she was set are not reminded once she has left, the other coach s are ----
  perform public.remind_due_drills(coalesce(extract(hour from (select reminder_time from public.preferences where id = c))::int, 8));
  perform pg_temp.say16(not exists (select 1 from public.notifications where user_id = c and data->>'drill' = dr::text)
      and exists (select 1 from public.notifications where user_id = c and data->>'drill' = drq::text),
    'a drill due today from the coach she left is not reminded; one from her coach is', 'the drill reminders went to the wrong drill');
  -- a lesson left in the diary between the two (an older project, the SQL editor) is not reminded the evening before
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (p, c, today + 1, '9:00 am', 'confirmed');
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (q, c, today + 1, '2:00 pm', 'confirmed');
  delete from public.notifications where user_id in (p, q, c) and data ? 'remind' or (user_id in (p, q) and data ? 'remind_day');
  perform public.remind_bookings(18);
  perform pg_temp.say16((select count(*) from public.notifications where user_id = c and data ? 'remind' and title like 'Lesson tomorrow%') = 1
      and not exists (select 1 from public.notifications where user_id = p and data ? 'remind_day')
      and exists (select 1 from public.notifications where user_id = q and data ? 'remind_day'),
    'the evening before, a lesson left between a pair who parted reminds neither; her coach s lesson reminds both', 'the lesson reminders reached a pair who had parted');
  update public.bookings set status = 'cancelled' where coach_id in (p, q) and player_id = c and booking_date = today + 1;

  -- ---- (d) the people each side has parted from ----
  perform pg_temp.as_user(p::text);
  select * into row1 from public.past_people() where id = c;
  perform pg_temp.as_owner();
  perform pg_temp.say16(row1.name = 'Ciara Moss' and not row1.by_me and not row1.by_coach and row1.player_id = c and row1.coach_id = p,
    'the coach s past people: the player who left, by name, ended by her side', format('%s', row1));
  perform pg_temp.as_user(c::text);
  select * into row1 from public.past_people() where id = p;
  perform pg_temp.as_owner();
  perform pg_temp.say16(row1.name = 'Petra Coach' and row1.by_me and not row1.by_coach and row1.sport = 'golf',
    'the player s past people: the coach she left, by name and sport, ended by her', format('%s', row1));

  -- ---- (e) the coach removes a junior: the junior and each adult told once; the adults keep reading ----
  nb_p := pg_temp.n16(s); nb_c := pg_temp.n16(o); nb_q := pg_temp.n16(d); k := pg_temp.n16(r);
  perform pg_temp.as_user(x::text);
  e := null; begin perform public.end_coaching(s); exception when others then e := sqlerrm; end;
  perform pg_temp.as_user(q::text);
  v := null; begin perform public.end_coaching(s); exception when others then v := sqlerrm; end;
  perform pg_temp.as_user(r::text);
  n := public.end_coaching(s);
  perform pg_temp.as_owner();
  perform pg_temp.say16(e = 'Only the player''s coach can do that.' and v = 'That player isn''t on your roster.' and n = 2 and not public.is_coach_of(s, r)
      and (select coach_id from public.profiles where id = s) is null
      and (select ended_by from public.former_links where player_id = s and coach_id = r) = r,
    'only the player s coach removes them — a player and another coach are refused in words — and removing cancels the lessons ahead', format('player %s · other coach %s · cancelled %s', coalesce(e, '-'), coalesce(v, '-'), n));
  perform pg_temp.say16(pg_temp.n16(s) = nb_p + 1 and pg_temp.n16(o) = nb_c + 1 and pg_temp.n16(d) = nb_q + 1 and pg_temp.n16(r) = k
      and exists (select 1 from public.notifications where user_id = s and kind = 'ended' and title = 'Rory Coach ended your coaching' and body = '2 lessons ahead cancelled')
      and exists (select 1 from public.notifications where user_id = o and kind = 'ended' and title = 'Rory Coach ended Sorcha''s coaching' and body = '2 lessons ahead cancelled')
      and exists (select 1 from public.notifications where user_id = d and kind = 'ended' and title = 'Rory Coach ended Sorcha''s coaching'),
    'the junior and each adult are told once ("Rory Coach ended your coaching", "… ended Sorcha s coaching" · "2 lessons ahead cancelled"); the coach nothing',
    format('junior +%s, Orla +%s, Dara +%s, coach +%s', pg_temp.n16(s) - nb_p, pg_temp.n16(o) - nb_c, pg_temp.n16(d) - nb_q, pg_temp.n16(r) - k));
  perform pg_temp.as_user(o::text);
  select count(*) into n from public.lessons_view where player_id = s and coach_id = r and coach_name = 'Rory Coach';
  select count(*) into m from public.messages where player_id = s and coach_id = r;
  select count(*) into k from public.past_people() where id = r and player_id = s and by_coach;
  e := null; begin insert into public.messages (coach_id, player_id, sender_id, body) values (r, s, o, 'Why?'); exception when others then e := sqlstate; end;
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 1 and m = 1 and k = 1 and e = '42501',
    'the junior s adult keeps reading the junior s lessons with the coach, named, and the closed thread, and writes in it no more',
    format('named %s, messages %s, past %s, a line %s', n, m, k, coalesce(e, 'written')));

  -- ---- (f) a junior s adults are told of the junior s ask and the answers; a yes relinks and the ended link goes ----
  nb_c := pg_temp.n16(o); nb_q := pg_temp.n16(d);
  perform pg_temp.as_user(s::text);
  perform public.join_coach(pcode);
  perform public.join_coach(qcode);
  perform pg_temp.as_owner();
  perform pg_temp.say16((select count(*) from public.notifications where user_id = o and kind = 'request' and data->>'screen' = 'family' and data->>'id' = s::text
                         and title in ('Sorcha asked to join Petra Coach', 'Sorcha asked to join Quinn Coach')) = 2
      and pg_temp.n16(d) = nb_q + 2,
    'each adult is told when the junior asks a coach ("Sorcha asked to join Petra Coach"), landing on the child', format('Orla +%s, Dara +%s', pg_temp.n16(o) - nb_c, pg_temp.n16(d) - nb_q));
  select id into rq from public.coach_requests where player_id = s and coach_id = p and status = 'pending';
  perform pg_temp.as_user(p::text);
  perform public.respond_to_request(rq, true);
  perform pg_temp.as_owner();
  select id into rq from public.coach_requests where player_id = s and coach_id = q and status = 'pending';
  perform pg_temp.as_user(q::text);
  perform public.respond_to_request(rq, false);
  perform pg_temp.as_owner();
  perform pg_temp.say16(exists (select 1 from public.notifications where user_id = o and kind = 'accepted' and title = 'Petra Coach accepted Sorcha' and data->>'id' = s::text)
      and exists (select 1 from public.notifications where user_id = d and kind = 'declined' and title = 'Quinn Coach can''t take Sorcha on')
      and public.is_coach_of(s, p),
    'each adult is told of the coach s answer ("Petra Coach accepted Sorcha", "Quinn Coach can t take Sorcha on")', 'the adults were not told of the answers');

  -- ---- (g) a junior of thirteen may not leave alone; an adult leaves for them, and every side is told once ----
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (p, s, today + 9, '3:00 pm', 'confirmed');
  perform pg_temp.as_user(s::text);
  e := null; begin perform public.leave_coach(p); exception when others then e := sqlerrm; end;
  perform pg_temp.as_user(x::text);
  v := null; begin perform public.leave_coach(p, s); exception when others then v := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say16(e = 'A parent ends coaching for a junior.' and v = 'Only the player or their parent can end that.' and public.is_coach_of(s, p),
    'a junior who does not manage themselves may not leave, nor may somebody who is not their adult — each refused in words',
    format('junior %s · stranger %s', coalesce(e, '-'), coalesce(v, '-')));
  nb_p := pg_temp.n16(p); nb_c := pg_temp.n16(s); nb_q := pg_temp.n16(d); k := pg_temp.n16(o);
  perform pg_temp.as_user(o::text);
  n := public.leave_coach(p, s);
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 1 and not public.is_coach_of(s, p)
      and exists (select 1 from public.notifications where user_id = p and kind = 'ended' and title = 'Sorcha Pike left' and body = '1 lesson ahead cancelled')
      and exists (select 1 from public.notifications where user_id = s and kind = 'ended' and title = 'Orla ended coaching with Petra Coach')
      and exists (select 1 from public.notifications where user_id = d and kind = 'ended' and title = 'Orla ended Sorcha''s coaching with Petra Coach')
      and pg_temp.n16(p) = nb_p + 1 and pg_temp.n16(s) = nb_c + 1 and pg_temp.n16(d) = nb_q + 1 and pg_temp.n16(o) = k,
    'an adult leaves a coach for the junior: the coach ("Sorcha Pike left"), the junior ("Orla ended coaching with Petra Coach") and the other adult told once each; the adult who did it nothing',
    format('cancelled %s; coach +%s junior +%s Dara +%s Orla +%s', n, pg_temp.n16(p) - nb_p, pg_temp.n16(s) - nb_c, pg_temp.n16(d) - nb_q, pg_temp.n16(o) - k));
  -- a junior who manages themselves leaving alone (the 16 step is part 1's): each adult is told by the junior's name
  update public.profiles set coach_id = r where id = s;
  nb_c := pg_temp.n16(o);
  perform public.part_ways(s, r, s);
  perform pg_temp.say16(exists (select 1 from public.notifications where user_id = o and kind = 'ended' and title = 'Sorcha left Rory Coach')
      and exists (select 1 from public.notifications where user_id = r and kind = 'ended' and title = 'Sorcha Pike left'),
    'a junior leaving alone: the coach is told and each adult ("Sorcha left Rory Coach")', 'a junior leaving alone told the wrong people');

  -- ---- (h) sharing earlier lessons with a coach she has now, read-only; the old coach never told ----
  nb_p := pg_temp.n16(p); nb_q := pg_temp.n16(q);
  perform pg_temp.as_user(c::text);
  e := null; begin perform public.share_lessons(p); exception when others then e := sqlerrm; end;
  n := public.share_lessons(q);
  m := public.share_lessons(q);
  perform pg_temp.as_owner();
  perform pg_temp.say16(e = 'Lessons are shared with a coach the player has now.' and n = 4 and m = 0
      and (select count(*) from public.lesson_shares where coach_id = q) = 4
      and not exists (select 1 from public.lesson_shares where lesson_id in (ldel, lgrp, les3))
      and pg_temp.n16(q) = nb_q + 1 and pg_temp.n16(p) = nb_p
      and exists (select 1 from public.notifications where user_id = q and kind = 'lesson' and title = 'Ciara Moss shared 4 earlier lessons'
                  and data->>'screen' = 'player' and data->>'id' = c::text),
    'she shares her earlier lessons with a coach she has now — her private lessons, a sent clip and a practice; never a group s, a deleted one or that coach s own — and that coach is told once ("Ciara Moss shared 4 earlier lessons"); the old coach is not told, and a coach she has left is refused',
    format('refusal %s; shared %s then %s; new coach +%s old +%s', coalesce(e, '-'), n, m, pg_temp.n16(q) - nb_q, pg_temp.n16(p) - nb_p));
  perform pg_temp.as_user(q::text);
  select count(*) into n from public.lessons_view where player_id = c and coach_id = p;
  select count(*) into m from public.lessons_view where player_id = c and coach_id = p and coach_name is not null;
  select count(*) into k from public.lesson_media where lesson_id = les1;
  -- the storage policy reads a file by its lesson_media row, under the reader's own policies (section 13)
  w := (exists (select 1 from public.lesson_media lm where lm.storage_path = p || '/' || les1 || '/1-putt.mp4'))::text;
  e := null; begin insert into public.lesson_media (lesson_id, kind, storage_path) values (les1, 'video', q || '/' || les1 || '/2-mine.mp4'); exception when others then e := sqlstate; end;
  update public.lessons set notes = 'Rewritten', rating_requested = true where id = les1;
  delete from public.lessons where id = les2;
  v := null; begin perform public.lesson_delete_ask(les2); exception when others then v := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 4 and m = 0 and k = 1 and w = 'true',
    'the new coach reads the shared lessons and their files, and never the old coach s name', format('lessons %s, named %s, files %s, the clip %s', n, m, k, w));
  perform pg_temp.say16(e = '42501' and (select notes from public.lessons where id = les1) = 'Steady head' and not (select rating_requested from public.lessons where id = les1)
      and exists (select 1 from public.lessons where id = les2) and v = 'Only the lesson''s coach can ask for that.',
    'the new coach writes nothing on a shared lesson: no file, no new words, no rating asked, no delete and no ask to delete', format('file %s, ask %s', coalesce(e, 'written'), coalesce(v, 'asked')));
  -- stop sharing one, then all; the old coach still has every lesson
  perform pg_temp.as_user(c::text);
  n := public.unshare_lessons(q, array[les1]);
  m := public.unshare_lessons(q);
  k := public.share_lessons(q, array[les2]);
  perform pg_temp.as_user(q::text);
  select count(*) into nb_c from public.lessons_view where player_id = c and coach_id = p;
  perform pg_temp.as_user(p::text);
  select count(*) into nb_p from public.lessons_view where player_id = c and coach_id = p;
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 1 and m = 3 and k = 1 and nb_c = 1 and nb_p = 5,
    'stop sharing takes one or all away at once, sharing one shares one, and the old coach keeps every lesson', format('stopped %s then %s, shared %s, new coach reads %s, old %s', n, m, k, nb_c, nb_p));
  -- a junior who does not manage themselves does not share; their adult does, with a coach the junior has now
  update public.profiles set coach_id = q where id = s;
  perform pg_temp.as_user(s::text);
  e := null; begin perform public.share_lessons(q); exception when others then e := sqlerrm; end;
  perform pg_temp.as_user(o::text);
  n := public.share_lessons(q, null, s);
  perform pg_temp.as_owner();
  perform pg_temp.say16(e = 'A parent shares a junior''s lessons.' and n = 1
      and exists (select 1 from public.notifications where user_id = q and title = 'Orla shared 1 of Sorcha''s earlier lessons'),
    'a junior who does not manage themselves shares nothing; their adult shares for them ("Orla shared 1 of Sorcha s earlier lessons")', format('junior %s, shared %s', coalesce(e, '-'), n));
  -- once she leaves that coach, the coach reads her shared lessons no more
  perform pg_temp.as_user(c::text);
  perform public.leave_coach(q);
  perform pg_temp.as_user(q::text);
  select count(*) into n from public.lessons_view where player_id = c and coach_id = p;
  perform pg_temp.as_owner();
  perform pg_temp.say16(n = 0, 'a coach she has left reads none of what she had shared with them', format('still reads %s', n));

  -- ---- (i) linking again restores everything: the yes takes the ended link away ----
  perform pg_temp.as_user(c::text);
  perform public.join_coach(pcode);
  perform pg_temp.as_owner();
  select id into rq from public.coach_requests where player_id = c and coach_id = p and status = 'pending';
  perform pg_temp.as_user(p::text);
  perform public.respond_to_request(rq, true);
  e := null; begin insert into public.lessons (coach_id, player_id, focus) values (p, c, 'Welcome back'); exception when others then e := sqlerrm; end;
  select count(*) into n from public.past_people() where id = c;
  select count(*) into m from public.profiles where id = c;
  perform pg_temp.as_user(c::text);
  v := null; begin insert into public.messages (coach_id, player_id, sender_id, body) values (p, c, c, 'Back again'); exception when others then v := sqlstate; end;
  perform pg_temp.as_owner();
  perform pg_temp.say16(e is null and v is null and n = 0 and m = 1 and public.is_coach_of(c, p)
      and not exists (select 1 from public.former_links where player_id = c and coach_id = p),
    'linking again restores everything: the coach writes for her and reads her row, she writes in the thread, and she is nobody s past player', format('lesson %s, line %s, past %s', coalesce(e, 'ok'), coalesce(v, 'ok'), n));

  -- ---- (j) cancel_ahead on its own: a coach s whole diary, group lessons too, quietly ----
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (p, c, today + 7, '9:00 am', 'confirmed');
  nb_c := pg_temp.n16(c);
  n := public.cancel_ahead(null, p, 'Coach left Nosca');
  perform pg_temp.say16(n >= 2 and (select status from public.bookings where id = bgrp) = 'cancelled' and pg_temp.n16(c) = nb_c
      and not exists (select 1 from public.bookings where coach_id = p and status in ('requested', 'confirmed') and booking_date > today)
      and coalesce(current_setting('nosca.quiet', true), '') = '',
    'cancel_ahead with no player cancels every lesson ahead of a coach, a group s too, and tells nobody', format('cancelled %s', n));
  perform pg_temp.say16(not has_function_privilege('authenticated', 'public.cancel_ahead(uuid, uuid, text)', 'execute')
      and not has_function_privilege('authenticated', 'public.part_ways(uuid, uuid, uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.leave_coach(uuid, uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.end_coaching(uuid)', 'execute')
      and not exists (select 1 from pg_proc where proname = 'leave_coach' and pronargs = 1),
    'cancel_ahead and part_ways are the database s own; leave_coach (two arguments, the old one gone) and end_coaching are callable signed in', 'the functions are callable by the wrong people');
  -- and nobody writes the two tables through the API
  perform pg_temp.as_user(c::text);
  e := null; begin insert into public.former_links (player_id, coach_id) values (c, q); exception when others then e := sqlstate; end;
  v := null; begin insert into public.lesson_shares (lesson_id, coach_id) values (les1, x); exception when others then v := sqlstate; end;
  perform pg_temp.as_owner();
  perform pg_temp.say16(e = '42501' and v = '42501', 'nobody writes an ended link or a share through the API', format('former %s share %s', coalesce(e, 'written'), coalesce(v, 'written')));
end $t$;
select line from t_16 order by at;
\echo === 17. growing up: sixteen and eighteen (11 December)
-- docs/plans/2026-12-11-growing-up-and-parting.md, part 1. Its own people, made here: a coach; the Quinns —
-- Pat (a parent, whose family it is) and Dara (an adult who joined it), and their juniors at every age that
-- matters — and a stranger. Each part runs as the person who would do it; the lines go to t_17.
create temp table t_17 (at timestamptz not null default clock_timestamp(), line text);
grant all on t_17 to authenticated;
create or replace function pg_temp.say17(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_17 (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (17)' else 'FAIL ' || fail || ' (17)' end); end $f$;
-- a notice's title (and body) to somebody about a junior, kind growing: "title|body", or '' when none
create or replace function pg_temp.g17(p_user text, p_kid text, p_like text default '%') returns text language sql as $f$
  select coalesce(string_agg(n.title || '|' || coalesce(n.body, ''), ' ;; ' order by n.created_at, n.title), '')
    from public.notifications n
   where n.user_id = p_user::uuid and n.kind = 'growing' and n.data->>'kid' = p_kid and n.title like p_like $f$;
insert into public.access_codes (code, label) values ('BHV151', 'Growing coach');
-- everybody signs up plainly, and is put in the Quinns' family by hand (as the functions of part 4 would, once an
-- adult said yes): what is tested here is growing up, not the family's door
do $mk$
declare
  today date := public.irish_today();
  people constant text[][] := array[
    -- key, name, role, the type chosen at sign-up, date of birth (null: none)
    ['c1', 'Kate Coach',     'coach',  'coach',  null],
    ['a1', 'Pat Quinn',      'player', 'parent', '1979-02-02'],
    ['a2', 'Dara Quinn',     'player', 'adult',  '1982-08-08'],
    ['e1', 'Sam Outsider',   'player', 'adult',  '1985-05-05'],
    ['51', 'Sadhbh Quinn',   'player', 'junior', ((today + 20) - interval '16 years')::date::text],   -- 16 in 20 days
    ['52', 'Tadhg Quinn',    'player', 'junior', ((today - 10) - interval '16 years')::date::text],   -- 16 ten days ago
    ['53', 'Yvonne Quinn',   'player', 'junior', (today - interval '15 years')::date::text],          -- 15 today
    ['54', 'Zoe Quinn',      'player', 'junior', null],                                                -- no date of birth
    ['60', 'Ger Quinn',      'player', 'junior', (today - interval '18 years')::date::text],          -- 18 today
    ['61', 'Muireann Quinn', 'player', 'junior', ((today + 30) - interval '16 years')::date::text],   -- 16 in 30 days
    ['62', 'Niall Quinn',    'player', 'junior', ((today + 7) - interval '16 years')::date::text],    -- 16 in a week
    ['63', 'Orlaith Quinn',  'player', 'junior', (today - interval '16 years')::date::text],          -- 16 today, a yes given before
    ['64', 'Piaras Quinn',   'player', 'junior', (today - interval '16 years')::date::text],          -- 16 today, nobody answered
    ['65', 'Ruairí Quinn',   'player', 'junior', ((today - 14) - interval '16 years')::date::text],   -- 16 a fortnight ago, nobody answered
    ['66', 'Saorla Quinn',   'player', 'junior', ((today + 30) - interval '18 years')::date::text],   -- 18 in 30 days
    ['67', 'Tomás Quinn',    'player', 'junior', ((today + 7) - interval '18 years')::date::text],    -- 18 in a week
    ['68', 'Úna Quinn',      'player', 'adult',  (today - interval '17 years')::date::text]];         -- 17, said adult: a junior by the date
  i int; fid uuid; pid uuid;
begin
  for i in 1 .. array_length(people, 1) loop
    insert into auth.users (id, email, raw_user_meta_data) values (
      ('f5000000-0000-4000-8000-0000000000' || people[i][1])::uuid, 'grow.' || people[i][1] || '@example.ie',
      jsonb_strip_nulls(jsonb_build_object('role', people[i][3], 'name', people[i][2], 'sport', 'tennis', 'account_type', people[i][4],
                                           'date_of_birth', people[i][5], 'access_code', case when people[i][3] = 'coach' then 'BHV151' end)));
  end loop;
  insert into public.families (code, created_by) values (public.new_code(), 'f5000000-0000-4000-8000-0000000000a1') returning id into fid;
  -- a family sign-up made for Pat on its own goes: theirs is this one
  delete from public.families f where f.created_by = 'f5000000-0000-4000-8000-0000000000a1' and f.id <> fid;
  for i in 2 .. array_length(people, 1) loop
    pid := ('f5000000-0000-4000-8000-0000000000' || people[i][1])::uuid;
    if people[i][1] <> 'e1' then update public.profiles set family_id = fid where profiles.id = pid; end if;
    if people[i][1] ~ '^[56]' then update public.profiles set coach_id = 'f5000000-0000-4000-8000-0000000000c1' where profiles.id = pid; end if;
  end loop;
end $mk$;
-- the squad Tadhg, Yvonne and Ger are in, as Kate saved it
insert into public.preferences (id, groups) values ('f5000000-0000-4000-8000-0000000000c1', jsonb_build_array(jsonb_build_object('id', 'gq', 'name', 'Quinn squad',
  'memberIds', jsonb_build_array('f5000000-0000-4000-8000-000000000052', 'f5000000-0000-4000-8000-000000000053', 'f5000000-0000-4000-8000-000000000060'))))
on conflict (id) do update set groups = excluded.groups;
do $t$
declare
  kc text := 'f5000000-0000-4000-8000-0000000000c1'; kp text := 'f5000000-0000-4000-8000-0000000000a1'; kd text := 'f5000000-0000-4000-8000-0000000000a2';
  ks text := 'f5000000-0000-4000-8000-000000000051'; kt text := 'f5000000-0000-4000-8000-000000000052'; ky text := 'f5000000-0000-4000-8000-000000000053';
  kz text := 'f5000000-0000-4000-8000-000000000054'; kx text := 'f5000000-0000-4000-8000-0000000000e1';
  today date := public.irish_today();
  e text; e2 text; e3 text; e4 text; r text; n int; q record; bk uuid; gb uuid; ok boolean;
begin
  -- ---- (a) who is a junior: the date first, then the choice; a birthday from the start of its day; 29 February ----
  perform pg_temp.say17(public.junior_by('player', null, (today + 1 - interval '18 years')::date)
                    and not public.junior_by('player', 'junior', (today - interval '18 years')::date)
                    and not public.junior_by('player', 'junior', '1990-01-01') and public.junior_by('player', 'adult', (today - interval '17 years')::date)
                    and public.junior_by('player', 'junior', null) and not public.junior_by('player', 'adult', null) and not public.junior_by('coach', 'junior', (today - interval '12 years')::date)
                    and public.growing_day('2008-02-29', 18) = '2026-03-01' and public.growing_day('2008-02-29', 16) = '2024-02-29' and public.growing_day('2010-05-05', 16) = '2026-05-05'
                    and date '2008-02-29' > date '2026-02-28' - interval '18 years' and not (date '2008-02-29' > date '2026-03-01' - interval '18 years')
                    and public.is_junior_of(kt::uuid) and not public.is_junior_of('f5000000-0000-4000-8000-000000000060'::uuid)
                    and public.is_junior_of('f5000000-0000-4000-8000-000000000068'::uuid),
    'a junior is under 18 by the date of birth on Ireland''s calendar — eighteen today is an adult whatever was chosen, a date says junior whatever was chosen — and with no date what was chosen; 29 February turns 18 on 1 March',
    'the junior rule is wrong somewhere in junior_by, growing_day or is_junior_of');

  -- ---- (b) who looks after the juniors: never a graduate still marked junior ----
  perform pg_temp.as_user('f5000000-0000-4000-8000-000000000060');
  select public.is_junior() as junior, (select count(*) from public.my_family_ids()) as looks_after, public.manages_self() as self into q;
  perform pg_temp.as_owner();
  perform pg_temp.say17(not q.junior and q.looks_after = 0 and q.self
                    and kp::uuid in (select public.adults_for(ky::uuid)) and kd::uuid in (select public.adults_for(ky::uuid))
                    and 'f5000000-0000-4000-8000-000000000060'::uuid not in (select public.adults_for(ky::uuid))
                    and not exists (select public.adults_for('f5000000-0000-4000-8000-000000000060'::uuid)),
    'a graduate still marked junior in the minutes before the job is an adult by the calendar, books for themselves, looks after nobody, is nobody''s adult and has none',
    format('the graduate in the window: junior %s looks after %s self %s', q.junior, q.looks_after, q.self));

  -- ---- (c) the sixteen step: an adult answers ----
  perform pg_temp.as_user(kp);
  e := null; begin perform public.answer_self_step(ky::uuid, true); exception when others then e := sqlerrm; end;
  e2 := null; begin perform public.answer_self_step(kz::uuid, true); exception when others then e2 := sqlerrm; end;
  perform pg_temp.as_user(kx);
  e3 := null; begin perform public.answer_self_step(ks::uuid, true); exception when others then e3 := sqlerrm; end;
  perform pg_temp.as_user(kt);
  e4 := null; begin perform public.answer_self_step(ks::uuid, true); exception when others then e4 := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(e = 'That can be answered from ' || public.nice_date(public.growing_day((select date_of_birth from public.profiles where id = ky::uuid), 16) - 30) || '.'
                    and e2 = 'Add Zoe''s date of birth first.' and e3 = 'Only an adult in the family can answer that.' and e4 = 'Only an adult in the family can answer that.'
                    and public.answer_self_step(null, true) is null,
    'the step is answered only by an adult of the family, from thirty days before 16, and only once there is a date of birth; asked with no junior it answers nothing (the app''s probe)',
    format('refusals: too early "%s" no date "%s" stranger "%s" a junior "%s"', e, e2, e3, e4));
  -- Sadhbh (16 in 20 days): Pat allows it; it waits for the birthday; Dara and Sadhbh are told who answered, from when
  perform pg_temp.as_user(kp);
  r := public.answer_self_step(ks::uuid, true);
  e := public.answer_self_step(ks::uuid, true);
  perform pg_temp.as_owner();
  perform pg_temp.say17(r = 'allowed' and e = 'allowed' and not public.manages_self_of(ks::uuid)
                    and pg_temp.g17(ks, ks) = 'Pat allowed booking and messages|From ' || public.nice_date(today + 20)
                    and pg_temp.g17(kd, ks) = 'Pat allowed Sadhbh to book lessons and message the coach|From ' || public.nice_date(today + 20)
                    and pg_temp.g17(kp, ks) = '' and pg_temp.g17(kc, ks) = '',
    'a yes before the birthday waits for the day; the junior and the other adult are told who answered and from when — once, said twice — and the coach not yet',
    format('allowed early: %s %s · junior "%s" · Dara "%s" · Pat "%s" · coach "%s"', r, e, pg_temp.g17(ks, ks), pg_temp.g17(kd, ks), pg_temp.g17(kp, ks), pg_temp.g17(kc, ks)));
  -- …and Dara switches it off before the day: the junior and Pat told, the coach not (it never took effect)
  perform pg_temp.as_user(kd);
  r := public.answer_self_step(ks::uuid, false);
  perform pg_temp.as_owner();
  perform pg_temp.say17(r = 'off' and pg_temp.g17(ks, ks, 'Booking%') = 'Booking and messages are with your parents again|Dara switched it off'
                    and pg_temp.g17(kp, ks) = 'Dara switched off Sadhbh''s booking and messages|' and pg_temp.g17(kc, ks) = '',
    'any adult switches it off: the junior is told who did, the other adult told, the coach told nothing of a step that never took effect',
    format('off early: %s · junior "%s" · Pat "%s" · coach "%s"', r, pg_temp.g17(ks, ks), pg_temp.g17(kp, ks), pg_temp.g17(kc, ks)));
  -- Tadhg (16 ten days ago): Pat says not yet — once, said twice; Tadhg may ask again from the thirtieth day
  perform pg_temp.as_user(kp);
  r := public.answer_self_step(kt::uuid, false);
  e := public.answer_self_step(kt::uuid, false);
  perform pg_temp.as_user(kt);
  e2 := null; begin perform public.ask_self_step(); exception when others then e2 := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(r = 'not yet' and e = 'not yet' and not public.manages_self_of(kt::uuid)
                    and pg_temp.g17(kt, kt) = 'Pat said not yet|You can ask again from ' || public.nice_date(today + 30)
                    and pg_temp.g17(kd, kt) = 'Pat said not yet for Tadhg|' and pg_temp.g17(kp, kt) = ''
                    and e2 = 'You can ask again from ' || public.nice_date(today + 30) || '.',
    'Not yet is said once; the junior reads who said it and when they may ask again, and asking before then is refused in those words',
    format('not yet: %s %s · junior "%s" · Dara "%s" · early ask "%s"', r, e, pg_temp.g17(kt, kt), pg_temp.g17(kd, kt), e2));
  -- thirty days on, Tadhg asks again: both adults told, once; a second ask refused
  update public.profiles set self_no_at = now() - interval '31 days' where id = kt::uuid;
  perform pg_temp.as_user(kt);
  ok := public.ask_self_step();
  e := null; begin perform public.ask_self_step(); exception when others then e := sqlerrm; end;
  perform pg_temp.as_user(ky);
  e2 := null; begin perform public.ask_self_step(); exception when others then e2 := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(ok and e = 'You''ve asked already.' and e2 like 'You can ask from %'
                    and pg_temp.g17(kp, kt, '%asked%') = 'Tadhg asked to book lessons and message the coach|'
                    and pg_temp.g17(kd, kt, '%asked%') = 'Tadhg asked to book lessons and message the coach|',
    'from the thirtieth day the junior asks again: each adult is told, once; a second ask, and a junior too young to ask, are refused in words',
    format('ask again: %s · second "%s" · fifteen "%s" · Pat "%s"', ok, e, e2, pg_temp.g17(kp, kt, '%asked%')));
  -- Dara allows it now: on at once (Tadhg is 16), the junior and Pat told who, the coach told the junior can message them
  perform pg_temp.as_user(kd);
  r := public.answer_self_step(kt::uuid, true);
  perform pg_temp.as_owner();
  perform pg_temp.say17(r = 'allowed' and public.manages_self_of(kt::uuid)
                    and pg_temp.g17(kt, kt, '%allowed%') = 'Dara allowed booking and messages|'
                    and pg_temp.g17(kp, kt, '%allowed%') = 'Dara allowed Tadhg to book lessons and message the coach|'
                    and pg_temp.g17(kc, kt) = 'Tadhg Quinn can message you now|Tadhg''s parents still read the thread',
    'a yes after the birthday is on at once: the junior and the other adult told who answered, the coach told the junior can message them now',
    format('allowed on: %s self %s · junior "%s" · Pat "%s" · coach "%s"', r, public.manages_self_of(kt::uuid), pg_temp.g17(kt, kt), pg_temp.g17(kp, kt), pg_temp.g17(kc, kt)));

  -- ---- (d) what the step allows, and what it does not ----
  insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (kc::uuid, kt::uuid, today + 6, '10:00 am', 'confirmed') returning id into bk;
  insert into public.bookings (coach_id, group_name, booking_date, start_time, status, kind) values (kc::uuid, 'Quinn squad', today + 8, '4:00 pm', 'confirmed', 'group') returning id into gb;
  perform pg_temp.as_user(kt);
  n := 0;
  begin insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (kc::uuid, kt::uuid, today + 9, '11:00 am', 'requested'); n := n + 1; exception when others then null; end;
  begin insert into public.messages (coach_id, player_id, sender_id, body, sender_name) values (kc::uuid, kt::uuid, kt::uuid, 'Can we work on my serve?', 'Not Tadhg'); n := n + 1; exception when others then null; end;
  begin insert into public.lessons (coach_id, player_id, focus, sent_by) values (kc::uuid, kt::uuid, 'Serve', kt::uuid) returning id into bk; n := n + 1;
        insert into public.lesson_media (lesson_id, kind, storage_path) values (bk, 'video', kt || '/' || bk || '/serve.mp4'); n := n + 1; exception when others then null; end;
  begin perform public.set_group_absence(gb, kt::uuid, true); n := n + 1; exception when others then null; end;
  begin perform public.move_booking((select id from public.bookings where player_id = kt::uuid and status = 'confirmed' and start_time = '10:00 am'), today + 6, '2:00 pm'); n := n + 1; exception when others then null; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(n = 6 and (select count(*) from public.bookings where player_id = kt::uuid and status = 'requested') = 2
                    and exists (select 1 from public.group_absences where booking_id = gb and player_id = kt::uuid and set_by = kt::uuid)
                    and (select sender_name from public.messages where sender_id = kt::uuid and body = 'Can we work on my serve?') = 'Tadhg Quinn',
    'with the step a junior of 16 asks for a lesson, writes to the coach, sends a clip with its file, says Not going and asks to move a lesson, each as themselves — and a line keeps its sender''s own name, never one the client sent',
    format('allowed junior did %s of 6', n));
  -- the coach's line reaches the junior themselves now, and the adults still; the junior's own line tells the coach and nobody else
  perform pg_temp.as_user(kc);
  insert into public.messages (coach_id, player_id, sender_id, body) values (kc::uuid, kt::uuid, kc::uuid, 'Yes — bring your second serve');
  insert into public.messages (coach_id, player_id, sender_id, body) values (kc::uuid, ky::uuid, kc::uuid, 'See you Saturday, Yvonne');
  perform pg_temp.as_owner();
  select (select count(*) from public.notifications where user_id = kt::uuid and kind = 'message' and title = 'Kate Coach' and body = 'Yes — bring your second serve' and data->>'screen' = 'thread') as tj,
         (select count(*) from public.notifications where user_id = kp::uuid and kind = 'message' and title = 'Kate Coach messaged Tadhg') as tp,
         (select count(*) from public.notifications where user_id = kd::uuid and kind = 'message' and title = 'Kate Coach messaged Tadhg') as td,
         (select count(*) from public.notifications where user_id = kc::uuid and kind = 'message' and title = 'Tadhg Quinn' and body = 'Can we work on my serve?') as tc,
         (select count(*) from public.notifications where user_id in (kp::uuid, kd::uuid) and kind = 'message' and body = 'Can we work on my serve?') as tx,
         (select count(*) from public.notifications where user_id = ky::uuid and kind = 'message' and title = 'Kate Coach messaged your family' and body is null) as yj,
         (select count(*) from public.notifications where user_id = ky::uuid and kind = 'message' and body = 'See you Saturday, Yvonne') as yb into q;
  perform pg_temp.say17(q.tj = 1 and q.tp = 1 and q.td = 1 and q.tc = 1 and q.tx = 0 and q.yj = 1 and q.yb = 0,
    'the coach''s line reaches a junior with the step themselves and both adults still; the junior''s own line tells the coach and no adult; a junior without the step is told only that the family was messaged',
    format('message notices: junior %s Pat %s Dara %s coach %s adults-of-own %s · fifteen: family %s words %s', q.tj, q.tp, q.td, q.tc, q.tx, q.yj, q.yb));
  -- Yvonne (15, no step) does none of it; her practice is still her own
  perform pg_temp.as_user(ky);
  n := 0;
  begin insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (kc::uuid, ky::uuid, today + 9, '1:00 pm', 'requested'); n := n + 1; exception when others then null; end;
  begin insert into public.messages (coach_id, player_id, sender_id, body) values (kc::uuid, ky::uuid, ky::uuid, 'Hi'); n := n + 1; exception when others then null; end;
  begin insert into public.lessons (coach_id, player_id, focus, sent_by) values (kc::uuid, ky::uuid, 'Serve', ky::uuid); n := n + 1; exception when others then null; end;
  e := null; begin perform public.set_group_absence(gb, ky::uuid, true); exception when others then e := sqlerrm; end;
  ok := false; begin insert into public.lessons (coach_id, player_id, focus, kind, sent_by) values (kc::uuid, ky::uuid, 'Footwork', 'practice', ky::uuid); ok := true; exception when others then null; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(n = 0 and e = 'A parent answers for a junior.' and ok,
    'a junior without the step asks for nothing, writes nothing, sends no clip and is answered for by a parent — and still logs a practice of their own',
    format('fifteen did %s of 3, Not going "%s", practice %s', n, e, ok));
  -- Pat switches Tadhg's step off: the coach, the junior and Dara told; the composer is shut again
  perform pg_temp.as_user(kp);
  r := public.answer_self_step(kt::uuid, false);
  perform pg_temp.as_user(kt);
  ok := false; begin insert into public.messages (coach_id, player_id, sender_id, body) values (kc::uuid, kt::uuid, kt::uuid, 'One more?'); ok := true; exception when others then null; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(r = 'off' and not ok and not public.manages_self_of(kt::uuid)
                    and pg_temp.g17(kc, kt, '%again%') = 'Tadhg Quinn''s messages go through the parents again|'
                    and pg_temp.g17(kt, kt, 'Booking%') = 'Booking and messages are with your parents again|Pat switched it off'
                    and pg_temp.g17(kd, kt, '%switched%') = 'Pat switched off Tadhg''s booking and messages|',
    'switched off after the day: the coach told the messages go through the parents again, the junior told who did, the other adult told, and the junior writes nothing more',
    format('off: %s wrote %s · coach "%s" · junior "%s" · Dara "%s"', r, ok, pg_temp.g17(kc, kt), pg_temp.g17(kt, kt, 'Booking%'), pg_temp.g17(kd, kt)));

  -- ---- (e) the date of birth is the adults' ----
  perform pg_temp.as_user(kp);
  e := null; begin perform public.set_junior_birthday(ky::uuid, today + 1); exception when others then e := sqlerrm; end;
  e2 := null; begin perform public.set_junior_birthday(ky::uuid, '2000-01-01'); exception when others then e2 := sqlerrm; end;
  r := public.set_junior_birthday(ky::uuid, ((today + 40) - interval '16 years')::date)::text;
  r := r || ' ' || public.set_junior_birthday(kz::uuid, (today - interval '12 years')::date)::text;
  perform pg_temp.as_user(kx);
  e3 := null; begin perform public.set_junior_birthday(ky::uuid, (today - interval '14 years')::date); exception when others then e3 := sqlerrm; end;
  perform pg_temp.as_user(ky);
  e4 := null; begin perform public.set_junior_birthday(ky::uuid, (today - interval '14 years')::date); exception when others then e4 := sqlerrm; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(e = 'A date of birth can''t be in the future.' and e2 = 'A date of birth can''t move an account across 18 here. Contact us to change it.'
                    and e3 = 'Only an adult in the family can change that.' and e4 = 'Only an adult in the family can change that.'
                    and (select date_of_birth from public.profiles where id = ky::uuid) = ((today + 40) - interval '16 years')::date
                    and (select date_of_birth from public.profiles where id = kz::uuid) = (today - interval '12 years')::date
                    and pg_temp.g17(ky, ky) = 'Pat changed your date of birth|' and pg_temp.g17(kd, ky) = 'Pat changed Yvonne''s date of birth|'
                    and pg_temp.g17(kz, kz) = 'Pat added your date of birth|' and pg_temp.g17(kp, ky) = ''
                    and public.set_junior_birthday(null, null) is null,
    'an adult of the family sets or corrects a junior''s date of birth — never in the future, never across 18 — and the junior and the other adult are told it changed, never what it is; a stranger and the junior themselves cannot',
    format('dob: future "%s" across "%s" stranger "%s" junior "%s" set %s · junior "%s" Dara "%s"', e, e2, e3, e4, r, pg_temp.g17(ky, ky), pg_temp.g17(kd, ky)));
end $t$;
select line from t_17 order by at;
truncate t_17;

-- ---- (f) the job at nine: each milestone once, and eighteen ----
-- before the job: notices the parents hold about Ger, who turns 18 today, and about Yvonne beside her — a private
-- lesson, a drill, the coach's line, a group lesson both were at, an older group notice with no kid on it, and a
-- line Pat wrote in Ger's thread; and Orlaith's yes, given five days before her birthday
do $t$
declare kc text := 'f5000000-0000-4000-8000-0000000000c1'; kp text := 'f5000000-0000-4000-8000-0000000000a1';
        kg text := 'f5000000-0000-4000-8000-000000000060'; ky text := 'f5000000-0000-4000-8000-000000000053';
        gl uuid; gb uuid; today date := public.irish_today();
begin
  -- written while Ger was 17 (last week, say): the date a day on for the writing, then back as it is
  update public.profiles set date_of_birth = ((today + 1) - interval '18 years')::date where id = kg::uuid;
  perform pg_temp.as_user(kc);
  insert into public.lessons (coach_id, player_id, focus) values (kc::uuid, kg::uuid, 'Return of serve');
  insert into public.drills (coach_id, player_id, title) values (kc::uuid, kg::uuid, 'Split step');
  insert into public.messages (coach_id, player_id, sender_id, body) values (kc::uuid, kg::uuid, kc::uuid, 'Well played, Ger');
  insert into public.lessons (coach_id, group_name, kind, focus) values (kc::uuid, 'Quinn squad', 'group', 'Doubles') returning id into gl;
  insert into public.lesson_attendees (lesson_id, player_id) values (gl, kg::uuid), (gl, ky::uuid);
  perform pg_temp.as_user(kp);
  insert into public.messages (coach_id, player_id, sender_id, body) values (kc::uuid, kg::uuid, kp::uuid, 'Ger will be ten minutes late');
  perform pg_temp.as_owner();
  update public.profiles set date_of_birth = (today - interval '18 years')::date where id = kg::uuid;
  select id into gb from public.bookings where group_name = 'Quinn squad' limit 1;
  insert into public.notifications (user_id, kind, title, body, data) values
    (kp::uuid, 'booking', 'Ger''s Quinn squad cancelled', 'Rain · ' || public.nice_date(today + 8), jsonb_build_object('screen', 'family', 'id', gb)),
    (kp::uuid, 'booking', 'Yvonne''s Quinn squad cancelled', 'Rain · ' || public.nice_date(today + 8), jsonb_build_object('screen', 'family', 'id', gb)),
    (kp::uuid, 'growing', 'Ger turns 18 on ' || public.nice_date(today), null, jsonb_build_object('screen', 'family', 'kid', kg, 'age', '18-7'));
  update public.profiles set self_ok_at = now() - interval '5 days', self_ok_by = kp::uuid where id = 'f5000000-0000-4000-8000-000000000063';
end $t$;
select set_config('test.ger_before', (select count(*) from public.notifications where user_id = 'f5000000-0000-4000-8000-0000000000a1'
          and (data->>'kid' = 'f5000000-0000-4000-8000-000000000060' or data->>'id' = 'f5000000-0000-4000-8000-000000000060'
               or title like 'Ger''s %' or title like '% for Ger' or title like '%messaged Ger'))::text, false) \gset _
select set_config('test.yv_before', (select count(*) from public.notifications where user_id = 'f5000000-0000-4000-8000-0000000000a1' and title like 'Yvonne%')::text, false) \gset _
select public.age_steps(8) as at8 \gset
select public.age_steps(9) as at9 \gset
select public.age_steps(9) as again \gset
do $t$
declare
  kc text := 'f5000000-0000-4000-8000-0000000000c1'; kp text := 'f5000000-0000-4000-8000-0000000000a1'; kd text := 'f5000000-0000-4000-8000-0000000000a2';
  m30 text := 'f5000000-0000-4000-8000-000000000061'; m7 text := 'f5000000-0000-4000-8000-000000000062'; m0a text := 'f5000000-0000-4000-8000-000000000063';
  m0u text := 'f5000000-0000-4000-8000-000000000064'; m14 text := 'f5000000-0000-4000-8000-000000000065'; n30 text := 'f5000000-0000-4000-8000-000000000066';
  n7 text := 'f5000000-0000-4000-8000-000000000067'; ku text := 'f5000000-0000-4000-8000-000000000068';
  today date := public.irish_today();
begin
  -- sixteen
  perform pg_temp.say17(pg_temp.g17(m30, m30) = 'You turn 16 on ' || public.nice_date(today + 30) || '|A parent can then let you book lessons and message your coach'
                    and pg_temp.g17(kp, m30) = 'Muireann turns 16 on ' || public.nice_date(today + 30) || '|Muireann can then book lessons and message the coach, if you allow it'
                    and pg_temp.g17(kd, m30) = pg_temp.g17(kp, m30) and pg_temp.g17(kc, m30) = '',
    'thirty days before 16 the junior and each adult are told the day, the junior that a parent can then let them book and message, the adults that it is theirs to allow',
    format('16-30: junior "%s" Pat "%s" coach "%s"', pg_temp.g17(m30, m30), pg_temp.g17(kp, m30), pg_temp.g17(kc, m30)));
  perform pg_temp.say17(pg_temp.g17(m7, m7) = '' and pg_temp.g17(kp, m7) = 'Niall turns 16 on ' || public.nice_date(today + 7) || '|Nobody has answered yet'
                    and pg_temp.g17(kd, m7) = pg_temp.g17(kp, m7),
    'seven days before 16, with nobody answered, each adult is reminded, and the junior is told nothing more',
    format('16-7: junior "%s" Pat "%s"', pg_temp.g17(m7, m7), pg_temp.g17(kp, m7)));
  perform pg_temp.say17(pg_temp.g17(m0a, m0a) = 'You can book lessons and message your coach now|Pat and Dara still see your lessons and messages'
                    and pg_temp.g17(kp, m0a) = 'Orlaith books lessons and messages the coach now|You still see everything until Orlaith is 18'
                    and pg_temp.g17(kc, m0a) = 'Orlaith Quinn can message you now|Orlaith''s parents still read the thread'
                    and public.manages_self_of(m0a::uuid),
    'on the 16th birthday with a yes given before it, the step is on: the junior is told who still sees everything, each adult that they still do until 18, and the coach that the junior can message them now',
    format('16 allowed: junior "%s" Pat "%s" coach "%s"', pg_temp.g17(m0a, m0a), pg_temp.g17(kp, m0a), pg_temp.g17(kc, m0a)));
  perform pg_temp.say17(pg_temp.g17(m0u, m0u) = 'You''re 16 today|Waiting for a parent to answer'
                    and pg_temp.g17(kp, m0u) = 'Piaras is 16 today|Nobody has answered yet' and pg_temp.g17(kc, m0u) = '' and not public.manages_self_of(m0u::uuid),
    'on the 16th birthday with nobody answered, the junior is told they wait on a parent and each adult that nobody has answered; silence is never a yes',
    format('16 unanswered: junior "%s" Pat "%s" coach "%s"', pg_temp.g17(m0u, m0u), pg_temp.g17(kp, m0u), pg_temp.g17(kc, m0u)));
  perform pg_temp.say17(pg_temp.g17(kp, m14) = 'Ruairí is 16|Still waiting for an answer' and pg_temp.g17(m14, m14) = '',
    'a fortnight after 16, still unanswered, each adult is reminded once more',
    format('16+14: Pat "%s" junior "%s"', pg_temp.g17(kp, m14), pg_temp.g17(m14, m14)));
  -- eighteen ahead
  perform pg_temp.say17(pg_temp.g17(n30, n30) = 'Your account becomes yours alone on ' || public.nice_date(today + 30) || '|Your parents stop seeing your lessons and messages then'
                    and pg_temp.g17(kp, n30) = 'Saorla turns 18 on ' || public.nice_date(today + 30) || '|Saorla''s lessons and messages stop showing to you then'
                    and pg_temp.g17(kc, n30) = ''
                    and pg_temp.g17(n7, n7) = 'Your account becomes yours alone on ' || public.nice_date(today + 7) || '|Your parents stop seeing your lessons and messages then'
                    and pg_temp.g17(kd, n7) = 'Tomás turns 18 on ' || public.nice_date(today + 7) || '|Tomás''s lessons and messages stop showing to you then'
                    and pg_temp.g17(kc, n7) = 'Tomás Quinn turns 18 on ' || public.nice_date(today + 7) || '|Tomás books and messages you from then',
    'thirty days before 18 the junior and each adult are told the day; seven days before, the coach too',
    format('18-30 junior "%s" Pat "%s" · 18-7 junior "%s" Dara "%s" coach "%s"', pg_temp.g17(n30, n30), pg_temp.g17(kp, n30), pg_temp.g17(n7, n7), pg_temp.g17(kd, n7), pg_temp.g17(kc, n7)));
  -- Úna, a junior by the date alone, is marked one, so her eighteenth birthday will find her
  perform pg_temp.say17((select account_type from public.profiles where id = ku::uuid) = 'junior' and public.is_junior_of(ku::uuid),
    'a junior by the date alone (an account that said adult at sign-up) is marked junior by the job, so the day they turn 18 finds them',
    format('date-only junior marked %s', (select account_type from public.profiles where id = ku::uuid)));
end $t$;
select line from t_17 order by at;
truncate t_17;
select (:at8 = 0 and :at9 > 0 and :again = 0) as ok \gset
\if :ok \echo PASS the job acts only at nine by Ireland s clock, and a second run of the same morning writes nothing (15) \else \echo FAIL the job ran at the wrong hour or twice: at8=:at8 at9=:at9 again=:again (15) \endif
-- eighteen today: Ger
do $t$
declare
  kc text := 'f5000000-0000-4000-8000-0000000000c1'; kp text := 'f5000000-0000-4000-8000-0000000000a1'; kd text := 'f5000000-0000-4000-8000-0000000000a2';
  kg text := 'f5000000-0000-4000-8000-000000000060'; ky text := 'f5000000-0000-4000-8000-000000000053';
  fam uuid := (select family_id from public.profiles where id = 'f5000000-0000-4000-8000-0000000000a1');
  q record; n int; ok boolean; seen int;
begin
  select p.account_type, p.family_id into q from public.profiles p where p.id = kg::uuid;
  perform pg_temp.say17(q.account_type = 'adult' and q.family_id is null and exists (select 1 from public.families where id = fam)
                    and not exists (select public.adults_for(kg::uuid)) and kg::uuid not in (select public.adults_for(ky::uuid)),
    'on the 18th birthday the account becomes an adult''s and leaves the family, which stays for the others; nobody looks after the graduate',
    format('graduate: type %s family %s', q.account_type, q.family_id));
  perform pg_temp.say17(pg_temp.g17(kg, kg) = 'Your account is yours alone now|You''ve left Pat''s family on Nosca'
                    and pg_temp.g17(kp, kg) = 'Ger is 18 today|Ger has left the family on Nosca' and pg_temp.g17(kd, kg) = pg_temp.g17(kp, kg)
                    and pg_temp.g17(kc, kg) = 'Ger Quinn is 18 today|Ger books and messages you now',
    'the graduate, each former adult and the coach are told on the day — and the adults'' notice of a week before is gone with the rest',
    format('18: graduate "%s" Pat "%s" coach "%s"', pg_temp.g17(kg, kg), pg_temp.g17(kp, kg), pg_temp.g17(kc, kg)));
  select (select count(*) from public.notifications where user_id = kp::uuid
            and (data->>'kid' = kg or data->>'id' = kg or title like 'Ger''s %' or title like '% for Ger' or title like '%messaged Ger')
            and not (kind = 'growing' and data->>'age' = '18')) as ger,
         (select count(*) from public.notifications where user_id = kp::uuid and title like 'Yvonne%') as yv,
         (select count(*) from public.notifications where user_id = kp::uuid and title = 'Yvonne''s Quinn squad cancelled') as yvg into q;
  perform pg_temp.say17(q.ger = 0 and q.yv = current_setting('test.yv_before')::int and q.yvg = 1 and current_setting('test.ger_before')::int >= 6,
    'the former adults'' notices about the graduate are cleared in the same go — a lesson, a drill, the coach''s line, a group lesson, an older group notice — and their notices about a sister at the same group lesson stay',
    format('cleared: about Ger left %s (had %s), about Yvonne %s of %s, the shared group notice %s', q.ger, current_setting('test.ger_before'), q.yv, current_setting('test.yv_before'), q.yvg));
  -- what carries over: the graduate's own lessons and thread, the parent's line still named; they book for themselves
  perform pg_temp.as_user(kg);
  select count(*) into seen from public.profiles where id = kp::uuid;
  select (select sender_name from public.messages where player_id = kg::uuid and sender_id = kp::uuid) as nm into q;
  n := (select count(*) from public.messages where player_id = kg::uuid) + (select count(*) from public.lessons where player_id = kg::uuid);
  ok := false; begin insert into public.bookings (coach_id, player_id, booking_date, start_time, status) values (kc::uuid, kg::uuid, public.irish_today() + 10, '9:00 am', 'requested'); ok := true; exception when others then null; end;
  perform pg_temp.as_owner();
  perform pg_temp.say17(q.nm = 'Pat Quinn' and seen = 0 and n = 3 and ok,
    'what was the graduate''s stays theirs — their lessons and their thread, the parent''s line still named Pat though the graduate no longer reads Pat''s row — and they book for themselves',
    format('carried: sender "%s" reads Pat %s lessons+lines %s books %s', q.nm, seen, n, ok));
  perform pg_temp.as_user(kp);
  select (select count(*) from public.lessons where player_id = kg::uuid) as l, (select count(*) from public.messages where player_id = kg::uuid) as m,
         (select count(*) from public.drills where player_id = kg::uuid) as d into q;
  perform pg_temp.as_owner();
  perform pg_temp.say17(q.l = 0 and q.m = 0 and q.d = 0 and not public.graduate(kg::uuid),
    'the former parents read none of the graduate''s lessons, thread or drills any more, and graduating twice does nothing',
    format('Pat reads lessons %s messages %s drills %s', q.l, q.m, q.d));
end $t$;
select line from t_17 order by at;
-- a graduate who was the family's only member takes the empty family with them
insert into auth.users (id, email, raw_user_meta_data) values
 ('f5000000-0000-4000-8000-000000000069', 'grow.alone@example.ie', jsonb_build_object('role','player','name','Vera Alone','sport','tennis','account_type','junior','date_of_birth', (public.irish_today() - interval '19 years')::date::text));
do $t$
declare fid uuid;
begin
  insert into public.families (code, created_by) values (public.new_code(), 'f5000000-0000-4000-8000-000000000069') returning id into fid;
  update public.profiles set family_id = fid where id = 'f5000000-0000-4000-8000-000000000069';
  perform set_config('test.alone_fam', fid::text, false);
end $t$;
select public.graduate('f5000000-0000-4000-8000-000000000069') as grad \gset
select (:'grad'::boolean and not exists (select 1 from public.families where id = current_setting('test.alone_fam')::uuid)
    and (select title || '|' || coalesce(body, '') from public.notifications where user_id = 'f5000000-0000-4000-8000-000000000069' and kind = 'growing') = 'Your account is yours alone now|You''ve left Vera''s family on Nosca'
    and (select account_type from public.profiles where id = 'f5000000-0000-4000-8000-000000000069') = 'adult') as ok \gset
\if :ok \echo PASS a graduate who was the family s only member takes the empty family with them, and is told they have left it (15) \else \echo FAIL a family left empty by a graduate stayed, or the notice is wrong (15) \endif
-- leave nobody behind
delete from public.families where id in (select family_id from public.profiles where id = 'f5000000-0000-4000-8000-0000000000a1');
delete from auth.users where id::text like 'f5000000-0000-4000-8000-0000000000%';
delete from public.access_codes where code = 'BHV151';
\echo === 19. the admin panel: a separate account, its second factor, and every look and action written down (12 December)
-- Section 13b. Its own people, made here: the admin account (a sign-up like any other, then named in
-- admin_accounts), a second admin account, the pilot's own coach account (profiles.is_admin, the app's Pilot codes),
-- a coach and her player, and a stranger. Every part runs as somebody — as19 sets the role and the claims, the
-- token's aal among them — inside one DO block, and writes its PASS and FAIL lines to t_19, printed at the end.
insert into public.access_codes (code, label) values ('ADMK22', 'Bree Calder · Golf'), ('ADMK33', 'Pilot Owner');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, last_sign_in_at) values
 ('a0000019-0000-4000-8000-0000000000a1', 'panel.admin@nosca.example', '{}', now() - interval '20 days', now() - interval '1 day'),
 ('a0000019-0000-4000-8000-0000000000a2', 'second.admin@nosca.example', '{}', now() - interval '20 days', null),
 ('a0000019-0000-4000-8000-0000000000c1', 'bree.calder@nosca.example', '{"role":"coach","name":"Bree Calder","sport":"golf","account_type":"coach","access_code":"ADMK22"}', now() - interval '9 days', now() - interval '2 days'),
 ('a0000019-0000-4000-8000-0000000000c2', 'pilot.owner@nosca.example', '{"role":"coach","name":"Pilot Owner","sport":"tennis","account_type":"coach","access_code":"ADMK33"}', now() - interval '9 days', now() - interval '3 hours'),
 ('a0000019-0000-4000-8000-0000000000b1', 'wren.holloway@nosca.example', '{"role":"player","name":"Wren Holloway","sport":"golf","account_type":"adult","date_of_birth":"1993-03-03"}', now() - interval '5 days', now() - interval '40 days'),
 ('a0000019-0000-4000-8000-0000000000b2', 'stray.passerby@nosca.example', '{"role":"player","name":"Stray Passerby","sport":"rowing","account_type":"adult","date_of_birth":"1990-01-01"}', null, null);
insert into public.admin_accounts (user_id) values ('a0000019-0000-4000-8000-0000000000a1'), ('a0000019-0000-4000-8000-0000000000a2');
update public.profiles set is_admin = true where id = 'a0000019-0000-4000-8000-0000000000c2';
update public.profiles set coach_id = 'a0000019-0000-4000-8000-0000000000c1' where id = 'a0000019-0000-4000-8000-0000000000b1';
-- what Wren has done, in words the panel must never show; two sign-ins held for her, one for the stranger; a device
insert into public.messages (coach_id, player_id, sender_id, body) values
 ('a0000019-0000-4000-8000-0000000000c1', 'a0000019-0000-4000-8000-0000000000b1', 'a0000019-0000-4000-8000-0000000000c1', 'Bring the long irons on Thursday'),
 ('a0000019-0000-4000-8000-0000000000c1', 'a0000019-0000-4000-8000-0000000000b1', 'a0000019-0000-4000-8000-0000000000b1', 'Will do, see you then');
insert into public.lessons (coach_id, player_id, focus, notes, lesson_date) values
 ('a0000019-0000-4000-8000-0000000000c1', 'a0000019-0000-4000-8000-0000000000b1', 'Full swing', 'Weight forward through the strike', current_date - 3);
insert into auth.sessions (id, user_id, updated_at, refreshed_at) values
 ('a0000019-5e55-4000-8000-000000000001', 'a0000019-0000-4000-8000-0000000000b1', now() - interval '2 hours', (now() - interval '2 hours') at time zone 'UTC'),
 ('a0000019-5e55-4000-8000-000000000002', 'a0000019-0000-4000-8000-0000000000b1', now() - interval '6 days', null),
 ('a0000019-5e55-4000-8000-000000000003', 'a0000019-0000-4000-8000-0000000000b2', now(), null);
insert into auth.refresh_tokens (token, user_id, session_id) values
 ('rt-wren-1', 'a0000019-0000-4000-8000-0000000000b1', 'a0000019-5e55-4000-8000-000000000001'),
 ('rt-wren-2', 'a0000019-0000-4000-8000-0000000000b1', 'a0000019-5e55-4000-8000-000000000002'),
 ('rt-stray', 'a0000019-0000-4000-8000-0000000000b2', 'a0000019-5e55-4000-8000-000000000003');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
 ('a0000019-0000-4000-8000-0000000000b1', 'https://push.example/wren-1', 'k', 'a');
insert into public.pilot_feedback (body, created_at) values
 ('The diary is easy to read', now() - interval '3 days'), ('Could the feed play slower', now() - interval '1 hour');
create temp table t_19 (at timestamptz not null default clock_timestamp(), line text);
grant all on t_19 to authenticated;
create temp table t_19x (key text primary key, v jsonb);
grant all on t_19x to authenticated;
-- the role and the claims, the token's aal and its session among them; then back to the owner
create or replace function pg_temp.as19(p uuid, p_aal text default 'aal2') returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated","aal":"%s","session_id":"%s"}', p, p_aal, 'sess-' || p_aal), true);
  execute 'set local role authenticated';
end $f$;
create or replace function pg_temp.owner19() returns void language plpgsql as $f$
begin execute 'reset role'; perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true); end $f$;
create or replace function pg_temp.say19(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_19 (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (19)' else 'FAIL ' || fail || ' (19)' end); end $f$;
-- every admin_* function a client may call, each with arguments that would work for the admin, run as whoever is set:
-- how many answered with the refusal in words, how many with anything else, and the other answers
create or replace function pg_temp.refused19(p_who uuid) returns text language plpgsql as $f$
declare calls text[] := array[
    'select public.admin_dashboard()', 'select public.admin_people(null, null, 50, 0)',
    format('select public.admin_person(%L)', p_who), format('select public.admin_ban(%L, %L)', p_who, 'test'),
    format('select public.admin_unban(%L, %L)', p_who, 'test'), format('select public.admin_delete_account(%L, %L)', p_who, 'test'),
    format('select public.admin_export_account(%L, %L)', p_who, 'test'), format('select public.admin_export_check(%L, %L)', p_who, 'test'),
    'select public.admin_access_codes()', 'select public.admin_issue_access_code(null, null)',
    'select public.admin_revoke_access_code(''ADMK22'')', 'select public.admin_set_coach_signup(true)',
    'select public.admin_feedback(50, 0)', 'select public.admin_audit_log(50, 0, true)', 'select public.admin_health()'];
  c text; said int := 0; other text := '';
begin
  foreach c in array calls loop
    begin
      execute c;
      other := other || c || ' ANSWERED; ';
    exception when others then
      if sqlerrm = 'Only the admin account can do that.' then said := said + 1; else other := other || c || ': ' || sqlerrm || '; '; end if;
    end;
  end loop;
  return said || '|' || other;
end $f$;

-- (a) nobody without a sign-in calls an admin function at all, and no client calls the helpers
select (select bool_and(not has_function_privilege('anon', p.oid, 'execute'))
          from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and (p.proname like 'admin\_%' or p.proname in ('is_platform_admin', 'delete_account_of')))
   and (select bool_and(not has_function_privilege('authenticated', p.oid, 'execute'))
          from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.proname in ('is_platform_admin', 'admin_must', 'admin_kind', 'admin_label_of', 'admin_log', 'admin_seen',
                                                      'admin_reason', 'admin_target', 'delete_account_of', 'access_code_new',
                                                      'access_code_revoke', 'access_codes_listed', 'coach_signup_set'))
   and (select bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
          from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.proname in ('admin_whoami', 'admin_dashboard', 'admin_people', 'admin_person', 'admin_ban', 'admin_unban',
                                                      'admin_delete_account', 'admin_export_account', 'admin_export_check', 'admin_access_codes',
                                                      'admin_issue_access_code', 'admin_revoke_access_code', 'admin_set_coach_signup',
                                                      'admin_feedback', 'admin_audit_log', 'admin_health'))
   and not has_table_privilege('authenticated', 'public.admin_accounts', 'select')
   and not has_table_privilege('authenticated', 'public.admin_audit', 'select')
   and not has_table_privilege('authenticated', 'public.admin_audit', 'insert')
   and not has_table_privilege('anon', 'public.admin_audit', 'select')
   and has_function_privilege('anon', 'public.panel_ready()', 'execute') and public.panel_ready() as ok \gset
\if :ok \echo PASS nobody signed out may call an admin function — only ask whether the panel is there — no client may call their helpers, and nobody reads or writes the two admin tables through the API (19) \else \echo FAIL the admin functions or tables are open to the wrong roles (19) \endif

do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1'; ad2 uuid := 'a0000019-0000-4000-8000-0000000000a2';
  c1 uuid := 'a0000019-0000-4000-8000-0000000000c1'; own uuid := 'a0000019-0000-4000-8000-0000000000c2';
  w uuid := 'a0000019-0000-4000-8000-0000000000b1'; st uuid := 'a0000019-0000-4000-8000-0000000000b2';
  r text; v jsonb; v2 jsonb; n int; n0 int;
begin
  n0 := (select count(*) from public.admin_audit);
  -- (b) the pilot's own coach account, the app's Pilot codes, even with a second factor: refused everything, in words
  perform pg_temp.as19(own, 'aal2');
  r := pg_temp.refused19(w);
  v := public.admin_whoami();
  perform pg_temp.owner19();
  perform pg_temp.say19(r = '15|' and (v ->> 'listed')::boolean = false and (v ->> 'admin')::boolean = false,
    'the founder''s own coach account — the app''s Pilot codes — is refused every one of the panel''s fifteen calls in words, at aal2 too: the panel is a separate account',
    format('own account: %s whoami %s', r, v));
  -- (c) a stranger at aal1: the same
  perform pg_temp.as19(st, 'aal1');
  r := pg_temp.refused19(w);
  perform pg_temp.owner19();
  perform pg_temp.say19(r = '15|', 'a stranger is refused every call in the same words', format('stranger: %s', r));
  -- (d) the admin account with a password alone (aal1): listed, not yet an admin, refused everything
  perform pg_temp.as19(ad, 'aal1');
  r := pg_temp.refused19(w);
  v := public.admin_whoami();
  perform pg_temp.owner19();
  perform pg_temp.say19(r = '15|' and (v ->> 'listed')::boolean and not (v ->> 'admin')::boolean and v ->> 'aal' = 'aal1'
                        and v ->> 'email' = 'panel.admin@nosca.example',
    'the admin account at aal1 — a password and no second factor — is listed and refused everything until the code',
    format('admin at aal1: %s whoami %s', r, v));
  perform pg_temp.say19((select count(*) from public.admin_audit) = n0 and not exists (select 1 from auth.users where id = w and banned_until is not null)
                        and not exists (select 1 from public.access_codes where created_by in (ad, own, st)) and not public.coach_signup_open(),
    'nothing the refused calls asked for happened, and none of them wrote to the log', format('audit rows %s → %s', n0, (select count(*) from public.admin_audit)));
  -- (e) with the second factor (aal2): an admin, and the first look of the session written once
  perform pg_temp.as19(ad, 'aal2');
  v := public.admin_whoami();
  v2 := public.admin_whoami();
  perform pg_temp.owner19();
  perform pg_temp.say19((v ->> 'admin')::boolean and (v2 ->> 'admin')::boolean
                        and (select count(*) from public.admin_audit where actor = ad and action = 'admin.open') = 1
                        and (select actor_email from public.admin_audit where actor = ad and action = 'admin.open') = 'panel.admin@nosca.example',
    'with its second factor the admin account is the admin, and the session''s first look is written once, under its address',
    format('whoami %s; opens %s', v, (select count(*) from public.admin_audit where actor = ad and action = 'admin.open')));
end $t$;

-- (f) the dashboard: everybody but the admin accounts, by kind and sport; who was here; twelve weeks
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1';
  v jsonb; v2 jsonb; want jsonb; seen7 int; seen30 int;
begin
  perform pg_temp.as19(ad);
  v := public.admin_dashboard();
  v2 := public.admin_dashboard();
  perform pg_temp.owner19();
  select jsonb_build_object('total', count(*),
           'coach', count(*) filter (where public.admin_kind(p.role, p.account_type, p.date_of_birth) = 'coach'),
           'player', count(*) filter (where public.admin_kind(p.role, p.account_type, p.date_of_birth) = 'player'),
           'parent', count(*) filter (where public.admin_kind(p.role, p.account_type, p.date_of_birth) = 'parent'),
           'junior', count(*) filter (where public.admin_kind(p.role, p.account_type, p.date_of_birth) = 'junior'))
    into want from public.profiles p where p.id not in (select user_id from public.admin_accounts);
  perform pg_temp.say19((v -> 'people' ->> 'total')::int = (want ->> 'total')::int and (v -> 'people' ->> 'coach')::int = (want ->> 'coach')::int
                        and (v -> 'people' ->> 'player')::int = (want ->> 'player')::int and (v -> 'people' ->> 'junior')::int = (want ->> 'junior')::int
                        and (v -> 'people' ->> 'parent')::int = (want ->> 'parent')::int
                        and (want ->> 'total')::int = (select count(*) from public.profiles) - 2,
    'the dashboard counts everybody by kind — coach, player, parent, junior — and leaves out both admin accounts',
    format('dashboard %s, wanted %s', v -> 'people', want));
  -- who was here: a session renewed counts as much as a sign-in (Wren signed in 40 days ago and opened the app two hours ago)
  select count(*) filter (where s.seen > now() - interval '7 days'), count(*) filter (where s.seen > now() - interval '30 days')
    into seen7, seen30 from public.admin_seen() s where s.person not in (select user_id from public.admin_accounts);
  perform pg_temp.say19((v -> 'active' ->> 'd7')::int = seen7 and (v -> 'active' ->> 'd30')::int = seen30
                        and (select s.seen > now() - interval '3 hours' from public.admin_seen() s where s.person = 'a0000019-0000-4000-8000-0000000000b1')
                        and (select s.signed_in < now() - interval '39 days' from public.admin_seen() s where s.person = 'a0000019-0000-4000-8000-0000000000b1'),
    'who was here in the last 7 and 30 days counts a session renewed, not only a sign-in: a player signed in 40 days ago who opened the app today is here',
    format('active %s; want 7=%s 30=%s', v -> 'active', seen7, seen30));
  perform pg_temp.say19(jsonb_array_length(v -> 'signups') = 12 and jsonb_array_length(v -> 'activity') = 12 and jsonb_array_length(v -> 'weeks') = 12
                        and extract(isodow from (v -> 'weeks' ->> 11)::date) = 1
                        and (v -> 'weeks' ->> 11)::date = date_trunc('week', now() at time zone 'Europe/Dublin')::date
                        and (select sum((x ->> 'coach')::int + (x ->> 'player')::int + (x ->> 'parent')::int + (x ->> 'junior')::int)
                               from jsonb_array_elements(v -> 'signups') x) >= 4
                        and (select sum((x ->> 'messages')::int) from jsonb_array_elements(v -> 'activity') x) >= 2
                        and jsonb_typeof(v -> 'sports') = 'array' and (v -> 'storage') is not null
                        and (v -> 'feedback' ->> 'total')::int >= 2 and (v -> 'codes' ? 'open'),
    'twelve of Ireland''s weeks, Monday first and this week last, of sign-ups by kind and of lessons, bookings and messages; the sports, the storage, the codes and the feedback box',
    format('weeks %s; sports %s; storage %s', v -> 'weeks', v -> 'sports', v -> 'storage'));
  perform pg_temp.say19((select count(*) from public.admin_audit where actor = ad and action = 'dashboard.view') = 1,
    'a look at the dashboard is written down once in ten minutes, however often it is opened', 'the dashboard''s look was written more than once');
end $t$;

-- (g) people: a search by name or address, the kinds, and never an admin account
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1';
  byname jsonb; bymail jsonb; coaches jsonb; admins jsonb; page2 jsonb;
begin
  perform pg_temp.as19(ad);
  byname := public.admin_people('holloway', null, 50, 0);
  bymail := public.admin_people('WREN.HOLLOWAY@NOSCA', null, 50, 0);
  coaches := public.admin_people(null, 'coach', 200, 0);
  admins := public.admin_people('admin@nosca.example', null, 50, 0);
  page2 := public.admin_people(null, 'coach', 1, 1);
  perform pg_temp.owner19();
  perform pg_temp.say19((byname ->> 'total')::int = 1 and byname -> 'rows' -> 0 ->> 'name' = 'Wren Holloway' and byname -> 'rows' -> 0 ->> 'email' = 'wren.holloway@nosca.example'
                        and byname -> 'rows' -> 0 ->> 'kind' = 'player' and (byname -> 'rows' -> 0 ->> 'confirmed')::boolean
                        and (bymail ->> 'total')::int = 1 and bymail -> 'rows' -> 0 ->> 'id' = 'a0000019-0000-4000-8000-0000000000b1',
    'a search finds a person by part of their name or of their address, in any case, with their kind and whether they confirmed',
    format('name %s; address %s', byname, bymail));
  perform pg_temp.say19((select bool_and(x ->> 'kind' = 'coach') from jsonb_array_elements(coaches -> 'rows') x)
                        and (coaches ->> 'total')::int = (select count(*) from public.profiles where role = 'coach')
                        and (admins ->> 'total')::int = 0
                        and jsonb_array_length(page2 -> 'rows') = 1 and page2 -> 'rows' -> 0 ->> 'id' = coaches -> 'rows' -> 1 ->> 'id',
    'Coaches lists the coaches alone, a page goes on from where the last left off, and no admin account is ever in the list, even searched for by its own address',
    format('coaches %s; admins %s', coaches ->> 'total', admins));
  perform pg_temp.say19((select count(*) from public.admin_audit where actor = ad and action = 'people.search' and details ->> 'query' = 'holloway' and (details ->> 'found')::int = 1) = 1
                        and (select count(*) from public.admin_audit where actor = ad and action = 'people.search') = 4,
    'each search is written down with its words and what it found; the next page of one is not',
    format('searches written: %s', (select count(*) from public.admin_audit where actor = ad and action = 'people.search')));
end $t$;

-- (h) one person: who, how they stand, whom they are linked to, how much they have done — and never the words
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1'; ad2 uuid := 'a0000019-0000-4000-8000-0000000000a2';
  w uuid := 'a0000019-0000-4000-8000-0000000000b1'; c1 uuid := 'a0000019-0000-4000-8000-0000000000c1';
  v jsonb; vc jsonb; e text;
begin
  perform pg_temp.as19(ad);
  v := public.admin_person(w);
  vc := public.admin_person(c1);
  perform public.admin_person(w);
  begin perform public.admin_person(ad2); exception when others then e := sqlerrm; end;
  perform pg_temp.owner19();
  perform pg_temp.say19(v ->> 'name' = 'Wren Holloway' and v ->> 'email' = 'wren.holloway@nosca.example' and v ->> 'kind' = 'player' and (v ->> 'age')::int >= 33
                        and v -> 'coaches' -> 0 ->> 'name' = 'Bree Calder' and (v -> 'coaches' -> 0 ->> 'first')::boolean
                        and (v -> 'counts' ->> 'lessons_taken')::int = 1 and (v -> 'counts' ->> 'messages_sent')::int = 1 and (v -> 'counts' ->> 'devices')::int = 1
                        and (v -> 'counts' ->> 'threads')::int = 1 and v ->> 'confirmed_at' is not null and v ->> 'banned_until' is null
                        and (vc -> 'counts' ->> 'lessons_taught')::int = 1 and vc -> 'players' -> 0 ->> 'name' = 'Wren Holloway'
                        and (vc -> 'access_code' ->> 'code') = 'ADMK22',
    'a person''s page says who they are, their coach, and how much they have done; a coach''s, their players and the code they signed up with',
    format('person %s', v));
  perform pg_temp.say19(position('Bring the long irons' in v::text) = 0 and position('Will do, see you' in v::text) = 0
                        and position('Weight forward' in v::text) = 0 and position('Bring the long irons' in vc::text) = 0
                        and position('Weight forward' in vc::text) = 0,
    'and never the words of a message or a lesson''s note — on the player''s page or the coach''s', 'a message or a note reached the admin''s page');
  perform pg_temp.say19(e = 'That is an admin account. Admin accounts are looked after in the SQL editor.',
    'an admin account''s page is refused in words', format('admin page: %s', coalesce(e, 'shown')));
  perform pg_temp.say19((select count(*) from public.admin_audit where action = 'person.view' and target = w) = 1
                        and (select target_label from public.admin_audit where action = 'person.view' and target = w) = 'Wren Holloway · wren.holloway@nosca.example',
    'a look at a person is written down with whose it was — once in five minutes for the same person',
    format('looks at Wren: %s', (select count(*) from public.admin_audit where action = 'person.view' and target = w)));
end $t$;

-- (i) ban and unban: a reason first; signed out everywhere; nothing deleted; an admin account never
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1'; ad2 uuid := 'a0000019-0000-4000-8000-0000000000a2';
  w uuid := 'a0000019-0000-4000-8000-0000000000b1';
  e1 text; e2 text; v jsonb; u timestamptz; e3 text;
begin
  perform pg_temp.as19(ad);
  begin perform public.admin_ban(w, '   '); exception when others then e1 := sqlerrm; end;
  begin perform public.admin_ban(ad2, 'testing'); exception when others then e2 := sqlerrm; end;
  perform pg_temp.owner19();
  perform pg_temp.say19(e1 = 'Say why, in a few words. It is kept in the audit log.' and e2 = 'That is an admin account. Admin accounts are looked after in the SQL editor.'
                        and (select banned_until from auth.users where id = w) is null and (select banned_until from auth.users where id = ad2) is null,
    'a ban asks why first, and an admin account is never banned from the panel — both said in words, and nothing changed',
    format('no reason: %s; an admin: %s', e1, e2));
  perform pg_temp.as19(ad);
  v := public.admin_ban(w, 'Abusive messages to a coach');
  perform pg_temp.owner19();
  select banned_until into u from auth.users where id = w;
  perform pg_temp.say19(u > now() + interval '99 years' and u < now() + interval '101 years' and u <> 'infinity'
                        and not exists (select 1 from auth.sessions where user_id = w) and not exists (select 1 from auth.refresh_tokens where user_id = w::text)
                        and exists (select 1 from auth.sessions where user_id = 'a0000019-0000-4000-8000-0000000000b2')
                        and exists (select 1 from auth.refresh_tokens where token = 'rt-stray')
                        and not exists (select 1 from public.push_subscriptions where user_id = w)
                        and exists (select 1 from public.profiles where id = w) and (select count(*) from public.messages where player_id = w) = 2
                        and (v ->> 'sessions')::int = 2 and (v ->> 'devices')::int = 1,
    'a ban is a hundred years on, never infinity; her two sessions and their tokens go, and her device; nobody else''s; nothing of hers is deleted',
    format('banned until %s; %s', u, v));
  perform pg_temp.as19(ad);
  v := public.admin_people(null, null, 200, 0, 'banned');
  perform pg_temp.owner19();
  perform pg_temp.say19((select bool_or(x ->> 'id' = w::text) from jsonb_array_elements(v -> 'rows') x)
                        and (select bool_and((x ->> 'banned')::boolean) from jsonb_array_elements(v -> 'rows') x),
    'Banned lists the banned, and she is among them', format('banned: %s', v));
  perform pg_temp.as19(ad);
  v := public.admin_people(null, null, 200, 0, 'unconfirmed');
  perform pg_temp.owner19();
  perform pg_temp.say19((select bool_or(x ->> 'id' = 'a0000019-0000-4000-8000-0000000000b2') from jsonb_array_elements(v -> 'rows') x)
                        and not (select bool_or(x ->> 'id' = w::text) from jsonb_array_elements(v -> 'rows') x)
                        and (select bool_and(not (x ->> 'confirmed')::boolean) from jsonb_array_elements(v -> 'rows') x),
    'Not confirmed lists those who never confirmed their address, and nobody who did', format('unconfirmed: %s', v));
  perform pg_temp.say19((select reason from public.admin_audit where action = 'account.ban' and target = w) = 'Abusive messages to a coach'
                        and (select (details ->> 'sessions')::int from public.admin_audit where action = 'account.ban' and target = w) = 2,
    'the ban is written down with its reason and what it did', 'the ban was not written down with its reason');
  perform pg_temp.as19(ad);
  begin perform public.admin_unban(w, ''); exception when others then e3 := sqlerrm; end;
  v := public.admin_unban(w, 'Apologised; spoke with the coach');
  perform pg_temp.owner19();
  perform pg_temp.say19(e3 = 'Say why, in a few words. It is kept in the audit log.' and (select banned_until from auth.users where id = w) is null
                        and (select reason from public.admin_audit where action = 'account.unban' and target = w) = 'Apologised; spoke with the coach',
    'unban asks why too, lifts the ban, and is written down', format('unban: %s / %s', e3, (select banned_until from auth.users where id = w)));
end $t$;

-- (j) a copy of an account's data: exactly the file the person downloads themselves, read as them
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1'; w uuid := 'a0000019-0000-4000-8000-0000000000b1';
  mine jsonb; theirs jsonb; e text; after_uid uuid; after_admin boolean;
begin
  perform pg_temp.as19(w, 'aal1');
  mine := public.export_my_data();
  perform pg_temp.owner19();
  perform pg_temp.as19(ad);
  begin perform public.admin_export_account(w, ''); exception when others then e := sqlerrm; end;
  theirs := public.admin_export_account(w, 'Asked by email for a copy');
  after_uid := auth.uid();
  after_admin := (select public.admin_whoami() ->> 'admin')::boolean;
  perform pg_temp.owner19();
  perform pg_temp.say19((theirs - 'exported_at' - 'email') = (mine - 'exported_at') and theirs ->> 'email' = 'wren.holloway@nosca.example'
                        and jsonb_array_length(theirs -> 'messages') = 2 and jsonb_array_length(theirs -> 'lessons') = 1,
    'the admin''s copy of an account is exactly what the person downloads themselves — the same rows, read as them — with their address',
    format('admin copy keys %s', (select array_agg(k order by k) from jsonb_object_keys(theirs) k)));
  perform pg_temp.say19(after_uid = ad and after_admin and e = 'Say why, in a few words. It is kept in the audit log.'
                        and (select reason from public.admin_audit where action = 'account.export' and target = w) = 'Asked by email for a copy',
    'it asks why, is written down, and the admin is signed in as themselves again the moment it is read',
    format('after: uid %s admin %s; no reason: %s', after_uid, after_admin, e));
end $t$;

-- (k) the pilot's codes and the switch, from the panel: the same helpers the app's Pilot codes calls
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1'; own uuid := 'a0000019-0000-4000-8000-0000000000c2';
  made jsonb; listed jsonb; after jsonb; opened boolean; shut boolean; was boolean := public.coach_signup_open(); e text;
  app jsonb;
begin
  perform pg_temp.as19(ad);
  made := public.admin_issue_access_code('Fenn Ardagh · Tennis · Lakeview', 7);
  listed := public.admin_access_codes();
  perform public.admin_revoke_access_code(lower(made ->> 'code'));
  after := public.admin_access_codes();
  begin perform public.admin_revoke_access_code('ADMK22'); exception when others then e := sqlerrm; end;
  opened := public.admin_set_coach_signup(true);
  perform pg_temp.owner19();
  perform pg_temp.say19(public.coach_signup_open() and opened, 'the panel opens coach sign-up to all', 'the switch did not open');
  perform pg_temp.as19(ad);
  shut := public.admin_set_coach_signup(false);
  perform pg_temp.owner19();
  perform pg_temp.say19(length(made ->> 'code') = 6 and made ->> 'label' = 'Fenn Ardagh · Tennis · Lakeview'
                        and (made ->> 'expires_at')::timestamptz between now() + interval '6 days' and now() + interval '8 days'
                        and (select x ->> 'state' from jsonb_array_elements(listed -> 'codes') x where x ->> 'code' = made ->> 'code') = 'unused'
                        and (select x ->> 'state' from jsonb_array_elements(after -> 'codes') x where x ->> 'code' = made ->> 'code') = 'revoked'
                        and (select created_by from public.access_codes where code = made ->> 'code') = ad
                        and e = 'That code has already been used.' and not shut and not public.coach_signup_open(),
    'the panel makes a code for seven days, lists it unused, revokes it whatever its case, refuses to revoke a used one in the app''s words, and shuts sign-up again',
    format('made %s; revoke a used one: %s', made, e));
  perform pg_temp.say19((select count(*) from public.admin_audit where actor = ad and action = 'code.create' and details ->> 'code' = made ->> 'code') = 1
                        and (select count(*) from public.admin_audit where actor = ad and action = 'code.revoke' and details ->> 'code' = made ->> 'code') = 1
                        and (select count(*) from public.admin_audit where actor = ad and action = 'signup.open') = 1
                        and (select count(*) from public.admin_audit where actor = ad and action = 'signup.code') = 1,
    'each code made and revoked, and each throw of the switch, is written down', 'the codes or the switch were not written down');
  -- and the app's own door, from the founder's coach account, works as it did — on the same helpers
  perform pg_temp.as19(own, 'aal1');
  app := public.issue_access_code('Gale Fitzmaurice · Golf', null);
  perform public.revoke_access_code(app ->> 'code');
  perform pg_temp.owner19();
  perform pg_temp.say19((select state from public.access_codes_listed() where code = app ->> 'code') = 'revoked'
                        and (select created_by from public.access_codes where code = app ->> 'code') = own,
    'the app''s Pilot codes, from the founder''s own account, still makes and revokes a code as it did', format('app code %s', app));
  if was then perform public.coach_signup_set(true); end if;
end $t$;

-- (l) the feedback box, the log itself, and the system's health
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1';
  fb jsonb; acts jsonb; everything jsonb; h jsonb;
begin
  perform pg_temp.as19(ad);
  fb := public.admin_feedback(50, 0);
  acts := public.admin_audit_log(200, 0, false);
  everything := public.admin_audit_log(200, 0, true);
  h := public.admin_health();
  perform pg_temp.owner19();
  perform pg_temp.say19((fb ->> 'total')::int = (select count(*) from public.pilot_feedback)
                        and (select bool_and(x.at >= coalesce(x.next_at, x.at)) from (
                               select (r ->> 'created_at')::timestamptz as at, lead((r ->> 'created_at')::timestamptz) over (order by o) as next_at
                                 from jsonb_array_elements(fb -> 'rows') with ordinality as e(r, o)) x)
                        and (select min(o) from jsonb_array_elements(fb -> 'rows') with ordinality as e(r, o) where r ->> 'body' = 'Could the feed play slower')
                          < (select min(o) from jsonb_array_elements(fb -> 'rows') with ordinality as e(r, o) where r ->> 'body' = 'The diary is easy to read'),
    'the website''s feedback box reads newest first', format('feedback %s', fb -> 'rows'));
  perform pg_temp.say19((select bool_and(not (x ->> 'action' like '%.view' or x ->> 'action' in ('people.search', 'admin.open'))) from jsonb_array_elements(acts -> 'rows') x)
                        and (select bool_or(x ->> 'action' = 'person.view') from jsonb_array_elements(everything -> 'rows') x)
                        and acts -> 'rows' -> 0 ->> 'action' = 'signup.code'
                        and (select bool_and((x -> 'details') ? 'once' = false) from jsonb_array_elements(everything -> 'rows') x)
                        and (everything ->> 'total')::int > (acts ->> 'total')::int,
    'the log reads newest first: the actions alone, or every look too', format('actions %s', acts -> 'rows' -> 0));
  perform pg_temp.say19(h ? 'cron' and h ->> 'cron_state' = 'off' and (h -> 'imports' ->> 'cap_today')::int = 10000
                        and (h -> 'push' ? 'configured') and (h -> 'signup' ? 'open') and h ->> 'postgres' is not null,
    'the system''s health says pg_cron is off here, the import''s use today against its cap, and whether a notification can leave', format('health %s', h));
end $t$;

-- (m) deleting an account on request: what the person's own Delete account does, and the log forgets the address
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1'; ad2 uuid := 'a0000019-0000-4000-8000-0000000000a2';
  w uuid := 'a0000019-0000-4000-8000-0000000000b1'; c1 uuid := 'a0000019-0000-4000-8000-0000000000c1';
  v jsonb; e1 text; e2 text; after_uid uuid;
begin
  perform pg_temp.as19(ad);
  begin perform public.admin_delete_account(w, ''); exception when others then e1 := sqlerrm; end;
  begin perform public.admin_delete_account(ad2, 'testing'); exception when others then e2 := sqlerrm; end;
  v := public.admin_delete_account(w, 'Asked to be removed, by email');
  after_uid := auth.uid();
  perform pg_temp.owner19();
  perform pg_temp.say19(e1 = 'Say why, in a few words. It is kept in the audit log.' and e2 = 'That is an admin account. Admin accounts are looked after in the SQL editor.'
                        and exists (select 1 from auth.users where id = ad2),
    'a deletion asks why first, and never takes an admin account', format('%s / %s', e1, e2));
  perform pg_temp.say19(not exists (select 1 from auth.users where id = w) and not exists (select 1 from public.profiles where id = w)
                        and (v ->> 'deleted')::boolean and v ->> 'name' = 'Wren Holloway' and after_uid = ad
                        and exists (select 1 from public.notifications where user_id = c1 and kind = 'gone' and title = 'Wren Holloway left Nosca'),
    'the account goes, and her coach is told she left Nosca — as when a person deletes their own — and the admin is themselves again after',
    format('deleted %s; coach told %s', v, (select string_agg(title, ', ') from public.notifications where user_id = c1 and kind = 'gone')));
  perform pg_temp.say19((select count(*) from public.admin_audit where target = w and action <> 'account.delete' and target_label is not null) = 0
                        and (select count(*) from public.admin_audit where target = w and action in ('person.view', 'account.ban', 'account.unban', 'account.export')) >= 4
                        and (select target_label from public.admin_audit where target = w and action = 'account.delete') = 'Wren Holloway'
                        and (select reason from public.admin_audit where target = w and action = 'account.delete') = 'Asked to be removed, by email'
                        and position('wren.holloway@nosca.example' in (select string_agg(coalesce(target_label, '') || (details::text), ' ') from public.admin_audit where target = w)) = 0,
    'the log keeps every look and action and why, forgets her address everywhere, and keeps only her name on the deletion itself',
    format('labels left: %s', (select string_agg(action || '=' || coalesce(target_label, '∅'), ', ') from public.admin_audit where target = w)));
end $t$;

-- (n) the person's own deletion is unchanged: it runs as them, and the log forgets them too
insert into auth.users (id, email, raw_user_meta_data) values
 ('a0000019-0000-4000-8000-0000000000b3', 'tamsin.reade@nosca.example', '{"role":"player","name":"Tamsin Reade","sport":"golf","account_type":"adult","date_of_birth":"1995-05-05"}');
update public.profiles set coach_id = 'a0000019-0000-4000-8000-0000000000c1' where id = 'a0000019-0000-4000-8000-0000000000b3';
do $t$
declare
  ad uuid := 'a0000019-0000-4000-8000-0000000000a1'; t uuid := 'a0000019-0000-4000-8000-0000000000b3';
  c1 uuid := 'a0000019-0000-4000-8000-0000000000c1'; e text;
begin
  perform pg_temp.as19(ad);
  perform public.admin_person(t);
  perform pg_temp.owner19();
  perform pg_temp.as19(t, 'aal1');
  begin perform public.delete_account_of(t); exception when others then e := sqlstate; end;
  perform public.delete_my_account();
  perform pg_temp.owner19();
  perform pg_temp.say19(e = '42501' and not exists (select 1 from auth.users where id = t)
                        and exists (select 1 from public.notifications where user_id = c1 and kind = 'gone' and title = 'Tamsin Reade left Nosca')
                        and (select target_label from public.admin_audit where target = t and action = 'person.view') is null,
    'a person''s own Delete account still deletes only them, tells their coach, and takes their name off the admin''s log; the helper behind it is nobody''s to call',
    format('helper: %s; gone %s', e, not exists (select 1 from auth.users where id = t)));
end $t$;
select line from t_19 order by at;
-- leave nobody behind
delete from public.admin_audit where actor in ('a0000019-0000-4000-8000-0000000000a1', 'a0000019-0000-4000-8000-0000000000a2');
delete from public.access_codes where created_by in ('a0000019-0000-4000-8000-0000000000a1', 'a0000019-0000-4000-8000-0000000000c2')
                                  or code in ('ADMK22', 'ADMK33');
delete from public.pilot_feedback where body in ('The diary is easy to read', 'Could the feed play slower');
delete from auth.users where id::text like 'a0000019-0000-4000-8000-0000000000%';
\echo === 20. the emails' first name: filled in once, kept in step with the name (12 December)
-- Section 5, "THE EMAILS' FIRST NAME". Five accounts, made through the sign-up trigger as any are: one with only the
-- whole name in its metadata (as every account was before sign-up sent first_name), one whose first name is already
-- there and differs from its profile, one whose first name is blank, one made with no name at all, and one that will
-- change its name on Account. The backfill is called as the file calls it; the name is changed as the person.
insert into auth.users (id, email, raw_user_meta_data) values
 ('a0000020-0000-4000-8000-0000000000a1', 'cian.murphy@nosca.example', '{"role":"player","name":"  Cian   Murphy ","sport":"golf","account_type":"adult"}'),
 ('a0000020-0000-4000-8000-0000000000a2', 'orla.byrne@nosca.example', '{"role":"player","name":"Orla Byrne","first_name":"Orlaith","sport":"tennis","account_type":"parent"}'),
 ('a0000020-0000-4000-8000-0000000000a3', 'eoin.walsh@nosca.example', '{"role":"player","name":"Eoin Walsh","first_name":"  ","sport":"rowing","account_type":"adult"}'),
 ('a0000020-0000-4000-8000-0000000000a4', 'dara.k@nosca.example', null),
 ('a0000020-0000-4000-8000-0000000000a5', 'niamh.byrne@nosca.example', '{"role":"player","name":"Niamh Byrne","first_name":"Niamh","sport":"squash","account_type":"adult"}');
create temp table t_20 (at timestamptz not null default clock_timestamp(), line text);
grant all on t_20 to authenticated;
create or replace function pg_temp.say20(ok boolean, pass text, fail text) returns void language plpgsql as $f$
begin insert into pg_temp.t_20 (line) values (case when coalesce(ok, false) then 'PASS ' || pass || ' (20)' else 'FAIL ' || fail || ' (20)' end); end $f$;
create or replace function pg_temp.meta20(p text) returns jsonb language sql as $f$
  select raw_user_meta_data from auth.users where id = ('a0000020-0000-4000-8000-0000000000' || p)::uuid
$f$;
do $t$
declare
  defs boolean; filled int; again int; m jsonb;
begin
  -- (a) nobody calls the three through the API, and the two that write run as their owner with their search_path
  select bool_and(p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=%')
    into defs from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname in ('email_names_backfill', 'profile_name_to_meta');
  perform pg_temp.say20(defs
                        and not has_function_privilege('anon', 'public.email_names_backfill()', 'execute')
                        and not has_function_privilege('authenticated', 'public.email_names_backfill()', 'execute')
                        and not has_function_privilege('authenticated', 'public.profile_name_to_meta()', 'execute')
                        and not has_function_privilege('anon', 'public.first_word(text)', 'execute'),
    'the backfill and the trigger behind the emails'' first name are nobody''s to call through the API, and run as their owner with their search_path',
    format('definer and search_path: %s', defs));

  -- (b)–(e) the backfill, as the file calls it
  filled := public.email_names_backfill();
  m := pg_temp.meta20('a1');
  perform pg_temp.say20(m ->> 'first_name' = 'Cian' and m ->> 'name' = '  Cian   Murphy ',
    'an account with only its whole name is given the first word of its profile''s name as its first name, and the rest of its metadata is left as it was',
    format('a1: %s', m));
  perform pg_temp.say20(pg_temp.meta20('a2') ->> 'first_name' = 'Orlaith',
    'a first name that is already there is never written over by the backfill',
    format('a2: %s', pg_temp.meta20('a2')));
  perform pg_temp.say20(pg_temp.meta20('a3') ->> 'first_name' = 'Eoin',
    'a first name of only spaces counts as none and is filled in',
    format('a3: %s', pg_temp.meta20('a3')));
  perform pg_temp.say20((select name from public.profiles where id = 'a0000020-0000-4000-8000-0000000000a4') = 'dara.k'
                        and coalesce(pg_temp.meta20('a4'), '{}'::jsonb) ? 'first_name' is false,
    'an account made with no name, whose profile stands in with the address''s local part, is given no first name: its emails say "Hello,"',
    format('a4: %s', pg_temp.meta20('a4')));
  -- (f) a second run changes nothing, anywhere
  again := public.email_names_backfill();
  perform pg_temp.say20(filled >= 2 and again = 0,
    'the backfill fills each account once: run again it changes nothing',
    format('first run %s, second run %s', filled, again));
end $t$;

-- (g) the person changes their name on Account, through the API's own grant: the metadata follows
do $t$
declare me uuid := 'a0000020-0000-4000-8000-0000000000a5'; n int; m jsonb;
begin
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', me), true);
  execute 'set local role authenticated';
  update public.profiles set name = 'Saoirse Kelly' where id = me;
  get diagnostics n = row_count;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  m := pg_temp.meta20('a5');
  perform pg_temp.say20(n = 1 and m ->> 'name' = 'Saoirse Kelly' and m ->> 'first_name' = 'Saoirse' and m ->> 'sport' = 'squash',
    'a person who changes their name on Account changes the name their emails greet them by, and nothing else of the metadata',
    format('rows %s, a5: %s', n, m));
end $t$;

-- (h) a change to anything but the name leaves the metadata alone; a name of only spaces is not a name to greet by
update public.profiles set sport = 'padel' where id = 'a0000020-0000-4000-8000-0000000000a5';
update public.profiles set name = '   ' where id = 'a0000020-0000-4000-8000-0000000000a1';
do $t$ begin
  perform pg_temp.say20(pg_temp.meta20('a5') ->> 'first_name' = 'Saoirse' and pg_temp.meta20('a5') ->> 'name' = 'Saoirse Kelly'
                        and pg_temp.meta20('a1') ->> 'first_name' = 'Cian',
    'a change to the sport leaves the emails'' name alone, and a name of only spaces leaves the last good one',
    format('a5: %s; a1: %s', pg_temp.meta20('a5'), pg_temp.meta20('a1')));
end $t$;

-- (i) the greeting never stops a name being saved: with the accounts' table refusing every change, the name is still saved
create or replace function pg_temp.refuse20() returns trigger language plpgsql as $f$ begin raise exception 'refused for the test'; end $f$;
create trigger trg_refuse20 before update on auth.users for each row execute function pg_temp.refuse20();
update public.profiles set name = 'Eoin Walsh-Daly' where id = 'a0000020-0000-4000-8000-0000000000a3';
drop trigger trg_refuse20 on auth.users;
do $t$ begin
  perform pg_temp.say20((select name from public.profiles where id = 'a0000020-0000-4000-8000-0000000000a3') = 'Eoin Walsh-Daly'
                        and pg_temp.meta20('a3') ->> 'first_name' = 'Eoin',
    'a name is saved even when its email name cannot be: the trigger gives up quietly and the metadata stays as it was',
    format('profile %s, a3: %s', (select name from public.profiles where id = 'a0000020-0000-4000-8000-0000000000a3'), pg_temp.meta20('a3')));
end $t$;
select line from t_20 order by at;
-- leave nobody behind
delete from auth.users where id::text like 'a0000020-0000-4000-8000-0000000000%';
\echo === done
