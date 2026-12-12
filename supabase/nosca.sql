-- ============================================================
-- NOSCA — THE DATABASE
--
-- The one file. Run it in full in Supabase → SQL Editor → New query →
-- Run. It sets up a brand-new project, and it brings an older project
-- up to date whatever mix of the earlier files was run on it. Run it
-- again whenever you like: a second run changes nothing.
--
-- Nothing here deletes an account. The one block that does is
-- commented out, directly below, and stays that way unless you mean it.
--
-- The SQL editor runs the whole file as one transaction and shows only
-- the result of the last statement — so the file ends with a single
-- row that says what state everything is in. If anything is wrong the
-- file stops with an error and nothing is changed.
-- ============================================================


-- ============================================================
-- OPTIONAL — start again
--
-- Uncomment these two lines to wipe every account and everything that
-- belongs to one. Every table hangs off auth.users, so the two deletes
-- clear the lot. It cannot be undone.
--
-- Uploaded files are not rows: scripts/wipe.mjs removes them and the
-- accounts properly; supabase/wipe.sql is the SQL-editor version.
-- ============================================================
-- delete from public.families;
-- delete from auth.users;


-- ============================================================
-- 1 · TABLES
--
-- Each table is created in its full shape for a new project, then has
-- every column added since the first version put back with
-- "add column if not exists" for a project that already had it. Both
-- paths end with the same table.
-- ============================================================

-- ---------- profiles ----------
-- One row per person, created by the sign-up trigger in section 5.
-- A coach has an invite_code that players enter to ask to join them
-- (the coach accepts — see coach_requests). Nobody has a family until
-- they create or join one: family_id points at a row in families,
-- and a family is everyone who shares that row.
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  role          text not null check (role in ('coach', 'player')),
  name          text not null,
  sport         text not null default 'golf',
  account_type  text,                                  -- coach · adult · junior · parent
  coach_id      uuid references public.profiles (id) on delete set null,
  invite_code   text,                                  -- coaches only
  date_of_birth date,
  phone         text,
  club          text,
  avatar_path   text,                                  -- <id>/avatar.jpg in the avatars bucket
  bio           text,                                  -- a line about them, shown on their profile
  is_admin      boolean not null default false,        -- the pilot's own account — see below
  created_at    timestamptz not null default now()
);
alter table public.profiles add column if not exists account_type  text;
alter table public.profiles add column if not exists coach_id      uuid references public.profiles (id) on delete set null;
alter table public.profiles add column if not exists invite_code   text;
alter table public.profiles add column if not exists date_of_birth date;
alter table public.profiles add column if not exists phone         text;
alter table public.profiles add column if not exists club          text;
alter table public.profiles add column if not exists avatar_path   text;
alter table public.profiles add column if not exists bio           text;
-- THE PILOT'S OWN ACCOUNT (5 December). The one account that may issue
-- and revoke coaches' access codes and open coach sign-up to everybody
-- (section 5b); the app shows it Settings › Pilot codes. It is set here,
-- in the SQL editor, and nowhere else — section 12 gives nobody the right
-- to change it, their own row included:
--   update public.profiles set is_admin = true
--   where id = (select id from auth.users where lower(email) = lower('you@example.com'))
--   returning name, is_admin;
alter table public.profiles add column if not exists is_admin      boolean not null default false;
-- THE SIXTEEN STEP (11 December, growing up). From a junior's sixteenth
-- birthday, once one adult of the family has said yes, the junior books
-- lessons and messages their coaches themselves (manages_self_of, section
-- 7). The answers live on the junior's own row, written only by section
-- 10d's functions — none of them is in the update grant of section 12:
--   self_ok_at · self_ok_by    the last yes, and whose it was
--   self_no_at · self_no_by    the last Not yet or switch-off, and whose
--   self_asked_at              the junior asking again after a Not yet
-- The latest answer stands: allowed while the yes is newer than any no.
alter table public.profiles add column if not exists self_ok_at    timestamptz;
alter table public.profiles add column if not exists self_ok_by    uuid references public.profiles (id) on delete set null;
alter table public.profiles add column if not exists self_no_at    timestamptz;
alter table public.profiles add column if not exists self_no_by    uuid references public.profiles (id) on delete set null;
alter table public.profiles add column if not exists self_asked_at timestamptz;

-- ---------- families ----------
-- Created on purpose, by whoever wants one, from You → Family. The
-- code is what the rest of the household enters to join. An under-18
-- must join one at sign-up; anyone else may or may not. Whether a
-- member counts as an adult or a junior is their own row's business
-- (is_junior_of, section 7), not a column here.
create table if not exists public.families (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text,                                     -- optional; "Your family" when null
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists family_id uuid references public.families (id) on delete set null;

-- ---------- family_requests: the family's door ----------
-- THE FAMILY'S DOOR (11 December; docs/plans/2026-12-11-growing-up-and-parting.md,
-- part 4). A family code admitted anybody who had it, at once, as an adult of
-- every child in the family: their lessons, their clips, their coach threads,
-- and the coach's messages as the parent. Now an adult who enters the code of a
-- family with a junior in it ASKS, and an adult already in it answers
-- (join_family, answer_family_request, section 8); until then the asker reads
-- nothing of the family. A junior, and anybody joining a family with no junior,
-- still joins at once. One row per ask, written only by section 8's functions
-- and the sign-up trigger (section 5); a person has one ask waiting at a time.
--   family_name  the family as it was named when they asked: the asker may not
--                read the family's own row until they are in it
create table if not exists public.family_requests (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  person_id   uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'pending'
              check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  family_name text,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references public.profiles (id) on delete set null
);
alter table public.family_requests add column if not exists family_name text;
create unique index if not exists family_requests_open_key on public.family_requests (person_id) where status = 'pending';
create index if not exists family_requests_family_idx on public.family_requests (family_id);

-- ---------- coach_requests ----------
-- A player entering a coach's code asks; the coach accepts or declines.
-- Only an accepted request sets profiles.coach_id, and only through
-- respond_to_request() in section 8.
create table if not exists public.coach_requests (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references public.profiles (id) on delete cascade,
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending'
             check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- ---------- access codes: the pilot's door ----------
-- While Nosca is in its closed pilot a COACH account is made only with
-- one of these (section 5b). The founder issues each one from the app,
-- to one coach who asked, and it works once.
--   label       whom it was issued to, in the founder's own words
--               (name · sport · club) — never shown to whoever enters it
--   expires_at  null: it never expires
--   revoked_at  set: it admits nobody any more
--   used_at     set: it is spent. It stays spent when the account it made
--               is deleted (used_by goes null with the account), so a code
--               is never handed on to a second person.
-- Nobody reads or writes this table through the API: row-level security
-- is on with no policy and no grant (section 12), and everything goes
-- through the functions of section 5b.
create table if not exists public.access_codes (
  code       text primary key,
  label      text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  used_by    uuid references public.profiles (id) on delete set null,
  used_at    timestamptz
);
-- A code that matched nothing, and who asked (the caller's address as the
-- API passes it on). find_access_code() counts these to stop a guesser;
-- rows older than an hour are removed as it goes, so it never grows.
create table if not exists public.access_code_misses (
  at  timestamptz not null default now(),
  who text
);
-- …and a FAMILY code that matched nothing (11 December, the family's door):
-- counted the same way, apart — 'access' or 'family' — so a guesser at one
-- door never shuts the other
alter table public.access_code_misses add column if not exists kind text not null default 'access';

-- ---------- lessons ----------
-- A group lesson has no player_id and a group_name instead. coach_id is
-- null once the coach's account has gone: the lesson stays the player's
-- (section 9), under "Former coach".
create table if not exists public.lessons (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid references public.profiles (id) on delete set null,
  player_id   uuid references public.profiles (id) on delete cascade,
  group_name  text,
  kind        text not null default 'private' check (kind in ('private', 'group')),
  focus       text not null,
  subs        text[] not null default '{}',            -- sub-focus tags under the focus
  notes       text,
  lesson_date date not null default current_date,
  unread      boolean not null default true,           -- until the player opens it
  created_at  timestamptz not null default now()
);
alter table public.lessons add column if not exists subs   text[] not null default '{}';
alter table public.lessons add column if not exists unread boolean not null default true;
-- the coach asked, on this lesson, for a rating; the player is prompted once
alter table public.lessons add column if not exists rating_requested boolean not null default false;
-- A CLIP THE PLAYER SENT THEIR COACH: who sent it (null for a lesson the
-- coach logged). The row is the player's own — for themselves, or an
-- adult's for a junior in the family — addressed to that player's
-- coach; it lands on the coach's home as To review, the coach marks it
-- up, and the take goes back as a new clip on the same lesson.
alter table public.lessons add column if not exists sent_by uuid references public.profiles (id) on delete set null;
-- A PRACTICE THE PLAYER LOGGED for themselves — kind 'practice', sent_by
-- them, no coach's lesson behind it. The first constraint allowed only
-- private and group; replaced only where this project still has it.
do $pk$
declare def text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint
  where conrelid = 'public.lessons'::regclass and conname = 'lessons_kind_check';
  if def is null or def not like '%practice%' then
    alter table public.lessons drop constraint if exists lessons_kind_check;
    alter table public.lessons add constraint lessons_kind_check check (kind in ('private', 'group', 'practice'));
  end if;
end
$pk$;

-- ---------- lesson_media ----------
-- One row per uploaded file. storage_path is the path inside the
-- "media" bucket, which is always <coach id>/<lesson id>/<file>.
create table if not exists public.lesson_media (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  kind         text not null check (kind in ('video', 'photo', 'audio')),
  storage_path text not null,
  created_at   timestamptz not null default now()
);

-- ---------- lesson_attendees ----------
-- Who was actually at a group lesson. A private lesson carries its one
-- person in lessons.player_id; a group lesson carries a name and, until
-- now, nobody — so every per-player count and per-player list was of
-- private lessons only. A player in a weekly squad read as "1 lesson"
-- on their coach's screen, and their own log was empty.
-- One row per player per lesson, written when the lesson is logged.
-- Nothing is filled in for lessons logged before this table existed:
-- who is in a group today is not who was there in March, and a number
-- that is missing is honest where an invented one is not.
create table if not exists public.lesson_attendees (
  lesson_id  uuid not null references public.lessons  (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (lesson_id, player_id)
);
-- the primary key answers "who was at this lesson"; this answers
-- "which lessons was this person at", which is the one the app asks
create index if not exists lesson_attendees_player_idx
  on public.lesson_attendees (player_id);

-- ---------- drills & tips ----------
create table if not exists public.drills (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  title      text not null,
  done       boolean not null default false,
  created_at timestamptz not null default now()
);
-- The day a drill is for. Null is "whenever"; a day puts it first on the
-- player's Drills, in the notification's body, and in the morning's
-- reminder (remind_due_drills, below). A project that has not re-run
-- this file has no column: the app probes for it and sets no day.
alter table public.drills add column if not exists due date;

create table if not exists public.tips (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  title      text not null,
  body       text,
  created_at timestamptz not null default now()
);

-- ---------- attendance ----------
create table if not exists public.attendance_sessions (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid not null references public.profiles (id) on delete cascade,
  label        text not null,                          -- "Summer clinic", or a player's name
  session_date date not null default current_date,
  created_at   timestamptz not null default now()
);

create table if not exists public.attendance_marks (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  state      text not null check (state in ('in', 'out')),
  unique (session_id, player_id)
);

-- ---------- bookings ----------
-- The diary. Logging a booking produces a lesson; logged_id points at it.
create table if not exists public.bookings (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid not null references public.profiles (id) on delete cascade,
  player_id    uuid references public.profiles (id) on delete cascade,
  group_name   text,
  booking_date date not null,
  start_time   text not null,
  duration     smallint not null default 45,
  kind         text not null default 'private' check (kind in ('private', 'group')),
  status       text not null default 'confirmed'
               check (status in ('confirmed', 'requested', 'cancelled', 'weather')),
  logged_id    uuid references public.lessons (id) on delete set null,
  created_at   timestamptz not null default now()
);

-- ---------- a member out of one group lesson ----------
-- A group's lesson carries a name and no player; its members live on the
-- coach's own preferences (group_members). A member, or an adult for a
-- junior they look after, says they will not be at one session: one row
-- here, written only by set_group_absence(). No row is the default and
-- means coming, as every group lesson meant before this table. The coach
-- reads their own lessons' rows; a member and their adults the member's;
-- no other family reads who is out. coach_id rides on the row so the
-- policy needs no other table.
create table if not exists public.group_absences (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  set_by     uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (booking_id, player_id)
);
create index if not exists group_absences_coach on public.group_absences (coach_id);

-- ---------- player_coaches ----------
-- A PLAYER'S COACHES (11 December). The founder, 29 November: "players can
-- be players in more than one sport … they also must be able to quickly
-- swap between sports/coaches"; and today, of the sheet that offered no
-- way to add a second coach. A player had one coach, profiles.coach_id.
-- Now every coach a player has is a row here, written only by this file's
-- functions: the coach's yes (respond_to_request) adds one, leave_coach()
-- takes one away. profiles.coach_id stays as the first of them — the coach
-- a player's app opens on, and "the coach" to every older reader — and the
-- two triggers of section 7 keep it one of these rows. is_coach_of() is
-- the question every policy asks.
create table if not exists public.player_coaches (
  player_id  uuid not null references public.profiles (id) on delete cascade,
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, coach_id),
  constraint player_coaches_not_self check (player_id <> coach_id)
);
create index if not exists player_coaches_coach on public.player_coaches (coach_id);
-- the coach every player already has is one of their rows (a project's
-- first run of this; every run after it finds them there)
insert into public.player_coaches (player_id, coach_id)
select p.id, p.coach_id from public.profiles p where p.coach_id is not null and p.coach_id <> p.id
on conflict do nothing;

-- ---------- former_links ----------
-- A PLAYER AND A COACH WHO HAVE PARTED (11 December, parting ways). Either
-- side ends a link, at once and alone: the player leaves (for a junior, an
-- adult of the family; a junior who manages themselves, themselves), or the
-- coach removes a player from the roster. Nothing between them is lost: the
-- lessons stay with both, the thread stays readable, and this row lets each
-- still read the other's name and picture for the lessons between them
-- (past_name_of, past_people). When it ended and who ended it; written only
-- by part_ways() (section 8), and taken away when the two link again (the
-- coach's yes in respond_to_request). Read by the two of them and a junior's
-- adults; no client writes it.
create table if not exists public.former_links (
  player_id uuid not null references public.profiles (id) on delete cascade,
  coach_id  uuid not null references public.profiles (id) on delete cascade,
  ended_at  timestamptz not null default now(),
  ended_by  uuid references public.profiles (id) on delete set null,
  primary key (player_id, coach_id)
);
create index if not exists former_links_coach on public.former_links (coach_id);

-- ---------- lesson_shares ----------
-- EARLIER LESSONS, SHARED WITH A NEW COACH (11 December). A player, or an
-- adult for a junior, shares the lessons they had with other coaches with a
-- coach they have now: the new coach reads them, read-only, for as long as
-- they coach that player. Nothing moves, and the old coach is neither asked
-- nor told; their own notes and the old thread never travel. Written only by
-- share_lessons() and unshare_lessons() (section 8).
create table if not exists public.lesson_shares (
  lesson_id  uuid not null references public.lessons (id) on delete cascade,
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  shared_by  uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (lesson_id, coach_id)
);
create index if not exists lesson_shares_coach on public.lesson_shares (coach_id);

-- ---------- competitions ----------
-- A player's own upcoming events, or a coach's own (player_id null).
-- coach_id is optional: a player can add one before they have a coach,
-- and keeps it if the coach goes.
create table if not exists public.competitions (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid references public.profiles (id) on delete set null,
  player_id  uuid references public.profiles (id) on delete cascade,
  name       text not null,
  kind       text,
  venue      text,
  event_date date not null,
  created_at timestamptz not null default now()
);

-- ---------- recurring ----------
-- Standing weekly, fortnightly or monthly slots.
create table if not exists public.recurring (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  player_id  uuid references public.profiles (id) on delete cascade,
  group_name text,
  weekday    smallint not null check (weekday between 0 and 6),
  start_time text not null,
  cadence    text not null default 'weekly' check (cadence in ('weekly', 'fortnightly', 'monthly')),
  until_date date,
  created_at timestamptz not null default now()
);

-- ---------- preferences ----------
-- How the app behaves for one person. The app upserts the whole row.
create table if not exists public.preferences (
  id             uuid primary key references public.profiles (id) on delete cascade,
  log_view       text not null default 'feed'    check (log_view in ('feed', 'cards', 'list')),
  cal_view       text not null default 'list'    check (cal_view in ('list', 'grid')),
  notify         text not null default 'instant' check (notify in ('instant', 'digest', 'quiet')),
  attendance     text not null default 'all'     check (attendance in ('all', 'private', 'group', 'off')),
  show_record    boolean not null default true,
  show_comps     boolean not null default true,
  reduce_data    boolean not null default false,
  ask_for_review boolean not null default true,
  custom_drills  jsonb not null default '{}'::jsonb,   -- the coach's own drills, keyed by sport
  availability   jsonb not null default '{}'::jsonb,   -- a coach's weekly hours (see coach_availability)
  groups         jsonb not null default '[]'::jsonb,   -- a coach's groups: name, members, day, time
  updated_at     timestamptz not null default now()
);
alter table public.preferences add column if not exists ask_for_review boolean not null default true;
alter table public.preferences add column if not exists custom_drills  jsonb not null default '{}'::jsonb;
-- { days: { "0": ["9:00 am", …], … "6": [] }, duration: 45, slots: [...], blocked: ["2026-09-08|9:00 am"] }
-- Day keys are Monday-first (0 = Monday), the same as everywhere in the app.
alter table public.preferences add column if not exists availability   jsonb not null default '{}'::jsonb;
-- [ { id, name, members: [player ids], names: [player names], day, time, weeks } ]
alter table public.preferences add column if not exists groups         jsonb not null default '[]'::jsonb;
-- When the daily summary last went out to this person. Only used when
-- notify = 'digest': netlify/functions/digest.mjs sends everything
-- unread since this moment and then moves it on, so nothing is
-- summarised twice and nothing that arrived while the job was down is
-- skipped. Null means they have never had one.
alter table public.preferences add column if not exists digest_at      timestamptz;

-- A coach's SECOND SPORT. profiles.sport is what they signed up to
-- coach and never changes — it is what their code and their players
-- were joined under. Anything else they coach is listed here, and the
-- app lets them work in whichever of them they are in front of today.
alter table public.preferences add column if not exists extra_sports   text[] not null default '{}';
-- The tips a coach gives over and over, keyed by sport, so the tip
-- sheet offers their own words rather than only the starter set.
alter table public.preferences add column if not exists custom_tips    jsonb not null default '{}'::jsonb;
-- What a coach put on their home board and in the plus menu, and how
-- wide the board is: { board: ["log","attend",…], boardCols: 2|3,
-- quick: [...] }. Unknown ids are ignored when it is read back, so an
-- action that is renamed or dropped never leaves a blank tile.
alter table public.preferences add column if not exists layout         jsonb not null default '{}'::jsonb;
-- Have they been through "set yourself up" — their hours, their drills,
-- their tips. False until they finish it or skip it, so it is offered
-- once rather than every time the app opens.
alter table public.preferences add column if not exists setup_done     boolean not null default false;
-- The lessons this person has starred — a coach the ones they taught, a
-- player their own — as a list of lesson ids. Theirs alone: a star is
-- a private mark, never shown to the other side.
alter table public.preferences add column if not exists starred        jsonb not null default '[]'::jsonb;
-- A COACH'S OWN NOTE ON A PLAYER, keyed by the player's id — the thing a
-- coach keeps in their head between lessons ("left-handed, hates bunker
-- drills"). On the coach's own preferences row, so the player never
-- reads it; a project without the column keeps it on the device.
alter table public.preferences add column if not exists player_notes   jsonb not null default '{}'::jsonb;
-- why a lesson was cancelled, in the canceller's words ("Unwell", "Course
-- closed", or what they typed): the Cancel sheet promises the other side
-- is told with the reason, and the notice leads with it
alter table public.bookings    add column if not exists cancel_reason  text check (char_length(cancel_reason) <= 120);
-- what the player asked for, in their words, on the request they made ("Bunker play before the medal")
alter table public.bookings    add column if not exists note           text check (char_length(note) <= 200);
-- the run a lesson was booked by: the recurring row whose slot put it in
-- the diary, so a change to the run can find the lessons it made. Set
-- null, never cascade — a run's past lessons, their registers and their
-- write-ups outlive it
alter table public.bookings    add column if not exists recurring_id   uuid references public.recurring (id) on delete set null;
create index if not exists bookings_recurring_idx on public.bookings (recurring_id) where recurring_id is not null;
-- What lessons open on: 'list' or 'feed'. Null is the role's own default
-- (a coach List, a player Feed); Settings › Default view sets it.
alter table public.preferences add column if not exists default_view   text check (default_view in ('list', 'feed'));
-- When the day's drill reminder arrives, as a time of day by Ireland's
-- clock, on the hour. Null is eight in the morning. Settings › Reminder
-- and the foot of the player's Drills screen set it.
alter table public.preferences add column if not exists reminder_time  time;
-- RECENTLY DELETED: the lessons this person took out of their own app —
-- a player's, a parent's on a child's, a coach's on one they took — as
-- [ { id, at, gone? } ]: the lesson, when, and gone once deleted for
-- good. Theirs alone: the lesson row and the coach's record are never
-- touched, and nobody is told. Null until the first one.
alter table public.preferences add column if not exists binned         jsonb;

-- ---------- messages ----------
-- A thread is one coach and one player. sender_id is whoever wrote the
-- message: the coach, the player, or the player's guardian — null once a
-- guardian's account has gone, whose lines stay in the child's thread.
create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  sender_id  uuid references public.profiles (id) on delete set null,
  body       text not null,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

-- a line in the thread that carries a lesson — "Sent a clip" opens it
alter table public.messages add column if not exists lesson_id uuid references public.lessons (id) on delete set null;
-- WHO WROTE IT, AS THEY WERE NAMED THEN (11 December, growing up): filled
-- by trg_messages_sender_name (section 10d) as each line is written. A
-- parent's line in a junior's thread keeps the parent's name after the
-- junior turns 18 and leaves the family, when neither the graduate nor the
-- coach may read that parent's row any more.
alter table public.messages add column if not exists sender_name text;

-- ---------- reviews ----------
-- One per player per coach; leaving another replaces it.
create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid not null references public.profiles (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  comment    text,
  created_at timestamptz not null default now(),
  unique (coach_id, player_id)
);

-- ---------- notifications ----------
-- One row per thing a person should be told about, written by the
-- triggers in section 10 — never by the app. The app reads them for
-- the bell and the "since you were away" list, marks them read, and
-- the push function (netlify/functions/push.mjs) forwards new ones to
-- any phone that asked for them.
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null,                            -- lesson · request · accepted · booking · message · drill · tip · weather · family
  title      text not null,
  body       text,
  data       jsonb not null default '{}'::jsonb,       -- { screen, id } — where a tap should land
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- push_subscriptions ----------
-- A browser that agreed to receive push: its endpoint and keys. One
-- row per device; the push function removes a row when the endpoint
-- has gone.
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  ua         text,
  created_at timestamptz not null default now()
);

-- ---------- imports: a WhatsApp chat turned into dated lessons ----------
-- One row per batch: a player's lessons filed from one chat by one
-- person. The id is the phone's own (crypto.randomUUID), so a wave
-- re-sent after a dropped connection lands on the same batch. Lessons
-- and files carry import_id; a batch 'adding' is read by its importer
-- alone (the restrictive policy in section 12), 'done' by everyone the
-- lessons concern, told once (section 10c), 'removed' gone.
-- Everything here changes only through the functions in section 10c.
create table if not exists public.lesson_imports (
  id          uuid primary key,                       -- the phone's batch id
  coach_id    uuid references public.profiles (id) on delete set null,   -- null once the coach's account has gone (section 9)
  player_id   uuid not null references public.profiles (id) on delete cascade,
  imported_by uuid references public.profiles (id) on delete set null,
  removed_by  uuid references public.profiles (id) on delete set null,
  source      text not null default 'whatsapp',
  sport       text not null default 'golf',
  status      text not null default 'adding',
  lessons     int  not null default 0,
  files       int  not null default 0,
  first_day   date,
  last_day    date,
  created_at  timestamptz not null default now(),
  touched_at  timestamptz not null default now(),
  done_at     timestamptz,
  swept_at    timestamptz
);
alter table public.lesson_imports drop constraint if exists lesson_imports_status_check;
alter table public.lesson_imports add  constraint lesson_imports_status_check check (status in ('adding','done','removed'));
alter table public.lesson_imports drop constraint if exists lesson_imports_source_check;
alter table public.lesson_imports add  constraint lesson_imports_source_check check (source in ('whatsapp'));
alter table public.lesson_imports drop constraint if exists lesson_imports_sport_check;
alter table public.lesson_imports add  constraint lesson_imports_sport_check check (sport in ('golf','tennis','rowing','squash','padel','equestrian'));
-- What sorting a chat has cost, per person per Ireland day and in all:
-- import_gate() counts here, the function asks it before every call.
-- Nobody reads these but the functions.
create table if not exists public.import_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null, used int not null default 0, primary key (user_id, day));
create table if not exists public.import_usage_total (day date primary key, used int not null default 0);
-- The sports' own area names, the only words an imported focus may
-- carry besides "Lesson" and "Practice". Written by the block below.
create table if not exists public.import_areas (sport text not null, label text not null, primary key (sport, label));
-- >>> import_areas (generated by scripts/import-areas-sql.mjs from src/lib/taxonomy.js; npm run check compares)
insert into public.import_areas (sport, label) values
  ('golf', 'Full swing'),
  ('golf', 'Pitching'),
  ('golf', 'Chipping'),
  ('golf', 'Bunker play'),
  ('golf', 'Putting'),
  ('golf', 'On course'),
  ('golf', 'Mental game'),
  ('golf', 'Fitness'),
  ('golf', 'Custom fitting'),
  ('tennis', 'Serve'),
  ('tennis', 'Return'),
  ('tennis', 'Forehand'),
  ('tennis', 'Backhand'),
  ('tennis', 'Net game'),
  ('tennis', 'Rally'),
  ('tennis', 'Movement'),
  ('tennis', 'Match play'),
  ('rowing', 'Technique'),
  ('rowing', 'Rhythm & rating'),
  ('rowing', 'Racing'),
  ('rowing', 'Erg'),
  ('rowing', 'S&C'),
  ('squash', 'Drives'),
  ('squash', 'Volleys'),
  ('squash', 'Serve & return'),
  ('squash', 'Front court'),
  ('squash', 'Movement'),
  ('squash', 'Tactics'),
  ('squash', 'Physical & mental'),
  ('squash', 'Games'),
  ('padel', 'Net game'),
  ('padel', 'Overheads'),
  ('padel', 'Lob'),
  ('padel', 'Back wall'),
  ('padel', 'Chiquita'),
  ('padel', 'Serve & return'),
  ('padel', 'Defence & tactics'),
  ('padel', 'Match play'),
  ('equestrian', 'Flatwork'),
  ('equestrian', 'Dressage'),
  ('equestrian', 'Pole work'),
  ('equestrian', 'Gridwork'),
  ('equestrian', 'Showjumping'),
  ('equestrian', 'Cross-country'),
  ('equestrian', 'Hacking'),
  ('equestrian', 'Lunge'),
  ('equestrian', 'Position & seat'),
  ('equestrian', 'Horse care')
on conflict do nothing;
delete from public.import_areas where (sport, label) not in (values
  ('golf', 'Full swing'),
  ('golf', 'Pitching'),
  ('golf', 'Chipping'),
  ('golf', 'Bunker play'),
  ('golf', 'Putting'),
  ('golf', 'On course'),
  ('golf', 'Mental game'),
  ('golf', 'Fitness'),
  ('golf', 'Custom fitting'),
  ('tennis', 'Serve'),
  ('tennis', 'Return'),
  ('tennis', 'Forehand'),
  ('tennis', 'Backhand'),
  ('tennis', 'Net game'),
  ('tennis', 'Rally'),
  ('tennis', 'Movement'),
  ('tennis', 'Match play'),
  ('rowing', 'Technique'),
  ('rowing', 'Rhythm & rating'),
  ('rowing', 'Racing'),
  ('rowing', 'Erg'),
  ('rowing', 'S&C'),
  ('squash', 'Drives'),
  ('squash', 'Volleys'),
  ('squash', 'Serve & return'),
  ('squash', 'Front court'),
  ('squash', 'Movement'),
  ('squash', 'Tactics'),
  ('squash', 'Physical & mental'),
  ('squash', 'Games'),
  ('padel', 'Net game'),
  ('padel', 'Overheads'),
  ('padel', 'Lob'),
  ('padel', 'Back wall'),
  ('padel', 'Chiquita'),
  ('padel', 'Serve & return'),
  ('padel', 'Defence & tactics'),
  ('padel', 'Match play'),
  ('equestrian', 'Flatwork'),
  ('equestrian', 'Dressage'),
  ('equestrian', 'Pole work'),
  ('equestrian', 'Gridwork'),
  ('equestrian', 'Showjumping'),
  ('equestrian', 'Cross-country'),
  ('equestrian', 'Hacking'),
  ('equestrian', 'Lunge'),
  ('equestrian', 'Position & seat'),
  ('equestrian', 'Horse care')
);
-- <<< import_areas
alter table public.lessons      add column if not exists import_id   uuid references public.lesson_imports (id) on delete set null;
-- A LESSON DELETED FOR BOTH SIDES, AND A COACH WHO ASKS FIRST (29 November).
-- The player's delete hid a lesson in their own app and left it in the
-- coach's; the coach's delete removed it for both with no word to the
-- player. The founder: "Coaches should have the ability to delete lessons,
-- but they must request permission from the player. And if a player
-- deletes a lesson, it must delete for the coach." deleted_at is the
-- lesson gone from both apps (the row stays, so Recently deleted can bring
-- it back); delete_asked_at is the coach's ask, waiting on the player.
-- Written only by lesson_delete() and lesson_delete_ask() (section 10).
alter table public.lessons add column if not exists deleted_at      timestamptz;
alter table public.lessons add column if not exists deleted_by      uuid;
alter table public.lessons add column if not exists delete_asked_at timestamptz;
-- A VOICE NOTE'S WORDS, AND A TIP THAT BELONGS TO A LESSON (29 November, the
-- import). A coach's voice note in an imported chat is written down by the
-- speech service (netlify/functions/voice-text.mjs) and its words ride on
-- the file's own row, so both sides read them under the recording. The
-- day's tip is a tip of its own — the player's Tips hold it — tied to its
-- lesson by lesson_id: it goes when the lesson goes, and a tip carrying one
-- tells nobody (the import's one notice says the lessons came).
alter table public.lesson_media add column if not exists transcript text;
alter table public.tips add column if not exists lesson_id uuid references public.lessons (id) on delete cascade;
alter table public.lessons      add column if not exists import_key  text;
alter table public.lesson_media add column if not exists import_id   uuid references public.lesson_imports (id) on delete set null;
alter table public.lesson_media add column if not exists import_hash text;
-- the coach's switch: may their players and parents import chats with them
alter table public.preferences  add column if not exists player_imports boolean not null default false;
-- one imported lesson per player per day, ever: the key is the server's
-- sha256 of the coach, the player and the day, and a second chat over the
-- same days only appends files
create unique index if not exists lessons_import_key_uq on public.lessons (import_key) where import_key is not null;
create index if not exists lessons_import_idx      on public.lessons (import_id) where import_id is not null;
create index if not exists lesson_media_lesson_idx on public.lesson_media (lesson_id);
create index if not exists lesson_media_path_idx   on public.lesson_media (storage_path);


-- ============================================================
-- 2 · CONSTRAINTS, KEYS AND INDEXES
-- ============================================================

-- A player can sign up before they have a coach, and a competition
-- can belong to a player who has none.
alter table public.profiles     alter column coach_id drop not null;
alter table public.competitions alter column coach_id drop not null;
-- A COACH'S DELETED ACCOUNT LEAVES THE PLAYERS THEIR LESSONS (11 December,
-- the design's part 3). A lesson with a player, or with people marked at it,
-- is the player's record as much as the coach's, so it outlives the coach's
-- account with nobody's id on its coach_id ("Former coach" in the app); the
-- key below is set null where it was cascade. And a line a parent wrote in a
-- child's thread stays the child's when the parent's account goes: sender_id
-- is set null, and the app reads such a line as "Parent". delete_my_account()
-- (section 9) removes the coach's lessons that have neither a player nor
-- anybody at them before the account goes.
alter table public.lessons      alter column coach_id  drop not null;
alter table public.messages     alter column sender_id drop not null;
-- …and an import of theirs that was finished stays a batch, so the lessons
-- it brought still say they were imported (the Terms promise every one
-- does); one still filling goes with the coach (section 9)
alter table public.lesson_imports alter column coach_id drop not null;

-- ---------- every foreign key, with the right "on delete" ----------
-- Deleting an account (section 9) removes the auth.users row and lets
-- the database take it from there, so every link to a person has to
-- say what happens when that person goes:
--   cascade   — the row was theirs and goes with them
--   set null  — the link was optional and is simply dropped
-- The first version of profiles.coach_id was "cascade", which would
-- have deleted every player's account along with their coach. This
-- block checks each key as it actually is and replaces any that is
-- missing or wrong, whatever it was named.
do $fk$
declare
  want record;
  have record;
  ok   boolean;
begin
  for want in
    select * from (values
      ('profiles',            'id',          'auth.users',                 'c'),
      ('profiles',            'coach_id',    'public.profiles',            'n'),
      ('profiles',            'family_id',   'public.families',            'n'),
      ('families',            'created_by',  'public.profiles',            'n'),
      ('family_requests',     'family_id',   'public.families',            'c'),
      ('family_requests',     'person_id',   'public.profiles',            'c'),
      ('family_requests',     'decided_by',  'public.profiles',            'n'),
      ('coach_requests',      'player_id',   'public.profiles',            'c'),
      ('coach_requests',      'coach_id',    'public.profiles',            'c'),
      ('access_codes',        'created_by',  'public.profiles',            'n'),
      ('access_codes',        'used_by',     'public.profiles',            'n'),
      ('notifications',       'user_id',     'public.profiles',            'c'),
      ('push_subscriptions',  'user_id',     'public.profiles',            'c'),
      ('lessons',             'coach_id',    'public.profiles',            'n'),   -- the players keep their lessons (section 9)
      ('lessons',             'player_id',   'public.profiles',            'c'),
      ('lesson_media',        'lesson_id',   'public.lessons',             'c'),
      ('drills',              'coach_id',    'public.profiles',            'c'),
      ('drills',              'player_id',   'public.profiles',            'c'),
      ('tips',                'coach_id',    'public.profiles',            'c'),
      ('tips',                'player_id',   'public.profiles',            'c'),
      ('attendance_sessions', 'coach_id',    'public.profiles',            'c'),
      ('attendance_marks',    'session_id',  'public.attendance_sessions', 'c'),
      ('attendance_marks',    'player_id',   'public.profiles',            'c'),
      ('bookings',            'coach_id',    'public.profiles',            'c'),
      ('bookings',            'player_id',   'public.profiles',            'c'),
      ('bookings',            'logged_id',   'public.lessons',             'n'),
      ('bookings',            'recurring_id','public.recurring',           'n'),
      ('competitions',        'coach_id',    'public.profiles',            'n'),
      ('competitions',        'player_id',   'public.profiles',            'c'),
      ('recurring',           'coach_id',    'public.profiles',            'c'),
      ('recurring',           'player_id',   'public.profiles',            'c'),
      ('preferences',         'id',          'public.profiles',            'c'),
      ('messages',            'coach_id',    'public.profiles',            'c'),
      ('messages',            'player_id',   'public.profiles',            'c'),
      ('messages',            'sender_id',   'public.profiles',            'n'),   -- a parent's line stays the child's
      ('reviews',             'coach_id',    'public.profiles',            'c'),
      ('reviews',             'player_id',   'public.profiles',            'c'),
      ('lesson_imports',      'coach_id',    'public.profiles',            'n'),   -- a finished import stays marked on the players' lessons
      ('lesson_imports',      'player_id',   'public.profiles',            'c'),
      ('lesson_imports',      'imported_by', 'public.profiles',            'n'),
      ('lesson_imports',      'removed_by',  'public.profiles',            'n'),
      ('import_usage',        'user_id',     'public.profiles',            'c'),
      ('lessons',             'import_id',   'public.lesson_imports',      'n'),
      ('lesson_media',        'import_id',   'public.lesson_imports',      'n'),
      ('former_links',        'player_id',   'public.profiles',            'c'),
      ('former_links',        'coach_id',    'public.profiles',            'c'),
      ('former_links',        'ended_by',    'public.profiles',            'n'),
      ('lesson_shares',       'lesson_id',   'public.lessons',             'c'),
      ('lesson_shares',       'coach_id',    'public.profiles',            'c'),
      ('lesson_shares',       'shared_by',   'public.profiles',            'n')
    ) as t (tbl, col, ref, del)
  loop
    ok := false;
    for have in
      select c.conname, c.confdeltype, c.confrelid
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f'
        and c.conrelid = ('public.' || want.tbl)::regclass
        and array_length(c.conkey, 1) = 1
        and a.attname = want.col
    loop
      if have.confdeltype = want.del and have.confrelid = want.ref::regclass then
        ok := true;
      else
        execute format('alter table public.%I drop constraint %I', want.tbl, have.conname);
      end if;
    end loop;
    if not ok then
      execute format(
        'alter table public.%I add constraint %I foreign key (%I) references %s (id) on delete %s',
        want.tbl, want.tbl || '_' || want.col || '_fkey', want.col, want.ref,
        case want.del when 'c' then 'cascade' else 'set null' end);
    end if;
  end loop;
end
$fk$;

-- ---------- voice notes are media too ----------
-- The first version allowed only video and photo. Replaced only if the
-- constraint on this project is still the old one.
do $kind$
declare
  def text;
begin
  select pg_get_constraintdef(oid) into def
  from pg_constraint
  where conrelid = 'public.lesson_media'::regclass and conname = 'lesson_media_kind_check';
  if def is null or def not like '%audio%' then
    alter table public.lesson_media drop constraint if exists lesson_media_kind_check;
    alter table public.lesson_media
      add constraint lesson_media_kind_check check (kind in ('video', 'photo', 'audio'));
  end if;
end
$kind$;

-- ---------- account_type ----------
-- A coach is a coach; a player is an adult, a junior, or a parent.
-- Older rows may carry values from an earlier scheme ("head",
-- "assistant"); they are brought into line before the rule is added.
update public.profiles
set account_type = lower(btrim(account_type))
where account_type is distinct from lower(btrim(account_type));
update public.profiles
set account_type = 'coach'
where role = 'coach' and account_type is distinct from 'coach';
update public.profiles
set account_type = null
where role = 'player' and account_type is not null
  and account_type not in ('adult', 'junior', 'parent');

do $type$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass and conname = 'profiles_account_type_check'
  ) then
    alter table public.profiles
      add constraint profiles_account_type_check
      check (account_type is null or account_type in ('coach', 'adult', 'junior', 'parent'));
  end if;
end
$type$;

-- ---------- codes are unique, or they are nothing ----------
-- Older projects have these as unique constraints under the same
-- names; "if not exists" leaves those alone.
create unique index if not exists profiles_invite_code_key
  on public.profiles (invite_code) where invite_code is not null;

-- One open request per player per coach; a decided one stays as history.
create unique index if not exists coach_requests_open_key
  on public.coach_requests (player_id, coach_id) where status = 'pending';
create index if not exists notifications_user_idx
  on public.notifications (user_id, created_at desc);
-- the sender looks a person's devices up by user_id and nothing else
create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);
-- the wrong guesses of the last hour are counted on every lookup
create index if not exists access_code_misses_at_idx
  on public.access_code_misses (at);

-- The app upserts a review on (coach_id, player_id) and a register
-- mark on (session_id, player_id); both need a unique key to land on.
create unique index if not exists reviews_coach_id_player_id_key
  on public.reviews (coach_id, player_id);
create unique index if not exists attendance_marks_session_id_player_id_key
  on public.attendance_marks (session_id, player_id);

-- A thread is read newest-last, one coach and one player at a time.
create index if not exists messages_thread_idx
  on public.messages (coach_id, player_id, created_at desc);


-- ============================================================
-- 3 · LEFTOVERS FROM EARLIER VERSIONS
-- ============================================================

-- The pilot caps (one coach, twenty players) are gone. The trigger
-- that enforced them also refused any player without a coach, which
-- failed sign-ups outright — so it is removed, not left as a no-op.
drop trigger if exists trg_pilot_limits         on public.profiles;
drop trigger if exists enforce_pilot_limits_trg on public.profiles;
drop function if exists public.enforce_pilot_limits() cascade;

-- These have changed what they return since they were first written,
-- and "create or replace" cannot change a return type. Nothing else
-- depends on them, so they can go and come back.
drop function if exists public.find_coach_by_code(text);
drop function if exists public.find_guardian_by_code(text) cascade;

-- The guardian link and the per-person family code are replaced by
-- the families table (section 4 carries anyone who had one across).
-- The helpers built on them go here; anything that referenced them —
-- old policies included — is rebuilt further down.
drop function if exists public.my_guardian_id() cascade;
drop function if exists public.coach_availability() cascade;   -- now takes a player, section 7
-- (11 December) now a player and the coach asked for, section 7; leave_coach
-- now names the coach left, section 8. A call with no arguments reaches the
-- new ones through their defaults; the old ones beside them would make it
-- ambiguous.
drop function if exists public.coach_availability(uuid) cascade;
drop function if exists public.coach_busy_slots(uuid) cascade;
drop function if exists public.leave_coach();
-- (11 December, parting ways) leave_coach now names the player too — an adult
-- leaves for a junior — and answers how many lessons ahead it cancelled. The
-- one-argument form goes: beside the new one, a call with one or no argument
-- would be ambiguous. The hook passes named arguments, so an older app's
-- { p_coach } reaches the new one.
drop function if exists public.leave_coach(uuid);


-- ============================================================
-- 4 · A SIX-CHARACTER CODE
--
-- No O or 0, no I or 1: these are read aloud and typed by hand. One
-- alphabet for invite codes, family codes and the pilot's access codes
-- (section 5b), and no code is ever two of them, so a code is never
-- ambiguous about which kind it is.
--
-- An access code is a key, so a code must not be guessable from the
-- codes somebody has already been given: each character is five bits of
-- one of the first six bytes of gen_random_uuid(), which are the
-- server's strong random source through and through (a UUID's fixed
-- version and variant bits sit in its seventh and ninth bytes). Thirty-
-- two letters are exactly five bits, so every code is as likely as any
-- other. It was random(), which is built for statistics, not secrets.
-- ============================================================
create or replace function public.new_code()
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  raw bytea;
  i int;
begin
  loop
    raw := uuid_send(gen_random_uuid());
    candidate := '';
    for i in 0..5 loop
      candidate := candidate || substr(alphabet, 1 + (get_byte(raw, i) & 31), 1);
    end loop;
    -- a collision is vanishingly unlikely, but it would fail a sign-up,
    -- so check rather than hope
    exit when not exists (select 1 from public.profiles where invite_code = candidate)
         and not exists (select 1 from public.families where code = candidate)
         and not exists (select 1 from public.access_codes where code = candidate);
  end loop;
  return candidate;
end;
$fn$;

-- Only the sign-up trigger and this file call it.
revoke all on function public.new_code() from public, anon, authenticated;

-- Anyone created before codes existed, or whose code was saved with
-- stray spaces or in lower case, gets one now.
update public.profiles
set invite_code = upper(btrim(invite_code))
where invite_code is distinct from upper(btrim(invite_code));
update public.profiles
set invite_code = public.new_code()
where role = 'coach' and (invite_code is null or invite_code = '');

-- ---------- families, carried over ----------
-- An older project linked people with profiles.guardian_id. Each
-- guardian who had anyone becomes a family, with everyone who named
-- them in it; then the old columns go. Nobody is unlinked by this.
do $fam$
declare
  g   record;
  fid uuid;
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles' and column_name = 'guardian_id') then
    for g in
      execute 'select distinct guardian_id as id from public.profiles where guardian_id is not null'
    loop
      select family_id into fid from public.profiles where id = g.id;
      if fid is null then
        insert into public.families (code, created_by) values (public.new_code(), g.id) returning id into fid;
        update public.profiles set family_id = fid where id = g.id;
      end if;
      execute 'update public.profiles set family_id = $1 where guardian_id = $2 and family_id is null' using fid, g.id;
    end loop;
  end if;
end
$fam$;
alter table public.profiles drop column if exists guardian_id cascade;
alter table public.profiles drop column if exists family_code cascade;


-- ============================================================
-- 5 · SIGN-UP
--
-- The browser makes one signUp() call with everything as metadata.
-- This trigger writes the profile row in the same transaction as the
-- auth user, so the two can never disagree and there is no second
-- step to fail.
--
-- It must never raise by accident. An exception here surfaces as
-- "Database error saving new user" and the person cannot sign up at all
-- — so every value is defended, and the last resort is a bare profile
-- the person can finish in the app.
--
-- ONE REFUSAL IS MADE ON PURPOSE (5 December). While coach sign-up is by
-- access code (section 5b), a coach's account with no good code is not
-- made at all: the whole sign-up is undone in the one transaction, a
-- code that was typed is left exactly as it was, and the address is free
-- to try again. The app checks the code before it asks, so only two
-- people racing for one code, or somebody calling the API by hand, ever
-- meet it. It cannot touch a player, a parent or a junior — only role
-- 'coach' reaches it — and the last resort below still makes a player,
-- never a coach.
--
-- Metadata keys read: role, name, sport, account_type, date_of_birth,
-- phone, coach_code, family_code, access_code.
--
-- A coach code becomes a request the coach sees and accepts; a family
-- code joins the family at once for a junior, or into a family with no
-- junior in it, and is an ask an adult in the family answers for an adult
-- joining a family with a junior (the family's door, 11 December). A
-- parent who enters no family code has one created for them — that
-- is what they came for — and its code is shown on arrival.
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  meta     jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role   text  := lower(btrim(coalesce(meta->>'role', '')));
  v_name   text  := nullif(btrim(coalesce(meta->>'name', '')), '');
  v_sport  text  := lower(btrim(coalesce(meta->>'sport', '')));
  v_type   text  := lower(btrim(coalesce(meta->>'account_type', '')));
  v_phone  text  := nullif(btrim(coalesce(meta->>'phone', '')), '');
  v_ccode  text  := upper(btrim(coalesce(meta->>'coach_code', '')));
  v_fcode  text  := upper(btrim(coalesce(meta->>'family_code', '')));
  v_dob    date;
  v_coach  uuid;
  v_fam    uuid;
  v_door   boolean := false;
begin
  -- role has a check constraint; anything unexpected is a player
  if v_role not in ('coach', 'player') then
    v_role := 'player';
  end if;

  -- name is not null on the table; the email's local part will do
  if v_name is null then
    v_name := split_part(coalesce(new.email, 'Player'), '@', 1);
  end if;

  if v_sport = '' then
    v_sport := 'golf';
  end if;

  -- a coach's type is implied by the role; a player's must be one of
  -- the three or nothing
  if v_role = 'coach' then
    v_type := 'coach';
  elsif v_type not in ('adult', 'junior', 'parent') then
    v_type := null;
  end if;

  -- a bad date must not take the sign-up down with it
  begin
    v_dob := (nullif(meta->>'date_of_birth', ''))::date;
  exception when others then
    v_dob := null;
  end;

  -- A code that matches is used at once. One that doesn't is not an
  -- error: the account is created unlinked and the person adds their
  -- coach or family from the app. Coaches enter no coach code — they
  -- hand theirs out — but may join a family like anyone else.
  if v_role = 'player' and v_ccode <> '' then
    select p.id into v_coach
    from public.profiles p
    where p.role = 'coach' and upper(btrim(p.invite_code)) = v_ccode
    limit 1;
  end if;
  -- A FAMILY CODE IS LOOKED AT ONLY WHILE THE COUNT ALLOWS IT (11 December,
  -- the family's door): past the wrong codes counted from everywhere the
  -- code is not looked at, and a wrong one is counted as the live lookup
  -- counts it (code_wait, code_missed, section 6). Never a refusal: the
  -- account is made either way, with no family.
  if v_fcode <> '' then
    begin
      if not public.code_wait('family') then
        select f.id into v_fam from public.families f where f.code = public.code_of(v_fcode) limit 1;
        if v_fam is null then
          perform public.code_missed('family');
        end if;
      end if;
    exception when others then
      v_fam := null;
    end;
  end if;

  insert into public.profiles (
    id, role, name, sport, account_type, date_of_birth, phone, invite_code, family_id
  ) values (
    new.id,
    v_role,
    v_name,
    v_sport,
    v_type,
    v_dob,
    v_phone,
    case when v_role = 'coach' then public.new_code() else null end,   -- only a coach invites
    null                                                                -- the family, below, once the account is a row
  )
  on conflict (id) do nothing;

  -- THE PILOT'S DOOR (section 5b). A coach's account stands only on an
  -- access code claimed here, in the same transaction as the account:
  -- two people racing for one code cannot both have it, and a sign-up
  -- that fails for any other reason leaves the code unspent. Once coach
  -- sign-up is open no code is asked for and none is spent. A door that
  -- cannot be read counts as shut — a coach is refused, never let in
  -- unchecked and never quietly made a player.
  if v_role = 'coach' then
    begin
      if public.coach_signup_open() then
        v_door := true;
      else
        v_door := public.claim_access_code(meta->>'access_code', new.id);
      end if;
    exception when others then
      v_door := false;
    end;
    if not v_door then
      raise exception using errcode = 'NSC01', message = 'A coach account needs an access code.';
    end if;
  end if;

  -- THE FAMILY'S DOOR (11 December). A junior joins the family at once: they
  -- are the one it looks after. So does anybody joining a family with no
  -- junior in it. An adult entering the code of a family with a junior ASKS
  -- (family_requests, answered by an adult in it, section 8): the account is
  -- made with no family, and the family's adults are told (section 10).
  -- Its own block, so nothing here can take the sign-up down: at worst the
  -- person has no family and enters the code again in the app.
  if v_fam is not null then
    begin
      if public.is_junior_of(new.id) or not public.family_has_junior(v_fam) then
        update public.profiles set family_id = v_fam where id = new.id;
      else
        insert into public.family_requests (family_id, person_id, family_name)
        values (v_fam, new.id, public.family_name_of(v_fam));
      end if;
    exception when others then
      null;
    end;
  -- a parent with nowhere to join starts a family of their own (a parent who
  -- asked waits for the answer instead: a family of their own would stand in
  -- the way of the one they asked to join)
  elsif v_type = 'parent' then
    insert into public.families (code, created_by) values (public.new_code(), new.id) returning id into v_fam;
    update public.profiles set family_id = v_fam where id = new.id;
  end if;

  -- the coach code asks; the coach answers from the app
  if v_coach is not null then
    insert into public.coach_requests (player_id, coach_id) values (new.id, v_coach)
    on conflict do nothing;
  end if;

  return new;

exception
  when sqlstate 'NSC01' then
    -- the one refusal made on purpose: no account, and everything above
    -- (the profile, the claim) is undone with it
    raise;
  when others then
    -- Last resort: a plain profile rather than no account. Whatever went
    -- wrong above can be fixed in the app; a failed sign-up cannot.
    begin
      insert into public.profiles (id, role, name, sport)
      values (new.id, 'player', split_part(coalesce(new.email, 'Player'), '@', 1), 'golf')
      on conflict (id) do nothing;
    exception when others then
      null;
    end;
    return new;
end;
$fn$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- THE EMAILS' FIRST NAME (12 December). Supabase's six emails greet a
-- person by their account's user_metadata.first_name ("Hello Cian,";
-- supabase/email/, scripts/email-templates.mjs), and the whole name where
-- an account has only that. Sign-up writes first_name from now on
-- (src/pages/Auth.jsx). email_names_backfill() gives every older account
-- one from its profile's name — never over a first name that is there, and
-- never a name that is only the address's local part (an account made
-- with no name, which the profile stood in for): "Hello," reads better
-- than "Hello cian.murphy2,". trg_profile_name_meta keeps both in step
-- when a person changes their name on Account. Neither may stop anything:
-- the backfill is guarded where the file calls it, and the trigger gives
-- up quietly, so an email's greeting never stops a name being saved.
create or replace function public.first_word(p text) returns text
language sql immutable set search_path = '' as $fn$
  select nullif(substring(coalesce(p, '') from '\S+'), '')
$fn$;
revoke all on function public.first_word(text) from public, anon, authenticated;

create or replace function public.email_names_backfill() returns integer
language plpgsql security definer set search_path = '' as $fn$
declare n integer;
begin
  update auth.users u
     set raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb)
         || jsonb_build_object('first_name', public.first_word(p.name))
    from public.profiles p
   where p.id = u.id
     and public.first_word(p.name) is not null
     and btrim(p.name) is distinct from split_part(coalesce(u.email, ''), '@', 1)
     and public.first_word(u.raw_user_meta_data ->> 'first_name') is null;
  get diagnostics n = row_count;
  return n;
end $fn$;
revoke all on function public.email_names_backfill() from public, anon, authenticated;

do $do$
begin
  perform public.email_names_backfill();
exception when others then
  raise notice 'The emails'' first names were not filled in (%): they greet by the whole name until the file is run again.', sqlerrm;
end $do$;

create or replace function public.profile_name_to_meta() returns trigger
language plpgsql security definer set search_path = '' as $fn$
begin
  if new.name is distinct from old.name and public.first_word(new.name) is not null then
    update auth.users
       set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
           || jsonb_build_object('name', btrim(new.name), 'first_name', public.first_word(new.name))
     where id = new.id;
  end if;
  return new;
exception when others then
  return new;   -- an email's greeting never stops a name being saved
end $fn$;
revoke all on function public.profile_name_to_meta() from public, anon, authenticated;
drop trigger if exists trg_profile_name_meta on public.profiles;
create trigger trg_profile_name_meta after update of name on public.profiles
  for each row execute function public.profile_name_to_meta();


-- ============================================================
-- 5b · THE PILOT'S DOOR — A COACH'S ACCESS CODE
--
-- Nosca is in a closed pilot (5 December). The founder: "we are now
-- accepting coaches to test the pilot, and they will contact me for a
-- code." So a COACH account is made only with an access code the
-- founder issued — one code, one coach, once. Players, parents and
-- juniors join as they always have, through a coach's code or a
-- family's; nothing here touches them, or any account that already
-- exists.
--
-- The pieces, all in this section:
--   the switch     coach_signup_open() — one row of app_settings opens
--                  coach sign-up to everybody (February 2027), and no
--                  code is asked for again. The sign-up screen and the
--                  trigger both read it, so nothing has to be released.
--   the check      find_access_code() — what the sign-up screen asks
--                  while a code is typed, before any account exists
--   the claim      claim_access_code() — the trigger's, inside the
--                  account's own transaction (section 5)
--   the founder's  issue_access_code(), revoke_access_code(),
--                  list_access_codes() and set_coach_signup() — for the
--                  account with profiles.is_admin, refused to all others
--
-- WHAT THE FOUNDER DOES ONCE, after running this file — name his own
-- account (the last row's "coach_signup" says whose it is once it has
-- worked), then close the app and open it again:
--   update public.profiles set is_admin = true
--   where id = (select id from auth.users where lower(email) = lower('you@example.com'))
--   returning name, is_admin;
--
-- A project with no account at all (a new one, or one wiped) has nobody
-- to issue the first code. The first comes from here instead:
--   insert into public.access_codes (code, label)
--   values (public.new_code(), 'the first account') returning code;
-- ============================================================

-- A code as it is kept, however it was typed or pasted: upper case, and
-- nothing but its letters and digits — " k7m 2xq ", "K7M-2XQ" and
-- "K7M2XQ" are one code.
create or replace function public.code_of(p text)
returns text
language sql
immutable
set search_path = ''
as $fn$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$fn$;

-- THE SWITCH. Coach sign-up is by access code until this row says open:
--   insert into public.app_settings (key, value) values ('coach_signup', 'open')
--   on conflict (key) do update set value = excluded.value;
-- ('code', or no row at all, shuts it again.) The founder flips it from
-- Settings › Pilot codes (set_coach_signup, below), and running this file
-- again never changes it. app_settings is section 10b's table, which no
-- browser may read: this answers one word of it and nothing else.
create or replace function public.coach_signup_open()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  return exists (select 1 from public.app_settings s
                 where s.key = 'coach_signup' and lower(btrim(s.value)) = 'open');
end;
$fn$;

-- THE CHECK, callable before sign-in like the two lookups of section 6.
-- It says what a person holding the code must know and nothing more —
-- one row whose state is 'ok', 'used', 'revoked' or 'expired', or no row
-- at all for a code that is not one — never whose it is, and never the
-- founder's label.
--
-- A GUESSER GETS NOWHERE. Six characters of thirty-two are a billion
-- codes, and a wrong one is counted: after eight from one address in
-- ten minutes that address is answered 'wait', after two hundred from
-- everywhere in an hour everybody is, and no code is looked at until
-- the count falls. (The address is the one the API passes on, as
-- Supabase's own example of a limit reads it; without it only the count
-- of everyone applies.) The claim in the trigger is never slowed, so a
-- real code still makes its account while a guesser is told to wait.
create or replace function public.find_access_code(p_code text)
returns table (state text)
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_code text := public.code_of(p_code);
  v_hdr  jsonb;
  v_who  text;
  n_all  int;
  n_mine int;
  c      record;
begin
  if v_code = '' then
    return;
  end if;

  begin
    v_hdr := nullif(current_setting('request.headers', true), '')::jsonb;
    v_who := nullif(left(btrim(split_part(coalesce(v_hdr ->> 'cf-connecting-ip', v_hdr ->> 'x-forwarded-for', ''), ',', 1)), 64), '');
  exception when others then
    v_who := null;
  end;

  delete from public.access_code_misses m where m.at < now() - interval '1 hour';
  select count(*),
         count(*) filter (where v_who is not null and m.who = v_who and m.at > now() - interval '10 minutes')
    into n_all, n_mine
    from public.access_code_misses m
   where m.kind = 'access';                -- a family code's misses are the family door's (code_wait)
  if n_all >= 200 or n_mine >= 8 then
    state := 'wait';
    return next;
    return;
  end if;

  select a.used_at, a.revoked_at, a.expires_at into c
  from public.access_codes a where a.code = v_code;
  if not found then
    insert into public.access_code_misses (who) values (v_who);
    return;
  end if;

  state := case when c.used_at is not null then 'used'
                when c.revoked_at is not null then 'revoked'
                when c.expires_at is not null and c.expires_at <= now() then 'expired'
                else 'ok' end;
  return next;
end;
$fn$;

-- THE CLAIM. One statement, so it cannot be half done: the row is taken
-- only if it is still unused, unrevoked and unexpired at that instant.
-- Two sign-ups racing for one code queue on the row, and the second
-- finds it spent. It runs inside the sign-up's own transaction, so a
-- sign-up that fails afterwards gives the code back. Only the trigger
-- calls it.
create or replace function public.claim_access_code(p_code text, p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_code text := public.code_of(p_code);
  n      int;
begin
  if v_code = '' or p_user is null then
    return false;
  end if;
  update public.access_codes a
     set used_by = p_user, used_at = now()
   where a.code = v_code
     and a.used_at is null
     and a.revoked_at is null
     and (a.expires_at is null or a.expires_at > now());
  get diagnostics n = row_count;
  return n = 1;
end;
$fn$;

-- Is the caller the pilot's own account? Read from their row by the
-- functions below, which run as the owner; nobody calls it directly.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$fn$;

-- THE FOUR, SAID ONCE (12 December). What a code is, how it is taken back,
-- how the list reads and how the switch is thrown live in the four helpers
-- just below, and two doors call them: the founder's own account in the app
-- (Settings › Pilot codes, profiles.is_admin; the four functions after the
-- helpers) and the admin panel (section 13b, the admin account at aal2).
-- Neither door may drift from the other. The helpers are the database's
-- own: no client may call one.

-- A new code, for one coach. `p_label` is whom it is for, in the
-- founder's own words; `p_days` how long it lasts (null: for good);
-- `p_by` who issued it (kept only while they have a profile).
-- Returns {code, label, expires_at}.
create or replace function public.access_code_new(p_by uuid, p_label text, p_days int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_label text := nullif(left(btrim(coalesce(p_label, '')), 120), '');
  v_until timestamptz;
  v_code  text;
begin
  if p_days is not null then
    if p_days < 1 or p_days > 365 then
      raise exception 'A code lasts between a day and a year.';
    end if;
    v_until := now() + make_interval(days => p_days);
  end if;
  v_code := public.new_code();
  insert into public.access_codes (code, label, created_by, expires_at)
  values (v_code, v_label, (select p.id from public.profiles p where p.id = p_by), v_until);
  return jsonb_build_object('code', v_code, 'label', v_label, 'expires_at', v_until);
end;
$fn$;

-- A code taken back before anybody used it. A code that has been used
-- is spent already: revoking it would change nothing, and it never
-- touches the coach whose account it made — that account is removed, if
-- it must be, the way any account is (CLAUDE.md, "Banning an account").
create or replace function public.access_code_revoke(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_code text := public.code_of(p_code);
  c      record;
begin
  -- the row is held, so a sign-up claiming it at this moment goes first
  -- or finds it revoked — never both
  select a.used_at into c from public.access_codes a where a.code = v_code for update;
  if not found then
    raise exception 'There is no code like that.';
  end if;
  if c.used_at is not null then
    raise exception 'That code has already been used.';
  end if;
  update public.access_codes set revoked_at = coalesce(revoked_at, now()) where code = v_code;
end;
$fn$;

-- Every code, newest first, with who used it (their name, sport and club
-- as they stand now; nothing once that account has been deleted) and
-- where it stands: 'unused', 'used', 'revoked' or 'expired'.
create or replace function public.access_codes_listed()
returns table (code text, label text, state text, created_at timestamptz, expires_at timestamptz,
               revoked_at timestamptz, used_at timestamptz, used_by uuid,
               used_name text, used_sport text, used_club text)
language sql
stable
security definer
set search_path = ''
as $fn$
  select a.code, a.label,
         case when a.used_at is not null then 'used'
              when a.revoked_at is not null then 'revoked'
              when a.expires_at is not null and a.expires_at <= now() then 'expired'
              else 'unused' end,
         a.created_at, a.expires_at, a.revoked_at, a.used_at, a.used_by,
         p.name, p.sport, p.club
  from public.access_codes a
  left join public.profiles p on p.id = a.used_by
  order by a.created_at desc, a.code;
$fn$;

-- The switch: true opens coach sign-up to everybody, false puts it back
-- behind a code. Returns what it now is.
create or replace function public.coach_signup_set(p_open boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  insert into public.app_settings (key, value, updated_at)
  values ('coach_signup', case when coalesce(p_open, false) then 'open' else 'code' end, now())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
  return coalesce(p_open, false);
end;
$fn$;

-- THE FOUNDER'S FOUR, from his own account in the app (Settings › Pilot
-- codes): each asks first whether the caller is the pilot's own account.
create or replace function public.issue_access_code(p_label text default null, p_days int default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if not public.is_admin() then
    raise exception 'Only the pilot''s own account can do that.';
  end if;
  return public.access_code_new(me, p_label, p_days);
end;
$fn$;

create or replace function public.revoke_access_code(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if not public.is_admin() then
    raise exception 'Only the pilot''s own account can do that.';
  end if;
  perform public.access_code_revoke(p_code);
end;
$fn$;

create or replace function public.list_access_codes()
returns table (code text, label text, state text, created_at timestamptz, expires_at timestamptz,
               revoked_at timestamptz, used_at timestamptz, used_by uuid,
               used_name text, used_sport text, used_club text)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if not public.is_admin() then
    raise exception 'Only the pilot''s own account can do that.';
  end if;
  return query select * from public.access_codes_listed();
end;
$fn$;

create or replace function public.set_coach_signup(p_open boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if not public.is_admin() then
    raise exception 'Only the pilot''s own account can do that.';
  end if;
  return public.coach_signup_set(p_open);
end;
$fn$;

-- Who may call what. The switch and the check are the sign-up screen's,
-- before anybody is signed in; the founder's four are for a signed-in
-- person and refuse everyone but the pilot's own account; the claim and
-- the helpers are the database's own.
revoke all on function public.coach_signup_open(), public.find_access_code(text) from public;
grant execute on function public.coach_signup_open(), public.find_access_code(text) to anon, authenticated;
revoke all on function public.issue_access_code(text, int), public.revoke_access_code(text),
                       public.list_access_codes(), public.set_coach_signup(boolean) from public, anon;
grant execute on function public.issue_access_code(text, int), public.revoke_access_code(text),
                          public.list_access_codes(), public.set_coach_signup(boolean) to authenticated;
revoke all on function public.claim_access_code(text, uuid), public.is_admin(), public.code_of(text),
                       public.access_code_new(uuid, text, int), public.access_code_revoke(text),
                       public.access_codes_listed(), public.coach_signup_set(boolean)
  from public, anon, authenticated;


-- ============================================================
-- 6 · LOOKING UP A CODE
--
-- Callable before sign-in — a player entering a code during sign-up
-- has no session yet. Each returns only a name and what is needed to
-- confirm the match, never a whole profile. Both sides are trimmed
-- and upper-cased so a code matches however it was typed.
-- ============================================================
create or replace function public.find_coach_by_code(p_code text)
returns table (id uuid, sport text, name text)
language sql
stable
security definer
set search_path = ''
as $fn$
  select p.id, p.sport, p.name
  from public.profiles p
  where p.role = 'coach'
    and upper(btrim(p.invite_code)) = upper(btrim(p_code))
  limit 1;
$fn$;

-- WRONG FAMILY CODES ARE COUNTED (11 December, the family's door), as a
-- coach's access code is (find_access_code, section 5b), in the same table
-- under their own kind: eight from one address in ten minutes, or two
-- hundred from everywhere in an hour, and that address — or everybody — is
-- answered 'wait' and no code is looked at until the count falls. The
-- address is the one the API passes on; a call with none (the sign-up
-- trigger, the SQL editor) meets only the count of everybody.
create or replace function public.caller_address()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_hdr jsonb;
begin
  v_hdr := nullif(current_setting('request.headers', true), '')::jsonb;
  return nullif(left(btrim(split_part(coalesce(v_hdr ->> 'cf-connecting-ip', v_hdr ->> 'x-forwarded-for', ''), ',', 1)), 64), '');
exception when others then
  return null;
end;
$fn$;

-- is this address, or everybody, past the count for this kind of code?
-- Rows older than an hour go as it asks, so the table never grows.
create or replace function public.code_wait(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_who  text := public.caller_address();
  n_all  int;
  n_mine int;
begin
  delete from public.access_code_misses m where m.at < now() - interval '1 hour';
  select count(*),
         count(*) filter (where v_who is not null and m.who = v_who and m.at > now() - interval '10 minutes')
    into n_all, n_mine
    from public.access_code_misses m
   where m.kind = p_kind;
  return n_all >= 200 or n_mine >= 8;
end;
$fn$;

-- one wrong code of this kind, counted against whoever asked
create or replace function public.code_missed(p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  insert into public.access_code_misses (who, kind) values (public.caller_address(), p_kind);
end;
$fn$;
revoke all on function public.caller_address(), public.code_wait(text), public.code_missed(text) from public, anon, authenticated;

-- A family: its id, its name (the creator's when it has none), and how
-- many people are in it — enough to confirm "join the Kellys?", no more —
-- with where the code stands: 'ok', or 'wait' (and nothing else) once wrong
-- codes have been counted past the limit; no row for a code that is not one.
-- `asks`: entering it asks an adult in the family first (the family's door,
-- section 8) — the family has a junior, and the caller is not one. Signed
-- out, at sign-up, the caller is nobody yet, and the screen knows whether
-- the person signing up is a junior, who joins at once.
drop function if exists public.find_family_by_code(text);
create or replace function public.find_family_by_code(p_code text)
returns table (id uuid, name text, members int, state text, asks boolean)
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_code text := public.code_of(p_code);
  v_fam  uuid;
begin
  if v_code = '' then
    return;
  end if;
  if public.code_wait('family') then
    state := 'wait';
    return next;
    return;
  end if;
  select f.id into v_fam from public.families f where f.code = v_code limit 1;
  if v_fam is null then
    perform public.code_missed('family');
    return;
  end if;
  id      := v_fam;
  name    := coalesce(public.family_name_of(v_fam), 'A family');
  members := (select count(*)::int from public.profiles m where m.family_id = v_fam);
  state   := 'ok';
  asks    := public.family_has_junior(v_fam) and not public.is_junior();
  return next;
end;
$fn$;

grant execute on function public.find_coach_by_code(text)  to anon, authenticated;
grant execute on function public.find_family_by_code(text) to anon, authenticated;


-- ============================================================
-- 6b · THE PILOT'S DOOR AFTER SIGN-UP (12 December)
--
-- Two things the door of section 5b did not see.
--
-- A CODE SPENT BY A SIGN-UP NOBODY CONFIRMED (the lifecycle audit of 11
-- December, its 15th). The trigger claims a coach's code with the account,
-- before any email is confirmed — it cannot wait, or two sign-ups racing
-- for one code would both have it. On a project that asks for a confirmed
-- email, an address mistyped, or a link never opened, left the code spent
-- on an account nobody could ever open: "Use a different email" on the
-- sign-up screen sent the coach back with a code the database now called
-- used, and only the founder could help. Now the claim comes back:
--   · on the spot, from the sign-up screen — a coach who taps "Use a
--     different email" gives back what the first try spent
--     (release_unconfirmed_code, asked with the code and the address that
--     was typed, which only the person who typed them holds, and only for
--     an account made in the last day that has never been confirmed or
--     signed in; a wrong pair is counted as a wrong code is);
--   · by itself, a week on, for any other (release_unconfirmed_codes,
--     hourly on pg_cron);
-- and either way the account that held it goes with it — it was never
-- anybody's — so a code still admits one coach and the address is free to
-- sign up with again. With "Confirm email" off, as README Part 3 has the
-- pilot, every account is confirmed the moment it is made, and neither
-- ever finds a thing.
--
-- A PLAYER WHO COACHES TOO (the founder, 29 November: "they can also
-- coach and vice versa"). A coach could already take lessons as somebody's
-- player (join_coach, "A coach may also be somebody's player"); a player
-- could coach only by signing up a second time, as a coach. become_coach()
-- makes the player's own account a coach's, behind the same door as
-- sign-up: an access code the founder issued, claimed in the same
-- transaction, wrong ones counted — and none asked for once coach sign-up
-- is open to all. Every link they have as a player stays: their coaches,
-- their lessons, their family. A junior never can, and nothing else
-- changes what an account is: the profiles grant still leaves role out.
-- ============================================================

-- The one way a claim is given back: while the account that holds it has
-- still never been confirmed or signed in, its asks to join a family are
-- closed (their notices go with them, section 10), the code is unused
-- again — as it was before that sign-up — and the account goes. Internal.
create or replace function public.release_claim(p_code text, p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if p_code is null or p_user is null then
    return false;
  end if;
  -- the code's row first, as a claim takes it: a sign-up claiming it at this
  -- moment goes first or after, never both
  perform 1 from public.access_codes a where a.code = p_code and a.used_by = p_user for update;
  if not found then
    return false;
  end if;
  if not exists (select 1 from auth.users u
                  where u.id = p_user and u.email_confirmed_at is null and u.last_sign_in_at is null) then
    return false;
  end if;
  update public.family_requests set status = 'cancelled', decided_at = now()
   where person_id = p_user and status = 'pending';
  update public.access_codes set used_by = null, used_at = null where code = p_code and used_by = p_user;
  delete from auth.users where id = p_user;
  return true;
end;
$fn$;
revoke all on function public.release_claim(text, uuid) from public, anon, authenticated;

-- From the sign-up screen, before anybody is signed in: the code just
-- typed, and the address the try that spent it was made with. True when
-- it came back. Nothing is said of a pair that does not match — whose the
-- code is stays nobody's business — and it is counted as a wrong code.
create or replace function public.release_unconfirmed_code(p_code text, p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_code  text := public.code_of(p_code);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_user  uuid;
begin
  if v_code = '' or v_email = '' then
    return false;
  end if;
  if public.code_wait('access') then
    return false;
  end if;
  select u.id into v_user
    from public.access_codes a
    join auth.users u on u.id = a.used_by
   where a.code = v_code and lower(u.email) = v_email
     and u.email_confirmed_at is null and u.last_sign_in_at is null
     and u.created_at > now() - interval '1 day';
  if v_user is null then
    perform public.code_missed('access');
    return false;
  end if;
  return public.release_claim(v_code, v_user);
end;
$fn$;
revoke all on function public.release_unconfirmed_code(text, text) from public;
grant execute on function public.release_unconfirmed_code(text, text) to anon, authenticated;

-- A week on, every claim still held by an account nobody confirmed or ever
-- signed in to comes back. Answers how many, for the test.
create or replace function public.release_unconfirmed_codes(p_days int default 7)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  r record;
  n int := 0;
begin
  for r in select a.code, a.used_by
             from public.access_codes a
             join auth.users u on u.id = a.used_by
            where u.email_confirmed_at is null and u.last_sign_in_at is null
              and u.created_at <= now() - make_interval(days => greatest(coalesce(p_days, 7), 1)) loop
    if public.release_claim(r.code, r.used_by) then
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$fn$;
revoke all on function public.release_unconfirmed_codes(int) from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'nosca-access-release';
  perform cron.schedule('nosca-access-release', '23 * * * *', 'select public.release_unconfirmed_codes()');
exception when others then
  raise notice 'pg_cron unavailable (%) — a code an unconfirmed sign-up spent comes back from the sign-up screen only', sqlerrm;
end $$;

-- THE PLAYER BECOMES A COACH. `p_code` the access code (none needed while
-- coach sign-up is open to all), `p_sport` the sport they coach (their own
-- main sport when none is named). Answers {state}:
--   'ok'       the account is a coach's: {state, role, sport, invite_code}
--   'code'     a code is needed and none was sent
--   'miss', 'used', 'revoked', 'expired'   the code will not do, as the
--              sign-up screen says it (find_access_code's words)
--   'wait'     wrong codes are being counted; nothing was looked at
-- A code that is not one is counted, as find_access_code counts it — never
-- raised, which would undo its own count. Raised, in words the app shows:
-- no sign-in, a coach already, a junior, a sport that is not one of the
-- six. Asked with nothing at all it answers null and changes nothing: the
-- app's probe.
create or replace function public.become_coach(p_code text default null, p_sport text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me      uuid := auth.uid();
  v_code  text := public.code_of(p_code);
  v_sport text := lower(btrim(coalesce(p_sport, '')));
  r       record;
  c       record;
  v_inv   text;
begin
  if p_code is null and p_sport is null then
    return null;
  end if;
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  -- the person's row is held: two taps, or the morning's job that makes a
  -- junior an adult, queue on it
  select p.role, p.sport, p.account_type, p.date_of_birth, p.invite_code into r
    from public.profiles p where p.id = me for no key update;
  if not found then
    raise exception 'Your account isn''t finished. Sign out, sign back in, and try again.';
  end if;
  if r.role = 'coach' then
    raise exception 'You coach on Nosca already.';
  end if;
  -- a junior is a player by role (junior_by asks role = 'player'): made a
  -- coach they would stop being one, and leave the family's adults blind.
  -- adult_by also stops a graduate the morning's job has not yet reached
  if not public.adult_by(r.role, r.account_type, r.date_of_birth) then
    raise exception 'A junior can''t coach on Nosca.';
  end if;
  if v_sport = '' then
    v_sport := coalesce(nullif(lower(btrim(r.sport)), ''), 'golf');
  end if;
  if v_sport not in ('golf', 'tennis', 'rowing', 'squash', 'padel', 'equestrian') then
    raise exception 'Choose the sport you coach.';
  end if;

  -- THE DOOR, as sign-up keeps it: shut unless the founder opened it, and
  -- then a code claimed here, in this transaction, or nothing changes
  if not public.coach_signup_open() then
    if v_code = '' then
      return jsonb_build_object('state', 'code');
    end if;
    if public.code_wait('access') then
      return jsonb_build_object('state', 'wait');
    end if;
    if not public.claim_access_code(v_code, me) then
      select a.used_at, a.revoked_at into c from public.access_codes a where a.code = v_code;
      if not found then
        perform public.code_missed('access');
        return jsonb_build_object('state', 'miss');
      end if;
      return jsonb_build_object('state', case when c.used_at is not null then 'used'
                                              when c.revoked_at is not null then 'revoked'
                                              else 'expired' end);
    end if;
  end if;

  -- a coach's code to hand out, as sign-up gives one; the type follows the
  -- role (every run of this file sets it so, section 2)
  v_inv := coalesce(nullif(btrim(r.invite_code), ''), public.new_code());
  update public.profiles
     set role = 'coach', account_type = 'coach', sport = v_sport, invite_code = v_inv
   where id = me;
  return jsonb_build_object('state', 'ok', 'role', 'coach', 'sport', v_sport, 'invite_code', v_inv);
end;
$fn$;
revoke all on function public.become_coach(text, text) from public, anon;
grant execute on function public.become_coach(text, text) to authenticated;


-- ============================================================
-- 7 · WHO IS LINKED TO WHOM
--
-- The rule every security policy below lives by: a policy on a table
-- must not read that table. Postgres runs the policy on the read, the
-- read runs the policy, and every query fails with 42P17 "infinite
-- recursion detected in policy". A security-definer function runs as
-- the table's owner, outside the policies, so it can read profiles
-- from inside a profiles policy without starting the loop. That is
-- all these are for.
--
-- Family words, used throughout: a member is a "junior" if they chose
-- so at sign-up or their date of birth says under 18; everyone else
-- in the family is an "adult". Adults see and act for the juniors;
-- juniors see themselves and who is in the family.
-- ============================================================

-- your coach (null for a coach, or a player who has none yet)
create or replace function public.my_coach_id()
returns uuid language sql stable security definer set search_path = ''
as $fn$ select p.coach_id from public.profiles p where p.id = auth.uid(); $fn$;

-- is this booking, as the new row would have it, the same booking? A
-- player cancelling their own lesson may change its status and give a
-- reason, and nothing else: not the coach it names (whose notice the
-- reason would lead), not the day, the time, the length or the kind.
-- Security definer, so the cancel policy can ask without the recursion
-- a policy on bookings reading bookings would be (42P17).
create or replace function public.booking_unchanged(p_id uuid, p_coach uuid, p_player uuid, p_date date, p_time text, p_dur smallint, p_kind text)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from public.bookings b
                  where b.id = p_id and b.coach_id = p_coach and b.player_id is not distinct from p_player
                    and b.booking_date = p_date and b.start_time = p_time and b.duration = p_dur and b.kind = p_kind);
$fn$;
-- …and the note the player asked with (bookings.note, 3 November): a
-- cancel may not rewrite it either. The seven-column form stays for a
-- project whose policy still calls it; the policy below calls this one.
create or replace function public.booking_unchanged(p_id uuid, p_coach uuid, p_player uuid, p_date date, p_time text, p_dur smallint, p_kind text, p_note text)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from public.bookings b
                  where b.id = p_id and b.coach_id = p_coach and b.player_id is not distinct from p_player
                    and b.booking_date = p_date and b.start_time = p_time and b.duration = p_dur and b.kind = p_kind
                    and b.note is not distinct from p_note);
$fn$;

-- TODAY ON IRELAND'S CALENDAR (11 December, growing up). Full age is
-- reached at the start of the eighteenth birthday (Age of Majority Act
-- 1985), and a birthday is a day in Ireland whatever clock the server keeps.
create or replace function public.irish_today()
returns date language sql stable set search_path = ''
as $fn$ select (now() at time zone 'Europe/Dublin')::date; $fn$;

-- WHO IS A JUNIOR (11 December, growing up). A player whose date of birth
-- says under 18 on Ireland's calendar; with no date of birth, what they
-- chose at sign-up. A birthday counts from the start of its day, and a 29
-- February from 1 March in the other years (the date less 18 years, which
-- Postgres takes to 28 February, is still short of it). Until today either
-- answer made a junior — account_type 'junior' held for ever, and an
-- 18-year-old stayed one until somebody changed the database; now the date
-- decides, and the job of section 10d tidies the account on the day.
create or replace function public.junior_by(p_role text, p_type text, p_dob date)
returns boolean language sql stable set search_path = ''
as $fn$
  select coalesce(p_role = 'player'
                  and case when p_dob is not null then p_dob > public.irish_today() - interval '18 years'
                           else p_type is not distinct from 'junior' end, false);
$fn$;

-- WHO LOOKS AFTER THE FAMILY'S JUNIORS: a member who is not a junior —
-- and not a graduate who still carries account_type 'junior', the minutes
-- between an eighteenth birthday and the job that tidies it (section 10d),
-- who is an adult by the calendar and still in the family. Every "the
-- adults of the family" reads this one rule: my_family_ids(), adults_for()
-- and my_players_guardian_ids().
create or replace function public.adult_by(p_role text, p_type text, p_dob date)
returns boolean language sql stable set search_path = ''
as $fn$ select not public.junior_by(p_role, p_type, p_dob) and p_type is distinct from 'junior'; $fn$;

-- is this person a junior? The rule above, on their own row.
create or replace function public.is_junior_of(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select coalesce((select public.junior_by(p.role, p.account_type, p.date_of_birth)
                   from public.profiles p where p.id = p_id), false);
$fn$;

-- A junior cannot request a booking or message a coach themselves;
-- an adult in their family does it for them — until the sixteen step
-- (manages_self, below).
create or replace function public.is_junior()
returns boolean language sql stable security definer set search_path = ''
as $fn$ select public.is_junior_of(auth.uid()); $fn$;

-- DOES THIS PERSON BOOK AND MESSAGE FOR THEMSELVES? (11 December, growing
-- up.) Anybody who is not a junior; and a junior of sixteen or over, by
-- Ireland's calendar, whose sixteen step an adult of the family has allowed
-- — the latest answer on their row a yes (self_ok_at newer than any
-- self_no_at). A yes given before the birthday takes effect on the day, by
-- the date alone. A junior with no date of birth never does: nothing happens
-- until an adult adds one. Every policy and function that asked "not
-- is_junior()" of the person doing it — a request, a message, a clip, Not
-- going, a move — asks this now. Reading stays as it was: the adults still
-- read everything until 18.
create or replace function public.manages_self_of(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select coalesce((select not public.junior_by(p.role, p.account_type, p.date_of_birth)
                          or (p.date_of_birth is not null
                              and p.date_of_birth <= public.irish_today() - interval '16 years'
                              and p.self_ok_at is not null
                              and (p.self_no_at is null or p.self_no_at < p.self_ok_at))
                   from public.profiles p where p.id = p_id), false);
$fn$;

create or replace function public.manages_self()
returns boolean language sql stable security definer set search_path = ''
as $fn$ select public.manages_self_of(auth.uid()); $fn$;

-- your family (null until you create or join one)
create or replace function public.my_family_id()
returns uuid language sql stable security definer set search_path = ''
as $fn$ select p.family_id from public.profiles p where p.id = auth.uid(); $fn$;

-- everyone else in your family
create or replace function public.my_family_member_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select p.id from public.profiles p
  where p.family_id is not null and p.family_id = public.my_family_id() and p.id <> auth.uid();
$fn$;

-- the people you look after: the juniors in your family, if you are an
-- adult in it (adult_by, above). Every policy that says "your family's"
-- means this.
create or replace function public.my_family_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select p.id from public.profiles p
  where p.family_id is not null and p.family_id = public.my_family_id()
    and p.id <> auth.uid()
    and exists (select 1 from public.profiles me
                 where me.id = auth.uid() and public.adult_by(me.role, me.account_type, me.date_of_birth))
    and public.junior_by(p.role, p.account_type, p.date_of_birth);
$fn$;

-- THE FAMILY'S DOOR (11 December). Who in a family is an ADULT of it: a
-- member who is not a junior and does not carry account_type 'junior' (a
-- graduate in the minutes between an eighteenth birthday and the job that
-- tidies it is neither) — the one rule every "the adults of the family"
-- reads (adults_for, my_family_ids). An adult answers the family's door,
-- makes its new code and may remove another adult (section 8).
create or replace function public.is_family_adult(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select coalesce((select not public.is_junior_of(p.id) and p.account_type is distinct from 'junior'
                   from public.profiles p where p.id = p_id), false);
$fn$;

-- has this family a junior in it, or an adult?
create or replace function public.family_has_junior(p_family uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from public.profiles p where p.family_id = p_family and public.is_junior_of(p.id));
$fn$;
create or replace function public.family_has_adult(p_family uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from public.profiles p where p.family_id = p_family and public.is_family_adult(p.id));
$fn$;

-- the family's name as the app says it: its own, else its maker's ("Orla's
-- family"); null for a family with neither
create or replace function public.family_name_of(p_family uuid)
returns text language sql stable security definer set search_path = ''
as $fn$
  select coalesce(f.name, (select split_part(c.name, ' ', 1) || '''s family' from public.profiles c where c.id = f.created_by))
  from public.families f where f.id = p_family;
$fn$;

-- who answers the family's door: its adults — or, in a family with a junior
-- and no adult left (the parent's account deleted), the people in it, so the
-- parent who joins with the code the junior hands them is let in by someone
-- inside it, never by nobody
create or replace function public.family_answerers(p_family uuid)
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select p.id from public.profiles p
  where p.family_id = p_family
    and (public.is_family_adult(p.id) or not public.family_has_adult(p_family));
$fn$;

-- may the caller answer for this family?
create or replace function public.may_answer_family(p_family uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select p_family is not null and auth.uid() in (select public.family_answerers(p_family));
$fn$;

-- the people asking to join your family, while they wait, when you are one
-- who answers: their name and face are what the card asks about
create or replace function public.my_family_requester_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select r.person_id from public.family_requests r
  where r.status = 'pending' and r.family_id = public.my_family_id() and public.may_answer_family(r.family_id);
$fn$;

-- IS THIS ONE OF THE PLAYER'S COACHES? (11 December.) A player may have a
-- coach in each sport (player_coaches, section 1), so "is X this player's
-- coach" is a question of any of them: every policy and function that
-- asked coach_of() or my_coach_id() whether somebody coaches a player asks
-- this instead. coach_of() and my_coach_id() stay, for the first of them
-- (profiles.coach_id): the coach a player's app opens on.
create or replace function public.is_coach_of(p_player uuid, p_coach uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select p_player is not null and p_coach is not null
     and (exists (select 1 from public.player_coaches pc where pc.player_id = p_player and pc.coach_id = p_coach)
          or exists (select 1 from public.profiles p where p.id = p_player and p.coach_id = p_coach));
$fn$;

-- the coaches you have
create or replace function public.my_coach_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select pc.coach_id from public.player_coaches pc where pc.player_id = auth.uid()
  union
  select p.coach_id from public.profiles p where p.id = auth.uid() and p.coach_id is not null;
$fn$;

-- the players you coach
create or replace function public.my_player_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select pc.player_id from public.player_coaches pc where pc.coach_id = auth.uid()
  union
  select p.id from public.profiles p where p.coach_id = auth.uid();
$fn$;

-- the coaches of the people you look after, so you can see who they are
create or replace function public.my_family_coach_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select p.coach_id from public.profiles p
  where p.id in (select public.my_family_ids()) and p.coach_id is not null
  union
  select pc.coach_id from public.player_coaches pc
  where pc.player_id in (select public.my_family_ids());
$fn$;

-- the adults who look after your junior players, so a coach can see who
-- handles a junior (and who is writing in that junior's thread)
create or replace function public.my_players_guardian_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select a.id
  from public.profiles j
  join public.profiles a on a.family_id = j.family_id and a.id <> j.id
  where j.id in (select public.my_player_ids()) and j.family_id is not null
    and public.junior_by(j.role, j.account_type, j.date_of_birth)
    and public.adult_by(a.role, a.account_type, a.date_of_birth);
$fn$;

-- the coach of a given player
create or replace function public.coach_of(p_player uuid)
returns uuid language sql stable security definer set search_path = ''
as $fn$ select p.coach_id from public.profiles p where p.id = p_player; $fn$;

-- IS THE CALLER A COACH, AND IS THIS PLAYER THEIRS NOW? (5 December.)
-- Every policy that lets "the coach" write a row for a player asks
-- these two. They used to ask only that the row's coach_id was the
-- caller's own id — which any signed-in account can write, a player's
-- too — so anybody who knew a player's id (a former coach, a coach the
-- player once asked) could put a lesson, a clip, a drill, a tip, a
-- booking or a register's mark in front of that player, and the
-- triggers of section 10 told the player and a junior's parents of each
-- one. A coach's players are the people whose coach_id names them, now:
-- somebody who has left is nobody's to write for.
create or replace function public.is_coach()
returns boolean language sql stable security definer set search_path = ''
as $fn$ select coalesce((select p.role = 'coach' from public.profiles p where p.id = auth.uid()), false); $fn$;

create or replace function public.my_player(p_player uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select public.is_coach() and public.is_coach_of(p_player, auth.uid());
$fn$;

-- profiles.coach_id is always one of the player's rows in player_coaches:
-- set (the coach's yes, or the SQL editor), its row is added; moved off a
-- coach in the SQL editor (or to nobody), that coach's row goes — the
-- functions below only ever move it once that row has gone; a row taken
-- away that was it (the player leaving that coach, the coach's account
-- deleted), the next of the player's coaches takes its place, or nobody.
create or replace function public.trg_coach_link() returns trigger
language plpgsql security definer set search_path = '' as $fn$
begin
  if old.coach_id is not null and old.coach_id is distinct from new.coach_id then
    delete from public.player_coaches where player_id = new.id and coach_id = old.coach_id;
  end if;
  if new.coach_id is not null and new.coach_id <> new.id and new.coach_id is distinct from old.coach_id then
    insert into public.player_coaches (player_id, coach_id) values (new.id, new.coach_id) on conflict do nothing;
  end if;
  return new;
end $fn$;
drop trigger if exists profiles_coach_link on public.profiles;
create trigger profiles_coach_link after insert or update of coach_id on public.profiles
  for each row execute function public.trg_coach_link();

create or replace function public.trg_coach_unlink() returns trigger
language plpgsql security definer set search_path = '' as $fn$
begin
  update public.profiles p
     set coach_id = (select pc.coach_id from public.player_coaches pc where pc.player_id = old.player_id
                     order by pc.created_at, pc.coach_id limit 1)
   where p.id = old.player_id and (p.coach_id = old.coach_id or p.coach_id is null);
  return old;
end $fn$;
drop trigger if exists player_coaches_unlink on public.player_coaches;
create trigger player_coaches_unlink after delete on public.player_coaches
  for each row execute function public.trg_coach_unlink();

-- is this drill, as the new row would have it, the same drill but for
-- its tick? The player's half of "the coach edits, the player ticks":
-- done may change, and not the coach it names, the words or the day.
create or replace function public.drill_unchanged(p_id uuid, p_coach uuid, p_player uuid, p_title text, p_due date)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from public.drills d
                  where d.id = p_id and d.coach_id = p_coach and d.player_id = p_player
                    and d.title = p_title and d.due is not distinct from p_due);
$fn$;

-- coaches you have asked to join: while they decide, so their name can
-- be shown next to "request sent" — and for a month after a refusal,
-- so the screen can say who it was
create or replace function public.my_pending_coach_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select r.coach_id from public.coach_requests r
  where r.player_id = auth.uid()
    and (r.status = 'pending'
         or (r.status = 'declined' and r.decided_at > now() - interval '30 days'));
$fn$;

-- players asking to join you, so their name shows on the request
create or replace function public.my_requesting_player_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select r.player_id from public.coach_requests r
  where r.coach_id = auth.uid() and r.status = 'pending';
$fn$;

-- WHOSE HOURS YOU MAY READ: the coach asked for (p_coach) when they are
-- one of the player's coaches, else the first of them (profiles.coach_id);
-- the player is you, or a junior you look after. Anybody else: nobody.
create or replace function public.coach_for(p_player uuid, p_coach uuid)
returns uuid language sql stable security definer set search_path = ''
as $fn$
  with who as (
    select case when p_player is null or p_player = auth.uid() then auth.uid()
                when p_player in (select public.my_family_ids()) then p_player end as pid
  )
  select case when (select pid from who) is null then null
              when p_coach is null then (select p.coach_id from public.profiles p where p.id = (select pid from who))
              when public.is_coach_of((select pid from who), p_coach) then p_coach
         end;
$fn$;

-- A coach's weekly hours, for booking into. Preferences are otherwise
-- theirs alone, and a player needs exactly one thing from their
-- coach's row — the hours — so this returns that and nothing else.
-- With no argument: your own coach's. With a player's id: that
-- player's coach's, allowed when the player is you or someone you look
-- after (an adult booking for a junior). With a coach (11 December):
-- that one of the player's coaches. Nothing set, or no right to ask,
-- reads as an empty object.
create or replace function public.coach_availability(p_player uuid default null, p_coach uuid default null)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select coalesce((select pr.availability from public.preferences pr
                   where pr.id = public.coach_for(p_player, p_coach)), '{}'::jsonb);
$fn$;

-- The times a coach already has taken, with nobody's name on them. A
-- player's diary was offering slots other players held, because
-- row-level security hides other people's private bookings — rightly —
-- and so the diary could not know a time was gone. This hands back the
-- coach's requested and confirmed times for the next ninety days and
-- nothing else: no player, no group name. Same reach as
-- coach_availability(): your own coach's, or the coach of someone you
-- look after.
create or replace function public.coach_busy_slots(p_player uuid default null, p_coach uuid default null)
returns table (booking_date date, start_time text, duration integer)
language sql stable security definer set search_path = ''
as $fn$
  select b.booking_date, b.start_time, b.duration
  from public.bookings b
  where b.coach_id = public.coach_for(p_player, p_coach)
    and b.status in ('requested', 'confirmed')
    and b.booking_date >= current_date
    and b.booking_date < current_date + 90
    and (b.player_id is distinct from coalesce(p_player, auth.uid()));
$fn$;
grant execute on function public.coach_busy_slots(uuid, uuid) to authenticated;

-- THE MEMBERS OF A COACH'S GROUP. A group lives on the coach's own
-- preferences row — [{ id, name, members: [names], memberIds: [ids], day,
-- time, weeks }], which nobody else may read — and a group booking or
-- lesson carries only its name, so the triggers that tell a group's
-- families ask here. The group is the coach's first of that name, case
-- and spaces aside (the app refuses a second); its members are the ids it
-- keeps, or, for a group saved before ids were kept, its names where
-- exactly one of the coach's players carries the name (two of a name are
-- two people, and a trigger cannot know which was meant). Only players
-- the coach still coaches: somebody who has left the roster hears nothing
-- more of its lessons, and a coach cannot reach anybody else's player by
-- writing their id into a group. Internal: the booking triggers and the
-- evening's reminder call it, nobody else may — it would hand any
-- signed-in person a coach's players, children among them.
create or replace function public.group_members(p_coach uuid, p_group text)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $fn$
  with g as (
    select e.grp
    from public.preferences pr
    cross join lateral jsonb_array_elements(case when jsonb_typeof(pr.groups) = 'array' then pr.groups else '[]'::jsonb end)
         with ordinality as e(grp, ord)
    where pr.id = p_coach and nullif(trim(p_group), '') is not null
      and lower(trim(e.grp ->> 'name')) = lower(trim(p_group))
    order by e.ord
    limit 1
  ),
  ids as (
    select x.v #>> '{}' as v
    from g
    cross join lateral jsonb_array_elements(case when jsonb_typeof(g.grp -> 'memberIds') = 'array' then g.grp -> 'memberIds' else '[]'::jsonb end) as x(v)
  ),
  -- whoever the coach coaches, by the links: a coach may be somebody's
  -- player too, and a player who starts coaching (become_coach, 12
  -- December) stays in their coach's groups — by role they dropped out
  roster as (
    select p.id, p.name from public.profiles p
    where p.id <> p_coach
      and (p.coach_id = p_coach or p.id in (select pc.player_id from public.player_coaches pc where pc.coach_id = p_coach))
  )
  select r.id from roster r where r.id::text in (select v from ids)
  union
  select (array_agg(r.id))[1]
  from g
  cross join lateral jsonb_array_elements(case when jsonb_typeof(g.grp -> 'members') = 'array' then g.grp -> 'members' else '[]'::jsonb end) as n(v)
  join roster r on r.name = n.v #>> '{}'
  where not exists (select 1 from ids)
  group by n.v #>> '{}'
  having count(*) = 1;
$fn$;
revoke all on function public.group_members(uuid, text) from public, anon, authenticated;

-- A MEMBER'S OWN DIARY. The group lessons the caller, or a junior
-- the caller looks after, is a member of — the booking and whose — so the
-- diary can draw the clinic as their lesson rather than a taken hour. Reads
-- preferences and bookings as the definer; the rows themselves are already
-- readable through "bookings: yours, your family's, and your coach's group
-- slots", so nothing new is handed out but the membership of the caller's
-- own household.
create or replace function public.my_group_bookings()
returns table (booking_id uuid, player_id uuid)
language sql stable security definer set search_path = ''
as $fn$
  with mine as (select auth.uid() as pid union select public.my_family_ids()),
  slots as (
    select distinct b.coach_id, b.group_name from public.bookings b
    where b.kind = 'group' and b.player_id is null and nullif(trim(b.group_name), '') is not null
      and b.booking_date >= current_date - 120 and b.booking_date < current_date + 200
      and b.coach_id in (select me.coach_id from public.profiles me where me.id in (select pid from mine) and me.coach_id is not null
                         union
                         select pc.coach_id from public.player_coaches pc where pc.player_id in (select pid from mine))
  ),
  members as (
    select s.coach_id, s.group_name, m as pid
    from slots s cross join lateral public.group_members(s.coach_id, s.group_name) m
  )
  select b.id, mm.pid
  from public.bookings b join members mm on mm.coach_id = b.coach_id and mm.group_name = b.group_name
  where b.kind = 'group' and b.player_id is null
    and b.booking_date >= current_date - 120 and b.booking_date < current_date + 200
    and mm.pid in (select pid from mine);
$fn$;
revoke all on function public.my_group_bookings() from public, anon;
grant execute on function public.my_group_bookings() to authenticated;

-- A MEMBER OUT OF ONE SESSION, or back in. The caller for themselves, or
-- an adult for a junior they look after (a junior's own diary is read
-- only: a parent answers for them); a group lesson still going ahead and
-- not yet started by Ireland's clock; and the player one of the group's
-- members as the coach saved it, still on the roster. Refusals are in
-- words the app shows as they are. Saying it twice changes nothing and
-- tells nobody twice (the insert does nothing, so no trigger fires).
create or replace function public.set_group_absence(p_booking uuid, p_player uuid, p_out boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
  b record;
  here timestamp := now() at time zone 'Europe/Dublin';
  t time;
begin
  if me is null then raise exception 'You need to be signed in to do that.'; end if;
  if p_player is null or (p_player <> me and p_player not in (select public.my_family_ids())) then
    raise exception 'Only the player or their parent can change that.';
  end if;
  -- a junior answers for themselves from the sixteen step (manages_self)
  if p_player = me and not public.manages_self() then
    raise exception 'A parent answers for a junior.';
  end if;
  select bk.id, bk.coach_id, bk.group_name, bk.booking_date, bk.start_time, bk.status, bk.kind, bk.player_id
    into b from public.bookings bk where bk.id = p_booking;
  if not found or b.kind <> 'group' or b.player_id is not null or nullif(trim(b.group_name), '') is null then
    raise exception 'That isn''t a group lesson.';
  end if;
  if b.status <> 'confirmed' then raise exception 'That lesson isn''t going ahead.'; end if;
  begin t := to_timestamp(trim(b.start_time), 'HH12:MI am')::time; exception when others then t := null; end;
  if b.booking_date < here::date or (b.booking_date = here::date and coalesce(t, time '23:59') <= here::time) then
    raise exception 'That lesson has started.';
  end if;
  if p_player not in (select public.group_members(b.coach_id, b.group_name)) then
    raise exception '% isn''t in %.', public.first_name_of(p_player), left(trim(b.group_name), 60);
  end if;
  if coalesce(p_out, false) then
    insert into public.group_absences (booking_id, player_id, coach_id, set_by)
    values (b.id, p_player, b.coach_id, me)
    on conflict (booking_id, player_id) do nothing;
  else
    delete from public.group_absences where booking_id = b.id and player_id = p_player;
  end if;
  return coalesce(p_out, false);
end $fn$;
revoke all on function public.set_group_absence(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_group_absence(uuid, uuid, boolean) to authenticated;

-- ---------- a lesson moved, not cancelled and booked again ----------
-- One write moves the row to a new day or hour. The coach's move keeps
-- the lesson's status; a player's — or an adult's for a junior they look
-- after — asks, so the row is a request at the new time and the coach
-- accepts or declines it as they would any ask (Square's client
-- reschedule under approval; Calendly and Acuity free the old time the
-- moment a client reschedules). Refused: a lesson that has begun by
-- Ireland's clock, a time gone, the time it is at, a time the coach
-- already holds (requested or confirmed), a group's lesson (its members
-- are told of a status change only, so a clinic keeps the call-off), a
-- junior moving their own, a lesson with a player who has since left
-- the coach, and anybody else's lesson. The policies on
-- bookings let a player change the status and the reason and nothing
-- else, which is why this is a function. trg_bookings_notify tells the
-- other side. Asked with no lesson it returns null and raises nothing:
-- that is the app's probe for it.
create or replace function public.move_booking(p_booking uuid, p_date date, p_time text)
returns public.bookings
language plpgsql security definer set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
  b public.bookings%rowtype;
  here timestamp := now() at time zone 'Europe/Dublin';
  t time; nt time;
  mine boolean; theirs boolean;
begin
  if me is null then raise exception 'You need to be signed in to do that.'; end if;
  -- asked with no lesson it answers nothing, quietly: the app asks once
  -- that way to learn the function is here (a project without it says
  -- PGRST202), and a refusal was a 400 on every page the crawls opened
  if p_booking is null then return null; end if;
  if p_date is null or nullif(trim(p_time), '') is null then raise exception 'Pick a day and a time.'; end if;
  select * into b from public.bookings bk where bk.id = p_booking for update;
  if not found then raise exception 'That lesson isn''t there any more.'; end if;
  if b.player_id is null then raise exception 'A group''s lesson is called off and booked again, not moved.'; end if;
  if b.status not in ('requested', 'confirmed') then raise exception 'That lesson isn''t going ahead.'; end if;
  begin t := to_timestamp(trim(b.start_time), 'HH12:MI am')::time; exception when others then t := null; end;
  begin nt := to_timestamp(trim(p_time), 'HH12:MI am')::time; exception when others then nt := null; end;
  if b.booking_date < here::date or (b.booking_date = here::date and coalesce(t, time '23:59') <= here::time) then
    raise exception 'That lesson has started.';
  end if;
  if p_date < here::date or (p_date = here::date and coalesce(nt, time '23:59') <= here::time) then
    raise exception 'That time has gone.';
  end if;
  if p_date = b.booking_date and trim(p_time) = trim(b.start_time) then raise exception 'That is when it is.'; end if;
  mine := (me = b.coach_id);
  theirs := (me = b.player_id) or (b.player_id in (select public.my_family_ids()));
  if not mine and not theirs then raise exception 'Only the coach, the player or their parent can move that.'; end if;
  -- a junior asks to move their own from the sixteen step (manages_self)
  if not mine and me = b.player_id and not public.manages_self() then raise exception 'A parent moves a junior''s lesson.'; end if;
  -- a lesson with somebody who has since left that coach is called off,
  -- never moved, by either side: section 12's rule for what a coach may
  -- write (5 December), which a function that runs as the owner must
  -- keep for itself
  if not public.is_coach_of(b.player_id, b.coach_id) then
    if mine then
      raise exception '% is not on your roster any more. Call the lesson off instead.', coalesce(public.first_name_of(b.player_id), 'That player');
    end if;
    raise exception 'That lesson is with a former coach. Cancel it instead.';
  end if;
  if exists (select 1 from public.bookings o
              where o.coach_id = b.coach_id and o.id <> b.id and o.booking_date = p_date
                and trim(o.start_time) = trim(p_time) and o.status in ('requested', 'confirmed')) then
    raise exception 'That time is taken.';
  end if;
  update public.bookings
     set booking_date = p_date, start_time = trim(p_time), status = case when mine then status else 'requested' end
   where id = b.id
   returning * into b;
  return b;
end $fn$;
revoke all on function public.move_booking(uuid, date, text) from public, anon;
grant execute on function public.move_booking(uuid, date, text) to authenticated;

-- registers you, or someone you look after, were marked in. The
-- sessions policy needs this because it may not read the marks table
-- directly: the marks policy reads sessions, and two tables reading
-- each other recurse just as one reading itself does.
create or replace function public.my_attendance_session_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select m.session_id from public.attendance_marks m
  where m.player_id = auth.uid()
     or m.player_id in (select public.my_family_ids());
$fn$;

-- Group lessons you, or someone you look after, were at. The lessons
-- policy needs this because it may not read lesson_attendees directly:
-- the lesson_attendees policy reads lessons, and two tables reading
-- each other recurse just as one reading itself does. Being security
-- definer, this reads the attendee list outside the policies, which is
-- what stops the loop — the same reason my_attendance_session_ids()
-- exists.
create or replace function public.my_lesson_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select a.lesson_id from public.lesson_attendees a
  where a.player_id = auth.uid()
     or a.player_id in (select public.my_family_ids());
$fn$;

-- EARLIER LESSONS SHARED WITH YOU (11 December, parting ways): the lessons a
-- player, or an adult for a junior, shared with you as one of their coaches
-- (share_lessons, section 8), for as long as you coach that player — never one
-- deleted for both sides, nor one whose import is still filling. The lessons
-- and lesson_media policies ask this: a policy on lessons may not read lessons,
-- and this runs as the owner, outside the policies, so it does not recurse.
create or replace function public.my_shared_lesson_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select s.lesson_id
  from public.lesson_shares s join public.lessons l on l.id = s.lesson_id
  where s.coach_id = auth.uid() and l.deleted_at is null
    and public.is_coach_of(l.player_id, auth.uid())
    and (l.import_id is null
         or not exists (select 1 from public.lesson_imports b where b.id = l.import_id and b.status = 'adding'));
$fn$;

-- A NAME KEPT AFTER PARTING (11 December): the name of somebody the caller,
-- or a junior the caller looks after, has parted from (former_links), so a
-- lesson between them still says who it was with (lessons_view, section 11) —
-- and nobody else's. A coach shared an earlier lesson reads no name for the
-- coach who taught it: there is no ended link between the two coaches.
create or replace function public.past_name_of(p_id uuid)
returns text language sql stable security definer set search_path = ''
as $fn$
  select p.name from public.profiles p
  where p.id = p_id
    and exists (select 1 from public.former_links f
                where (f.coach_id = p_id and (f.player_id = auth.uid() or f.player_id in (select public.my_family_ids())))
                   or (f.player_id = p_id and f.coach_id = auth.uid()));
$fn$;

-- Policies run as the signed-in person, so that role must be allowed
-- to call these. Nobody else needs to.
do $grants$
declare
  fn text;
begin
  foreach fn in array array[
    'my_coach_id()', 'is_junior_of(uuid)', 'is_junior()', 'my_family_id()', 'my_family_member_ids()',
    'my_family_ids()', 'my_family_coach_ids()', 'my_players_guardian_ids()', 'coach_of(uuid)',
    'my_pending_coach_ids()', 'my_requesting_player_ids()', 'coach_availability(uuid,uuid)',
    'is_coach_of(uuid,uuid)', 'my_coach_ids()', 'my_player_ids()', 'coach_for(uuid,uuid)',
    'my_attendance_session_ids()', 'my_lesson_ids()', 'booking_unchanged(uuid,uuid,uuid,date,text,smallint,text)',
    'booking_unchanged(uuid,uuid,uuid,date,text,smallint,text,text)',
    'is_coach()', 'my_player(uuid)', 'drill_unchanged(uuid,uuid,uuid,text,date)',
    'is_family_adult(uuid)', 'may_answer_family(uuid)', 'my_family_requester_ids()',
    'my_shared_lesson_ids()', 'past_name_of(uuid)',
    'irish_today()', 'junior_by(text,text,date)', 'adult_by(text,text,date)', 'manages_self_of(uuid)', 'manages_self()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end
$grants$;
-- the family's door's own sums, for this file's functions and nobody else
revoke all on function public.family_has_junior(uuid), public.family_has_adult(uuid), public.family_name_of(uuid),
                       public.family_answerers(uuid) from public, anon, authenticated;


-- ============================================================
-- 8 · JOINING, LEAVING, ASKING AND ANSWERING
--
-- One call each, for a signed-in person. The checks and the write
-- happen together in the database, so the app cannot show "joined"
-- while the row stayed as it was. The messages raised here are shown
-- to people word for word.
-- ============================================================

-- A player asks to join a coach. Returns {id, name, sport, status} of
-- the coach: status 'pending' for a new or existing request.
create or replace function public.join_coach(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me      uuid := auth.uid();
  code    text := upper(btrim(coalesce(p_code, '')));
  my_role text;
  my_coach uuid;
  c       record;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if code = '' then
    raise exception 'Enter your coach''s code.';
  end if;

  select p.id, p.name, p.sport into c
  from public.profiles p
  where p.role = 'coach' and upper(btrim(p.invite_code)) = code
  limit 1;
  if not found then
    raise exception 'That code doesn''t match a coach.';
  end if;
  if c.id = me then
    raise exception 'That''s your own code.';
  end if;

  -- the row is held until the request is in, so a coach accepting
  -- another of this player's requests at the same moment waits, and
  -- the request below is never written behind that coach's back. No key
  -- update, not update: a full row lock blocks the foreign-key check two
  -- coaches entering each other's codes at once both need, and they
  -- deadlocked; this one still queues the two answers for one player.
  select p.role, p.coach_id into my_role, my_coach from public.profiles p where p.id = me for no key update;
  if my_role is null then
    raise exception 'Your account isn''t finished. Sign out, sign back in, and try again.';
  end if;
  -- A COACH MAY ALSO BE SOMEONE'S PLAYER. Coaches take lessons too, and
  -- refusing the code was an arbitrary rule rather than a safe one:
  -- coach_id is simply who coaches you, and a coach having one changes
  -- nothing about the people they coach themselves. What is still
  -- refused is coaching yourself, just above.

  -- A PLAYER MAY HAVE A COACH IN EACH SPORT (11 December): a coach they
  -- already have is said so; any other is asked, whoever else they have.
  -- It refused a second coach ("Leave your current coach first").
  if my_coach = c.id or public.is_coach_of(me, c.id) then
    raise exception 'You''re with % already.', c.name;
  end if;

  insert into public.coach_requests (player_id, coach_id) values (me, c.id)
  on conflict do nothing;

  return jsonb_build_object('id', c.id, 'name', c.name, 'sport', c.sport, 'status', 'pending');
end;
$fn$;

-- The coach answers. Accepting links the player; either way the
-- request is kept as history and the player is told (section 10).
--
-- A YES ADDS A COACH, AND MOVES NOBODY (11 December). A player may have a
-- coach in each sport (player_coaches), so a coach's yes adds that coach
-- to the player's own, and the first of them stays profiles.coach_id (it
-- becomes this coach only for a player who had none). Until today the
-- first yes was the one coach, every other open request closed as
-- 'cancelled', and a second coach's Accept was refused; before that, a
-- second Accept moved the player, a junior too, without a word to anyone.
-- Now nothing is moved: the player keeps every coach they had, and their
-- other requests stay open for those coaches to answer. The player's row is
-- locked first, before the request, and join_coach locks it too: two
-- coaches answering at once queue on that one row. A coach accepting
-- someone already theirs closes the request quietly — nothing changes, so
-- nobody is told twice.
create or replace function public.respond_to_request(p_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me        uuid := auth.uid();
  v_player  uuid;
  v_coach   uuid;
  v_already boolean;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  select r.player_id into v_player from public.coach_requests r where r.id = p_id and r.coach_id = me;
  if not found then
    raise exception 'That request isn''t waiting any more.';
  end if;
  -- no key update: it queues two coaches answering for one player, and
  -- leaves the coach_id foreign key's own check free — two coaches who had
  -- asked each other, accepting at once, deadlocked on a full row lock
  select p.coach_id into v_coach from public.profiles p where p.id = v_player for no key update;
  perform 1 from public.coach_requests r where r.id = p_id and r.status = 'pending' for update;
  if not found then
    raise exception 'That request isn''t waiting any more.';
  end if;
  v_already := public.is_coach_of(v_player, me);
  if p_accept and v_already then
    update public.coach_requests set status = 'cancelled', decided_at = now() where id = p_id;
  else
    update public.coach_requests
    set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now()
    where id = p_id;
  end if;
  if p_accept and not v_already then
    insert into public.player_coaches (player_id, coach_id) values (v_player, me) on conflict do nothing;
    update public.profiles set coach_id = me where id = v_player and coach_id is null;
    -- the two linked again (11 December): the ended link goes, and everything
    -- between them is theirs again — nothing was deleted when they parted
    delete from public.former_links where player_id = v_player and coach_id = me;
  end if;
end;
$fn$;

-- A request left open to a coach the player already has: closed quietly,
-- as that coach's yes would close it (respond_to_request). A request to
-- another coach stays open: a player may have a coach in each sport (11
-- December; until then every open request of a player with a coach was
-- closed here, on every run). Every run after the first finds none.
update public.coach_requests r set status = 'cancelled', decided_at = now()
where r.status = 'pending' and public.is_coach_of(r.player_id, r.coach_id);

-- The player withdraws a request they made.
create or replace function public.cancel_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  update public.coach_requests set status = 'cancelled', decided_at = now()
  where id = p_id and player_id = auth.uid() and status = 'pending';
end;
$fn$;

-- ---------- PARTING WAYS (11 December) ----------
-- The founder: "after a player leaves … find out a very, very good and
-- adequate system for that … maybe it should be a two-way street". No
-- coaching product makes an ending wait for the other side, and holding a
-- child to a coach until the coach agrees would be a safeguarding risk: so
-- either side ends it, at once and alone. The player leaves (leave_coach: for
-- a junior, any adult of the family; a junior who manages themselves,
-- themselves too); the coach removes a player from their roster (end_coaching,
-- behind the coach's password in the app). Either way part_ways() does it all
-- in the one transaction, and nothing between the two is deleted: to start
-- again the player asks with the code, as before, and everything reconnects.

-- THE LESSONS AHEAD, CANCELLED QUIETLY. Every booking still ahead — asked for
-- or confirmed, not begun by Ireland's clock — between a player and a coach
-- (both given), every one of a coach's, group lessons too (p_player null), or
-- every one of a player's with any coach (p_coach null), cancelled with the
-- reason, and how many. Quietly: the booking triggers tell nobody while
-- nosca.quiet is on (their first line), so whoever calls this says it once —
-- one notice a side, never one a lesson. A start time that cannot be read
-- counts as the end of its day, as move_booking() reads one. Internal.
create or replace function public.cancel_ahead(p_player uuid, p_coach uuid, p_reason text)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  here timestamp := now() at time zone 'Europe/Dublin';
  b    record;
  t    time;
  ids  uuid[] := '{}';
  n    int := 0;
begin
  if p_player is null and p_coach is null then return 0; end if;
  for b in select bk.id, bk.booking_date, bk.start_time from public.bookings bk
           where bk.status in ('requested', 'confirmed') and bk.booking_date >= here::date
             and (p_player is null or bk.player_id = p_player)
             and (p_coach is null or bk.coach_id = p_coach)
           for update loop
    begin t := to_timestamp(trim(b.start_time), 'HH12:MI am')::time; exception when others then t := null; end;
    continue when b.booking_date = here::date and coalesce(t, time '23:59') <= here::time;
    ids := ids || b.id;
  end loop;
  if coalesce(array_length(ids, 1), 0) = 0 then return 0; end if;
  perform set_config('nosca.quiet', 'on', true);
  update public.bookings set status = 'cancelled', cancel_reason = left(nullif(trim(p_reason), ''), 120)
   where id = any (ids);
  get diagnostics n = row_count;
  perform set_config('nosca.quiet', '', true);
  return n;
end;
$fn$;
revoke all on function public.cancel_ahead(uuid, uuid, text) from public, anon, authenticated;

-- WHAT ENDING DOES, IN ONE TRANSACTION: the lessons ahead between the two are
-- cancelled with the reason "Coaching ended"; their standing arrangements end
-- (a run's past lessons keep their rows, unlinked); open requests between them
-- close; the link goes (the next of the player's coaches becomes the first,
-- trg_coach_unlink); the ended link is kept (former_links: when, and who); and
-- one notice goes to each side — never one per lesson — in the app's one shape:
--   the player leaves      the coach "Cian Murphy left"; a junior leaving
--                          alone, each adult "Saoirse left Niamh Byrne"
--   an adult, for a junior the coach "Saoirse Kelly left"; the junior "Orla
--                          ended coaching with Niamh Byrne"; each other adult
--                          "Orla ended Saoirse's coaching with Niamh Byrne"
--   the coach removes      the player "Niamh Byrne ended your coaching"; each
--                          adult "Niamh Byrne ended Saoirse's coaching"
-- each with "2 lessons ahead cancelled" on the body, or none. Kind 'ended';
-- the notice carries the player and the coach. Returns how many lessons ahead
-- it cancelled. Internal: leave_coach() and end_coaching() call it.
create or replace function public.part_ways(p_player uuid, p_coach uuid, p_by uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  n    int;
  body text;
  a    uuid;
  dt   jsonb := jsonb_build_object('screen', 'ended', 'id', p_player, 'coach', p_coach);
begin
  if p_player is null or p_coach is null then return 0; end if;
  n := public.cancel_ahead(p_player, p_coach, 'Coaching ended');
  delete from public.recurring where coach_id = p_coach and player_id = p_player;
  update public.coach_requests set status = 'cancelled', decided_at = now()
   where player_id = p_player and coach_id = p_coach and status = 'pending';
  delete from public.player_coaches where player_id = p_player and coach_id = p_coach;
  -- a first coach with no row of their own (a project's first run of section 1
  -- writes one for every coach_id; this is the belt to that)
  update public.profiles
     set coach_id = (select pc.coach_id from public.player_coaches pc where pc.player_id = p_player
                     order by pc.created_at, pc.coach_id limit 1)
   where id = p_player and coach_id = p_coach;
  insert into public.former_links (player_id, coach_id, ended_at, ended_by)
  values (p_player, p_coach, now(), p_by)
  on conflict (player_id, coach_id) do update set ended_at = excluded.ended_at, ended_by = excluded.ended_by;

  body := case when n = 0 then null when n = 1 then '1 lesson ahead cancelled' else n || ' lessons ahead cancelled' end;
  if p_by = p_coach then
    perform public.notify(p_player, 'ended', public.name_of(p_coach) || ' ended your coaching', body, dt);
    for a in select public.adults_for(p_player) loop
      perform public.notify(a, 'ended', public.name_of(p_coach) || ' ended ' || public.first_name_of(p_player) || '''s coaching', body, dt);
    end loop;
  else
    perform public.notify(p_coach, 'ended', public.name_of(p_player) || ' left', body, dt);
    if p_by = p_player then
      for a in select public.adults_for(p_player) loop
        perform public.notify(a, 'ended', public.first_name_of(p_player) || ' left ' || public.name_of(p_coach), body, dt);
      end loop;
    else
      perform public.notify(p_player, 'ended', public.first_name_of(p_by) || ' ended coaching with ' || public.name_of(p_coach), body, dt);
      for a in select public.adults_for(p_player) loop
        continue when a = p_by;
        perform public.notify(a, 'ended', public.first_name_of(p_by) || ' ended ' || public.first_name_of(p_player)
          || '''s coaching with ' || public.name_of(p_coach), body, dt);
      end loop;
    end if;
  end if;
  return n;
end;
$fn$;
revoke all on function public.part_ways(uuid, uuid, uuid) from public, anon, authenticated;

-- THE PLAYER LEAVES a coach: the one named, or with none named the first of
-- them (profiles.coach_id, which every older app leaves). For themselves when
-- they manage themselves (anybody who is not a junior, and a junior whose 16
-- step an adult has allowed: manages_self_of), or for a junior they look after
-- (an adult of the family). The player keeps every other coach. Leaving a
-- coach the player does not have changes nothing and says nothing. Answers how
-- many lessons ahead it cancelled.
create or replace function public.leave_coach(p_coach uuid default null, p_player uuid default null)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me       uuid := auth.uid();
  v_player uuid := coalesce(p_player, auth.uid());
  v_coach  uuid;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if v_player = me then
    if not public.manages_self_of(me) then
      raise exception 'A parent ends coaching for a junior.';
    end if;
  elsif v_player not in (select public.my_family_ids()) then
    raise exception 'Only the player or their parent can end that.';
  end if;
  -- the player's row first, as join_coach and respond_to_request take it: an
  -- ending and a coach's yes for the same player queue on it
  perform 1 from public.profiles p where p.id = v_player for no key update;
  v_coach := coalesce(p_coach, (select p.coach_id from public.profiles p where p.id = v_player));
  if v_coach is null or not public.is_coach_of(v_player, v_coach) then return 0; end if;
  return public.part_ways(v_player, v_coach, me);
end;
$fn$;

-- THE COACH REMOVES A PLAYER from their roster. The app asks the coach's
-- password first, because it cancels lessons. Answers how many it cancelled.
create or replace function public.end_coaching(p_player uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if p_player is null or not public.is_coach() then
    raise exception 'Only the player''s coach can do that.';
  end if;
  perform 1 from public.profiles p where p.id = p_player for no key update;
  if not public.is_coach_of(p_player, me) then
    raise exception 'That player isn''t on your roster.';
  end if;
  return public.part_ways(p_player, me, me);
end;
$fn$;

-- THE PEOPLE YOU HAVE PARTED FROM, and who ended it: as a coach, the players
-- who have gone; as a player, the coaches you have left or who ended it; as an
-- adult, the former coaches of the juniors you look after. Each with the name
-- and picture the lessons between you still carry, the sport, when it ended,
-- and whether you (by_me) or the coach (by_coach) ended it. Nobody you are
-- linked to again. The roster's Past players and every name on an old lesson
-- or thread read this.
create or replace function public.past_people()
returns table (id uuid, name text, avatar_path text, sport text, ended_at timestamptz,
               by_me boolean, by_coach boolean, player_id uuid, coach_id uuid)
language sql
stable
security definer
set search_path = ''
as $fn$
  select p.id, p.name, p.avatar_path, p.sport, f.ended_at,
         coalesce(f.ended_by = auth.uid(), false), coalesce(f.ended_by = f.coach_id, false), f.player_id, f.coach_id
  from public.former_links f join public.profiles p on p.id = f.player_id
  where f.coach_id = auth.uid() and not public.is_coach_of(f.player_id, f.coach_id)
  union all
  select c.id, c.name, c.avatar_path, c.sport, f.ended_at,
         coalesce(f.ended_by = auth.uid(), false), coalesce(f.ended_by = f.coach_id, false), f.player_id, f.coach_id
  from public.former_links f join public.profiles c on c.id = f.coach_id
  where (f.player_id = auth.uid() or f.player_id in (select public.my_family_ids()))
    and not public.is_coach_of(f.player_id, f.coach_id);
$fn$;

-- SHARING EARLIER LESSONS WITH A NEW COACH, NEVER MOVING THEM. The player
-- (an adult for a junior; a junior who manages themselves, themselves) shares
-- their own lessons with other coaches — private ones, practices and sent
-- clips; never a group's, whose clips carry other people's children, and
-- never one deleted — with a coach they have now: all of them, or the ones
-- named. The coach is told once ("Cian Murphy shared 24 earlier lessons"); the
-- old coach is neither asked nor told. Answers how many were newly shared.
create or replace function public.share_lessons(p_coach uuid, p_lessons uuid[] default null, p_player uuid default null)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me       uuid := auth.uid();
  v_player uuid := coalesce(p_player, auth.uid());
  n        int;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if v_player = me then
    if not public.manages_self_of(me) then
      raise exception 'A parent shares a junior''s lessons.';
    end if;
  elsif v_player not in (select public.my_family_ids()) then
    raise exception 'Only the player or their parent can share those lessons.';
  end if;
  if p_coach is null or not public.is_coach_of(v_player, p_coach) then
    raise exception 'Lessons are shared with a coach the player has now.';
  end if;
  insert into public.lesson_shares (lesson_id, coach_id, shared_by)
  select l.id, p_coach, me from public.lessons l
   where l.player_id = v_player and l.coach_id <> p_coach and l.deleted_at is null
     and l.kind in ('private', 'practice')
     and (l.import_id is null
          or not exists (select 1 from public.lesson_imports b where b.id = l.import_id and b.status = 'adding'))
     and (p_lessons is null or l.id = any (p_lessons))
  on conflict (lesson_id, coach_id) do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    perform public.notify(p_coach, 'lesson',
      case when me = v_player
           then public.name_of(v_player) || ' shared ' || n || case when n = 1 then ' earlier lesson' else ' earlier lessons' end
           else public.first_name_of(me) || ' shared ' || n || ' of ' || public.first_name_of(v_player) || '''s earlier lessons' end,
      null, jsonb_build_object('screen', 'player', 'id', v_player));
  end if;
  return n;
end;
$fn$;

-- STOP SHARING, at any time: the lessons named, or every one shared with that
-- coach. Nobody is told. The same people may stop it as may share, whether or
-- not that coach is still theirs. Answers how many stopped.
create or replace function public.unshare_lessons(p_coach uuid, p_lessons uuid[] default null, p_player uuid default null)
returns int
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me       uuid := auth.uid();
  v_player uuid := coalesce(p_player, auth.uid());
  n        int;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if v_player = me then
    if not public.manages_self_of(me) then
      raise exception 'A parent shares a junior''s lessons.';
    end if;
  elsif v_player not in (select public.my_family_ids()) then
    raise exception 'Only the player or their parent can share those lessons.';
  end if;
  delete from public.lesson_shares s
   using public.lessons l
   where s.lesson_id = l.id and l.player_id = v_player and s.coach_id = p_coach
     and (p_lessons is null or s.lesson_id = any (p_lessons));
  get diagnostics n = row_count;
  return n;
end;
$fn$;

-- Start a family. Returns {id, code, name}.
create or replace function public.create_family(p_name text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me     uuid := auth.uid();
  fid    uuid;
  v_code text;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if public.my_family_id() is not null then
    raise exception 'You''re in a family already. Leave it first to start another.';
  end if;
  v_code := public.new_code();
  insert into public.families (code, name, created_by) values (v_code, v_name, me) returning id into fid;
  update public.profiles set family_id = fid where id = me;
  return jsonb_build_object('id', fid, 'code', v_code, 'name', v_name);
end;
$fn$;

-- Join a family by its code. Returns {id, code, name, members}, the family
-- joined (name as the app says it).
--
-- THE FAMILY'S DOOR (11 December). An adult entering the code of a family
-- with a junior in it is not let in: they ASK, and an adult in the family
-- answers (answer_family_request). Returns {pending: true, id, family_id,
-- name, members} — the ask, which reads nothing of the family. A junior
-- joins at once (they are the one it looks after), and so does anybody
-- joining a family with no junior. A person has one ask waiting: asking a
-- family again is the same ask, and asking another closes the first.
--
-- WRONG CODES ARE COUNTED (code_wait, code_missed, section 6): a code that
-- matches nothing returns {state: 'miss'} rather than raising, because a
-- raise would undo its own count; past the count it raises "Too many tries".
create or replace function public.join_family(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me     uuid := auth.uid();
  v_code text := public.code_of(p_code);
  f      record;
  n      int;
  v_mine uuid;
  v_req  uuid;
  v_name text;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if v_code = '' then
    raise exception 'Enter the family code.';
  end if;
  if public.code_wait('family') then
    raise exception 'Too many tries. Wait a few minutes.';
  end if;
  select * into f from public.families fam where fam.code = v_code limit 1;
  if not found then
    perform public.code_missed('family');
    return jsonb_build_object('state', 'miss');
  end if;
  -- the row is held, so an adult answering this person's ask at this moment
  -- goes first or after, never both (answer_family_request takes it too)
  select p.family_id into v_mine from public.profiles p where p.id = me for no key update;
  if v_mine = f.id then
    raise exception 'You''re in this family already.';
  end if;
  if v_mine is not null then
    raise exception 'You''re in a family already. Leave it first to join another.';
  end if;
  v_name := public.family_name_of(f.id);
  select count(*) into n from public.profiles where family_id = f.id;
  if public.family_has_junior(f.id) and not public.is_junior() then
    select r.id into v_req from public.family_requests r
    where r.person_id = me and r.family_id = f.id and r.status = 'pending';
    if v_req is null then
      update public.family_requests set status = 'cancelled', decided_at = now()
      where person_id = me and status = 'pending';
      insert into public.family_requests (family_id, person_id, family_name)
      values (f.id, me, v_name) returning id into v_req;
    end if;
    return jsonb_build_object('pending', true, 'id', v_req, 'family_id', f.id,
                              'name', coalesce(v_name, 'A family'), 'members', n);
  end if;
  update public.profiles set family_id = f.id where id = me;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'Couldn''t join that family. Please try again.';
  end if;
  select count(*) into n from public.profiles where family_id = f.id;
  return jsonb_build_object('id', f.id, 'code', f.code, 'name', coalesce(v_name, 'A family'), 'members', n);
end;
$fn$;

-- An adult of the family answers an ask (or, in a family with a junior and
-- no adult left, somebody in it: family_answerers). Yes puts the person in
-- the family — refused if they have joined another meanwhile — and they are
-- told, and so is everybody else in it (section 10); no closes the ask, and
-- they are told it was not accepted. Returns {status, members}.
create or replace function public.answer_family_request(p_id uuid, p_yes boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me     uuid := auth.uid();
  r      record;
  v_mine uuid;
  n      int;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  select q.family_id, q.person_id, q.status into r from public.family_requests q where q.id = p_id;
  if not found or r.status <> 'pending' then
    raise exception 'That request isn''t waiting any more.';
  end if;
  if not public.may_answer_family(r.family_id) then
    raise exception 'An adult in the family answers that.';
  end if;
  -- the asker's row first, then the ask: their own join, or a second adult
  -- answering at the same moment, queues behind this one
  select p.family_id into v_mine from public.profiles p where p.id = r.person_id for no key update;
  perform 1 from public.family_requests q where q.id = p_id and q.status = 'pending' for update;
  if not found then
    raise exception 'That request isn''t waiting any more.';
  end if;
  if coalesce(p_yes, false) then
    if v_mine is not null then
      raise exception '% is in another family now.', public.first_name_of(r.person_id);
    end if;
    update public.family_requests set status = 'accepted', decided_at = now(), decided_by = me where id = p_id;
    -- the family's own trigger says who let them in (trg_family_notify)
    perform set_config('nosca.family_door', 'accepted', true);
    update public.profiles set family_id = r.family_id where id = r.person_id;
    perform set_config('nosca.family_door', '', true);
  else
    update public.family_requests set status = 'declined', decided_at = now(), decided_by = me where id = p_id;
  end if;
  select count(*) into n from public.profiles where family_id = r.family_id;
  return jsonb_build_object('status', case when coalesce(p_yes, false) then 'accepted' else 'declined' end, 'members', n);
end;
$fn$;

-- The asker takes their ask back. Nothing is said to anybody: the family's
-- "asked to join" lines go with it (section 10).
create or replace function public.cancel_family_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  update public.family_requests set status = 'cancelled', decided_at = now(), decided_by = auth.uid()
  where id = p_id and person_id = auth.uid() and status = 'pending';
end;
$fn$;

-- A new family code, from any adult in the family. The old one stops working
-- at once — an ask already made with it still waits for an answer — and the
-- other adults are told (section 10). Returns the code.
create or replace function public.new_family_code()
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me     uuid := auth.uid();
  fid    uuid := public.my_family_id();
  v_code text;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if fid is null then
    raise exception 'You''re not in a family.';
  end if;
  if not public.is_family_adult(me) then
    raise exception 'An adult in the family makes a new code.';
  end if;
  v_code := public.new_code();
  update public.families set code = v_code where id = fid;
  return v_code;
end;
$fn$;

-- An adult takes another adult out of the family. Never a junior (a junior
-- leaves with the adults' account, or at 18), never themselves (that is
-- Leave). The person removed and everybody else are told (section 10).
create or replace function public.remove_family_member(p_person uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me     uuid := auth.uid();
  fid    uuid := public.my_family_id();
  v_fam  uuid;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if fid is null then
    raise exception 'You''re not in a family.';
  end if;
  if not public.is_family_adult(me) then
    raise exception 'An adult in the family does that.';
  end if;
  if p_person is null or p_person = me then
    raise exception 'To go yourself, leave the family.';
  end if;
  select p.family_id into v_fam from public.profiles p where p.id = p_person for no key update;
  if v_fam is distinct from fid then
    raise exception 'That person isn''t in the family.';
  end if;
  if not public.is_family_adult(p_person) then
    raise exception 'A junior can''t be removed from the family.';
  end if;
  perform set_config('nosca.family_door', 'removed', true);
  update public.profiles set family_id = null where id = p_person;
  perform set_config('nosca.family_door', '', true);
end;
$fn$;

-- Any adult in the family may name it.
create or replace function public.rename_family(p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if public.my_family_id() is null then
    raise exception 'You''re not in a family.';
  end if;
  if public.is_junior() then
    raise exception 'An adult in the family names it.';
  end if;
  update public.families set name = nullif(btrim(coalesce(p_name, '')), '') where id = public.my_family_id();
end;
$fn$;

-- Leave; an empty family is removed with you.
--
-- NOBODY IS LEFT WITH NOBODY LOOKING AFTER THEM (11 December, the family's
-- door). The last adult of a family with a junior in it cannot leave — the
-- junior would have nobody looking after the account — and a junior cannot
-- leave a family that has an adult in it. Both are refused in words the app
-- shows as they are. Only for somebody leaving from the app: an account's
-- deletion is never refused (delete_my_account leaves the family itself).
create or replace function public.leave_family()
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me    uuid := auth.uid();
  fid   uuid := public.my_family_id();
  kids  text[];
  names text;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if fid is not null then
    if public.is_junior() and public.family_has_adult(fid) then
      raise exception 'A parent takes you out of the family.';
    end if;
    if public.is_family_adult(me)
       and not exists (select 1 from public.profiles p where p.family_id = fid and p.id <> me and public.is_family_adult(p.id)) then
      select array_agg(split_part(p.name, ' ', 1) order by p.name, p.id) into kids
      from public.profiles p where p.family_id = fid and p.id <> me and public.is_junior_of(p.id);
      if coalesce(array_length(kids, 1), 0) > 0 then
        names := case when array_length(kids, 1) = 1 then kids[1]
                      else array_to_string(kids[1:array_length(kids, 1) - 1], ', ') || ' and ' || kids[array_length(kids, 1)] end;
        raise exception '% would have nobody looking after %. Add another adult first.', names,
          case when array_length(kids, 1) = 1 then 'the account' else 'their accounts' end;
      end if;
    end if;
  end if;
  update public.profiles set family_id = null where id = me;
  if fid is not null and not exists (select 1 from public.profiles where family_id = fid) then
    delete from public.families where id = fid;
  end if;
end;
$fn$;

do $grants$
declare
  fn text;
begin
  foreach fn in array array[
    'join_coach(text)', 'respond_to_request(uuid, boolean)', 'cancel_request(uuid)', 'leave_coach(uuid, uuid)',
    'end_coaching(uuid)', 'past_people()', 'share_lessons(uuid, uuid[], uuid)', 'unshare_lessons(uuid, uuid[], uuid)',
    'create_family(text)', 'join_family(text)', 'rename_family(text)', 'leave_family()',
    'answer_family_request(uuid, boolean)', 'cancel_family_request(uuid)', 'new_family_code()', 'remove_family_member(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end
$grants$;



-- ============================================================
-- 9 · DELETING YOUR OWN ACCOUNT, AND A COPY OF IT
--
-- A signed-in person has no rights over auth.users. delete_my_account()
-- runs as its owner and only ever deletes auth.uid() — there is no
-- argument to point it at anyone else. (The admin panel deletes an account
-- whose owner asked it to, through the same delete_account_of() below:
-- admin_delete_account, section 13b, for the admin account alone.)
-- Removing the auth.users row cascades through profiles and every table
-- that hangs off it; the foreign keys in section 2 are what make that safe.
--
-- WHAT ONE ACCOUNT'S DELETION DOES TO EVERYBODY ELSE (11 December, the
-- design's part 3). One transaction, in this order:
--   1. as a player: the lessons ahead are cancelled, quietly, and each
--      coach is told once ("Cian Murphy left Nosca" · "2 lessons ahead
--      cancelled"); a junior's adults are told the account was deleted;
--      an ask left open takes its notice with it. Their lessons go;
--   2. as a coach: the lessons ahead are cancelled, quietly, a group's
--      too, and each player and a junior's adults are told once ("Niamh
--      Byrne left Nosca" · "Your lessons stay with you · …"). A lesson
--      with a player, or with people marked at it, stays with its notes
--      and its files under "Former coach" (coach_id goes null, section
--      2); a lesson with neither goes, and so does an import still
--      filling. The threads, notes on players, drill library, groups,
--      drills, tips, standing lessons and registers go with the account;
--   3. erasure: the person comes off every coach's private notes and
--      groups, and a used access code forgets whom it was for;
--   4. the family: the last adult of a family with a junior may still go
--      — erasure is not refused — and the junior and the junior's coaches
--      are told. The person leaves the family here, never through
--      leave_family(), whose guards would refuse a last adult;
--   5. the account, and every row that was only theirs. A clip a parent
--      sent for a child, and the parent's lines in the child's thread,
--      stay the child's (sent_by and sender_id go null).
-- Files are not touched here. The hourly sweep (netlify/functions/
-- import-sweep.mjs) removes every file no row names once it is two days
-- old. The app used to delete the account's files first, and a lost
-- connection between the two left a coach's account standing with every
-- player's clips gone.
-- ============================================================

-- A person taken out of a coach's group (preferences.groups keeps each
-- member's id in memberIds and their name in members, side by side): the
-- id, and the name at the same place — or where they are not side by
-- side, the name the first time it is there. A group saved before ids
-- were kept holds names alone, and loses the name only where p_by_name
-- says the group is one of the person's own coach's (two people can share
-- a name). Anything else comes back as it was. Internal.
create or replace function public.group_without(p_group jsonb, p_id uuid, p_name text, p_by_name boolean default false)
returns jsonb language plpgsql immutable set search_path = '' as $fn$
declare
  ids   jsonb;
  names jsonb;
  at    int;
  g     jsonb := p_group;
begin
  if p_group is null or jsonb_typeof(p_group) <> 'object' or p_id is null then return p_group; end if;
  ids   := case when jsonb_typeof(p_group -> 'memberIds') = 'array' then p_group -> 'memberIds' else '[]'::jsonb end;
  names := case when jsonb_typeof(p_group -> 'members')   = 'array' then p_group -> 'members'   else null end;
  select (x.o - 1)::int into at from jsonb_array_elements(ids) with ordinality as x(v, o)
   where x.v #>> '{}' = p_id::text order by x.o limit 1;
  if at is not null then
    g := jsonb_set(g, '{memberIds}', ids - at);
    if names is not null and jsonb_array_length(names) = jsonb_array_length(ids) and names ->> at is not distinct from p_name then
      return jsonb_set(g, '{members}', names - at);
    end if;
  elsif jsonb_array_length(ids) > 0 or not coalesce(p_by_name, false) then
    return g;
  end if;
  if names is null or p_name is null then return g; end if;
  at := null;
  select (x.o - 1)::int into at from jsonb_array_elements(names) with ordinality as x(v, o)
   where x.v #>> '{}' = p_name order by x.o limit 1;
  if at is not null then g := jsonb_set(g, '{members}', names - at); end if;
  return g;
end $fn$;
revoke all on function public.group_without(jsonb, uuid, text, boolean) from public, anon, authenticated;

-- ONE DELETION, TWO DOORS (12 December). What this section's head says
-- one deletion does is delete_account_of(): the person's own Delete
-- account calls it for
-- themselves (delete_my_account, below), and the admin panel calls it for
-- somebody who asked for their account to go (admin_delete_account,
-- section 13b). Done on the person's behalf, it runs as if they were the
-- one signed in — every trigger that asks who is acting (auth.uid())
-- sees them — so the two doors do exactly the same thing to everybody
-- else, and the admin is only the hand that pressed it. Internal.
create or replace function public.delete_account_of(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me      uuid := p_user;
  v_name  text;
  v_first text;
  fid     uuid;
  x       uuid;
  a       uuid;
  n       int;
  counts  jsonb := '{}'::jsonb;
  grp_ids uuid[];
  g       record;
  ahead   text;
  -- who is signed in, put back at the end when the deletion was done for somebody else
  was_claims text := current_setting('request.jwt.claims', true);
  was_sub    text := current_setting('request.jwt.claim.sub', true);
  acting     boolean := auth.uid() is distinct from p_user;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  if acting then
    perform set_config('request.jwt.claim.sub', me::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', me, 'role', 'authenticated')::text, true);
  end if;
  v_name := public.name_of(me);
  v_first := public.first_name_of(me);
  select p.family_id into fid from public.profiles p where p.id = me;

  -- 1 · AS A PLAYER. The asks left open go, and the coach's notice of
  -- each with them: "asked for a lesson" and "asked to join" would open on
  -- nothing (the triggers do the same when an ask is taken back).
  delete from public.notifications nt using public.bookings b
   where b.player_id = me and b.status = 'requested'
     and nt.user_id = b.coach_id and nt.kind = 'booking' and nt.data ->> 'id' = b.id::text;
  delete from public.notifications nt using public.coach_requests r
   where r.player_id = me and r.status = 'pending'
     and nt.user_id = r.coach_id and nt.kind = 'request' and nt.data ->> 'id' = r.id::text;
  -- the lessons ahead with each coach, cancelled quietly, and each coach
  -- told once — every coach they have, and any other with a lesson ahead
  for x in select pc.coach_id from public.player_coaches pc where pc.player_id = me
           union select p.coach_id from public.profiles p where p.id = me and p.coach_id is not null
           union select b.coach_id from public.bookings b where b.player_id = me and b.status in ('requested', 'confirmed') loop
    continue when x = me;
    n := public.cancel_ahead(me, x, 'Left Nosca');
    if n > 0 or public.is_coach_of(me, x) then
      perform public.notify(x, 'gone', v_name || ' left Nosca',
        case when n > 0 then n || case when n = 1 then ' lesson' else ' lessons' end || ' ahead cancelled' end,
        jsonb_build_object('screen', 'roster'));
    end if;
  end loop;
  perform public.cancel_ahead(me, null, 'Left Nosca');
  -- a junior's adults: the account they looked after has gone
  for a in select public.adults_for(me) loop
    perform public.notify(a, 'gone', v_first || '''s account was deleted', null, jsonb_build_object('screen', 'family'));
  end loop;

  -- 2 · AS A COACH. The private lessons ahead, player by player…
  for x in select pc.player_id from public.player_coaches pc where pc.coach_id = me
           union select p.id from public.profiles p where p.coach_id = me
           union select b.player_id from public.bookings b
                  where b.coach_id = me and b.player_id is not null and b.status in ('requested', 'confirmed') loop
    continue when x = me;
    n := public.cancel_ahead(x, me, 'Left Nosca');
    if n > 0 or public.is_coach_of(x, me) then counts := counts || jsonb_build_object(x::text, n); end if;
  end loop;
  -- …then the groups' lessons ahead, each counted for the members it
  -- would have had (group_members reads the coach's groups, still here)
  select coalesce(array_agg(b.id), '{}') into grp_ids from public.bookings b
   where b.coach_id = me and b.player_id is null and b.status in ('requested', 'confirmed');
  perform public.cancel_ahead(null, me, 'Left Nosca');
  for g in select b.group_name, count(*)::int as k from public.bookings b
            where b.id = any (grp_ids) and b.status = 'cancelled' and b.cancel_reason = 'Left Nosca'
            group by b.group_name loop
    for x in select public.group_members(me, g.group_name) loop
      counts := counts || jsonb_build_object(x::text, coalesce((counts ->> x::text)::int, 0) + g.k);
    end loop;
  end loop;
  -- …and each player told once, a junior's adults too: the lessons stay
  for x, n in select e.key::uuid, e.value::int from jsonb_each_text(counts) e loop
    ahead := case when n > 0 then n || case when n = 1 then ' lesson' else ' lessons' end || ' ahead cancelled' end;
    perform public.notify(x, 'gone', v_name || ' left Nosca', concat_ws(' · ', 'Your lessons stay with you', ahead),
      jsonb_build_object('screen', 'home'));
    for a in select public.adults_for(x) loop
      perform public.notify(a, 'gone', v_name || ' left Nosca', concat_ws(' · ', public.first_name_of(x) || ' keeps every lesson', ahead),
        jsonb_build_object('screen', 'family', 'id', x));
    end loop;
  end loop;
  -- a lesson with a player, or with people marked at it, is theirs too and
  -- stays, under "Former coach"; one with neither was nobody's but the
  -- coach's, and goes (its files' rows with it; the sweep takes the files)
  delete from public.lessons l
   where l.coach_id = me and l.player_id is null
     and not exists (select 1 from public.lesson_attendees la where la.lesson_id = l.id);
  -- an import still filling was never anybody else's to read: it goes with
  -- its coach or its importer, held lessons and file rows and all
  for x in select b.id from public.lesson_imports b where b.status = 'adding' and (b.coach_id = me or b.imported_by = me) loop
    delete from public.lessons where import_id = x;
    delete from public.lesson_media where import_id = x;
    delete from public.lesson_imports where id = x;
  end loop;
  -- an ask to delete has nobody behind it now: withdrawn, and its notices
  -- with it (trg_lessons_delete_notify)
  update public.lessons set delete_asked_at = null where coach_id = me and delete_asked_at is not null;

  -- 3 · ERASURE. No name left behind where Nosca can find it: off every
  -- coach's private notes…
  update public.preferences pr set player_notes = pr.player_notes - me::text
   where jsonb_typeof(pr.player_notes) = 'object' and pr.player_notes ? me::text;
  -- …and every coach's groups: by the id wherever it is kept, and by the
  -- name in a group of their own coach's saved before ids were
  update public.preferences pr
     set groups = (select coalesce(jsonb_agg(public.group_without(e.g, me, v_name, public.is_coach_of(me, pr.id)) order by e.o), '[]'::jsonb)
                     from jsonb_array_elements(pr.groups) with ordinality as e(g, o))
   where jsonb_typeof(pr.groups) = 'array'
     and exists (select 1 from jsonb_array_elements(pr.groups) as e(g)
                  where (jsonb_typeof(e.g -> 'memberIds') = 'array' and (e.g -> 'memberIds') ? me::text)
                     or (public.is_coach_of(me, pr.id) and jsonb_typeof(e.g -> 'members') = 'array' and (e.g -> 'members') ? v_name));
  -- a used access code stays spent, and forgets whom it was for (used_by
  -- goes with the account)
  update public.access_codes set label = null where used_by = me;
  -- the admin's log keeps what was done and why, and forgets whose account
  -- it was (section 13b)
  update public.admin_audit set target_label = null where target = me;
  -- a line written in a child's thread reads "Parent" once its writer has
  -- gone: the first name kept beside it goes too, where a project keeps one
  -- (messages.sender_name)
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'messages' and column_name = 'sender_name') then
    execute 'update public.messages set sender_name = null where sender_id = $1' using me;
  end if;

  -- 4 · THE FAMILY. The last adult of a family with a junior may still go;
  -- each junior they were the one adult of is told, and so are that
  -- junior's coaches. Out of the family here; a family left empty goes.
  if fid is not null then
    for x in select o.id from public.profiles o where o.family_id = fid and o.id <> me and public.is_junior_of(o.id) loop
      if me in (select public.adults_for(x)) and not exists (select 1 from public.adults_for(x) as y where y <> me) then
        perform public.notify(x, 'gone', v_name || ' left Nosca', 'Your family has no adult in it now',
          jsonb_build_object('screen', 'family'));
        for a in select pc.coach_id from public.player_coaches pc where pc.player_id = x
                 union select p.coach_id from public.profiles p where p.id = x and p.coach_id is not null loop
          continue when a = me;
          perform public.notify(a, 'gone', public.name_of(x) || '''s parent left Nosca',
            'No adult looks after ' || public.first_name_of(x) || '''s account now', jsonb_build_object('screen', 'player', 'id', x));
        end loop;
      end if;
    end loop;
    update public.profiles set family_id = null where id = me;
    delete from public.families f where f.id = fid and not exists (select 1 from public.profiles o where o.family_id = fid);
  end if;

  -- 5 · THE ACCOUNT. People linked to it keep their own, minus the link
  -- (the foreign keys would do this anyway; saying it here keeps the
  -- intent where it can be read).
  update public.profiles set coach_id = null where coach_id = me;
  -- A coach's own competitions have nobody left to belong to.
  delete from public.competitions where coach_id = me and player_id is null;

  -- Some projects record who uploaded each file with a key to
  -- auth.users; a file left behind would then hold the account open.
  -- Clearing the owner releases it. Guarded, because the column and
  -- the right to touch it vary between projects.
  begin
    update storage.objects set owner = null where owner = me;
  exception when others then
    null;
  end;

  delete from auth.users where id = me;

  if acting then
    perform set_config('request.jwt.claim.sub', coalesce(was_sub, ''), true);
    perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  end if;
end;
$fn$;
revoke all on function public.delete_account_of(uuid) from public, anon, authenticated;

-- Your own account, from Settings › Account › Delete account: only ever
-- auth.uid(), with no argument to point it at anyone else.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  perform public.delete_account_of(auth.uid());
end;
$fn$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- a copy of everything Nosca holds about you ----------
-- DOWNLOAD MY DATA (11 December; GDPR Articles 15 and 20). One jsonb of
-- everything about the person asking: their profile, family and coaches
-- (a coach's players); the lessons they taught, took, sent or were marked
-- at, each with its files; their bookings and the group lessons they are
-- in, and any they said Not going to; the threads they are the coach or
-- the player of, and every line they wrote in another; their drills,
-- tips, competitions, standing lessons, reviews, registers, requests,
-- imports, notifications, preferences and devices; and every file by its
-- path. Security invoker: it runs as the person, so the policies of
-- section 12 decide every row and it can hand out nothing they would not.
-- A child's record is the child's: a parent's copy holds what the parent
-- wrote and sent for the child, never the child's lessons. Settings ›
-- Download my data saves it as a file (the app adds the address the
-- person signs in with, which only the sign-in knows).
create or replace function public.export_my_data()
returns jsonb language sql stable security invoker set search_path = '' as $fn$
  with me as (select auth.uid() as id),
  ls as (
    select l.* from public.lessons l, me
     where l.coach_id = me.id or l.player_id = me.id or l.sent_by = me.id
        or exists (select 1 from public.lesson_attendees la where la.lesson_id = l.id and la.player_id = me.id)
  ),
  fs as (select m.* from public.lesson_media m where m.lesson_id in (select id from ls))
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p, me where p.id = me.id),
    'family', (select jsonb_build_object('name', f.name, 'code', f.code, 'created_at', f.created_at,
                 'members', (select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'under_18', public.is_junior_of(o.id)) order by o.name), '[]'::jsonb)
                               from public.profiles o where o.family_id = f.id))
               from public.families f join public.profiles p on p.family_id = f.id, me where p.id = me.id),
    'coaches', (select coalesce(jsonb_agg(to_jsonb(pc) || jsonb_build_object('coach', c.name) order by pc.created_at), '[]'::jsonb)
                  from public.player_coaches pc join me on pc.player_id = me.id left join public.profiles c on c.id = pc.coach_id),
    'players', (select coalesce(jsonb_agg(to_jsonb(pc) || jsonb_build_object('player', pl.name) order by pc.created_at), '[]'::jsonb)
                  from public.player_coaches pc join me on pc.coach_id = me.id left join public.profiles pl on pl.id = pc.player_id),
    'lessons', (select coalesce(jsonb_agg(to_jsonb(l) || jsonb_build_object(
                    'coach', c.name, 'player', coalesce(l.group_name, pl.name),
                    'files', (select coalesce(jsonb_agg(to_jsonb(f) order by f.created_at), '[]'::jsonb) from fs f where f.lesson_id = l.id))
                  order by l.lesson_date, l.created_at), '[]'::jsonb)
                  from ls l left join public.profiles c on c.id = l.coach_id left join public.profiles pl on pl.id = l.player_id),
    'bookings', (select coalesce(jsonb_agg(to_jsonb(b) || jsonb_build_object('coach', c.name, 'player', coalesce(b.group_name, pl.name)) order by b.booking_date, b.start_time), '[]'::jsonb)
                   from public.bookings b join me on b.coach_id = me.id or b.player_id = me.id
                          or b.id in (select gb.booking_id from public.my_group_bookings() gb where gb.player_id = me.id)
                   left join public.profiles c on c.id = b.coach_id left join public.profiles pl on pl.id = b.player_id),
    'not_going', (select coalesce(jsonb_agg(to_jsonb(ga) order by ga.created_at), '[]'::jsonb)
                    from public.group_absences ga join me on ga.player_id = me.id or ga.set_by = me.id),
    'messages', (select coalesce(jsonb_agg(to_jsonb(ms) || jsonb_build_object('coach', c.name, 'player', pl.name, 'from', s.name) order by ms.created_at), '[]'::jsonb)
                   from public.messages ms join me on ms.coach_id = me.id or ms.player_id = me.id or ms.sender_id = me.id
                   left join public.profiles c on c.id = ms.coach_id left join public.profiles pl on pl.id = ms.player_id
                   left join public.profiles s on s.id = ms.sender_id),
    'drills', (select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at), '[]'::jsonb)
                 from public.drills d join me on d.coach_id = me.id or d.player_id = me.id),
    'tips', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb)
               from public.tips t join me on t.coach_id = me.id or t.player_id = me.id),
    'competitions', (select coalesce(jsonb_agg(to_jsonb(cp) order by cp.event_date), '[]'::jsonb)
                       from public.competitions cp join me on cp.coach_id = me.id or cp.player_id = me.id),
    'standing_lessons', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]'::jsonb)
                           from public.recurring r join me on r.coach_id = me.id or r.player_id = me.id),
    'reviews', (select coalesce(jsonb_agg(to_jsonb(rv) order by rv.created_at), '[]'::jsonb)
                  from public.reviews rv join me on rv.coach_id = me.id or rv.player_id = me.id),
    'registers', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('marks',
                     (select coalesce(jsonb_agg(jsonb_build_object('player', pl.name, 'state', mk.state)), '[]'::jsonb)
                        from public.attendance_marks mk left join public.profiles pl on pl.id = mk.player_id where mk.session_id = s.id))
                   order by s.session_date), '[]'::jsonb)
                    from public.attendance_sessions s join me on s.coach_id = me.id),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_object('register', s.label, 'day', s.session_date, 'state', mk.state) order by s.session_date), '[]'::jsonb)
                     from public.attendance_marks mk join me on mk.player_id = me.id
                     join public.attendance_sessions s on s.id = mk.session_id),
    'requests', (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('coach', c.name, 'player', pl.name) order by r.created_at), '[]'::jsonb)
                   from public.coach_requests r join me on r.coach_id = me.id or r.player_id = me.id
                   left join public.profiles c on c.id = r.coach_id left join public.profiles pl on pl.id = r.player_id),
    'imports', (select coalesce(jsonb_agg(to_jsonb(b) order by b.created_at), '[]'::jsonb)
                  from public.lesson_imports b join me on b.coach_id = me.id or b.player_id = me.id or b.imported_by = me.id),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(nt) order by nt.created_at), '[]'::jsonb)
                        from public.notifications nt join me on nt.user_id = me.id),
    'preferences', (select to_jsonb(pr) from public.preferences pr, me where pr.id = me.id),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'browser', ps.ua, 'created_at', ps.created_at) order by ps.created_at), '[]'::jsonb)
                  from public.push_subscriptions ps join me on ps.user_id = me.id),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('bucket', x.bucket, 'path', x.path) order by x.bucket, x.path), '[]'::jsonb)
                from (select 'media' as bucket, f.storage_path as path from fs f
                      union select 'avatars', p.avatar_path from public.profiles p, me where p.id = me.id and p.avatar_path is not null) x)
  );
$fn$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;


-- ============================================================
-- 10 · TELLING PEOPLE
--
-- Every notification is written here, by a trigger, in the same
-- transaction as the thing it is about — a lesson logged, a request
-- made or answered, a booking asked for, confirmed or called off, a
-- message, a drill, a tip. The app never inserts one. Each trigger
-- runs as the owner so it can write the row whoever caused it, and
-- each is wrapped so that a notification failing can never fail the
-- thing it describes.
-- ============================================================

-- ONE SHAPE FOR ALL OF THEM. A notification is read on a lock screen,
-- in a list of twenty, at arm's length: the title carries the fact and
-- nothing else, the body carries the detail that did not fit, and there
-- is no body at all when there is no detail. No instructions ("Tap to
-- accept"), no sentences of encouragement, no full stops. It read like
-- a paragraph before, which is unreadable at that size and pushes the
-- part that matters out of view.
--
-- One row for one person. Internal: nothing but the triggers call it.
create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_data jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, data)
  values (p_user, p_kind, p_title, p_body, coalesce(p_data, '{}'::jsonb));
exception when others then
  null;
end;
$fn$;
revoke all on function public.notify(uuid, text, text, text, jsonb) from public, anon, authenticated;

-- The adults who look after a junior — told the same things the junior
-- is. An adult player's own family is not told about their lessons. The
-- adults are section 7's adult_by(): never a graduate still marked junior.
create or replace function public.adults_for(p_player uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $fn$
  select a.id
  from public.profiles j
  join public.profiles a on a.family_id = j.family_id and a.id <> j.id
  where j.id = p_player and j.family_id is not null
    and public.junior_by(j.role, j.account_type, j.date_of_birth)
    and public.adult_by(a.role, a.account_type, a.date_of_birth);
$fn$;
revoke all on function public.adults_for(uuid) from public, anon, authenticated;

create or replace function public.name_of(p_id uuid)
returns text language sql stable security definer set search_path = ''
as $fn$ select coalesce((select p.name from public.profiles p where p.id = p_id), 'Someone'); $fn$;
revoke all on function public.name_of(uuid) from public, anon, authenticated;

create or replace function public.first_name_of(p_id uuid)
returns text language sql stable security definer set search_path = ''
as $fn$ select split_part(public.name_of(p_id), ' ', 1); $fn$;
revoke all on function public.first_name_of(uuid) from public, anon, authenticated;

create or replace function public.nice_date(p_date date)
returns text language sql immutable set search_path = ''
as $fn$ select trim(to_char(p_date, 'Dy FMDD Mon')); $fn$;   -- Tue 8 Sep, never Tue 08 Sep

-- ---------- a lesson is logged ----------
create or replace function public.trg_lessons_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare a uuid;
begin
  /* an imported lesson tells nobody as it lands: the import is told
     once, when it is done (trg_lesson_imports_notify, section 10c) */
  if new.import_id is not null then return new; end if;
  /* a clip the player sent: the coach is told, nobody else — the
     player knows what they sent */
  if new.sent_by is not null then
    if new.coach_id is not null and new.player_id is not null then
      if new.kind = 'practice' then
        -- a practice the player logged: the coach is told once, by first name
        perform public.notify(new.coach_id, 'practice', public.first_name_of(new.player_id) || ' practised',
          new.focus, jsonb_build_object('screen', 'lesson', 'id', new.id));
      else
        perform public.notify(new.coach_id, 'clip', public.first_name_of(new.player_id) || ' sent a clip',
          new.focus, jsonb_build_object('screen', 'lesson', 'id', new.id));
      end if;
    end if;
    return new;
  end if;
  if new.player_id is not null then
    perform public.notify(new.player_id, 'lesson', 'Lesson logged',
      new.focus || ' · ' || public.name_of(new.coach_id), jsonb_build_object('screen', 'lesson', 'id', new.id));
    for a in select public.adults_for(new.player_id) loop
      perform public.notify(a, 'lesson', public.first_name_of(new.player_id) || '''s lesson logged',
        new.focus || ' · ' || public.name_of(new.coach_id), jsonb_build_object('screen', 'family', 'id', new.id));
    end loop;
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists lessons_notify on public.lessons;
create trigger lessons_notify after insert on public.lessons
  for each row execute function public.trg_lessons_notify();

-- ---------- the coach asks for a rating after the fact ----------
-- The burst's "Ask for a rating" flips rating_requested on a lesson
-- already logged. The player — each attendee, for a group — is told,
-- and the tap lands on the lesson, where the ask sits. Asked at logging
-- time it rides on "Lesson logged" and the arrival opens the sheet.
create or replace function public.trg_lessons_rating_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare p uuid;
begin
  if new.rating_requested and not coalesce(old.rating_requested, false) then
    for p in (select new.player_id where new.player_id is not null
              union select la.player_id from public.lesson_attendees la where la.lesson_id = new.id) loop
      perform public.notify(p, 'rating', public.first_name_of(new.coach_id) || ' asked for a rating', new.focus,
        jsonb_build_object('screen', 'lesson', 'id', new.id));
    end loop;
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists lessons_rating_notify on public.lessons;
create trigger lessons_rating_notify after update of rating_requested on public.lessons
  for each row execute function public.trg_lessons_rating_notify();

-- lesson_delete(): the player's own delete, or an adult's for a junior
-- they look after — the lesson leaves both apps, or comes back (p_on
-- false, Recently deleted's Restore). It also answers the coach's ask with
-- a yes. A group lesson has no one player and is never deleted for all.
-- Asked with no lesson it answers null and raises nothing: the hook's probe.
create or replace function public.lesson_delete(p_lesson uuid, p_on boolean default true)
returns boolean language plpgsql security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); l public.lessons%rowtype;
begin
  if p_lesson is null then return null; end if;
  select * into l from public.lessons where id = p_lesson for update;
  if not found then raise exception 'That lesson is gone.'; end if;
  if l.player_id is null then raise exception 'A group lesson can''t be deleted for everyone.'; end if;
  if not (l.player_id = me or l.player_id in (select public.my_family_ids())) then
    raise exception 'Only the player or their parent can delete that lesson.';
  end if;
  if coalesce(p_on, true) then
    update public.lessons set deleted_at = coalesce(deleted_at, now()), deleted_by = me, delete_asked_at = null where id = p_lesson;
  else
    update public.lessons set deleted_at = null, deleted_by = null where id = p_lesson;
  end if;
  return coalesce(p_on, true);
end $fn$;
revoke all on function public.lesson_delete(uuid, boolean) from public, anon;
grant execute on function public.lesson_delete(uuid, boolean) to authenticated;

-- lesson_delete_ask(): the coach asks the player to delete a lesson they
-- taught (p_on true) or takes the ask back (false); the player, or an
-- adult for a junior, answers no with p_on false. A yes is lesson_delete().
create or replace function public.lesson_delete_ask(p_lesson uuid, p_on boolean default true)
returns boolean language plpgsql security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); l public.lessons%rowtype;
begin
  if p_lesson is null then return null; end if;
  select * into l from public.lessons where id = p_lesson for update;
  if not found then raise exception 'That lesson is gone.'; end if;
  if l.player_id is null then raise exception 'A group lesson has nobody to ask.'; end if;
  if l.coach_id = me then
    if l.deleted_at is not null then raise exception 'That lesson is deleted already.'; end if;
    update public.lessons set delete_asked_at = case when coalesce(p_on, true) then coalesce(delete_asked_at, now()) else null end where id = p_lesson;
    return coalesce(p_on, true);
  elsif (l.player_id = me or l.player_id in (select public.my_family_ids())) and not coalesce(p_on, true) then
    update public.lessons set delete_asked_at = null where id = p_lesson;
    return false;
  end if;
  raise exception 'Only the lesson''s coach can ask for that.';
end $fn$;
revoke all on function public.lesson_delete_ask(uuid, boolean) from public, anon;
grant execute on function public.lesson_delete_ask(uuid, boolean) to authenticated;

-- DELETED FOR BOTH IS GONE, A MONTH ON (12 December; the lifecycle audit's
-- 11th, and "Nothing purges a deleted lesson's files yet"). lesson_delete()
-- only marks a lesson, so that Restore in the player's Recently deleted can
-- bring it back for both — and nothing ever took the mark further: the
-- row, its note and its files stayed in the database for ever, readable by
-- the coach through the API though the player had deleted it for them too
-- (the founder, 29 November: "if a player deletes a lesson, it must delete
-- for the coach"). Recently deleted keeps a lesson thirty days (BIN_DAYS in
-- the app); a day after that the lesson goes for good — its file rows,
-- who was at it, a tip tied to it and its shares with it (the foreign
-- keys), a booking logged as it and a thread line that opened it kept,
-- unlinked — and the hourly sweep takes the files no row names any more.
-- Daily on pg_cron; answers how many went, for the test.
create or replace function public.purge_deleted_lessons(p_days int default 31)
returns int language plpgsql security definer set search_path = '' as $fn$
declare n int;
begin
  delete from public.lessons l
   where l.deleted_at is not null
     and l.deleted_at < now() - make_interval(days => greatest(coalesce(p_days, 31), 31));
  get diagnostics n = row_count;
  return n;
end $fn$;
revoke all on function public.purge_deleted_lessons(int) from public, anon, authenticated;
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'nosca-purge-deleted';
  perform cron.schedule('nosca-purge-deleted', '41 3 * * *', 'select public.purge_deleted_lessons()');
exception when others then
  raise notice 'pg_cron unavailable (%) — a lesson deleted for both stays marked until it is', sqlerrm;
end $$;

-- Who is told: the player (and a junior's adults) when the coach asks; the
-- coach when the player says no, and once when the lesson is deleted,
-- whoever answered. An ask that is over takes its notice with it.
create or replace function public.trg_lessons_delete_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); g uuid; what text;
begin
  if new.player_id is null then return new; end if;
  what := coalesce(nullif(btrim(new.focus), ''), 'Lesson') || ' · ' || public.nice_date(new.lesson_date);
  if new.delete_asked_at is not null and old.delete_asked_at is null and new.deleted_at is null then
    perform public.notify(new.player_id, 'lesson', public.first_name_of(new.coach_id) || ' asked to delete a lesson', what,
      jsonb_build_object('screen', 'lesson', 'id', new.id));
    -- the junior's adults by the one rule (section 7's adult_by, 11 December)
    for g in select public.adults_for(new.player_id) loop
      perform public.notify(g, 'lesson', public.first_name_of(new.coach_id) || ' asked to delete ' || public.first_name_of(new.player_id) || $q$'s lesson$q$, what,
        jsonb_build_object('screen', 'lesson', 'id', new.id));
    end loop;
  end if;
  if old.delete_asked_at is not null and new.delete_asked_at is null then
    delete from public.notifications n where n.data->>'id' = new.id::text and n.title like '% asked to delete %';
    if new.deleted_at is null and me is distinct from new.coach_id then
      perform public.notify(new.coach_id, 'lesson', public.name_of(new.player_id) || ' kept a lesson', what,
        jsonb_build_object('screen', 'lesson', 'id', new.id));
    end if;
  end if;
  if new.deleted_at is not null and old.deleted_at is null then
    perform public.notify(new.coach_id, 'lesson', public.name_of(new.player_id) || ' deleted a lesson', what, '{}'::jsonb);
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists lessons_delete_notify on public.lessons;
create trigger lessons_delete_notify after update of deleted_at, delete_asked_at on public.lessons
  for each row execute function public.trg_lessons_delete_notify();

-- ---------- a clip added to a lesson later — a coach's markup ----------
-- Files uploaded with the lesson ride on "Lesson logged"; one added after
-- that half hour is news of its own, so the player (and a junior's
-- adults) hear about it and are taken to the lesson.
create or replace function public.trg_lesson_media_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare l record; a uuid; p uuid; what text;
begin
  /* a file an import carried in is part of the import's one notice; a
     take added to an imported lesson later carries no marker and is news */
  if new.import_id is not null then return new; end if;
  select id, player_id, coach_id, focus, created_at, sent_by into l from public.lessons where id = new.lesson_id;
  if l.id is null then return new; end if;
  /* a clip the player sent: their own upload (the file sits under the
     sender's folder) says nothing; the coach's reply is told at once,
     however soon it comes */
  if l.sent_by is not null then
    if split_part(new.storage_path, '/', 1) = l.sent_by::text then return new; end if;
  elsif new.created_at < l.created_at + interval '30 minutes' then return new; end if;
  what := case new.kind when 'video' then 'New clip' when 'photo' then 'New photo' else 'New voice note' end || ' on ' || l.focus;
  -- the player, or for a group lesson everybody marked as there
  for p in select l.player_id where l.player_id is not null
           union select la.player_id from public.lesson_attendees la where la.lesson_id = l.id loop
    perform public.notify(p, 'lesson', what, public.name_of(l.coach_id), jsonb_build_object('screen', 'lesson', 'id', l.id));
    for a in select public.adults_for(p) loop
      perform public.notify(a, 'lesson', what || ' for ' || public.first_name_of(p), public.name_of(l.coach_id),
        jsonb_build_object('screen', 'family', 'id', l.id, 'kid', p));
    end loop;
  end loop;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists lesson_media_notify on public.lesson_media;
create trigger lesson_media_notify after insert on public.lesson_media
  for each row execute function public.trg_lesson_media_notify();

-- ---------- a group lesson is logged: the people who were there ----------
-- The lesson row is written before its attendees (useNoscaData logLesson),
-- so the lesson's own trigger sees a group with nobody in it; the
-- attendees' insert is where they are known, told once per statement.
create or replace function public.trg_lesson_attendees_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare r record; a uuid;
begin
  for r in select distinct na.player_id, l.id, l.coach_id, l.focus
           from new_rows na join public.lessons l on l.id = na.lesson_id
           where l.player_id is null and l.sent_by is null and l.import_id is null loop
    perform public.notify(r.player_id, 'lesson', 'Lesson logged', r.focus || ' · ' || public.name_of(r.coach_id),
      jsonb_build_object('screen', 'lesson', 'id', r.id));
    for a in select public.adults_for(r.player_id) loop
      perform public.notify(a, 'lesson', public.first_name_of(r.player_id) || '''s lesson logged', r.focus || ' · ' || public.name_of(r.coach_id),
        jsonb_build_object('screen', 'family', 'id', r.id, 'kid', r.player_id));
    end loop;
  end loop;
  return null;
exception when others then return null;
end $fn$;
drop trigger if exists lesson_attendees_notify on public.lesson_attendees;
create trigger lesson_attendees_notify after insert on public.lesson_attendees
  referencing new table as new_rows
  for each statement execute function public.trg_lesson_attendees_notify();

-- ---------- a player asks to join; the coach answers ----------
-- A JUNIOR'S ADULTS ARE TOLD TOO (11 December, parting ways): when a junior
-- asks a coach ("Saoirse asked to join Niamh Byrne") and of the coach's
-- answer ("Niamh Byrne accepted Saoirse", "Niamh Byrne can't take Saoirse
-- on"), each landing on the child's own screen. The junior's own lines are as
-- they were.
create or replace function public.trg_requests_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare a uuid;
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.coach_id, 'request', public.name_of(new.player_id) || ' asked to join',
      null, jsonb_build_object('screen', 'requests', 'id', new.id));
    for a in select public.adults_for(new.player_id) loop
      perform public.notify(a, 'request', public.first_name_of(new.player_id) || ' asked to join ' || public.name_of(new.coach_id),
        null, jsonb_build_object('screen', 'family', 'id', new.player_id));
    end loop;
  elsif tg_op = 'UPDATE' and new.status <> old.status then
    if new.status = 'accepted' then
      perform public.notify(new.player_id, 'accepted', public.name_of(new.coach_id) || ' accepted you',
        null, jsonb_build_object('screen', 'home', 'id', new.id));
      for a in select public.adults_for(new.player_id) loop
        perform public.notify(a, 'accepted', public.name_of(new.coach_id) || ' accepted ' || public.first_name_of(new.player_id),
          null, jsonb_build_object('screen', 'family', 'id', new.player_id));
      end loop;
    elsif new.status = 'declined' then
      perform public.notify(new.player_id, 'declined', public.name_of(new.coach_id) || ' can''t take you on',
        null, jsonb_build_object('screen', 'home', 'id', new.id));
      for a in select public.adults_for(new.player_id) loop
        perform public.notify(a, 'declined', public.name_of(new.coach_id) || ' can''t take ' || public.first_name_of(new.player_id) || ' on',
          null, jsonb_build_object('screen', 'family', 'id', new.player_id));
      end loop;
    elsif new.status = 'cancelled' then
      -- the request closed with nobody acting on it: the player withdrew
      -- it, or another coach's yes closed it (respond_to_request). The
      -- coach's "<name> asked to join" asks them to answer something that
      -- is no longer there — it opened Requests with nothing waiting — so
      -- it goes, in the same transaction as the fact it described. A
      -- request the coach answered keeps its notice as history.
      delete from public.notifications
      where user_id = new.coach_id and kind = 'request' and data->>'id' = new.id::text;
    end if;
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists requests_notify on public.coach_requests;
create trigger requests_notify after insert or update on public.coach_requests
  for each row execute function public.trg_requests_notify();
-- Notices left from requests that closed quietly before the trigger did
-- this (the guard's cleanup above runs before the trigger is replaced,
-- so on the first re-run it fires the old body). Finds none after that.
delete from public.notifications n
using public.coach_requests r
where n.kind = 'request' and n.user_id = r.coach_id and n.data->>'id' = r.id::text and r.status = 'cancelled';

-- ---------- bookings: asked for, confirmed, cancelled, weather ----------
create or replace function public.trg_bookings_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  a     uuid;
  whn   text := public.nice_date(new.booking_date) || ' ' || new.start_time;
  -- the reason leads the line when there is one ("Unwell · Sat 10 Oct 10:00")
  why   text := coalesce(nullif(trim(new.cancel_reason), '') || ' · ', '');
  actor uuid := auth.uid();
begin
  if coalesce(current_setting('nosca.quiet', true), '') = 'on' then return coalesce(new, old); end if;
  -- a group's lesson has no player: its members are told once per
  -- statement, by trg_bookings_group_notify and trg_bookings_group_status_notify
  if new.player_id is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.status = 'requested' then
      -- the player's note rides on the asking line: "Thu 5 Nov 10:00 am · Bunker play before the medal"
      perform public.notify(new.coach_id, 'booking', public.name_of(new.player_id) || ' asked for a lesson',
        whn || coalesce(' · ' || nullif(trim(new.note), ''), ''), jsonb_build_object('screen', 'today', 'id', new.id));
      -- ASKED FOR ON THEIR BEHALF. A junior cannot book, so a parent
      -- does it for them — and until now the child heard nothing until
      -- the coach confirmed it, if they were told then at all. Their own
      -- diary is the one thing that is unarguably theirs.
      if actor is not null and actor <> new.player_id then
        perform public.notify(new.player_id, 'booking', 'Lesson asked for',
          whn || ' · ' || public.name_of(new.coach_id), jsonb_build_object('screen', 'calendar', 'id', new.id));
      end if;
    elsif new.status = 'confirmed' then
      perform public.notify(new.player_id, 'booking', 'Lesson booked', whn || ' · ' || public.name_of(new.coach_id),
        jsonb_build_object('screen', 'calendar', 'id', new.id));
      for a in select public.adults_for(new.player_id) loop
        perform public.notify(a, 'booking', public.first_name_of(new.player_id) || '''s lesson booked', whn,
          jsonb_build_object('screen', 'family', 'id', new.id));
      end loop;
    end if;
  elsif tg_op = 'UPDATE' and (new.booking_date <> old.booking_date or new.start_time <> old.start_time)
        and not (old.status = 'requested' and new.status = 'confirmed') then
    -- A LESSON MOVED, NOT CANCELLED AND BOOKED AGAIN. move_booking()
    -- writes the same row at the new day or hour: the coach's move keeps
    -- the lesson, and the player reads where it is now and where it was
    -- (two facts; a player has one coach); a player's move is a request
    -- at the new time, so the coach's earlier asking line for the row
    -- goes and one line says what is asked, landing on Today where
    -- Accept · Decline are. An offer — a request moved and confirmed in
    -- one write — is the confirmed branch's, below. Before this a time
    -- change told nobody, and Move was a cancel, a reason, a password
    -- and a fresh booking: "Lesson cancelled" for a lesson still on.
    declare
      was text := public.nice_date(old.booking_date) || ' ' || old.start_time;
    begin
      if actor is not null and actor = new.coach_id then
        perform public.notify(new.player_id, 'booking',
          case when new.status = 'requested' then 'Request moved' else 'Lesson moved' end, whn || ' · was ' || was,
          jsonb_build_object('screen', 'calendar', 'id', new.id));
        for a in select public.adults_for(new.player_id) loop
          perform public.notify(a, 'booking',
            public.first_name_of(new.player_id) || case when new.status = 'requested' then '''s request moved' else '''s lesson moved' end,
            whn || ' · was ' || was, jsonb_build_object('screen', 'family', 'id', new.id));
        end loop;
      else
        delete from public.notifications
        where user_id = new.coach_id and kind = 'booking' and data->>'id' = new.id::text;
        if old.status = 'confirmed' then
          perform public.notify(new.coach_id, 'booking', public.name_of(new.player_id) || ' asked to move a lesson',
            whn || ' · was ' || was, jsonb_build_object('screen', 'today', 'id', new.id));
        else
          perform public.notify(new.coach_id, 'booking', public.name_of(new.player_id) || ' asked for a lesson',
            whn || coalesce(' · ' || nullif(trim(new.note), ''), ''), jsonb_build_object('screen', 'today', 'id', new.id));
        end if;
        -- asked on their behalf: the junior reads it in their own diary
        if actor is not null and actor <> new.player_id then
          perform public.notify(new.player_id, 'booking', 'Move asked for', whn || ' · was ' || was,
            jsonb_build_object('screen', 'calendar', 'id', new.id));
        end if;
      end if;
    end;
  elsif tg_op = 'UPDATE' and new.status <> old.status then
    if new.status = 'confirmed' then
      -- AN OFFER IS ONE WRITE: a request the coach cannot take at that
      -- hour is the same row moved to the hour they can and confirmed,
      -- so the player reads one line, the new time and what they asked
      -- for (two facts; a player has one coach) — it was a cancel and a
      -- fresh booking, "Lesson cancelled" for a lesson never had and then
      -- "Lesson booked". Booked outright with no yes: the founder's call.
      perform public.notify(new.player_id, 'booking', 'Lesson confirmed',
        case when old.status = 'requested' and old.start_time <> new.start_time
             then whn || ' · asked for ' || old.start_time
             else whn || ' · ' || public.name_of(new.coach_id) end,
        jsonb_build_object('screen', 'calendar', 'id', new.id));
      for a in select public.adults_for(new.player_id) loop
        perform public.notify(a, 'booking', public.first_name_of(new.player_id) || '''s lesson confirmed',
          case when old.status = 'requested' and old.start_time <> new.start_time then whn || ' · asked for ' || old.start_time else whn end,
          jsonb_build_object('screen', 'family', 'id', new.id));
      end loop;
    elsif new.status = 'weather' and old.status = 'requested' then
      -- a request caught by a weather call-off was never a lesson either:
      -- the decline's shape, with Weather as the reason
      perform public.notify(new.player_id, 'booking', 'Request declined', 'Weather · ' || whn,
        jsonb_build_object('screen', 'calendar', 'id', new.id));
      for a in select public.adults_for(new.player_id) loop
        perform public.notify(a, 'booking', public.first_name_of(new.player_id) || '''s request declined', 'Weather · ' || whn,
          jsonb_build_object('screen', 'family', 'id', new.id));
      end loop;
    elsif new.status = 'weather' then
      perform public.notify(new.player_id, 'weather', 'Called off — weather', whn || ' · ' || public.name_of(new.coach_id),
        jsonb_build_object('screen', 'calendar', 'id', new.id));
      for a in select public.adults_for(new.player_id) loop
        perform public.notify(a, 'weather', public.first_name_of(new.player_id) || '''s lesson called off', whn || ' · weather',
          jsonb_build_object('screen', 'family', 'id', new.id));
      end loop;
    elsif new.status = 'cancelled' and old.status = 'requested' then
      -- A REQUEST ANSWERED NO, OR TAKEN BACK. Nothing was ever booked, so
      -- "Lesson cancelled" was the wrong fact: the player read a lesson
      -- they never had taken away, and their adults the same. The coach's
      -- no is "Request declined"; a withdrawal is said to the coach as
      -- what it is, and takes the coach's "asked for a lesson" with it in
      -- the same transaction — it opened Today with nothing waiting, as a
      -- join request withdrawn did until trg_requests_notify took its
      -- notice. A request the coach answered keeps its notice as history.
      if actor is not null and actor = new.coach_id then
        perform public.notify(new.player_id, 'booking', 'Request declined',
          case when why <> '' then why || whn else whn || ' · ' || public.name_of(new.coach_id) end,
          jsonb_build_object('screen', 'calendar', 'id', new.id));
        for a in select public.adults_for(new.player_id) loop
          perform public.notify(a, 'booking', public.first_name_of(new.player_id) || '''s request declined', why || whn,
            jsonb_build_object('screen', 'family', 'id', new.id));
        end loop;
      else
        delete from public.notifications
        where user_id = new.coach_id and kind = 'booking' and data->>'id' = new.id::text;
        perform public.notify(new.coach_id, 'booking', public.name_of(new.player_id) || ' withdrew a request', why || whn,
          jsonb_build_object('screen', 'calendar', 'id', new.id));
        -- withdrawn for them, by the adult who asked
        if actor is not null and actor <> new.player_id then
          perform public.notify(new.player_id, 'booking', 'Request withdrawn', whn || ' · ' || public.name_of(new.coach_id),
            jsonb_build_object('screen', 'calendar', 'id', new.id));
        end if;
      end if;
    elsif new.status = 'cancelled' then
      -- two facts on the line: the reason and the day where there is a
      -- reason, else the day and the coach
      if actor is not null and actor = new.coach_id then
        perform public.notify(new.player_id, 'booking', 'Lesson cancelled',
          case when why <> '' then why || whn else whn || ' · ' || public.name_of(new.coach_id) end,
          jsonb_build_object('screen', 'calendar', 'id', new.id));
        for a in select public.adults_for(new.player_id) loop
          perform public.notify(a, 'booking', public.first_name_of(new.player_id) || '''s lesson cancelled', why || whn,
            jsonb_build_object('screen', 'family', 'id', new.id));
        end loop;
      else
        perform public.notify(new.coach_id, 'booking', public.name_of(new.player_id) || ' cancelled', why || whn,
          jsonb_build_object('screen', 'calendar', 'id', new.id));
        -- cancelled for them, by the adult who booked it
        if actor is not null and actor <> new.player_id then
          perform public.notify(new.player_id, 'booking', 'Lesson cancelled',
            case when why <> '' then why || whn else whn || ' · ' || public.name_of(new.coach_id) end,
            jsonb_build_object('screen', 'calendar', 'id', new.id));
        end if;
      end if;
    end if;
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists bookings_notify on public.bookings;
create trigger bookings_notify after insert or update on public.bookings
  for each row execute function public.trg_bookings_notify();

-- ---------- a group's run of lessons, told once ----------
-- A new group books its weeks in one insert (six Saturdays are six rows);
-- told row by row that is six notices to every family at once. One per
-- member per statement instead: "Saturday clinic booked" · "6 lessons ·
-- from Sat 24 Oct 9:00 am" (the day and the coach for a single lesson),
-- landing on the first. A junior member's adults read it as theirs.
-- Private bookings keep their row-level notice above.
create or replace function public.trg_bookings_group_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare r record; m uuid; a uuid; whn text; what text; grp text;
begin
  for r in select b.coach_id, min(trim(b.group_name)) as name, count(*) as n,
                  (array_agg(b.id order by b.booking_date, b.created_at, b.id))[1] as first_id,
                  min(b.booking_date) as first_day,
                  (array_agg(b.start_time order by b.booking_date, b.created_at, b.id))[1] as first_time
           from new_rows b
           where b.player_id is null and nullif(trim(b.group_name), '') is not null and b.status = 'confirmed'
           group by b.coach_id, lower(trim(b.group_name)) loop
    grp  := left(r.name, 60);
    whn  := public.nice_date(r.first_day) || ' ' || r.first_time;
    what := case when r.n = 1 then whn else r.n || ' lessons · from ' || whn end;
    for m in select public.group_members(r.coach_id, r.name) loop
      perform public.notify(m, 'booking', grp || ' booked',
        case when r.n = 1 then whn || ' · ' || public.name_of(r.coach_id) else what end,
        jsonb_build_object('screen', 'calendar', 'id', r.first_id));
      for a in select public.adults_for(m) loop
        perform public.notify(a, 'booking', public.first_name_of(m) || '''s ' || grp || ' booked', what,
          jsonb_build_object('screen', 'family', 'id', r.first_id, 'kid', m));
      end loop;
    end loop;
  end loop;
  return null;
exception when others then return null;
end $fn$;
drop trigger if exists bookings_group_notify on public.bookings;
create trigger bookings_group_notify after insert on public.bookings
  referencing new table as new_rows
  for each statement execute function public.trg_bookings_group_notify();

-- ---------- a group's lessons change status, told once ----------
-- A GROUP'S LESSON has no player, only the group's name, and for a long
-- time a change of status told nobody: a clinic rained off reached no
-- family. One statement can change a run of them at once — End on a
-- recurring group, a call-off over several days — and told row by row
-- that is a notice a week to every family. So once per member for each
-- group, status and reason in the statement, in the private lesson's
-- words with the group named: "Saturday clinic cancelled" · "Course
-- closed · Sat 24 Oct 9:00 am" (the day and the coach where there is no
-- reason), for two or three the days themselves ("Course closed · Sat 24
-- Oct 9:00 am, Sat 7 Nov 9:00 am" — a call-off can skip a week), and for
-- more "6 lessons · Sat 24 Oct – Sat 28 Nov", landing on the first. Every member still on the coach's
-- roster (group_members) and a junior member's adults; only the coach
-- can change a group's booking, so nobody is told on anybody's behalf.
create or replace function public.trg_bookings_group_status_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare r record; m uuid; a uuid; whn text; what text; grp text; why text; coach text;
begin
  if coalesce(current_setting('nosca.quiet', true), '') = 'on' then return coalesce(new, old); end if;
  for r in select n.coach_id, min(trim(n.group_name)) as name, n.status, count(*) as k,
                  min(nullif(trim(n.cancel_reason), '')) as reason,
                  (array_agg(n.id order by n.booking_date, n.created_at, n.id))[1] as first_id,
                  min(n.booking_date) as first_day, max(n.booking_date) as last_day,
                  (array_agg(n.start_time order by n.booking_date, n.created_at, n.id))[1] as first_time,
                  string_agg(public.nice_date(n.booking_date) || ' ' || n.start_time, ', ' order by n.booking_date, n.created_at, n.id) as days
           from new_rows n join old_rows o on o.id = n.id
           where n.player_id is null and nullif(trim(n.group_name), '') is not null
             and n.status <> o.status and n.status in ('confirmed', 'weather', 'cancelled')
           group by n.coach_id, lower(trim(n.group_name)), n.status, nullif(trim(n.cancel_reason), '') loop
    grp   := left(r.name, 60);
    whn   := public.nice_date(r.first_day) || ' ' || r.first_time;
    -- the days themselves when there are three or fewer: a call-off can
    -- skip a week, and "2 lessons · from" would read as the next two
    what  := case when r.k <= 3 then r.days
                  else r.k || ' lessons · ' || public.nice_date(r.first_day) || ' – ' || public.nice_date(r.last_day) end;
    why   := coalesce(r.reason || ' · ', '');
    coach := public.name_of(r.coach_id);
    for m in select public.group_members(r.coach_id, r.name) loop
      if r.status = 'confirmed' then
        perform public.notify(m, 'booking', grp || ' confirmed', case when r.k = 1 then whn || ' · ' || coach else what end,
          jsonb_build_object('screen', 'calendar', 'id', r.first_id));
        for a in select public.adults_for(m) loop
          perform public.notify(a, 'booking', public.first_name_of(m) || '''s ' || grp || ' confirmed', what,
            jsonb_build_object('screen', 'family', 'id', r.first_id));
        end loop;
      elsif r.status = 'weather' then
        perform public.notify(m, 'weather', grp || ' called off — weather', case when r.k = 1 then whn || ' · ' || coach else what end,
          jsonb_build_object('screen', 'calendar', 'id', r.first_id));
        for a in select public.adults_for(m) loop
          perform public.notify(a, 'weather', public.first_name_of(m) || '''s ' || grp || ' called off', what || ' · weather',
            jsonb_build_object('screen', 'family', 'id', r.first_id));
        end loop;
      else
        perform public.notify(m, 'booking', grp || ' cancelled',
          case when why <> '' then why || what when r.k = 1 then whn || ' · ' || coach else what end,
          jsonb_build_object('screen', 'calendar', 'id', r.first_id));
        for a in select public.adults_for(m) loop
          perform public.notify(a, 'booking', public.first_name_of(m) || '''s ' || grp || ' cancelled', why || what,
            jsonb_build_object('screen', 'family', 'id', r.first_id));
        end loop;
      end if;
    end loop;
  end loop;
  return null;
exception when others then return null;
end $fn$;
drop trigger if exists bookings_group_status_notify on public.bookings;
create trigger bookings_group_status_notify after update on public.bookings
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.trg_bookings_group_status_notify();

-- ---------- a member out of one group lesson, or back in ----------
-- The coach is told, by the member's whole name as "Cian Murphy
-- cancelled" is, the session on the body: "Cian Murphy can't make
-- Saturday clinic" · "Sat 24 Oct 9:00 am", and back in, "Cian Murphy can
-- make Saturday clinic". The whole name is the face the alert finds, and
-- two of a first name in one clinic are two people. A row that goes with its booking or its
-- member (a cascade) tells nobody: the booking or the profile is gone by
-- the time this runs. Nobody else is told — the member said it, or their
-- parent did, and their own diary shows it.
create or replace function public.trg_group_absences_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare r record; b record; grp text; whn text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select bk.coach_id, bk.group_name, bk.booking_date, bk.start_time, bk.status into b
    from public.bookings bk where bk.id = r.booking_id;
  if not found or b.status <> 'confirmed'
     or not exists (select 1 from public.profiles p where p.id = r.player_id) then
    return null;
  end if;
  grp := left(trim(b.group_name), 60);
  whn := public.nice_date(b.booking_date) || ' ' || b.start_time;
  perform public.notify(b.coach_id, 'booking',
    public.name_of(r.player_id) || case when tg_op = 'INSERT' then ' can''t make ' else ' can make ' end || grp,
    whn, jsonb_build_object('screen', 'calendar', 'id', r.booking_id));
  return null;
exception when others then return null;
end $fn$;
drop trigger if exists group_absences_notify on public.group_absences;
create trigger group_absences_notify after insert or delete on public.group_absences
  for each row execute function public.trg_group_absences_notify();

-- ---------- a message ----------
create or replace function public.trg_messages_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  a      uuid;
  adults int := 0;
  snip   text := left(new.body, 80);
begin
  if new.sender_id = new.coach_id then
    -- THE COACH'S REPLY ON A SENT CLIP lands on the clip, not the thread:
    -- the player — a junior too, the clip is their own and the words sit
    -- on its page — is told "<Coach> replied" with the words, and a
    -- junior's adults "<Coach> replied to <First>", on the thread where
    -- the line sits beside Open the clip.
    if new.lesson_id is not null then
      for a in select public.adults_for(new.player_id) loop
        perform public.notify(a, 'message', public.name_of(new.coach_id) || ' replied to ' || public.first_name_of(new.player_id), snip,
          jsonb_build_object('screen', 'thread', 'id', new.player_id, 'coach', new.coach_id));
      end loop;
      perform public.notify(new.player_id, 'message', public.name_of(new.coach_id) || ' replied', snip,
        jsonb_build_object('screen', 'lesson', 'id', new.lesson_id, 'coach', new.coach_id));
      return new;
    end if;
    -- A CHILD'S MESSAGES GO TO THE ADULT WHO LOOKS AFTER THEM. A junior
    -- was buzzed on their own phone for every message their coach sent,
    -- and the adult got the same line with an arrow in it that read as
    -- though the coach had written to them. The adults are told, and
    -- told whose message it is; the junior is only told directly if
    -- there is no adult looking after them at all.
    for a in select public.adults_for(new.player_id) loop
      adults := adults + 1;
      perform public.notify(a, 'message', public.name_of(new.coach_id) || ' messaged ' || public.first_name_of(new.player_id), snip,
        jsonb_build_object('screen', 'thread', 'id', new.player_id, 'coach', new.coach_id));
    end loop;
    -- …and a junior with the sixteen step (manages_self_of, 11 December)
    -- reads the thread themselves: told as any player is, the adults still
    -- told beside them. Of the junior's own lines nobody but the coach is told.
    if adults = 0 or public.manages_self_of(new.player_id) then
      -- the coach rides on the notice: a player may have a coach in each sport (11 December)
      perform public.notify(new.player_id, 'message', public.name_of(new.coach_id), snip,
        jsonb_build_object('screen', 'thread', 'id', new.player_id, 'coach', new.coach_id));
    else
      -- The child is told THAT it happened and never what it said: the
      -- conversation is between their coach and the adult who looks
      -- after them, and there is no thread for a junior to open. Not
      -- telling them at all meant lessons were arranged around them
      -- with no sign on their own phone that anything had.
      perform public.notify(new.player_id, 'message', public.name_of(new.coach_id) || ' messaged your family',
        null, jsonb_build_object('screen', 'home'));
    end if;
  else
    -- the "Sent a clip" line says nothing more: the clip itself told the coach
    if new.lesson_id is not null then return new; end if;
    perform public.notify(new.coach_id, 'message', public.name_of(new.sender_id), snip,
      jsonb_build_object('screen', 'thread', 'id', new.player_id));
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists messages_notify on public.messages;
create trigger messages_notify after insert on public.messages
  for each row execute function public.trg_messages_notify();

-- ---------- drills, once per player per save ----------
create or replace function public.trg_drills_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare r record; a uuid;
begin
  for r in select player_id, coach_id, count(*) as n, min(title) as one, min(due) as due_on from new_rows group by player_id, coach_id loop
    -- the day rides in the body: "Gate drill · by Fri 9 Oct · Niamh Byrne"
    perform public.notify(r.player_id, 'drill',
      case when r.n = 1 then 'New drill' else r.n || ' new drills' end,
      case when r.n = 1 then r.one || case when r.due_on is not null then ' · by ' || public.nice_date(r.due_on) else '' end || ' · ' || public.name_of(r.coach_id)
           else case when r.due_on is not null then 'by ' || public.nice_date(r.due_on) || ' · ' else '' end || public.name_of(r.coach_id) end,
      jsonb_build_object('screen', 'practice', 'coach', r.coach_id));
    -- the adults' line carries the child, so it opens the child's own screen (28 November)
    for a in select public.adults_for(r.player_id) loop
      perform public.notify(a, 'drill', public.first_name_of(r.player_id) || ' has ' || case when r.n = 1 then 'a new drill' else r.n || ' new drills' end,
        public.name_of(r.coach_id), jsonb_build_object('screen', 'family', 'id', r.player_id));
    end loop;
  end loop;
  return null;
exception when others then return null;
end $fn$;
drop trigger if exists drills_notify on public.drills;
create trigger drills_notify after insert on public.drills
  referencing new table as new_rows
  for each statement execute function public.trg_drills_notify();

-- ---------- the morning's reminder for a drill due today ----------
-- Once per drill per day, so a second run of the same morning adds
-- nothing; the notification carries the drill and the day it reminded
-- for. Returns how many it sent, so the test can count.
-- Runs every hour. A drill due today is said once, in the hour the
-- player asked for (preferences.reminder_time, eight by default), by
-- Ireland's clock. p_hour is for the test suite; the schedule passes
-- nothing and the hour is now. The zero-argument version is dropped
-- first: "create or replace" cannot change a signature, and a second
-- overload is what the cron job would have gone on calling.
drop function if exists public.remind_due_drills();
create or replace function public.remind_due_drills(p_hour integer default null)
returns integer language plpgsql security definer set search_path = '' as $fn$
declare r record; n integer := 0;
  here  timestamp := (now() at time zone 'Europe/Dublin');
  h     integer   := coalesce(p_hour, extract(hour from (now() at time zone 'Europe/Dublin'))::integer);
begin
  for r in select d.id, d.player_id, d.coach_id, d.title, d.due from public.drills d
           where d.due = here::date and not d.done
             -- a drill from a coach the player has parted from is not reminded (11 December)
             and public.is_coach_of(d.player_id, d.coach_id)
             and extract(hour from coalesce((select p.reminder_time from public.preferences p where p.id = d.player_id), time '08:00'))::integer = h
             and not exists (select 1 from public.notifications x
                              where x.user_id = d.player_id and x.kind = 'drill'
                                and x.data->>'drill' = d.id::text and x.data->>'due' = d.due::text) loop
    perform public.notify(r.player_id, 'drill', r.title || ' due today', public.name_of(r.coach_id),
      jsonb_build_object('screen', 'practice', 'drill', r.id, 'due', r.due));
    n := n + 1;
  end loop;
  return n;
end $fn$;
revoke all on function public.remind_due_drills(integer) from public, anon, authenticated;

-- pg_cron runs it every hour where the extension is on; each person's
-- hour is their own (reminder_time, eight by default)
-- (Supabase: Database › Extensions › pg_cron); a bare Postgres, or a
-- project without it, keeps the day on the drill and skips the reminder.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'nosca-drill-reminders';
  perform cron.schedule('nosca-drill-reminders', '0 * * * *', 'select public.remind_due_drills()');
exception when others then
  raise notice 'pg_cron unavailable (%) — a drill keeps its day; the morning reminder waits for pg_cron', sqlerrm;
end $$;

-- ---------- the evening's reminder for tomorrow's lessons ----------
-- Once per booking, at six in the evening by Ireland's clock the day
-- before: the player is told "Lesson tomorrow · 10:00 am" with the
-- coach's name, a junior's adults "Ellie's lesson tomorrow · 10:00 am",
-- and the coach once, "3 lessons tomorrow", private and group lessons
-- together. Confirmed bookings only — a requested one is not a lesson
-- yet. A second run of the same evening adds nothing; the notification
-- carries the booking it reminded for. Returns how many it sent, so the
-- test can count. p_hour is for the test suite; the schedule passes
-- nothing and the hour is now. The day before at six is what the field
-- does (TeamSnap's days-before notice, CoachAccountable's day-before
-- mail); nothing is asked of anyone.
drop function if exists public.remind_bookings();
create or replace function public.remind_bookings(p_hour integer default null)
returns integer language plpgsql security definer set search_path = '' as $fn$
declare r record; gb record; c record; a uuid; m uuid; n integer := 0;
  here  timestamp := (now() at time zone 'Europe/Dublin');
  h     integer   := coalesce(p_hour, extract(hour from (now() at time zone 'Europe/Dublin'))::integer);
  tmrw  date      := here::date + 1;
begin
  if h <> 18 then return 0; end if;
  for r in select b.id, b.player_id, b.coach_id, b.start_time from public.bookings b
           where b.booking_date = tmrw and b.status = 'confirmed' and b.player_id is not null
             -- a pair who have parted are reminded of nothing (11 December)
             and public.is_coach_of(b.player_id, b.coach_id)
             and not exists (select 1 from public.notifications x
                              where x.user_id = b.player_id and x.kind = 'booking' and x.data->>'remind' = b.id::text)
           order by b.start_time loop
    perform public.notify(r.player_id, 'booking', 'Lesson tomorrow · ' || r.start_time, public.name_of(r.coach_id),
      jsonb_build_object('screen', 'calendar', 'id', r.id, 'remind', r.id));
    for a in select public.adults_for(r.player_id) loop
      perform public.notify(a, 'booking', public.first_name_of(r.player_id) || '''s lesson tomorrow · ' || r.start_time,
        public.name_of(r.coach_id), jsonb_build_object('screen', 'family', 'id', r.id, 'remind', r.id));
    end loop;
    n := n + 1;
  end loop;
  /* a group's lesson: each member still on the coach's roster, once, and
     a junior member's adults — the group named where the private line
     says Lesson. In a block of its own, so a group that cannot be read
     never stops the private reminders or the coach's count. */
  begin
    for gb in select b.id, b.coach_id, b.group_name, left(trim(b.group_name), 60) as grp, b.start_time from public.bookings b
              where b.booking_date = tmrw and b.status = 'confirmed' and b.player_id is null
                and nullif(trim(b.group_name), '') is not null
              order by b.start_time loop
      for m in select public.group_members(gb.coach_id, gb.group_name) loop
        -- the member's own line lands on the Diary; an adult's line for a
        -- child of hers in the same group lands on Family and must not
        -- stand in for her own place
        -- a member who said they will not be there is not reminded
        continue when exists (select 1 from public.group_absences ga where ga.booking_id = gb.id and ga.player_id = m);
        continue when exists (select 1 from public.notifications x
                              where x.user_id = m and x.kind = 'booking' and x.data->>'remind' = gb.id::text
                                and x.data->>'screen' = 'calendar');
        perform public.notify(m, 'booking', gb.grp || ' tomorrow · ' || gb.start_time, public.name_of(gb.coach_id),
          jsonb_build_object('screen', 'calendar', 'id', gb.id, 'remind', gb.id));
        for a in select public.adults_for(m) loop
          perform public.notify(a, 'booking', public.first_name_of(m) || '''s ' || gb.grp || ' tomorrow · ' || gb.start_time,
            public.name_of(gb.coach_id), jsonb_build_object('screen', 'family', 'id', gb.id, 'remind', gb.id, 'kid', m));
        end loop;
        n := n + 1;
      end loop;
    end loop;
  exception when others then
    raise notice 'group reminders skipped: %', sqlerrm;
  end;
  /* the coach: one line with the count, once per evening */
  for c in select b.coach_id, count(*) as k from public.bookings b
           where b.booking_date = tmrw and b.status = 'confirmed'
             and (b.player_id is null or public.is_coach_of(b.player_id, b.coach_id))
           group by b.coach_id loop
    if not exists (select 1 from public.notifications x
                   where x.user_id = c.coach_id and x.kind = 'booking' and x.data->>'remind_day' = tmrw::text) then
      perform public.notify(c.coach_id, 'booking', c.k || case when c.k = 1 then ' lesson tomorrow' else ' lessons tomorrow' end, null,
        jsonb_build_object('screen', 'calendar', 'remind_day', tmrw));
      n := n + 1;
    end if;
  end loop;
  return n;
end $fn$;
revoke all on function public.remind_bookings(integer) from public, anon, authenticated;

-- the same hourly clock as the drills; the function itself keeps to six
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'nosca-lesson-reminders';
  perform cron.schedule('nosca-lesson-reminders', '0 * * * *', 'select public.remind_bookings()');
exception when others then
  raise notice 'pg_cron unavailable (%) — the evening reminder waits for pg_cron', sqlerrm;
end $$;

-- ---------- a tip ----------
create or replace function public.trg_tips_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare a uuid;
begin
  if new.lesson_id is not null then return new; end if;   -- an imported lesson's tip: the import says so once
  perform public.notify(new.player_id, 'tip', 'Something to work on', new.title || ' · ' || public.name_of(new.coach_id),
    jsonb_build_object('screen', 'tips', 'coach', new.coach_id));
  for a in select public.adults_for(new.player_id) loop
    perform public.notify(a, 'tip', public.first_name_of(new.player_id) || ' has something to work on', new.title,
      jsonb_build_object('screen', 'family', 'id', new.player_id));
  end loop;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists tips_notify on public.tips;
create trigger tips_notify after insert on public.tips
  for each row execute function public.trg_tips_notify();

-- ---------- someone joins your family ----------
-- Everybody else in it is told, never the person who did it: an adult who
-- let somebody in (answer_family_request) is not told what they just did,
-- and the others read who did ("Orla accepted").
-- ---------- …or an adult takes another out (11 December, the family's door) ----------
-- remove_family_member() says so for the length of its own statement
-- (nosca.family_door = 'removed'), so a person leaving by themselves, a
-- deletion, or an eighteenth birthday is never told as a removal. The person
-- removed is told, and so is everybody still in the family but the adult who
-- did it.
create or replace function public.trg_family_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  m   uuid;
  me  uuid := auth.uid();
  how text := coalesce(current_setting('nosca.family_door', true), '');
begin
  if new.family_id is not null and (tg_op = 'INSERT' or new.family_id is distinct from old.family_id) then
    for m in select id from public.profiles where family_id = new.family_id and id <> new.id and id is distinct from me loop
      perform public.notify(m, 'family', new.name || ' joined your family',
        case when how = 'accepted' and me is not null then public.first_name_of(me) || ' accepted' end,
        jsonb_build_object('screen', 'family'));
    end loop;
  end if;
  if tg_op = 'UPDATE' and how = 'removed' and old.family_id is not null and new.family_id is distinct from old.family_id then
    perform public.notify(new.id, 'family', public.first_name_of(me) || ' removed you from the family',
      public.family_name_of(old.family_id), jsonb_build_object('screen', 'family'));
    for m in select id from public.profiles where family_id = old.family_id and id <> new.id and id is distinct from me loop
      perform public.notify(m, 'family', public.first_name_of(me) || ' removed ' || new.name || ' from the family', null,
        jsonb_build_object('screen', 'family'));
    end loop;
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists family_notify on public.profiles;
create trigger family_notify after insert or update of family_id on public.profiles
  for each row execute function public.trg_family_notify();

-- ---------- the family's door: an ask, and its answer (11 December) ----------
-- An ask tells whoever answers for the family (family_answerers: its adults)
-- "Dara Kelly asked to join the family", landing on Family where the card
-- is. The answer tells the asker: "You joined Orla's family" · who let them
-- in, or "Your request to join wasn't accepted" · the family. An ask taken
-- back — by the asker, or closed because they joined a family some other way
-- — takes the family's "asked to join" lines with it, as a coach's request
-- withdrawn does: they would open Family with nothing waiting. An ask
-- answered keeps them, as history.
create or replace function public.trg_family_requests_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  a uuid;
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      for a in select public.family_answerers(new.family_id) loop
        perform public.notify(a, 'family', public.name_of(new.person_id) || ' asked to join the family', null,
          jsonb_build_object('screen', 'family', 'request', new.id));
      end loop;
    end if;
  elsif old.status = 'pending' and new.status is distinct from old.status then
    if new.status = 'cancelled' then
      delete from public.notifications n where n.kind = 'family' and n.data ->> 'request' = new.id::text;
    elsif new.status = 'accepted' then
      perform public.notify(new.person_id, 'family', 'You joined ' || coalesce(public.family_name_of(new.family_id), 'the family'),
        case when new.decided_by is not null and new.decided_by <> new.person_id then public.first_name_of(new.decided_by) || ' accepted' end,
        jsonb_build_object('screen', 'family'));
    elsif new.status = 'declined' then
      perform public.notify(new.person_id, 'family', 'Your request to join wasn''t accepted',
        coalesce(public.family_name_of(new.family_id), new.family_name), jsonb_build_object('screen', 'family'));
    end if;
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists family_requests_notify on public.family_requests;
create trigger family_requests_notify after insert or update of status on public.family_requests
  for each row execute function public.trg_family_requests_notify();

-- A person who joins a family, however — let in, joining one with no junior,
-- starting their own — has no ask left waiting for any other: it closes,
-- which tells nobody (above).
create or replace function public.trg_family_requests_close()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if new.family_id is not null and new.family_id is distinct from old.family_id then
    update public.family_requests set status = 'cancelled', decided_at = now()
    where person_id = new.id and status = 'pending';
  end if;
  return new;
end $fn$;
drop trigger if exists profiles_family_requests_close on public.profiles;
create trigger profiles_family_requests_close after update of family_id on public.profiles
  for each row execute function public.trg_family_requests_close();

-- ---------- a new family code (11 December) ----------
-- The other adults are told, never the one who made it; a junior is not.
create or replace function public.trg_families_code_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  a  uuid;
  me uuid := auth.uid();
begin
  if new.code is distinct from old.code then
    for a in select p.id from public.profiles p
             where p.family_id = new.id and p.id is distinct from me and public.is_family_adult(p.id) loop
      perform public.notify(a, 'family', public.first_name_of(me) || ' made a new family code', 'The old code stops working',
        jsonb_build_object('screen', 'family'));
    end loop;
  end if;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists families_code_notify on public.families;
create trigger families_code_notify after update of code on public.families
  for each row execute function public.trg_families_code_notify();

-- New rows reach an open app the moment they are written, when the
-- project's realtime publication exists (it does on Supabase; the
-- local test cluster has none, so this is allowed to do nothing).
-- Every table the app reads is published, so a change made on one
-- phone reaches the other without a refresh. Row-level security
-- applies to realtime as it does to a select: a person is only ever
-- sent the rows they could have read. Each is added once.
do $rt$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['notifications','lessons','bookings','messages','coach_requests',
                             'drills','tips','attendance_sessions','attendance_marks','profiles','preferences',
                             'competitions','recurring','reviews','families','group_absences','lesson_imports',
                             'player_coaches','family_requests','former_links','lesson_shares'] loop
      if not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
exception when others then
  null;
end
$rt$;


-- ============================================================
-- 10b · CALLING THE SENDER
--
-- Sections 5 to 10 write a notification row for everything worth
-- telling someone about. That row lights the bell inside the app. To
-- reach a phone with the app CLOSED it has to leave the database, and
-- this is the hop that carries it: an after-insert trigger that posts
-- the row to the relay (netlify/functions/push.mjs), which signs it
-- with the VAPID keys and hands it to each of that person's devices.
--
-- It lived only as a dashboard click before, described in the README
-- and in no file — so a fresh project set up by running this script
-- wrote every notification and pushed none of them, silently. It is
-- here now, because this file is the source of truth.
--
-- WHAT THE FOUNDER FILLS IN, once, after the first run:
--   insert into public.app_settings (key, value) values
--     ('push_url',    'https://<your-site>.netlify.app/.netlify/functions/push'),
--     ('push_secret', '<the same string as PUSH_WEBHOOK_SECRET on Netlify>')
--   on conflict (key) do update set value = excluded.value;
--
-- Until both rows exist the trigger does nothing at all — no error, no
-- delay, no half-sent notification. Section 14 reports which state it
-- is in.
--
-- pg_net posts without waiting for the answer, so a slow or missing
-- relay can never hold up the write that caused it. If the extension
-- is unavailable the block below is skipped and the app behaves
-- exactly as it does today: the bell works, the phone stays quiet.
-- ============================================================

-- Settings the database itself needs. Only the service role may read
-- it: the secret in here must never reach a browser, and nothing in
-- the app has any reason to ask for it.
create table if not exists public.app_settings (
  key   text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
-- No policy is granted to authenticated or anon on purpose. RLS with no
-- policy denies everyone except the service role, which is what we want.
drop policy if exists "app_settings: nobody" on public.app_settings;
-- …and no privilege either (5 December). The switch that opens coach
-- sign-up lives here now (section 5b), so nobody, signed in or not, may
-- so much as try a row; the functions that read it run as the owner.
revoke all on public.app_settings from anon, authenticated;

-- pg_net is present on Supabase and absent on a bare Postgres, so this
-- may not be possible — and must never stop the file when it is not.
do $net$
begin
  create extension if not exists pg_net with schema extensions;
exception when others then
  raise notice 'pg_net unavailable (%) — the bell works, phones stay quiet', sqlerrm;
end
$net$;

-- CARRYING A HAND-MADE SETUP ACROSS. Before this section existed the
-- only way to get a notification out of the database was to write the
-- trigger by hand in the SQL editor, with the URL and the secret typed
-- straight into the function body. Replacing that function with the one
-- below would leave a project that had push working with a push_url it
-- has never been told — silently, because an unconfigured trigger does
-- nothing and says nothing. So: read them out of whatever is there and
-- keep them.
do $carry$
declare
  src text;
  u   text;
  k   text;
begin
  select p.prosrc into src
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'notify_push';

  if src is not null and src like '%http_post%' then
    u := (regexp_match(src, 'url\s*:=\s*''([^'']+)'''))[1];
    k := (regexp_match(src, '''x-nosca-secret''\s*,\s*''([^'']+)'''))[1];
    if u is not null and u <> '' then
      insert into public.app_settings (key, value) values ('push_url', u)
      on conflict (key) do nothing;
    end if;
    if k is not null and k <> '' then
      insert into public.app_settings (key, value) values ('push_secret', k)
      on conflict (key) do nothing;
    end if;
  end if;
exception when others then
  raise notice 'could not read the existing push settings (%) — set them by hand', sqlerrm;
end
$carry$;

create or replace function public.notify_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  -- NOT `url` AND `key`. app_settings has a column called key, and a
  -- PL/pgSQL variable of the same name makes `where key = …` ambiguous
  -- (42702). That error was raised on the first line and swallowed by
  -- the handler at the bottom, so this function did nothing, quietly,
  -- for every notification written after the file was last run.
  v_url  text;
  v_key  text;
begin
  select s.value into v_url from public.app_settings s where s.key = 'push_url';
  select s.value into v_key from public.app_settings s where s.key = 'push_secret';
  -- not configured yet: the bell still works, nothing is sent
  if v_url is null or v_key is null or v_url = '' or v_key = '' then
    return new;
  end if;
  -- pg_net's functions live in the `net` schema whatever schema the
  -- extension was created in. This called extensions.net_http_post,
  -- which exists nowhere, and the handler below swallowed the error —
  -- so every notification was written and none was sent, silently.
  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nosca-secret', v_key),
    body    := jsonb_build_object(
                 'user_id', new.user_id,
                 'title',   new.title,
                 'body',    new.body,
                 'kind',    new.kind,
                 'data',    coalesce(new.data, '{}'::jsonb)),
    timeout_milliseconds := 4000);
  return new;
exception when others then
  -- A notification is never lost because the push failed to leave.
  return new;
end
$$;

do $push$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where p.proname = 'http_post' and n.nspname = 'net') then
    -- every name this trigger has ever had, so a project set up by
    -- hand does not end up sending each notification twice
    drop trigger if exists notifications_push on public.notifications;
    drop trigger if exists on_notification_insert on public.notifications;
    create trigger notifications_push
      after insert on public.notifications
      for each row execute function public.notify_push();
  else
    raise notice 'pg_net not available — the bell works, phones stay quiet until it is enabled';
  end if;
end
$push$;


-- ============================================================
-- 10c · IMPORTING A CHAT'S LESSONS
--
-- A coach's WhatsApp history with one family, read on the phone and
-- turned into dated lessons (src/lib/chatImport, docs/import/SPEC.md).
-- Nothing of the chat reaches this database but the lessons a person
-- ticked: a day, the sport's own areas, the coach's own words, and the
-- files, uploaded under import/<batch>/ first. Code decides every date
-- and every file; these functions decide who may, and keep it whole:
--   import_begin   opens (or re-opens on a resume) a batch for a player
--   import_lessons writes a wave of whole lessons, newest first, and
--                  finishes the batch with p_done — the one notice
--   undo_import    removes a batch, or one lesson of it
--   import_gate    what the sorting function asks before every call
-- and the sweep's four (service key only), which delete the files no
-- lesson names any more.
-- ============================================================

-- THE GUARD. A client may set no import column, and a client's file row
-- names only a file in its own folder. Before this, any coach or sender
-- could point a lesson_media row at another family's file and read it
-- through "a file from a lesson you can see". Not security definer: it
-- raises only on a client's bad path; definer functions and the service
-- key pass straight through.
create or replace function public.trg_import_guard() returns trigger language plpgsql set search_path = '' as $fn$
begin
  if current_user not in ('authenticated','anon') then return new; end if;   -- definer functions and the service key pass
  if tg_table_name = 'lessons' then
    if tg_op = 'INSERT' then new.import_id := null; new.import_key := null;
    else new.import_id := old.import_id; new.import_key := old.import_key; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then new.import_id := null; new.import_hash := null;
  else new.import_id := old.import_id; new.import_hash := old.import_hash; end if;
  if (tg_op = 'INSERT' or new.storage_path is distinct from old.storage_path)
     and split_part(coalesce(new.storage_path,''), '/', 1) is distinct from auth.uid()::text then
    raise exception 'A file outside your folder';
  end if;
  return new;
end $fn$;
drop trigger if exists lessons_import_guard on public.lessons;
create trigger lessons_import_guard before insert or update on public.lessons for each row execute function public.trg_import_guard();
drop trigger if exists lesson_media_import_guard on public.lesson_media;
create trigger lesson_media_import_guard before insert or update on public.lesson_media for each row execute function public.trg_import_guard();

-- any removal of an imported file's row, by any route — Remove, a lesson
-- deleted, a cascade, Mark it up replacing an original — wakes the sweep
-- for its batch
create or replace function public.trg_import_media_gone() returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if old.storage_path ~ '^import/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then
    update public.lesson_imports set touched_at = now() where id = split_part(old.storage_path, '/', 2)::uuid;
  end if;
  return old;
exception when others then return old;
end $fn$;
drop trigger if exists lesson_media_import_gone on public.lesson_media;
create trigger lesson_media_import_gone after delete on public.lesson_media for each row execute function public.trg_import_media_gone();

-- WHO MAY IMPORT FOR A PLAYER, by a current relationship only: their
-- coach ('coach'); the adult player themselves ('player') or an adult who
-- looks after a junior now ('adult'), each only once the coach has
-- switched on Imports from players. A junior never. Internal.
create or replace function public.import_may(p_player uuid) returns text
language plpgsql stable security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); coach uuid;
begin
  if me is null or p_player is null or public.is_junior() then return null; end if;
  -- any of the player's coaches imports for them (11 December); the
  -- player's own import, and an adult's for a junior, go to the first of
  -- their coaches, with that coach's yes
  if p_player <> me and public.is_coach_of(p_player, me) then return 'coach'; end if;
  coach := public.coach_of(p_player);
  if coach is null then return null; end if;
  if coach = me then return case when p_player <> me then 'coach' end; end if;
  if not coalesce((select pr.player_imports from public.preferences pr where pr.id = coach), false) then return null; end if;
  if p_player = me then return 'player'; end if;
  if p_player in (select public.my_family_ids()) then return 'adult'; end if;
  return null;
end $fn$;
revoke all on function public.import_may(uuid) from public, anon, authenticated;

-- everyone this person may import for, and as what: the app draws Import
-- only when this is not empty
create or replace function public.import_targets() returns table (player_id uuid, role text)
language sql stable security definer set search_path = '' as $fn$
  select x.id, public.import_may(x.id) from (
    select m from public.my_player_ids() as m
    union select auth.uid()
    union select m from public.my_family_ids() as m) x(id)
  where public.import_may(x.id) is not null $fn$;

-- the storage policies' question: is this folder the caller's own batch, still filling?
create or replace function public.import_upload_ok(p_folder text) returns boolean
language sql stable security definer set search_path = '' as $fn$
  select case when p_folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then exists (select 1 from public.lesson_imports b
                 where b.id = p_folder::uuid and b.imported_by = auth.uid() and b.status = 'adding')
    else false end $fn$;

-- the restrictive policy's question: is this lesson's import still filling, and somebody else's?
create or replace function public.import_held(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $fn$
  select exists (select 1 from public.lesson_imports b
                 where b.id = p_id and b.status = 'adding' and b.imported_by is distinct from auth.uid()) $fn$;

-- "Mar 2025 – Nov 2026", or one month alone
create or replace function public.import_span(d1 date, d2 date) returns text language sql immutable set search_path = '' as $fn$
  select case when d1 is null then ''
              when to_char(d1,'Mon YYYY') = to_char(d2,'Mon YYYY') then to_char(d1,'Mon YYYY')
              else to_char(d1,'Mon YYYY') || ' – ' || to_char(d2,'Mon YYYY') end $fn$;

-- BEGIN: the phone's batch id for one player, opened, or touched again on
-- a resume. Answers the batch's state and the player's room under 600.
create or replace function public.import_begin(p_id uuid, p_player uuid, p_sport text, p_source text default 'whatsapp')
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); b public.lesson_imports%rowtype; held int;
begin
  if p_id is null then return null; end if;
  if me is null then raise exception 'Sign in first'; end if;
  if public.import_may(p_player) is null then raise exception 'Not yours to import'; end if;
  if p_sport is null or p_sport not in ('golf','tennis','rowing','squash','padel','equestrian') then raise exception 'Unknown sport'; end if;
  if coalesce(p_source,'whatsapp') <> 'whatsapp' then raise exception 'Unknown source'; end if;
  select count(*) into held from public.lessons x where x.player_id = p_player and x.import_id is not null;
  insert into public.lesson_imports (id, coach_id, player_id, imported_by, source, sport)
  values (p_id, case when public.is_coach_of(p_player, me) then me else public.coach_of(p_player) end, p_player, me, 'whatsapp', p_sport)
  on conflict (id) do nothing;
  update public.lesson_imports set touched_at = now() where id = p_id and status = 'adding' and imported_by = me;
  select * into b from public.lesson_imports where id = p_id;
  if b.imported_by is distinct from me or b.player_id <> p_player then raise exception 'Not your import'; end if;
  return jsonb_build_object('status', b.status, 'lessons', b.lessons, 'room', greatest(600 - held, 0));
end $fn$;

-- THE WRITE: a wave of whole lessons (every file already uploaded), then
-- done. What it guarantees beyond the plain policies:
--   the caller is the batch's importer, and still the player's coach, the
--     adult player, or an adult for their junior — with the coach's switch
--     on for anyone but the coach; the batch's coach still coaches them;
--   every area is the sport's own label, or "Lesson" or "Practice";
--   every path is in this batch's folder, has a random name, and has an
--     uploaded object behind it (where this database can see storage);
--   sent_by is the importer for a non-coach, and the player on a practice day;
--   no drills, tips, messages, attendees or bookings are written;
--   a wave is idempotent: a day already imported is skipped, or given only
--     the files whose hash it does not have — never overwritten;
--   one imported lesson per player per day, ever, keyed by the server.
-- Called with nothing it answers null and raises nothing: the app's probe.
create or replace function public.import_lessons(p_id uuid, p_lessons jsonb, p_done boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  me uuid := auth.uid(); b public.lesson_imports%rowtype; r text;
  arr jsonb := coalesce(p_lessons, '[]'::jsonb); l jsonb; f jsonb; part text;
  lid uuid; d date; k text; knd text; st text; nf int; there boolean; tip text;
  n_l int := 0; n_f int := 0; out jsonb := '[]'::jsonb;
  has_storage boolean := to_regclass('storage.objects') is not null;
  today date := (now() at time zone 'Europe/Dublin')::date;
  pathre text := '^import/' || coalesce(p_id::text,'') ||
    '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|m4v|mov|3gp|jpg|jpeg|png|webp|opus|ogg|m4a|mp3|aac)$';
begin
  if p_id is null then return null; end if;                                    -- the hook's probe
  if me is null then raise exception 'Sign in first'; end if;
  select * into b from public.lesson_imports where id = p_id for update;
  if b.id is null or b.imported_by is distinct from me then raise exception 'Not your import'; end if;
  if b.status = 'removed' then raise exception 'That import was removed'; end if;
  if b.status = 'done' then return jsonb_build_object('status','done','total',b.lessons,'lessons','[]'::jsonb); end if;
  r := public.import_may(b.player_id);
  if r is null then raise exception 'Not yours to import'; end if;
  if not public.is_coach_of(b.player_id, b.coach_id) then
    raise exception '% is with another coach now', public.first_name_of(b.player_id); end if;
  if jsonb_typeof(arr) <> 'array' then raise exception 'Nothing to import'; end if;
  if jsonb_array_length(arr) > 50 then raise exception 'Too many lessons at once'; end if;
  if (select coalesce(sum(jsonb_array_length(coalesce(x->'files','[]'::jsonb))),0) from jsonb_array_elements(arr) x) > 600
    then raise exception 'Too many files at once'; end if;
  if (select count(*) from public.lessons x where x.player_id = b.player_id and x.import_id is not null)
     + jsonb_array_length(arr) > 600 then raise exception 'Too many lessons'; end if;

  for l in select * from jsonb_array_elements(arr) loop
    d := (l->>'day')::date; knd := coalesce(l->>'kind','private'); lid := null;
    if d is null or d < date '2009-01-01' or d > today then raise exception 'A lesson needs a day'; end if;
    if knd not in ('private','practice') then raise exception 'Unknown kind'; end if;
    if coalesce(btrim(l->>'focus'),'') = '' then raise exception 'A lesson needs an area'; end if;
    if length(coalesce(l->>'note','')) > 4000 then raise exception 'Too long'; end if;
    if jsonb_array_length(coalesce(l->'files','[]'::jsonb)) > 200 then raise exception 'Too many files on one day'; end if;
    foreach part in array string_to_array(btrim(l->>'focus'), ' · ') loop
      if part not in ('Lesson','Practice')
         and not exists (select 1 from public.import_areas a where a.sport = b.sport and a.label = part)
        then raise exception 'Unknown area'; end if;
    end loop;
    k := encode(sha256(convert_to('nosca-import|' || b.coach_id::text || '|' || b.player_id::text || '|' || d::text, 'UTF8')), 'hex');
    insert into public.lessons (coach_id, player_id, kind, focus, subs, notes, lesson_date, unread, rating_requested,
                                sent_by, created_at, import_id, import_key)
    values (b.coach_id, b.player_id, knd, btrim(l->>'focus'), '{}', nullif(btrim(l->>'note'),''), d, false, false,
            case when knd = 'practice' then b.player_id when r = 'coach' then null else me end,
            least(coalesce((l->>'at')::timestamptz, d::timestamp at time zone 'Europe/Dublin'), now()), p_id, k)
    on conflict (import_key) where import_key is not null do nothing
    returning id into lid;
    if lid is not null then
      st := 'added'; n_l := n_l + 1;
    elsif coalesce((l->>'add')::boolean, false) then
      select x.id into lid from public.lessons x where x.import_key = k; st := 'appended';
    else
      out := out || jsonb_build_object('day', d, 'state', 'skipped'); continue;
    end if;
    nf := 0;
    for f in select * from jsonb_array_elements(coalesce(l->'files','[]'::jsonb)) loop
      if coalesce(f->>'kind','') not in ('video','photo','audio') then raise exception 'Unknown file kind'; end if;
      if coalesce(f->>'path','') !~ pathre then raise exception 'A file outside this import'; end if;
      if coalesce(f->>'hash','') !~ '^[0-9a-f]{64}$' then raise exception 'A file needs its hash'; end if;
      if has_storage then
        execute 'select exists (select 1 from storage.objects o where o.bucket_id = $1 and o.name = $2)'
          into there using 'media', f->>'path';
        if not there then raise exception 'A file that isn''t uploaded'; end if;
      end if;
      continue when exists (select 1 from public.lesson_media m where m.lesson_id = lid and m.import_hash = f->>'hash');
      insert into public.lesson_media (lesson_id, kind, storage_path, created_at, import_id, import_hash, transcript)
      values (lid, f->>'kind', f->>'path', least(coalesce((f->>'at')::timestamptz, now()), now()), p_id, f->>'hash',
              case when f->>'kind' = 'audio' then nullif(left(btrim(coalesce(f->>'text','')), 4000), '') end);
      nf := nf + 1;
    end loop;
    -- the coach's tip from that day: a tip of its own on a lesson newly added, never said twice
    tip := left(btrim(coalesce(l->>'tip','')), 600);
    if st = 'added' and knd = 'private' and tip <> '' then
      insert into public.tips (coach_id, player_id, title, body, created_at, lesson_id)
      values (b.coach_id, b.player_id,
              case when length(tip) <= 140 then tip else regexp_replace(left(tip, 137), '\s+\S*$', '') || '…' end,
              case when length(tip) > 140 then tip end,
              least(coalesce((l->>'at')::timestamptz, d::timestamp at time zone 'Europe/Dublin'), now()), lid);
    end if;
    n_f := n_f + nf;
    out := out || jsonb_build_object('day', d, 'id', lid, 'state', st, 'files', nf);
  end loop;

  -- the days the import touched: its own lessons, and the lessons an
  -- earlier import made that this one only added files to
  update public.lesson_imports set lessons = lessons + n_l, files = files + n_f, touched_at = now(),
    first_day = (select min(x.lesson_date) from public.lessons x where x.import_id = p_id
                   or x.id in (select m.lesson_id from public.lesson_media m where m.import_id = p_id)),
    last_day  = (select max(x.lesson_date) from public.lessons x where x.import_id = p_id
                   or x.id in (select m.lesson_id from public.lesson_media m where m.import_id = p_id))
  where id = p_id returning * into b;
  if coalesce(p_done, false) then
    update public.lesson_imports
      set status = case when b.lessons + b.files > 0 then 'done' else 'removed' end,     -- 'done' sends the one notice
          done_at = now(), touched_at = now()
    where id = p_id returning * into b;
  end if;
  return jsonb_build_object('status', b.status, 'total', b.lessons, 'lessons', out);
end $fn$;

-- REMOVING: the whole batch, or one lesson of it. Rights follow a current
-- relationship: the batch's coach; the player if an adult, or a junior of
-- sixteen and over by date of birth; an adult who looks after the player
-- now; the importer of a batch still filling (Stop). Files are not
-- touched here: the rows go, and the sweep deletes what no row names.
create or replace function public.undo_import(p_id uuid, p_lesson uuid default null)
returns int language plpgsql security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); b public.lesson_imports%rowtype; n int := 0; dob date;
begin
  if p_id is null then return null; end if;
  if me is null then raise exception 'Sign in first'; end if;
  select * into b from public.lesson_imports where id = p_id for update;
  if b.id is null or b.status = 'removed' then return 0; end if;
  select p.date_of_birth into dob from public.profiles p where p.id = me;
  if not (me = b.coach_id
          or (me = b.player_id and (not public.is_junior()
               or (dob is not null and dob <= ((now() at time zone 'Europe/Dublin')::date - interval '16 years'))))
          or b.player_id in (select public.my_family_ids())
          or (b.status = 'adding' and me = b.imported_by))
    then raise exception 'Not yours to remove'; end if;
  if p_lesson is not null then
    delete from public.lessons where id = p_lesson and import_id = p_id;        -- its media cascade
    get diagnostics n = row_count;
    update public.lesson_imports set lessons = greatest(lessons - n, 0), touched_at = now(),
      status     = case when lessons - n <= 0 then 'removed' else status end,
      removed_by = case when lessons - n <= 0 then me else removed_by end
    where id = p_id;
    return n;
  end if;
  delete from public.lessons where import_id = p_id;
  get diagnostics n = row_count;
  delete from public.lesson_media where import_id = p_id;                       -- files it added to other lessons
  update public.lesson_imports set status = 'removed', removed_by = me, touched_at = now() where id = p_id;
  return n;
end $fn$;

-- THE ONE NOTIFICATION, AND THE REMOVAL NOTICE, in the same transaction
-- as the status change. Zero per lesson and per file, at any delay; one
-- per recipient when an import becomes done — the coach, the player and
-- every adult of a junior, never the importer; a finished import removed
-- tells everyone told, the importer too, except the remover. Kind lesson.
create or replace function public.trg_lesson_imports_notify()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare a uuid; n text; span text; newest uuid; dl jsonb; df jsonb; child text; pl text;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status = 'removed' then
    if old.status <> 'done' then return new; end if;                           -- nobody could read it yet
    n := case when old.lessons > 0 then old.lessons || case when old.lessons = 1 then ' imported lesson' else ' imported lessons' end
              else old.files || case when old.files = 1 then ' imported file' else ' imported files' end end;
    span := nullif(public.import_span(old.first_day, old.last_day), '');
    for a in select distinct x from (select new.coach_id union select new.player_id
                                     union select public.adults_for(new.player_id)) t(x)
             where x is not null and x is distinct from new.removed_by loop
      perform public.notify(a, 'lesson', public.name_of(new.removed_by) || ' removed ' || n, span,
        case when a = new.coach_id then jsonb_build_object('screen','player','id',new.player_id)
             when a = new.player_id then jsonb_build_object('screen','home')
             else jsonb_build_object('screen','family','id',new.player_id) end);
    end loop;
    return new;
  end if;
  if new.status <> 'done' or new.lessons + new.files < 1 then return new; end if;
  n := case when new.lessons > 0 then new.lessons || case when new.lessons = 1 then ' lesson' else ' lessons' end
            else new.files || case when new.files = 1 then ' file' else ' files' end end;
  span := public.import_span(new.first_day, new.last_day);
  select x.id into newest from public.lessons x
   where x.import_id = new.id or x.id in (select m.lesson_id from public.lesson_media m where m.import_id = new.id)
   order by x.lesson_date desc, x.created_at desc limit 1;
  dl := case when newest is null then jsonb_build_object('screen','home')
             else jsonb_build_object('screen','lesson','id',newest,'import',new.id) end;
  df := jsonb_build_object('screen','family','id',newest,'import',new.id);
  child := public.first_name_of(new.player_id); pl := public.name_of(new.player_id);
  if new.coach_id is distinct from new.imported_by then
    perform public.notify(new.coach_id, 'lesson',
      case when new.imported_by = new.player_id then pl || ' imported ' || n else n || ' imported for ' || pl end,
      case when new.imported_by = new.player_id then nullif(span, '') else concat_ws(' · ', public.name_of(new.imported_by), nullif(span, '')) end, dl);
  end if;
  if new.player_id is distinct from new.imported_by then
    perform public.notify(new.player_id, 'lesson', n || ' imported', concat_ws(' · ', nullif(span, ''), public.name_of(new.imported_by)), dl);
  end if;
  for a in select public.adults_for(new.player_id) loop
    if a is distinct from new.imported_by then
      perform public.notify(a, 'lesson', child || '''s lessons imported', concat_ws(' · ', n, nullif(span, '')), df);
    end if;
  end loop;
  return new;
exception when others then return new;
end $fn$;
drop trigger if exists lesson_imports_notify on public.lesson_imports;
create trigger lesson_imports_notify after update of status on public.lesson_imports
  for each row execute function public.trg_lesson_imports_notify();

-- THE GATE: the sorting function calls it AS THE USER, before every call
-- it pays for — 600 day-requests a person an Ireland day, 3,000 across
-- everyone. A client calling it directly can only spend its own 600, and
-- only while it is an import target.
create or replace function public.import_gate(p_player uuid) returns text
language plpgsql security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); d date := (now() at time zone 'Europe/Dublin')::date; ok int;
begin
  if me is null or public.import_may(p_player) is null then return 'no'; end if;
  -- 2,000 a person a day and 10,000 for everyone (they were 600 and 3,000) since 29 November: a voice note
  -- written down is asked here too, and a club's group chat holds more voice notes than days
  insert into public.import_usage_total (day, used) values (d, 1)
  on conflict (day) do update set used = public.import_usage_total.used + 1 where public.import_usage_total.used < 10000
  returning 1 into ok;
  if ok is null then return 'over'; end if;
  ok := null;
  insert into public.import_usage (user_id, day, used) values (me, d, 1)
  on conflict (user_id, day) do update set used = public.import_usage.used + 1 where public.import_usage.used < 2000
  returning 1 into ok;
  if ok is null then update public.import_usage_total set used = used - 1 where day = d; return 'over'; end if;
  return 'ok';
end $fn$;

-- THE SWEEP'S CALLS (the service key only; netlify/functions/import-sweep.mjs).
-- Storage is never deleted from SQL: the Storage API is the one way.
-- import_swept runs last in a pass, after touched_at was last set, so a
-- later touch makes the batch due again.
create or replace function public.import_sweep_due() returns table (id uuid, status text)
language sql stable security definer set search_path = '' as $fn$
  select b.id, b.status from public.lesson_imports b
  where (b.status in ('done','removed') and (b.swept_at is null or b.swept_at < b.touched_at))
     or (b.status = 'adding' and b.touched_at < now() - interval '7 days')
  order by b.touched_at limit 20 $fn$;
create or replace function public.import_expire(p_id uuid) returns text
language sql security definer set search_path = '' as $fn$
  update public.lesson_imports
     set status = case when lessons + files > 0 then 'done' else 'removed' end, done_at = now(), touched_at = now()
   where id = p_id and status = 'adding' and touched_at < now() - interval '7 days'
  returning status $fn$;
create or replace function public.import_refs(p_id uuid) returns setof text
language sql stable security definer set search_path = '' as $fn$
  select m.storage_path from public.lesson_media m where m.storage_path like 'import/' || p_id::text || '/%' $fn$;
create or replace function public.import_swept(p_id uuid) returns void
language sql security definer set search_path = '' as $fn$
  update public.lesson_imports set swept_at = now() where id = p_id;
  delete from public.lesson_imports b where b.id = p_id and b.status = 'removed'
    and not exists (select 1 from public.lesson_media m where m.storage_path like 'import/' || p_id::text || '/%') $fn$;
-- EVERY FILE NO ROW NAMES (11 December, the design's part 3). The sweep's
-- second pass lists every account's folder in both buckets, and an import
-- folder whose batch row has gone, and asks these two before it deletes
-- anything. sweep_named hands back the paths a row still names: in
-- "media" a lesson_media.storage_path, or for a .jpg the clip or photo it
-- is the poster of; in "avatars" a profile's avatar_path. sweep_batches
-- hands back the batch ids that still have a row — those folders are the
-- first pass's. Whatever comes back is kept; only what does not, and is
-- two days old, is deleted, through the Storage API.
create or replace function public.sweep_named(p_bucket text, p_paths text[]) returns setof text
language sql stable security definer set search_path = '' as $fn$
  select u.p from unnest(coalesce(p_paths, '{}'::text[])) as u(p)
  where (p_bucket = 'media'
         and (exists (select 1 from public.lesson_media m where m.storage_path = u.p)
              or (u.p like '%.jpg' and exists (select 1 from public.lesson_media m where m.storage_path = left(u.p, -4)))))
     or (p_bucket = 'avatars' and exists (select 1 from public.profiles pr where pr.avatar_path = u.p)) $fn$;
create or replace function public.sweep_batches(p_ids text[]) returns setof text
language sql stable security definer set search_path = '' as $fn$
  select u.i from unnest(coalesce(p_ids, '{}'::text[])) as u(i)
  where exists (select 1 from public.lesson_imports b where b.id::text = u.i) $fn$;

revoke all on function public.import_targets(), public.import_upload_ok(text), public.import_held(uuid),
  public.import_begin(uuid, uuid, text, text), public.import_lessons(uuid, jsonb, boolean),
  public.undo_import(uuid, uuid), public.import_gate(uuid) from public, anon;
grant execute on function public.import_targets(), public.import_upload_ok(text), public.import_held(uuid),
  public.import_begin(uuid, uuid, text, text), public.import_lessons(uuid, jsonb, boolean),
  public.undo_import(uuid, uuid), public.import_gate(uuid) to authenticated;
revoke all on function public.import_sweep_due(), public.import_expire(uuid), public.import_refs(uuid),
  public.import_swept(uuid), public.sweep_named(text, text[]), public.sweep_batches(text[]) from public, anon, authenticated;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.import_sweep_due(), public.import_expire(uuid), public.import_refs(uuid),
      public.import_swept(uuid), public.sweep_named(text, text[]), public.sweep_batches(text[]) to service_role;
  end if;
end $g$;


-- ============================================================
-- 10d · GROWING UP: SIXTEEN AND EIGHTEEN (11 December)
--
-- docs/plans/2026-12-11-growing-up-and-parting.md, part 1. The founder:
-- "when they turn 16, they begin to get more controls … a month before,
-- they get told … your parent needs to accept this … when they become 18,
-- they move on to the adult account … a very, very comprehensive transfer
-- method so that it is all done seamlessly."
--
-- 18 is the law (Age of Majority Act 1985); 16 is Ireland's convention
-- (Data Protection Act 2018 s.31), a choice Nosca makes. From the sixteenth
-- birthday, once ONE adult of the family has said yes, a junior asks for a
-- lesson, asks to move one, answers Not going, messages their coaches and
-- sends a clip (manages_self_of, section 7); the adults keep reading
-- everything until 18, and are still told of the coach's lines. Silence is
-- never a yes; Not yet is the junior's to ask again after thirty days; any
-- adult switches it off. On the eighteenth birthday the account is the
-- person's alone (graduate, below): nobody's yes, and nobody can stop it.
--
-- Every notice here is kind 'growing' and carries the junior (data.kid);
-- the hourly job's carry their milestone (data.age) too, so each goes
-- once. A junior's own land on their account (the profile pill's sheet,
-- where their card is), an adult's on Family, a coach's on the player's
-- file.
-- ============================================================

-- the day somebody born on p_dob turns p_years, by the rule junior_by()
-- keeps: a 29 February birthday is 1 March in the other years
create or replace function public.growing_day(p_dob date, p_years integer)
returns date language sql immutable set search_path = ''
as $fn$
  select case when p_dob is null then null
              when (p_dob + make_interval(years => p_years))::date - make_interval(years => p_years) < p_dob
                then (p_dob + make_interval(years => p_years))::date + 1
              else (p_dob + make_interval(years => p_years))::date end;
$fn$;

-- every coach a player has (player_coaches, and the first on their own row)
create or replace function public.growing_coaches(p_player uuid)
returns setof uuid language sql stable security definer set search_path = ''
as $fn$
  select pc.coach_id from public.player_coaches pc where pc.player_id = p_player
  union
  select p.coach_id from public.profiles p where p.id = p_player and p.coach_id is not null;
$fn$;

-- first names as a sentence says them: "Orla", "Orla and Dara", "Orla, Dara and Seán"
create or replace function public.growing_names(p_ids uuid[])
returns text language sql stable security definer set search_path = ''
as $fn$
  with n as (select public.first_name_of(x) as f, ord from unnest(p_ids) with ordinality as u(x, ord))
  select case when count(*) = 0 then null
              when count(*) = 1 then min(f)
              else string_agg(f, ', ' order by ord) filter (where ord < (select max(ord) from n))
                   || ' and ' || (select f from n order by ord desc limit 1) end
  from n;
$fn$;

-- One notice of this part. With a milestone (p_age) it is written once per
-- person and junior: the job runs every hour, and a run said twice tells
-- nobody twice. Returns whether it wrote one.
create or replace function public.growing_tell(p_user uuid, p_title text, p_body text, p_kid uuid, p_screen text, p_age text default null)
returns boolean language plpgsql security definer set search_path = '' as $fn$
begin
  if p_user is null then return false; end if;
  if p_age is not null and exists (select 1 from public.notifications x
                                    where x.user_id = p_user and x.kind = 'growing'
                                      and x.data->>'kid' = p_kid::text and x.data->>'age' = p_age) then
    return false;
  end if;
  perform public.notify(p_user, 'growing', p_title, p_body,
    jsonb_strip_nulls(jsonb_build_object('screen', p_screen, 'kid', p_kid, 'age', p_age,
                                         'id', case when p_screen = 'player' then p_kid end)));
  return true;
end $fn$;
revoke all on function public.growing_day(date, integer), public.growing_coaches(uuid), public.growing_names(uuid[]),
  public.growing_tell(uuid, text, text, uuid, text, text) from public, anon, authenticated;

-- ---------- the date of birth is the adults' ----------
-- A junior no longer changes their own (a fifteen-year-old could set a date
-- that made them 18 tomorrow): an adult of the family does, through
-- set_junior_birthday() below. Like the roster guard this looks only at a
-- client's own write — the functions here, the SQL editor and the service
-- key pass. 42501, so PostgREST answers 403 with the sentence.
create or replace function public.trg_profiles_dob_guard() returns trigger language plpgsql set search_path = '' as $fn$
begin
  if current_user = 'authenticated'
     and new.date_of_birth is distinct from old.date_of_birth
     and public.junior_by(old.role, old.account_type, old.date_of_birth) then
    raise exception 'A parent changes a junior''s date of birth.' using errcode = '42501';
  end if;
  return new;
end $fn$;
drop trigger if exists profiles_dob_guard on public.profiles;
create trigger profiles_dob_guard before update of date_of_birth on public.profiles
  for each row execute function public.trg_profiles_dob_guard();

-- ---------- a message keeps its sender's name ----------
-- messages.sender_name (section 1), written here as each line is: whatever
-- the client sent in it is replaced. A parent's line in a junior's thread
-- keeps "Orla" after the junior turns 18, when the coach and the graduate
-- may no longer read that parent's row. The lines written before this are
-- named once, below; every run after finds none to name.
create or replace function public.trg_messages_sender_name() returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  new.sender_name := (select p.name from public.profiles p where p.id = new.sender_id);
  return new;
exception when others then
  return new;
end $fn$;
drop trigger if exists messages_sender_name on public.messages;
create trigger messages_sender_name before insert on public.messages
  for each row execute function public.trg_messages_sender_name();
update public.messages m set sender_name = p.name
  from public.profiles p where p.id = m.sender_id and m.sender_name is null;

-- ---------- an adult answers the sixteen step ----------
-- One adult is enough, and every other adult and the junior are told who
-- answered. Yes: the step is on from the sixteenth birthday (on at once
-- once it has come, the coaches then told). No: Not yet while it is off —
-- once for each time the junior asks — or, once it is on, the switch off
-- (the coaches told where it had taken effect). Said twice, told once. Asked
-- with no junior it answers null and raises nothing: the app's probe.
-- Returns where the step now stands: allowed · not yet · off.
create or replace function public.answer_self_step(p_junior uuid, p_yes boolean)
returns text language plpgsql security definer set search_path = '' as $fn$
declare
  me uuid := auth.uid();
  j public.profiles%rowtype;
  today date := public.irish_today();
  sixteen date; was boolean; on_day boolean; who text; kid text; a uuid; c uuid;
begin
  if p_junior is null then return null; end if;
  if me is null then raise exception 'You need to be signed in to do that.'; end if;
  if p_junior not in (select public.my_family_ids()) then
    raise exception 'Only an adult in the family can answer that.';
  end if;
  select * into j from public.profiles p where p.id = p_junior for update;
  kid := public.first_name_of(j.id); who := public.first_name_of(me);
  if j.date_of_birth is null then raise exception 'Add %''s date of birth first.', kid; end if;
  sixteen := public.growing_day(j.date_of_birth, 16);
  if today < sixteen - 30 then
    raise exception 'That can be answered from %.', public.nice_date(sixteen - 30);
  end if;
  was := j.self_ok_at is not null and (j.self_no_at is null or j.self_no_at < j.self_ok_at);
  on_day := today >= sixteen;
  if coalesce(p_yes, false) then
    if was then return 'allowed'; end if;
    update public.profiles set self_ok_at = now(), self_ok_by = me where id = j.id;
    perform public.growing_tell(j.id, who || ' allowed booking and messages',
      case when not on_day then 'From ' || public.nice_date(sixteen) end, j.id, 'account');
    for a in select public.adults_for(j.id) loop
      continue when a = me;
      perform public.growing_tell(a, who || ' allowed ' || kid || ' to book lessons and message the coach',
        case when not on_day then 'From ' || public.nice_date(sixteen) end, j.id, 'family');
    end loop;
    -- allowed on or after the day: the coaches, now (before it, the day's job tells them)
    if on_day then
      for c in select public.growing_coaches(j.id) loop
        perform public.growing_tell(c, public.name_of(j.id) || ' can message you now', kid || '''s parents still read the thread', j.id, 'player', '16');
      end loop;
    end if;
    return 'allowed';
  end if;
  if was then
    update public.profiles set self_no_at = now(), self_no_by = me where id = j.id;
    perform public.growing_tell(j.id, 'Booking and messages are with your parents again', who || ' switched it off', j.id, 'account');
    for a in select public.adults_for(j.id) loop
      continue when a = me;
      perform public.growing_tell(a, who || ' switched off ' || kid || '''s booking and messages', null, j.id, 'family');
    end loop;
    if on_day then
      for c in select public.growing_coaches(j.id) loop
        perform public.growing_tell(c, public.name_of(j.id) || '''s messages go through the parents again', null, j.id, 'player');
      end loop;
    end if;
    return 'off';
  end if;
  -- Not yet: once for each time it is asked (the first time, and each ask again)
  if j.self_no_at is not null and (j.self_asked_at is null or j.self_asked_at < j.self_no_at) then return 'not yet'; end if;
  update public.profiles set self_no_at = now(), self_no_by = me where id = j.id;
  perform public.growing_tell(j.id, who || ' said not yet', 'You can ask again from ' || public.nice_date(today + 30), j.id, 'account');
  for a in select public.adults_for(j.id) loop
    continue when a = me;
    perform public.growing_tell(a, who || ' said not yet for ' || kid, null, j.id, 'family');
  end loop;
  return 'not yet';
end $fn$;

-- ---------- the junior asks again ----------
-- After a Not yet (or a switch off), from its thirtieth day, once until it
-- is answered: the adults' card comes back, and each adult is told.
create or replace function public.ask_self_step()
returns boolean language plpgsql security definer set search_path = '' as $fn$
declare
  me uuid := auth.uid();
  j public.profiles%rowtype;
  today date := public.irish_today();
  sixteen date; again date; a uuid;
begin
  if me is null then raise exception 'You need to be signed in to do that.'; end if;
  select * into j from public.profiles p where p.id = me for update;
  if not found or j.date_of_birth is null or not public.junior_by(j.role, j.account_type, j.date_of_birth) then
    raise exception 'There is nothing to ask.';
  end if;
  sixteen := public.growing_day(j.date_of_birth, 16);
  if today < sixteen - 30 then raise exception 'You can ask from %.', public.nice_date(sixteen - 30); end if;
  if j.self_ok_at is not null and (j.self_no_at is null or j.self_no_at < j.self_ok_at) then
    raise exception 'A parent has said yes already.';
  end if;
  if j.self_no_at is null then raise exception 'Waiting for a parent to answer.'; end if;
  if j.self_asked_at is not null and j.self_asked_at > j.self_no_at then raise exception 'You''ve asked already.'; end if;
  again := (j.self_no_at at time zone 'Europe/Dublin')::date + 30;
  if today < again then raise exception 'You can ask again from %.', public.nice_date(again); end if;
  update public.profiles set self_asked_at = now() where id = me;
  for a in select public.adults_for(me) loop
    perform public.growing_tell(a, public.first_name_of(me) || ' asked to book lessons and message the coach', null, me, 'family');
  end loop;
  return true;
end $fn$;

-- ---------- an adult sets or corrects a junior's date of birth ----------
-- From the child's screen. Never in the future, and never across 18 either
-- way (a support job, as an adult's own date is). The junior and the other
-- adults are told it changed, never what it is. Asked with no junior it
-- answers null and raises nothing: the app's probe.
create or replace function public.set_junior_birthday(p_junior uuid, p_dob date)
returns date language plpgsql security definer set search_path = '' as $fn$
declare
  me uuid := auth.uid();
  j public.profiles%rowtype;
  who text; kid text; verb text; a uuid;
begin
  if p_junior is null then return null; end if;
  if me is null then raise exception 'You need to be signed in to do that.'; end if;
  if p_junior not in (select public.my_family_ids()) then
    raise exception 'Only an adult in the family can change that.';
  end if;
  if p_dob is null then raise exception 'Pick a date of birth.'; end if;
  if p_dob > public.irish_today() then raise exception 'A date of birth can''t be in the future.'; end if;
  select * into j from public.profiles p where p.id = p_junior for update;
  if not public.junior_by(j.role, j.account_type, p_dob) then
    raise exception 'A date of birth can''t move an account across 18 here. Contact us to change it.';
  end if;
  if j.date_of_birth is not distinct from p_dob then return p_dob; end if;
  update public.profiles set date_of_birth = p_dob where id = j.id;
  who := public.first_name_of(me); kid := public.first_name_of(j.id);
  verb := case when j.date_of_birth is null then ' added ' else ' changed ' end;
  perform public.growing_tell(j.id, who || verb || 'your date of birth', null, j.id, 'account');
  for a in select public.adults_for(j.id) loop
    continue when a = me;
    perform public.growing_tell(a, who || verb || kid || '''s date of birth', null, j.id, 'family');
  end loop;
  return p_dob;
end $fn$;

revoke all on function public.answer_self_step(uuid, boolean), public.ask_self_step(), public.set_junior_birthday(uuid, date) from public, anon;
grant execute on function public.answer_self_step(uuid, boolean), public.ask_self_step(), public.set_junior_birthday(uuid, date) to authenticated;

-- ---------- eighteen: the account is the person's alone ----------
-- For a player still marked junior who is 18 by the calendar, in one go:
--   1. the former adults' notices about them go — a notice carrying them
--      as data.kid, or one with no kid whose data.id is the graduate, a
--      lesson or booking of theirs, or a group lesson or booking they were
--      in whose title names them ("Saoirse's lesson logged", "New clip on
--      Volleys for Saoirse"), so a brother's or sister's notices stay;
--   2. account_type becomes adult;
--   3. they leave the family — here, never through leave_family(), which
--      keeps the last adult in a family with a junior; a family left with
--      nobody in it goes. They can rejoin with the code, on purpose: an
--      adult in a family looks after its juniors, and a graduate who stayed
--      would read a younger brother's lessons and thread;
--   4. the day's notices: the graduate, the former adults, the coaches.
-- Everything that was theirs stays theirs — the thread (a parent's lines
-- keep the parent's name, messages.sender_name), the bookings, imports,
-- Progress, Saved and their settings — and from now on only they are told.
create or replace function public.graduate(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $fn$
declare
  g public.profiles%rowtype;
  fam uuid; famword text; kid text; whole text; adults uuid[]; a uuid; c uuid; on_day boolean;
begin
  select * into g from public.profiles p where p.id = p_id for update;
  if not found or g.role <> 'player' or g.account_type is distinct from 'junior'
     or g.date_of_birth is null or public.junior_by(g.role, g.account_type, g.date_of_birth) then
    return false;
  end if;
  fam := g.family_id;
  adults := array(select p.id from public.profiles p
                   where fam is not null and p.family_id = fam and p.id <> g.id
                     and public.adult_by(p.role, p.account_type, p.date_of_birth)
                   order by p.created_at, p.id);
  kid := public.first_name_of(g.id); whole := public.name_of(g.id);
  on_day := public.growing_day(g.date_of_birth, 18) = public.irish_today();
  famword := (select coalesce(nullif(btrim(f.name), ''), public.first_name_of(f.created_by) || '''s family')
                from public.families f where f.id = fam);
  delete from public.notifications n
   where n.user_id = any (adults)
     and (n.data->>'kid' = g.id::text
          or (not (n.data ? 'kid')
              and (n.data->>'id' = g.id::text
                   or n.data->>'id' in (select l.id::text from public.lessons l where l.player_id = g.id)
                   or n.data->>'id' in (select b.id::text from public.bookings b where b.player_id = g.id)
                   or ((n.title like kid || '''s %' or n.title like '% for ' || kid)
                       and (n.data->>'id' in (select la.lesson_id::text from public.lesson_attendees la where la.player_id = g.id)
                            or n.data->>'id' in (select b.id::text from public.bookings b
                                                  where b.player_id is null and b.kind = 'group'
                                                    and g.id in (select public.group_members(b.coach_id, b.group_name))))))));
  update public.profiles set account_type = 'adult' where id = g.id;
  if fam is not null then
    update public.profiles set family_id = null where id = g.id;
    if not exists (select 1 from public.profiles where family_id = fam) then
      delete from public.families where id = fam;
    end if;
  end if;
  perform public.growing_tell(g.id, 'Your account is yours alone now',
    case when fam is not null then 'You''ve left ' || coalesce(famword, 'the family') || ' on Nosca' end, g.id, 'account', '18');
  foreach a in array adults loop
    perform public.growing_tell(a, kid || case when on_day then ' is 18 today' else ' is 18' end,
      kid || ' has left the family on Nosca', g.id, 'family', '18');
  end loop;
  for c in select public.growing_coaches(g.id) loop
    perform public.growing_tell(c, whole || case when on_day then ' is 18 today' else ' is 18' end,
      kid || ' books and messages you now', g.id, 'player', '18');
  end loop;
  return true;
end $fn$;
revoke all on function public.graduate(uuid) from public, anon, authenticated;

-- ---------- the hourly job: 16 and 18 ----------
-- It acts at nine in the morning by Ireland's clock. The date decides who
-- is a junior and the type follows it (a junior by the date alone, an older
-- account, is marked so, or the day they turn 18 would find nobody to tidy);
-- every player still marked junior who is 18 by the calendar graduates; and
-- each milestone's notice goes on its day, once (growing_tell):
--   30 days before 16   the junior, and each adult (while it is not allowed)
--    7 days before 16   each adult, while nobody has answered
--   the day             allowed: the junior, each adult, each coach;
--                       nobody answered: the junior and each adult
--   14 days after       each adult, while nobody has answered
--   30 days before 18   the junior and each adult
--    7 days before 18   the junior, each adult and each coach
-- Returns how many it wrote or tidied, so the test can count. p_hour is for
-- the test suite; the schedule passes nothing and the hour is now.
create or replace function public.age_steps(p_hour integer default null)
returns integer language plpgsql security definer set search_path = '' as $fn$
declare
  h integer := coalesce(p_hour, extract(hour from (now() at time zone 'Europe/Dublin'))::integer);
  today date := public.irish_today();
  r public.profiles%rowtype; a uuid; c uuid; n integer := 0;
  s16 date; s18 date; allowed boolean; answered boolean; kid text; whole text; adults uuid[]; names text;
begin
  if h <> 9 then return 0; end if;
  update public.profiles p set account_type = 'junior'
   where p.role = 'player' and p.date_of_birth is not null
     and p.date_of_birth > today - interval '18 years' and p.account_type is distinct from 'junior';
  for r in select * from public.profiles p
           where p.role = 'player' and p.account_type = 'junior' and p.date_of_birth is not null
             and p.date_of_birth <= today - interval '18 years' loop
    if public.graduate(r.id) then n := n + 1; end if;
  end loop;
  for r in select * from public.profiles p
           where p.role = 'player' and p.date_of_birth is not null
             and public.junior_by(p.role, p.account_type, p.date_of_birth)
             and today >= public.growing_day(p.date_of_birth, 16) - 30 loop
    s16 := public.growing_day(r.date_of_birth, 16); s18 := public.growing_day(r.date_of_birth, 18);
    allowed := r.self_ok_at is not null and (r.self_no_at is null or r.self_no_at < r.self_ok_at);
    answered := r.self_ok_at is not null or r.self_no_at is not null;
    kid := public.first_name_of(r.id); whole := public.name_of(r.id);
    adults := array(select public.adults_for(r.id));
    if today = s16 - 30 and not allowed then
      if public.growing_tell(r.id, 'You turn 16 on ' || public.nice_date(s16), 'A parent can then let you book lessons and message your coach', r.id, 'account', '16-30') then n := n + 1; end if;
      foreach a in array adults loop
        if public.growing_tell(a, kid || ' turns 16 on ' || public.nice_date(s16), kid || ' can then book lessons and message the coach, if you allow it', r.id, 'family', '16-30') then n := n + 1; end if;
      end loop;
    elsif today = s16 - 7 and not answered then
      foreach a in array adults loop
        if public.growing_tell(a, kid || ' turns 16 on ' || public.nice_date(s16), 'Nobody has answered yet', r.id, 'family', '16-7') then n := n + 1; end if;
      end loop;
    elsif today = s16 and allowed then
      names := public.growing_names(adults);
      if public.growing_tell(r.id, 'You can book lessons and message your coach now', case when names is not null then names || ' still see your lessons and messages' end, r.id, 'account', '16') then n := n + 1; end if;
      foreach a in array adults loop
        if public.growing_tell(a, kid || ' books lessons and messages the coach now', 'You still see everything until ' || kid || ' is 18', r.id, 'family', '16') then n := n + 1; end if;
      end loop;
      for c in select public.growing_coaches(r.id) loop
        if public.growing_tell(c, whole || ' can message you now', kid || '''s parents still read the thread', r.id, 'player', '16') then n := n + 1; end if;
      end loop;
    elsif today = s16 and not answered then
      if public.growing_tell(r.id, 'You''re 16 today', 'Waiting for a parent to answer', r.id, 'account', '16') then n := n + 1; end if;
      foreach a in array adults loop
        if public.growing_tell(a, kid || ' is 16 today', 'Nobody has answered yet', r.id, 'family', '16') then n := n + 1; end if;
      end loop;
    elsif today = s16 + 14 and not answered then
      foreach a in array adults loop
        if public.growing_tell(a, kid || ' is 16', 'Still waiting for an answer', r.id, 'family', '16+14') then n := n + 1; end if;
      end loop;
    elsif today = s18 - 30 or today = s18 - 7 then
      if public.growing_tell(r.id, 'Your account becomes yours alone on ' || public.nice_date(s18), 'Your parents stop seeing your lessons and messages then', r.id, 'account',
                             case when today = s18 - 30 then '18-30' else '18-7' end) then n := n + 1; end if;
      foreach a in array adults loop
        if public.growing_tell(a, kid || ' turns 18 on ' || public.nice_date(s18), kid || '''s lessons and messages stop showing to you then', r.id, 'family',
                               case when today = s18 - 30 then '18-30' else '18-7' end) then n := n + 1; end if;
      end loop;
      if today = s18 - 7 then
        for c in select public.growing_coaches(r.id) loop
          if public.growing_tell(c, whole || ' turns 18 on ' || public.nice_date(s18), kid || ' books and messages you from then', r.id, 'player', '18-7') then n := n + 1; end if;
        end loop;
      end if;
    end if;
  end loop;
  return n;
end $fn$;
revoke all on function public.age_steps(integer) from public, anon, authenticated;

-- the same hourly clock as the reminders; the function itself keeps to nine
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'nosca-age-steps';
  perform cron.schedule('nosca-age-steps', '0 * * * *', 'select public.age_steps()');
exception when others then
  raise notice 'pg_cron unavailable (%) — sixteen and eighteen wait for pg_cron', sqlerrm;
end $$;

-- ON THE RE-RUN: the date decides who is a junior and the type follows it,
-- and a junior already past 18 graduates at once, with the day's notices
-- (the adults of a 16- or 17-year-old find the card in the app at once).
-- A second run finds nobody.
do $grown$
declare r record;
begin
  update public.profiles p set account_type = 'junior'
   where p.role = 'player' and p.date_of_birth is not null
     and p.date_of_birth > public.irish_today() - interval '18 years' and p.account_type is distinct from 'junior';
  for r in select p.id from public.profiles p
           where p.role = 'player' and p.account_type = 'junior' and p.date_of_birth is not null
             and p.date_of_birth <= public.irish_today() - interval '18 years' loop
    perform public.graduate(r.id);
  end loop;
end
$grown$;


-- ============================================================
-- 11 · THE LESSONS VIEW
--
-- What the app reads instead of the lessons table: each lesson with
-- the day and month already formatted, how many files it carries,
-- who it was with, and the coach's name.
--
-- security_invoker matters. A view normally runs as the user who
-- created it — here the database owner, who is not subject to
-- row-level security — so a plain view would have handed every
-- lesson to everyone. With it, the view runs as the person reading
-- and the policies on lessons, profiles and lesson_media apply.
--
-- Dropped and recreated rather than replaced: "create or replace"
-- cannot reorder or remove a view's columns, and the shape here is
-- the one the app reads.
-- ============================================================
drop view if exists public.lessons_view;
create view public.lessons_view
with (security_invoker = true)
as
select
  l.id,
  l.coach_id,
  l.player_id,
  l.group_name,
  l.kind,
  l.focus,
  l.subs,
  l.notes,
  l.lesson_date,
  l.unread,
  l.rating_requested,
  l.sent_by,
  l.created_at,
  to_char(l.lesson_date, 'DD')          as d,
  upper(to_char(l.lesson_date, 'Mon'))  as m,
  coalesce(mc.videos, 0)::int           as videos,     -- clips only; a card that says "2 clips" means 2 clips
  coalesce(mc.photos, 0)::int           as photos,
  coalesce(mc.audio, 0)::int            as audio,      -- voice notes
  coalesce(mc.n, 0)::int                as media,      -- everything attached
  -- NAMES KEPT AFTER PARTING (11 December): the two names are joined off
  -- profiles under the reader's own policy, so once a player and a coach had
  -- parted their lessons came back naming nobody; past_name_of() hands back the
  -- name of somebody the reader has parted from, and nobody else's
  case when l.kind = 'group' then l.group_name else coalesce(p.name, public.past_name_of(l.player_id)) end as who,
  coalesce(c.name, public.past_name_of(l.coach_id)) as coach_name,
  -- DELETED FOR BOTH SIDES, AND THE COACH'S ASK (5 December). The app reads
  -- lessons here and nowhere else, and these two were written by
  -- lesson_delete() and lesson_delete_ask() without ever being read back:
  -- a lesson its player deleted stayed in the coach's app, and the coach's
  -- ask never reached the player's lesson page. A column the app reads off
  -- a lesson goes on this list in the same commit as the column.
  l.deleted_at,                                        -- gone from both apps since (lesson_delete), or null
  l.delete_asked_at,                                   -- the coach asked to delete it and the player has not answered
  l.import_id,                                         -- the import it came in by, or null
  l.import_key                                         -- the server's key for that player's day
from public.lessons l
left join public.profiles p on p.id = l.player_id
left join public.profiles c on c.id = l.coach_id
left join (
  select lesson_id,
         count(*)                               as n,
         count(*) filter (where kind = 'video') as videos,
         count(*) filter (where kind = 'photo') as photos,
         count(*) filter (where kind = 'audio') as audio
  from public.lesson_media
  group by lesson_id
) mc on mc.lesson_id = l.id;


-- ============================================================
-- 12 · WHO CAN SEE AND CHANGE WHAT
--
-- In short:
--   a coach     reads and writes their own rows, sees their players and
--               the people asking to join them
--   a player    sees their own rows, their coach and their family; may
--               request a booking, tick a drill, add a competition,
--               message, and review
--   an adult in a family sees everything of the juniors in it, and may
--               request a booking or message on their behalf
--   a junior    may not request or message themselves
--   anyone else nothing
--
-- Every policy is granted to the authenticated role only, so a request
-- with no sign-in never evaluates one. And no policy reads its own
-- table: anything that needs another person's row goes through the
-- functions in section 7.
-- ============================================================

-- ---------- start from nothing ----------
-- Every policy on these tables is dropped, whatever it was called. The
-- names changed with every earlier migration, and a single old one left
-- behind — the recursive profiles policy, say — is enough to break
-- every read. This file is the whole truth about policies.
do $drop$
declare
  p record;
begin
  for p in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'families', 'coach_requests', 'lessons', 'lesson_media', 'lesson_attendees',
                        'drills', 'tips', 'attendance_sessions', 'attendance_marks', 'bookings',
                        'competitions', 'recurring', 'preferences', 'messages', 'reviews',
                        'notifications', 'push_subscriptions', 'group_absences', 'player_coaches',
                        'lesson_imports', 'import_usage', 'import_usage_total', 'import_areas',
                        'access_codes', 'access_code_misses', 'family_requests', 'former_links', 'lesson_shares')
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end
$drop$;

alter table public.profiles            enable row level security;
alter table public.families            enable row level security;
alter table public.family_requests     enable row level security;
alter table public.coach_requests      enable row level security;
alter table public.notifications       enable row level security;
alter table public.push_subscriptions  enable row level security;
alter table public.lessons             enable row level security;
alter table public.lesson_media        enable row level security;
alter table public.lesson_attendees    enable row level security;
alter table public.drills              enable row level security;
alter table public.tips                enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_marks    enable row level security;
alter table public.bookings            enable row level security;
alter table public.competitions        enable row level security;
alter table public.recurring           enable row level security;
alter table public.preferences         enable row level security;
alter table public.messages            enable row level security;
alter table public.reviews             enable row level security;
alter table public.group_absences      enable row level security;
alter table public.player_coaches      enable row level security;
alter table public.lesson_imports      enable row level security;
alter table public.import_usage        enable row level security;
alter table public.import_usage_total  enable row level security;
alter table public.import_areas        enable row level security;
alter table public.access_codes        enable row level security;
alter table public.access_code_misses  enable row level security;
alter table public.former_links        enable row level security;
alter table public.lesson_shares       enable row level security;

-- ---------- table privileges ----------
-- Policies decide which rows; these decide which verbs. Nobody
-- reaches a table without signing in — the code lookups above (a
-- coach's, a family's, the pilot's) are the only thing the sign-up
-- screen needs. Profiles are created by the trigger and deleted through
-- delete_my_account(), never by the app directly.
grant usage on schema public to anon, authenticated;

revoke all on public.profiles, public.families, public.coach_requests, public.notifications,
              public.push_subscriptions, public.lessons, public.lesson_media, public.lesson_attendees, public.drills,
              public.tips, public.attendance_sessions, public.attendance_marks,
              public.bookings, public.competitions, public.recurring,
              public.preferences, public.messages, public.reviews, public.lessons_view, public.group_absences,
              public.player_coaches, public.lesson_imports, public.import_usage, public.import_usage_total, public.import_areas,
              public.access_codes, public.access_code_misses, public.family_requests, public.former_links, public.lesson_shares
  from anon;

-- A PERSON CHANGES THEIR OWN DETAILS, NEVER WHAT THEY ARE (5 December).
-- The right to update was the whole row's, and the policy below guarded
-- only the two links — so a signed-in player could write role = 'coach'
-- (with an invite code of their choosing) onto their own row in one
-- request, which no screen offers and the pilot's door (section 5b)
-- could not survive; and a junior could write themselves an adult the
-- same way, account_type and date of birth both. The right is now these
-- seven columns, the ones the app's own Account page writes. What a
-- person IS — role, account_type, invite_code, is_admin — and whom they
-- are linked to change only through this file's functions, which run as
-- the owner. A column added later is the person's to change only once
-- it is added to this line.
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (name, sport, date_of_birth, phone, club, avatar_path, bio) on public.profiles to authenticated;
-- families and requests change only through the functions in section 8;
-- notifications are written only by the triggers in section 10
revoke all on public.families, public.coach_requests, public.notifications from authenticated;
grant select on public.families, public.coach_requests to authenticated;
-- the family's door: an ask is written and answered only through section 8
revoke all on public.family_requests from authenticated;
grant select on public.family_requests to authenticated;
grant select, update, delete on public.notifications to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
-- a member out of one group lesson changes only through set_group_absence()
revoke all on public.group_absences from authenticated;
grant select on public.group_absences to authenticated;
-- a player's coaches change only through section 8's functions
revoke all on public.player_coaches from authenticated;
grant select on public.player_coaches to authenticated;
-- an ended link and a shared lesson change only through section 8's functions (11 December)
revoke all on public.former_links, public.lesson_shares from authenticated;
grant select on public.former_links, public.lesson_shares to authenticated;
-- an import changes only through the functions in section 10c; what
-- sorting has cost and the list of the sports' areas are the server's own,
-- read by nobody signed in (RLS on, no policy, no grant)
revoke all on public.lesson_imports, public.import_usage, public.import_usage_total, public.import_areas from authenticated;
grant select on public.lesson_imports to authenticated;
-- the pilot's access codes and the count of wrong guesses are the
-- database's own (section 5b): RLS on, no policy, no grant — the
-- founder's screen reads and writes them through its four functions
revoke all on public.access_codes, public.access_code_misses from authenticated;

grant select, insert, update, delete on
  public.lessons, public.lesson_media, public.lesson_attendees, public.drills, public.tips,
  public.attendance_sessions, public.attendance_marks, public.bookings,
  public.competitions, public.recurring, public.preferences,
  public.messages, public.reviews
  to authenticated;

-- A MESSAGE IS ITS SENDER'S WORDS (5 December). "messages: a recipient
-- marks it read" says which rows the other side may touch, and a policy
-- cannot say which columns: with the table's update granted whole, a
-- player could rewrite what the coach had written to them (and a coach a
-- parent's words) and the thread would show it as sent. Read is the one
-- thing that changes on a message, so it is the one column granted.
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

grant select on public.lessons_view to authenticated;

-- ---------- profiles ----------
create policy "profiles: the people you are linked to" on public.profiles
  for select to authenticated using (
    id = auth.uid()                                          -- yourself
    or coach_id = auth.uid()                                 -- your players
    or id in (select public.my_player_ids())                 -- each of your players (11 December)
    or id in (select public.my_coach_ids())                  -- your coaches
    or (family_id is not null
        and family_id = public.my_family_id())               -- your family
    or id in (select public.my_family_coach_ids())           -- who coaches the juniors you look after
    or id in (select public.my_players_guardian_ids())       -- who looks after your junior players
    or id in (select public.my_pending_coach_ids())          -- a coach you have asked to join
    or id in (select public.my_requesting_player_ids())      -- players asking to join you
    or id in (select public.my_family_requester_ids())       -- somebody asking to join your family, while you answer
  );

-- Your own row, and only the columns that are yours to change (the
-- grant above names them): the links (coach_id, family_id) move only
-- through the functions.
--
-- AND NOBODY EDITS THEMSELVES ACROSS EIGHTEEN (5 December). A date of
-- birth is the person's own to correct — the Account page offers it —
-- but is_junior_of() trusts it, so the change may not move the account
-- from under 18 to adult or the other way: a junior does not write an
-- adult's year and walk out of the junior rules, and an adult who
-- mistypes a child's year is not shut in them with no way back. The
-- calendar still does it by itself on an eighteenth birthday; a real
-- mistake across the line is put right in the SQL editor, by the owner.
-- is_junior() reads the row as it stands, the new row's own columns say
-- what it would be — by section 7's one rule, junior_by() (11 December:
-- the date first, then the choice). And since 11 December a junior does
-- not change their own date at all (trg_profiles_dob_guard, section 10d):
-- an adult of the family does, through set_junior_birthday().
create policy "profiles: change your own row" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid()
              and coach_id is not distinct from public.my_coach_id()
              and family_id is not distinct from public.my_family_id()
              and public.is_junior() = public.junior_by(role, account_type, date_of_birth));

-- ---------- families ----------
create policy "families: yours" on public.families
  for select to authenticated using (id = public.my_family_id());

-- ---------- family_requests ----------
-- An ask is read by the person who made it and by whoever answers for the
-- family (its adults: family_answerers). A junior with an adult in the
-- family reads none, and nobody else any.
create policy "family_requests: yours, and the asks you answer" on public.family_requests
  for select to authenticated using (person_id = auth.uid() or public.may_answer_family(family_id));

-- ---------- coach_requests ----------
create policy "coach_requests: ones you made or received" on public.coach_requests
  for select to authenticated using (player_id = auth.uid() or coach_id = auth.uid());

-- ---------- notifications ----------
create policy "notifications: yours" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications: mark your own read" on public.notifications
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications: clear your own" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

-- ---------- push_subscriptions ----------
create policy "push_subscriptions: your own devices" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- lessons ----------
-- A GROUP LESSON IS READ BY THE PEOPLE WHO WERE AT IT (5 December). This
-- policy used to hand every group lesson of a coach to every player of
-- that coach — and so, through lesson_media and the storage policy, its
-- note and its clips of other people's children — whether they were at
-- it or not. The app has only ever shown a player the lessons they were
-- marked at (lesson_attendees), so the reach was something no screen
-- used and anybody with their own sign-in could read. Now: the coach
-- who logged it, the people marked at it and a junior's adults
-- (my_lesson_ids), whoever coaches them today. A group lesson logged
-- before lesson_attendees existed names nobody and is its coach's alone,
-- as it already was on every screen.
create policy "lessons: yours, your family's, and the group lessons you were at" on public.lessons
  for select to authenticated using (
    coach_id = auth.uid()
    or player_id = auth.uid()
    or player_id in (select public.my_family_ids())
    -- a group lesson you were actually marked at stays yours even after
    -- you leave that coach
    or id in (select public.my_lesson_ids())
    -- an earlier lesson a player shared with you, their coach now (11
    -- December): read only — every write policy below asks coach_id = you
    or id in (select public.my_shared_lesson_ids())
  );

-- A COACH WRITES FOR THEIR OWN PLAYERS, AND NOBODY ELSE'S (5 December).
-- The rows a coach already has stay theirs to read and remove (using) —
-- bar what a player keeps once they have gone: a lesson with a player is
-- deleted only through the ask (11 December), and its files and its roll
-- come off only while that player is the coach's (12 December, below);
-- what may be written — a new row, or a change to an old one — must be
-- by a coach, and for one of that coach's players as the roster stands
-- now, or for no player at all (a group's lesson, whose people are the
-- rows of lesson_attendees, each checked the same way). is_coach() and
-- my_player() are section 7's. The same rule stands on every table a
-- coach writes below: lesson_media, lesson_attendees, drills, tips,
-- the registers, bookings, competitions and recurring.
create policy "lessons: the coach writes them" on public.lessons
  for insert to authenticated
  with check (coach_id = auth.uid()
              and (case when player_id is null then public.is_coach() else public.my_player(player_id) end));
create policy "lessons: the coach changes them" on public.lessons
  for update to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid()
              and (case when player_id is null then public.is_coach() else public.my_player(player_id) end));
-- A COACH CANNOT QUIETLY DELETE A PLAYER'S LESSON (11 December). This was
-- "for all", so a coach could delete outright any lesson they had written
-- — a former player's, a player's own practice or sent clip — and the
-- player was told nothing. A lesson with a player is deleted for both only
-- through the ask (lesson_delete_ask, the player's yes in lesson_delete, 29
-- November); a lesson with no player, a group's, is still its coach's to
-- delete. The app has asked first since 29 November, so nothing it does is
-- refused.
create policy "lessons: the coach deletes a group's" on public.lessons
  for delete to authenticated
  using (coach_id = auth.uid() and player_id is null);

-- A PLAYER SENDS A PRACTICE CLIP. The row is theirs to insert — for
-- themselves, or an adult's for a junior in their family — marked
-- sent_by and addressed to that player's own coach; the coach's policy
-- above then lets the coach work on it (Mark it up, a reply) like any
-- lesson of theirs. A player may not log a lesson any other way. A junior
-- sends a clip of their own from the sixteen step (manages_self, 11
-- December) and logs a practice at any age: the journal is their own.
create policy "lessons: a player sends a clip to their coach" on public.lessons
  for insert to authenticated with check (
    sent_by = auth.uid()
    and ((player_id = auth.uid() and (kind = 'practice' or public.manages_self()))
         or player_id in (select public.my_family_ids()))
    and coach_id is not null
    and public.is_coach_of(player_id, coach_id)
  );

-- AN IMPORT IS HELD UNTIL IT IS DONE. While a batch is still filling, its
-- lessons are read and written by the person importing it and nobody
-- else — the coach, the player and a junior's adults read them only once
-- the import is done and they have been told, once. Restrictive, so it
-- narrows every policy above and widens none; it asks lesson_imports
-- (through import_held, security definer), never lessons. lesson_media
-- and realtime follow through their own lessons subquery.
create policy "lessons: an import is held until it is done" on public.lessons
  as restrictive for all to authenticated
  using      (import_id is null or not public.import_held(import_id))
  with check (import_id is null or not public.import_held(import_id));

-- ---------- lesson_media ----------
-- Whether you may see a file follows from whether you may see its
-- lesson; the lessons policy is applied inside the subquery.
create policy "lesson_media: files of lessons you can see" on public.lesson_media
  for select to authenticated using (
    exists (select 1 from public.lessons l where l.id = lesson_id)
    -- an earlier lesson shared with you brings its files (the lessons policy
    -- says so too; said here as well so the reach is read where it is used)
    or lesson_id in (select public.my_shared_lesson_ids())
  );

-- a file goes onto a lesson only while its player is still the coach's:
-- a clip added to an old lesson is a new thing in front of that player.
-- AND COMES OFF ONE ONLY WHILE THEY ARE (12 December, the lifecycle
-- audit's 14th, the files under the lesson). The using was the coach's
-- alone, so once a player had left, their former coach could still delete
-- every file row of every lesson between them — a clip the player sent
-- among them — and the hourly sweep then took the files for good, with
-- nothing said: the lesson itself has been the player's to delete since 11
-- December, its files were not. Now a coach takes a file off a lesson
-- only while its player is theirs (Remove, Mark it up's take standing in
-- for the clip it was drawn on); a group's lesson is its coach's as before.
create policy "lesson_media: the lesson's coach writes them" on public.lesson_media
  for all to authenticated
  using      (exists (select 1 from public.lessons l where l.id = lesson_id and l.coach_id = auth.uid()
                       and (case when l.player_id is null then public.is_coach() else public.my_player(l.player_id) end)))
  with check (exists (select 1 from public.lessons l where l.id = lesson_id and l.coach_id = auth.uid()
                       and (case when l.player_id is null then public.is_coach() else public.my_player(l.player_id) end)));

-- the sender attaches the clip to the lesson they sent (the file itself
-- goes under their own folder in the media bucket, as every upload does)
-- — while it is still theirs to send: the player is them (a junior from
-- the sixteen step) or a junior they look after, and the lesson's coach is
-- still that player's coach
create policy "lesson_media: the sender attaches their clip" on public.lesson_media
  for insert to authenticated with check (
    exists (select 1 from public.lessons l where l.id = lesson_id and l.sent_by = auth.uid()
             and ((l.player_id = auth.uid() and public.manages_self()) or l.player_id in (select public.my_family_ids()))
             and public.is_coach_of(l.player_id, l.coach_id))
  );

-- ---------- lesson_imports ----------
-- The people an import concerns: the coach, the player, an adult who
-- looks after them now. Written only through section 10c's functions.
create policy "lesson_imports: the people it concerns" on public.lesson_imports
  for select to authenticated
  using (coach_id = auth.uid() or player_id = auth.uid() or player_id in (select public.my_family_ids()));

-- ---------- lesson_attendees ----------
-- Same shape as lesson_media: whether you may see who was at a lesson
-- follows from whether you may see the lesson, and the lessons policy
-- is applied inside the subquery. This table never reads itself, and
-- the lessons policy reaches it only through my_lesson_ids(), which is
-- security definer — so neither recurses into the other.
create policy "lesson_attendees: of lessons you can see" on public.lesson_attendees
  for select to authenticated using (
    exists (select 1 from public.lessons l where l.id = lesson_id)
  );

-- …and whoever is written down as there must be one of the coach's own
-- players: a row here shows the lesson to that person and tells them. A
-- name comes off the roll only while that person is still the coach's (12
-- December): a group lesson is read by the people at it, so a former
-- coach taking a departed player off an old session's roll took the
-- session out of that player's record, and nobody was told.
create policy "lesson_attendees: the lesson's coach writes them" on public.lesson_attendees
  for all to authenticated
  using      (exists (select 1 from public.lessons l where l.id = lesson_id and l.coach_id = auth.uid())
              and public.my_player(player_id))
  with check (exists (select 1 from public.lessons l where l.id = lesson_id and l.coach_id = auth.uid())
              and public.my_player(player_id));

-- ---------- drills ----------
create policy "drills: yours or your family's" on public.drills
  for select to authenticated using (
    coach_id = auth.uid()
    or player_id = auth.uid()
    or player_id in (select public.my_family_ids())
  );

create policy "drills: the coach sets them" on public.drills
  for insert to authenticated with check (coach_id = auth.uid() and public.my_player(player_id));

-- the player's half is the tick and nothing else (drill_unchanged): the
-- whole row was theirs to rewrite, the coach it names and its words too
create policy "drills: the coach edits, the player ticks" on public.drills
  for update to authenticated
  using      (coach_id = auth.uid() or player_id = auth.uid())
  with check ((coach_id = auth.uid() and public.my_player(player_id))
              or (player_id = auth.uid() and public.drill_unchanged(id, coach_id, player_id, title, due)));

create policy "drills: the coach removes them" on public.drills
  for delete to authenticated using (coach_id = auth.uid());

-- ---------- tips ----------
create policy "tips: yours or your family's" on public.tips
  for select to authenticated using (
    coach_id = auth.uid()
    or player_id = auth.uid()
    or player_id in (select public.my_family_ids())
  );

create policy "tips: the coach writes them" on public.tips
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and public.my_player(player_id));

-- ---------- attendance ----------
create policy "attendance_sessions: yours, or ones you were marked in" on public.attendance_sessions
  for select to authenticated using (
    coach_id = auth.uid()
    or id in (select public.my_attendance_session_ids())
  );

create policy "attendance_sessions: the coach takes them" on public.attendance_sessions
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and public.is_coach());

create policy "attendance_marks: yours, your family's, or your register" on public.attendance_marks
  for select to authenticated using (
    player_id = auth.uid()
    or player_id in (select public.my_family_ids())
    or exists (select 1 from public.attendance_sessions s
               where s.id = session_id and s.coach_id = auth.uid())
  );

-- a mark goes on a player's own record (Progress reads it to them and
-- to a junior's parents), so it is for the coach's own players only
create policy "attendance_marks: the coach marks them" on public.attendance_marks
  for all to authenticated
  using      (exists (select 1 from public.attendance_sessions s where s.id = session_id and s.coach_id = auth.uid()))
  with check (exists (select 1 from public.attendance_sessions s where s.id = session_id and s.coach_id = auth.uid())
              and public.my_player(player_id));

-- ---------- bookings ----------
create policy "bookings: yours, your family's, and your coach's group slots" on public.bookings
  for select to authenticated using (
    coach_id = auth.uid()
    or player_id = auth.uid()
    or player_id in (select public.my_family_ids())
    or (kind = 'group'
        and (coach_id in (select public.my_coach_ids())
             or coach_id in (select public.my_family_coach_ids())))
  );

-- The coach books and changes lessons for their own players, and a
-- group's (no player on the row; its members are read off the roster by
-- group_members). A lesson still in the diary with somebody who has
-- since left may be called off — cancelled, or for the weather with the
-- rest of its day; the status and the reason, with booking_unchanged()
-- holding everything else — and nothing more.
-- NOBODY DELETES A BOOKING ROW (11 December). This was "for all", so a
-- coach could delete a lesson from both diaries with no reason and no
-- word to the player. The app never deletes one: a lesson is cancelled
-- (with its reason, and the other side told), called off, moved or
-- declined, and the row stays as the record. So insert and update only;
-- a booking goes with an account (section 9) and nothing else.
create policy "bookings: the coach manages the diary" on public.bookings
  for insert to authenticated
  with check (coach_id = auth.uid()
              and (case when player_id is null then public.is_coach()
                        else public.my_player(player_id)
                             or (status in ('cancelled', 'weather') and public.is_coach()
                                 and public.booking_unchanged(id, coach_id, player_id, booking_date, start_time, duration, kind, note))
                   end));
create policy "bookings: the coach changes the diary" on public.bookings
  for update to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid()
              and (case when player_id is null then public.is_coach()
                        else public.my_player(player_id)
                             or (status in ('cancelled', 'weather') and public.is_coach()
                                 and public.booking_unchanged(id, coach_id, player_id, booking_date, start_time, duration, kind, note))
                   end));

-- A player may only ask; the coach confirms. A junior's guardian asks
-- for them — and from the sixteen step the junior asks too (manages_self).
create policy "bookings: a player requests one with their coach" on public.bookings
  for insert to authenticated with check (
    player_id = auth.uid()
    and public.is_coach_of(auth.uid(), coach_id)
    and status = 'requested'
    and public.manages_self()
  );

create policy "bookings: a guardian requests one for their family" on public.bookings
  for insert to authenticated with check (
    player_id in (select public.my_family_ids())
    and public.is_coach_of(player_id, coach_id)
    and status = 'requested'
  );

-- A player, or their guardian, may cancel one of their own bookings and
-- nothing else about it: the new row may carry status = 'cancelled' and
-- the reason they give, and booking_unchanged() holds the coach, the
-- player, the day, the time, the length, the kind and the note they
-- asked with to what they were
-- (the check used to pin the status alone, so a cancel could re-address
-- the booking — and its notice — to any coach). Without the policy the
-- app's Cancel said "Cancelled" while the update touched zero rows.
create policy "bookings: a player or guardian cancels their own" on public.bookings
  for update to authenticated
  using (player_id = auth.uid() or player_id in (select public.my_family_ids()))
  with check (status = 'cancelled'
              and public.booking_unchanged(id, coach_id, player_id, booking_date, start_time, duration, kind, note));

-- ---------- player_coaches ----------
-- a player's coaches: read by the player, by each of those coaches, and by
-- a junior's adults; written only through section 8's functions
create policy "player_coaches: yours, your players', your family's" on public.player_coaches
  for select to authenticated using (
    player_id = auth.uid()
    or coach_id = auth.uid()
    or player_id in (select public.my_family_ids())
  );

-- ---------- former_links ----------
-- an ended link: read by the player, the coach and a junior's adults (11
-- December); written only through part_ways() and the coach's yes
create policy "former_links: the two who parted, and a junior's adults" on public.former_links
  for select to authenticated using (
    player_id = auth.uid()
    or coach_id = auth.uid()
    or player_id in (select public.my_family_ids())
  );

-- ---------- lesson_shares ----------
-- a shared lesson: read by the coach it is shared with, whoever shared it,
-- and the lesson's player and a junior's adults, through the lessons policy
-- (which reaches this table only through my_shared_lesson_ids(), security
-- definer, so neither recurses into the other); written only through
-- share_lessons() and unshare_lessons()
create policy "lesson_shares: the coach shared with, and the player's side" on public.lesson_shares
  for select to authenticated using (
    coach_id = auth.uid()
    or shared_by = auth.uid()
    or exists (select 1 from public.lessons l
               where l.id = lesson_id and (l.player_id = auth.uid() or l.player_id in (select public.my_family_ids())))
  );

-- ---------- group_absences ----------
-- read only; written through set_group_absence(). Never reads its own table.
create policy "group_absences: the member, their adults, the coach" on public.group_absences
  for select to authenticated using (
    player_id = auth.uid()
    or player_id in (select public.my_family_ids())
    or coach_id = auth.uid()
  );

-- ---------- competitions ----------
create policy "competitions: yours or your family's" on public.competitions
  for select to authenticated using (
    coach_id = auth.uid()
    or player_id = auth.uid()
    or player_id in (select public.my_family_ids())
  );

create policy "competitions: the coach manages theirs and their players'" on public.competitions
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid()
              and (case when player_id is null then public.is_coach() else public.my_player(player_id) end));

create policy "competitions: a player adds their own" on public.competitions
  for insert to authenticated with check (
    player_id = auth.uid()
    and (coach_id is null or public.is_coach_of(auth.uid(), coach_id))
  );

create policy "competitions: a player removes their own" on public.competitions
  for delete to authenticated using (player_id = auth.uid());

-- ---------- recurring ----------
create policy "recurring: yours or your family's" on public.recurring
  for select to authenticated using (
    coach_id = auth.uid()
    or player_id = auth.uid()
    or player_id in (select public.my_family_ids())
  );

create policy "recurring: the coach sets the slots" on public.recurring
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid()
              and (case when player_id is null then public.is_coach() else public.my_player(player_id) end));

-- ---------- preferences ----------
create policy "preferences: yours alone" on public.preferences
  for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- messages ----------
create policy "messages: threads you belong to" on public.messages
  for select to authenticated using (
    coach_id = auth.uid()
    or player_id = auth.uid()
    or player_id in (select public.my_family_ids())
  );

-- Always as yourself, always in a thread that is really between that
-- coach and that player. A junior's guardian writes for them; from the
-- sixteen step the junior writes too (manages_self), the adults still
-- reading every line.
create policy "messages: send as yourself in your own thread" on public.messages
  for insert to authenticated with check (
    sender_id = auth.uid()
    and (
      (coach_id = auth.uid() and public.is_coach_of(player_id, auth.uid()))
      or (player_id = auth.uid() and public.is_coach_of(auth.uid(), coach_id) and public.manages_self())
      or (player_id in (select public.my_family_ids()) and public.is_coach_of(player_id, coach_id))
    )
  );

-- Marking as read is the only change allowed, and only by a recipient.
-- "is distinct from", never "<>": a line whose writer's account has gone
-- carries no sender (section 2), and "<>" against nobody is null — the
-- line would stay unread for ever on every phone it reached.
create policy "messages: a recipient marks it read" on public.messages
  for update to authenticated
  using (
    sender_id is distinct from auth.uid()
    and (coach_id = auth.uid() or player_id = auth.uid()
         or player_id in (select public.my_family_ids()))
  )
  with check (
    sender_id is distinct from auth.uid()
    and (coach_id = auth.uid() or player_id = auth.uid()
         or player_id in (select public.my_family_ids()))
  );

-- ---------- reviews ----------
create policy "reviews: of you, or by you" on public.reviews
  for select to authenticated using (coach_id = auth.uid() or player_id = auth.uid());

create policy "reviews: a player reviews their own coach" on public.reviews
  for insert to authenticated with check (
    player_id = auth.uid() and public.is_coach_of(auth.uid(), coach_id)
  );

create policy "reviews: a player changes their own review" on public.reviews
  for update to authenticated
  using      (player_id = auth.uid())
  with check (player_id = auth.uid() and public.is_coach_of(auth.uid(), coach_id));

-- ---------- the roster guard ----------
-- A ROW THAT NAMES A PLAYER IS WRITTEN ONLY WHILE THAT COACH COACHES THEM
-- (5 December). The policies above ask "is coach_id you?" and nothing
-- about the player, so anybody signed in could write a lesson with its
-- note and clips, a drill, a tip, a booking, a standing slot or a
-- competition into any account whose id they held — a coach a junior had
-- left, or had only ever asked, among them — and the triggers of section
-- 10 then told the junior and her parents "Lesson logged". Messages have
-- always asked coach_of(player_id); this asks it of everything else a
-- coach writes (a player's and a parent's own rows are held to that
-- player's coach by their policies above, and answered in their words):
--   · lessons, drills, tips, bookings, recurring, competitions — a new
--     row written as its coach, or an old one moved to another player,
--     is refused in words unless that coach is the player's coach. A row
--     with no player (a group's lesson, a coach's own competition) or no
--     coach (a player's own competition) passes. A row left as it was
--     passes too: once a player has gone, the coach still corrects the
--     lesson they wrote and cancels the lesson they booked.
--   · lesson_attendees, attendance_marks — a roll is written in one go,
--     so a name on it that is not the coach's player is left out quietly
--     and the rest stands (a member who left this morning must not void
--     the register).
-- Like trg_import_guard it is not security definer and looks only at a
-- client's write: definer functions (the import, the sign-up trigger),
-- the SQL editor and the service key pass straight through.
create or replace function public.trg_roster_guard() returns trigger language plpgsql set search_path = '' as $fn$
declare v_coach uuid;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_table_name = 'lesson_attendees' then
    select l.coach_id into v_coach from public.lessons l where l.id = new.lesson_id;
    if not public.is_coach_of(new.player_id, v_coach) then return null; end if;
    return new;
  end if;
  if tg_table_name = 'attendance_marks' then
    select s.coach_id into v_coach from public.attendance_sessions s where s.id = new.session_id;
    if not public.is_coach_of(new.player_id, v_coach) then return null; end if;
    return new;
  end if;
  if new.player_id is null or new.coach_id is null then return new; end if;
  -- only a coach's own write is asked: a player's and a parent's rows are
  -- already held to that player's coach by their own policies, which
  -- answer them in their own words
  if new.coach_id is distinct from auth.uid() then return new; end if;
  if tg_op = 'UPDATE' and new.player_id is not distinct from old.player_id and new.coach_id is not distinct from old.coach_id then return new; end if;
  if not public.is_coach_of(new.player_id, new.coach_id) then
    raise exception 'That player isn''t on your roster.' using errcode = '42501';
  end if;
  return new;
end $fn$;
do $guard$
declare tbl text;
begin
  foreach tbl in array array['lessons', 'drills', 'tips', 'bookings', 'recurring', 'competitions'] loop
    execute format('drop trigger if exists %I on public.%I', tbl || '_roster_guard', tbl);
    execute format('create trigger %I before insert or update of player_id, coach_id on public.%I for each row execute function public.trg_roster_guard()', tbl || '_roster_guard', tbl);
  end loop;
  foreach tbl in array array['lesson_attendees', 'attendance_marks'] loop
    execute format('drop trigger if exists %I on public.%I', tbl || '_roster_guard', tbl);
    execute format('create trigger %I before insert on public.%I for each row execute function public.trg_roster_guard()', tbl || '_roster_guard', tbl);
  end loop;
end
$guard$;


-- ============================================================
-- 13 · STORAGE
--
-- Files live in a private bucket called "media", under a folder named
-- for the coach who uploaded them. Supabase does not always let the
-- SQL editor create policies on storage.objects ("must be owner of
-- table objects") — that is a platform rule, not a fault in this
-- file. So the attempt is made here, and if it is refused the final
-- row says "create in the dashboard" and the README says how.
-- ============================================================

-- The report at the end reads from this. Created here because storage
-- is the first section with something to report.
create temp table if not exists nosca_check (item text primary key, result text);
delete from nosca_check;

do $bucket$
begin
  insert into storage.buckets (id, name, public)
  values ('media', 'media', false)
  on conflict (id) do nothing;
  -- profile pictures: public, because a picture is shown to everyone
  -- the person is linked to and a signed link per avatar would be
  -- churn for nothing. A public bucket serves a file to whoever has its
  -- whole address (<account id>/avatar-<time>.jpg, which only a profile
  -- row the reader may see gives out) with no policy asked; LISTING the
  -- bucket is what a policy decides, and nobody lists anybody else's
  -- (the avatars policies below)
  insert into storage.buckets (id, name, public)
  values ('avatars', 'avatars', true)
  on conflict (id) do nothing;
  insert into nosca_check values ('storage_bucket', 'OK — media (private), avatars (public)');
exception when others then
  insert into nosca_check values
    ('storage_bucket', format('create in the dashboard — Storage → New bucket → "media" (Public off) and "avatars" (Public on) (%s)', sqlerrm));
end
$bucket$;

-- IS THIS FILE STILL PART OF A LESSON? (12 December.) A lesson_media row
-- names it, or it is a clip's poster (<clip>.jpg) whose clip one names.
-- Asked by the media bucket's delete rule below, as whoever is deleting —
-- so it reads as the owner, whatever the person may see of the lessons.
create or replace function public.media_named(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(p_path, '') <> ''
     and (exists (select 1 from public.lesson_media lm where lm.storage_path = p_path)
          or (p_path like '%.jpg'
              and exists (select 1 from public.lesson_media lm where lm.storage_path = left(p_path, -4))));
$fn$;
revoke all on function public.media_named(text) from public, anon;
grant execute on function public.media_named(text) to authenticated;

do $storage$
declare
  legacy text;
begin
  -- earlier names, from earlier files and from the README's dashboard
  -- steps, plus the current ones so a re-run is clean
  foreach legacy in array array[
    'coach group can read own media',
    'coach can upload own media',
    'read media files for lessons that are yours',
    'media: your own folder, or a file from a lesson you can see',
    'media: upload into your own folder',
    'media: delete from your own folder',
    'media: upload into your open import',
    'media: read your open import',
    'avatars: anyone can see a picture',
    'avatars: see your own picture''s file',
    'avatars: put your own picture in your own folder',
    'avatars: replace your own picture',
    'avatars: remove your own picture'
  ] loop
    execute format('drop policy if exists %I on storage.objects', legacy);
  end loop;

  -- Reading: your own folder, or any file whose lesson_media row you
  -- are allowed to see — which is decided by the policies above — or a
  -- clip's poster, <clip path>.jpg beside it in the uploader's folder
  -- (src/lib/posters.js), read by whoever may read the clip. Only the
  -- uploader can write into that folder, so nobody else can plant one.
  execute $p$
    create policy "media: your own folder, or a file from a lesson you can see" on storage.objects
      for select to authenticated using (
        bucket_id = 'media'
        and ((storage.foldername(name))[1] = auth.uid()::text
             or exists (select 1 from public.lesson_media lm where lm.storage_path = name)
             or (name like '%.jpg'
                 and exists (select 1 from public.lesson_media lm where lm.storage_path = left(name, -4))))
      )
  $p$;

  execute $p$
    create policy "media: upload into your own folder" on storage.objects
      for insert to authenticated with check (
        bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text
      )
  $p$;

  -- DELETING: a file in your own folder that no lesson names any more (12
  -- December, the lifecycle audit's 14th). Every file a coach films lives
  -- in the coach's folder, so "your own folder" alone let a coach whose
  -- player had left delete every clip of every lesson between them, with
  -- the lessons standing empty and nothing said — and a parent who left a
  -- family, the clips they had sent for the child. The app has only ever
  -- removed a file after its row (a lesson deleted, a file taken off one),
  -- so it is refused nothing; a file a lesson still names goes when its
  -- row does, through the row's own rules, and the hourly sweep takes it.
  execute $p$
    create policy "media: delete from your own folder" on storage.objects
      for delete to authenticated using (
        bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text
        and not public.media_named(name)
      )
  $p$;

  -- AN IMPORT'S FILES go under import/<batch>/<random>.<ext>, never under
  -- a lesson's or a person's folder, uploaded only into the importer's own
  -- batch while it is filling (import_upload_ok), and listed by them for a
  -- resume. No client updates or deletes anything under import/: the hourly
  -- sweep (netlify/functions/import-sweep.mjs) deletes every file there
  -- that no lesson_media row names. A committed file is read through the
  -- policy above, which the guard in section 10c makes safe: a client's
  -- lesson_media row can only name a file in its own folder.
  execute $p$
    create policy "media: upload into your open import" on storage.objects
      for insert to authenticated with check (
        bucket_id = 'media' and (storage.foldername(name))[1] = 'import'
        and public.import_upload_ok((storage.foldername(name))[2])
      )
  $p$;
  execute $p$
    create policy "media: read your open import" on storage.objects
      for select to authenticated using (
        bucket_id = 'media' and (storage.foldername(name))[1] = 'import'
        and public.import_upload_ok((storage.foldername(name))[2])
      )
  $p$;

  -- PROFILE PICTURES ARE NOT LISTED (5 December). The bucket is public,
  -- so a picture's own address serves it to anybody who has that
  -- address, with no policy asked. A select policy on the bucket decides
  -- something else: who may LIST it. "avatars: anyone can see a picture"
  -- (for select to anon, authenticated using (bucket_id = 'avatars')) let
  -- anybody, signed in or not, list every account's id and the name of
  -- every picture, children's included, although the comment on the
  -- bucket said they were listed nowhere. It is dropped above, and a
  -- person sees the files of their own folder only: what replacing a
  -- picture (an upsert reads the old row), removing one and deleting an
  -- account (which lists the folder first) need, and nothing more.
  execute $p$
    create policy "avatars: see your own picture's file" on storage.objects
      for select to authenticated using (
        bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
      )
  $p$;
  execute $p$
    create policy "avatars: put your own picture in your own folder" on storage.objects
      for insert to authenticated with check (
        bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
      )
  $p$;
  execute $p$
    create policy "avatars: replace your own picture" on storage.objects
      for update to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  $p$;
  execute $p$
    create policy "avatars: remove your own picture" on storage.objects
      for delete to authenticated using (
        bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
      )
  $p$;

  insert into nosca_check values ('storage_policies', 'OK — 5 policies on media, 4 on avatars');
exception when others then
  insert into nosca_check values
    ('storage_policies', format('create in the dashboard — see README, "Storage" (%s, %s)', sqlerrm, sqlstate));
end
$storage$;

-- Where this file may not change the storage policies the block above
-- changed nothing, the old listing rule included. The row then says so
-- in words nobody can read past: it has to be deleted by hand.
do $listing$
begin
  if exists (select 1 from pg_policies
             where schemaname = 'storage' and tablename = 'objects'
               and policyname = 'avatars: anyone can see a picture') then
    update nosca_check
       set result = result || ' — AND DELETE the policy "avatars: anyone can see a picture" there (Storage › Policies): it lets anybody list every profile picture'
     where item = 'storage_policies';
  end if;
exception when others then
  null;
end
$listing$;


-- PILOT FEEDBACK (28 November, the evening). The About page's pilot section
-- takes a few words from anyone who tried the pilot and posts them here with
-- the public key (the build writes /public-config.json). The table takes
-- inserts only: nobody reads it through the API; the project's owner reads it
-- in the dashboard's table editor.
create table if not exists public.pilot_feedback (
  id         uuid primary key default gen_random_uuid(),
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.pilot_feedback enable row level security;
revoke all on public.pilot_feedback from anon, authenticated;
grant insert (body) on public.pilot_feedback to anon, authenticated;
drop policy if exists "pilot_feedback: anyone may leave a few words" on public.pilot_feedback;
create policy "pilot_feedback: anyone may leave a few words" on public.pilot_feedback
  for insert to anon, authenticated with check (true);

-- A FEW WORDS, NOT A FLOOD (5 December). The box took any number of
-- 2,000-character posts from anybody, signed in or not, for ever: one
-- loop from one machine could fill the project's database. It is the
-- public website's box and its visitors are not signed in, so it cannot
-- ask for a sign-in; it counts instead. A day takes five posts from one
-- sender and a hundred from everybody, and the next is refused with the
-- API's own "too many requests" (HTTP 429; the website says it could not
-- send). The sender is the account where there is one, otherwise the
-- address the API passes on — kept only as a fingerprint, only for the
-- count, and wiped after a day. Without an address only the count of
-- everybody applies.
alter table public.pilot_feedback add column if not exists who text;

create or replace function public.pilot_feedback_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_hdr  jsonb;
  v_who  text;
  n_day  int;
  n_mine int;
begin
  -- one post at a time, so the two counts are exact
  perform pg_advisory_xact_lock(hashtext('nosca.pilot_feedback'));
  begin
    v_hdr := nullif(current_setting('request.headers', true), '')::jsonb;
    v_who := nullif(btrim(split_part(coalesce(v_hdr ->> 'cf-connecting-ip', v_hdr ->> 'x-forwarded-for', ''), ',', 1)), '');
  exception when others then
    v_who := null;
  end;
  v_who := case when auth.uid() is not null then md5('u:' || auth.uid()::text)
                when v_who is not null then md5('a:' || v_who) end;

  update public.pilot_feedback f set who = null
   where f.who is not null and f.created_at <= now() - interval '1 day';
  select count(*), count(*) filter (where v_who is not null and f.who = v_who)
    into n_day, n_mine
    from public.pilot_feedback f
   where f.created_at > now() - interval '1 day';
  if n_mine >= 5 or n_day >= 100 then
    raise exception using errcode = 'PT429', message = 'That is plenty for one day. Thank you.';
  end if;

  new.who := v_who;
  return new;
end;
$fn$;
revoke all on function public.pilot_feedback_cap() from public, anon, authenticated;
drop trigger if exists trg_pilot_feedback_cap on public.pilot_feedback;
create trigger trg_pilot_feedback_cap
  before insert on public.pilot_feedback
  for each row execute function public.pilot_feedback_cap();

-- ============================================================
-- 13b · THE ADMIN PANEL (12 December)
--
-- The founder, 11 December: "a separate admin login … completely
-- separate … a permanent thing for me to utilize … very, very intuitive
-- and comprehensive". The panel is its own page, /admin (admin.html,
-- src/admin/), signed in to with an account of its own — never the
-- founder's own coach account, which keeps Settings › Pilot codes in the
-- app as it was — and a second factor: an authenticator app's six digits
-- (Supabase's TOTP).
--
-- WHO IS AN ADMIN. An account named in admin_accounts AND signed in with
-- its second factor: the access token says aal2. A password alone is
-- aal1, and at aal1 the admin account is refused everything here like
-- anybody else. Nothing in this section can be reached any other way:
-- the two tables have no policy and no grant, and every admin_* function
-- asks is_platform_admin() before it reads or writes a thing.
--
-- WHAT THE FOUNDER DOES ONCE, after running this file. He makes the
-- account in Supabase › Authentication › Users › Add user (an address of
-- its own, "Auto Confirm User" ticked), then names it here:
--   insert into public.admin_accounts (user_id)
--   select id from auth.users where lower(email) = lower('admin-address@example.com')
--   returning user_id;
-- Then he opens /admin, signs in, and adds the authenticator there.
-- (Supabase's sign-up trigger gives the new account a profile like any
-- other; nothing reads it, and the panel leaves admin accounts out of
-- every list and count.)
--
-- A LOST PHONE. The authenticator is the second factor, so a lost phone
-- locks the panel until its factor is removed, which only the SQL editor
-- can do; the next sign-in then adds a new one:
--   delete from auth.mfa_factors
--   where user_id = (select id from auth.users where lower(email) = lower('admin-address@example.com'));
--
-- EVERY LOOK AND EVERY ACTION IS WRITTEN DOWN (admin_audit): who, when,
-- what, whose account, why (every action on an account asks for a
-- reason) and the details. A look repeated within a few minutes — the
-- same person's page opened twice — is one row. Deleting an account
-- keeps what was done and why, and forgets whose account it was (section
-- 9's erasure). The panel reads the log; nothing writes it but these
-- functions.
--
-- What the panel never shows: the words of a message, a lesson's note,
-- a tip or a review — only that they exist, how many, and when.
-- ============================================================

create table if not exists public.admin_accounts (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_accounts enable row level security;
revoke all on public.admin_accounts from anon, authenticated;

create table if not exists public.admin_audit (
  id           uuid primary key default gen_random_uuid(),
  at           timestamptz not null default clock_timestamp(),
  actor        uuid,                              -- the admin account (no key: the log outlives it)
  actor_email  text,
  action       text not null,                     -- 'account.ban', 'person.view', … (admin_audit_log says which are looks)
  target       uuid,                              -- whose account, where there is one (no key: the log outlives it)
  target_label text,                              -- their name · email at the time; null once the account is deleted
  reason       text,
  details      jsonb not null default '{}'::jsonb
);
create index if not exists admin_audit_at_idx on public.admin_audit (at desc);
create index if not exists admin_audit_target_idx on public.admin_audit (target);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;

-- THE ONE QUESTION. True only for an account named in admin_accounts whose
-- access token was issued after its second factor (aal2).
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.admin_accounts a where a.user_id = auth.uid());
$fn$;

-- Asked first by every admin_* function: the admin's own id, or the refusal
-- in words.
create or replace function public.admin_must()
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.is_platform_admin() then
    raise exception 'Only the admin account can do that.';
  end if;
  return auth.uid();
end;
$fn$;

-- What a person is, in the panel's four words: coach, junior (the date of
-- birth first, as the app reads it), parent or player.
create or replace function public.admin_kind(p_role text, p_type text, p_dob date)
returns text
language sql
stable
set search_path = ''
as $fn$
  select case when p_role = 'coach' then 'coach'
              when public.junior_by(p_role, p_type, p_dob) then 'junior'
              when p_type = 'parent' then 'parent'
              else 'player' end;
$fn$;

-- Their name · email as the log keeps it, read at the moment of the look.
create or replace function public.admin_label_of(p_user uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare v text;
begin
  select nullif(concat_ws(' · ', nullif(btrim(p.name), ''), u.email), '') into v
    from auth.users u left join public.profiles p on p.id = u.id where u.id = p_user;
  return v;
end;
$fn$;

-- One row of the log, as the admin. `p_once`: a look is written once in
-- `p_within` (ten minutes unless said), however often it is repeated.
create or replace function public.admin_log(p_action text, p_target uuid default null, p_reason text default null,
                                            p_details jsonb default '{}'::jsonb, p_label text default null,
                                            p_once text default null, p_within interval default null)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me uuid := auth.uid();
begin
  if p_once is not null and exists (
       select 1 from public.admin_audit a
        where a.actor = me and a.action = p_action and a.details ->> 'once' = p_once
          and a.at > clock_timestamp() - coalesce(p_within, interval '10 minutes')) then
    return;
  end if;
  insert into public.admin_audit (actor, actor_email, action, target, target_label, reason, details)
  values (me, (select u.email from auth.users u where u.id = me), p_action, p_target,
          coalesce(p_label, case when p_target is not null then public.admin_label_of(p_target) end),
          left(nullif(btrim(coalesce(p_reason, '')), ''), 500),
          coalesce(p_details, '{}'::jsonb)
            || case when p_once is not null then jsonb_build_object('once', p_once) else '{}'::jsonb end);
end;
$fn$;

-- WHEN EACH PERSON WAS LAST HERE. A sign-in is rare — the app keeps people
-- signed in for months — so the last time a session was renewed (the app
-- opened after an hour away renews it) counts too, where the project's
-- auth.sessions carries it; otherwise the last sign-in alone.
create or replace function public.admin_seen()
returns table (person uuid, signed_in timestamptz, seen timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  begin
    return query execute $q$
      select u.id, u.last_sign_in_at, greatest(u.last_sign_in_at, s.at)
        from auth.users u
        left join (select x.user_id, max(greatest(x.updated_at, x.refreshed_at::timestamptz)) as at
                     from auth.sessions x group by x.user_id) s on s.user_id = u.id $q$;
  exception when others then
    return query select u.id, u.last_sign_in_at, u.last_sign_in_at from auth.users u;
  end;
end;
$fn$;

revoke all on function public.is_platform_admin(), public.admin_must(), public.admin_kind(text, text, date),
                       public.admin_label_of(uuid), public.admin_log(text, uuid, text, jsonb, text, text, interval),
                       public.admin_seen()
  from public, anon, authenticated;

-- ---------- what the page asks first ----------
-- Is the panel's part of the database here? Asked before anybody signs in,
-- so the page can say "run nosca.sql again" instead of a sign-in that would
-- lead nowhere. It says nothing else, to anybody.
create or replace function public.panel_ready()
returns boolean
language sql
immutable
set search_path = ''
as $fn$
  select true;
$fn$;
revoke all on function public.panel_ready() from public;
grant execute on function public.panel_ready() to anon, authenticated;

-- Who is signed in, before anything else is asked: `listed` — the account
-- is named in admin_accounts (so a password alone may go on to the second
-- factor) — and `admin`, which is everything. An admin's first look in a
-- session is written down, once a session.
create or replace function public.admin_whoami()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me     uuid := auth.uid();
  aal    text := coalesce(auth.jwt() ->> 'aal', 'aal1');
  listed boolean;
begin
  if me is null then
    raise exception 'You need to be signed in to do that.';
  end if;
  listed := exists (select 1 from public.admin_accounts a where a.user_id = me);
  if listed and aal = 'aal2' then
    perform public.admin_log('admin.open', p_once => 'session:' || coalesce(auth.jwt() ->> 'session_id', ''),
                             p_within => interval '30 days');
  end if;
  return jsonb_build_object('listed', listed, 'admin', listed and aal = 'aal2', 'aal', aal,
                            'email', (select u.email from auth.users u where u.id = me));
end;
$fn$;

-- ---------- the dashboard ----------
-- Everybody but the admin accounts: how many of each kind, and of each
-- sport; sign-ups and the app's use week by week for twelve weeks
-- (Ireland's weeks, Monday first); who was here in the last 7 and 30 days;
-- what the storage holds; the devices that take a push; the codes and the
-- website's feedback box.
create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  week0     date := date_trunc('week', now() at time zone 'Europe/Dublin')::date;
  v_storage jsonb;
  v_out     jsonb;
begin
  perform public.admin_must();
  perform public.admin_log('dashboard.view', p_once => 'dashboard');
  begin
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('bucket', b.bucket_id, 'files', b.n, 'bytes', b.bytes)
                                order by b.bytes desc, b.bucket_id), '[]'::jsonb)
        from (select o.bucket_id, count(*)::bigint as n,
                     coalesce(sum(case when (o.metadata ->> 'size') ~ '^[0-9]+$' then (o.metadata ->> 'size')::bigint end), 0)::bigint as bytes
                from storage.objects o group by o.bucket_id) b $q$ into v_storage;
  exception when others then
    v_storage := null;
  end;

  with
  people as (
    select p.id, p.sport, p.created_at, (p.created_at at time zone 'Europe/Dublin')::date as joined,
           public.admin_kind(p.role, p.account_type, p.date_of_birth) as kind
      from public.profiles p
     where not exists (select 1 from public.admin_accounts a where a.user_id = p.id)
  ),
  seen as (select s.person, s.seen from public.admin_seen() s where s.person in (select id from people)),
  weeks as (select g::date as wk from generate_series((week0 - 77)::timestamp, week0::timestamp, interval '7 days') g),
  signups as (
    select w.wk,
           count(x.id) filter (where x.kind = 'coach')  as coach,
           count(x.id) filter (where x.kind = 'player') as player,
           count(x.id) filter (where x.kind = 'parent') as parent,
           count(x.id) filter (where x.kind = 'junior') as junior
      from weeks w left join people x on x.joined >= w.wk and x.joined < w.wk + 7
     group by w.wk
  ),
  used as (
    select w.wk,
           (select count(*) from public.lessons l where l.sent_by is null
               and l.created_at >= (w.wk::timestamp at time zone 'Europe/Dublin')
               and l.created_at < ((w.wk + 7)::timestamp at time zone 'Europe/Dublin')) as lessons,
           (select count(*) from public.bookings b
             where b.created_at >= (w.wk::timestamp at time zone 'Europe/Dublin')
               and b.created_at < ((w.wk + 7)::timestamp at time zone 'Europe/Dublin')) as bookings,
           (select count(*) from public.messages m
             where m.created_at >= (w.wk::timestamp at time zone 'Europe/Dublin')
               and m.created_at < ((w.wk + 7)::timestamp at time zone 'Europe/Dublin')) as messages
      from weeks w
  ),
  sports as (
    select x.sport, count(*) as total,
           count(*) filter (where x.kind = 'coach')  as coach,
           count(*) filter (where x.kind = 'player') as player,
           count(*) filter (where x.kind = 'parent') as parent,
           count(*) filter (where x.kind = 'junior') as junior
      from people x group by x.sport
  )
  select jsonb_build_object(
    'generated_at', now(),
    'weeks', (select jsonb_agg(w.wk order by w.wk) from weeks w),
    'people', (select jsonb_build_object(
                 'total', count(*),
                 'coach', count(*) filter (where x.kind = 'coach'),
                 'player', count(*) filter (where x.kind = 'player'),
                 'parent', count(*) filter (where x.kind = 'parent'),
                 'junior', count(*) filter (where x.kind = 'junior'),
                 'new_7', count(*) filter (where x.created_at > now() - interval '7 days'),
                 'new_30', count(*) filter (where x.created_at > now() - interval '30 days')) from people x),
    'active', (select jsonb_build_object(
                 'd1', count(*) filter (where s.seen > now() - interval '1 day'),
                 'd7', count(*) filter (where s.seen > now() - interval '7 days'),
                 'd30', count(*) filter (where s.seen > now() - interval '30 days')) from seen s),
    'signups', (select jsonb_agg(jsonb_build_object('week', s.wk, 'coach', s.coach, 'player', s.player,
                                                    'parent', s.parent, 'junior', s.junior) order by s.wk) from signups s),
    'activity', (select jsonb_agg(jsonb_build_object('week', u.wk, 'lessons', u.lessons, 'bookings', u.bookings,
                                                     'messages', u.messages) order by u.wk) from used u),
    'sports', (select coalesce(jsonb_agg(jsonb_build_object('sport', s.sport, 'total', s.total, 'coach', s.coach,
                                                            'player', s.player, 'parent', s.parent, 'junior', s.junior)
                                         order by s.total desc, s.sport), '[]'::jsonb) from sports s),
    'totals', jsonb_build_object(
                 'lessons', (select count(*) from public.lessons l where l.sent_by is null),
                 'clips', (select count(*) from public.lessons l where l.sent_by is not null and l.kind <> 'practice'),
                 'practices', (select count(*) from public.lessons l where l.kind = 'practice'),
                 'bookings', (select count(*) from public.bookings),
                 'messages', (select count(*) from public.messages),
                 'files', (select count(*) from public.lesson_media),
                 'families', (select count(*) from public.families)),
    'storage', v_storage,
    'push', (select jsonb_build_object('devices', count(*), 'people', count(distinct ps.user_id),
                                       'app', count(*) filter (where ps.endpoint ~ '^(apns|fcm):'))
               from public.push_subscriptions ps where ps.user_id in (select id from people)),
    'codes', (select jsonb_build_object(
                'unused', count(*) filter (where a.used_at is null and a.revoked_at is null and (a.expires_at is null or a.expires_at > now())),
                'used', count(*) filter (where a.used_at is not null),
                'open', public.coach_signup_open()) from public.access_codes a),
    'feedback', (select jsonb_build_object('total', count(*), 'new_7', count(*) filter (where f.created_at > now() - interval '7 days'))
                   from public.pilot_feedback f),
    'banned', (select count(*) from auth.users u where u.banned_until > now() and u.id in (select id from people)),
    'unconfirmed', (select count(*) from auth.users u where u.email_confirmed_at is null and u.id in (select id from people))
  ) into v_out;
  return v_out;
end;
$fn$;

-- ---------- people ----------
-- Everybody but the admin accounts, newest first — or, searched, by name:
-- a name or an address holding the words. `p_kind` narrows to coach,
-- player, parent or junior; `p_state` to the banned, or those who never
-- confirmed their address. A page of `p_limit` from `p_offset`, and how
-- many there are in all. A search is written down; the next page of the
-- same one is not.
create or replace function public.admin_people(p_query text default null, p_kind text default null,
                                               p_limit int default 50, p_offset int default 0, p_state text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  q     text := nullif(lower(btrim(coalesce(p_query, ''))), '');
  k     text := nullif(lower(btrim(coalesce(p_kind, ''))), '');
  st    text := nullif(lower(btrim(coalesce(p_state, ''))), '');
  lim   int  := least(greatest(coalesce(p_limit, 50), 1), 200);
  off   int  := greatest(coalesce(p_offset, 0), 0);
  total int;
  v     jsonb;
begin
  perform public.admin_must();
  if k is not null and k not in ('coach', 'player', 'parent', 'junior') then
    k := null;
  end if;
  if st is not null and st not in ('banned', 'unconfirmed') then
    st := null;
  end if;
  with
  people as (
    select p.id, p.name, u.email, p.sport, p.created_at, p.avatar_path, u.email_confirmed_at, u.banned_until,
           public.admin_kind(p.role, p.account_type, p.date_of_birth) as kind
      from public.profiles p join auth.users u on u.id = p.id
     where not exists (select 1 from public.admin_accounts a where a.user_id = p.id)
  ),
  hit as (
    select x.*, s.seen,
           row_number() over (order by case when q is null then x.created_at end desc nulls last, lower(x.name), x.id) as o,
           count(*) over () as n
      from people x left join public.admin_seen() s on s.person = x.id
     where (k is null or x.kind = k)
       and (st is null or (st = 'banned' and x.banned_until > now()) or (st = 'unconfirmed' and x.email_confirmed_at is null))
       and (q is null or position(q in lower(x.name)) > 0 or position(q in lower(coalesce(x.email, ''))) > 0)
  )
  select coalesce(max(h.n), 0),
         coalesce(jsonb_agg(jsonb_build_object(
           'id', h.id, 'name', h.name, 'email', h.email, 'kind', h.kind, 'sport', h.sport,
           'created_at', h.created_at, 'seen_at', h.seen, 'confirmed', h.email_confirmed_at is not null,
           'banned', coalesce(h.banned_until > now(), false), 'avatar_path', h.avatar_path) order by h.o)
           filter (where h.o > off and h.o <= off + lim), '[]'::jsonb)
    into total, v
    from hit h;
  if off = 0 then
    perform public.admin_log('people.search', null, null,
      jsonb_build_object('query', q, 'kind', k, 'state', st, 'found', total),
      p_once => 'people:' || coalesce(q, '') || '|' || coalesce(k, '') || '|' || coalesce(st, ''));
  end if;
  return jsonb_build_object('total', total, 'rows', v);
end;
$fn$;

-- ONE PERSON, as the panel shows them: who they are, how they stand
-- (confirmed, banned, last here), whom they are linked to, and how much
-- they have done — counts and days, never the words of a message, a
-- lesson's note, a tip or a review. Every look is written down (once in
-- five minutes for the same person).
create or replace function public.admin_person(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  pr  public.profiles%rowtype;
  au  record;
  v   jsonb;
begin
  perform public.admin_must();
  if p_user is null then
    raise exception 'Choose somebody first.';
  end if;
  if exists (select 1 from public.admin_accounts a where a.user_id = p_user) then
    raise exception 'That is an admin account. Admin accounts are looked after in the SQL editor.';
  end if;
  select * into pr from public.profiles where id = p_user;
  if not found then
    raise exception 'That account isn''t there any more.';
  end if;
  select u.email, u.email_confirmed_at, u.last_sign_in_at, u.banned_until into au from auth.users u where u.id = p_user;
  perform public.admin_log('person.view', p_user, p_once => 'person:' || p_user, p_within => interval '5 minutes');

  v := jsonb_build_object(
    'id', pr.id,
    'name', pr.name,
    'email', au.email,
    'kind', public.admin_kind(pr.role, pr.account_type, pr.date_of_birth),
    'account_type', pr.account_type,
    'sport', pr.sport,
    'club', pr.club,
    'phone', pr.phone,
    'bio', pr.bio,
    'avatar_path', pr.avatar_path,
    'age', case when pr.date_of_birth is not null then extract(year from age(public.irish_today(), pr.date_of_birth))::int end,
    'created_at', pr.created_at,
    'confirmed_at', au.email_confirmed_at,
    'signed_in_at', au.last_sign_in_at,
    'seen_at', (select s.seen from public.admin_seen() s where s.person = p_user),
    'banned_until', case when au.banned_until > now() then au.banned_until end,
    'pilot_owner', coalesce(pr.is_admin, false),
    'extra_sports', coalesce((select to_jsonb(x.extra_sports) from public.preferences x where x.id = pr.id), '[]'::jsonb),
    'access_code', (select jsonb_build_object('code', a.code, 'label', a.label, 'used_at', a.used_at)
                      from public.access_codes a where a.used_by = pr.id order by a.used_at limit 1),
    'coaches', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'sport', c.sport,
                                                            'first', c.id = pr.coach_id) order by (c.id = pr.coach_id) desc, c.name), '[]'::jsonb)
                  from public.profiles c
                 where c.id in (select pc.coach_id from public.player_coaches pc where pc.player_id = pr.id)
                    or c.id = pr.coach_id),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name,
                                                            'kind', public.admin_kind(x.role, x.account_type, x.date_of_birth)) order by x.name), '[]'::jsonb)
                  from public.profiles x where x.id <> pr.id and public.is_coach_of(x.id, pr.id)),
    'former_players', (select count(*) from public.former_links f where f.coach_id = pr.id),
    'family', (select jsonb_build_object('name', public.family_name_of(f.id),
                 'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name,
                                                       'kind', public.admin_kind(m.role, m.account_type, m.date_of_birth)) order by m.name), '[]'::jsonb)
                               from public.profiles m where m.family_id = f.id and m.id <> pr.id))
                 from public.families f where f.id = pr.family_id),
    'counts', jsonb_build_object(
      'lessons_taught', (select count(*) from public.lessons l where l.coach_id = pr.id and l.sent_by is null),
      'lessons_taken', (select count(*) from public.lessons l where l.sent_by is null
                           and (l.player_id = pr.id or exists (select 1 from public.lesson_attendees la where la.lesson_id = l.id and la.player_id = pr.id))),
      'clips_sent', (select count(*) from public.lessons l where l.sent_by = pr.id and l.kind <> 'practice'),
      'practices', (select count(*) from public.lessons l where l.sent_by = pr.id and l.kind = 'practice'),
      'files', (select count(*) from public.lesson_media lm join public.lessons l on l.id = lm.lesson_id
                 where l.coach_id = pr.id or l.sent_by = pr.id),
      'bookings', (select count(*) from public.bookings b where b.coach_id = pr.id or b.player_id = pr.id),
      'bookings_ahead', (select count(*) from public.bookings b where (b.coach_id = pr.id or b.player_id = pr.id)
                            and b.status in ('requested', 'confirmed') and b.booking_date >= public.irish_today()),
      'messages_sent', (select count(*) from public.messages m where m.sender_id = pr.id),
      'threads', (select count(distinct (m.coach_id, m.player_id)) from public.messages m where m.coach_id = pr.id or m.player_id = pr.id),
      'drills_set', (select count(*) from public.drills d where d.coach_id = pr.id),
      'drills', (select count(*) from public.drills d where d.player_id = pr.id),
      'drills_done', (select count(*) from public.drills d where d.player_id = pr.id and d.done),
      'tips_given', (select count(*) from public.tips t where t.coach_id = pr.id),
      'tips', (select count(*) from public.tips t where t.player_id = pr.id),
      'reviews_written', (select count(*) from public.reviews r where r.player_id = pr.id),
      'reviews', (select count(*) from public.reviews r where r.coach_id = pr.id),
      'rating', (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.coach_id = pr.id),
      'imports', (select count(*) from public.lesson_imports b where b.imported_by = pr.id and b.status <> 'removed'),
      'devices', (select count(*) from public.push_subscriptions s where s.user_id = pr.id)),
    'last', jsonb_build_object(
      'lesson', (select max(l.lesson_date) from public.lessons l where l.coach_id = pr.id or l.player_id = pr.id),
      'message', (select max(m.created_at) from public.messages m where m.sender_id = pr.id),
      'booking', (select max(b.created_at) from public.bookings b where b.coach_id = pr.id or b.player_id = pr.id)),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action, 'reason', a.reason) order by a.at desc), '[]'::jsonb)
                  from (select * from public.admin_audit a2
                         where a2.target = pr.id and a2.action like 'account.%' order by a2.at desc limit 10) a)
  );
  return v;
end;
$fn$;

-- ---------- what the admin does to an account: each asks why ----------
create or replace function public.admin_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $fn$
declare v text := left(nullif(btrim(coalesce(p_reason, '')), ''), 500);
begin
  if v is null then
    raise exception 'Say why, in a few words. It is kept in the audit log.';
  end if;
  return v;
end;
$fn$;

-- The account the admin is about to act on: there, and not an admin's.
create or replace function public.admin_target(p_user uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'That account isn''t there any more.';
  end if;
  if exists (select 1 from public.admin_accounts a where a.user_id = p_user) then
    raise exception 'That is an admin account. Admin accounts are looked after in the SQL editor.';
  end if;
end;
$fn$;
revoke all on function public.admin_reason(text), public.admin_target(uuid) from public, anon, authenticated;

-- BAN (CLAUDE.md, "Banning an account"): sign-in refused from now —
-- banned_until a hundred years on, never 'infinity', which the auth
-- server cannot read — every session and refresh token removed, so the
-- phone is signed out within the hour its last token has left, and no
-- device sent another notification. Nothing of theirs is deleted.
create or replace function public.admin_ban(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  why      text;
  until    timestamptz := now() + interval '100 years';
  n_sess   int := 0;
  n_tok    int := 0;
  n_dev    int := 0;
  sessions text;
begin
  perform public.admin_must();
  why := public.admin_reason(p_reason);
  perform public.admin_target(p_user);
  update auth.users set banned_until = until where id = p_user;
  begin
    delete from auth.refresh_tokens where user_id = p_user::text;
    get diagnostics n_tok = row_count;
    delete from auth.sessions where user_id = p_user;
    get diagnostics n_sess = row_count;
    sessions := 'removed';
  exception when others then
    sessions := 'left to run out: ' || sqlerrm;
  end;
  delete from public.push_subscriptions where user_id = p_user;
  get diagnostics n_dev = row_count;
  perform public.admin_log('account.ban', p_user, why,
    jsonb_build_object('sessions', n_sess, 'tokens', n_tok, 'devices', n_dev, 'signed_out', sessions));
  return jsonb_build_object('banned_until', until, 'sessions', n_sess, 'devices', n_dev);
end;
$fn$;

-- UNBAN: sign-in allowed again, everything as it was.
create or replace function public.admin_unban(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  why text;
begin
  perform public.admin_must();
  why := public.admin_reason(p_reason);
  perform public.admin_target(p_user);
  update auth.users set banned_until = null where id = p_user;
  perform public.admin_log('account.unban', p_user, why);
  return jsonb_build_object('banned_until', null);
end;
$fn$;

-- DELETE AN ACCOUNT ON REQUEST: exactly what the person's own Delete
-- account does (delete_account_of, section 9) — their coaches, players
-- and family told as they would be, lessons with others kept for those
-- others — and the log keeps what was done, why, and the name, never
-- the address.
create or replace function public.admin_delete_account(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  why  text;
  pr   record;
begin
  perform public.admin_must();
  why := public.admin_reason(p_reason);
  perform public.admin_target(p_user);
  select p.name, p.role, p.account_type, p.date_of_birth, p.sport, p.created_at into pr from public.profiles p where p.id = p_user;
  perform public.delete_account_of(p_user);
  perform public.admin_log('account.delete', p_user, why,
    jsonb_build_object('kind', public.admin_kind(pr.role, pr.account_type, pr.date_of_birth), 'sport', pr.sport, 'joined', pr.created_at),
    p_label => coalesce(nullif(btrim(pr.name), ''), 'An account'));
  return jsonb_build_object('deleted', true, 'name', pr.name);
end;
$fn$;

-- A COPY OF AN ACCOUNT'S DATA ON REQUEST: exactly the file the person
-- would download themselves (export_my_data, section 9), read as them —
-- so the policies decide every row, as they do for the person, and the
-- copy holds nothing their own would not. The check and the log are
-- admin_export_check; the reading is admin_export_account, which runs as
-- the caller (security invoker), signed in for that one read as the
-- person, and then as the admin again.
create or replace function public.admin_export_check(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  why text;
begin
  perform public.admin_must();
  why := public.admin_reason(p_reason);
  perform public.admin_target(p_user);
  perform public.admin_log('account.export', p_user, why);
  return jsonb_build_object('email', (select u.email from auth.users u where u.id = p_user),
                            'name', (select p.name from public.profiles p where p.id = p_user));
end;
$fn$;

create or replace function public.admin_export_account(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  who        jsonb := public.admin_export_check(p_user, p_reason);
  was_claims text := current_setting('request.jwt.claims', true);
  was_sub    text := current_setting('request.jwt.claim.sub', true);
  v          jsonb;
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  v := public.export_my_data();
  perform set_config('request.jwt.claim.sub', coalesce(was_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  return coalesce(v, '{}'::jsonb) || jsonb_build_object('email', who ->> 'email');
end;
$fn$;

-- ---------- the pilot's codes and the switch (section 5b's helpers) ----------
create or replace function public.admin_access_codes()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_must();
  perform public.admin_log('codes.view', p_once => 'codes');
  return jsonb_build_object('open', public.coach_signup_open(),
    'codes', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc, c.code) from public.access_codes_listed() c), '[]'::jsonb));
end;
$fn$;

create or replace function public.admin_issue_access_code(p_label text default null, p_days int default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  me uuid;
  v  jsonb;
begin
  me := public.admin_must();
  v := public.access_code_new(me, p_label, p_days);
  perform public.admin_log('code.create', null, null, jsonb_build_object('code', v ->> 'code', 'label', v ->> 'label', 'days', p_days));
  return v;
end;
$fn$;

create or replace function public.admin_revoke_access_code(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_must();
  perform public.access_code_revoke(p_code);
  perform public.admin_log('code.revoke', null, null, jsonb_build_object('code', public.code_of(p_code)));
end;
$fn$;

create or replace function public.admin_set_coach_signup(p_open boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v boolean;
begin
  perform public.admin_must();
  v := public.coach_signup_set(p_open);
  perform public.admin_log(case when v then 'signup.open' else 'signup.code' end);
  return v;
end;
$fn$;

-- ---------- the website's feedback box, newest first ----------
create or replace function public.admin_feedback(p_limit int default 50, p_offset int default 0)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  lim int := least(greatest(coalesce(p_limit, 50), 1), 200);
  off int := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.admin_must();
  perform public.admin_log('feedback.view', p_once => 'feedback');
  return jsonb_build_object(
    'total', (select count(*) from public.pilot_feedback),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'body', f.body, 'created_at', f.created_at) order by f.created_at desc, f.id)
                        from (select * from public.pilot_feedback x order by x.created_at desc, x.id limit lim offset off) f), '[]'::jsonb));
end;
$fn$;

-- ---------- the log itself, newest first ----------
-- The actions — a ban, an unban, a deletion, a copy, a code, the switch —
-- and, asked for, the looks too.
create or replace function public.admin_audit_log(p_limit int default 50, p_offset int default 0, p_looks boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  lim int := least(greatest(coalesce(p_limit, 50), 1), 200);
  off int := greatest(coalesce(p_offset, 0), 0);
  v   jsonb;
begin
  perform public.admin_must();
  with shown as (
    select a.* from public.admin_audit a
     where coalesce(p_looks, false)
        or not (a.action like '%.view' or a.action in ('people.search', 'admin.open'))
  )
  select jsonb_build_object(
    'total', (select count(*) from shown),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'at', s.at, 'action', s.action, 'actor_email', s.actor_email,
                                                         'target', s.target, 'target_label', s.target_label, 'reason', s.reason,
                                                         'details', s.details - 'once') order by s.at desc, s.id)
                        from (select * from shown x order by x.at desc, x.id limit lim offset off) s), '[]'::jsonb))
    into v;
  return v;
end;
$fn$;

-- ---------- the system's health ----------
-- The jobs pg_cron runs and how each last went, the import's use today,
-- whether a notification can leave the database and how the sends went
-- in the last day (pg_net keeps each answer for hours), and the switch.
create or replace function public.admin_health()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_cron  jsonb;
  v_note  text;
  v_sends jsonb;
  today   date := public.irish_today();
begin
  perform public.admin_must();
  perform public.admin_log('health.view', p_once => 'health');
  if to_regclass('cron.job') is null then
    v_note := 'off';
  else
    begin
      execute $q$
        select coalesce(jsonb_agg(jsonb_build_object(
                 'name', j.jobname, 'schedule', j.schedule, 'active', j.active,
                 'last', (select jsonb_build_object('status', d.status, 'started', d.start_time, 'ended', d.end_time,
                                                    'message', left(d.return_message, 200))
                            from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc nulls last limit 1),
                 'failed_day', (select count(*) from cron.job_run_details d
                                 where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '1 day'))
               order by j.jobname), '[]'::jsonb)
          from cron.job j $q$ into v_cron;
      v_note := 'on';
    exception when others then
      v_cron := null;
      v_note := 'unreadable';
    end;
  end if;
  if to_regclass('net._http_response') is not null then
    begin
      execute $q$
        select jsonb_build_object('total', count(*),
                                  'ok', count(*) filter (where r.status_code between 200 and 299),
                                  'failed', count(*) filter (where r.status_code is null or r.status_code not between 200 and 299))
          from net._http_response r where r.created > now() - interval '1 day' $q$ into v_sends;
    exception when others then
      v_sends := null;
    end;
  end if;
  return jsonb_build_object(
    'now', now(),
    'postgres', current_setting('server_version', true),
    'cron', v_cron,
    'cron_state', v_note,
    'extensions', jsonb_build_object('pg_cron', exists (select 1 from pg_extension where extname = 'pg_cron'),
                                     'pg_net', exists (select 1 from pg_extension where extname = 'pg_net')),
    'push', jsonb_build_object(
      'configured', exists (select 1 from public.app_settings where key = 'push_url' and value <> '')
                    and exists (select 1 from public.app_settings where key = 'push_secret' and value <> ''),
      'trigger', exists (select 1 from pg_trigger where tgname = 'notifications_push'),
      'devices', (select count(*) from public.push_subscriptions),
      'sends_day', v_sends,
      'notices_day', (select count(*) from public.notifications n where n.created_at > now() - interval '1 day')),
    'imports', jsonb_build_object(
      'used_today', coalesce((select t.used from public.import_usage_total t where t.day = today), 0),
      'cap_today', 10000,
      'people_today', (select count(*) from public.import_usage x where x.day = today),
      'filling', (select count(*) from public.lesson_imports b where b.status = 'adding'),
      'done', (select count(*) from public.lesson_imports b where b.status = 'done')),
    'signup', jsonb_build_object('open', public.coach_signup_open()));
end;
$fn$;

-- Who may call what: the panel's functions are a signed-in person's to ask
-- (each refuses anybody but the admin account at aal2, in words); nothing
-- here is anybody's without a sign-in.
revoke all on function public.admin_whoami(), public.admin_dashboard(), public.admin_people(text, text, int, int, text),
                       public.admin_person(uuid), public.admin_ban(uuid, text), public.admin_unban(uuid, text),
                       public.admin_delete_account(uuid, text), public.admin_export_check(uuid, text),
                       public.admin_export_account(uuid, text), public.admin_access_codes(),
                       public.admin_issue_access_code(text, int), public.admin_revoke_access_code(text),
                       public.admin_set_coach_signup(boolean), public.admin_feedback(int, int),
                       public.admin_audit_log(int, int, boolean), public.admin_health()
  from public, anon;
grant execute on function public.admin_whoami(), public.admin_dashboard(), public.admin_people(text, text, int, int, text),
                          public.admin_person(uuid), public.admin_ban(uuid, text), public.admin_unban(uuid, text),
                          public.admin_delete_account(uuid, text), public.admin_export_check(uuid, text),
                          public.admin_export_account(uuid, text), public.admin_access_codes(),
                          public.admin_issue_access_code(text, int), public.admin_revoke_access_code(text),
                          public.admin_set_coach_signup(boolean), public.admin_feedback(int, int),
                          public.admin_audit_log(int, int, boolean), public.admin_health()
  to authenticated;


-- ============================================================
-- 14 · CHECK IT WORKED
--
-- The SQL editor runs as the owner of every table, and row-level
-- security never applies to the owner — so a plain "select" here says
-- nothing about the policies. The profiles policy once recursed on
-- every read while the editor reported everything fine. This block
-- runs the same reads as a signed-in stranger, and again with no
-- sign-in at all, and stops the whole file if any table errors or
-- shows that stranger a row. It cannot end looking healthy when it
-- isn't.
-- ============================================================
do $check$
declare
  fake  constant text := '00000000-0000-0000-0000-000000000000';
  every constant text[] := array['profiles', 'families', 'coach_requests', 'notifications', 'push_subscriptions',
                                 'lessons', 'lessons_view', 'lesson_media', 'lesson_attendees', 'drills',
                                 'tips', 'attendance_sessions', 'attendance_marks', 'bookings',
                                 'competitions', 'recurring', 'preferences', 'messages', 'reviews', 'group_absences',
                                 'player_coaches', 'lesson_imports', 'import_usage', 'import_usage_total', 'import_areas',
                                 'access_codes', 'access_code_misses', 'pilot_feedback', 'family_requests', 'former_links', 'lesson_shares',
                                 'admin_accounts', 'admin_audit'];
  -- the server's own tables: nobody signed in may read them at all, so a
  -- refusal there is the right answer, not a broken policy
  server_only constant text[] := array['import_usage', 'import_usage_total', 'import_areas',
                                       'access_codes', 'access_code_misses', 'pilot_feedback',
                                       'admin_accounts', 'admin_audit'];
  tbl        text;
  n          bigint;
  as_user    text := '';
  as_anon    text := '';
  profiles_r text;
  anon_r     text;
begin
  -- ---- as a signed-in person nobody is linked to ----
  begin
    execute 'set local role authenticated';
  exception when insufficient_privilege then
    insert into nosca_check values
      ('profiles_policy', 'NOT CHECKED — could not switch to the authenticated role here; sign in through the app to verify'),
      ('tables_as_user',  'NOT CHECKED'),
      ('tables_as_anon',  'NOT CHECKED');
    return;
  end;
  -- both spellings: auth.uid() reads one or the other depending on the project's age
  perform set_config('request.jwt.claim.sub', fake, true);
  perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', fake), true);

  begin
    select count(*) into n from public.profiles;
    profiles_r := format('OK — a signed-in stranger sees %s row(s); 0 is right', n);
  exception when others then
    execute 'reset role';
    raise exception 'profiles policy is broken — every sign-in would fail: % (%)', sqlerrm, sqlstate;
  end;

  foreach tbl in array every loop
    if tbl = 'profiles' then continue; end if;
    begin
      execute format('select count(*) from public.%I', tbl) into n;
      if n > 0 then
        as_user := as_user || format('%s shows %s row(s) to a stranger; ', tbl, n);
      end if;
      if tbl = any (server_only) then
        as_user := as_user || format('%s is readable by a signed-in person; ', tbl);
      end if;
    exception
      when insufficient_privilege then
        if not (tbl = any (server_only)) then as_user := as_user || format('%s: %s (%s); ', tbl, sqlerrm, sqlstate); end if;
      when others then
        as_user := as_user || format('%s: %s (%s); ', tbl, sqlerrm, sqlstate);
    end;
  end loop;
  execute 'reset role';

  -- ---- with no sign-in at all ----
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    execute 'set local role anon';
    foreach tbl in array every loop
      begin
        execute format('select count(*) from public.%I', tbl) into n;
        if n > 0 then
          as_anon := as_anon || format('%s shows %s row(s) without sign-in; ', tbl, n);
        end if;
      exception
        when insufficient_privilege then null;   -- no access at all is the right answer
        when others then as_anon := as_anon || format('%s: %s (%s); ', tbl, sqlerrm, sqlstate);
      end;
    end loop;
    execute 'reset role';
    anon_r := 'OK — nothing visible without signing in';
  exception when insufficient_privilege then
    execute 'reset role';
    anon_r := 'NOT CHECKED — could not switch to the anon role here';
  end;

  if as_user <> '' or as_anon <> '' then
    raise exception 'row-level security check failed — %', as_user || as_anon;
  end if;

  insert into nosca_check values
    ('profiles_policy', profiles_r),
    ('tables_as_user',  'OK — every table readable as a signed-in stranger, all empty'),
    ('tables_as_anon',  anon_r);
end
$check$;

-- The one row the editor shows. Everything meaningful is in it.
with
  want_tables as (
    select unnest(array['profiles', 'families', 'coach_requests', 'notifications', 'push_subscriptions',
                        'lessons', 'lesson_media', 'lesson_attendees', 'drills', 'tips',
                        'attendance_sessions', 'attendance_marks', 'bookings', 'competitions',
                        'recurring', 'preferences', 'messages', 'reviews', 'group_absences', 'player_coaches',
                        'lesson_imports', 'import_usage', 'import_usage_total', 'import_areas',
                        'access_codes', 'access_code_misses', 'family_requests', 'former_links', 'lesson_shares',
                        'admin_accounts', 'admin_audit']) as t
  ),
  want_functions as (
    select unnest(array['new_code', 'handle_new_user', 'find_coach_by_code', 'find_family_by_code',
                        'my_coach_id', 'is_junior_of', 'is_junior', 'my_family_id', 'my_family_member_ids',
                        'my_family_ids', 'my_family_coach_ids', 'my_players_guardian_ids', 'coach_of',
                        'my_pending_coach_ids', 'my_requesting_player_ids', 'coach_availability',
                        'my_attendance_session_ids', 'is_coach', 'my_player', 'drill_unchanged',
                        'is_coach_of', 'my_coach_ids', 'my_player_ids', 'coach_for', 'trg_coach_link', 'trg_coach_unlink',
                        'join_coach', 'respond_to_request', 'cancel_request', 'leave_coach',
                        'create_family', 'join_family', 'rename_family', 'leave_family',
                        'notify', 'adults_for', 'trg_lessons_notify', 'trg_lessons_rating_notify', 'trg_requests_notify', 'trg_bookings_notify',
                        'trg_messages_notify', 'trg_drills_notify', 'trg_tips_notify', 'trg_family_notify',
                        'delete_my_account', 'booking_unchanged', 'set_group_absence', 'trg_group_absences_notify',
                        'import_may', 'import_targets', 'import_upload_ok', 'import_held', 'import_begin', 'import_lessons',
                        'undo_import', 'import_gate', 'import_sweep_due', 'import_expire', 'import_refs', 'import_swept',
                        'import_span', 'trg_lesson_imports_notify', 'trg_import_guard', 'trg_import_media_gone',
                        'code_of', 'coach_signup_open', 'find_access_code', 'claim_access_code', 'is_admin',
                        'issue_access_code', 'revoke_access_code', 'list_access_codes', 'set_coach_signup',
                        'pilot_feedback_cap',
                        'cancel_ahead', 'part_ways', 'end_coaching', 'past_people', 'past_name_of',
                        'share_lessons', 'unshare_lessons', 'my_shared_lesson_ids', 'group_without', 'export_my_data', 'sweep_named', 'sweep_batches',
                        'caller_address', 'code_wait', 'code_missed', 'is_family_adult', 'family_has_junior', 'family_has_adult',
                        'family_name_of', 'family_answerers', 'may_answer_family', 'my_family_requester_ids',
                        'answer_family_request', 'cancel_family_request', 'new_family_code', 'remove_family_member',
                        'trg_family_requests_notify', 'trg_family_requests_close', 'trg_families_code_notify']) as f
    -- the door after sign-up (section 6b); a lesson deleted for both, a month
    -- on (section 10); a file a lesson still names (section 13)
    union all
    select unnest(array['release_claim', 'release_unconfirmed_code', 'release_unconfirmed_codes', 'become_coach',
                        'purge_deleted_lessons', 'media_named'])
    -- growing up, 16 and 18 (section 10d)
    union all
    select unnest(array['irish_today', 'junior_by', 'adult_by', 'manages_self_of', 'manages_self',
                        'growing_day', 'growing_coaches', 'growing_names', 'growing_tell', 'trg_profiles_dob_guard',
                        'trg_messages_sender_name', 'answer_self_step', 'ask_self_step', 'set_junior_birthday',
                        'graduate', 'age_steps'])
    -- the admin panel (section 13b), and the helpers it shares with section 5b and section 9
    union all
    select unnest(array['access_code_new', 'access_code_revoke', 'access_codes_listed', 'coach_signup_set', 'delete_account_of',
                        'is_platform_admin', 'admin_must', 'admin_kind', 'admin_label_of', 'admin_log', 'admin_seen',
                        'admin_reason', 'admin_target', 'admin_whoami', 'admin_dashboard', 'admin_people', 'admin_person',
                        'admin_ban', 'admin_unban', 'admin_delete_account', 'admin_export_check', 'admin_export_account',
                        'admin_access_codes', 'admin_issue_access_code', 'admin_revoke_access_code', 'admin_set_coach_signup',
                        'admin_feedback', 'admin_audit_log', 'admin_health', 'panel_ready'])
  ),
  have_functions as (
    select p.proname as f
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public'
  )
select
  (select format('%s of %s', count(*) filter (where to_regclass('public.' || t) is not null), count(*))
          || coalesce(' — missing: ' || string_agg(t, ', ') filter (where to_regclass('public.' || t) is null), '')
   from want_tables)                                                                as tables,

  (select case
     when to_regclass('public.lessons_view') is null then 'MISSING'
     when exists (select 1 from pg_class
                  where oid = 'public.lessons_view'::regclass
                    and 'security_invoker=true' = any (reloptions)) then 'OK'
     else 'RUNS AS OWNER — would show every lesson to everyone'
   end)                                                                             as lessons_view,

  (select exists (select 1 from pg_trigger
                  where tgname = 'on_auth_user_created'
                    and tgrelid = 'auth.users'::regclass))                          as signup_trigger,

  (select format('%s of %s', count(*) filter (where f in (select f from have_functions)), count(*))
          || coalesce(' — missing: ' || string_agg(f, ', ') filter (where f not in (select f from have_functions)), '')
   from want_functions)                                                             as functions,

  (select string_agg(tablename || ' ' || n, ', ' order by tablename)
   from (select tablename, count(*) as n
         from pg_policies where schemaname = 'public' group by tablename) x)        as policies,

  (select result from nosca_check where item = 'profiles_policy')                   as profiles_policy,
  (select result from nosca_check where item = 'tables_as_user')                    as tables_as_user,
  (select result from nosca_check where item = 'tables_as_anon')                    as tables_as_anon,
  (select result from nosca_check where item = 'storage_bucket')                    as storage_bucket,
  (select result from nosca_check where item = 'storage_policies')                  as storage_policies,

  (select count(*) from pg_trigger where tgname in ('lessons_notify', 'lessons_rating_notify', 'requests_notify', 'bookings_notify',
                                                    'messages_notify', 'drills_notify', 'tips_notify', 'family_notify'))
                                                                                    as notify_triggers,

  -- Is a notification able to LEAVE the database? The bell works either
  -- way; this says whether a phone hears about it with the app closed.
  (select case
     when not exists (select 1 from pg_trigger where tgname = 'notifications_push')
       then 'no — pg_net is not enabled, so nothing is sent'
     when not exists (select 1 from public.app_settings where key = 'push_url'    and value <> '')
       or not exists (select 1 from public.app_settings where key = 'push_secret' and value <> '')
       then 'trigger ready — add push_url and push_secret to app_settings'
     else 'yes — notifications post to the relay'
   end)                                                                             as push,
  (select case when exists (select 1 from pg_extension where extname = 'pg_cron')
     then 'scheduled, 8 am'
     else 'off — enable pg_cron under Database › Extensions and re-run' end)        as drill_reminders,
  (select case when exists (select 1 from pg_extension where extname = 'pg_cron')
     then 'scheduled, 6 pm the evening before'
     else 'off — enable pg_cron under Database › Extensions and re-run' end)        as lesson_reminders,
  -- growing up (section 10d): the sixteen step's and the eighteenth's notices,
  -- and the account made the person's own on the day
  (select case when exists (select 1 from pg_extension where extname = 'pg_cron')
     then format('scheduled, 9 am — %s junior(s) allowed to book and message, %s waiting on an answer',
                 (select count(*) from public.profiles p where public.junior_by(p.role, p.account_type, p.date_of_birth)
                    and p.self_ok_at is not null and (p.self_no_at is null or p.self_no_at < p.self_ok_at)),
                 (select count(*) from public.profiles p where public.junior_by(p.role, p.account_type, p.date_of_birth)
                    and p.date_of_birth is not null and public.irish_today() >= public.growing_day(p.date_of_birth, 16) - 30
                    and p.self_ok_at is null and p.self_no_at is null))
     else 'off — enable pg_cron under Database › Extensions and re-run' end)        as age_steps,
  -- the WhatsApp import: ready once this has run; a coach sees Import once
  -- the function's key is set on Netlify (netlify/functions/lesson-import.mjs)
  (select format('ready — %s areas, %s import(s), %s still filling',
                 (select count(*) from public.import_areas),
                 (select count(*) from public.lesson_imports where status = 'done'),
                 (select count(*) from public.lesson_imports where status = 'adding')))  as imports,
  -- the pilot's door (section 5b): whether a coach needs an access code,
  -- how many are out, and whose account issues them — or that nobody's
  -- does yet, which is the one line the founder still has to run
  (select case when public.coach_signup_open()
     then 'open to all coaches — no code is asked for'
     else format('by access code — %s unused, %s used; %s',
                 (select count(*) from public.access_codes
                  where used_at is null and revoked_at is null and (expires_at is null or expires_at > now())),
                 (select count(*) from public.access_codes where used_at is not null),
                 coalesce((select 'issued by ' || string_agg(name, ', ' order by name) from public.profiles where is_admin),
                          'NOBODY CAN ISSUE ONE YET — set is_admin on your own account (the line under 5b)'))
   end)                                                                             as coach_signup,
  -- the admin panel (section 13b): ready, and whether an admin account has
  -- been named yet — the one line under 13b, once
  (select case when exists (select 1 from public.admin_accounts)
     then format('ready — %s admin account(s); open /admin to sign in', (select count(*) from public.admin_accounts))
     else 'ready — no admin account yet: make one and run the line under 13b' end)  as admin_panel,
  (select count(*) from auth.users)                                                 as accounts,
  (select count(*) from public.profiles)                                            as profiles,
  (select count(*) from public.families)                                            as families;
