# Nosca — working notes for Claude Code

Nosca (an anglicised spelling of the Irish word *nascadh*, which means
linking — the founder's own account, 23 November; "nasc" alone is not
where it came from, and the website says "From the Irish nascadh,
linking.") is a premium multi-sport coaching app:
golf, tennis, rowing, squash, padel, equestrian. A coach side and a
player side, plus parent and under-18 variants. Ireland-only,
English-only pilot. Vite + React + Tailwind + Supabase, deployed on
Netlify. The look is deliberately restrained — sport colour tints, it
never floods.

## Before every push

1. `npm run check` — undeclared names, JSX tags that resolve to nothing,
   duplicate attributes. The build does not catch these; they build
   clean and crash in the browser. A sign-in that blanked the whole app
   with "loadError is not defined" was exactly this.
2. `npm run build` — the deploy runs this. A failed build leaves Netlify
   serving the last good one, so fixes appear to do nothing.
3. `supabase/test/run.sh` whenever `supabase/nosca.sql` changed — runs
   it on a throwaway Postgres, twice, plus behaviour.sql's checks (417
   passing on 12 December) and three upgrade paths. The push path stubs `net.http_post` and asserts
   that one notification enqueues exactly one request: `notify_push()`
   swallows every error by design, so a broken one passes any test that
   only checks the trigger exists — two such breakages shipped. Each
   section of `behaviour.sql` keeps its own temp table, number and last
   line (`t_16`, `say16`): three sections written as "15" on their own
   branches were merged onto one table, the merge dropped a block's last
   two lines, and psql stopped at section 16 — two sections never ran,
   behind a count of two FAILs (fixed 12 December).
4. Render it. The Playwright scripts under `scripts/e2e/` drive the
   built app against a mocked Supabase: sign-up for every role, codes
   both ways, deletion, the walkthrough's ring alignment, a seed sweep
   that crawls every screen as each role (and records console warnings
   as failures), `coach-day.cjs` for the plus, the call-off and Cancel
   behind their passwords and the Download discs, `dead-ends.cjs` which
   taps every control as every role
   and fails on any that does nothing, `polish-shots.cjs` for a
   screenshot of every screen the founder looks at first, and
   `admin.cjs` for the admin panel at `/admin`, signed in with its own
   account and an authenticator's code.

Deploys cost credits. Get it right locally first.

A Routine runs `docs/cycles/README.md` every morning: research, one to
three small items, the full verification, merge, and a dated summary in
`docs/cycles/` that the next run reads first. Steer it with an issue
titled "Cycle".

The launch's decisions live in `docs/launch/DECISIONS.md`. When the founder decides anything about
the launch, the prices or the marketing, write it there in the same session and update the Launch Book
(https://claude.ai/artifact/2sK2tixQYUDmK3zG5yqDrt). The weekly task "Nosca weekly social post" (Fridays)
keeps the Launch Book in line with that file and adds the week's post to the Nosca Social Kit
(https://claude.ai/artifact/KoBjGQYD7vNcm7iSrUsh9Z).

A deploy reaches a phone only when the app is fully relaunched: a
home-screen app that is merely backgrounded resumes the bundle it was
opened with. So the build stamps its time into the bundle and into
`/version.json` (vite.config.js), Settings › Version shows which build
a phone is running, and the app compares itself against the server on
every return to the front and reloads itself when it is newer and
nothing is open; signed out, the front door asks the same and reloads
only when nothing typed would be lost (the bullet "The front door
updates itself"). **Sync**, the row beneath Version, is the same check
by hand (`syncBuild`): the newest build loads, or the toast says "Up to
date" with the build it has, or why the server could not be asked —
the founder asked for one tap to be sure of being current. Before
chasing a fix that "did not come through", ask for the Version row —
three rounds were spent on fixes that had landed.

## The live tree — nothing else is reached

```
main.jsx → App.jsx (auth gate)
             ├── lib/AuthContext.jsx   session + profile
             ├── pages/Auth.jsx        sign-up / sign-in
             ├── pages/Arrival.jsx     once, after sign-up — the code, the walkthrough
             ├── pages/Install.jsx     /install — the Home Screen guide the card's code opens
             ├── lib/install.js        the device, and the browser's own install offer
             ├── lib/useNoscaData.js   every database read and write
             └── Nosca.jsx             the entire UI (~14k lines, ~360 components)
                   ├── lib/useCapture.js
                   ├── lib/importJob.js      whether an import is running (eager, tiny)
                   └── lib/chatImport/       the WhatsApp import (a lazy chunk, behind its gate)

admin.html → admin/main.jsx → admin/AdminApp.jsx   /admin, the admin panel (12 December)
               ├── admin/client.js    its own Supabase client and sign-in
               └── admin/*.jsx        the doors, Overview, People, Person, Codes, Feedback, Audit, System
```

`src/Nosca.jsx` is both the design prototype and the production UI.
`src/pages/*` (except Auth.jsx, Arrival.jsx and Install.jsx),
`src/components/*` and `App.pilot.jsx.bak` are dead code from an
abandoned multi-file approach. `?demo`, `#demo` or `/demo` renders the design harness with
seeded data and no account.

## Rules — each of these cost a deploy to learn

- **The renovation (12 December): the before, made petite and calm. Duolingo capsule keys on solid ledges, no glow
  anywhere, your face alone in the header, one clean colour family a sport.** The founder swiped the 37 before/after
  pairs of the Pavilion (the bullet below) and preferred the before ("I actually prefer all of the befores … all I
  wanted was a luxury premium upgrade"). Of the keys: "one of the biggest problems that identifies an AI site is having
  the glowing things around the button … bring back the Duolingo buttons … rounder … the smaller, more petite round
  buttons … they click like a physical button". Of the header: "so confusing … maybe we can just have the profile
  picture, and then when you click on it, that's how you access it all". Of the faces: "the golden circles … very,
  very, very tacky … the default photo, the colours of it should match the sport". Of the tab bar: "go way back, find
  the code, bring it back". So Nosca.jsx and Auth.jsx went back to db0c100 (main before #207), and on that base:
  - **Keys** (`press3d(c, h, by, extra, lit)`, `KEY_LEDGE` 3, `LIP_H` = `LIP_PRESS` = 4, `keyRadius`). Every key that
    acts or is chosen is a capsule on a SOLID ledge, with no blur of any kind. The press sinks the WHOLE ledge
    (`data-by` is the ledge's height; `.n-key` sinks 3). The one finish is a 1px lit edge inside the top of the face:
    `ENAMEL` (white at .18) on a deep face, `LIT` (.65) on a pale or white one. A deep `.n-key` drawn by hand sets
    `--key-lit: ENAMEL`. KEY_SHEEN, StudioLight and `DEEP_AMBIENT` are gone.
  - **Key sizes**, the face as drawn (every key still answers a 44 finger):
    - the `Button` 48 on its 4, 16/600;
    - a word key 44 on 3: the plus sheet's eight, the account sheet's two, the log's areas, Drills · Tip;
    - two across with a glyph 48: the roster's Add player · New group, the group page's two;
    - round keys 52 three across, 48 four, 42 more;
    - `TimeGrid` and the free times of Hours and EditDay 44 (EditDay's booked tile keeps 52 and 18 for who is on it);
    - Accept · Decline, Manage and the like 36;
    - `PlusKey` and the download disc on a 2px ledge.
    A key drawn by hand on the control's corner (10 or 12) is made a capsule by one CSS rule.
  - **Cards** are db0c100's: white on a 1.5px `#E2E2E7` line and a solid 2px ledge, radius 20, rules 1.5px `#EBEBF0`.
    A deep card (the next lesson, the coach's card, the burst's medal, an empty tab) stands on its 4px ledge with the
    lit edge and nothing else.
  - **The tab bar** is 91040b2's: a 50 × 38 capsule of the sport's colour at 13% round the tab that is on, with a 2px
    lip of it along its foot (`PILL_LIP`), the bar's 5% wash of the sport, the icon 2.2 on and 1.8 off. The gold bar
    under the icon (`data-tab-mark`) is gone; carried by a finger the capsule lifts to 24%, with no glow.
  - **The header is your face** (`HeaderFace`): the mark at the left of a root screen and the person's own face, 36,
    at the right, and nothing else. The count of unread notices rides on the face's corner (`[data-count]`). The face
    opens the account sheet for EVERY role (a coach's opened Settings), and its first row is three round keys,
    **Alerts · Search · Saved** (`sheet-quick`; `sheet-alerts`, `sheet-search`, `sheet-saved`). "Alerts", never
    "Notifications": the screen is Alerts, and Settings › Notifications is another page. The face keeps
    `data-tour="profile-pill"` and "Your profile". A pushed screen's feed carries a round neutral Back at its left
    (`FeedBack`), and `NoCoach`'s header is the face too.
  - **The mock reaches what moved the way a person does** (mock.cjs). `tap(page, sel)` asked for the header's Alerts,
    Search or Saved where it is not on the screen opens the face and taps the sheet's key (`viaSheet`). A Settings row
    asked for while the sheet is open goes through its Settings key (`toSetting`, `hasSetting`). `openAccount`,
    `fromAccount`, `toSettings` and `sheetHas` say it in a suite; `bellCount` reads the face's count.
  - **Faces carry no gold.** A face with no picture is the sport's pale disc (`famOf(lead).disc`) with the initials in
    the serif in the lead, and no ring. A picture stands on a 0.5px neutral hairline; a face on a deep card in a 1px
    ring of white at .22. The account sheet's portrait is 64 and the name 24.
  - **One List · Feed everywhere: `Segmented`.** A capsule track of the wash (a solid white track over a film, `film`)
    with a capsule thumb of the sport's pale on its ring and a 2px ledge, the chosen word in the lead. `compact` (124,
    112 at 350 and under) shares a line: the archive's search, Import review's count line. At 350 and under the
    archive's switch takes a line of its own under the search. `ViewToggle`, the bare words over the film and the
    feed's dark scrim are gone.
  - **One clean family a sport** (`FAM`, `famOf`): each lead's face (L .945), ring (.86), ledge (.74) and face disc
    (.905), made in OKLCH on its own hue, the chroma held lower on the blue, purple and red sports. A coach's own
    colour outside the table is mixed toward white. Read by `fillOf`, `roundOf`, `SEL` (the pale face in a ring of the
    lead, on a ledge of the lead made light), the blank poster, today's day (the pale fill, the figure in the lead),
    and the bell's nameless disc and its badge (the lead: one family, never a colour a kind). `RED_KEY` is the brick's
    clean pale `#FCECE9`, ring `#E7C9C4`, ledge `#C99F99`, the word `DANGER` (6.4:1).
  - **Gold is the brand mark and a filled star.** Gone from the app: the rule under every title (`data-title-rule`,
    sign-up's too), the tab's bar, today's ring, the gold words on deep cards (`foilOn` returns `ON_DEEP`, white at
    .72), the pinstripes on in-app cards (`CardFoil`: the next lesson, the player file's band, the coach's card), the
    rings on `EmptyState`, `EmptyHero`, the feed's seal and the Logged medal, and the line under the invite code. The
    business card's own pictures keep their gold: the splash, the landing's mark and rule, the Arrival code, the About
    card and /install. **The founder's call:** whether the pinstripes come back on the one deep card.
  - **The account sheet** opens on the person for every real account (a parent's too, whose own "You" row is then not
    drawn under it): Alerts · Search · Saved; Add a coach · Join a family (or Your family) as 44 word keys; then the
    coach (no "Your coach" label: the row reads "Tennis coach"; a request reads "Asked"); then the rows. A coach's
    sheet has no Progress or Tips (those are a player's).
  This supersedes, where they say otherwise: the whole of "The Pavilion" bar the person-first account sheet and the
  capsule shape; "The header is two keys"; the gold's places under "Gold as foil" (the tab's mark, today's ring, the
  card's pinstripes, the title rule); the Segmented's thumb "a key" in white; `ViewToggle` under "One grammar"; the plus
  sheet's 60-tall keys and the Button's 52; and the coach's face opening Settings. `keys.cjs`, `boxes.cjs`, `ease.cjs`,
  `lists.cjs`, `narrow.cjs`, `person-row.cjs`, `account-sheet.cjs`, `hit-areas.cjs`, `notifications.cjs`, `premium.cjs`,
  `sprint-3.cjs`, `multi-coach.cjs`, `diary.cjs`, `feed.cjs`, `families-requests.cjs`, `calendar-day.cjs`, `core-loop.cjs`
  and `type-floor.cjs` read it; the rest reach the moved keys through `M.tap`. **Not done here:** the website's
  pictures of the app are still the Pavilion's (5aa2eae) and are retaken from this look in their own round.

- **Real people are never seeded (5 December).** The design harness is
  public — `?demo`, `#demo` and `/demo` open it with no account, and
  this repository is public too — and until today it carried the
  founder's own family as "a real household rather than sample data":
  the parents and the children by name, their ages and the month each
  turns 18, their clubs and their coaches; one parent's name was a row
  of the default roster and a person in three suites. The harness
  carries an invented household now (`HOUSEHOLD`, `loadHousehold`, the
  toolbar's Lavelle key) with the same shape and nothing true in it: two
  parents, five children across two sports, two coaches, a rained-off
  lesson, a child with no coach yet, one very competitive
  fourteen-year-old. So nothing in the seed, a suite, a fixture, a doc
  or a screenshot may be a real person's name or a real person's club,
  and what the harness shows as an address or a number must be one
  nobody can own: a seeded address ends `example.com` or `.example`, a
  seeded phone number is one of ComReg's drama numbers (020 91X XXXX,
  written `+353 20 91…`). Grep the tree for a name before it goes into
  the seed, and a real one found there comes out the same day. The
  founder's own name stays where he put it, on his business card
  (`scripts/business-card.py`, the website's card).
  **Nor a real club (11 December).** The demo's coaches stood at real
  clubs (Neptune RC, Commercial RC, Fitzwilliam LTC, Sutton Squash, Padel
  Dublin, Sandyford Padel). Their clubs are invented now, and the suites'
  Portmarnock is the demo's Heronsford.
- **The harness names no price and sells nothing (5 December).**
  `docs/launch/DECISIONS.md`, 28 November: "no price appears on the
  website or in the app" — and the harness is the app, public at
  `?demo`. Taken out of it: the sign-up sketch's plan picker (three
  plans, their euro prices, "Start 30 days free"), the Subscription
  screen and the two Settings rows that led to it, the Help question
  about cancelling one, the coach's "Your subscription" notification
  category, "Plan" and "Free until" on the code screen, the
  subscription clause of the harness's Delete sheet, and "PROVISIONAL
  NAME" under the harness's mark. The sketch now runs club, code,
  setup. What a grep of the built app still finds is neither: its one
  `€` is in the import's list of payment words to take out of a chat
  (the `job` chunk), and its only "Subscription" is the browser's own
  push names (`getSubscription`, the worker's `oldSubscription`).
  **It shows nothing that did not happen either (11 December, the design
  audit's Appendix D).** Removed:
  - the coach's three invented reviews (its Reviews reads "No reviews
    yet", as a real coach with none does);
  - "watched 95%", "100 lessons on Nosca", "Handicap down to 12.4" and
    "12°C, light wind";
  - Connections: the whole screen of integrations Nosca does not have
    (Apple Health, TrackMan, Strava, Playtomic, Concept2), with its row
    and route;
  - "They join free";
  - "revenue";
  - the "now live" line;
  - "Pays in cash";
  - Competitions' "Worth sharpening" block;
  - the categories of notices Nosca never sends.
  Its seeded times and days are the app's own forms ("9:15 am", "Wed 22
  Jul"), never "20 min ago" or "09:15". A seed that claims a result, a
  figure or an integration is the founder's product speaking. If it is
  not true of the live app, it does not go in.
- **The name in a sentence is Nosca; NOSCA is drawn (11 December).**
  - `NAME` ("Nosca") is the word inside every sentence: the invitations
    ("Join me on Nosca"), the exported files, a mail's subject, the legal
    pages.
  - `BRAND` ("NOSCA") and `BRAND_NAME` are the wordmark as drawn: the
    splash's word, the lockups, the business card.
  - The exported lesson log and season report are the app's white page in
    its neutral greys, their labels in sentence case. `core-loop.cjs` (b)
    and `progress.cjs` (f4b) fail on any other colour, any spaced
    capitals, or "NOSCA".
- **Profile pictures are listed by nobody (5 December, the systems
  audit).** The `avatars` bucket is public, so a picture's own address
  (`<account id>/avatar-<time>.jpg`, given out only by a profile row the
  reader may see) serves it with no policy asked. A SELECT policy on a
  public bucket decides something else — who may **list** it — and
  "avatars: anyone can see a picture" (`for select to anon,
  authenticated using (bucket_id = 'avatars')`) let anybody, signed in or
  not, list every account's id and every picture's name, children's
  included, while the comment on the bucket said they were listed
  nowhere. It is dropped; "avatars: see your own picture's file" is the
  person's own folder, which is all that replacing a picture (an upsert
  reads the old row), removing one and deleting an account (which lists
  the folder first) need. **Never give a public bucket a select policy
  for everybody.** Where nosca.sql may not change storage rules the old
  one stays, and the last row's `storage_policies` then ends "AND DELETE
  the policy …" (README, Part 2). run.sh's `storage` database asks as
  nobody, a stranger and the owner; the mock's listing says the same,
  `own-rows.cjs` (n). **Only the live project can show** the Storage
  API's list answering nothing and an upload still landing: the local
  database has the table and its rules, not the Storage server.
- **The feedback box takes a few words, not a flood (5 December, the
  systems audit).** `pilot_feedback` is the public website's box, posted
  with the public key and no sign-in, and it took any number of
  2,000-character posts from anybody for ever. It cannot ask for a
  sign-in, so it counts (`pilot_feedback_cap`, a before-insert trigger):
  five posts a day from one sender — the account where there is one,
  otherwise the address the API passes on, kept only as an md5
  fingerprint in `who` and wiped after a day — and a hundred a day from
  everybody; the next is refused with SQLSTATE `PT429`, which the API
  answers as HTTP 429, and the website says it could not send. Nobody
  reads the table through the API (it is in section 14's own check now).
  A table the public may write without signing in needs a count like
  this one before it ships. behaviour.sql 14; `own-rows.cjs` (o).
- **A coach's account needs an access code — the pilot's door (5
  December).** The founder: "we are now accepting coaches to test the
  pilot, and they will contact me for a code." So a COACH account is made
  only with a code he issued: one code, one coach, once (at sign-up, or
  since 12 December from a player's own Account: the bullet "A player
  coaches too"). Players, parents and juniors join as they always did,
  and no account that exists is touched. What a later session keeps:
  - **The database decides, in the sign-up's own transaction** (nosca.sql
    5b). `handle_new_user()` claims the code from the metadata
    (`access_code`) with one `update … where used_at is null and
    revoked_at is null and not expired` (`claim_access_code`): two
    sign-ups racing for one code queue on its row and the second finds it
    spent; a sign-up that fails afterwards rolls the claim back, so a code
    is never burnt by a failure. A coach with no good code is **refused**
    (SQLSTATE `NSC01`) — the trigger's one deliberate raise, and the only
    one: the auth server answers "Database error saving new user", no
    user and no profile exist, the address stays free. Every other fault
    in the trigger still ends in a bare player profile.
  - **The codes** (`access_codes`): `new_code()`'s alphabet, now drawn
    from `gen_random_uuid()` and unique across coach, family and access
    codes; a label in the founder's words (name · sport · club), an
    optional expiry, `revoked_at`, `used_by` · `used_at`. No browser reads
    the table. A used code stays used when its coach's account is deleted
    (`used_by` goes null, no name is kept), except a claim by an account
    nobody ever confirmed or signed in to, which comes back (the bullet
    "The lifecycle audit's last gaps"); a used code cannot be revoked,
    and revoking never touches a coach.
  - **The check** is `find_access_code(code)`, callable signed out like
    `find_coach_by_code`: one word — ok · used · revoked · expired — or no
    row, never the label and never whose it was. Wrong codes are counted
    (`access_code_misses`: eight from one address in ten minutes, two
    hundred from everywhere in an hour) and the answer is then `wait`; the
    claim is never slowed, so the sign-up screen lets a coach carry on
    unchecked and the database decides.
  - **The founder's screen** is Settings › **Pilot codes** (`PilotCodes`,
    route `pilotCodes`, `settings-pilot`), the first row of Settings for
    the one account with `profiles.is_admin` and offered to nobody else:
    the plus, a line for whom (optional), For good · 7 days · 30 days,
    Create — the code large on its card with Copy link and Share
    (`accessLink`: the app's address with `?access=CODE`); every code with
    where it stands, the unused first; an unused row unfolds to Copy link
    · Share · Revoke. `is_admin` is set in the SQL editor and nowhere else
    (it is not in the profiles grant; the line is under 5b), read only
    through AuthContext's `select("*")` — **never add it to a select
    list**, a project without the column would fail the whole read — and
    every function behind the screen refuses anyone else in words ("Only
    the pilot's own account can do that."). The admin panel's Codes holds
    the same list, new code, revoke and switch, through the same helpers
    (`access_code_new`, `access_code_revoke`, `access_codes_listed`,
    `coach_signup_set`; 12 December, the next bullet).
  - **The switch** is one row of `app_settings` (`coach_signup` = `open`),
    thrown from the same screen (Coach sign-up: By code · Open to all,
    which asks before it opens) or by the one SQL line under 5b: sign-up
    is then open to every coach with no release and no code asked for —
    February's. Re-running nosca.sql never changes it.
  - **Sign-up** (Auth.jsx): Join as › Coach goes to **Access code**
    (`AccessStep`: "Open to all coaches from February 2027", the six
    boxes checked as they are typed, one quiet line to @noscasports on
    Instagram) before Main sport; `?access=CODE` opens the landing as
    invited and Create account goes straight to the code, never to Join
    as. The door is asked once on arrival (`coach_signup_open`); open, or
    a project whose SQL has not been re-run (PGRST202), shows no step and
    sends no code. A refusal at Create account asks the code again and
    says why on its step, once.
  - **The mock keeps the same door** (`db.coachSignup`, `M.addAccessCode`,
    `db.noAccess`): a suite that signs a coach up adds a code first.
  A wiped or new project has nobody to issue the first code: the two SQL
  lines under 5b make the first code and name the founder's account.
  behaviour.sql 0 and 13, run.sh's `door` database (two real connections
  racing for one code); `access-codes.cjs`, `signup.cjs`,
  `auth-basics.cjs`.
- **The admin panel is its own page, its own account and a second factor
  (12 December).** The founder: "a separate admin login … completely
  separate … still be usable when it goes onto the App Store … a
  permanent thing".
  - **Its own page.** `admin.html` and `src/admin/` are a second Vite
    entry at `/admin` (netlify.toml, before the catch-all). It imports
    nothing of Nosca.jsx and the app nothing of it; the app's offline
    copy keeps none of it (`appReach`), and the native shell carries
    none of it (`nativeNoAdmin`; Apple 2.3.1).
  - **Its own sign-in.** A second Supabase client (storage key
    `nosca.admin.auth`) signs the panel in beside the app as another
    account, named by the line under nosca.sql 13b (`admin_accounts`,
    never `profiles.is_admin`). Every sign-in takes an authenticator's
    six digits too: nothing admin works below `aal2`
    (`is_platform_admin()`).
  - **Every `admin_*` function** asks `admin_must()` first, writes
    `admin_audit` through `admin_log()`, is revoked from public and anon
    and is security definer with its `search_path`, and a new one does
    all four; the copy alone is an invoker (`admin_export_account` reads
    `export_my_data()` as the person once `admin_export_check` passes).
    A ban, a lift, a deletion and a copy each need a reason, and are the
    app's own: the ban under Database below, and `delete_account_of()`,
    which `delete_my_account()` calls too.
  - **Never the words:** a person's page is counts and days, never a
    message, a note, a tip or a review; admin accounts are in no list or
    count. Before the SQL is re-run the page says so (`panel_ready()`).
  behaviour.sql 19; `admin.cjs` (98); `db.admins`, `M.mfaCode`,
  `M.seedAdminWorld`, `db.noAdmin`.
- **A coach writes for their own players, and nobody else's (5
  December).** Every policy that let "the coach" write a row asked only
  that the row's `coach_id` was the caller's own id, which any signed-in
  account can write, a player's too. So anybody who knew a player's id (a
  former coach, a coach the player once asked) could put a lesson, a
  clip, a drill, a tip, a booking, a register's mark or a group lesson's
  "was there" in front of that player, and section 10's triggers told the
  player and a junior's parents of each one. Now `is_coach()` and
  `my_player(player)` (section 7) stand in every with-check a coach
  writes through: lessons, lesson_media, lesson_attendees, drills, tips,
  the registers, bookings, competitions, recurring. The row must be by a
  coach and for somebody whose `coach_id` names them **now**, or for no
  player at all (a group's). What a coach already has stays theirs to
  read; a file or a name on a lesson's roll comes off only while the
  player is still theirs (12 December, the bullet "The lifecycle audit's
  last gaps"); a lesson left in the diary with somebody who has gone
  may be called off (cancelled, or for the weather with its day;
  `booking_unchanged` holds the rest) and nothing else, `move_booking()`
  keeps the same rule in words, and the player's half of a drill is its
  tick (`drill_unchanged`). The app says a refusal as "They're not on
  your roster any more." (`said` in useNoscaData), and To review holds
  only clips from people the coach has now (`clipsToReview`, the
  `coached` flag on `data.people`). A new table a coach writes needs the
  same two functions in its with-check, and the mock's `forPlayer` /
  `myPlayer` beside it. behaviour.sql 12; `own-rows.cjs` (e)–(m).
- **A person changes their own details, never what they are (5
  December).** `grant update on profiles` was the whole row's and the
  policy pinned only `coach_id` and `family_id`: one request wrote
  `role = 'coach'` (and an invite code) onto a player's own row, and a
  junior wrote themselves an adult. The grant is now seven columns —
  name, sport, date_of_birth, phone, club, avatar_path, bio, the ones
  Account writes — so **a column added to `profiles` is the person's to
  change only once it is added to that grant** (and to `PROFILE_OWN` in
  mock.cjs). And nobody edits themselves across eighteen: an adult's date
  of birth is theirs to correct on their own side of it, never from under
  18 to adult or back (the policy's with-check; `updateProfile` says "A
  date of birth can't move an account across 18 here. Contact us to
  change it." before the database refuses); a junior's is the adults'
  alone since 11 December (`set_junior_birthday`;
  `trg_profiles_dob_guard` refuses the junior's own, a correction
  included). A real mistake across the line is put right in the SQL
  editor, and a junior who turns 18 graduates by the morning's job (the
  bullet "A junior is the date first"). behaviour.sql 11;
  `own-rows.cjs` (a)–(d2).

- **The mock deletes a lesson, and hands back only the names the reader
  may read (5 December).** Two more places it was kinder than the
  database. A `DELETE` on `lessons` answered the rows and removed
  none, so no suite could see the coach's own Delete do anything: it
  removes the row now, and what hangs off it as the foreign keys say —
  its files' rows, who was at it and a tip tied to it go; a booking
  logged as it and a thread line that opened it stay, unlinked —
  `bin.cjs` (ci), (cj). And `lessons_view` is `security_invoker`: its
  `who` and `coach_name` are joined off `profiles` under the reader's
  own policy, so once a player has left, the coach's past lessons with
  them come back with no name, and the player's with no coach's name.
  The mock handed both over whatever the link. It answers null now —
  which is how the app has always met a real project: "what the app
  shows a coach of a player who has left" is the founder's to decide
  (the handoff's report), and no suite could even see the question.
- **The mock reads PostgREST's filters as PostgREST does (12 December).**
  It split an `or=(…)` at every comma and did not read `not.` at all: a
  filter it could not read was dropped, and rows the database would
  leave alone came back or were changed. Marking a thread read
  (`id=in.(…)&or=(sender_id.is.null,sender_id.neq.<me>)`, since 11
  December) was one; `core-loop.cjs` (c) holds it now. The mock parses
  `col=[not.]op.value` and the trees `or`, `and`, `not.or` and
  `not.and`, nested, quoted values included, with eq, neq, gt, gte, lt,
  lte, like, ilike, match, imatch, in, is and isdistinct, each read with
  SQL's three values: a comparison with null is null, and a row is kept
  only where the whole condition is true. A filter PostgREST cannot read
  is its 400 (PGRST100), never a filter dropped.
- **A newer build waits for an upload, and a full bucket says so
  (5 December).** The app reloads itself for a newer build on a return
  to the front "when nothing is open" (`quietRef`: a root screen, no
  sheet, no import running) — and Today with a file going up is exactly
  that: a root tab with no sheet, so the reload ended the upload behind
  the coach's back, and a mark-up take still being made was simply
  gone. `uploadsMoving()` (any item of `data.uploads` uploading or
  making) keeps the app quiet-not, and Sync by hand says "Uploading.
  Try again in a moment." And a file the project had no room for was
  told it was "Too big for the storage limit (50 MB)" — "quota
  exceeded" matched the size rule's `exceeded`: no room is asked first,
  as the import already asked it, and reads "Storage is full".
  `upload-outbox.cjs` (h), (i).
- **The front door updates itself, and never loses what was typed (12
  December).** Only the signed-in app compared itself with
  `/version.json`, so a tab left on Sign in ran the bundle it was opened
  with: on 11 December the founder's tab on nosca.ie said the raw "Error
  sending recovery email" four hours after the build that words it.
  `useFrontDoorUpdate` (App.jsx; `serverBuild` and `typedOnPage` in
  src/lib/build.js) asks on every return to the front while the front
  door shows (signed out, /install, /terms, /privacy), at most once a
  minute, and never in the harness, under the signed-in app, over an
  email's held link or over a reset's New password. It reloads only to
  a newer build, and only when nothing typed would be lost: no field
  holds words but an email address, no request is on its way, and
  sign-up holds nothing from an earlier step. Just before, Auth writes
  down the step, the role, the sport, the email and the inbox waited on
  (`nosca.auth.resume`, read once within two minutes), and a join,
  family or access code goes back into the address, so the page reopens
  where the person was. `sync.cjs` (i)–(p).
- **A file on its way up is kept on the phone until it has landed — the
  outbox (5 December).** The files of a lesson lived only in the tab's
  memory while they uploaded behind the coach's back. A reload, a dead
  battery or a phone that put the app away mid-upload left the lesson
  logged with no clip and nothing said, and a clip filmed in the app
  was gone for good. `uploadFiles` now puts each file in the offline
  store's `outbox` (IndexedDB: the lesson, the path, the file) and
  takes it out when it lands; the first good load of the next open
  sends whatever is still there, under the same strip and the same
  Retry. A file has one path for every try (`__noscaPath`): a later try
  asks first whether its row is already there, and a path the bucket
  already holds is that same file landed with only its row to write —
  a retry after a lost answer used to send a second copy beside the
  first. A file whose lesson has gone is let go; Dismiss on a failed
  file takes it off the phone; another account on the same phone is
  sent nothing of it; a second tab leaves alone what the first is
  sending (Web Locks, where the browser has them). A phone that cannot
  keep it (no IndexedDB, no room) uploads as before. `upload-outbox.cjs`
  (a)–(g); the mock's levers are `db.hangUpload` (never answers, stores
  nothing) and `db.uploadLostResponse` (stored, the answer lost — any
  upload now, not an import's alone).
- **A load is whole or it is not a load (5 December).** `load()` asked
  only its two anchors (profiles, lessons) whether the network had
  gone, and read every other dropped request as "nothing there"
  (`x.data || []`): a return to the front on which the bookings read
  alone failed emptied the Diary and wrote that over the kept copy, and
  a first load that lost only its lessons — or that the database
  refused — opened on an account with none. Now any of the fifteen
  reads the screens are drawn from failing for want of a network is the
  network gone (the screen or the kept copy stays, Offline, the one
  retry — after a first load's kept copy too), and a first load the
  database refuses is the gate's "Couldn't load your data" with what it
  said and Try again. The reads that may be missing on an older project
  (`my_group_bookings`, `group_absences`, the import's) are still
  optional. `refresh.cjs` (g), (h), (i); the mock's lever is
  `db.failRest = (table, method) => "drop" | { status, body }`.
- **A sign-in the phone still holds is a person still signed in
  (5 December).** An access token lasts an hour; opened after that, the
  library renews it before it answers anything, and when that request
  cannot reach the server — a plane, a course with no signal, a radio
  still waking as the Home Screen app opens — it tries again and again
  for most of half a minute and then answers "no session" (`getSession`,
  and `INITIAL_SESSION` with null), though it has thrown nothing away:
  the sign-in stays in storage until the server itself says it is over.
  The gate drew nothing while it waited and read the answer as signed
  out, so the app was a white page for twenty-five seconds and then
  Create account · Sign in, with the downloads and the kept copy behind
  a door nobody can open offline — the offline open of "downloaded means
  instant" worked only inside the hour, which is the one case every
  suite played (the mock's `injectSession` writes a fresh sign-in on
  every load; a suite that needs a spent or a removed one puts it on the
  phone once, `bootHeld` in `no-network.cjs`). Now, in AuthContext: the
  sign-in in storage (`heldSession`, `nosca.auth`) opens the app after
  `HELD_WAIT_MS` (1200, the moment the profile and the data give a slow
  network) when the library has not answered — never while a reset or a
  confirmation link is being read off the address — and stands in
  whenever the library answers none and the event is not `SIGNED_OUT`.
  The profile and the data open on their kept copies with Offline said.
  Until the renewal lands a request goes out as nobody, so a refusal
  then is not about the person: the profile keeps its copy
  (`unrenewed`), a write says the connection (`signInWaiting`), and the
  hook loads again on `TOKEN_REFRESHED` while it is on the copy — the
  library renews by its own clock, up to a minute and a half after the
  network is back. **Sign out is this phone's, whatever the network
  says**: the library's sign-out tells the server first and,
  unreachable, left the sign-in where it was — a white page until the
  app was closed, signed in again on the next open. It falls back to
  the local scope and the storage is emptied. `no-network.cjs` (f), (g).
- **Deleting an account removes every file, and what the phone kept
  (5 December).** A storage listing answers a hundred entries unless it
  is asked for more, and `deleteAccount` asked once: a coach with more
  than a hundred lessons left the files of every lesson past the
  hundredth in the bucket with no row anywhere naming them. Listed a
  thousand at a time until a short page, removed a hundred at a time
  (`listAll`, `removeAll`). And the phone kept the account's last load
  (every lesson's note, the roster, the messages), its posters and the
  keys filed under its id — a coach's notes on players among them where
  the project has no column — on a phone that may be handed on:
  `clearOwner` (offline.js) was written for exactly this and never
  called. It is now, with every `nosca.*.<id>` key, once the database
  has said the account is gone. `delete-account.cjs`: 263 files in 132
  folders, none left; (k), (k2). (Since 11 December the app removes no
  file itself and the hourly sweep clears every file no row names — the
  bullet "Deleting an account removes only what is yours".) It was
  not fixed then: when a *player* deleted their account their lessons'
  rows cascaded away and the clips stayed in the coach's folder, which
  only the coach may delete from — as does a clip a coach removes from
  under a player's folder (the mock leaves such a file where it is, as
  Storage does). The hourly sweep that clears `import/` is where that
  belongs (the handoff's report has the plan).
- **A write that never reached the server says so in the app's words,
  and a toast is never cut (5 December).** With the requests failing
  and the phone still believing it was online — a range, a lake, the
  far end of a yard — Log it said "TypeError: Failed to fetch", a
  player's Request the same, a message blamed the coach ("Check you're
  still with this coach"), and the password behind Call off and Delete
  account was "not right" (or "Couldn't confirm your account": it asked
  the server for the address the session already holds). The hook now
  answers a lost connection with one sentence for every write it hands
  out (`NO_REACH`, the one `rpcMessage` always gave; `WRITES`, wrapped
  where the hook returns — a new write goes on that list), and
  `verifyPassword` says wrong only when the server said so. The toast
  cut that sentence, and the database's own refusals, with an ellipsis:
  a line too long for the strip now wraps to a second (three at most);
  a short one is as it was. And a Request that did not send comes back
  as it was — the sheet shut and emptied its note before the write was
  tried, so a failure left the time to pick and the note to type again
  (`sheetNow`: only when no other sheet has opened since).
  `no-network.cjs` (a)–(d) at 390 and 320; (e) is the double tap — two
  clicks with no time between on Log it, Send, Request and Present each
  write one row, which every `busy` guard set before its first `await`
  already gave. The mock's lever is `db.offline`.
- **A policy says which rows; only a grant says which columns
  (5 December).** Two tables were granted `update` whole behind a row
  policy. `messages`: "a recipient marks it read" let the other side
  rewrite the words too — a player could change what the coach had
  written to them and the thread showed it as sent. `profiles`: "change
  your own row" pins `coach_id` and `family_id` and nothing else, so a
  junior could set their own `account_type` to adult — `is_junior()`
  then says no: they message the coach themselves and read a brother's
  or sister's lessons as an adult of the family — or make themselves a
  coach with a code of their choosing. Now `update (read_at)` on
  messages and `update (name, sport, date_of_birth, phone, club,
  avatar_path, bio)` on profiles, which is everything the app writes
  (`updateProfile`, the picture, `markRead`). A new column the app
  must write on either table needs its grant. The mock answers a patch
  outside those columns 403 (`PROFILE_OWN`, `noColumn`);
  `behaviour.sql` (8j). A junior no longer stays a junior after their
  eighteenth birthday: the date of birth decides (the bullet "A junior is
  the date first", 11 December).
- **A row that names a player is written only while that coach coaches
  them — the roster guard (5 December).** The write policies asked "is
  `coach_id` you?" and nothing about the player, so anybody signed in
  could write a lesson with its note and clips, a drill, a tip, a
  booking, a standing slot or a competition into any account whose id
  they held — a coach a junior had left, or had only ever asked, among
  them — and the triggers then told the junior and her parents "Lesson
  logged". (An id is not a secret: a former coach holds it for good,
  and `find_coach_by_code` hands a coach's to anybody with their card.)
  Messages always asked `coach_of(player_id)`; `trg_roster_guard` asks
  it of everything else a coach writes, the way `trg_import_guard`
  guards a file's path: a new row written as its coach, or an old one
  moved to another player, is refused — "That player isn't on your
  roster." (42501) — unless that coach is the player's coach; a row
  with no player or no coach passes; a row left as it was passes the
  guard, but the coach's own policies ask `my_player()` of every write
  (the bullet "A coach writes for their own players"), so of a lesson
  with somebody who has since left the coach may call a booking off and
  rewrites nothing — the two were written apart on 5 December and the
  stricter stands (behaviour.sql 8j); a player's and a parent's own rows
  are held by their policies, as they were. On a roll
  (`lesson_attendees`, `attendance_marks`) a name that is not the
  coach's player is left out quietly and the rest stands. Definer
  functions (the import, sign-up), the SQL editor and the service key
  pass. The mock refuses and leaves out the same (`PAIRED`,
  `offRoster`); `behaviour.sql` (8j). A coach removes a player from
  the roster since 11 December (the bullet "Parting ways").
- **A group lesson is read by the people who were at it (5 December).**
  The lessons policy handed every group lesson of a coach to every
  player of that coach — and through `lesson_media` and the storage
  policy its note and its clips, other people's children among them —
  whether they were at it or not. No screen has shown that since
  `lesson_attendees` (`mineOnly`), so it was a reach only somebody
  reading the API with their own sign-in had. The policy is now "yours,
  your family's, and the group lessons you were at": the coach, the
  people marked at it and a junior's adults (`my_lesson_ids()`). A
  group lesson logged before attendees were kept names nobody and is
  its coach's alone, as it already was on every screen. The mock's
  `lessonVisible` says the same; `behaviour.sql` (8j) reads it as a
  player of the same coach who was not there (nothing: not the lesson,
  the view, the clip or the roll), as the junior who was, as her parent
  and as the coach. Group *bookings* are still every player's to read:
  a name, a day and a time, and the diary draws taken hours from them.
- **The app reads a lesson off `lessons_view`, so a column it reads goes
  on the view in the same commit (5 December).** "A lesson its player
  deletes is deleted for the coach; a coach asks first" (29 November)
  never worked on the real database: `lesson_delete()` and
  `lesson_delete_ask()` wrote `deleted_at` and `delete_asked_at`, the
  hook read them off the view (`toLesson`), and section 11's view never
  selected either — so the lesson stayed in the coach's app while their
  bell said "deleted a lesson", and the coach's ask never reached the
  player's page. Every suite passed, because the mock's view was the
  whole row (`...l`) and `behaviour.sql` read the table. Both columns
  are on the view now; the mock's view carries exactly the columns
  section 11 selects off `l`, read from `nosca.sql` itself
  (`VIEW_LESSON_COLS`; `NOSCA_SQL=<an older copy>` shows a suite what a
  project that has not re-run the file hands the app — `bin.cjs` fails
  (w), (z), (cc), (cd) against the view as it was); and `behaviour.sql`
  (8i) reads the ask as the player and the deletion as the coach
  through the view. When the mock is kinder than the database, the
  suites prove the mock.
- **An imported lesson brings its files and a short note (29 November,
  the first real import).** The founder's coach imported a group chat:
  55 lessons, not one file, and notes that were WhatsApp messages word
  for word. "There's no video showing up or no audio files … and also
  the text is not a shortened version at all like it should be!" Three
  defaults had kept every file out: the coach's own files started
  unticked wherever somebody was left out (an hour old); a second name
  on the player's side never had its files ticked ("From Pat"); and the
  player's side's clips were ticked on a "lesson" day while the row's
  kind said "private", so never. Now (`fileDefault`, `dayFiles`): the
  coach's files are ticked in any chat; every name on the player's side
  is alike — its clips on a lesson or practice day, its photos on a
  lesson day, its voice notes never; a screenshot never; a day ticked by
  hand takes its files by the same rules. Every file is still listed on
  its day to be unticked. **The note is a short summary**: the sorting
  function returns `summary` beside the chosen lines (one to three plain
  sentences, written only from those lines; `PROMPT_V` 2), `cleanSummary`
  refuses one that holds a placeholder, a link or a phone number, and the
  phone uses it as the note's draft with "Tip ·" and "Drills ·" under it
  in the coach's own words. A line tapped in or out makes the note those
  lines again, word for word; a junior's day still starts empty; a
  project whose function has not been redeployed answers without a
  summary and the note is the lines as before. Only the coach's scrubbed
  words are sent, as ever. It supersedes "every note is the coach's exact
  words" in the import's own bullet and SPEC.md. `import-parse.mjs`,
  `import-relay.mjs`, `import.cjs` (u4)–(u8), (w2), (w3).
- **Select all, while picking lessons to delete (29 November).** The
  founder: "there should be select all option when selecting videos to
  delete". The picking foot carries `lessons-select-all` over the red
  key: "Select all · 4" ticks every lesson that can be deleted, and the
  same key reads Clear all and unticks them.

- **A group chat is imported, and somebody in it can be left out (29
  November).** The founder, testing with a coach: "the WhatsApp import
  only works for private chat and most coaches do this through group
  chats especially with children involved". A group was refused in one
  red line ("Group chats can't be imported", and past six names). It is
  read now. WhatsApp's own group lines are system lines, and on an
  iPhone the name they are written under (the group's own) is nobody: a
  label every one of whose lines WhatsApp wrote itself, none of them a
  file, is never a person (`parseChat`). On Found every name is **Coach
  · <First>'s side · Leave out · Same person as …** (`ImportRoleBody`;
  the row reads **Left out**): somebody left out is in no day
  (`sideOf` "X", `buildDays`), so nothing they wrote or sent is ever
  sent, shown or added. In a chat of more than five names the ones
  nobody has placed start Left out, except a name that shares a word
  with the chosen player's, which stays a choice (`guess`; the coach
  places a family, never thirty strangers); a family's group asks about
  every name, as a private chat does. **The media comes with the day,
  in a group too** (the bullet below): Found says the one thing to do
  where somebody is left out, "Group chat · untick any file that isn't
  Cian's" (`import-shared`). Sort, asleep,
  says why in one line (`import-missing`: "No coach chosen in the chat",
  "2 names have no part", "Nobody chosen under For"). It is still one
  player an import: a squad's chat is imported once for each player it
  is wanted for; a group's lessons written once for the whole group is
  not built. `import.cjs` (u1)–(u10), `import-parse.mjs`.
- **A coach in each sport, and a quick swap (11 December).** The founder,
  29 November: "players can be players in more than one sport … they also
  must be able to quickly swap between sports/coaches"; on 11 December the
  sheet still offered no second coach. What a later session keeps:
  - **The links are `player_coaches`** (nosca.sql section 1): a row for every
    coach a player has, written only by section 8's functions.
    `profiles.coach_id` stays the first of them: the coach a player's app
    opens on, and "the coach" to every older reader. Two triggers keep it one
    of the rows. A row taken away that was it makes the next coach the first
    (`trg_coach_unlink`), and a coach_id moved in the SQL editor takes the
    old coach's row with it (`trg_coach_link`).
  - **`is_coach_of(player, coach)` is the question every policy and function
    asks** where it asked `coach_of()` or `my_coach_id()`:
    - `my_player()`, the roster guard and messages;
    - bookings, the clip a player sends, and reviews;
    - the import, `move_booking`, `group_members` and `my_group_bookings`.
    `my_coach_ids()` and `my_player_ids()` are the sets. `coach_of()` and
    `my_coach_id()` stay, for the first coach only. A new policy about "the
    coach" asks `is_coach_of`.
  - **A yes adds a coach and moves nobody.**
    - `join_coach` refuses only a coach the player already has.
    - `respond_to_request` adds the row (and sets coach_id only for a player
      with none), and leaves the player's other requests open.
    - `leave_coach(p_coach)` leaves the coach named, or the first when none
      is named.
    - The re-run's clean-up closes only a request to a coach the player
      already has. It used to close every open request of a player with a
      coach, on every run.
    This supersedes "A player has one coach and the first yes is it" under
    "Links move only through functions", and "A player has one coach, so Add
    a coach is offered only while there is none" (29 November).
  - **Each coach's hours.** `coach_availability(p_player, p_coach)` and
    `coach_busy_slots(p_player, p_coach)` (through `coach_for`) read the
    coach asked for when that is one of the player's coaches, else the first.
  - **The app works with one coach at a time** (useNoscaData: `coaches`,
    `activeCoachId`, `setActiveCoach`; kept on the phone as
    `nosca.coach.<id>`). Where a player has more than one coach:
    - what they read is the coach in use's: lessons, drills, tips, bookings
      and the thread (`lessonsAll`, `bookingsAll`, `drillsAll`, `tipsAll`
      keep everything);
    - the Diary is that coach's hours;
    - a request, a clip, a practice, a message and a review go to that coach;
    - the app is in that coach's sport's colours (`data-app-sport` on the
      root).
    A coach's own lessons and diary are never narrowed, and nor is a junior's
    that an adult looks after. A parent still books a junior with the
    junior's first coach.
  - **The swap is the profile pill's sheet.** With more than one coach, Your
    coaches is a switch (`sheet-swap`): each coach by their sport, or by first
    name where two share one. Under it:
    - the coach in use's card, which opens their profile, and Leave there
      leaves that coach alone;
    - a line for a message waiting with another coach (`sheet-swap-waiting`),
      which swaps to them.
    A notice about another coach's lesson, booking, message, drill or tip
    swaps to that coach first: the coach rides on the notice as `coach`, or
    is the lesson's or booking's own.
  - **Add a coach, with a coach,** reads "Six characters from the new coach.
    Niamh Byrne stays your coach." and asks ("Ask Sinéad"). A request out
    reads under the coach. A join link opened while signed in asks the same
    way.
  - **On a project whose SQL has not been re-run** (no `player_coaches`;
    `multiCoach` false) everything is one coach as before, the sheet's
    change-coach step included.
  - **The coach's side:** the roster is every player the coach coaches
    (`coachedIds`), first coach or not. A coach reads only their own lessons
    and drills of a shared player.
  - **The founder re-runs nosca.sql** before any of it reaches the live app.
  behaviour.sql 10d (16 checks); `multi-coach.cjs` (22);
  `account-sheet.cjs` in both shapes; `families-requests.cjs` (b2) on a
  one-coach project and (b3); `signup.cjs` 16 and 16b. The mock carries
  `db.links`, `M.addLink` and `M.isCoachOf`, and `db.oneCoach` for a
  project without the table.
- **The account sheet opens on two keys (11 December).** The founder, of the
  sheet the profile pill opens: "As soon as you open it up, there should be
  an easy way to add a code or join a family. Add a coach … You have
  created a very, very confusing system." What a later session keeps:
  - **Under the person's own row** (`sheet-account`) stand two keys
    (`sheet-keys`): **Add a coach** (`sheet-add-coach`) and **Join a
    family** (`sheet-family`), which reads **Your family** once they are in
    one and then opens the family's screen. They are function keys, so they
    wear the sport's own family as the plus sheet's eight do (`hue`, the
    colour study of the same day: drawn white, they were the one pair of
    function keys off the family; https://claude.ai/artifact/DBvEYBAyjH9UoSLsyKcN7Z).
  - **Each key opens a page of the sheet** (`sheet-coach-page`,
    `sheet-family-page`) with the six boxes sign-up uses (`CodeBoxes`). The
    code is looked up as it is typed (`lookupCode`), so the page names the
    coach and their sport, or the family and how many are in it, before
    anything is asked. A wrong code reads "No coach with that code" in red;
    the coach they already have reads "Already your coach" and offers no key.
  - **The key says what it does:** "Ask Niamh"; "Join Orla's family", which
    raises Joined and opens the family; "Start a family instead" under the
    family's key opens the Family screen.
  - **On a project whose SQL has not been re-run** a player has one coach,
    and a player with one reads "You're with Niamh Byrne. A player has one
    coach on Nosca for now." The key is the red quiet one and says both
    halves ("Leave Niamh and ask Sinéad"): `leave_coach`, then `join_coach`.
    Where the project carries `player_coaches`, the new coach is asked and
    nobody is left (the bullet above).
  - **A request out** reads under Your coach (`sheet-pending`, "Asked ·
    waiting for them to accept"), and its page withdraws it.
  - **Then** the coach, then Progress · Tips · Settings · About Nosca.
    Photos is gone from a real account: it was the harness's tint picker and
    stored nothing (the photo is on Account).
  This supersedes, where they say otherwise, "Add a coach is offered only
  while there is none" and the sheet's Family row ("Family reads 'Start or
  join'") in the bullet below. `account-sheet.cjs` (38); `boxes.cjs` (n0),
  (n0b); `families-requests.cjs` (c); `diary.cjs` (j).
- **A player's sheet opens on the player, and a family is reached from
  the first screen (29 November).** The founder: "I can't find 'add
  coach' or 'join family' on the players view" and "It still shows up
  the coaches profile at the top instead of your own". The switcher
  (`FamilySheet`) leads with the person's own row (`sheet-account`:
  their face, whole name and address) opening Account; the coach's row
  under it ("Your coach") opens the coach's profile, where it did
  nothing; Family reads "Start or join" until there is one, in the
  sheet and in Settings. A new player's code screen (`NoCoach`) carries
  **Start or join a family** under Ask to join (`nocoach-family`; a
  junior's reads Join a family; never on a coach's Lessons as a
  player). A coach who also takes lessons finds **Lessons as a player**
  on their own Account (`profile-take-lessons`) and by the search ("my
  coach", "add a coach"). A player has one coach, so Add a coach is
  offered only while there is none; a player's own account becomes a
  coach's through Coach on Nosca on their Account (12 December, the
  bullet "A player coaches too").

- **The Pavilion: porcelain keys, one enamel action, floating cards, faces in a gold ring (12 December). Taken back
  the same day by the renovation (the first bullet of Rules), bar the person-first account sheet and the capsule.** The
  founder, 11 December, of the player's account sheet (pale teal keys on thick ledges, the grey monogram, rows on
  heavy ledges, grey glassy pills over the clip): "This looks so incredibly tacky … I want a complete visual upgrade
  … not classy enough, not professional enough, not premium enough, not exclusive enough"; and later, "all of the
  changes that I've asked you to make, they're so minor". Three whole systems were studied that night (porcelain,
  enamel, and this one) and this one chosen, with the refinement that no grid of keys may read colourless. What a
  later session keeps:
  - **Porcelain, every key that is not the screen's one action:** a white face in a fine ring of the sport's
    CLOTH tone (golf's `#A4C9AC`), the word and the glyph in the sport's deep ink, a two-point pale base of the
    cloth (`porcLip`: the cloth 55% of the way to white) and a soft two-layer shadow (`AMBIENT`: a tight contact
    shadow and a broad ambient one) — `fillOf`, `roundOf`, `TINT`/`KEY_RING`/`TINT_LIP`, so the plus sheet's
    eight, the account sheet's two, the round keys of the peek, the player file, the group page and the log's
    Video · Photo · Voice, every quiet `Button` and every key drawn by hand. What calls off is the same porcelain in
    the brick's cloth (`RED_KEY`: ring `#E0B1AA`, base `#F1DCD9`, the brick's word).
  - **Enamel, the one action:** the sport's deep lead, its lit top edge (`ENAMEL`), a two-point ledge of itself made
    deeper and the soft shadow tinted by it. `press3d` gives every key the two-point ledge (`KEY_LEDGE`; it was 3 to
    4) and the press still takes all of it; **a deep card that brings its own long shadow** (the next lesson, the lit
    row through `accentCard`, the About card) keeps its solid ledge whole, as the premium pass of 10 December keeps it.
  - **Keys that act are capsules; a set you choose from stays tiles.** The `Button`, `HeaderAdd`, the plus's eight,
    the account sheet's two and every key drawn by hand on the control's corner (one CSS rule: a `button.n-key` or
    `button[data-lip]` at 10 or 12px) are capsules (`keyRadius`). A time grid (`TimeGrid`, Hours' and EditDay's
    tiles and their Add a time), the log's areas, Drills · Tip and a filter keep a tile's corner (`TILE_R`, 14): "One
    tile" — never the wrapping rails of round pills it replaced.
  - **Cards float:** white on a breath of a line (`CARD_LINE` `rgba(24,26,32,0.055)` at 1px) and the studio light's
    long soft shadow (`CARD_SHADOW` = `FLOAT`), 22 round, the rules between rows 1px of `#EEEEF1` (`ROW_RULE`) —
    `.nsc-list`, `.nsc-group`, `.nsc-day`, `Card`, `CARD_FACE`, the Tile, the month. No ledge under content.
  - **Faces:** a face with no picture is the white disc in a fine ring of the card's gold, the initials in the serif in
    the sport's lead (`faceTone`); a picture stands in a white gap and a ring of the gold (`Avatar`). **A person's
    name is in the serif where a person is the row's subject** (`PERSON_SERIF`: `PersonRow`, a `Row` led by a face,
    the day's rows, the diary's, the register, the next card, the thread's head, Settings' own row, the bell's
    request) — never in body text; at the body's 16 with −0.025em, so its longest word measures under what the phone's
    face did and "Ó Súilleabháin" is whole at 320 (17 where a name was 17).
  - **The header stands bare:** the star, the search and the bell with no capsule, the profile its face (32) and first
    name with no pill (`data-bare`). **Over the feed** the controls stand on the picture under a soft top scrim
    (`data-feed-scrim`) with a text and glyph shadow, List · Feed two words with a short gold bar under the one on —
    no pill, no blur; read on the brightest frame.
  - **The switch** (`Segmented`) is a capsule: a white thumb on a soft shadow (`SEG_THUMB`) over a pale track
    (`SEG_TRACK`).
  - **The account sheet opens on the person** (`sheet-account`): the portrait in its gold ring at 76, the name in the
    serif at 28, the address and a chevron, the whole of it opening Account; "Your account" is no longer drawn over it.
  - **Smaller pushes:** a sheet's title and a section's head are 22 (`TYPE.head`; 20 before); a row of words is 17
    (`ROW_TYPE`, the phone's own settings size); the Diary's week ticker days are capsules and the month's days
    circles, today in its gold ring; sign-up and sign-in (`AuthShell`) carry the monument headline and a recessed
    white field (`AuthField`); Join as's choices are capsules with the deep glyph.
  This supersedes, where they say otherwise: "One colour family a sport, and the key's finish" (9 December: the
  lead's pale face, the cloth ring on a ledge of the family); "One deep key a screen; every other key filled" and
  "Chosen is not the action"'s key faces (28 November: the cloth and pale faces); "What is pressed stands on a lip"
  (18 November: lips of 3 and 4 under keys) for keys; "Ledges are solid" in the 22:00 release (a card on its line
  and a 2px ledge) and "A list is a column of boxes, and every edge is one line, 1.5px"; the monogram's "ivory disc
  in the card's line"; "The header is two keys" (28 November, the night: the capsule of glyphs and the paper profile
  pill); the Segmented's "thumb is a key"; the account sheet's own row under "Your account" (11 December); a red
  quiet key "on the brick's pale ring and ledge"; and `TYPE.head`'s 20. Not changed: the white page, the 10 December
  premium pass (the monumental headlines, the layered lesson page, the deep cards' ledges, motion), the deep
  next-lesson card, the splash, the tab bar, the Logged burst, the gold's places and every behaviour.
  `keys.cjs`, `boxes.cjs`, `ease.cjs`, `lists.cjs`, `sprint-3.cjs`, `account-sheet.cjs`, `calendar-day.cjs`,
  `families-requests.cjs`, `new-group.cjs`, `offer-times.cjs`, `recurring.cjs`, `away.cjs` and `group-page.cjs`
  read it; `person-row.cjs` and `narrow.cjs` hold the serif names whole at 320.
- **One colour family a sport, and the key's finish (9 December).** The
  founder chose B — every key in the sport's own colours — over a colour
  for each function ("yes, I am happy to move to B for the buttons"), then:
  "the Duolingo button style, I absolutely love the look, but it's very
  important to make that premium … our own premium and luxurious twist".
  So every function key (the plus sheet's eight, the round keys of the
  peek, the player file and the group page, the log's Video · Photo ·
  Voice) is the sport's own family — the lead's pale face, a ring of its
  cloth, the word and the glyph in its ink, a ledge between the cloth and
  the ink (`ONE_FAMILY`, `KEY_TONE`, `keyHue` in `fillOf` and `roundOf`) —
  and only what calls off is the brick's. Every raised key keeps its solid
  ledge, first in its shadow, and gains a fine lit edge along the top of
  its face (`ENAMEL` in `press3d`) and a faint fall of light down it
  (`[data-lip][data-press]` and `.n-key` in the app's style block); a white
  key looks as it did. This supersedes "A function has a hue" and "No two
  keys of a sport the same colour" (the colour and class studies) and the
  plus's eight colours under "One deep key a screen; every other key
  filled"; `keys.cjs` (a), (a2) read the one family.
- **The paperwork is true, readable and public (11 December).** The design
  audit's "fix regardless" list, first part. What a later session keeps:
  - **The legal pages say what the code does** (`LEGAL`, dated 11 December
    2026). Fixed:
    - "18, which is Ireland's digital age of consent" was false (it is 16).
      The Terms said 16 where sign-up asks 18.
    - The Privacy Policy promised a consent step before a coach records a
      health note, and health notes deleted when coaching ends. Neither
      exists.
    - "Visible only to the coach, the player and the managing parent" left
      out a junior's other adults and the people at a group lesson.
    Now:
    - a player under 18 joins with a parent's or guardian's family code
      (Auth.jsx);
    - a junior's adults read the junior's lessons, drills, tips and coach
      thread;
    - a coach's own notes are the coach's alone;
    - a group lesson is read by the people at it.
    The Terms gained Coaches (before Content: `import.cjs` (v10) reads
    Content, Import, Money in that order). The unlinked `record` and
    `messaging` pages are gone; they described group threads, deleting a
    message for everyone and reporting one. **A line that stops being true
    comes off in the same commit as the code that changed it.**
  - **The contact** is `PRIVACY_CONTACT`, which is `SUPPORT_EMAIL`: the
    address the site sets (`VITE_SUPPORT_EMAIL`), else info@nosca.ie, the
    public address in DECISIONS.md (7 December). Contact us and Email support
    use the same address. Until 11 December the fallback was privacy@nosca.app,
    which nothing showed existed. Still the founder's to confirm, and not
    invented here: "Nosca is an Irish company", "Registered in Ireland", and
    who the data controller is.
  - **One reader** (`LegalText`): the app's 16px body in the ink at a line of
    1.5, a measure of 34em, each section under `TYPE.head`. It was 14.5px
    grey.
  - **Where it is read:**
    - Settings;
    - over sign-up's form (`LegalReader` in Auth.jsx). The line reads "By
      creating an account you agree to the Terms. The Privacy Policy
      explains how your details are used." with both as links, the form
      kept as typed;
    - signed out or in, at **/terms** and **/privacy** (the gate in App.jsx,
      like /install): the address the stores ask for, the other page one
      tap away (`legal-other`), Back to "/" pushed.
  - **No developer instruction reaches a person.**
    - "Run supabase/nosca.sql", "No VAPID key configured", "service worker"
      and "subscription" (which reads as a payment) are now sentences with
      the next step.
    - "The coach's app needs updating" is now "… isn't available yet".
    - The server's own words go to the console.
    - The account error page folds the database's words under Details.
    - Not changed: the first load's "Couldn't load your data" still shows
      what it said (`refresh.cjs` (i)), and Recurring's "The database needs
      updating …" line (`recurring.cjs`).
  `legal.cjs` (31).
- **A junior is the date first; 16 is a step, 18 is the account's own
  (11 December).** The founder: "when they turn 16, they begin to get more
  controls … when they become 18, they move on to the adult account".
  `docs/plans/2026-12-11-growing-up-and-parting.md` part 1, with its
  research.
  - `junior_by()` reads the date of birth on Ireland's calendar (29 Feb
    counts from 1 Mar), `account_type` only when there is no date;
    `adult_by()` is the one rule for "the adults of the family" (a graduate
    still marked 'junior' looks after nobody).
  - From the 16th birthday, once ONE adult says yes (`answer_self_step`),
    `manages_self()` lets the junior book, move, answer Not going, message,
    send a clip and leave a coach. The adults still read everything and are
    told of the coach's lines; any adult may switch it off; the junior asks
    again after 30 days (`ask_self_step`). Silence is never a yes.
  - The date of birth is the adults' (`set_junior_birthday`, never across
    18); a junior's own is read-only (`trg_profiles_dob_guard`).
  - At 9 am on the 18th birthday `age_steps()` (pg_cron `nosca-age-steps`)
    calls `graduate()`: the account becomes an adult's, leaves the family,
    the adults' notices about them go, everyone concerned is told (kind
    `growing`); the SQL re-run graduates anyone already past 18.
  - `messages.sender_name` keeps a parent's first name on their lines; the
    thread says who reads it ("Orla and Dara can read this").
  - In the app, `juvLocked` is what the step still keeps from a junior.
  behaviour.sql 17; `growing-up.cjs` (`M.ageSteps`).
- **Parting ways (11 December).** Either side ends a coaching at once,
  alone — no app in the research makes an ending wait for a yes.
  `leave_coach(p_coach, p_player)` for the player or a junior's adult,
  `end_coaching(p_player)` for the coach behind the password. Both go
  through `part_ways()`: lessons ahead cancelled ("Coaching ended",
  quietly via `nosca.quiet` and `cancel_ahead()`), standing runs ended,
  requests closed, the ended link kept in `former_links`, one `ended` notice
  each side. Names stay (`past_name_of`, the fallback in `lessons_view`),
  the thread is read-only with its last line, Past players sits at the
  roster's foot, and a player with no coach left keeps their lessons on
  Home. Earlier lessons are shared, never moved (`lesson_shares`,
  `my_shared_lesson_ids()`): read-only, "Earlier coach", never the old
  coach's name. A junior's adults are told of the junior's coach requests
  and answers. A new policy or view that names a lesson's people keeps the
  `past_name_of` fallback. behaviour.sql 16; `parting.cjs`.
- **Deleting an account removes only what is yours, and tells everybody
  it touched (11 December).** `delete_my_account()` runs first, in one
  transaction, and the app removes no file itself (a lost connection
  between the two left a coach's account standing with its clips gone);
  afterwards it clears only the phone's downloads, posters, snapshot,
  outbox and `nosca.*.<id>` keys.
  - A coach's lessons with a player (or people at them) stay with that
    player under "Former coach" (`coach_id` null); lessons ahead go through
    `cancel_ahead`, each side told once (kind `gone`).
  - A parent's lines and sends stay (`sender_id` null, shown "Parent" or
    the kept name); the last adult's sheet says the junior would have
    nobody looking after the account, and that junior sees the code.
  - The hourly sweep (`import-sweep.mjs`) deletes every file no row names
    once it is 48 hours old — lessons', posters, avatars, imports.
  - Download my data (Settings › Privacy) saves `nosca-data-<first>-<date>.json`
    (`export_my_data()`); a download whose lesson has gone leaves the phone.
  - A coach deletes outright only a lesson with no player; nobody deletes a
    booking row.
  behaviour.sql 15; `delete-lifecycle.cjs`; the sweep's node test.
- **The family's door (11 December).** A family code admitted anybody, at
  once, as an adult of every child in it. Now an adult entering the code of
  a family with a junior asks (`family_requests`) and an adult of it
  answers (`answer_family_request`; in a family with no adult, the junior);
  until then the asker reads nothing of the family. A junior, or anybody
  into a family with no junior, joins at once. Any adult makes a new code
  (`new_family_code`) or removes another adult (`remove_family_member`).
  `leave_family()` refuses the last adult of a family with a junior, and a
  junior while an adult is in it. Wrong codes are counted
  (`access_code_misses`, kind 'family') and then answered "Too many tries.
  Wait a few minutes." behaviour.sql 18; `family-door.cjs`.
- **A player coaches too: Coach on Nosca (12 December).** The founder,
  29 November: "they can also coach and vice versa". A coach could
  already be somebody's player; a player could coach only by signing up
  again. Now a player's Account carries **Coach on Nosca**
  (`profile-coach-too`, and the search; never a junior's): `CoachTooBody`
  is coach sign-up's own door — the access code in the six boxes,
  checked as it is typed in sign-up's words (none once coach sign-up is
  open to all), the sport they coach, **Start coaching**.
  - **`become_coach(p_code, p_sport)`** (nosca.sql 6b) claims the code
    in the same transaction, gives the account its own invite code and
    makes it a coach's, keeping every coach, lesson and family link the
    person has. It answers `{state}` (ok · code · miss · used · revoked ·
    expired · wait) and never raises over a code, which would undo its
    own count; it refuses a coach and a junior in words; asked with
    nothing it answers null, the hook's probe (`canCoachToo`). The
    profiles grant still leaves `role` out.
  - **To their own coach they are still a player.** The coach's roster
    (useNoscaData) and `group_members()` kept only `role = 'player'`, so
    a coach who took lessons was off their own coach's roster and
    groups; both go by the links now.
  - **Afterwards** the app opens as a coach's on the set-up every new
    coach is offered (`setupAsked` reset), and the toast says their code.
    There is no way back to a player's account: the founder's to decide.
  behaviour.sql 13c; `coach-too.cjs` (24); `db.noBecomeCoach`.
- **The lifecycle audit's last gaps (12 December): a spent code comes
  back, a former coach takes nothing, deleted is gone.**
  - **A code a sign-up never confirmed comes back.** The trigger claims
    a coach's code with the account, before any email is confirmed, so
    with "Confirm email" on a mistyped address spent it on an account
    nobody could open. Sign-up's second try now first asks
    `release_unconfirmed_code(code, the first try's address)` (Auth.jsx;
    only an account under a day old, never confirmed or signed in; a
    wrong pair counts as a wrong code), and
    `release_unconfirmed_codes()` (pg_cron `nosca-access-release`)
    frees any such claim a week on. Either way `release_claim` closes
    its family asks, frees the code and deletes the dead account. With
    "Confirm email" off (the pilot's) neither finds anything.
    behaviour.sql 13b; `access-codes.cjs` (i1)–(i3).
  - **A former coach takes nothing away.** The coach's `using` on
    `lesson_media` and `lesson_attendees` asks what its with-check asks
    (`my_player`): a coach whose player had left could delete every file
    row between them, and the sweep then took the files. The media
    bucket deletes only a file no lesson names (`media_named`).
  - **Deleted for both is gone a month on:** `purge_deleted_lessons()`
    (pg_cron `nosca-purge-deleted`, daily) deletes it a day after
    Recently deleted's thirty, never sooner, with its file rows, roll,
    tip and shares; the sweep takes the files. behaviour.sql 13d.
  - **Still the founder's:** one family for separated parents; a
    parent's date of birth at sign-up; how long a notice naming somebody
    gone is kept; clearing unconfirmed player and parent sign-ups too.
- **An email's link waits for a tap (11 December).** Supabase's own link
  (`{{ .ConfirmationURL }}`) is spent the moment it is opened, so a mail
  scanner that opens every link to check it (Microsoft Defender's Safe
  Links, a school's, a club's) used a reset link up before the person
  could: "That link has expired or was already used" (28 November).
  - The templates (`supabase/email/*.html`, six since 12 December: the
    next bullet) link to the app's own
    `/confirm?token_hash={{ .TokenHash }}&type=…`, the type `email`,
    `invite`, `magiclink`, `email_change` or `recovery`. A reset's type
    must be `recovery`, or the server signs the person in instead.
  - `HELD_LINK` (lib/supabase.js) reads it off the address before
    anything else, keeps it for the tab (a reload still has it) and
    cleans the address.
  - The gate shows `ConfirmLink` (Auth.jsx) before everything else: the
    cast gold piece and one key worded for the link's kind
    (`LINK_WORDS`: Confirm email, Continue, Accept invitation, Sign in,
    Confirm change). Only the tap is `verifyOtp`; the library then says
    PASSWORD_RECOVERY (New password) or SIGNED_IN (the app). A spent link
    says so and goes to Reset password or Sign in; Back sets the link
    aside.
  - Supabase's own links already in inboxes still work
    (`detectSessionInUrl`, `LINK_ERROR`).
  - **The sender is Resend on nosca.ie, working since 21:51 on 11
    December** (Supabase › Authentication › Emails › SMTP Settings). The
    built-in sender before it sent only to the project's team, two an
    hour. `supabase/email/README.md` is every click of it, with where
    things stand at its top; its DNS records are copied from Resend's own
    page, never from the guide.
  `email-link.cjs` (13). The mock answers `POST /auth/v1/verify`
  (`M.issueLink`, `db.verifies`).
- **Nosca's emails are Nosca's own, all six (12 December; the third design
  that afternoon).** The founder, of the first reset the real sender
  delivered: "very, very rudimentary and basic and mundane … austere …
  align the style … with … the class that is maintained throughout the
  About page and the website"; then, of the second design open in the
  Gmail app on an iPhone: "it just looks very tacky having that one color
  box in the middle … a white background … or like a dynamic background
  that changes to white or black depending on whether your phone is on
  light or dark mode", with "the Duolingo style buttons".
  - **One writer.** `node scripts/email-templates.mjs` writes the six
    templates into `supabase/email/` from one layout and one list of
    words (`EMAILS`): change a word there, run it, commit what it
    writes, paste the file into Supabase.
  - **The look: no ground at all.** The email paints nothing behind its
    words, so it is the mail app's own page, white in light and black in
    dark, with no box and no edge. One column of 560 at most, on the
    left: the cast gold mark beside NOSCA, small, as the business card
    sets it (11px, 500, tracked .42em); a Fraunces headline in the ink
    (Georgia in Gmail, which loads no font); "Hello Cian,"; one or two
    sentences; the key; one quiet line; a hairline and "Nosca · Made in
    Ireland · nosca.ie"; a hidden preheader that reads as a sentence of
    its own (never "Hello …"). The headline never repeats the key word for
    word, and no sentence says "tap" (a computer clicks). The
    gold mark and the green key are the only colour. This supersedes the
    ivory card topped in the bottle green (11 December) and the ivory page
    edge to edge (the morning of 12 December), which Gmail framed as a box
    inside its own white page. The mark is `public/email/mark.png` read
    off `{{ .SiteURL }}`, so the Site URL must be nosca.ie.
  - **The key is the app's Duolingo key**: a capsule of the bottle green
    (`#174A3A`) standing on a 4px ledge of a deeper green (`#0B2920`) —
    the ledge a second capsule under the face, never a border or a
    shadow — its word white, 17/700, padded to its words, never full
    width; the link fills it. Square on a straight ledge in Outlook on
    Windows. In the emails' own dark it is `#1F5A47` on the brand's
    `#123C30`, a ledge that still reads on a black page.
  - **Dark.** `color-scheme: light dark`; Apple Mail and the iPhone's Mail
    take the emails' own dark (`prefers-color-scheme`); Outlook.com's
    through `data-ogsc` / `data-ogsb`. The Gmail apps read none of it and
    recolour by themselves (the iPhone app turns every colour over), so:
    no ground for Gmail to darken; the key's green painted as a
    one-colour `linear-gradient` background-image, which Gmail leaves
    alone; and its word kept white on the iPhone by two spans only Gmail
    styles (`u + .body`), blended `screen` round `difference`. The
    previews approximate Gmail's recolouring; one email opened in the
    Gmail app on an iPhone in dark mode is the real check.
  - **What a template may do.** Go's `html/template` fills it and strips
    every comment: no Outlook conditional comments. What matters is
    inline; each `<style>` block holds one kind of rule, so a mail app
    that drops one loses only that. A value in a SUBJECT is HTML-escaped,
    so no name goes in a subject (only Reauthentication's code).
  - **"Hello Cian," is the first name.** All six are handed the account's
    `user_metadata` as `.Data` (supabase/auth, `templatemailer`), read as
    `Hello{{ with .Data }}{{ if .first_name }} …{{ else if .name }}
    …{{ end }}{{ end }},` — the first name, else the whole name, else
    "Hello,", and never an error (a body that fails to fill sends
    Supabase's plain default). Sign-up sends `first_name` beside `name`
    (Auth.jsx); nosca.sql section 5, "THE EMAILS' FIRST NAME", gives every
    older account one (`email_names_backfill()`: never over one that is
    there, never the address's local part) and keeps it in step with a
    name changed on Account (`trg_profile_name_meta`, which gives up
    quietly: a greeting never stops a name being saved). behaviour.sql 20;
    `signup.cjs` reads `first_name` off the sign-up.
  - **The picture beside "Nosca" in an inbox is not in a template.** Gmail
    draws the profile picture of the Google Account that owns info@nosca.ie
    (a pink N while there is none): `docs/brand/nosca-sender-picture.png`,
    written by `scripts/sender-picture.py` from cast-mark.py's renderer, is
    uploaded there (`supabase/email/README.md` Part 17, with BIMI for later).
  - **Five kinds of link wait for the tap** (the bullet above):
    `LINK_KINDS` is the type `verifyOtp` checks each with (a magic link
    as `email`), `LINK_WORDS` words each page, an invitation's tap opens
    **Choose a password** (`choosePassword`), and a change of email sent
    to both addresses signs nobody in at the first tap.
    Reauthentication's code is asked for nowhere yet, so "Secure
    password change" stays off.
  The mock's lever: `M.issueEmailChange`.
- **The premium pass: monumental type, a layered stage, studio light,
  the phone's own motion (10 December, live).** The founder, of the
  Premium Design Directive: "That entire text set… you didn't implement
  them… on the app either", and "DON'T DISAPPOINT". An app restyle that
  took things away was stopped and reverted before it shipped: flatter
  keys, less colour, smaller type. The founder: "made the colors more
  bland … the text smaller". So the directive's §4 and §10 are ADDED to
  the look he loves. Not changed: the 3D keys, the colour families, the
  gold, the deep cards, Fraunces, the splash, the feed, the tab bar and
  every word and behaviour.
  - **One monumental headline a major screen:**
    - Fraunces at 44 at 390 and 36 at 320;
    - more air under it, and a longer gold rule;
    - the compact title on scroll as before.
    - The screens: the coach's day, the Diary, Chat, the roster, Drills,
      Progress, a player's Lessons, Family, a child's screen, the player
      file's name and the lesson's title.
  - **The lesson page is layered:**
    - the clip on a full-width deep green stage under the header;
    - the white page rises over its lower edge with the title on it;
    - Mark it up · Compare · Study (`lesson-ways`) stand first under the
      title, the strip (`data-stage-strip`) under them;
    - on a short phone the clip gives way so they stay on the first
      screen.
  - **The player file:** a deep band with the pinstripes, the face 96 in
    a white and gold ring half over its edge, the name large.
  - **Studio light:** the deep cards keep their solid ledge and gain a lit
    top edge and a soft two-layer shadow; every thumbnail takes one grade
    and a fine inner ring.
  - **Motion:**
    - Push and Back are the phone's own: the new screen slides over, and
      the old one drifts and dims.
    - A lesson opens out of the thumbnail or card tapped, and goes back
      into it.
    - A sheet follows the finger and closes on a flick.
    - Counts tick.
    - The Logged burst is the signature moment: the cast gold mark in the
      medal with one slow light, "Logged" large, the count ticking.
    - Nothing overshoots but the raised plus.
    - Reduce Motion (the phone's or `.calm`) gets none of it.
    - The new transitions need iOS 18 or later; older phones keep the old
      slide.
  - **Suites:** `premium.cjs` (23) holds it. `back.cjs` (p)/(q),
    `review.cjs`, `downloads.cjs` (h), `import.cjs` (x6) and `keys.cjs` (k)
    read the new places. 69 suites pass.
  It went live on passing checks, at the founder's word ("I give you
  permission to go live straight away PR and merge").
- **After the 22:00 release, the same night (28 November) — what a later
  session keeps:**
  - **The splash is a touch slower** (the founder: "a tiny bit slower and
    better. So that they can see it properly while not being extensively
    long"): `T` and `HOLD` in `Splash` — the pen and the pour about a
    third longer, the finished piece at rest most of a second, the lift
    at 4.2 s (it was 3.3). `splash.cjs` holds the new numbers.
  - **A link that comes back refused is said.** A reset link that has
    expired, or that a mail scanner opened first, returns as
    `#error=…&error_code=otp_expired`; the app opened on its front door
    with nothing said ("the reset password link isn't working"), and the
    library, meeting the error, threw away the sign-in the phone held.
    `LINK_ERROR` in `lib/supabase.js` reads it before the library does
    and cleans the address; `Auth` opens on Reset password with "That
    link has expired or was already used. Send a new one".
    `signup.cjs` 09b. **The reset email itself is Supabase's built-in
    test mailer** (a couple of emails an hour, poor delivery): on the
    night two were accepted and neither link was ever opened. A real
    sender on the founder's own domain is the fix, and it is set in the
    Supabase dashboard (Authentication › SMTP), not here;
    `supabase/email/README.md` is every click of it (11 December).
  - **On the website a film is painted only once it is playing.** An
    iPhone in Low Power Mode starts no film by itself and draws its own
    play button over one that waits; the founder opened the About page
    to that button: "absolutely disgraceful. I do not want to see this
    again." `video[data-video]` is `opacity: 0` until `.is-playing`
    (`live.js` sets it on the first `playing`), its still stands under it
    (`--poster` / `--poster-p` on `.vid__in` from `build.mjs`, the phone's
    screen for a phone's film), and the first touch starts it. Never show
    a waiting `<video>`.
  - **No band of gold stripes between parts of the website** (the
    founder: "I'm not so sure if I like these design sections"): the
    opening's film dissolves into the green part below it (its last
    tenth), and Features' green parts stand plain. The olive card's own
    corner wedges stay.
  - **A film behind words gets an upright cut for a phone**
    (`<name>-portrait.mp4` and `-portrait-poster.webp` beside it; the
    build serves them to a portrait screen): the golf aerial has one now,
    from the clip's 4K file, frame for frame with the wide film.
- **The first row of Settings is the person, and it opens Account (28
  November, the pilot's feedback).** The founder: "People find it
  confusing when they go into their settings and they want to click on
  the first account section to change their name account sign out etc.
  this should be their own photos and account instead". Their photo,
  whole name, email and a chevron on a plain white box
  (`settings-profile`; never a decorated card) open the `profile` route,
  titled Account: the photo and name, then Name · Email · Change
  password in one box, the Coaching profile (a player's Profile), Sign
  out, and Delete account last. No Account row lives on another Settings
  page except Sign out at the foot of the first; the category left over
  is Privacy (Family & Privacy for a player), and the search finds
  Account's rows through the `account` group of `settingsGroups`, whose
  `tour`s are the hooks the rows carry on the page. `delete-account.cjs`,
  `diary.cjs` (f), `ease.cjs` (g3), (g4).
- **Recently deleted (28 November, the pilot's feedback).** The founder:
  "Players can't delete lessons. They should be able to. Should be able
  to select to delete and then [they] go into recently deleted." Anyone
  looking at a lesson they did not teach — a player, a junior, a parent
  on a child's, a coach on one they took, a sent clip or a practice —
  deletes it from the foot of its page (`lesson-delete`, the quiet red
  key, then the one sheet), by a swipe on the Lessons list, or by Select
  (`lessons-select`: a tick box a row, Done, `lessons-delete-selected`
  asleep at none); a lesson the person taught keeps the coach's own real
  Delete and is never hidden. It leaves THAT person's app for thirty
  days and nothing else changes — the lesson row, the coach's record, no
  notice: it rides on their own `preferences.binned` as `[{ id, at,
  gone? }]` (nullable jsonb; the phone's `nosca.binned.<uid>` where the
  column is missing, as a star is kept), and Nosca takes those rows out
  of `data.lessons` at the top of the component (`allData` still holds
  them), so no list, feed, Saved, search or Progress ever filters for
  itself — a new reader of lessons reads `data`, and only Recently
  deleted and the import read `allData`. Recently deleted (route
  `binned`; the door `lessons-binned` under the list and
  `settings-binned` in Settings › Storage, each only while something is
  in it) lists "Deleted Sat 28 Nov · 30 days left" with Restore, a swipe
  for Delete now (`gone`: hidden for good, its download removed) and
  Restore all past one; after thirty days a lesson is no longer listed
  and stays hidden. Everything goes through `BinCtx`;
  `scripts/e2e/bin.cjs` holds it (43 checks). Known edges: a binned
  lesson's download stays on the phone until Delete now; one reached
  from a notice reads "That lesson isn't available".
- **A lesson with nothing filmed is an enamel tile, and the feed's card
  for it carries a seal (28 November, late).** The founder: "the mini
  icons that show in the list and the big icons that show on the feed
  when there is no video or photo. I think we could do a slightly better
  job on them." `Poster`'s blank box is the sport's cloth tone on a
  two-point foot inside the box, the glyph in the sport's deep colour at
  half the box and a bolder line (`SportGlyph`'s `weight`); `SportGround`
  sets the glyph in the pale gold inside two fine rings of the foil
  (`data-sport-seal`). It was a white box with a small thin glyph, and
  the glyph alone at seven tenths.
- **Every gold mark is the cast piece (28 November, the logos' sprint,
  after the 22:00 release).** The founder: "these logos look very, very
  tacky, very, very flat … the logo for the splash page … actually does
  look 3D now. So I would like to implement that across all of the logos
  … the mini logo in the top corner, the logo on the login page, etc.",
  and of the splash's own piece: "for a while it looked very, very much
  3D. Now it's like a hybrid." So:
  - **One renderer, `python3 scripts/cast-mark.py`** (numpy and Pillow;
    `--preview DIR` writes a look sheet and nothing else). The piece is a
    lit surface, not a filter: the two rings poured as one shape with a
    fillet where they meet, a rounded face, each pixel lit from its own
    normal — a window top left with a bright line in it, the room
    overhead, a dark line at the horizon (the polish), warm light back
    off the ground, the far edges a deep old gold and never black — and
    the light mapped onto the approved golds (`#9C6C22` · `#C39236` ·
    `#DDB65A` · `#F2D98F`). It was an SVG filter over an 8-bit
    silhouette (`scripts/splash-cast.cjs`, gone), which banded past two
    and a half times and so was drawn soft: the "hybrid". It writes
    `src/assets/splash-cast.webp` (the piece with its shadow, in a box 3
    units wider than the mark all round, at three times the splash's
    192), `src/assets/mark-cast.webp` (the piece alone in the mark's own
    box, a touch heavier, for a light page),
    `website/assets/mark-cast.webp` (the same) and, since 12 December,
    `public/email/mark.png` and `mark@2x.png` (the piece cropped to the
    rings for the emails, at two and four times the 64 by 40 they show
    it at). Change a number, run it, commit what it writes.
  - **`Mark` draws the picture wherever the mark is gold, at any size**
    (`brandmark.jsx`: a foil paint, the foil's own hex, or `cast` asked
    for; `ground="dark"` is the picture with its shadow): the header, the
    walkthrough's header and the sign-up bar (as before), the sign-in
    landing (62, on the dark band), /install's sign, an empty list's
    disc (`EmptyState`; it was the sport's colour), the sign-up's small
    lockup, the loader's mark after three seconds, the About card and
    the harness's head. The splash is the same picture under its pour.
    A mark in any other colour, or with an accent, stays the woven mark:
    a club's preview in the club's colour, the rings that link as a
    coach is joined, and the cards drawn on /install, which are the
    printed card and carry its flat foil.
  - **The website's header and seals are the picture too**
    (`<!-- @include mark cast="1" -->` in `website/build.mjs`: an
    `<img>` of `assets/mark-cast.webp`); the card's back keeps the drawn
    mark, as printed.
  - **Not done, and why:** the Home Screen icon and the favicon
    (`scripts/icons.mjs` draws them with no image library, and an icon
    already on a Home Screen does not change until the app is added
    again) and the native launch screens; both still carry the flat mark.
- **The 22:00 release of 28 November: calm, neutral, fitted — what a
  later session keeps.** The founder, of the evening's first release: "so
  busy, so heavy … the text has just gotten so big … nothing fitting into
  the boxes properly … it does not look premium", and "closer to white",
  asked five times. Thirteen lanes answered; where a bullet below says
  otherwise, this supersedes it:
  - **Every neutral is neutral.** `WASH` `#F2F2F7`, rules `#EBEBF0`, the
    card's line and ledge `#E2E2E7`, a key's ring `#DCDCE1` on a ledge
    `#D2D2D8`, the tab bar's glass white. No beige or ivory on a page.
  - **The ladder is calm.** Screen 30/620, head and section 20/600, title
    21/620, a label 600 — never 700 for a label, never a head larger than
    the title above it.
  - **Ledges are solid.** A card is white on its line and a 2px ledge; a
    deep card (the next lesson, Settings' profile, Your coach) stands on a
    solid ledge of its own colour made deeper, never a blurred shadow; the
    3D keys keep theirs.
  - **Everything fits its box.** `PersonRow` pads itself (12 with keys, 9
    without); a request carries Accept (the deep key) and Decline (the
    quiet red key) clear of the card's edges; nothing is cut at 320 or 390,
    the compact header's title included.
  - **The header** is the cast-gold mark (`brandmark.jsx` draws the
    splash's piece at 44 and under), one capsule (Saved, Search, Alerts)
    and the pill, on the column's gutters.
  - **The tap sound is off** unless the person switches Sound on
    (`nosca.ui.soundOn`).
  - **About Nosca** is a slim row on every home (the coach's, a player's
    and a junior's Lessons, Family) and in the switcher, and says "About
    Nosca" and nothing else.
  - **The splash** holds still 0.35 s, then the construction marks, the
    pen, and the gold poured along the pen's own path into the cast piece
    (stroke masks over a pre-rendered picture), a glint, the word; it lifts
    at 4.2 s (3.3 until late that night, when the founder asked for it "a
    tiny bit slower"). The gold never fades or pops in.
  - **Compare:** each clip has its own play, scrub and time; Play both
    keeps the gap; either side is changed from its label.
  - **The log's tip is optional** — a quiet "Add a tip" line; the plus is
    three hues.
  - **Import from WhatsApp** is named so, first in Settings › Coaching and
    on a player's file.
  - **/install is white;** the offline strip is a quiet line.
  - **The website:** no pricing anywhere; the import on Features only; one
    opening film (the misty pasture); every film frame-true at 60; a pilot
    feedback box posting to `pilot_feedback`.
  The suites read this release since 10 December (the one pass, in the
  founder's "severe debugging" round): every warm grey they expected is its
  neutral value here (the card's line `rgb(226, 226, 231)`, the rule
  `rgb(235, 235, 240)`, a key's ring and ledge `rgb(220, 220, 225)` ·
  `rgb(210, 210, 216)`, the ink, sub and `LINE_STRONG` Apple's), a card's
  depth is its solid 2px ledge where they read a long soft shadow, a label
  is 600 and a sheet's title 20. A suite that reads a look reads the newest
  bullet for it, and a later decision changes the suite in the same commit.
- **The page is white (28 November, the evening).** The founder, again:
  "I thought I told you ages ago to make the background much closer to
  white." The render had brought back an ivory ground (`#F6F2E9`); it is
  white once more: `PAPER` `#FFFFFF` (every sport's `page` and
  `NEUTRAL_PAPER`'s), `LOADER_PAPER`, the gate's pages in App.jsx,
  index.html's body and `theme-color` and the manifest's `theme_color`,
  which change together; `WASH` is `#F1EEE8`. White cards stand on the
  white page by their line and their soft shadow. Where a bullet below
  says the ground is ivory, this supersedes it; the splash, the Arrival
  code card and the burst keep their own grounds. Never a cream page again.
- **Bolder, crisper, and the coach's home as the drop-downs were (28
  November, late).** The founder: "don't overcomplicate the coach's
  homepage … with way too many like widgets … what we had before, the
  system with the drop downs was really good. All I wanted was like 1 or
  2 extra little things, and keep the drop downs that we had except the
  drifting one"; and of the whole app, "make everything a little bit more
  bold and … less kind of elegant … because it is still a sporting app".
  So:
  - **The coach's home** is Today (the next lesson's card, the day's
    rows, or the empty day's card into the Diary), the next day folded,
    Actions with no Drifting row — the drop-down system as it was — then
    **This week**, the one small addition (`home-week`), All lessons, and
    About Nosca as a slim row at the foot (`AboutRow`: About Nosca ·
    Website and an arrow out, `data-about-card` kept), not the card. The
    Recent shelf of poster cards is gone (`ease.cjs` (a7) holds that it
    is). The other homes keep the About card.
  - **The type is heavier and crisper.** Fraunces is now the four-axis
    file (optical size, weight, soft, wonk; fontsource's latin "full",
    © 2020 The Fraunces Project Authors, OFL), set with the soft axis at a
    quarter and no wonk (`SOFT`, and the `[style*="Fraunces"]` rule in
    index.css): at 700 and over Lares's super-soft, wonky cut read
    whimsical. `TYPE.screen` 36/760, `TYPE.head` 24/700, the figures
    700. **Every label is 700 where it was 600** — keys, rows, names,
    `TIME_LEAD`, the eyebrow, `TYPE.heading` and `subhead` — and 600 where
    it was 500; nothing in the app is set at 300 now. Body copy stays 400.
    `narrow.cjs` (c7)/(c8), `boxes.cjs` (s5b), `join-requests.cjs` (b),
    `ease.cjs` (m) and `sprint-3.cjs` (l) read 700.
  This supersedes, where they say otherwise, the bullet below: the type's
  weights and its soft and wonky cut, the Recent shelf and its place, and
  This week above Actions.

- **One object: the type, the keys, the lines and the home (28 November,
  the evening).** The founder, at 16:20: type like Lares; one left edge on
  the home and a composed first screen; Drifting off the home ("everyone is
  drifting … annoying") and "a little bit more" there, real data only; the
  header's glyphs at one weight; thicker lines; no blur at the top in a
  browser tab; the microphones the size of the send disc; "Don't do too
  much with the colours"; then "everything upgraded … keep the
  Duolingo-style buttons … luxurious, classy, premium". With the design
  study (scratchpad STUDY.md: one hero surface a screen, one deep key a
  screen, three hues a screen — the lead, one function colour, the greys —
  whitespace between blocks, tabular figures in every time, nothing at
  rest glowing) and the fresh-eyes audit's A items. So:
  - **Fraunces, as Lares sets it.** Every title, section head and big
    figure is Fraunces soft and wonky — the file is Lares's own, Fraunces
    SuperSoft Wonky, the two axes baked in beside optical size and weight
    (`serif`; `SOFT` asks for `"SOFT" 100, "WONK" 1` too, for a face that
    carries them; optical sizing auto) — `TYPE.screen` 36/650 at
    −0.012em, `TYPE.head` 24/620, `TYPE.figure` 34/600, `TYPE.figureSm`
    18/600, the next card's time 36/600, a sheet's title `TYPE.head`;
    everything else is the phone's face. The font ships in the app
    (`src/fonts/fraunces-latin.woff2`, OFL in `src/fonts/OFL-Fraunces.txt`
    and Settings › Licences; preloaded in index.html), with a metric
    "Fraunces Fallback" on Georgia so nothing jumps while it loads; it
    replaces the condensed didone (Noto Serif Display) of the afternoon.
    index.css gives any element whose inline style names Fraunces the soft
    cut (`[style*="Fraunces"]`), so a figure set by hand anywhere matches
    the ladder. The feed's title is sized for Fraunces (`PER` 0.56 of its
    size a character, where the condensed serif took two points more and
    five areas ran to a third line under the clamp). `TIME_LEAD` is the
    phone's face again, 17/600 tabular in its
    74 column. **The eyebrow is a word again**: 13/600, a breath of
    tracking, as written — the afternoon's small capitals drew half and
    half where a face has no full small-capital table ("GOLf", "AbOUT
    NOSCA" in the container the website's pictures are taken in), and
    uppercase would change the words every reader and suite reads.
  - **One deep key a screen; every other key filled.** The one action is
    the sport's deep lead (`Button`, Log a lesson, the peek's Log). Every
    function key beside it — the plus sheet's eight, the log's tiles — is
    filled with its function's CLOTH tone, the word and the glyph in the
    hue's own ink, on a ledge of the same hue (`fillOf` → `{ face: clothOf,
    fg: onCloth, lip: clothLip, ring, glyph }`), the colour study's rule of
    23 November ("I do want fulfilled buttons throughout … light colors
    too that also match the same color family"; today, "a bit of colour …
    not a rainbow"); a round key — the peek's, the player file's, the group
    page's, the log's Video · Photo · Voice — is the founder's of 24
    November, the hue's pale in a fine ring of its cloth with the glyph and
    the word in the hue's ink (`roundOf`). `CLOTH_QUIET` caps the blues and
    the reds and no two keys of a sport share a colour (`SETS`,
    `SEPARATE`, measured on the cloth tones by `scripts/club-palette.py`;
    `keys.cjs` (a2) reads the eight). The gold's cloth is a brass with a
    dark word, never a mustard face; what calls off (Call off, Cancel) is
    the brick's quiet key on the paper (`RED_KEY`). For an afternoon each
    function was its own deep colour — five deep keys a screen, Register
    and Message in Log's green beside Log, Tip a mustard face — and for an
    hour that evening the white paper key with an ink word, which went back
    on the founder's own words; the study's "other keys lighter" is the
    cloth and the pale, never white. **Chosen is not the action**: `SEL` is the paper face in a ring and a
    ledge of the lead with the word in the lead (a chosen row of a list
    the word and its tick in the lead on the card's white; an area's tick
    the lead's disc with a white tick — it drew white on white), where it
    was the deep lead itself. The chosen day is `SEL` in the month grid, on
    the Diary's ticker and everywhere a day is picked, and **today is
    ringed in the card's gold** (`FOIL`, 2px) on the month, the ticker and
    the home's week — one treatment where there were three. The Actions'
    count chips carry their figure in the ink, whatever the row. A face
    with no picture is one monogram for everyone: the ivory disc
    (`#FBF8F2`) in the card's line with the initials in Fraunces in the
    sport's lead (seven people were seven colours down a list).
  - **The lines a step heavier.** The card's ring is 1.5 (`0 0 0 1.5px
    CARD_LINE` on `.nsc-list`, `.nsc-group`, `.nsc-day`, `Card`, `Tile`,
    `CARD_FACE`), the rules between rows and Chat's separators 1.5; every
    glyph is at least the app's one stroke, 2.2 on the 24 grid — index.css
    lifts a lucide glyph drawn at 1.1 to 2.1 (`svg.lucide[stroke-width=…]`),
    the header's glyphs are drawn at 2.2, a glyph drawn heavier on purpose
    (a tick at 2.4 and over) keeps its weight. **A field is recessed,
    never raised** (`FIELD_FACE`: `#FBF8F2`, the card's line inside it and
    a faint shadow under its top edge): `SearchField`, `VoiceInput`,
    `VoiceArea` and `InlineField` stood on a ledge like a key.
  - **The home: one edge, the week, the last lessons, no Drifting.** The
    date, every section head (`RowHead` carries no inset now) and every
    card start on one left edge. A day with nothing booked is a card that
    leads somewhere (`today-nothing`: "Nothing booked today", Diary, the
    chevron — the Diary on today), never a lone grey line. **This week**
    (`home-week`, after the folded next day): the seven days from today on
    one white card, the day's short name, its date in Fraunces, a dot for
    each lesson confirmed (three at most, read off the coach's own diary,
    `homeWeek`), today ringed in the gold; a tap opens the Diary on that
    day (`landOnDay`, the Calendar view). **Recent** (`home-recent`, before
    All lessons): the last lessons logged — two, or four past three, one
    alone across — as poster cards (`RecentCard`, `data-recent-card`: the
    row's `Poster` at the card's width, what was worked on, the whole name
    and the day; a practice and a sent clip are the player's, not the
    coach's log; the poster is the archive row's own `Poster`, drawn at the
    card's width by a `[&>span]` override, so a `Poster` whose outer element
    changes takes `RecentCard` with it); a tap opens the lesson. **Drifting is off the home**:
    the roster's standing line says it of each player, and the screen is
    the search's ("drifting", "lapsed", "quiet"). Nothing on the home is
    the plus's.
  - **The header.** The star, the search and the bell at 2.2; the profile
    pill is the paper key (the white face, the warm ring, the ledge) where
    it was the wash on a soft lip. **In a browser tab on an iPhone the
    screen starts 18 lower** (`TAB_AIR`, `data-top-air`, on the paper):
    Safari lays its own soft edge over the top of a page and took the
    header's glyphs with it; a Home Screen app, Android and a computer are
    unchanged.
  - **Chat.** The composer's dock is the page's paper (a white strip on the
    ivory read as a second surface); the microphone is the send disc's 36
    (it read as a speck at 28) and every `MicBtn`'s glyph is half its disc
    at 2.2 in the label grey, its disc 32 in a field; my bubble is the
    colour flat, theirs the card's white on its line with the card's soft
    fall of light, their words in the ink — nothing of content stands on a
    ledge.
  - **Small things the audit found.** Progress's level now is the block's
    figure in Fraunces and the charts' figures are Fraunces; a free hour in
    the Diary — the List's rows and the Calendar view's free times — is
    `TIME_LEAD` in the label grey under the booked lessons' ink (in the
    serif's quiet figure the column changed face between a lesson and an
    hour on offer); Mark
    it up's glyph is a pen (`PenLine`), never a painter's palette; the
    About card's second corner is small and clear of its gold mark; the
    no-clip ground's stripes start under the feed's header pill.
  This supersedes, where they say otherwise: the afternoon bullet below
  ("Keys: deep and finished" — the function keys' deep colours, `SEL` as
  the deep lead, the monogram in the colour by name; "Type is editorial" —
  the serif at 40 and 25, the small-capital eyebrow, `TIME_LEAD` in the
  serif); the coach's home's Drifting row (under "The
  coach's home is Today, the next day folded, then Actions" and "The one
  behaviour"); a text box on the soft foot; "a free hour and a blocked one
  keep the quiet figure" under "The time leads a row"; and "Gold as foil, in four
  places and no others" adds today's ring. Not changed: the splash, the
  gold's other places, the front door, the Logged burst and the native
  launch screen (another lane's that evening), the behaviour of every
  control. `keys.cjs`, `ease.cjs`, `boxes.cjs`, `narrow.cjs`,
  `calendar-day.cjs`, `edit-day.cjs`, `new-group.cjs`, `recurring.cjs`,
  `sprint-3.cjs`, `rating.cjs`, `roster.cjs` and `person-row.cjs` read it.

- **The visual render: the members' club (28 November, the afternoon).**
  The founder, having seen the morning's render live: "I hardly see any
  changes though. I need a massive elevation … They are quite a low
  standard … the epitome of luxury, the epitome of class, the epitome of
  professionalism … I need a full visual render throughout." The art
  direction: the business card is the brand (the olive front with gold
  pinstripe wedges in two opposing corners, the deep green with its band,
  the white back with the woven mark, NOSCA and a gold rule); luxury is
  photography, deep heritage colour, gold used like foil, generous space,
  editorial type and physical motion; a change counts only if it is seen
  at arm's length in one second. So:
  - **The ground is ivory, a card of content is white, and depth is
    light.** `PAPER` `#F6F2E9` is every sport's `page` and
    `NEUTRAL_PAPER`'s (and index.html's
    body and `theme-color`, the manifest's `theme_color`, `LOADER_PAPER`
    and the gate's pages, which change together); `WASH` `#EEE9DD` and
    `HAIRLINE` `#E7E0D2` lean the same warm way. A list (`.nsc-list`) is
    ONE white card — a 1px warm line (`CARD_LINE`) and a soft, long shadow
    (`CARD_SHADOW`), 20px corners — and its rows sit on it on hairlines
    (`ROW_RULE`), the last with none, a row that is a button darkening a
    shade under the finger; `.nsc-group` (Settings), `.nsc-day` (a diary
    day, the register, the free times) and `Card` are the same card.
    `cardOf(t, hue)` is the white card for every hue (it keeps `--hue`).
    The pastel card per row on a coloured ledge (the Lares card, that
    morning) read cheap; it is gone, and nothing of content stands on a
    ledge. Rows come in one after another (`rowIn`, `backwards`).
  - **No stock photograph inside the app; the home is the day on the
    paper.** The founder, having seen the render with the sports'
    photographs on the home, the next lesson and the empty tabs: "I'm not
    exactly so sure about having photos, stock images in the app itself …
    I do like it on the sign up page", and of the card's green band that
    replaced the photograph on the home: "I think it was good kind of the
    way it was". So the coach's home opens on the ivory with the date as
    the screen's serif title over the gold rule (`PageHead`), the parent's
    Family on its name and Manage, and no band of any kind over either.
    The next lesson is a card of its own over the rest of the day
    (`data-next-card`, `today-next`): the business card's deep green (the
    sport's lead taken toward black, `deepOf`), its gold pinstripes in the
    corner (`CardFoil strong`), the time in the serif at 38, Register the
    white key — no picture. A first-run empty tab (`EmptyHero`) is the card
    in the page: the deep ground, the pinstripe wedge, the tab's glyph in a
    gold ring, the line in the serif in white. The feed's `SportGround` is
    the card's front. A lesson with nothing filmed never wears a picture it
    did not take. The four photographs that remain (`public/sport/`,
    `sportPhoto`, `DOOR_PHOTOS`: golf, tennis, rowing, equestrian; credited
    in `public/sport/CREDITS.md` and Settings › Licences) are the sign-in
    page's alone. (`Screen` keeps its `hero` slot, unused.)
  - **The front door is the sports and the card, and nothing else.** The
    landing is the sports' photographs crossfading slowly (four,
    `landCycle`, only transform and opacity, the first still under Reduce
    Motion) into the card's deep green, the mark in the gold foil over
    NOSCA in white and the gold rule; under it three calm choices and
    nothing competing (the founder: "simplify that page please"): Create
    account the one deep key, Sign in the paper key, **About Nosca** a line
    in the ink with its arrow (`auth-about`, 48 tall). Sign-up's titles
    stand on the gold rule too.
  - **About Nosca is a card on every home** (`AboutCard`, `data-about-card`:
    the coach's day `home-about`, a player's and a junior's lessons
    `lessons-about` at the foot of the List, the family `family-about`,
    the landing `auth-about`): the olive ground, the gold pinstripes in two
    opposing corners (`Pinstripes`, `wedgePath`), the woven mark in gold,
    About Nosca in gold small capitals over "From the Irish nascadh,
    linking." in the serif, a quiet arrow; one tap is `openAbout()`. At
    the foot, so it never crowds the day. The Settings row stays. The
    founder: "nobody would ever even open it, and I would love people to
    see it." `dead-ends.cjs` (the card opens /about/ as every role) and
    `narrow.cjs` (h) hold it.
  - **Keys: deep and finished, paper and quiet.** A function's key — the
    plus sheet's eight, the round keys of the peek, the player file and
    the log — is its deep heritage colour with a light word or glyph on a
    short ledge a third deeper (`fillOf`, `roundOf`: the face the colour,
    `onHue` on it, `LIP` under it; a round key's word under it in the deep
    colour, `word`). A quiet key (an option, a second button, `TINT`) is
    paper white on a warm ring (`KEY_RING` `#E2DACB`) and a warm ledge
    (`TINT_LIP` `#DED5C4`); the red quiet key (`RED_KEY`) is the same paper
    key with the brick's word on the brick's pale ring and ledge. The
    chosen answer (`SEL`) is the sport's deep lead with its white word (a
    chosen reason row's tick is `SEL(t).fg`); a month day with the
    person's lesson is told by its dot alone. A sport tile (`SportGrid`)
    is the paper key with the sport's own dot, its deep colour once
    chosen. A face with no picture is a monogram (`faceTone`): the paper
    disc, a fine ring of its colour, the initials in the serif in the deep
    colour (the cloth-tone discs were pastel twenty to a page). The one
    action stays the deep lead. Nothing in the app is filled with a pale or
    a cloth tone any more, bar the splash's light on near-black and the
    bell's own (NotifCentre, another lane's).
  - **Type is editorial.** `TYPE.screen` is the serif at 40, and
    `PageHead` stands the title over the card's gold rule (28 by 2,
    `data-title-rule`, an ornament, never a line across); `TYPE.head` (a
    section, a sheet's title) is 25; `TYPE.eyebrow` is tracked small
    capitals (`font-variant-caps: all-small-caps`, 14 at 0.1em: the words
    stay as written), warm grey on the paper and gold on a deep ground;
    `TIME_LEAD`, `TYPE.figure` and `TYPE.figureSm` are the serif with
    tabular figures.
  - **Chrome.** The tab bar is ivory glass on a warm line with no wash of
    the sport, and the tab that is on carries a short bar of the gold
    (`data-tab-mark`) under its icon where it was a tinted capsule (the
    capsule's element stays for the walkthrough's alignment); the sheet
    has 28px corners and a grabber that reads; the switch (`Segmented`) is
    a white thumb on the warm track, the chosen word in the ink.
  - **Moments on the deep ground** (the Logged burst's part reverted late
    that night: it is main's ivory page again, the moments bullet). The Logged burst is the sport's deep
    ground with the gold pinstripes in two opposing corners, Logged in
    white, the medal's gold rim, the tally in the serif in the light foil
    and Log next the paper key (`data-burst`); Settings' profile row is
    the membership card (`data-member-card`: the deep ground, the
    pinstripes, the face in a gold ring, what the person is in gold small
    capitals, the name in the serif in white). In a thread the other
    side's bubble is the card's white on its warm line.
  - **The Diary's day is one white card of rows**: a free hour the time
    in the serif and its plus, a lesson the face and the name with a fine
    bar of the lead at its edge, a request a bar of the sky, the person's
    next lesson a band of the deep lead; the Calendar view's free times
    the same.
  This supersedes, where they say otherwise: the Lares cards bullet below
  (the filled pastel card, its ring and ledge, `cardOf`'s hues), the
  design render's warm neutrals ("The page stays #FFFFFF") and the Diary
  as chips; the club colours' function key in its cloth tone, the quiet
  key in the lead's pale and the chosen answer in the cloth; the white
  page of the 21 November bullets and "The paper is #FFFFFF"; the next
  lesson as a band inside Today's list; the box on a foot of the 18
  November bullet for a row of content; "The large title stands on air"
  for the gold rule; the landing as the card's back on white; the tab
  bar's capsule; and `EmptyHero`'s disc. Not changed: the splash, the
  feed's clips, the walkthrough's shape, the behaviour of every control.
  `keys.cjs`, `boxes.cjs`, `ease.cjs`, `lists.cjs`, `narrow.cjs`,
  `person-row.cjs`, `dead-ends.cjs`, `calendar-day.cjs`, `edit-day.cjs`,
  `sprint-3.cjs`, `diary-manage.cjs`, `families-requests.cjs`,
  `new-group.cjs`, `recurring.cjs`, `coach-day.cjs` and `rating.cjs` read
  it. `NEUTRAL` keeps the white page, because /install is the business
  card's white back and reads it; sign-up, sign-in, arrival and the app
  before a sport take `NEUTRAL_PAPER`, the same on the ivory.

- **The moments: the card, in gold that shines (28 November, the
  evening).** The founder: "the epitome of luxury … don't do too much with
  the colours … not a rainbow … a bit of colour … keep the Duolingo-style
  buttons"; "the splash page … at the moment it's a very kind of grey,
  dull looking splash page"; "have some gold elements throughout, or brass
  elements that reflect what is on the card, so they're actually shiny".
  The design study's word for these: the splash is the one signature
  moment, quiet everywhere else; gold only as foil, a hairline or a
  medal's rim. So:
  - **The splash is the business card's front: a sketch, the cast, one
    shine (28 November, the last of the night).** The founder: "the rings
    in the background … the circles that are pulsing … get rid of them …
    they overcomplicate it"; "a quick sketch of the 2 rings pops up, and
    then they get filled with the cast … and then the shine goes across
    them … fast enough to happen within the time that a usual splash would
    happen in, but while still being elegant, curated, specialist and
    premium … no glitching, no faltering, no pausing"; and of the cast
    gold, "that splash looks very, very good". So:
    - **The ground** is the brand's green before a sport and the sport's
      lead taken toward black inside one (`deepOf`) — a deep fairway, a deep
      claret, never the near-black ink, never grey; the card's pinstripes
      stand in two opposing corners from the first frame, refined
      (`SPLASH_STRIPES`: 36% of the width, 190 at most, 10 apart and fine,
      a hairline of the foil on each wedge's edge, clear of Made in Ireland
      at 320). Nothing else is behind the mark: the ripples, the orbit, the
      pool, the breath and the glint are gone.
    - **The timeline is a draughtsman's sketch, and the gold follows the
      pen** (the very last of the night: the founder, of a sweep and a
      rise, "like a PowerPoint presentation … like that Audi ad where they
      sketch the Audi rings"; then of the gold fading in over the sketch,
      "the rings just … pop into the frame. That's not the way it should
      work … do it properly"): the construction marks — the two centres, a
      dashed guide through them, a compass arc — come up faintly and
      dissolve as the gold passes over them (`sketchGuide`, 0.35–1.85 s);
      for the first 0.35 s nothing moves but the ground and its wedges, so
      what the app costs as it mounts underneath falls where nothing is
      moving; a fine pen line (0.19 of the mark's 40 units, about 0.9px,
      pale ivory) draws the rings by hand from the top, the right a beat
      (120 ms) behind the left (`draw`, 0.5–1.89 s); the cast gold pours
      along the same path behind it (1.15–2.64 s), on one easing for the
      whole pour (`POUR_EASE`: a gentle start, an even run, a soft landing).
      It "read a little like a progress ring filling … a thick arc with a
      blunt round head", so the head is drawn out: the approved piece is
      seen through a mask (`nsc-splash-pour`) of twenty-two butt-ended
      strokes a ring, from the pen's hairline (0.28) to the full band
      (2.6), each a little behind the last (`pourRun` on their dash), so
      the band trails the hairline by a fifth of the ring — molten gold
      pulled along the line — and its first frame is a hairline; each runs
      on past the top over the ring's own start (`pourPath`), so the taper
      slides into the start and melts in, with no two ends meeting. The
      soft lift under the piece comes up once both rings are whole
      (`pourLift`, a stroke of 0 to 12 at 2.08 s), so the end frame is the
      approved piece exactly — run with the pour, it showed the other ring
      early. The metal never fades in. A light riding the tip was tried
      and left out: inside the poured gold it read as a bright patch, not
      metal catching light. Then one slow, soft glint crosses the finished
      piece (`castGlint`: a band moved by transform alone, seen through a
      mask of the mark, `SPLASH_MASK`, 2.7–3.55 s); the word, the rule and
      the line under it fade in last (opacity only, 2.85–3.47 s); the lift
      at 4.2 s, the same for the brand and a sport (every time here is the
      slower timeline of late that night: the pen and the pour a third
      longer, the piece at rest most of a second; `T` and `HOLD`). **The piece is a picture**
      (`src/assets/splash-cast.webp`, rendered by
      `python3 scripts/cast-mark.py` at three times the mark's size on the
      screen — the bullet "Every gold mark is the cast piece"), so the
      pour moves a mask over a picture and nothing is lit on the phone:
      drawing it on the phone was a 200 ms task just as the pour began.
      Measured under Chrome's 4× CPU throttle at 390, the best of three,
      on a machine at a load of 17 on four cores: after the first 0.4 s the
      brand dropped 3 frames and golf 2 (the build before, measured in the
      same minute, 10 and 53 — at that load the count is mostly the
      machine's; measure again on a quiet one). The haptics fall as
      the pour begins and as it closes. A tap skips it; Reduce Motion (the
      phone's, or Settings' passed as `calm`) shows the settled piece at
      once, unmasked, with no glint. `splash.cjs` holds the timeline, the
      sizes, the colours, the hold, the skip and Reduce Motion. **The
      small mark is the same piece** (late that night; the founder: "the
      logo in the top left corner could be better"): wherever the foil
      mark is drawn small — the header, the walkthrough's header, the
      sign-up bar — `Mark` in `brandmark.jsx` draws the cast gold itself
      (`src/assets/mark-cast.webp`: the piece with no shadow, which on
      white read as dirt under the gold, from `scripts/cast-mark.py`), a tenth larger than the woven mark it
      replaced and centred on the box's middle, which the header puts on
      its capsules' middle line; an accent or any other colour stays the woven mark (a foil mark over
      44 did too, until the logos' sprint that night: the bullet "Every
      gold mark is the cast piece").
      `diary.cjs` (g3) reads the rings off the picture.
  - **The Logged burst and the Celebration are main's again** (late
    that night). For an evening the burst was the card — the deep ground,
    the wedges, a foil rim, one serif line — and the Celebration the same,
    the call-off in gold; the founder: "bring back the old logged and
    called off page … now they are a bit over the top and a bit tacky …
    for the called off, I like the way we had it in red because it was
    being called off". So both are the versions main carries (the white
    page, now the ivory; the medal's fine flat `FOIL` rim; Called off in
    `DANGER`), changed only in taking the evening's tokens and type — the
    day's tally a big figure in the serif. `keys.cjs` (k), `rating.cjs`,
    `coach-day.cjs` (c).
  - **The Arrival code is the card**: the brand's green, 20px corners on
    the card's soft shadow, the pinstripes in two opposing corners (72 by
    48, off the code at 320), the code in ivory, a 44 by 1.5 rule of the
    foil, the line under it ivory — the thing a coach or a parent hands to
    someone else, drawn as the card they would hand over. It was a panel
    on the wash.
  - **The front door's bar carries the mark in the paper foil**, as the
    app's header does; the landing's mark and rule are the bright foil on
    the deep green.
  - **The shell's launch screens are the splash's first colours**: the
    brand's green with the mark in the card's gold (`GOLD` in
    `scripts/icons.mjs`, `FOIL`'s value: the iOS launch image, Android's
    `splash_mark`), the status bar light over it as before; the icons keep
    the paper rings. `capacitor.config.json`'s `#123C30` is the ground.
  This supersedes the splash's colours in "The splash's rings are larger
  and bolder" (the paper rings, the cloth tone's light on the sport's
  near-black ink), "Gold as foil, in four places" and the visual render's
  "Not changed: the splash".
- **Lares cards: every list a card filled in its function's family (28
  November, the design render's second pass).** The orchestrator, of the
  first pass: the serif is right, "the rest is too subtle; the founder will
  say again 'it still basically looks the exact same'"; the founder, of
  Lares, their own app: "absolutely stunning", and of Nosca: "the epitome of
  luxury … nothing … AI-built, cheap". So the white box on the grey line
  is gone:
  - **The card.** A row of `.nsc-list`, a `.nsc-day`, `Card`, `Tile` (the
    Calendar view's blocks) and Progress's blocks are FILLED with the pale
    of a colour family (`--card`), on a 2px ring of the pale's ledge
    (`--card-ring`) and a 4px ledge a step deeper in the same hue
    (`--card-ledge`: the ledge mixed three quarters to the cloth), 18px
    corners (20 on a `.nsc-day`), 15px inside the 2px ring (the width the old 1.5px line and 16 gave at one pixel a point: 18 cut long names at 375, 15.5 at 320); a row that is one button
    sinks 3px onto it. `cardOf(t, hue)` gives the three on a list or on one
    row; the sport's own family (`HUE.green`) is every list's default, set
    on the app's root. **Settings keeps white groups** (`.nsc-group`) on
    the warm ring `#E6E2D9` and a 4px ledge `#DAD5C9` (`CARD_WHITE`), as
    Lares's settings are plain. A rule inside a card is the card's ring.
  - **A hue a function, one calm chart a screen** (the page stays white):
    lessons the sport's family; what is ahead and every request sky
    (`HUE.blue`: the home's folded next day, Today's and the bell's
    requests, Join requests, the Calendar view's request block, a
    request's chip); To log sand (`HUE.orange`); To review heather
    (`HUE.purple`, and the drills to do, the lesson page's drills); a
    player drifting and every row that calls off blush (`HUE.red`: the
    Calendar view's Call off, the Manage sheet's); the record pale gold
    (`HUE.gold`: every All lessons, All drills, Competitions, a tip — the
    player file's and the lesson page's, a card of its own); people the
    teal role (the roster's players and groups, a group's members); the
    player file's doors (Progress · Notes · Recurring lessons) and the
    Drills tab's Reminder sky; Progress's blocks each their subject's
    (the level the sport's, what was worked on sky, the months gold,
    attendance teal, practice sand, drills heather). A count of what waits
    is a white chip in its card's own ink (`CountPill`).
  - **The Diary's day is a card of chips** (`.nsc-day.nsc-chips`, 8 in, 8
    apart, each 56 tall on a 3px ledge, 14px corners): a lesson the
    sport's cloth with the person's face ringed white and the chevron in
    the cloth's ink; a request sky; a free hour the white key with its
    `PlusKey`; the person's next lesson the deep colour; a blocked hour and
    Away words on the card. **A coach's free hours fold** (the class plan's
    S3): on every day but the one holding the first bookable hour, two or
    more are one chip, "Free · 4" (`agenda-free`, `data-free`), the plus on
    it, a tap laying them out in their places — the walkthrough's ring and
    `agenda-book` stay on the open day. The Calendar view's month is the
    pale card (today the white key, its arrows white keys) and its free
    times the same white chips (`TimeList`). A lesson with nothing filmed
    is a white tile on its card, the glyph in the lead.
  - **The peek's last lessons and All lessons are one card** (the class
    plan's S5; `peek-lessons` is a `.nsc-day.nsc-rows`, the rows on the
    card's ring). This supersedes, for the peek, "the bell, Chat, the
    roster and the day's rows keep a box per item".
  This supersedes the white card wherever it is named below: "A box is
  Duolingo's card … white, a 1.5px `#E2E2E7` line … 14px corners (16 on a
  day's box and a group)", "A list is a column of boxes, and every edge is
  one line, 1.5px", "WHITE CARDS", the Diary's day box "with its times as
  rows inside" on hairlines, the Calendar view's blocks "the same box at
  8px", the reasons "boxes of one list" as white cards (they are cards of
  the sheet's family now, the chosen one `SEL`), and Progress's "cards
  under `RowHead` headings" in white. Not changed: the page, the one deep
  card, the keys, the tab bar and the plus, Chat's plain list, Settings'
  shape. `boxes.cjs`, `calendar-day.cjs`, `ease.cjs`, `lists.cjs`,
  `diary.cjs`, `edit-day.cjs`, `narrow.cjs`, `sprint-3.cjs`, `keys.cjs`
  read it.
- **The design render: bold serif titles, Lares's round keys, words on
  the plus, one paint chart a sport, warm neutrals, the Diary as keys
  (24–28 November).** The founder, 24 November, of the serif titles
  approved: "make it more bold"; of round keys, Lares's way; 28 November:
  "I'm not seeing that Duolingo style throughout … it still basically
  looks the exact same … completely elevating visuals. Color families …
  cohesive … classy … professional". So:
  - **Titles in a bold narrow serif.** `TYPE.screen` (32/700) and
    `TYPE.head` (22/700) are "Nosca Serif": Noto Serif Display at its
    narrowest width (62.5) and 700, one static woff2 per subset in
    `src/fonts/` (OFL beside it, Settings › Licences), preloaded in
    index.html, hashed into the offline precache, `font-display: block`
    with a Times Bold fallback at its measure. Instrument Serif was the
    approved shape and has no bold; this is that shape, bold. The serif
    is every H1, `RowHead`, every sheet's title, Settings' group names
    and the bell's sections (20), `EmptyHero`'s line (24), the compact
    header (20), the Diary's day names and month, the feed's title — and
    nothing else: rows, keys, notes and figures stay the system face.
    "Wednesday 30 September" is 336 at 32: one line at 390, two at 320.
  - **A round key is Lares's** (`roundOf`): the hue's pale face, a 1.5px
    ring of its cloth, the glyph and the word in the deep colour, a
    ledge a step under the ring; Log stays the deep lead; Call off and
    Cancel the brick's pale with `DANGER`. Supersedes, for round keys,
    "a function key … is filled with its function's CLOTH tone".
  - **The plus sheet's eight are words** (`ActTile wordOnly`): the word
    centred, 16/600, on the function's cloth, 60 tall, no glyph; Call
    off still the brick's. Supersedes "a key keeps its glyph: the plus
    sheet's eight" (23 November) and the plus's 88-tall stacked tiles.
  - **One paint chart a sport** (`scripts/club-palette.py`): every cloth
    at lightness 0.80 with its chroma held to 0.03–0.046 — a sport's
    lead a step fuller (0.056, a cool lead 0.042), the blues, violets
    and reds capped at 0.034, the brick 0.056 — where the warm cloths
    ran to 0.07 beside capped blues and the eight keys were a pastel
    rainbow whose warm keys shouted. Tennis and padel take saddle for
    orange, rowing olive for teal, squash olive for orange, so every two
    keys stay `SEPARATE` apart. Supersedes the cloth "at 0.76" and "0.78
    … 0.036 … 0.055" above and those sets' old colours.
  - **Warm neutrals**, the card's not Apple's, the same in every sport
    and the page still `#FFFFFF`: ink `#1D1B17`, sub `#5D5950` (7.0:1),
    faint `#6C685E` (5.6:1), trace `#B2ADA3`, hair `#ECE9E2`, wash
    `#F4F2ED`, the card's line `EDGE` and `SOFT_LIP` `#E4E0D7`, its grey
    ledge `#D9D4C9`, `LINE_STRONG` `#8B867B` (3.6:1), the composer's
    line `#D3CEC4`. Supersedes Apple's greys wherever they are named
    below (`#1C1C1E`, `#5F5F65`, `#6E6E73`, `#AEAEB2`, `#EBEBF0`,
    `#F2F2F7`, `#E2E2E7`, `#D9D9DE`, `#8E8E93`, `#D1D1D6`).
  - **A Segmented's chosen side is the chosen answer** (`SEL`: the
    lead's cloth on its ledge, its ring, the word in its ink at 700),
    38 tall, on the wash; it was a white thumb.
  - **The Diary as keys.** The List view's week is a calm line of days
    (50 by 68: the weekday, the date at 19/700, a dot for a day with
    lessons) in which only two are keys — the isolated day the lead on
    its deep ledge, today the lead's pale on its ledge — and every other
    day its figures on the paper;
    a day's name is the serif heading and its pencil (`agenda-edit`) a
    34 round pale key reaching 44; a booked hour carries the person's
    face (34; given to the name at 350 and under, as `DayRow` does); a
    free hour's plus is `PlusKey`, a 30 round pale key on its ledge (the
    Calendar view's free times too, `SEL` with a tick once picked). The
    Calendar view's month is a white card (`cal-month`): its name the
    serif, the arrows 36 round pale keys, each day a 38 key of 12px
    corners — the chosen day the lead on a 3px deep ledge, today the
    lead's pale, a lesson of the person's `SEL` — and a day with lessons
    (the coach's booked or the person's own) dotted 5px in the lead, an
    open one 4px in the trace. The coach's Manage (`diary-manage`) is a
    quiet key (the lead's pale on its ledge, the word in the ink, 38
    drawn and 44 to a finger), where it was a bare word. Supersedes "the
    chosen day a solid disc", the coach's booked day's ink dot and
    Manage's "a word beside the title" above.
  - **A count of what waits is a chip** (`CountPill`, `HomeRow pill`):
    the home's Actions — To review, To log, Join requests, Drifting,
    Competitions — carry their figure on the level's chip (the lead's
    pale, its ring, the figure in the lead at 700) and their label at
    600; a total (All lessons, the next day's lessons) stays the plain
    grey figure. One tone for every count: five hues down the home
    read as a colouring book, and the founder, 28 November: "the epitome
    of luxury … nothing … AI-built, cheap". **The home's Actions carry no
    Messages row**: the Chat
    tab's badge says it (the class plan's simpler home). Supersedes
    Messages among the home's Actions below.
  - **The level is a chip**: the player file's level (`player-level`,
    still the door to Progress) and the lesson page's `StagePill` are
    the lead's pale with its ring and the level in the lead at 700. The
    roster's level stays the plain value on the right: as a chip it took
    the room the name and the grey line need at 320 (`person-row.cjs`
    (e), (f), (i), (m) cut them). A lesson
    with nothing filmed (`Poster`) is the lead's pale with the sport's
    glyph in the lead, never the grey square. `EmptyHero`'s disc is 96,
    the lead's pale on its ledge, and its line the serif at 24/700 —
    superseding the art direction's "88px disc of the wash" and its line
    "in `TYPE.section`".
  `scripts/e2e/keys.cjs`, `boxes.cjs`, `ease.cjs`, `narrow.cjs`,
  `type-floor.cjs`, `person-row.cjs`, `calendar-day.cjs`, `diary.cjs`,
  `edit-day.cjs`, `lists.cjs`, `sprint-3.cjs` and `shortcuts.cjs` read it.
- **RLS: no policy on table X may query table X.** It recurses and
  every read fails with 42P17. Lookups go in `security definer`
  functions (`my_coach_id()`, `my_family_id()`, `my_family_ids()`).
- **Links move only through functions.** `coach_id` is set by
  `respond_to_request()` when a coach accepts; `family_id` by
  `create_family()` / `join_family()` / `leave_family()`. The profiles
  update policy refuses a row that changes either. A coach's code makes
  a `coach_requests` row, never a link; a family code joins at once.
  (Superseded 11 December: a player may have a coach in each sport, and a
  yes adds one — the bullet "A coach in each sport, and a quick swap". What
  follows is how a project whose SQL has not been re-run still behaves.)
  A player has one coach and the first yes is it: `respond_to_request()`
  locks the player's row (`join_coach` too, so two coaches answering at
  once queue on it), refuses a second coach's Accept in words the app
  shows as they are ("Gráinne is with another coach now."), and closes
  the player's other open requests as `cancelled`, which tells nobody —
  a second coach's Accept used to move the player, a junior too, without
  a word to anyone. The hook reads the list again after a refusal so the
  request leaves the screen. A request closed with nobody acting on
  it — another coach's yes, the player's withdrawal — takes the coach's
  "asked to join" notice with it in the same trigger (it opened Requests
  with nothing waiting); a request the coach answered keeps its notice
  as history. behaviour.sql 10d; `families-requests.cjs` (b2).
- **Nobody is given a family.** A family is a row someone created. An
  adult in it looks after its juniors (`my_family_ids()`); a junior sees
  the family and nothing they cannot do. `data.family` is the family, A coach
  reaches it from Settings › Privacy › Family (`settings-coach-family`,
  pushed, since a coach has no Family tab).
  `data.dependants` the juniors an adult looks after.
- **Notifications are written by triggers only** (section 10 of
  nosca.sql), in the same transaction as the thing they describe. The
  app reads, marks read and clears; it never inserts. New kinds go in
  the trigger, and the mock in `scripts/e2e/` must produce them too.
- **Uploads never fail silently, and nothing waits on them.** Every
  attached file uploads in parallel with a status per file
  (`data.uploads`), shown on Today with the reason and a Retry.
  `logLesson` returns the moment the row is written and the files
  follow behind the coach's back — Log it read "Logging…" until the
  last clip was in, which on a range is a minute of watching a button;
  the founder asked for every upload to go on in the background rather
  than stall a page. The same for a file added to a logged lesson, a
  mark-up take, a still, a comparison: the screen is left at once and
  Today's banner carries it ("Uploading 2 files", "Making 1 clip"). The per-file limit is `MAX_UPLOAD_MB`
  (50, Supabase's default; `VITE_MAX_UPLOAD_MB` if the project's limit
  is raised).
- **Capture is the phone's camera, not a form.** `LiveCapture` is an
  overlay of its own (rendered after the app's `<Sheet>`, never inside
  it — a fixed layer inside the sheet's transform is positioned against
  the sheet): the live picture fills the screen and comes up on open
  with no tap to start it; PHOTO · VIDEO · VOICE along the bottom,
  chosen by a tap on the word or a swipe across the picture; the
  shutter under them, white for a still, red for a clip or a voice
  note, the red square to stop; the last capture as a thumbnail
  bottom-left that opens the roll (and Remove); Choose a file
  bottom-right; and what it files under as a pill up top that cycles
  today's bookings. Its chrome is the app's, not the phone's: paper
  pills with the ink on them over the picture, the modes as the app's
  own `Segmented` on the paper, an ink-ring shutter, the roll and the
  file on the wash — it was black glass and white capitals for a round
  and the founder asked for the app's style. One camera stream serves
  all three modes — a voice note records off its microphone track
  (`useCapture.record`). It was
  a 3:4 viewfinder in a sheet behind "Tap to use the camera" with a
  segmented control, and the founder could not see what they were
  filming. `scripts/e2e/capture.cjs` drives it with a fake camera.
  **A Guide button up top** (`capture-guide`, beside the filing pill,
  the grid glyph the phone's camera uses, filled while on) cycles Off ·
  Grid (thirds) · Lines (a plumb line and a level through the middle),
  drawn as `FramingGuide` over the live picture only — the recorder
  takes the camera's stream, so no line is ever in a clip or a still,
  the way V1 Golf's alignment guide is on the capture screen and never
  in the video — kept on the phone (`nosca.capture.guide`) the way the
  phone keeps its grid, held while a clip records, and absent for a
  voice note. The guide takes no taps, so the swipe across the picture
  still changes the mode under it.
- **Every clip live capture records is also handed to the phone.**
  `saveToDevice()` in `LiveCapture` fires a download the moment the
  recorder stops (`nosca-<player>-<date>-<hhmm>.<ext>`), because until
  the lesson is logged the clip exists nowhere else and a swipe on the
  log takes it off for good. The app never depends on that copy being
  there and says nothing about it that it cannot see.
- **The front door is one shell, and a choice goes on by itself (28
  November).** Sign-up and sign-in are `AuthShell` in Auth.jsx: Back, the
  brand's mark in the middle of the bar in its bottle green, the title,
  a body that scrolls, the one key at the foot — one column of 480 at
  most, centred on a computer, never a form stretched across the screen. Join as (it was "Who are
  you?" — a title is never a question) and Main sport answer and go on
  with the tap (`useAnswer`: the chosen tile shows for 240 ms, then the
  next screen), so neither carries Continue; Join as carries Sign in top
  right. The fields are the app's own text box (`AuthField`: the wash on
  its soft foot, 54 tall, 16px, the brand's ring while typing, a red ring
  and one plain line for a problem; the name with dictation; the mobile
  still asked, optional, since the trigger stores it). The server's words
  become one short line (`friendly`). A Home Screen app on an iPhone keeps its
  own storage, so it opens on Sign in with "Signed up in Safari? Sign in
  once here." (until anyone has signed in inside it, `nosca.here`) and
  Create account under the key. Arrival (`pages/Arrival.jsx`) stands in the same
  shell: the code large on the card (the brand's green, its pinstripes,
  the code in ivory over a rule of the foil, the moments bullet; its size
  follows a narrow phone),
  Copy and Share as the app's quiet keys, and Show me around the one key,
  the Home Screen line above it and Skip under it.
- **The sweep (28 November).** The founder: "there's still a lot of
  problems with it … continue debugging, sweeping … I don't want to have
  any problems after this." What the release's sweep settled:
  - **A group's run ends with it.** New group writes a standing
    arrangement under the group's name, and Remove took the group off the
    coach's groups and left the arrangement running — Recurring lessons
    listed it, Manage counted it, and anything it booked had nobody to
    tell, the members being found through the group. Remove (there only
    with nothing booked ahead) asks the server first for anything the
    group's runs booked past the diary's two hundred days
    (`groupRunsClear`, `seriesBookings`): a lesson out there keeps the
    group and its run, and the sheet stays saying "1 lesson ahead — End
    them first"; with nothing ahead the runs end (`removeRecurring`) —
    End with nothing ahead, taking nothing from anyone — and then the
    group goes. With lessons ahead the line has the run's own End under
    it (`group-edit-end`, the red quiet key): the End sheet — why, which
    lessons, the password — which tells the members as every End does.
    `group-page.cjs` (h1)–(h4).
  - **Booking for a child, the Diary is "Book"**, the child on the grey
    line under it beside the coach whose hours they are ("For Saoirse ·
    with Niamh Byrne"), where "Book for Saoirse" was cut at 320 in the
    compact header. `narrow.cjs` (a), `families-requests.cjs` (f).
  - **One Manage beside a title** (`ManageKey`): the family screen's
    Manage (`family-settings`) is the Diary's quiet key — the lead's pale
    on its ledge, the word in the ink at 15/600, 38 drawn and 44 to a
    finger — where it was still the bare word the Diary's had been.
  - **A starred row's star is its poster's badge** (`data-star-badge`:
    the gold star on a white disc on the poster's top-right corner, cut
    out by a ring of the card it sits on, in the gap before the words):
    its own column took 27 of the words, and at 320 a riding coach's
    "Showjumping" broke inside itself. `sprint-3.cjs` (n3).
  - **Nothing cut on the rows drawn by hand.** The register's list of the
    day's lessons, the Calendar view's lesson blocks and its Recurring
    rows, the log's drills and the drill library cut a long name on one
    line; each takes a second and a third line before an ellipsis
    (`upTo(n)`, the person row's rule). The peek's last lessons and
    Compare's picker read what was worked on as `Facts`, as every lesson
    row does. `narrow.cjs` (b3).
  - **The archive's filters are a group (C1)**: Filter and its five are
    the rows of one white card of Settings' groups (`archive-filter`),
    the five unfolding inside it as Settings' value rows do, the label in
    ink and the value grey; Filter's value, once something is set, in ink
    at 600. A filter on its own — the tips' Worked on, the drill library's
    Area, the bell's Show — is a group of one (`FilterBox`). They were
    rows ruled across the whole page, the one flat stretch on a screen of
    cards.
  - **EditDay's held tiles go two across where a name needs it**: three
    across at 320, "Maximiliano" ended on an ellipsis inside the tile;
    a word wider than its tile says so and the grid gives the tiles room
    (the EditDay bullet). `edit-day.cjs` (t2 320).
  - **The serif keeps its descent inside a clip** (`SERIF_LINE`,
    `serifRoom`): Noto Serif Display stands 1.362 of its size from ascent
    to descent, and a title held to a tighter line inside a line clamp or
    `truncate` lost the tails of its g's and y's — "Diary" in the compact
    header, the feed's five areas, the log's long name, the peek's name.
    The compact title's line is the face's own height; a clamped title
    keeps room under its last line, given back by a margin, so nothing
    under it moves. `feed.cjs` (a), `sprint-3.cjs` (g).
  - **One transport for Mark it up, Compare and Study (C4)**
    (`ClipTransport`): Play the one action, the sport's deep lead on its
    ledge, 44; a frame either way the round pale keys the month's arrows
    are, 36 drawn and 44 to a finger (they were 32px outlined circles
    that answered 32); the scrub's fill the sport's colour, as every
    progress fill is; the speed a word key, the chosen answer once it is
    not full speed; the time in the sub grey. Study's Sound and Loop and
    Mark it up's five tools and Photo are the app's keys, the chosen one
    `SEL` — they were the ink, black among the app's keys. The suites'
    selectors and words are kept (`study-play`, `compare-transport`,
    "Half speed" …). A key's reach is laid from inside its ring, which a
    screen draws 1 or 1.5 by its density: sideways a point inside half the
    gutter so neighbours never overlap, up and down the whole of it, and a
    round key's corners covered — every key 44 to a finger at one, two
    and three pixels a point (`study.cjs` (b3), `review.cjs` (m)).
  - **Suites that lagged the design render read it**: the log's title at
    the serif's 32 (`rating.cjs` (n)), the Diary's folded free hours and a
    booked hour's face (`offer-times.cjs` (q2), (q4), (q9)), Settings'
    groups on the warm ring (`new-group.cjs` (b3)), the warm ink
    (`install.cjs` (f)), Manage as a quiet key (`diary-manage.cjs` (a1),
    (a2)); and `away.cjs` (c), (d) read each day of a span in its own
    month's grid, so the suite holds on any day (from the 28th the span
    crossed into December and it read the 3rd and the 1st of November).
  This supersedes, where they say otherwise: "Held for the founder, not
  done" in the visual audit; "The parent's Diary is titled "Book for
  Saoirse" … cut there until the title is decided" and "One break inside a
  word is left, held for the founder" under "Nothing is cut at 320"; "a
  starred row carries a small filled star as a value"; and, for the End
  under its line, the group page's "offers no removal".
- **Sign-up is a database trigger** (`on_auth_user_created` →
  `handle_new_user()`). The browser sends everything as metadata in one
  `signUp` call and never touches `profiles` during sign-up. Nothing on
  `profiles` may reject an insert — the trigger must never raise by
  accident. It raises once on purpose (5 December, the pilot's door): a
  coach with no good access code is refused with SQLSTATE `NSC01`, which
  the handler re-raises and nothing else uses. Any other new refusal
  belongs in a function the app calls after sign-up, never here.
- **A lesson its player deletes is deleted for the coach too, and a coach asks first (29 November).** The founder:
  "Coaches should have the ability to delete lessons, but they must
  request permission from the player. And if a player deletes a lesson,
  it must delete for the coach." A lesson with one player is deleted for
  both sides by `lesson_delete(p_lesson, p_on)` — the player, or an adult
  for a junior they look after — which sets `lessons.deleted_at` and
  `deleted_by` and keeps the row and its files, so Restore (the same
  function, off) brings it back for both from the player's Recently
  deleted; the app hides a row carrying `deleted_at` from every list
  (`shownLessons`). The coach's Delete this lesson is an ask
  (`lesson_delete_ask`, `delete_asked_at`; `LessonAskDeleteBody`,
  `lesson-ask-delete`, which also withdraws it): the player's page for
  the lesson reads "<Coach> asked to delete this lesson" with **Keep**
  and **Delete** (`lesson-delete-asked`), the coach's "Asked to delete.
  Waiting on the player." (`lesson-delete-waiting`).
  `trg_lessons_delete_notify` tells the player and a junior's adults of
  the ask, tells the coach "Cian Murphy kept a lesson" or "Cian Murphy
  deleted a lesson", and takes the asking notice with the answer; the
  mock says the same. A group lesson keeps what it had (a member hides it
  for themselves, the coach's own delete), and a project without the
  functions (`canDeleteForAll`, probed with no lesson) keeps the old
  behaviour on both sides. A month on such a lesson is gone for good,
  files and all (12 December, `purge_deleted_lessons`).
  This supersedes "the coach's record stays" wherever Recently deleted
  says so. `bin.cjs` (g), (k3), (w), (z), (ca)–(ch); behaviour.sql 8i.
- **An imported chat: its voice notes written down, a day the coach filmed or spoke on one lesson, every clip with its poster (29 November).** The founder:
  "everything that comes in one day, take it as one lesson … the audio
  files will be transcribed into text by the API … a 2-line summary … add
  tips … they must be in a different place to the videos", and of the
  first real import with its media: "often they don't upload on the
  player's view". So:
  - **Posters.** An imported clip had no small JPEG beside it
    (`<path>.jpg`, posters.js) — 93 videos on the live project, none with
    one — so every other phone pulled the whole video to draw a row, a
    thumbnail or a feed card; the importer's own phone hid it. `posterUp()`
    in job.js draws it from the file and uploads it before the file counts
    as up (the batch's folder takes it only while the batch is open), and
    the sweep keeps a `.jpg` beside a file a lesson still names. A lesson
    imported before this has none: remove that import and import again.
  - **Voice notes into words.** `netlify/functions/voice-text.mjs` (GET
    `{ ready }`; POST the audio's bytes, 4 MB at most, the person's bearer,
    `x-nosca-player`, `x-nosca-ext`; the sorter's gate and its answers,
    plus `skip`) hands one of the coach's voice notes to a speech service —
    `GROQ_API_KEY` (whisper-large-v3-turbo) or `OPENAI_API_KEY`
    (gpt-4o-mini-transcribe), Functions only, never `VITE_`. `hearVoices()`
    runs before the days are sorted: the words become that message's own
    (the day's lines, the note, the tip), are kept by the file's hash
    (`VOICE`, with the manifest) so a note is paid for once, and ride on
    the file as `lesson_media.transcript`. Only the coach's notes are sent.
    With no key (`voiceReady` false) nothing is sent and the opening page
    and the consent line say what they always said; with one they say a
    voice note goes to a speech service (`importSafe`, `lib.voiceOn()`).
    The progress line reads "Writing down voice notes · 3 of 12".
    A voice note asks the same gate a sorted day does, so `import_gate` allows
    2,000 a person a day and 10,000 for everyone (600 and 3,000 before), and
    three notes the service cannot read before it has read one stop the
    listening. The function's GET also answers `via`, the service's host.
  - **One day, one lesson.** A day the coach sent a clip or a voice note
    on is a lesson, ticked — with no words of theirs (`startSorting`) or
    whatever the sorter called it (`decide`'s `coachClips`). A photo alone
    is not enough.
  - **The tip is a tip, the note the short summary.** The summary is asked
    for at one or two sentences. The coach's tip line goes with the lesson
    as `tip`, and `import_lessons` writes it to `tips` with `lesson_id`
    (cascade: it goes with the lesson; `trg_tips_notify` says nothing for a
    tip that carries one) and it is out of the note; a practice keeps its
    line. A player reaches Tips from the profile pill's switcher
    (`sheet-tips`, there once they have one).
  - **Voice notes stand apart.** On the lesson's page the stage and its
    strip are what was filmed; voice notes are a list of their own under
    it (`lesson-voices`: three, then "Show all N"), each with its words
    and, for the coach, Remove; the feed leaves them out of a lesson that
    has clips (`feedOnly`). A lesson of voice notes alone is as it was.
  - The Import screen's running block says "Videos take a while to upload.
    The lessons reach the player once every file is in.", and the
    Imported toast ends "videos may take a moment to show".
  `scripts/e2e/voice-text.mjs`; `import.cjs` (x1)–(x6), (w4);
  behaviour.sql 10's import waves and 8i.
- **Seed data must never reach a real account.** With `data` present a
  screen reads real values; seeds are for the harness only. The gate is
  the `LiveCtx` context (`useLive()`, provided by Nosca as `!!account`);
  the seed generators take `live` as a parameter. The tell is a
  component reading a top-level const like `MONTHLY`, `THREADS`,
  `ROSTER` without checking `data` or `useLive()` first. A real account
  either does the real thing through `useNoscaData` or does not show
  the control — nothing may toast and pretend.
- **One brand colour: `BRAND` in `src/lib/brandmark.jsx` (#123C30).**
  Deep bottle green. It is the loading screen, the app icon, the splash
  before a sport, the manifest, and `NEUTRAL.accent`/`mark` on sign-up
  and sign-in. Sport palettes tint the app only inside a sport. It is
  repeated as a literal in `scripts/icons.mjs`, the manifest's
  `background_color` and `public/sw.js`, which run outside the bundle —
  change them together. Contrast: paper on it 11:1, white 12:1. The
  `theme-color` meta in index.html and the manifest's `theme_color` are
  NOT the brand: they are the paper (see below).
- **The blues and the reds calmer, a red quiet key, and the card's gold,
  rationed (24 November, the class study).** The founder, 23 November:
  "still not classy enough … the Lares app is looking absolutely
  stunning … I love the gold elements on the business card … bring that
  into the app slightly … not overdoing it". So:
  - **The cloth of a blue, a violet or a red is capped**
    (`scripts/club-palette.py`, `CLOTH_QUIET`): hue 200° round to 30° at
    lightness 0.78 and a chroma of 0.036 at most, the brick's 0.055 — at
    the family's full cloth chroma they read as baby blue, lilac, pink
    and salmon on a key. The pales and the deep colours did not move.
  - **No two keys of a sport the same colour.** A capped blue meets the
    next blue: rowing's Register (river) and Capture (steel) came to one
    grey-blue 0.005 apart. So rowing's set is river · court · indigo ·
    saddle · plum · claret · bottle (Capture indigo, Add player court, New
    group the bottle as in every other sport), padel's Drills plum, and
    equestrian's Drills aubergine. The script holds the same table
    (`SETS`) and refuses to run if two of a sport's eight plus keys of
    different colours sit closer than `SEPARATE` (0.019 in OKLab); every
    sport is at or above where it was before the cap. Change `CLUB_SETS`
    and `SETS` together. `keys.cjs` (a2) reads the eight faces off the
    plus sheet in all six sports.
  - **A red quiet key is the brick's pale** (`RED_KEY`, `redKey(t)`):
    what cancels, ends or removes where it is not the one confirm —
    `Button`'s `dangerQuiet` (Just decline, the step before a password,
    EditDay's Call off, the arrangement's End, Delete permanently), the
    manager's End, a player's Cancel beside Reschedule, the coach's
    block's Cancel, a request's Decline beside Accept in the Calendar
    view (`cal-decline`), the download sheet's Cancel and Remove, Saved's
    Remove all — is the brick's pale ringed in its ledge on a ledge a step
    toward the brick, the word in the brick (6:1). It was the sport's
    pale with a red word, a mint key saying a red thing. A function key
    that calls off (the plus's Call off, the peek's Call off · Cancel)
    stays the brick's cloth; the one destructive confirm stays `DANGER`
    filled. `keys.cjs` (j), `boxes.cjs` (s2), (s3).
  - **Gold as foil — a metal, made once, in these places (28 November,
    the moments; it was four places of a flat gold).** The
    founder: "have some gold elements throughout, or brass elements that
    reflect what is on the card, so they're actually shiny on the app".
    The card's gold is a foil, and a foil catches the light, so the gold
    drawn as foil is one gradient of the card's own (`FOIL_STOPS` round
    `FOIL` `#C2A24C`, its highlight a pale gold; `FOIL_PAPER_STOPS` a step
    deeper for the ivory, so a mark or a star still reads on it), written
    once and drawn two ways: SVG through `FoilDefs` (`nsc-foil`,
    `nsc-foil-paper`; `foilPaint(onPaper)` is the url a stroke or a fill
    takes), HTML through the classes `.nsc-foil` and `.nsc-foil-paper`
    (`.nsc-foil-line` for a short rule, which shows more of the metal) —
    `FoilStyle` puts both in a tree, the app's root and the front door's
    pages, which stand outside it. Where the browser runs scroll-driven
    animation the class's light travels with the screen's own scroll (the
    screen's scroller is the timeline `--nsc-scroll`: a card's overflow
    would be the nearest scroller for `view()`, and nothing would move),
    once across for a whole screen; outside a screen (the tab bar, the
    header) and under Reduce Motion — the phone's or Settings' `.calm` —
    it rests a third of the way in. The places: the splash's rings, link
    and rule (its own gradient, the next bullet); the day's card's
    pinstripes (`CardFoil`: the stripes are a mask over the foil, 66 by 46
    at the card's slope, 8 apart, in the corner, behind the words, taking
    no tap, `aria-hidden` — at 96 by 64 it ran over Register at 360 and
    375, `narrow.cjs` (c3), (c4)); a filled star (the lesson page's, a starred row's
    badge and the coach profile's picked stars in the paper foil, the
    feed's in the bright); the chosen tab's
    mark (18 by 3, the paper foil on `FOIL`); the header's mark on a root
    screen, the walkthrough's and the front door's bar (the paper foil:
    it reads at 18px on the ivory); the sign-in landing's mark and rule
    (the bright foil on the deep green); and the Arrival code's rule. The
    eyebrow on a deep ground (Now · Next · In 25 min), the lit rows'
    chevrons (`foilOn`: 4.65:1 on squash's sienna, the lowest lead; a
    coach's own colour that would carry it under 4.5 keeps white) and the
    Logged burst's medal rim (main's fine ring of `FOIL`, 5 in) keep the
    flat gold — words are never the metal.
    An outline star (Ask for a rating), a tip and a trophy keep `STAR` and
    the gold's ink; and where a line is 2px or less and reads the same either
    way, the gold stays the flat `FOIL` the visual render and One object
    set — the title's 28 by 2 rule, today's ring on the month, the ticker
    and the home's week, the About card's mark, the empty tab's ring and
    the no-clip ground's stripes. Never a key's face, never words, never a
    fill larger than a line or a small glyph, never a glow. `keys.cjs`
    (c1), (i), (k), (l), `splash.cjs` (j).
  This supersedes, where they say otherwise: the cloth tone "at 0.76"
  for those hues and the claret and brick values in the colour study
  below, and every "white key with the red word" (`dangerQuiet`) in the
  bullets below it.
- **One grammar, said once (28 November, the grammar round).** The
  founder wanted "an absolutely high level of cohesion": a fresh-eyes
  audit found the same thing drawn several ways. What a later session
  keeps, each to be read with the bullets below it:
  - **A list rises in on a screen's first mount only.** `.nsc-list > *`
    plays `rowIn` once; `Screen` marks a screen it has shown before
    (`SCREEN_SEEN`, keyed as `SCREEN_MEMORY` is, dropped where it drops)
    with `data-seen` and `[data-seen] .nsc-list > *` switches the
    animation off, so a Back or a tab's return no longer re-staggers
    rows while the scroll is put back.
  - **One tick box for many-of.** `TickBox` (22, the strong grey ring,
    the sport's colour filled) is the many-of mark everywhere: Setup's
    Drills and Tips, the log's drill picker, the lesson page's drills,
    the Drills tab's `DrillRow`, New group, Import review; `radio` for
    the one answer of many (the horse, the log's Tip); `color` for
    Call off and End, whose lessons are **one white card of
    `PersonRow`s with a brick `TickBox`** (it was a blush box with a red
    ring per lesson, which read as errors). No bare check, no round
    ring, no filled square.
  - **A page section is a `RowHead`; the eyebrow labels a form control.**
    Members (the family and the group page), This week, the Diary's Free
    and Recurring, Chat's Yours · Children and the log's Who sections
    (`WizLabel head`: the filter's name, Groups, Everyone) are `RowHead`s.
  - **An empty pushed screen is `EmptyState`**: the woven mark in a ring
    of gold, one line in the serif, the one next step as the app's
    `Button` (Recurring lessons' "Set up a recurring lesson",
    Competitions' "Add a competition"); the group page's "No sessions
    yet" is the compact form, no button. `EmptyHero` stays the four root
    tabs'; every list a search emptied stays an `EmptyLine`.
  - **One door is the list's last row.** All drills (the Drills tab) and
    All lessons (the player file) are `HomeRow`s inside the list they
    open, as the peek's are; the Reminder card sits on `SPACE.block`.
    New group is the one key at the top of the roster (`roster-newgroup`)
    — the Groups half draws no second row under the groups.
  - **One add key in the top bar's right slot**: `HeaderAdd` is passed as
    `right` on a pushed screen (Recurring lessons, Competitions, the
    drill library and Tips, whose plus turns to a cross while the field
    is open — they said "New" and "Cancel" in words). Chat, a root
    screen whose bar is full, keeps it beside the title, and `PageHead`'s
    action never shrinks, so it never wraps the title. Hours' Save is a
    save, not an add.
  - **Shortcuts previews what it edits**: the layout editor's tiles are
    the plus's own words on their function's cloth (`fillOf`, 60 tall,
    16/600), the brick for Call off.
  - **Names.** The plus's Competition opens **Competitions**, the
    archive is **All lessons**, and the Set a tip · Set drills sheet is
    headed by its title alone (no "For").
  - **EditDay and Hours.** Add a time is a paper key like the tiles
    (`TINT`, `KEY_RING`, the ledge) — never the app's one dashed control
    — and the tiles stand on their ledge; a day's own times in Hours are
    three across. The time column (`TIME_LEAD`) is left-aligned, so a
    column of times starts where it starts (a `Rail` at 74 was
    right-aligned and jagged with the serif's "10:00 am" at 20 in it);
    since the evening's merge it is the system face at 17/600 again, 74
    wide, which holds "10:00 am" whole (the serif at 20 needed 84).
  - **The cadence `Segmented` of three or more options is 13.5 with 2px
    sides under 350.**
  - **Who's filters are one row of compact chips** that scrolls across
    (44 to a finger), not two rows of half-width keys.
  - **Invite a player is left-aligned like every sheet**, its code in the
    serif with tabular figures and the card's gold rule under it.
  - **Two switches never stack.** `ViewToggle` is List · Feed as two
    glyphs (the words kept for a screen reader) — on the count line of
    Import review, and beside the archive's search; Saved keeps its one
    Segmented (Starred · Downloads). **The archive's chrome is one
    line**: the search with Filter as a sliders key in its trailing slot
    (`archive-filter-key`, lit while anything is set) and the toggle
    beside it; the five filters unfold as Settings' group under it.
    `scripts/e2e/` reads the new shapes in `boxes.cjs`, `back.cjs`,
    `sprint-3.cjs`, `narrow.cjs`, `search-goto.cjs`.
  Not done: the Diary List's fortnight of one-row "Free" cards is not
  collapsed into runs — `edit-day.cjs` and `diary.cjs` reach a named
  day's pencil and the walkthrough rings the first free hour, so it
  needs its own round.
- **A row of words carries no icon (23 November).** The founder, of
  Settings: "I don't want you to have the icons in the settings, as it
  makes it look very tacky, and a lot of the icons throughout could
  just be gotten rid of." So a row that is a word is its label on the
  row's own inset, its value in the sub grey, its chevron, and nothing
  stands before the label: every Settings row, Delete account too; the
  doors (All lessons on the home, the player file and the child's
  screen, All drills, the player file's Progress · Notes · Recurring
  lessons · Competitions, the drill library); the profile pill's
  switcher (Your groups, Add a coach, Photos, Family, Progress,
  Settings); the home's Actions (To review, To log, Join requests,
  Messages, Drifting, Competitions); the Calendar view's Away and
  call-off rows; the account rows (Email, Change password, Email
  support, Report a problem, the push row); and the search's Lessons ·
  Tips · Drills hits. `IconSq` and `SETTINGS_GLYPHS` are gone. A red
  row is told by its red word (Call off, Delete account, Leave). A
  person's row keeps the person's face (a message hit in the search
  carries the sender's now) — a face is the person, not an icon — and
  a key keeps its glyph: the plus sheet's eight, the round keys of the
  peek and the player file, the log's Video · Photo · Voice, the
  roster's Add player · New group (whose word takes a second line at
  its space before an ellipsis at 320, `narrow.cjs` (d2)). The lesson
  page's Voice note is its words, the 13px microphone gone. This
  supersedes, where they say otherwise: "A tile leading a row
  (`IconSq`)" and `SETTINGS_GLYPHS` in the colour study below; "A
  Settings row leads with its glyph in white on a coloured tile … the
  home's Actions and All lessons, the player file's foot rows and the
  Calendar view's Away and call-off rows" in the white look; the
  visual audit's "Every row has a glyph of its own" and the
  switcher's "leads every row with its square" and the child's doors
  "with their squares". `ease.cjs` (l) reads
  Settings as the coach, the player, the parent and the junior at 390
  and 320 — label, value, chevron, nothing before the label, nothing
  cut; `boxes.cjs`, `calendar-day.cjs`, `away.cjs`,
  `drill-library.cjs`, `person-row.cjs` and `sync.cjs` read the rows.
- **The club colours, and every key filled with one (22–23 November,
  the colour study).** The founder, five times in two days. Of
  ten bright hues on the tiles and faces: "WOW! That's way too colourful.
  Not cohesive or classy." Of everything in the sport's one green, the
  fix for that: "I do want variation in colors. I don't want all the
  same green … the green is … so like in your face and modern … it's not
  classy, it's not traditional … do a deep color study, and then
  obviously a different one for each sport … the business card, that's
  kind of more of the design I'm going for … different buttons are
  different colors, different functions", with Lares as the reference
  ("it works very, very well with the different colors"). And of the
  deep family that answered it: "those colors are beautiful and all, but
  I also want some more lighter tones throughout so it doesn't feel too
  dark and heavy, especially if somebody's using it with the black
  background." And of the pale glyph tiles that answered that, the same
  afternoon: "the colors must be visually appealing … I do want
  fulfilled buttons throughout. I don't want just tiny circles and tiny
  icons. And the colors don't all need to be saturated dark colors. I
  want light colors too that also match the same color family. And make
  sure that it is classy and professional." So:
  - **One family, `CLUB`.** Twenty traditional colours at the business
    card's own tone: measured in OKLCH the card's olive and Lares's hues
    have a chroma of 0.05 to 0.11 and the old sport colours had 0.10 to
    0.19 — that was the "in your face". The family sits at chroma 0.05
    to 0.10 and lightness 0.32 to 0.48 (enamel, blazer cloth, leather),
    white on every one at 5.5:1 and over; the card's gold is the one
    light one and carries a dark glyph (`onHue`).
  - **A sport takes its lead and a set of its own** (`CLUB_SETS`, on the
    theme as `club`; `mark` and `accent` are the lead): golf fairway
    `#285937`, tennis court `#125856`, rowing river `#264A70`, squash
    sienna `#844925`, padel aubergine `#4D3566`, equestrian claret
    `#6B2935`; the brand's set before a sport. Never a bright or
    saturated colour again.
  - **A function has a hue, and the sport says which colour that is.**
    `HUE` names roles (`h:green` …), never hexes, and `hueOf(t, role)`
    reads the sport's colour for it: green the lesson and the lead (Log,
    Register, Messages), teal people and setting up, blue what is
    captured or sent, orange the warm one (to log, a voice), purple
    practice, wine time (the diary, a reminder), brand the roster and
    the record, gold a tip, a review, a trophy, slate the system's own
    rows, red what removes or calls off (`DANGER` is the family's brick,
    `#9A322A`). The same thing is the same role everywhere
    (`SETTINGS_GLYPHS`, `COACH_ACTIONS[].hue`, `KIND_ROLE` for the bell).
  - **Every colour has its lighter half** (`CLUB_PALE`; `lightsOf(c)` is
    [pale, the pale's ledge, cloth]; `paleOf`, `inkOf`, `inkHue`): the
    PALE at lightness 0.93 and a third of the chroma (sage, duck egg,
    stone blue, heather, straw; the reds capped lower — plaster, never
    baby pink), its ledge at 0.865, and the CLOTH tone at 0.76, which is
    what the colour is on a dark page, where the deep one sinks. A
    colour outside the family (a coach's branding) is mixed toward
    white. `scripts/club-palette.py` makes them and writes the website's
    `palette.css` from the same numbers — change a colour there, run it,
    paste the table it prints.
  - **Every key is filled; the light colour of a hue is its cloth
    tone.** Four fills and no white key (`KEYS_TINTED`, the one switch
    back): **the one action** is the sport's deep lead with white words
    (`Button`, the plus's Log a lesson, a live row's Register, my
    bubble); **a function key** — the plus sheet's eight tiles, the
    round keys of a lesson's peek, a player's file and the log's Video ·
    Photo · Voice — is filled with its function's CLOTH tone, the word
    and the glyph in the hue's own ink, on a ledge of the same hue
    (`fillOf(t, hue)`: `clothOf`, `onCloth`, `clothLip`; `ActTile` with
    an `Icon` and a `hue`, `data-fill`), where it was a white key with a
    small coloured square or a coloured glyph in it; **a quiet key** — an
    option chosen from (an area, a time, a day), a second button beside
    the action (New group, Just decline, Cancel · Reschedule) — is the
    lead's PALE on the pale's ledge (`TINT`, `KEY_RING`, `TINT_LIP`, so
    every `n-key` and quiet `Button` follows); and **a chosen answer** is
    the lead's cloth tone with its ink (`SEL`), a clear step stronger
    than the pale it was chosen from. What calls off is the brick's
    cloth with the red word under it. A tile leading a row (`IconSq`), a
    face with no picture (`faceTone`: seven by the name — the lead,
    navy, saddle, aubergine, petrol, claret, olive) and the bell's
    nameless disc are the cloth tone with its ink too: the full deep
    colour was "dark and heavy" twenty to a page, and the pale at 0.93
    read as nothing ("tiny icons"). Deep stays for the one action, a
    text action that acts, the unread dot, a progress fill, the tab
    bar's tint, the bell's 18px badge and a sport tile once chosen
    (`SportGrid` rests on the sport's pale). The gold takes its cloth
    tone on a key (a straw) so a row of keys shares one lightness; a
    star on white is `STAR` (`#9A7B2B`). On any one screen: one deep
    key, several light ones in different colours of the family, pale
    options, and the greys — a heritage paint chart, never a colouring
    book. The same thing is the same colour everywhere: Register the
    lead, Capture and Photo blue, Tip gold, Drills purple, Add player
    and Profile teal, New group brand, Competition, Move and Voice
    orange, Video wine, Call off and Cancel red.
  - **A dark page takes the cloth tones** (`inkHue`, `IconSq` and
    `faceTone` read `darkPage(t)`: the deep colour as the face, its
    cloth tone as the glyph). The dark appearance itself is still
    switched off — its hard-coded whites are unaudited — so this is the
    palette made ready, not a dark mode shipped.
  This supersedes: the white key of the bullet below (`TINT` white on a
  grey ledge, "every other key is white", the chosen answer "at a tenth
  over white") and of the visual audit's (the download disc, Ask for a
  rating, Someone not in the diary and Cancel · Reschedule are the pale
  key now), the saturated values there (`#207A30`
  and its five), "Colour in its places" there (`HUE` as hexes, the tiles'
  white glyph on a full colour, `faceHue`), the bullet this replaced
  ("One colour a sport, in the small things too", an evening of
  everything in the sport's one colour, `oneHue`), `KIND_HUE`, the 10%
  and 55% mixes of `SEL` and `SportGrid`, and the golf paragraph under
  "The sport tints the app" (`#2F6B3A`). Not changed: the white page and
  the white cards and rows on their grey line, Apple's greys, the keys'
  ledges and their press, the type, the register's own green and red,
  the tab bar, the splash, the feed, a key on a dark ground (the feed's
  View lesson stays white). `keys.cjs`, `boxes.cjs`, `ease.cjs`,
  `calendar-day.cjs`, `families-requests.cjs`, `join-requests.cjs`,
  `new-group.cjs`, `sprint-3.cjs`, `coach-day.cjs` and `diary.cjs` read
  the values.
- **White, one saturated colour a sport, Duolingo's keys, Apple's type
  (21 November, the afternoon).** The stone keys below lasted a morning.
  The founder, the same day: "Take so much more from Duolingo … the
  saturated colors. There's so many color tints throughout this site.
  But what I want is fixed colors, and also a white background is very
  important. White background throughout, but then obviously the menu
  bar and things is tinted in the color of the sport itself"; "The 3D
  buttons, why are they gone again? … It looks like an AI website …
  Take reference from the Apple operating systems"; of Chat, "it looks
  like a page … so much visible text … maybe it's those hairlines …
  maybe it's all the tinted boxes"; then "Simplify everything, get rid
  of any text that doesn't need to be there … some of the things are
  fine with just icons … A bit more color in places … iOS … Duolingo …
  Apple Messages … WhatsApp". So:
  - **White throughout, Apple's greys.** `page` and `surface` are
    `#FFFFFF` in every sport, and so are index.html's body and
    `theme-color`, the manifest's `theme_color`, `LOADER_PAPER` and the
    gate's pages. The greys are Apple's and the same in every sport: ink
    `#1C1C1E`, sub `#5F5F65` (6.3:1), faint `#6E6E73` (5.1:1), trace
    `#AEAEB2`, hair `#EBEBF0`; `wash` is `#F2F2F7`, Apple's grouped grey,
    for a field, a search, a track, a segmented control, a glyph's disc
    and a panel inside a card — never a row, a box or a chosen state, and
    no sport's colour is mixed into a fill (`MIX(…, accent)`, an alpha
    wash) anywhere but `SportGrid` and `SEL`.
  - **One saturated colour a sport,** `mark` and `accent` alike: golf
    `#207A30`, tennis `#01836E`, rowing `#1B74A1`, squash `#C74B17`,
    padel `#6536B6`, equestrian `#8C2941`; white on each reads 4.7:1 and
    over. It is the one action and every primary key (`Button`'s `ink`
    tone draws it too: a black key read heavy), a text action that acts
    (Accept, the Away row's Edit), a chosen state, the unread dot and
    Chat's time, a progress fill, my bubble, the month grid's chosen day,
    and the tab bar's tint, which is exactly as it was.
  - **A box is Duolingo's card.** `.nsc-list > *`, `.nsc-day`, `Card`,
    Settings' `.nsc-group`, the Calendar view's blocks and its Away and
    call-off rows: white, a 1.5px `#E2E2E7` line (`EDGE(t)` — no longer
    the sport's tone), a 2px ledge of the same line under it, 14px
    corners (16 on a day's box and a group); rows inside a box sit on
    that line or the hairline. A row that is one button sinks onto its
    ledge.
  - **Keys are Duolingo's.** The one action is the sport's colour on a
    ledge a third deeper (`LIP`); every other key is white with a
    `#E2E2E7` ring on a `#D9D9DE` ledge (`TINT`, `KEY_RING`, `TINT_LIP`,
    the `n-key` defaults); red is the word and the glyph on the white key
    (`dangerQuiet`), or `DANGER` filled for the one destructive confirm.
    **A chosen key, tile, reason or day is `SEL(t)`** — the sport's
    colour at a tenth over white on the face, its ring and ledge at 55%,
    the word in the sport's colour, a tick in it: Duolingo's chosen
    answer (`pickRow` for a row of a list, `keyPick` for a small key) —
    never the ink. `Button` is 52 tall at 17/600; a disabled one is the
    flat white key with the faint word. A tick box's empty ring is
    `LINE_STRONG` `#8E8E93` (3.3:1), the only control whose ring is all
    that says where it is; a word key is told by its word and its ledge;
    a remove control is iOS's red delete disc with a white minus (Hours'
    Edit, the layout editor) — never an outline alone.
  - **Apple's type.** The system face, `-apple-system` (SF Pro on an
    iPhone); no web font is loaded. `TYPE`: screen 30/700, title 22/700,
    section 20/700, heading 17/600, subhead 15/600, body 16, small 14,
    caption 13, eyebrow 13/600. A row's name is 16/600 (700 on an unread
    thread), the line under it 14; the lesson page's note and the
    coach's reply are 20 regular (`TYPE.section`'s size — at the title's
    22 a paragraph read as a heading), the tip's title `TYPE.title`.
  - **Colour in its places, as iOS lays it out — in Nosca's own
    palette, with Nosca's own twist.** A Settings row leads with its
    glyph in white on a coloured tile (`IconSq`, `SETTINGS_GLYPHS`; the
    Drills tab's Reminder row is Settings' own shape), and so do the plus
    sheet's eight (`COACH_ACTIONS[].hue`, Call off's tile red), the
    home's Actions and All lessons, the player file's foot rows and the
    Calendar view's Away and call-off rows; the player file's round keys,
    the peek's and the log's Video · Photo · Voice carry the glyph in a
    colour of the palette. That evening the founder: "I'm loving this iOS
    style, but just make sure we're not copying it exactly, that's the
    only thing. So it's our own personal twist on it." So the colours are
    never Apple's system blue, pink and purple: `HUE` is the app's own —
    the six sports' colours (golf's green, tennis' teal, rowing's blue,
    squash's orange, padel's purple, equestrian's wine), the brand's
    bottle green, a slate with the green in it (`#5E6B65`), a warm gold
    (`#A66A10`) for a star, a tip or a trophy, and the app's red for a
    warning — deeper and calmer than Apple's, a white glyph on each at
    4.5:1 and over. A tile's corner is softer than Apple's (a third of its
    side), and it stands on a two-point ledge of its own colour made
    deeper (`LIP`) — the 3D the keys and the cards stand on, so the
    smallest coloured thing in the app is a Nosca object. A face with no
    picture is one of the palette's colours fixed by the name, lit a
    little from the top (`faceHue`), white initials. This supersedes
    "Settings rows carry no glyph at all"; a focus area, a level and an
    option still carry none.
  - **Chat is Messages' shape, Nosca's own.** The list is plain
    (`.nsc-plain`): a 54 face, the name 17/600, two lines of the last
    message in the sub grey, the time and the unread dot in the sport's
    colour, a separator inset from the face — no box per thread. A
    thread's bubbles are 20px round with an 8px tail corner, mine the
    sport's colour with white words, theirs the app's grey (`t.wash`)
    with black, at 17, each standing on a two-point ledge of itself made
    deeper — Apple's bubbles stand on nothing; the composer a white pill
    on a `#D1D1D6` line, the send disc the sport's colour once there are
    words, and the field gives way on a narrow phone, never the mic or
    Send.
  - **Less text.** A subtitle the screen already shows goes (the
    roster's count, the Drills tab's "2 to do" — its unticked rows say
    it); a person row's face is 44 (`PERSON_FACE`, Chat's 54); a grey
    line of facts that wraps starts its second line on the fact, its dot
    clipped (`SEP_HANG`), never "· 9:00 am"; a row whose words run long
    (a request's note, a notice's title) keeps the face level with the
    name, as iOS's lists do, where centred it floated half way down.
  This supersedes, where they say otherwise: the stone key and "the
  colours are restrained" below, the wash rows of the visual-ease
  bullet, "The paper is `#FEFEFE`", the edge as the sport's dark tone,
  a chosen key in ink, `Avatar`'s wash disc, the person row's 40 face
  and 14.5 name, and the sizes in the type ladder (12px stays the
  floor). Not changed: the tab bar and the raised plus, the feed, the
  splash, the walkthrough's shape, the mark top-left, the sport tiles
  each in their own colour (`SportGrid`, the one grid that keeps a
  tint). `keys.cjs`, `boxes.cjs`, `lists.cjs`, `ease.cjs`,
  `calendar-day.cjs`, `person-row.cjs` read it.
- **Every surface on the white look (22 November, the visual audit).**
  The founder: "ensure that there are engineers or agents working on
  the visuals and aesthetics - arguably the most lacklustre area!!" and
  "No mistakes are to be allowed." Six lenses audited every screen
  against the bullet above; the verified findings merged in four
  batches (the coach's day; the Diary and its sheets; the shell, the
  primitives, Settings and the front door; the player's and the
  parent's side) and two rounds of the reviewers' follow-ups. What a
  later session keeps:
  - **The large title stands on air.** `PageHead` draws no rule under
    the H1 — the `major` under every H1 was the hairline the founder
    named on 21 November, and `RULE`'s comment says so now — so the
    home's date to Today is 40 (`ease.cjs` (c)); the compact header's
    hairline once the screen has scrolled stays. The lesson page's
    sections stand on air the same way: no page-wide rule between the
    note, the reply, the tip, the drills, Absent, the rating line and
    the actions (`LessonDetail`).
  - **The sheet.** `Sheet` reaches `max(540px, min(100dvh − 140px,
    704px))` — 540 on a 667, 704 on an 844 and over, under the 760 it
    parks at — over a neutral black scrim at 30% with a neutral shadow,
    and its grab handle is the trace grey (on the hairline it read
    1.2:1).
  - **The Logged burst is the white page,** as `Celebration` is
    (`PublishedBurst`): the disc on its own ledge with no glow and no
    shockwave, the app's type, Log next the app's `Button`, Ask for a
    rating the white key with a gold star and Asked the chosen answer;
    three rows, so on a short phone the day's count never runs under
    Log next and the foot clears the home indicator.
  - **The download disc is a key.** On a white row `DownloadDisc` is
    the white key at rest, its ring filling in the sport's colour, the
    accent once on the phone, the red glyph on the white key when it
    failed, and 44 to a finger whatever its drawn size; the download
    sheet's bar, the chosen thumbnail and To review's unread dot are the
    sport's colour.
  - **A chosen answer is `SEL`'s.** `Choice`'s chosen answer is the
    faint face with its word, glyph and tick in the sport's colour at
    17/600 (white on a pale face, the word a new person had just tapped
    vanished); a picked free time in the Diary is `SEL` (it was black
    bold text). Sign-up's Main sport is the `SportGrid`, two across.
    `CodeBoxes`: an empty box is the field on the wash with its soft
    foot, a filled one the chosen answer, a wrong code the field with
    the red line and red characters — a problem is never drawn as a
    chosen answer — and the six narrow to fit at 320, where the first
    and last were cut off. Every sign-up title, Arrival's and
    /install's are `TYPE.screen`.
  - **Settings.** No row carries a glyph since 23 November (the bullet
    "A row of words carries no icon"; on this day every row had a square
    of its own); the unfolding rows
    and the inset `FilterRow` are 56 tall and 16 in with `Row`'s
    chevron; `Row`'s sub is `TYPE.caption` and its dot the sport's
    colour; a red row (the family's Leave) draws no tick box — it read
    as an option left unticked.
  - **One text box, at 16.** `VoiceInput` and `VoiceArea` write at
    16px, the size under which iOS zooms the page, and `VoiceArea`
    carries no hairline ring; the family name, the rename, the coach
    code, a drill's rename, the bio, the password sheet and the lesson
    edit's focus and date are the same box. The password step
    (`ConfirmPassword`) is a field like every other — the wash on the
    soft foot, a red ring only on a refusal — with one way back on
    every sheet of its flow (`TYPE.body` in `t.sub`, 48 tall), and the
    step before it is the white key with the red word (`dangerQuiet`)
    wherever the password's own red key carries the same words.
  - **Keys.** `ActTile`'s word is 15 in a grid of one or two, 13.5
    three across, a round key's 13; a word key's count sits on its
    corner as the ink disc in the page's ring — inside, it ran over
    Call off's "Mon 23 Nov" two across at 320. A player's own lesson
    in the Calendar view ends on keys as the coach's block for it does:
    `day-cancel` (the red word) and `day-reschedule` (ink), white keys
    46 tall, and a group's on one, `day-out` (Going in the accent). A
    free hour's plus is the sport's colour, grey on a junior's
    view-only diary. A text action that acts is the sport's colour —
    Log on Today's finished rows and on To log, the plus sheet's Edit,
    the bell's Mark all read and Clear all; the peek's Log is led by
    its Plus, Today on it is a label, and no rule crosses the sheet
    above its round keys. Present and Absent are ink at 14/600, and
    Someone not in the diary the white key.
  - **Less said twice.** No subtitle repeats the list under it
    (Requests, To log, To review, Drifting); a register of one reads
    its time alone; the coach's profile names the coach once; Set
    drills drops "Your drills" under "Drills for Cian". Today's names
    are 16/600 as every row's are, and the List view's, three lines
    before an ellipsis. Progress's blocks are cards under `RowHead`
    headings, the level then wrapping under the level now at 320, its
    chart's labels on the 12px floor. A lesson with nothing filmed is the grey square with
    no ring; a starred lesson's star is the palette's gold on its page
    and on its row; a drill's tick is the Drills tab's, the sport's
    colour with the name struck in grey.
  - **The player's and the parent's side.** The switcher
    (`FamilySheet`) leads every row with its square — Add a coach
    blue, Photos, Family, Progress green, Settings slate — drops the
    sentence subtitles and the "No coach yet" card, and every row that
    opens a next step carries the chevron, Add a coach too. The coach's
    profile (`CoachProfile`): five stars 44 to a finger, the empty ones
    on `LINE_STRONG` and the picked ones gold, the placeholder the noun
    Review, Submit review the app's `Button`, and Message
    (`coach-message`) the group page's own Message over it — the
    `Button` in its white tone with its glyph (it was hand-drawn at 50
    on the control's corner). The family screen (`FamilyScreen`) keeps
    one accent: Start until a code below has found a family, then Join
    <family> with Start the white key (`FamilyCodeEntry` says so
    through `onFound`); Share until the name is being changed, then
    Share is the white key beside Copy and Save the accent. The child's
    screen (`FamilyKid`): Book a lesson · Message coach at the
    `Button`'s size with its not-yet-live look; Next read whole at 320,
    each fact kept whole and the line breaking only at the dot, which
    hangs clipped off the second line as `PersonRow`'s grey line does
    (it read "Tue 24 Nov · 10:0…"); All lessons and Progress are doors
    (`kid-all-lessons`, `kid-progress`: `HomeRow`s in boxes of their
    own with their squares), never keys. **One tap, one beat:** a
    `Button` buzzes on the tap, so its handler adds no commit pattern —
    Submit review, Start, Join and Ask to join buzzed two or three
    times; a refusal still warns.
  - **The bell.** `NotifCentre`'s unread dot is the sport's 10px dot;
    a badge on a face and a disc with no face carry the kind's glyph in
    white on its colour of `HUE` (`KIND_HUE`, `NOTIF_ICON`), a request's
    answer — `accepted`, `declined` — in the request's blue with its
    person-and-plus, where both fell to the slate and a bell; the push
    prompt's answers reach 44; Chat's preview stays in the sub grey
    when unread.
  Held for the founder that day and done in the sweep of 28 November
  (that bullet): the archive's Filter rows as a group (C1), the transport
  of Mark it up, Compare and Study (C4); the home's Actions filter (A2)
  was settled that day by the art direction round (the next bullet). `boxes.cjs` (i), (r4), (n0)–(n5), (s5b);
  `lists.cjs` (aa), (x2); `families-requests.cjs` (b), (c), (d), (e);
  `join-requests.cjs` (a), (g); `narrow.cjs` (e), (e2); `rating.cjs`
  (h2); `ease.cjs` (c); `signup.cjs`.
- **The next lesson is the one coloured card; the time leads the row
  (22 November, art direction).** Three designers prototyped elevations
  on the white look and the art director kept these and no others; the
  founder's brief stands over them — Duolingo's saturated colour and 3D
  keys on white, Apple's calm, "our own personal twist", never "a
  children's colouring book", and "No mistakes are to be allowed." What
  a later session keeps:
  - **One coloured card a screen at most, and it is the next lesson.**
    The coach's home: the lesson on now, else the next one, is
    `NextCard` in its place in Today's column (`data-next-card`, now ·
    next; `today-next` kept) — the sport's accent filled, white words
    (`OnAccent`: the theme with every grey turned to `onAccent`), 16px
    corners, on the `Button`'s four-point ledge of its own colour made
    deeper (`accentCard`, `LIP`): the eyebrow Now · Next · "In 25 min",
    the time at 28/700, the ringed face (`RingedFace`) and the whole
    name. A tap opens the peek, as the row did, and the whole card sinks
    onto its ledge. On now it carries **Register** (`day-register`) as
    the white key on the colour — beside the name while the whole name
    fits on its line beside it, a line of its own under the name, on
    the right, where it does not (the body's basis is its content's
    width, so the line breaks before the key; on a basis of 0 the name
    was squeezed to its longest word, "Cian Murphy" on two lines beside
    the key at 320). `DayRow` is every other row of the day — a lesson
    to log, one still ahead — and has no live form of its own. The
    player's Diary List: the person's next confirmed lesson not yet
    begun is the lit `agenda-mine` row (`data-lit`, `litKey`) — the
    accent with white words inside the day's box, and a day that is only
    that lesson the card whole on its ledge; a request, a session they
    are out of and every later lesson stay white. The parent's Family:
    with exactly one child who has a confirmed lesson ahead, her row is
    the card (`family-kid`, `data-lit`); with more than one child the
    Next up block says it and every row is white. The last box of a
    list keeps under it only what its four-point ledge needs
    (`accentCard(t, last)`), so the next section sits where it does
    under any other list.
  - **The time leads a row** (`TIME_LEAD`: 17/600 in a 74 column, in
    the ink) — the home's `DayRow`, the coach's booked `agenda-row`, the
    player's `agenda-mine`; a free hour and a blocked one keep the quiet
    figure in the same column, a lesson to log the grey. At 350 and
    under a `DayRow` gives its face to the name (`useNarrow`): with the
    face the name had 69 to 80px at 320, "Súilleabháin" broke inside the
    word and the name ended on an ellipsis beside Log.
  - **`LessonRow`'s focus is a name's 16/600** (it was 400 beside every
    person row's 600).
  - **Log a practice is the Drills tab's one action:** the app's
    `Button` across the page with its glyph (`drills-log-practice`),
    under the list and under the empty tab alike — one action alone is
    the `Button`, never a key drawn by hand, so its face, its ledge and
    its word are every primary key's and its glyph takes the word's
    colour. It was the white key, the one thing on the tab that acts
    drawn like the rows above it.
  - **The log's areas are answers:** 58 tall, the word 17/600 at
    −0.015em (`ActTile big`), and Drills · Tip match them; a chosen area
    keeps `SEL` and carries the tick disc on its top-right corner
    (`tick`: 22px in `SEL`'s word colour, a white 12px tick, the page's
    2px ring, popping in). The tick is the areas' alone: a key with a
    count or a dot keeps that on its corner and never a tick beside it.
    This supersedes "the log's focus tiles 52" and, for these keys,
    "`ActTile`'s word is 15 in a grid of one or two".
  - **A first-run empty ROOT tab is `EmptyHero`** — iOS's
    ContentUnavailableView in Nosca's own form: the screen's glyph (the
    sport's on the coach's home and on Lessons, the tab's own on Drills
    and Chat) in the sport's mark on an 88px disc of the wash, the line
    under it in `TYPE.section`, and the one next step where there is one
    (the coach's Add player, `today-add-player`, the app's `Button`).
    Four tabs only: the coach's home with nobody on the roster, a
    player's Lessons with no lesson, Drills with none set, Chat with
    nothing said (a coach's, and a player's with no thread). This
    supersedes "an empty state is a line" and "one empty line —
    `EmptyLine`" for those four tabs only: every other empty list, and
    any list a search or a filter emptied, stays `EmptyLine`.
  - **The home's Actions filter appears past two kinds and past six
    rows shown** (it read "past two kinds"): four tiles naming Requests
    · Messages · Drifting stood over three rows that named themselves,
    the heaviest thing on the coach's home. Otherwise the rows sit
    straight under the Actions heading.
  Not taken from the same round, so not to be read back into it: the
  28px drill tick, the feed's medallion, the two-size time (`DayTime`)
  and the grouped Drills card. No colour and no key's face was defined
  or changed by this round — those are the colour bullets' to say: the
  card, the lit row and the tick read `t.accent`, `LIP` and `SEL` as
  they find them, and the one key drawn by hand is the card's own white
  Register on the colour.
  `narrow.cjs` (c1)–(c8); `keys.cjs` (c0), (i); `ease.cjs` (a0), (c2),
  (c3), (m)–(m3); `sprint-3.cjs` (l); `diary.cjs` (a2), (a3);
  `families-requests.cjs` (f). A suite clicks a sheet's Next by its
  whole word (`M.click(page, /^Next$/)`): the card on the home under
  the sheet reads "Next" too, and the first button carrying the word
  was the card (`sprint-3.cjs` timed out on it; the same click reads
  the whole word in `coach-day.cjs`, `cancel-reason.cjs`,
  `group-notify.cjs`, `offer-times.cjs` and `diary.cjs` too).
- **What is pressed stands on a lip; a key with a glyph is round
  (18 November).** The founder: the buttons, tiles and boxes "Duolingo
  style … that we have already done with the Lares app … our own
  sophisticated, classy colors … 3D", a press that "looks like you're
  pushing a physical button", and "too much text" in the bar. The first
  pass put a lip under everything — rows, cards, text boxes — tinted every
  key a mint and boxed the raised plus; the founder found it "more
  complex … way too much going on", and asked for the plus "just the way
  it was" and the square buttons "round like the ones in the Lares app".
  So, from Lares (pixelprojex/lares-organiser: `.btn3d`, the practice
  nodes `.sm-node`, the lists' tiles and `.tile`) — and then, the same
  day, consistent: the founder loved the effect and found it "just not
  consistent … loads of boxes that just look the old way … tiny, small
  circle buttons in the middle of a big page, especially on the home
  page", asked that "not everything has to be a circle", and that the
  home not repeat what the plus holds ("Duolingo … but more classy").
  Lares, rendered and studied: every card and row stands on a soft foot,
  its round keys sit four or five across, two to a row is a tile. Then,
  that evening, refined: the founder found it "choppy … not cohesive …
  doesn't look luxurious" while the walkthrough — the same components
  drawn at about 0.64 — was "okay". So the depth is the walkthrough's
  proportions at full size, and the press is the phone's own:
  - **The weights.** A key's lip is 3 (`ActTile`, tiles, round keys,
    `TimeGrid`, `Choice`, the Who faces, `SportGrid`, `.n-key`), the
    `Button` 4 (`LIP_H`), a row's, a box's and a text box's foot 2.
    Labels 600, never 650. They were 4–5 lips and 3 feet: chunky at a
    phone's size.
  - **One press** (`PRESS_SEL`, the listener under `press3d`): every
    key, row, `n-key` and Tailwind `active:` in the app sinks the same
    way — a finger that moves more than 10px is a scroll and presses
    nothing; one that stays sinks after `PRESS_DELAY` (70ms); a quicker
    tap still shows the press for a beat; letting go eases back in
    150ms with no overshoot (Lares's ease-out). `press3d` hands the key
    its two shapes as `data-rest` · `data-dn` · `data-by`; a round key's
    face carries them. Tailwind's `active` variant is `&[data-down]`
    (tailwind.config.js): iOS raises `:active` at the first touch of a
    scroll, so two hundred `active:opacity` rows flickered under the
    thumb, and every key sank and sprang back with a bounce as a list
    was scrolled — the choppiness. No key is pinned as a layer at rest
    (`willChange` is for what moves: the tab bar, a dragged tile).
  - **A rim is for the prominent few, again.** In a grid of more than
    six (`ClusterCtx`; `TimeGrid` past six times) a quiet key drops its
    outline and stands on the wash on the soft lip of a row — the log's
    areas, the plus's eight, a week's seven days, the Who page's
    Everyone faces (`FaceTile` reads `ClusterCtx` too). The 18 November
    rounds had lost the rule, and a dozen outlined keys read busy, as
    the founder said before the keys were raised. The peek's six are
    calm round keys too (Log above them is the one action; six rings of
    the edge read as a field of green), Call off and Cancel red in the
    glyph and the word.
  - **The small things that read as unfinished.** `Avatar`'s own disc
    is the wash a step deeper (`MIX(wash, mark, 0.12)`) — a wash disc
    on a wash row vanished and left the initials floating; a list's
    last foot is never clipped (`.nsc-list` carries 2px under its last
    row and `Ruled` clips only across, `overflowX: clip`, where
    `overflow-x: hidden` clipped the last foot too); placeholders are
    the app's own grey (`--faint`), not the browser's blue-grey.
  - **What is pressed stands on a lip** — a box-shadow, so no layout
    moves, written by `press3d(colour, h, by, extra)` beside `EDGE`, or
    the `n-key` class with `--key-lip`, and pressed by the one press
    above. Every filled button drawn by hand carries `n-key`
    and `--key-lip: LIP(colour)` (Book a lesson, Share, Save, Leave, the
    walkthrough's Next, Send …), as `Button` does.
  - **Every box stands on a foot** — two points, never pressed unless
    it is one button: a row of `.nsc-list` on `--lip` (`SOFT_LIP`, the
    wash made deeper — its border stays transparent, so the 3:1 outline
    rule is untouched), and a row that is a `<button>` sinks onto it
    under the finger; `.nsc-day` and `Card` on their own edge; the text
    boxes (`SearchField`, `VoiceInput`, `VoiceArea`, `InlineField`, the
    thread's composer) on the soft foot of a row. The header's profile
    pill is a key on the soft lip, as Lares's Brief pill.
  - **A key with a glyph is round three or more across, a tile two to a
    row, and one alone is a key across the page.** Round (`ActTile` with
    an `Icon`, `data-round`): a round face sized to its row through
    `GridColsCtx` (64 three across, 56 four, 46 more; `face` overrides)
    on a three-point lip that sinks whole, one word under it in
    `t.sub` — the player file's four, the peek's six (three to a row at
    every width, 56: they were 40px discs six across), the log's Video ·
    Photo · Voice (`iconOnly`). A tile (`data-tile`, a `TileGrid` of two
    with icons): a rounded rectangle on a three-point lip, the glyph at
    the top and the word under it at the left, Lares's lists — the plus
    sheet's eight (two to a row, the founder's own choice), the Add
    player routes; under 72 tall the glyph and the word share a line
    (the roster's Add player · New group). One action alone is a
    `Button` across the page with its glyph (the group's Message); the
    plus sheet's Log a lesson is the accent across the top, the glyph
    beside the word (`block`). A key that is a word (a focus area,
    Drills, Tip, a time, `Choice`) stays a rounded rectangle on a
    three-point lip; `Button` is 50 on a four-point lip.
  - **The colours are restrained, never a colouring book — and the
    second key is stone (21 November, the morning; superseded that
    afternoon by the white key, the bullet above).** The one action is the accent on
    `LIP(accent)` (a third deeper); Call off is red on `LIP(DANGER)`; a
    chosen key is the ink. Every other key is **stone**, Lares's own
    `.btn3d.secondary`: `TINT(t)` is a filled face of the sport's ink at
    a sixteenth over white, `KEY_RING(t)` a fine ring a step deeper at
    `EDGE_W`, `TINT_LIP(t)` its ledge a fifth of the ink deep; the word
    and the glyph in the ink, never the accent. The founder on 18
    November: "a lot of the buttons on the Nosca app are like white
    buttons with just an outline around it. So if it's a color fill, it
    might look better"; a fill of the sport's colour — a mint on tennis
    — was "a children's colouring book — not classy at all", so the fill
    is the ink's tone, never a colour; and for three days the answer was
    a white key with the sport's green rule round it and a green ledge
    under it, the very thing the founder had asked to have filled. On 21
    November: "Huge visual upgrade required! Continue to work on buttons
    and better more professional more streamlined visual experience!" A
    filled key is told by its face and its ledge, and its word reads
    4.5:1 and over on the face, so the 3:1 outline of "No control on the
    hairline" is for a control with no fill — a tick box, a box, the
    layout editor's minus — whose outline is the only thing that says
    where it is. Red keys (`dangerQuiet`, the peek's Call off · Cancel)
    are stone with the red in the word and the glyph. Every quiet key is
    the one stone, in a grid of two or of twelve: the cluster rule's
    calm wash is for content rows now, never a key (`ClusterCtx` no
    longer changes a key). The hand-drawn keys carry `n-key`, whose
    face is `var(--tint)` and ledge `var(--tint-lip)` unless the key
    says otherwise (`--key-lip` where a chosen face has its own, as the
    register's Present · Absent). **A button not yet live is a flat
    stone** — the face, the ring, the word in `t.faint`, sunk onto where
    its ledge was — never the accent at a third, which read as a faded,
    broken button. `SportGrid` keeps each sport on its own wash and its
    own edge, on a lip of that edge. Containers keep the sport's edge:
    `.nsc-day`, `Card`, the tick boxes.
  - **A section is a heading.** `RowHead` — the screen's subjects,
    Today, Actions, Coming up, Children, In the family, Members — is an
    `h2` in `TYPE.section` (the display face, 17, 600) in the ink, as
    Lares heads "Later" and "Countdowns"; it was the small grey label a
    form field carries, which made every screen read like a settings
    page. `Eyebrow` stays the label for a field and a Settings group.
  - **A door is a row, never a button.** "All lessons" on the player
    file and "All drills" on the Drills tab are `HomeRow`s in a box of
    their own — the word, the count as a value, the chevron — as All
    lessons is on the home and the roster; they were full-width outlined
    keys with an arrow, so a screen read as a form of buttons. The
    Drills tab's Reminder is a row of the list too, as Settings' own
    (`FilterRow inset` in `.nsc-flush`), where it was the one rimmed card
    on a screen of stone and wash. `scripts/e2e/keys.cjs`,
    `boxes.cjs` (n2), (r1), (r2), (s2)–(s10).
  - **Settings sits in groups.** Each group of Settings' rows is one
    soft box on the wash (`.nsc-group`: 12px corners, the soft foot),
    the rows inside on a fine rule a step deeper than the wash
    (`--group-rule`), the last with none — iOS's grouped list and Lares's
    own More sheet; it was twenty slabs down the page, the least
    streamlined screen in the app. A row that unfolds still lays its
    options on the surface inside the group. Only Settings is grouped:
    the bell, Chat, the roster and the day's rows keep a box per item,
    the founder's word. `ease.cjs` (f), (g).
  - **The tab bar is the icon alone** (23px, the word its `aria-label`),
    the highlight a 50 × 38 capsule round it on a faint lip; **the raised
    plus is the big plus on the bar's swell, exactly as it was**, level
    with the icons — never a box.
  This supersedes, where they say otherwise, the tab bar's labels under
  "12px is the floor", the board below, and the flat rows of the
  visual-ease bullet (the wash and the transparent edge stand; the foot
  is new). Not changed: the paper, the sport tints, the splash, the
  feed, the walkthrough's shape. `scripts/e2e/keys.cjs`,
  `scripts/e2e/shortcuts.cjs`.
- **There is no loading page; the sport splash is the front door.**
  `BrandLoader` in `brandmark.jsx` is white and empty: the mark appears
  only after three seconds, as a sign that something is taking too
  long, and the way out after longer still. The splash (`Splash`, the
  mark landing on the sport's colour) plays on every open, for every
  account — it was gated to once every twelve hours for an hour and the
  founder wanted it back immediately. The loader was the brand green
  with a grey ring, then paper with a ring, then paper with the mark;
  the founder wanted it gone, not redesigned.
- **One voice under the splash's mark (11 December).** The founder: "all of
  the different fonts and typography on the splash page … very chunky and
  not very classy or professional".
  - **NOSCA** is the business card's own: 22px at 500, tracked 0.42em
    (`WORD`, `WORD_WEIGHT`, `WORD_TRACK`; `scripts/business-card.py` and the
    website's `.wordmark`). It was 23 at 600, tracked 0.34em.
  - **The two lines under the rule** are the app's serif at 400, in sentence
    case and untracked: "Coaching that carries" (or "Golf · Player") at 17
    (`data-splash="line"`), and Made in Ireland at the foot at 13
    (`data-splash="foot"`). They were bold tracked capitals.
  The motion, the timing and the gold are untouched. `splash.cjs` (e).
- **The splash's rings are larger and bolder, and its animation is
  exactly as it was (23 November).** The founder, of the opening: "I
  love the animation, but I think you might need to enlarge the rings a
  small bit, as they just look a little bit small and timid almost. I
  want something a bit more bold … keep the animation the exact same … a
  bit more sporty, a bit more energetic … keep the classy
  professionalism." So `Splash` moves as it did — every keyframe, every
  delay and duration of `T`, the haptics, the hold (5.4 s before a
  sport, 4 s inside one, 700 ms to lift) and the tap that skips it are
  untouched — and only what it is drawn at changed. `MARK_W` is the
  mark's box across, 192 at the mark's own 40:25 shape (148 by 92
  before), so the rings stand 150px across where they were 113; `WEIGHT`
  is 2 of the mark's 40 units for the rings, the link and its travelling
  dash (1.6 before: 9.6px on the screen for 5.9; the header's mark
  carries 2.75). The ripples are born at about the mark's width and went
  with it (`RIPPLE` 246 for 190). The orbit and the pool are the
  column's, not the mark's: they turn and glow about the middle of the
  whole column, which grew 1.18 times (225 tall to 265), so `ORBIT` is
  272 for 230 and `POOL` 448 under a blur of 142 for 380 under 120 — the
  orbit passes behind the top of the rings and its foot stops over the
  line under the rule; carried at the mark's 1.3 its foot ran through
  the letters of "COACHING THAT CARRIES" and the pool washed a 320
  screen flat. The wordmark grew a touch so the mark does not dwarf it —
  `WORD` 23 at 500 (20 at 400), 40 under the mark (34); `RULE` 64 by 1
  (54), 28 under the word (26) — and the line under the rule and Made in
  Ireland are as they were. Tried beside it at 320, 375 and 430 wide:
  180 at 2.1 was still slight on the big phone, 208 took more than half
  of a 320 screen and began to shout, 192 at 2.2 made the link a slab
  and closed the eye between the rings. Nothing crowds at 320: apart,
  before they join, the rings stand 51px inside each edge, and the word
  at its loosest 0.62em is inside both. Reduce Motion still lands on the
  settled mark. `BrandLoader` and the header's mark are not part of
  this. This supersedes only the splash's old sizes, which lived in the
  code and nowhere in this file. `scripts/e2e/splash.cjs` holds it — the
  eleven keyframes to the character, all sixteen animations' delay,
  length, count and fill for the brand and for a sport, the sizes, the
  orbit's place, the column's order and gutters, the hold, the skip and
  Reduce Motion — and writes the four moments (the rings drawing,
  converged, the wordmark in, settled) for the brand, golf, tennis and
  equestrian at the three widths; it joins the scripts named under
  "Before every push". On the near-black ground of a sport's opening the
  light is the sport's CLOTH tone (`lightsOf(cfg.theme.accent)[2]`):
  once the sports took their traditional colours the deep lead on near-
  black barely showed — the link, the rule, the ripples and the pool
  were all but gone on golf and tennis — and a dark page takes the cloth
  tone by the colour study's own rule.
- **One mark.** `brandmark.jsx` owns the two rings, because the gate in
  App.jsx renders before Nosca.jsx exists. The rings weave — each is
  broken by a gap where the other passes over — so nothing is knocked
  out with a background colour and the mark works on any surface. The
  app icons and the favicon are generated from the same numbers by
  `node scripts/icons.mjs` (heavier stroke than on screen, so the 29px
  settings icon iOS shrinks from the 180 still reads); change the
  geometry, run it, commit what it writes. Nothing may import Nosca
  from that file.
- **A date column is a day, not a moment.** `localDate("2026-09-08")`
  from `useNoscaData`, never `new Date("2026-09-08")` — the latter is
  midnight UTC, the evening before on any phone west of Greenwich.
- **Realtime is every readable table, and the database decides.** The
  hook's one channel listens to notifications, lessons, bookings,
  messages, requests, drills, tips, registers, profiles and preferences
  and debounces one `load()`; who is out of a group lesson
  (`group_absences`) has a channel of its own, opened once the hook's
  probe finds the table — Realtime subscribes a channel's tables in one
  go and refuses the whole channel when one is not published, so a new
  table in the one channel would stop the bell and the messages arriving
  live until the founder re-runs the SQL. RLS applies to realtime as to a select,
  so nothing is filtered client-side. New tables go in the publication
  block of nosca.sql AND the channel's list.
- **Back to the front, the data loads again.** A phone that was put
  away kept no socket — the browser throttles the heartbeat in the
  background and then closes the connection — and a channel that
  rejoins is told nothing of what it missed, so a lesson booked, a
  request made or a group a member was added to while the app was away
  stayed off the screen until the next event or a fresh open; a
  member's Diary never saw the clinic they had been added to, carried
  under Found, not fixed since 24 October. `useNoscaData` loads again
  on every return to the front — `visibilitychange` to visible,
  `pageshow`, `focus` — at most once in `RETURN_GAP_MS` (20 seconds; a
  flick between apps is not a day away) and never while the phone says
  it is offline — the network coming back (`online`) is a return of its
  own, not held to the gap, and loads whatever the offline return
  skipped; nor is a return held to the gap while the app sits on its
  kept copy. A sheet that was open stays open, as it does through every
  realtime load, and nothing is shown for it — the screen is simply
  right. **A reload that fails keeps the screen.** Once the first load
  has landed the state on the screen is the kept copy: a reload the
  network refuses says Offline and leaves every row as it was (it took
  the snapshot written from that very state, rewinding a notice marked
  read, and with no snapshot it put up the error page over a working
  app), and postgrest-js itself retries a failed read three times over
  seven seconds (1s, 2s, 4s) before the hook hears of it; the hook then
  tries once more `RETRY_MS` on while the phone says it is online (a
  radio waking up fails its first fetch), and after that waits for the
  network's own word or the next return. A reload the database refuses,
  or one that comes back without the person's own row, is not a load
  either: the screen stays; the kept copy counts as a loaded screen,
  so a refused reload never wipes it, and a network failure on either
  of the two anchor reads is the network gone, since a radio waking up
  drops some requests and not others. Every load carries a sequence
  number and a load that lands after a newer one began commits nothing
  — not even the end of the loading screen, which is the newer load's
  to end — the return load runs beside the realtime channel's and a
  write's own, and the newest is the truth whatever order the server
  answered in; on the kept copy the three events one return fires are
  one load. It is the
  companion of the build check that already ran on the same events
  (the return-to-front reload under Settings › Version). TanStack
  Query's `refetchOnWindowFocus`, on by default on `visibilitychange`;
  the field's answer to a Supabase socket that drops in the background
  is a load on return, since a rejoin replays nothing.
  `scripts/e2e/refresh.cjs` plays it against the mock, whose realtime
  socket is swallowed: a lesson booked, a member added, a request made,
  a sheet left open, a dead zone and the network's return, focus and
  pageshow, and a reload whose every request fails with the phone
  saying online — the screen kept, Offline said, the retry.
- **pg_net lives in `net`.** `net.http_post`, whatever schema the
  extension was created in. `extensions.net_http_post` existed nowhere,
  the trigger swallowed the error, and every notification was written
  and none sent.
- **A confirmation is a line, not a ceremony.** `done(text, sub)`
  raises the toast with a tick — that is what every everyday action
  answers with. The full-screen `Celebration` is for the few moments
  that earn it: called off for weather, joining a coach or a family.
  Logging a lesson keeps its own burst; opening the app keeps the
  splash. Anything a coach does a dozen times in a sitting gets the
  toast.
- **A private lesson's register is one tap (24 November).** A register
  of one person had the coach mark them and then press Submit — two taps
  for one fact, mid-lesson. Present or Absent is the register now
  (`markOne` in `Attendance`): written as it is tapped, Submit's toast
  ("Register taken" · "1 present"), the row left marked, and no tally
  and no Submit under it. A second tap on the other mark is a
  correction, written in place of the first — `takeRegister(label,
  marks, { replace: true })` takes out the coach's other registers of
  that label and day once the new one is written (registers are read by
  the label and the day, and two would merge in whatever order their
  marks came back) — the writes go one after another, so a quick change
  of mind lands in order, and a refused write says why and puts the mark
  back. A group's register keeps Submit: many marks, and the coach says
  when it is done. The register's way back reads **Today**
  (`register-back`): it goes to the sheet's own list, Register · Today —
  it read "All lessons", the archive's name, which it never opened.
  `core-loop.cjs` (d), (d2); `sprint-3.cjs` (b), (j).
- **Notifications are one shape.** The title carries the fact and
  nothing else; the body carries the detail that did not fit, and is
  null when there is none. No instructions, no encouragement, no full
  stops. It is read on a lock screen among twenty others.
- **Nothing is offered in the past.** The calendar context carries
  `nowMins` as well as the date (the harness is pinned to 9am so its
  screens are identical every run). `openTimes` drops today's times
  that have been and gone.
- **The walkthrough belongs to sign-up.** `pages/Arrival.jsx` is the
  only thing that opens it (a `nosca.tour.now` hand-off), and Arrival is
  only reached from sign-up. It used to key off a localStorage flag, so
  signing in on a new phone replayed the whole thing. Settings →
  Walkthrough is the way back to it.
- **Hours: nothing goes by a tap.** `Availability`'s start times are a
  grid of tiles under "Slots and lesson length"; **Edit** (top right of
  the grid) turns each tile's corner into a red minus and only then
  does a tap remove one, **Done** puts it back; **Add a time** is one
  tap on the half hours not yet in the list (`HALF_HOURS`, six in the
  morning to half nine at night) — the app's `TimeGrid` (`avail-add`,
  three across as the Start times above it — four wrapped "10:00 am"
  at 320 — the wash and no rim past six); it was a rail of round pills
  for a long time, against the one tile. A tap on a time deleted it for a
  round, and typing "7:30 pm" into a box was the only way to add one;
  the founder asked for the phone's Edit. The pool starts as
  `DEFAULT_SLOTS` — nine to nine, an hour each, the last lesson
  starting at eight — and a day switched on takes the whole pool. The
  week itself still starts empty: nothing is offered to a player until
  the coach has said when. The diary's per-day sheet (`EditDay`) takes
  the same Edit · Done and changes that date only (below).
- **The Diary's per-day sheet is that date, and the week is a row
  beneath it.** The pencil on a day in the Diary's List view
  (`agenda-edit`) opens `EditDay` headed `Thu 22 Oct`, the day's times
  as tiles, and every change is that date's alone: a weekly time taken
  off is `iso|time` in `availability.blocked` (the shape the Calendar
  view's Block already writes); a time added is `iso|time` in
  `availability.extra`, unless it is a weekly time blocked on that date,
  which adding unblocks — the one way a blocked time comes back.
  `hoursOn()` is the weekday's times plus the date's extras, and every
  reader of the hours goes through it (`openTimes`, `AgendaList`, the
  Calendar view, the sheet), so a player's diary, a parent booking for
  a child and the coach's own all agree; a parent booking for a child
  reads the child's coach's `blocked` and `extra` (`hoursByPlayer`),
  never their own coach's. `coach_availability()` hands over the whole
  jsonb, so there is no SQL and no mock change. Nothing goes by a tap:
  **Edit** (`editday-edit`) puts a red minus on each free tile and
  **Done** takes them off (taking the last free time off ends Edit by
  itself, so Add a time is back); a booked time carries who and no
  minus — Call off is the way out; outside Edit a tile is not a
  button. Who, on a booked or a requested tile, keeps every word whole
  (`TileName`, 24 November): each word a box of its own, so a line only
  breaks at a space; the whole name where it fits in two lines, else
  the first name and the surname's initial (`nameShort`: "Maximiliano Ó
  S.", the particle kept) — measured as laid out, and again when the
  width changes; a group's name is never initialled. At 320 it read
  "Maximilian" over "o Ó…" (`edit-day.cjs` (t), which reads every line
  off the characters' own boxes at 320 and 390). Where even so a word is
  wider than a tile three across — at 320 a tile has 71 inside and
  "Maximiliano" ended on an ellipsis — the tile says so (`onTight`) and
  the day's tiles go two across, where the whole name stands on two
  lines (28 November, `data-cols`); Cian Murphy keeps three across at
  every width. **Add a time**
  (`editday-add`) is the half hours not on the day as the app's
  `TimeGrid`, and is not drawn when there are none.
  The subtitle is "5 times" or nothing; an empty day reads "Nothing
  offered" as a line; an away day reads Away and offers nothing; today's
  times already gone are neither counted nor offered back ("Nothing is
  offered in the past"). **Every Thursday** (`editday-every`, the week's
  count beside it) opens Hours on that weekday (`availability:<dow>`,
  Availability's `startDay`); **Call off** (`editday-calloff`) opens the
  call-off on that day (it closed the sheet and opened nothing, the old
  sheet's bug). The diaries match a dated entry on the month and the
  day, so `datedOf()` keeps one only in the year the calendar puts that
  day in, and `writeDay` writes an entry back under the date it was
  written for and drops days gone by — the first version moved last
  month's entries a year on and offered last year's again. A refused
  save says "Couldn't save the hours". A player's day whose every time
  was taken off is not a day in the ticker; a child whose coach offers
  only dated times is bookable. For a long time the sheet edited every such weekday while
  titled with the date: one tap took 9:00 off every Thursday, and
  emptying it erased Thursdays from every player's diary and hid a
  confirmed lesson from the coach's List. Its Group only / Private only
  lived in component state and were never saved, so they were cut
  rather than stored ("a screen that asks and forgets is worse than one
  that never asked"). Calendly's date-specific hours, Acuity's override
  hours for specific days, PGA Coach's Open Time and Blocked Times
  beside its recurring hours. `scripts/e2e/edit-day.cjs`.
- **The coach's Diary has one door to what runs it (24 November).**
  Recurring lessons sat at the foot of the List, a fortnight of days
  down, and Hours, Away and Call off lived in Settings and on the plus:
  the founder kept finding that a thing existed and could not be found
  from the Diary it runs. **Manage** (`diary-manage`) is one word beside
  the Diary's title — the family screen's Manage in the same place, in
  ink, never a glyph and never the accent — and a coach's alone; a
  player's Diary is as it was. It opens the app's one sheet
  (`DiaryManage`): Hours · Away · Recurring lessons · Call off · Add to
  phone calendar (`manage-row`, `data-manage` naming each), rows of words
  (`DoorRow`: the word, its value in the sub grey, the chevron; the
  value never cut — beside the word while both fit, whole on the line
  under it where they do not), each doing exactly what its Settings row
  or the plus does. The values: the week's days ("5 days"), the next
  span away, the arrangements running ("1 running"), nothing on Call off
  (its word the red), the confirmed lessons ahead ("3 lessons") —
  nothing where there is nothing, never a nought, and Add to phone
  calendar not there with nothing to add, as Settings › Add to phone calendar is not.
  The List's Recurring lessons foot stays. `scripts/e2e/diary-manage.cjs`.
- **The mark sits top-left on every root screen, as tall as the icons
  across from it.** `Screen` puts `Mark` (`HEADER_MARK`: 36 wide at a
  weight of 3, so the rings stand the 18px the search and the bell's
  glyphs do, in the sport's `mark` tone) in the corner a root screen
  leaves empty — where a pushed screen has its Back chevron; the
  walkthrough's own header carries the same one. It is the one piece
  of branding inside the app: no wordmark, no header logo, no band.
  The founder asked for slightly more branding, unobtrusive, then for
  the mark bigger and bolder to the height of the icons: at 20px it
  read as a detail beside them.
- **The hit area is not the glyph.** The header's Saved, Search and
  Alerts draw 25 square and answered a finger 25 square on every screen;
  Back answered 41, the month chevrons 34 and the diary's pencil 26.
  Each carries a transparent `aria-hidden` span that reaches past it and
  paints nothing: `HIT_REACH` makes an `IconBtn` (and the profile pill)
  44 tall and half its row's gap either side (`--hit-gap`: 10 in a
  screen's header, 2 in the feed's pill), so two neighbours meet in the
  middle of the gap and never overlap — 35 wide in a header, 27 in the
  pill; Back, the chevrons and the pencil reach 44 square. 44 wide would
  mean wider gaps, which moves the icons the founder approved, so it is
  not done. A new header control uses `IconBtn` and gets the reach for
  nothing. Apple's 44pt, WCAG 2.5.5 (2.5.8's minimum is 24, which 25
  already met). `scripts/e2e/hit-areas.cjs` reads what a finger lands on
  (`elementFromPoint`) as every role at 375 and 320. The register's
  Present and Absent are drawn 44 tall (they were 38) inside a row that
  was 62 already; the log's Set level keeps its 30px line and reaches 44
  — 5 up into the gap under the name, 9 down into the air over the grid
  — so the line does not move and nothing of the row above is taken
  (`hit-areas.cjs` (h), (i)).
- **Set yourself up.** A coach is offered `CoachSetup` once — three
  screens, hours · drills · tips, grids and rows, a body that scrolls —
  remembered as `preferences.setup_done`, and reachable again from
  Settings (`settings-setup`). Nobody is asked which stats they track,
  in either mode: nothing stores the answer, and a screen that asks and
  forgets is worse than one that never asked. It does not use
  `SignupShell`, whose body deliberately does not scroll. **Opened again
  from Settings it opens on what is stored and changes only what was
  changed (24 November).** It opened blank whatever the coach had — no
  day lit over a week of Monday to Saturday, none of their drills or
  tips ticked — and Finish rebuilt every day from the tiles, one set of
  times for the whole week, so a coach's per-day hours were flattened by
  a setup they only meant to look at. Now (`saved`, `setupAgain`): Hours
  lights the days that hold a time, every time any of them holds (the
  Times grid is the pool and those times, so none is ever off the grid)
  and the stored length; Drills ticks the library as it stands
  (`myLibrary`, the starter twelve while nothing is stored); Tips ticks
  the coach's tips (`myTipPrompts`), the starter lines not among them
  after, unticked. Finish hands back what it opened on beside what is
  chosen, and `finishSetup` writes the difference alone:
  `weekAfterSetup` — a day turned off is emptied, a day turned on takes
  the times ticked, a day that stays on keeps its own times less any
  unticked plus any newly ticked (Saturday's 9 and 10 take a 12 ticked,
  and keep no 11 they never had); the length only if it changed; a time
  ticked that was not in the pool joins it; the dated times (`blocked`,
  `extra`) and the days away never touched; the drills and the tips each
  written whole only if their set changed, never emptied. An untouched
  Finish writes nothing, and its line says only "You're set up";
  otherwise the line says what was written ("Hours saved", "Tips saved",
  "Hours, drills and tips saved"). The first offer after sign-up opens
  on nothing, as it always did. `edit-day.cjs` (s1)–(s6),
  `drill-library.cjs` (k7), (k8).
- **One drill library, and every change to it is real.** A live
  coach's drills are `custom_drills` in their preferences — what they
  picked in setup plus what they wrote — held in `library[sport]`. The
  wizard, the Set-drills sheet and the Drills screen all read that one
  list; none of them reads the sport's starter set directly (the wizard
  used to, and offered drills the sheet had never heard of). `myLibrary`
  falls back to the sport's starter set while the list is empty, so a
  coach who skipped setup still has drills to set — a read only, nothing
  is written to their preferences until they change it. The first change
  writes the whole list it was made on (`writeLibrary`: the starter set
  with the drill added, or with the drill binned), so a drill written
  joins the twelve and a drill binned leaves eleven; Settings › Drills
  says Saved or Removed only once the preferences hold it, says a
  refused write and puts the list back, says a name already there
  ("Gate drill is already in your drills") rather than Saved, and the
  last drill carries no bin; the Set-drills sheet waits for the write
  and its toast says "· not added to your drills" when the drill was
  set but the library refused it; the log takes a typed name it already
  has, in any case, as that drill. The stored list is the authority:
  every load replaces the phone's list with it (keeping only the
  sitting's use counts), because a merge kept a drill binned on another
  phone and the next write put it back. For a long time the bin on a
  starter drill said Removed and nothing changed, and the first drill a
  coach wrote shrank the library to that one. The harness, with no
  account, seeds the starter set in. `drill-library.cjs` (c1)–(c15).
- **A coach's tips are a library beside the drills (24 November).**
  The lines a coach says over and over — the Tip sheet's prompts, the
  log's — could be changed only on Setup's third screen, and Settings'
  search for "tip" found Setup alone. **Tips** (`settings-tips`, the row
  straight after Drills, a live coach's; found by "tip", "prompts",
  "say", "advice") opens `TipLibrary` (route `tipLibrary`), read as the
  drills are: `custom_tips[sport]` on the coach's preferences, or the
  sport's four starter lines (`TIP_PROMPTS`) while nothing is stored
  (`myTipPrompts`) — the one list the Tip sheet (its first eight), the
  log (its first four), Setup's Tips and the library all read. Every
  change writes the whole list (`writeTips`), so the first line written
  joins the four and a starter line taken off is gone; **New** and
  **Save** as the drill library's (`tips-new`, `tips-save`, the field's
  placeholder the noun, Tip); a swipe takes a line off, as Away's spans
  and Saved's rows go, and the last line keeps no swipe — an empty list
  is the starter set again; Saved and Removed only once the preferences
  hold it; a refused write said, the line kept in the field; a line
  already there said ("Tempo over speed is already in your tips"). It
  was the stored tips with the starter four always after them, so a
  starter line picked in setup stood twice on the Tip sheet under one
  key, and no line could ever be taken off; a coach who picked lines in
  setup reads those as their list now, as the drills they picked are
  theirs. No SQL: the column was there. `drill-library.cjs` (k1)–(k9).
- **A coach's sport never changes.** `profiles.sport` is what their
  invite code was handed out under. Another sport goes in
  `preferences.extra_sports`, and `activeSport` is which of them they
  are working in; `coachSport` follows it, so the drill library, the
  tips and the groups all move together.
- **A parent's message is the parent's.** In a junior's thread three
  people can write: the coach, and any adult in the family on the
  child's behalf. Every message row carries `senderId` and `fromCoach`;
  a line that is neither mine nor the coach's is labelled with the
  adult's first name and "parent" (or just "Parent" where the coach
  cannot read the name). A parent's Chat lists their own conversation
  and the children's apart, the children's under the coach's name and
  marked "For <child>". A row that names the person reading it says
  their first name, never "You" (the family's Coming up row did; the
  grid under it already marks which face is theirs). Never let a
  parent's line read as the child's — in Chat's list too: a child's row whose last word was an adult's
  leads the preview with the adult's first name ("Orla: can she come
  Friday"), the way a messenger names who spoke last. On the parent's
  own Chat the same: the child's row sits under the coach's name, so
  a last line that was the parent's own reads "Orla: …" (their first
  name, never "You"), another adult's their first name, and the coach's
  line carries no lead — it read as the coach saying the parent's words
  for a long time (`leadFor` in the thread rows).
- **A player's own lessons are rows in the Diary's List view, and a
  requested hour is not offered again.** The day's box for a non-coach
  is the free hours with the person's own lessons in their places
  (`agenda-mine`: the time, the coach's name, "Requested" while it
  waits; a lesson booked outside the week's hours still gets its row,
  and a day that is only their lesson is still a day); a tap lands on
  the Calendar view's Your lesson block, where Cancel and Reschedule
  are — never the coach's peek. A junior's row is a plain line (their
  lesson is booked by a parent). The ticker marks a day with one. It
  drew only the free hours for a long time, so the lesson a player came
  to check was a hole in the day and a requested hour still carried a
  Plus, so the same slot could be asked for twice; the Calendar view
  (`myDay`) had it all along, but List is the default. `AgendaList`
  takes `mine` (the person's requested and confirmed rows — a parent's
  child's under For) matched on the day and the time, never the name,
  and `firstFree` skips them so the walkthrough's ring is still a free
  hour. A coach's List never drops a confirmed lesson: a day with a
  booking is a day whatever its hours, and a booked time outside the
  week's hours is a row (`edit-day.cjs` (e1)). `diary.cjs` (a2), (a3).
- **The Diary's Calendar view, and the sheets it opens, are boxes on
  the sport's edge.** The selected day: every lesson of the person's
  that day is a box of one `.nsc-list` (`day-mine`: the eyebrow, the
  time alone, its length and the coach, the group or who booked it, then
  Cancel · Reschedule as the box's foot — two white keys 46 tall on the
  control's corner, Cancel's word red and Reschedule's ink, as the
  coach's block for the same lesson ends on keys; they were two 13px
  words 44 tall until 22 November), where they sat
  between hairlines and a 20px Cancel ran into the time at 320; the
  coach's lessons (`ScheduleBlock`, `cal-block`) are the same box at 8px
  — they were pale 16px accent cards, a fourth box style on one screen —
  a group marked with the List view's 3px bar, the open block's stats on
  the wash and its buttons on the edge, and a booking's own length read,
  so a clinic is an hour on both sides, its grey line two nowrap facts —
  the time, then the dot riding with the kind — so where it must wrap at
  320 the dot leads the second line and never ends the first (`rsvp.cjs`
  (h2); the test container's fallback typeface changed to Inter
  overnight and the line stopped fitting in one at 320, on main's build
  too); the call-off row (`cal-weather`) is on the edge with the
  calendar and its X; the day's heading is the List view's form — Today,
  Tomorrow, `Sat 24 Oct` — said once (it was the long date with the same
  again in an eyebrow under it). The reasons on Cancel, Call off and End
  (`cancel-why`, `calloff-why`, `end-why`) are boxes of one list with
  the chosen one in ink, as a chosen tile is — they were a 1.2:1
  hairline and a 1.09:1 tint, green on one sheet and red on two, so the
  reason a player is told first was the hardest thing on the sheet to
  see. The free times' box, the List view, the month grid, Hours and
  EditDay are as they were. `scripts/e2e/calendar-day.cjs`.
- **Who a booking is for is chosen before the slot.** The diary carries
  a "For" strip for any adult with a bookable child — themselves (if
  they have a coach) and each child — and the hours shown are that
  person's coach's. A parent with no coach of their own opens on the
  first bookable child. The request sheet and its button name the child.
- **Haptics happen inside the gesture.** iOS honours the switch trick
  only synchronously within the user's tap; a `setTimeout`, even of 0,
  is outside it. `buzz()` fires its first beat at once. Call `haptic*()`
  before any `await`, and never from an effect expecting it to be felt.
- **A screen's subtitle carries a value or it is not there.** `meta` is
  a count, a name, a date — never a sentence restating the title, and
  never a nought ("2 players · 0 groups"). The same goes for a Settings
  row's `sub`, and for the foot of a list: the diary ended on "End of
  your hours", which told a coach what they could already see, and
  carries Recurring lessons there now.
- **Settings is a short first page of categories, and it is searchable
  (28 November).** The founder: "simplify the settings a bit and use more
  common settings jargon … take reference from the Apple iOS settings
  where everything is like filtered … so that you don't just have
  everything thrown at you at once" — and "it's good that there's a lot
  of customizability". So the first page is the person's own card (the
  profile), the search field, one box of categories in a phone's own
  settings words, and Sign out on its own at the foot. Each category is
  a row (`data-category`) that opens a page of its own (route
  `you:<id>`, the same `Settings` with `page`; Back is the first page as
  it was left, `useKept`), its rows in boxes with no heading, as iOS
  splits a page: **Coaching** for a coach (Hours, Away, Add to phone
  calendar · Drills, Tips · Invite code, Register, Ask for a rating,
  Reviews · Lessons you've taken or Lessons as a player · Setup,
  Import) or **Lessons** for a player, a parent and a junior (Your
  coach, Drills, This month, Attendance · Add to phone calendar,
  Import); **General** (Default view, Opens on, Shortcuts for a coach ·
  Sound, Haptics, Reduce motion · Add to Home Screen); **Notifications**,
  which opens the Notifications screen itself (`opens`) with the
  category's other rows — the drills' Reminder — drawn under its own
  beneath a Drills eyebrow;
  **Storage** (Downloads, Lesson logs); **Account & Privacy** (Email,
  Change password · Family for anyone but a coach · Data & permissions ·
  Delete account — the profile's own sign-in rows, the same handlers, so
  a password is where a phone's owner looks for one); **Help & About**
  (About Nosca, Walkthrough, Contact us · Version, Sync · Terms,
  Privacy, Licences). The harness's own rows (Paperwork, Requests,
  Roster & groups, Branding under Coaching; Photo, Personal details,
  Connections under Account & Privacy) are filed the same
  way. A category with nothing in it for this person is not drawn.
  `settingsGroups` builds them ({ id, title, tour, sections, opens };
  `rows` is the sections flat) of rows ({ label, sub, value, onTap,
  right, pick, tour, keys }) — the one list `Settings` renders through
  `SettingRow` and the header's search finds (below); the search field
  under the card filters every row of every page by label, value and
  `keys` (`settingFinds`) and draws the hits under their category's
  name, each the row itself — a tap opens it, flips it or unfolds it
  there. Add a setting by adding a row with keys and a `tour` to the
  category it belongs to, and the header's search finds it too; the
  category's row names every row it holds (`data-holds`), which is how
  a suite reaches one (`M.toSetting`, `M.hasSetting` in
  `scripts/e2e/mock.cjs`). Words a phone's settings use, never the
  app's own: "Review prompt" is **Ask for a rating**, the log's word for
  what it switches. The walkthrough's Add a player rings Invite code on
  Coaching's page (`stack: ["today", "you", "you:coaching"]`). The
  search was cut once and the founder called that a big miss — it
  stays. No text-size control: the type is set once for everyone.
  `ease.cjs` (f)–(l) reads every row page by page; `install.cjs` (f),
  (f2) the filing; `dead-ends.cjs` sweeps each category's page as a door
  of its own.
- **A coach may also be somebody's player.** `request_coach()` allows
  it, so `data.lessons` holds both what they taught and what they took.
  `taught()` is every coach-side list; `mineOnly()` is their own.
- **Only tips. No goals.** Competitions are the goals.
- **Space is a scale, not a number at the call site.** `SPACE.tight`
  between a label and the thing it labels, `SPACE.row` between two
  controls doing the same job, `SPACE.block` between two different
  things on a page, `SPACE.section` where the page changes subject.
  Before this the gaps were written inline — 22 here, mt-3 there — and
  the app read cramped in some places and loose in others, which is
  worse than either. The type scale came down a step for the same
  reason; nothing goes below 12px, which is the floor for a coach
  reading a phone at arm's length on a range. Every screen's H1 is
  `TYPE.screen`, one size, never `hero`.
- **12px is the floor, and the ladder ends on it.** `TYPE.caption` is
  12 (it was 11 on a hundred and fifteen lines, with fifty literals from
  8.5 to 11.5 beside it, against the rule above — the bell's time
  column, Chat's times, the roster's standing line, the diary's
  weekdays, sign-up's field labels, a tile's count, the Who tiles'
  captions, and a face's initials drawn at a third of the disc, 7.9px
  in the header pill). No literal on a live screen sits under 12;
  `Avatar` floors its initials and the header pill's disc is 26 to
  carry two letters at twelve; the bell's count disc is 18, iOS's badge
  height. Two written exceptions, each the phone's own convention and
  not a shortage of space: the tab bar — its labels (`tight ? 8.5 :
  9.5`) and its unread count badge — because the bar is the one surface
  the founder asked kept as it was, and iOS's own tab labels are 10pt;
  and the sign-up wordmark
  (`data-tour="wordmark"`, a logotype drawn, not read). The picture of
  the business card on /install (`install-card`) is a third, outside the
  app: one `role="img"` with its own label, its printed words drawn at
  the card's own size, as a photograph of the card would carry them
  (`install.cjs` (a)).
  `scripts/e2e/type-floor.cjs` walks every screen as every role and
  the sign-up with no session, reads the computed size of every element
  carrying words, and fails on anything under 12 outside those two —
  the floor is kept the way the dead-ends crawl keeps the taps. Apple's
  HIG sets 11pt as its minimum and Caption 1 at 12pt; Material's
  body-small is 12sp; the founder's floor is the stricter, and the app
  now meets its own.
- **One tile. A set you choose FROM is a grid of tiles; a named being
  in a list is a row; a value already chosen is plain grey text.**
  Nothing in between — the wrapping rails of round pills this replaced
  were one control drawn eight ways, and most of them ran off the right
  of the screen. `ActTile` (icon, one word, optional count or dot) in a
  `TileGrid`; a hairline at rest so a grid reads as separate things,
  ink when selected, the accent **once a screen** and only on the one
  action. Five shared pickers cover every case: `TimeGrid`,
  `PersonPicker`, `DrillPicker`, `FocusGrid`, `SportGrid`. Never wrap a
  `TileGrid` in a `Card` — the tile is the surface. **A rim is for the
  prominent few.** `TileGrid` with more than six children (and
  `TimeGrid` with more than six times) provides `ClusterCtx`, and a
  quiet tile inside it drops its edge and takes the wash instead —
  eight rimmed boxes on the plus, a dozen on the log's focus grid, read
  busy and the founder said so. A pair, a single tile
  keep the sport's edge. `R.pill` stays: the
  tab bar, unread badges, avatars, search fields and the toggle knob
  are legitimately pills.
- **A tile's icon is optional, and usually wrong.** Where the word is
  the whole meaning — a focus area, a level, an option — pass no `Icon`
  and the label centres on its own. A table used to map each of the
  fifty focus areas to a glyph: a lightning bolt for the golf swing, a
  brain for the mental side, a heart for squash fitness. Every one had
  to be invented, none meant anything to a coach, and together they
  were the clearest tell that a machine laid the screen out. The icons
  that stay are the plain ones a phone already uses — plus, tick,
  camera, bell, calendar, chevron. No sparkles, no broadcast mast for
  weather, no bookshelf for a lesson. Settings rows carried no glyph
  at all, bar the red bin on Delete account, until 21 November, when
  each took its glyph on iOS's coloured square at the founder's ask for
  iOS; on 23 November the founder called the squares tacky, and every
  row of words is its word again, Delete account's bin too (the bullet
  "A row of words carries no icon").
- **Anything you can type in words, you can say.** Every field a person
  writes words into carries dictation — through `VoiceInput`,
  `VoiceArea` or `InlineField`, or as a `MicBtn` beside the input. The
  exceptions are the machine formats: a password, the six-character
  codes, an email address and a phone number, where speech hands back
  "Q W seven X two M" or "at gmail dot com" and the button would look
  broken. `Field` drops the mic for `type="password" | "email" | "tel"`
  itself, so a form gets this right without thinking about it. `MicBtn`
  renders nothing where the browser has no speech recognition, so it is
  safe to add anywhere — and where it exists but cannot start, every
  failure is said in a line ("Microphone access was declined", "No
  microphone found", "Dictation needs a connection", "Didn't catch
  that", "Couldn't start the microphone"): a mic that went quiet with
  no word was a dead end to the coach holding the phone, and the one
  thing the dead-ends crawl kept finding.
- **A grid fills its rows.** `evenCols(n)` picks the column count so a
  four-tile grid goes two by two rather than three and a widow. Any
  grid whose length varies with the data uses it.
- **Search is the field and the results, nothing else.** No "Try"
  suggestions under an empty search — they were cut at the founder's
  ask — and one microphone that gives way to the clear cross.
- **The search finds where to go, not only what was written (24
  November).** The founder kept finding that a feature was there and
  could not be found ("all the features are still not being offered"),
  so a term opens a **Go to** group above Lessons, Tips, Drills, Players
  and Messages (`search-goto`; each row `search-goto-row`, `data-goto`
  naming it). One registry, `goToRows`: every row this person's Settings
  draws (`settingsGroups`, the very list, so a row Settings leaves out —
  Add to Home Screen once installed, Away for anyone but a coach — is
  left out here too, and a toggle or a pick changes in place as it does
  there); every action on the coach's plus by its one name (Log a lesson
  and `COACH_ACTIONS`, whose `keys` sit beside each) through the plus's
  own `runQuick`, Call off its red word; and the places the home, the
  Diary and the switcher open — To log, To review, Join requests,
  Drifting, Recurring lessons, Progress (whose, picked as the plus's Tip
  is), All lessons, Saved and Starred for a coach; a player's own
  Progress, a parent's each child's named on the row, Book a lesson (the
  Diary) for whoever books, Log a practice where the Drills tab offers
  it, Send a clip where the thread's camera is (a parent's per child),
  Saved and Starred — each only for someone who can open it, so a junior
  is offered nothing a junior cannot do; Your coach is found by
  "review", the profile being where one is left. A row is a row of words
  in Settings' own box, `.nsc-group`, which every kind of the search
  sits in now; the drill and tip libraries carry their count as their
  value, so the plus's Drills and the library read apart. Matching is
  Settings' own (`findsIn`): the term anywhere in the label, the value or
  a key, or every word of it the start of a word in any order ("hom
  scr"), accents folded both ways, one letter the start of a word only;
  the best match first (`goToRank`). The query, the pick unfolded and
  the scroll are kept, so Back from where a row went is the search as it
  was; the field takes the focus only on a fresh open. An empty field
  still shows nothing. `scripts/e2e/search-goto.cjs`.
- **A control for narrowing a list appears when the list needs
  narrowing, and there is only ever one of them.** The roster's search
  above eight people, the drill library's filter above eight drills, the
  alert list's above a screenful, and the lesson archive's search and
  three filter rows above eight lessons. Three filter rows over a
  player's four lessons is a filing cabinet in front of a postcard, and
  a filter row over a sort switch is two things to read before the first
  row. A tab bar to a list that is empty is not a choice either — the
  roster's Groups half appears with the first group.
  The Who page is the one exception, at the founder's ask: its search
  and its filter tiles are always there.
- **The plus is the one list of actions, and the coach owns it; the
  home carries no board (18 November).** The home's board of six — Log,
  Register, Capture, Tip, Drills, Add player — was every one of them on
  the plus a thumb away, and the founder asked for the duplicate gone:
  "don't just have the exact same thing as what's in the plus control
  center". The home is the day (Today, the next day folded, Actions, All
  lessons); a coach with nobody on the roster reads "No players yet"
  over one Add player key (`today-add-player`). `COACH_ACTIONS` is the nine (Log · Register · Capture · Tip ·
  Drills · Add player · New group · Call off · Competition), each with
  one name and one glyph — never "Register" on one surface and
  "Attendance" on the other. Call off took Message's place: a coach
  can open Chat, and calling lessons off is the thing they need in one
  tap. The plus sheet is Log a lesson full width at the top, then
  `QUICK_ORDER` — the eight, two to a row, `ActTile wrap` so a word
  like Competition takes two lines rather than an ellipsis — with Call
  off among them in red (`tone="danger"`, the only red tile in the
  app). Call off sat beside Log in a top row for one round and the
  founder called it messy; it lives in the grid. The eight went four
  to a row for one round and the founder asked for two to a row back
  the same day: the old way looked nicer.
  `QUICK_ORDER` is the default; what a coach keeps rides on
  `preferences.layout` as `{ quick }` (a stored `board` is ignored) and
  is read through `pickLayout`, which drops an id it does not recognise
  rather than drawing a blank tile. The editor is `LayoutEditor`, the
  plus's tiles arranged by moving them, reached from the foot of the
  plus sheet and from Settings › Shortcuts. The last remaining action cannot be
  removed. The save also goes to `localStorage`, so a project whose SQL
  has not been re-run still does what the coach asked.
- **The one behaviour: a coach picks up the phone mid-lesson, does one
  thing in seconds, puts it down.** Every coach screen is judged
  against that. Two surfaces reach the same handlers: the day's own
  rows, where the live lesson is marked and carries its register and a
  finished one carries Log; and the raised plus, which keeps every tile
  of `QUICK_ORDER` under Log a lesson. The home's board was a third,
  until the founder asked for the duplicate gone (above).
  The plus was removed once in favour of "the plus opens the log"
  and the founder wanted every row back the same day. Register and
  capture are also on the lesson itself (the peek sheet), drills and
  tips on the player file.
- **Logging a lesson is two screens: a face, then one page.** Who? is
  faces: the search at the top whatever the roster's size; a row of
  filter tiles under it — All, the age bands somebody on the roster is
  in (U10 to U18, `WIZ_BANDS` and `ageBandOf`; a junior with no date of
  birth is U18 by their own word), Adults, and each group, only what
  has somebody in it (`wiz-who-filter`); then on now and today first,
  then the groups, then **Everyone as the same grid of face tiles**,
  the surname under the first name so two of a name are two tiles —
  never rows: one person in a box over a list of the rest was the
  thing the founder called very strange. A filter narrows the page to
  one grid that names itself; the search narrows further (prefix on
  any word, diacritic-insensitive; Return picks the top match); one
  tap picks and returns. `scripts/e2e/who.cjs`. Everything else is one scroll: the name and the day, the
  level they are already on (`HI 18.4`, `Green ball · U10`) which is
  touched only when it has changed and reads **`Set level`** in ink
  when there is none (the accent is spent on Log it) — and never blocks
  Log it; a grid of
  tiles for what was worked on, one per area in the sport's verified
  taxonomy, carrying the word and no glyph, **a tap per area worked
  on** — Short game and Driving in one lesson are two ink tiles, joined
  with " · " in `focus` (the archive's Worked on filter splits on it),
  and there is no second grid of sub-areas underneath and no follow-up
  button; Video, Photo and Voice as three big boxes that open the
  camera itself; everything captured mid-lesson already attached, a
  swipe to the left taking one off for good; the note on the page, not
  behind a tap; Drills and Tip opening in place as tick rows; and
  **Log it**. The level and the horse are one page deep, inside the
  Wizard's own `view` state — never the app's single `<Sheet>`. A
  riding coach taps the horse from the ones they have been writing
  down. The date reads Today / Yesterday / `Sat 19 Sep`, never a native
  value; the transparent `<input type="date">` sits over that line only
  when no booking anchored the day. From a booking: one tile and Log
  it. `publish()` writes the lesson first and only then sets the drills
  and the tip for every recipient (the wizard's ids win over a saved
  group's members) and raises the burst; a failed write is said, never
  celebrated, and Log it reads "Logging…" while the write runs.
- **Every sport's taxonomy is the real one, verified against the
  governing body — never invented.** `SPORTS[x].stages` is the ladder a
  coach places a player on before anything else (tennis Red · Orange ·
  Green · Yellow then WTN; golf Handicap Index and the Passport levels;
  rowing J13–J18B and Novice → Senior; squash the ball dot; padel a 0–7
  level; equestrian Pony Club tests and riding-school stages), `extras`
  the second axis where one exists (boat, dressage level, fence
  height), `focus` what was worked on, `drills` the practice a coach
  sets, `statCatalog` the measures. Sources and the terms a real coach
  would flag are in the sweep report; do not "improve" a label without
  a source.
- **The stage rides on the lesson as a tag.** `subs` carries the stage
  label (or `HI 18.4` / `WTN 22` / `Level 3.5` for an input stage), any
  extras, the chosen sub-areas, and `on <horse>` for a rider; nothing
  changed in the database. `stageOf()`, `extraOf()`, `mountOf()` and
  `areaSubsOf()` read them back; `lastFor` remembers each player's last
  stage so the log opens on it. A riding lesson without the horse on it
  is the biggest tell to a riding coach.
- **The sport tints the app inside a sport; `NEUTRAL` before one.**
  `const base = inApp ? cfg.theme : NEUTRAL` — paper, ink and the greys
  are shared, the accent and wash are the sport's, and the four semantic
  colours never change. Golf is `#2F6B3A`, a deep grass green (hue 131°,
  saturation 39%) — white on it is 6.4:1 (4.5:1 is the floor for a
  filled button's label). It was a mustard, `#896B27` then `#957019`,
  and the founder called that obnoxious and not sporty; then `#1C6E3A`,
  which sat too close to tennis' court teal `#0F7A69` (hue 170°) and
  the founder asked for the two to be more distinct; then `#3A8032`, a
  brighter fairway green the founder found not grown up enough — green
  is right, quieter and deeper is the professional version. Tennis is
  the reference for how a sport colour should feel — saturated, modern,
  the sport's own; golf is grass, tennis is teal, forty degrees apart.
  It was collapsed to one palette once and the
  founder called the result outrageous within the hour; the tint is the
  approved look. The accent appears once a screen (the one action).
- **A sport tile is its sport's colour.** `SportGrid` (sign-up's sport,
  the profile's Sports you coach and Add another, a player's main
  sport) fills each tile with that sport's colour at an eighth over
  white (its wash until 21 November, when every wash became Apple's
  neutral grey and the tiles went grey for a build), rings and ledges
  it with that colour at 55%, dots it with the mark, and fills it with
  the mark once chosen — the one
  grid where the palette is the subject, so it says what each sport's
  colour is. An add tile carries one plus, the glyph, and the word
  alone; it carried a "+ " in the word as well for a round.
- **A player's diary knows the coach's taken times, never whose.**
  `coach_busy_slots(p_player)` is a security-definer function returning
  date, time and length of the coach's requested and confirmed
  bookings for the next 90 days, excluding the asker's own; the booking
  rows themselves stay unreadable. `useNoscaData` exposes `busySlots`
  (mine) and `busyByPlayer` (per child), and the diary merges them into
  the day with `withBusy()` before drawing free slots.
- **Chat lists conversations, and the plus starts one.** The list is
  every thread with a message, unread first then newest; a coach's
  picker leads with "Everyone", which is the broadcast. Nothing else sits
  above the list — the weather call-off is on the plus and in the
  diary on the day.
- **A coach messages a group into each member's own thread, never a
  thread the families share.** Under Everyone the picker carries a row
  per saved group with somebody on the roster in it (`thread-group`:
  the group's name, "3 players" — the members still on the roster,
  `membersOnRoster()`, by id where the group keeps ids, else the first
  roster row of each name; a group whose members have all left offers
  nothing, and a coach with no groups sees no row), then the people.
  The roster's Groups half and the group's page give the same count
  and list the same people (`countOf`: "1 player", never "1 players",
  nothing for none), and the page's members are roster rows opening
  the file by id. Its sheet is the broadcast's (`BroadcastBody` with
  `group`): "Message Saturday clinic", the first names it goes to
  (`group-message-to`; two of a first name carry the surname's
  initial), Send asleep until there are words, and the answer is
  `done`'s tick — "Sent" · "Saturday clinic · 3 players", the same
  tick Everyone now answers with. New group picks by id, so two
  players with one name are two members. Send is
  `broadcast(text, playerIds)` — the same line into each member's own
  thread, so a junior's adults read it in the child's thread as they
  read every coach line there, and no family reads another's: a group
  thread would put every parent's words and every child's name in
  front of every family, which no safeguarding guidance for juniors
  allows. The group's own page carries **Message**
  (`group-page-message`) at the top among its keys (the next bullet),
  before anything that grows with the data. Before this a
  squad of six was six threads and six identical lines.
  `scripts/e2e/group-message.cjs`.
- **A group's page opens its group's work (24 November).** It carried
  Message alone, so logging the clinic, taking its register and changing
  who is in it were all somewhere else. Now it leads with **Message ·
  Log · Register** (`group-page-keys`) in the app's key forms — three are
  round keys three across, two are tiles two to a row, one alone is a
  key across the page, never a key drawn by hand — Log the accent, the
  others their function's green: Message and Log while somebody of the
  group is on the roster; Log (`group-page-log`) the log with the group
  already picked, as the Who page's group face picks it, so Log it writes
  a group lesson with every member at it; Register (`group-page-register`)
  the register on the group's lesson today (`groupToday`: the one on now,
  else the last begun, else the next), its own roll, and no Register on a
  day without one. Under the keys, **Edit** (`group-page-edit`), a row of
  words, opens `GroupEditBody`: the roster as New group's `PersonPicker`,
  the members ticked by id, Save asleep until something changed, written
  through the one save the group was made with (`saveGroups`,
  preferences.groups) — and **never a name field**: a group's bookings
  carry its name and `group_members()` finds the members by it, so a
  renamed group would cut every lesson it has booked off from its people.
  Remove is there only when nothing is booked ahead (`groupAhead`: not
  begun by the clock, read off the booking's own date — a day key holds
  no year, and last month's session read as next year's); otherwise one
  line says so — "3 lessons ahead — End them first" — and offers no
  removal, the group's run's own End under it (`group-edit-end`, 28
  November; the sweep bullet). Remove group is the red quiet
  key, then a plain confirm (Remove, the one `DANGER` key; Keep it the
  way back; the sessions logged stay in All lessons, and the line says
  so), and it takes the group off the coach's groups, lands on the
  roster and says Removed. `scripts/e2e/group-page.cjs`.
- **A group's lessons reach its members.** A group booking carries a
  name and no player, and for a long time `trg_bookings_notify` returned
  at once for it and `remind_bookings` skipped it: a clinic booked,
  rained off or cancelled told no member and no parent while the
  call-off said "everyone affected is told", and a member's Diary drew
  the clinic's hour as a hole. The members live on the coach's own
  `preferences.groups` (`memberIds`, or for a group saved before ids the
  one roster row of each name — two of a name hear nothing), which only
  the internal `group_members(coach, group)` reads — revoked from every
  client role, because it would hand anybody a coach's players — and
  only players still on the coach's roster: somebody who has left hears
  nothing more. `trg_bookings_group_notify` tells a run once per member
  per insert ("Saturday clinic booked" · "6 lessons · from Sat 24 Oct
  9:00 am"), and `trg_bookings_group_status_notify` tells a change of
  status once per member for each group, status and reason in the
  statement — confirmed, called off for weather, cancelled with the
  reason first; when End or a call-off takes several in one go it is one
  line naming the days, "Course closed · Sat 24 Oct 9:00 am, Sat 7 Nov
  9:00 am" (a call-off can skip a week, and "2 lessons · from" read as
  the next two), past three "6 lessons · Sat 24 Oct – Sat 28 Nov" (row
  by row it was a notice a week to every family) — each member and a
  junior member's adults ("Saoirse's Saturday clinic called off"), never
  the coach; `remind_bookings` says "Saturday clinic tomorrow · 4:00
  pm", a member's check matching only their own Diary line, so an adult
  in a group with her own child still gets her own beside the child's;
  `trg_lesson_attendees_notify` says "Lesson logged" to each person
  marked at a group lesson (the lesson is written before its attendees,
  so its own trigger sees nobody), and a clip added later reaches them
  all. The member's side is `my_group_bookings()` — the group bookings
  the caller, or a junior they look after, is in, and whose (a junior
  gets their own and nobody else's) — read into `forIds` on each group
  booking (never `members`: the register reads a booking's members as
  its roll, and an empty list emptied every register in the diary for a
  round): the Diary's List row under the group's name, the Calendar
  block at the group's own length — every lesson of the day its own
  block, so a clinic never stands in for the person's own lesson that
  day — with the group's name where Cancel and Reschedule are (a member
  cannot call off everyone's clinic; Not going takes them out of that
  one session, below), Settings › Add to phone calendar ("Lesson · Saturday clinic ·
  Niamh Byrne", a parent's "Lesson · Saoirse · …"), and the family's
  Coming up, which lists only the household's — it listed every group
  slot of the child's coach the policy lets a parent read — and names
  the child and the group on a clinic's row ("Saoirse · Saturday
  clinic"; it named the child alone, so a clinic and a private lesson
  read the same; `group-notify.cjs` (i)). A project without the function
  leaves every booking with no members and the app as it was; no notice
  goes out until the founder re-runs `nosca.sql`. Spond's Cancel and
  notify recipients, TeamSnap's Notify your team, Playtomic emailing
  every enrolled player; PGA Coach puts the coach's group event in the
  student's own app. `scripts/e2e/group-notify.cjs`; behaviour.sql 8f.
- **A member says Not going to one group lesson, and the coach reads
  who is coming.** Everyone in a group is going until they say
  otherwise — Spond's default for weekly training — so only a no is
  stored: one row of `group_absences` (booking, player, the coach copied
  on so the policy reads no other table, who set it), written only by
  `set_group_absence(booking, player, out)`: the member for themselves
  or an adult for a junior they look after (a junior's diary is read
  only, so a parent answers — deliberately unlike a private lesson,
  which a junior may cancel), a group lesson confirmed and not started
  by Ireland's clock, the player one of the group's members on the
  roster (`group_members`, still revoked from clients). Read by the
  member, their adults and the coach; no other family reads who is
  out. The member's side is **Not going** under the group's name on
  the Calendar view's block (`day-out`, one white key across the box,
  46 tall, where a private lesson has Cancel · Reschedule; **Going** in
  the accent's word once out), the box's eyebrow reading Not going
  and the button **Going** once out (`data-out`), the List row "Not
  going" under the group's name (`agenda-out`), and `done`'s tick — "Not
  going" · "Saturday clinic · Sun 25 Oct", a parent's leading with the
  child; a child with a lesson ahead is reached in the parent's Diary
  (the For strip, the first child opened) whether or not the coach has
  set hours, because a coach who runs only a clinic offers none
  (`aheadFor`). The coach is told by `trg_group_absences_notify`, by the whole
  name as "Cian Murphy cancelled" is ("Cian Murphy can't make Saturday
  clinic" · "Sat 24 Oct 9:00 am", and "… can make …" back in), landing
  on the Diary on that day; reads "1 not going" under the group's name
  on the List row (`agenda-out-count`) and on a line of its own on the
  Calendar block (`block-out-count`) — beside the name it cut "Saturday
  clinic" to "Satur…" at 320, and on the block's grey line it was a
  third fact broken across two lines — in `t.sub` (the caution colour
  read 2.8:1), and the names on the open
  block (`block-out`) and the lesson's peek (`peek-out`), which reads a
  booking's own length; and a register for that lesson not yet taken
  opens with them marked Absent (`marksFor` in `Attendance`, only those
  on the roll it shows; a register already taken comes back as it was,
  and the roll is the group's members, the next bullet — no `members`
  on a booking row, `outIds` and `outNames`, and only somebody the
  reader can name: a member who said Not going and then left the coach
  keeps a row the coach can read and is counted nowhere).
  A member out is not reminded the evening before, and the session
  leaves their Settings › Add to phone calendar and the family's Coming up. No
  reason, no Maybe, no deadline, no nagging: the field offers them
  (Teamer's reason for admins, TeamSnap's Maybe, Heja's reminders) and
  a one-coach pilot needs the no. The hook probes the table
  (`canRsvp`); until the founder re-runs `nosca.sql` nothing is offered
  and every group lesson reads as before. Spond's Attending · Decline,
  Heja's Going · Not going by a parent for a child, CourtReserve's
  withdraw. `scripts/e2e/rsvp.cjs`; behaviour.sql 8h.
- **A group's register is its members (24 November).** The roll of a
  group booking was the whole roster — "7 to mark" for a clinic of
  three, thirty rows for a clinic of six — because Today handed the
  register every roster name as a group's `members`, and a group opened
  from the Diary's peek took the first six of the roster. The register
  works the roll out itself now (`membersOf` in `Attendance`, from the
  `groups` it is handed): the saved group whose name the booking
  carries, matched as `group_members()` matches it (trimmed, any case,
  the first of the name), and its members still on the roster —
  `membersOnRoster()`, the people a group message reaches — wherever the
  register is opened, Today, the card, the peek. Anybody else who turns
  up is **Someone not in the diary** under the roll
  (`register-roll-walkin`, the white key, as the pick view's): the rest
  of the roster as person rows with a plus, a tap putting them on the
  roll marked present; a register taken comes back with its walk-ins on
  it (anyone on the roster the marks name). A group whose members cannot
  be known — no saved group of that name, or none of its members still
  on the roster — keeps the roster: a roll is never empty (an empty
  `members` list once emptied every register in the diary, above). A
  booking row still carries no `members`; `realToday` no longer writes
  one. The head-count slice is the harness's seeded groups only.
  `rsvp.cjs` (f6)–(f9); `boxes.cjs` (b), (r1) — its clinic names Eoin
  among its three, so the register still reads his whole name.
- **Call off is a reason, the days, the lessons, the password.**
  `CallOff` (the `weather` sheet, opened from the plus, the peek and the
  diary) has nothing to do with weather in its name or its glyph — a
  calendar with an X — because a coach calls off for a bug or a closed
  course as often as for rain. Why first (`CALL_OFF_REASONS`: Weather
  and the coach's cancel reasons), then Which days — every day ahead
  with lessons, from `callOffDays()`, as tiles carrying the count, as
  many as they like, the day they came from already picked — then
  Which lessons, all ticked, untick any that still go ahead, then the
  password. Weather writes the `weather` status; any other reason is a
  `cancelled` booking, because those are the two statuses a booking
  has, and the notification trigger tells the player which — with the
  reason leading the line (`cancel_reason` rides on every row). Never
  a "whole day or one lesson" fork: the ticks are that.
- **Taking away somebody else's lesson ends on the coach's password.**
  The call-off, the peek's Cancel (it was "No show", and the word is
  Cancel everywhere now, the toast "Cancelled") and Move's "Cancel the
  lesson" all finish on `ConfirmPassword` with `data.verifyPassword`,
  which signs the coach in again with their own email: a wrong password
  is refused and nothing is written, and the way back reads
  `closeLabel` ("Keep it", "Back"). Ending a recurring arrangement
  with lessons still ahead ends on it too (below). A player cancelling
  their own lesson is not asked — it is theirs. The home's "Don't log" swipe on
  a finished lesson is the one bare password (the `cancelLesson`
  sheet): there is nothing to tell anyone why. `scripts/e2e/coach-day.cjs`
  walks the peek's, wrong password first.
- **Ending a recurring lesson cancels what it booked, behind the
  password.** End deleted the arrangement and left every lesson it had
  booked in both diaries, and nobody was told; an edit deleted the row
  and inserted a fresh one (a failed insert lost the arrangement) and
  said "Updated" over lessons left on the old day; the Diary's Recurring
  row handed the sheet a name, so it opened a blank "Set up" whose Save
  went nowhere. A run's lessons now carry it: `bookings.recurring_id`
  (`on delete set null`, never cascade — a run's past lessons, registers
  and write-ups outlive it), written by `addBookings(…, recurringId)`
  from the id `addRecurring` hands back. **End** (`recur-end` on the
  manager, `series-end` on the arrangement's sheet) opens `EndSeries`
  in the app's one sheet: Why, the coach's cancel reasons (`end-why`,
  Something else with words, `end-next` asleep until there is a
  reason); Which lessons, every lesson of the run still ahead, asked of
  the server (`seriesBookings` — a run that has ever carried its link,
  a lesson gone or cancelled still does, is exactly its linked lessons,
  even when none is ahead, so a one-off or a request on its weekday and
  hour is never taken with it; a run booked before the column existed
  carries none and is found by the person, the weekday and the time, as every run is until the founder
  re-runs the SQL, the hook's `seriesLinks` probe; never off the diary,
  whose window stops at two hundred days where a monthly run of two
  dozen does not), all ticked,
  untick any that still go ahead (`end-row`); then `ConfirmPassword`
  ("Cancel 9 lessons", "Back"). The ticked lessons are cancelled first
  with the reason (`callOffBookings(ids, 'cancelled', why)`), so
  `trg_bookings_notify` tells the player and a junior's adults once per
  lesson, reason first, as creation said "Lesson booked" once per
  lesson; only then does the arrangement go, and a refused cancel
  leaves it as it was. The toast is "Ended" · "Saoirse Kelly · 9 lessons
  cancelled". With nothing ahead, or every lesson unticked, nothing is
  taken from anyone and End is one tap ("Nothing booked ahead", End it ·
  Keep it). A group's run tells its members once the founder has
  re-run the SQL (below); until it can be known that it will, its
  password line does not say so. **An edit
  changes the arrangement in place** (`updateRecurring`, the id kept),
  moves no lesson — a move tells nobody yet — and says so: "Updated" ·
  "10 booked lessons stay as they are" (`editSeries`, both surfaces). A
  run booked before its lessons carried it is linked first
  (`linkSeries`), so End still finds them on the day they are on; where
  the column is not there yet such a run's day and time do not move,
  and a line says the database needs updating — End could not find its
  lessons afterwards, which is the bug this replaced; the sheet for a running
  arrangement is headed with the name and drops the count and the
  "First three" it would not book. **The Diary's Calendar-view
  Recurring rows** are the boxed list (`cal-series`) and open that
  arrangement by id. Google Calendar's "this and following events",
  TeamSnap's Update All Future, Fresha and TimeTap cancelling a series
  with notice. `scripts/e2e/recurring.cjs`; behaviour.sql 10c.
- **A cancellation carries its reason, and the other side reads it
  first.** The Cancel sheet (`CancelLesson`, the `cancel` sheet) has
  always asked Why and promised "They are told straight away with the
  reason" — and `cancelBooking` wrote the status alone, so the promise
  was false for a year. The reason now rides on the row as
  `bookings.cancel_reason` ("Unwell", "Course closed", or what was
  typed under Something else; nothing when Something else has no
  words), written by `cancelBooking(id, status, why)` and
  `callOffBookings(ids, status, why)`, and `trg_bookings_notify` leads
  every cancelled notice with it: the player's "Lesson cancelled" ·
  "Unwell · Sat 10 Oct 10:00 am" (two facts — the coach's name goes
  when the reason is there; a player has one coach), the adults'
  "Saoirse's lesson cancelled" · the same, the coach's "Cian Murphy
  cancelled" · "Away · …". The peek's Cancel opens the Why sheet
  first (reason → Offer another time → password), as the diary's row
  always did; a player's own Cancel in the Diary (`day-cancel`) opens
  the same sheet with the player's reasons and ends on **Cancel the
  lesson** with no password and no offer — one tap more than the bare
  cancel it replaced, and the coach knows why; Reschedule says
  "Rescheduling" for them. The mock's `onBookingUpdate` says the
  same. Until the founder re-runs the SQL the hook's probe
  (`cancelReasons`) says no, the patch is the status alone and the
  sheet promises only "straight away" — never "with the reason" it
  cannot send. The coach's Offer another time and the decline sheet's
  are that day's open times (`dayOpenTimes`: the diary's own
  `openTimes` over the date's hours, blocked and added times, the
  bookings confirmed and requested, nothing past by the clock as it is
  when the sheet opens — the calendar keeps the minute of the day's
  first render — nothing on an away day, nothing for a request left
  from an earlier month, and only where the lesson fits clear of every
  held one by their lengths; Cancel rebooks at the lesson's own length)
  on the app's `TimeGrid`; they offered the first six of the whole
  pool, so a lesson could be booked into a time gone, the time being
  cancelled or another player's lesson. With nothing open, Cancel goes
  from Why to the password and the decline sheet reads "Nothing open
  that day" over Just decline. The decline and the offer still book a
  confirmed lesson with no yes from the player — the founder's call.
  `scripts/e2e/cancel-reason.cjs`, `scripts/e2e/offer-times.cjs`;
  behaviour.sql 10b.
- **A request answered no was never a lesson, and an offered time is
  one write.** `trg_bookings_notify` reads `old.status`: a request the
  coach declines tells the player "Request declined" · the reason, or
  the day and the coach, and a junior's adults "Saoirse's request
  declined" — never "Lesson cancelled", which it said for a year about a
  lesson they never had; a request the player (or an adult for a junior)
  takes back tells the coach "Cian Murphy withdrew a request" · the
  reason and the day, and takes the coach's "asked for a lesson" notice
  with it in the same transaction, as a join request withdrawn does — it
  read "Cian Murphy cancelled" and left the asking notice opening Today
  with nothing waiting. The decline sheet's Offer another time is one
  write (`offerTime` in the hook: the request's own row moved to the
  offered time and confirmed, at its own length), so the player is told
  once, "Lesson confirmed" · "Mon 2 Nov 11:00 am · asked for 10:00 am" —
  the confirmed branch reads `old.start_time`; a request confirmed at
  its own time carries the coach's name as before — where it was a
  cancel and a fresh insert: two notices for one tap, and a refused
  insert left the player with neither. Booked outright with no yes from
  the player, the founder's call: Square's "declined" and "declined with
  changes", Wix's and Calendly's decline with an optional message, and
  no product in the set waits for a second yes. The one write lands only
  on a request still waiting (`.eq("status", "requested")`,
  `confirmBooking` the same): a request the player took back while the
  coach's sheet was open moves nowhere, the coach reads "Couldn't offer
  that time" and the stale row leaves Today. The ask row carries the
  request's own `duration`, so `dayOpenTimes` fits the offer at the
  request's length, never the coach's default — an hour's request was
  offered a half-hour gap and booked over the next lesson. A request
  caught by a weather call-off reads "Request declined" · "Weather · the
  day" on both sides (the `weather` branch reads `old.status` too). On
  the player's side the sheet for a request still waiting reads Withdraw
  request, ends on **Withdraw the request** and toasts "Withdrawn" —
  never "Cancel the lesson" or "A cancelled lesson is not counted" for a
  lesson they never had. The decline carries no reason yet. The bell
  hides the asking notice a request row on the screen already says
  (`said` in `NotifCentre`: a `request` or `booking` notice with "asked"
  in its title naming somebody waiting) and nothing else — it hid every
  booking notice naming them, so "Cian Murphy cancelled" vanished while
  Cian had another request waiting (`person-row.cjs` (o)). The mock's
  `onBookingUpdate` says the same as the trigger. `offer-times.cjs`
  (d7)–(d13); behaviour.sql 10e.
- **A lesson moves in one write, and the other side is told.** `Move`
  on the coach's peek (`peek-move`) and **Reschedule** on a player's
  block (`day-reschedule`, a parent's on a child's) open one sheet
  (`MoveLessonBody`, `move-sheet`): Which day — the fortnight ahead,
  only the days with an open time, as tiles on the app's one date form
  (`move-day`) — then Which time, that day's open times at the lesson's
  own length (`move-time`, the `TimeGrid`: the coach's own hours and
  bookings through `dayOpenTimes` with the moving row left out, so a
  lesson may move beside itself; a player's through `moveOpenTimes`,
  the coach's hours as they read them, the days away, the coach's other
  bookings as busy times by their lengths), then one button
  (`move-go`). The coach's **Move** keeps the lesson's status and the
  player reads "Lesson moved" · the new time · was the old (two facts;
  a junior's adults "Saoirse's lesson moved"); a player's **Ask to
  move** is a request at the new time — the row moved, the old time
  given up, the coach's earlier asking line for it gone — and the coach
  reads "Cian Murphy asked to move a lesson" · the new time · was the
  old on Today, where Accept · Decline are; a parent's for a child tells
  the child "Move asked for" in their own diary. The grey line under
  the button says both: "Niamh confirms the new time · Tue 10 Nov ·
  9:00 am is given up"; the toasts are "Moved" · the time · "Cian is
  told" and "Asked" · the time · "Niamh confirms". The write is
  `move_booking(p_booking, p_date, p_time)`, security definer — the
  policies let a player change a booking's status and reason and
  nothing else — which refuses a lesson begun by Ireland's clock, a time
  gone, the time it is at, a time the coach holds (requested or
  confirmed), a group's lesson (its members are told of a status change
  only, so a clinic keeps the call-off and its peek's Move keeps the
  cancel path), a junior moving their own and anybody else's lesson;
  `trg_bookings_notify` has a move branch ahead of the status branches
  that leaves the offer (a request moved and confirmed in one write) to
  the confirmed branch. The hook probes the function once (`canMove`:
  asked with no lesson it answers null and raises nothing — a refusal
  was a 400 in the console on every page the crawls opened — and a
  project without it says PGRST202); `moveBooking` goes through it when it is there and says
  `told`, else the coach's own update as before, which tells nobody;
  `askMove` only through it. Until the founder re-runs `nosca.sql` both
  sides keep what they had: the coach's Move is the Cancel sheet — a
  reason, an offered time, the password, two notices to the player,
  "Lesson cancelled" for a lesson still on — and a player's Reschedule
  is a cancel with the reason "Rescheduling" and "Pick a new time",
  which is what every move was until now; `trg_bookings_notify` said
  nothing when a lesson's day or hour changed, and the hook's
  `moveBooking` had no caller. Square's client reschedule under
  approval (pending until the business accepts or declines, both sides
  notified); Calendly and Acuity free the original time the moment a
  client reschedules and tell the host both times. `scripts/e2e/move.cjs`;
  behaviour.sql 10h.
- **A request carries words both ways: the player's note on the ask,
  the coach's reason on the no.** The request sheet (`bookSelf`) carries
  one field under the day and the time — `ask-note`, a `VoiceArea` whose
  placeholder is "Note for Niamh" (the coach's first name; a parent's
  for the child's coach) — and the words ride on the row as
  `bookings.note` (200 characters), written only where the column
  exists: the hook probes it (`bookingNotes`) as it probes
  `cancel_reason`, and a project whose SQL has not been re-run offers no
  field and takes the request as before. The coach reads the note after
  the day and the time on Today's request row and the bell's request row
  (`textMin` 220 with a note, so Accept · Decline take a line of their
  own under the name rather than squeezing the words — beside the pair
  the grey line had a hundred pixels and the time ended on an ellipsis),
  on the decline sheet (`decline-note`), on the asking line in the bell
  ("Cian Murphy asked for a lesson" · "Thu 5 Nov 10:00 am · Bunker play
  before the medal", `trg_bookings_notify`'s insert branch), and on the
  lesson's peek once accepted (`peek-note`, "Asked for · …"). The
  decline sheet is **Decline request**: the player's words, then Why —
  `CANCEL_REASONS.coach` as the boxed list Cancel uses (`decline-why`),
  optional, a tap on the chosen one clearing it, Something else with
  words (`decline-why-note`) — then Offer another time's grid, then Just
  decline, which writes the reason on the row as `cancel_reason` so the
  player reads "Request declined · Double booked · Thu 5 Nov 10:00 am",
  a cancellation's shape; the offer path ignores the reason, and both
  entry points reset it. The cap is at the field: `VoiceArea` takes
  `max` and cuts the typed and the dictated path alike (200 on the note,
  120 on the decline's words, the bio's own pattern), and the hook's
  slice is only a backstop — a note cut there reached the coach short
  while the toast said Asked. The sheet's note is reset when the sheet
  opens (`onBookInto`), so words typed and abandoned by the scrim never
  ride on the next ask. With a note the request rows ask `textMin` 180,
  not more: 54 and 180 fit inside the 242 a box leaves at 320, so the
  face stays beside the name while the pair still drops under it;
  `subLines={0}` lifts the grey line's two-line clamp there, so the
  coach reads the whole note on the row they answer from.
  A player's own cancel may change the status and the reason and
  nothing else, the note included: `booking_unchanged()` has an
  eight-column form that pins `note`, and the cancel policy calls it
  (behaviour.sql 10g); the seven-column form stays for a policy that
  still calls it.
  behaviour.sql's refusal of a note past 200 characters ends on
  `commit`, not `rollback`: an aborted transaction rolls back on commit
  and raises nothing, while a row the check wrongly let in would be kept
  and counted — a `rollback` passed either way. Calendly's invitee
  question ("Please share anything that will help prepare for our
  meeting"), Acuity's intake answers shown on the appointment, Square's
  note at booking; Wix's and Calendly's message on a decline.
  `scripts/e2e/request-note.cjs`; behaviour.sql 10f.
- **A request holds its hour in the coach's Diary (24 November).** The
  coach's Diary drew confirmed lessons alone (`mySeedBooked`), so a
  request was on Today and nowhere in the Diary: its hour read free —
  "6 free · Nothing booked", a plus on it — and the coach could book
  somebody else into the very hour being asked for. The coach's Diary
  reads `coachDiaryBooked` now: the confirmed lessons and every request
  made to them (a request a coach made as somebody's player is not
  theirs to answer and stays out), each in its hour. On the List it is a
  row of the day's box (`agenda-ask`): the time in the ink, the whole
  name, "Requested" and the player's note on the grey line (two lines),
  and **Accept · Decline** as Today's request row carries them — text
  actions, Accept in the sport's colour, Decline in `t.faint` — beside
  the name while the name keeps its 120, a line of their own under it,
  on the right, where it cannot. On the Calendar view it is a box among
  the day's lessons in time order (`AskBlock`, `cal-ask`): the face and
  the whole name, the span and Requested on the grey line, the note in
  the player's words, then **Decline · Accept** as the box's foot
  (`cal-decline`, `cal-accept`), the quiet key, Accept's word in the
  sport's colour — a day can hold several, and a screen holds one deep
  key. Both are Today's own handlers: Accept is `acceptAsk`, Decline
  opens the decline sheet (its Why, its Offer another time, Just
  decline). The hour is held: no plus on it, the free count leaves it
  out ("1 booked · 3 free", never the request as booked), the Free times
  skip it, the month grid and the ticker mark the day, and the per-day
  sheet carries it as a booked time is carried — a tile with who on it,
  and Requested under (`data-requested`), no minus in Edit: the request
  is answered before its hour is taken off. On the Calendar view a day
  with only a request reads no "Nothing booked", and its Call off row
  stays the lessons' (the call-off itself still takes a request with the
  day's lessons); a day with no hours but a request is a day.
  `offer-times.cjs` (q1)–(q9), `diary.cjs` (a4), `edit-day.cjs` (d0b) —
  whose emptied day (d1) is emptied once the request on it has been
  declined from the Diary.
- **All lessons is its own row on the coach's home, never under
  Actions.** The archive is not a chore; `today-archive` sits in a box
  of its own under the Actions list, carrying the count.
- **The coach's home is Today, the next day folded, then Actions.**
  Today's column is today's lessons only. The next day with lessons —
  "Tomorrow", or the day it is — is one row under it carrying the
  count, which opens to its rows on a tap (`today-nextday`); its first
  lesson sat at the foot of Today's column once and the founder read
  the column as every future lesson in one list. **Actions** (it was
  "To do") is there only when something wants the coach: booking
  requests with Accept · Decline, To write up, Join requests, Messages,
  Drifting, Competitions; past two kinds of thing and past six rows
  shown (22 November, art direction; it read "past two kinds") a row of
  tiles (All · each kind) narrows it, and otherwise there is no filter
  to read before the first row.
- **Downloads are inside the app, the way Netflix keeps them, and a
  download is every part of the log.** The founder asked for this in
  those words: the disc used to hand the lesson out as an HTML file
  through the share sheet, which is not a download anyone recognises.
  Now `DownloadDisc` (38px on every `LessonRow`, 40px on every
  `FeedCard`, and the foot of the lesson page in words) has four
  states: the arrow (not on the phone), a ring filling with the
  percentage inside it (coming down), a filled disc with a tick (on
  the phone), the arrow in red (it failed; a tap retries). Since 22
  November it is drawn as a key: on a white row the white key at rest
  (the white face on its grey ledge, never an outline alone), the ring
  filling in the sport's colour, the accent once on the phone, the red
  glyph on the white key when it failed, and 44 to a finger whatever
  its drawn size (the visual audit's bullet). One tap
  saves the lesson whole onto the phone — the record (focus, subs, the
  day, who, the note, the tip and the drills set alongside it, the
  register's mark, the coach's name) and every file as a blob — into
  IndexedDB (`src/lib/offline.js`: `lessons`, `files`, `snapshots`,
  each row carrying its owner, so a shared phone never shows one
  account the other's). `src/lib/useDownloads.js` is the hook: per-file
  progress from the stream, a failure said with its reason and kept in
  the list with Retry (files that landed stay), the same tap on a
  downloaded lesson opening its sheet — **Open · Update · Share as a
  file · Remove** (Update fetches what changed and keeps the old copy
  if it fails; Share as a file is the old HTML export, now with the
  drills and the tip from the record); while it comes down the sheet
  is how far and **Cancel** (an `AbortController` in the hook; a first
  download cancelled leaves nothing behind, an update cancelled keeps
  the old copy); after a failure it is why, **Retry** and **Remove**.
  The ring carries no figures — nothing in the app goes below 12px,
  and a percentage inside a 38px disc was — the arrow fades inside it
  instead, and the tick pops in (`tickIn`, via `usePop`) when the ring
  completes. `DownloadCtx` (provided by Nosca) is how every surface
  reads it; `downloadLesson` is the one tap. Downloads live in
  **Saved** (below) — they were a row under All lessons and above the
  player's list for a day, and the founder could not find them there;
  Settings › Downloads opens the same half. **A downloaded lesson
  plays from the phone, online or not**:
  every reader of a lesson's files goes through `mediaFor` in Nosca,
  which hands back the phone's copy (object urls) where there is one
  and signs from the server where there is not; offline and never
  downloaded, the lesson page says "Not downloaded" rather than a
  skeleton that never ends. A row's grey line carries the whole name:
  two players with one first name are two files. A deleted account
  takes its downloads with it. `scripts/e2e/downloads.cjs` walks all
  of it, offline included; `coach-day.cjs` (e) and `core-loop.cjs`
  (b) share the file through the sheet.
- **Downloaded means instant, and no picture is ever black (28
  November).** The founder: "when you click download, you must ensure
  that it is actually downloaded onto the app. So every time I open it,
  I'm not sitting there for ages waiting for it to load … even when
  they're not downloaded, they should still load faster, at least the
  thumbnail images … it's all just black … especially when [a]
  coach[es] a lot of players." So a clip's or a photo's **poster** is a
  small JPEG — 480 on the long side, quality 0.7, a frame near the start
  that is not black (`makePoster`, `src/lib/posters.js`) — made on the
  phone the moment the file is attached (`uploadOne`) and sent up beside
  it as `<clip path>.jpg`, the same folder, once the clip has landed:
  quietly, retried, never holding the clip back and never counted as a
  file. The storage read policy reads `<clip>.jpg` wherever it reads the
  clip (`nosca.sql`'s media select); until the founder re-runs it only
  the uploader reads them, and everyone else's phone makes its own. A
  page of lessons is signed together: `lessonMedia` batches every lesson
  asked for within a beat into one read of `lesson_media` (`in`) and one
  `createSignedUrls` for the files and the posters beside them — a
  coach's archive was two round trips a lesson. A poster the server lacks
  signs as an error of its own (the item's `poster` is null), and the
  phone makes it from the clip once and, where the person looking is the
  one who uploaded it, sends it up. Every poster is kept on the phone
  after its first view (IndexedDB `posters`, keyed by the clip's path,
  with `lead:<owner>:<lesson>` naming the file a lesson's row shows),
  read the moment the bundle runs, so a second open draws every row on
  its first paint before anything is signed; object URLs are made once a
  sitting; a picture is asked for only as it nears the screen
  (`whenNear`). Until one lands a box is the sport's pale with its glyph
  (`Poster`) and a feed card the poster over `SportGround`
  (`FeedGround`) — never `#0B0F10`, nor the black of the `<video>` every
  row used to load for its first frame. A downloaded lesson: `mediaFor`
  waits for the phone's list (`whenReady`) before it decides, so a lesson
  on the phone is never signed because it was asked for a moment early;
  every list, card and page reads one map, the phone's copies over the
  signed ones (`mediaMap`); a download brings its posters (the server's,
  or made from the saved copy) and its files keep their paths; the lesson
  page opens on what the lists already hold (`useLessonMedia`'s seed) and
  the stage stands at the poster's shape at once; a still holds the
  stage's 200 under its shimmer until it has come down (`StagePhoto`, 10
  December: it stood at nought and then pushed the page down under the
  thumb); `navigator.storage.persist()` is asked at the first download. And the
  app is never held behind a slow first load: once the profile read or
  the first load has taken 1.2 seconds (`FIRST_WAIT_MS`), the copy from
  the last good read opens it (`AuthContext`'s cached row, the data's
  kept snapshot) with no Offline said, as a loaded screen — the load
  carries on behind it and replaces it when it answers, a network
  failure after that is `lostNetwork()` as on any reload, and the
  catch-up waits for a load that reached the server (`loadedAt`) or the
  phone's own offline word, never last time's list. The mock keeps posters apart from a lesson's
  uploads (`db.posterFiles`, `db.posterUploads`), signs a path only once
  it exists, and slows the signing and the database on request
  (`db.slowSign`, `db.slowRest`). `scripts/e2e/posters.cjs`.
- **Saved is one star in the header, on every home, for both sides:
  Starred and Downloads as the two halves of one screen, each with
  List · Feed.** `IconBtn tour="saved"` sits before Search on
  `navRight`, `slimRight` and `juvRight`; it opens on Downloads when
  nothing is starred and something is on the phone, else on Starred.
  The screen is `CoachArchive` (routes `saved`, `saved:starred`,
  `saved:downloads`; the old `starred` and `downloads` names land
  there too) with `head` (the `Segmented` Starred · Downloads,
  `saved-kind`), `plain` (the search and the filters only past eight
  lessons), `metaText` ("3 starred" · "2 downloads · 84 MB"),
  `factsFor` (whose, or the day; the size, how far, or why it failed),
  `onRemove` (each row in a `SwipeRow`, `downloads-row`) and `foot`
  (Remove all past one). The Downloads half's posters and its feed come
  from the phone: `downloadMediaMap` in Nosca is the local copies in
  the shape of `liveMedia`, merged over it. "Nothing starred" and
  "Nothing downloaded" are the empty halves. The founder asked for
  both to be somewhere intuitive and viewable in the feed view; rows
  at the foot of lists were neither.
- **Motion is a glide, never a cut — and every piece of it honours
  Reduce Motion through `.calm`.** A tab arrives with `tabIn` (a short
  rise, `backwards` fill, keyed `root:<tab>` so it plays once per
  change; a pushed screen keeps `pushIn`, a popped one `popIn`); the
  `Segmented` control has one thumb that slides to the chosen option
  (`translateX` on an absolutely placed surface) rather than a surface
  that jumps; a `Poster` fades in when its picture has loaded, and
  after 900ms regardless; a star pops when it fills (`starPop`) and
  the download disc when its ring completes (`tickIn`), both through
  `usePop(on)`, which is true for a beat after `on` turns true and
  never on first paint. None of it changes a layout; the founder asked
  for the app to be easier to glide through, not for it to look
  different.
- **The app opens with no network, on its kept copy — and the network
  comes first whenever there is one.** Three pieces. `public/sw.js`
  keeps this build's shell (the files `/precache.json` lists, written
  by `vite.config.js` at build) and serves it only when a navigation
  fails; online, every navigation goes to Netlify, `/version.json` is
  never cached, and the hashed files under `/assets/` are immutable so
  a cached one is never wrong — which is also why the worker matches its
  copy ignoring `Vary` (`fromShell`): the copy was fetched without the
  Origin a module script's request carries, Vite's preview varies on
  Origin, and with no network the app's script missed its copy and the
  app opened on a white page (`downloads.cjs` (p) failed on main for
  this, 24 November). The app says `nosca:precache` to the
  worker on every open and the worker refreshes its copy when the
  build has changed. This is the whole difference from the app-shell
  caching this file used to refuse: a cached shell served instead of
  the network made a deploy appear to do nothing; a cached shell
  served only when the network is gone is what lets a download open
  on a plane. `useNoscaData` writes the last good load to the offline
  store (`putSnapshot`, after a load where the profile and the lessons
  both came back) and serves it only when a load fails for want of a
  network — the phone saying it is offline, or the client's own
  "Failed to fetch" on both of those queries — with `data.offline`
  true until a load succeeds again (the `online` event triggers one);
  any other failure still shows the error page. `AuthContext` keeps
  the profile row in localStorage the same way. The strip above the
  screen (`offline-strip`, the CAUTION colour, "Offline · 2
  downloads") is the phone's own word or the kept copy, and it goes
  the moment a load succeeds. Nothing is written offline; a write
  says what the client said.
- **A swipe row is the iPhone's.** `SwipeRow`: the first 88px reveal
  Remove and the row rests there; pulling on, the red follows the
  thumb across the row, and past 60% of its width the label jumps to
  the far edge with one firm tick (`haptic(14)`; a lighter one coming
  back under). Letting go past the mark deletes; letting go before it
  does not; nothing goes while the thumb is down, a cancelled pointer
  never deletes, and the click the browser fires after a drag is
  swallowed so a swipe that began on the row's own button never
  presses it. It deleted mid-drag at 140px for one round and the
  founder asked for the stretch and the haptic. Rows are keyed by
  `captureSeq()`, never `Date.now()` (the harness pins the clock, so
  two clips got one id and a swipe took both) and never the index (the
  row that moved up inherited the swiped-away one's state).
- **`TOP_AIR` (12px) sits above every header, on purpose.** The
  `Screen` header row and the feed's header pill start 12px lower than
  they need to, so the top of a screen is never under a phone's status
  bar or a browser's chrome. The founder saw the old cream band there
  as a blur three times; the air is the intentional version of that
  space, and it stays the same on every screen.
- **A booking's notice opens the Diary on its day.** "Lesson confirmed
  · Thu 12 Nov" opened the Diary wherever it had last been — today, or
  the month last looked at — and the lesson it named was a hunt away.
  `openNotification` finds the booking a `calendar` notice carries in
  the diary's rows and hands its day to `CalendarScreen` (`diaryLanding`
  → `landing`): the month and the day chosen, the Calendar view where
  the lesson's own block is (Your lesson, Cancel · Reschedule), the
  day's column brought up under the month (`data-cal-day`), and the
  Diary's kept scroll dropped so Back's memory does not pull it away.
  The coach's "Cian Murphy cancelled" lands on that day, their evening
  "3 lessons tomorrow" (`remind_day`) on tomorrow, and a push opened
  cold the same — the worker carries the id as `oid` and the
  reminder's day as `oday`. The landing carries the year, so an old
  notice never lands on the same day of another year. A booking written
  after the app loaded (the phone asleep when the coach booked) is not
  in the diary yet: the Diary opens, a fresh load is asked for, and it
  lands when the row arrives (`pendingLanding`, fifteen seconds). A
  booking the diary never holds opens the Diary as it was. A junior's
  adults' notices land on the child's lesson, the child's day (the Diary
  For the child) or the child's own screen since 28 November (the bullet
  below); they landed on Family. `notifications.cjs` (e)–(e9).
- **The bell is one card a day; the catch-up is the app's own sheet;
  every notice opens what it is about (28 November).** The founder, of
  the bell: "the notifications place is still very messy and things
  don't all fit on one line", then "a little bit over the top … imagine
  someone has hundreds of notifications, they don't want it this
  format"; of the catch-up: "it doesn't look great, it's not very
  simplified … it doesn't contain the full notification, it's only a
  shortened version. And then when you click on it, it just brings you
  into the main app." So:
  - **One white card a day** (`BellDays`, Settings' own `.nsc-group`):
    Today, Yesterday, then the date (`bellDay`; the year only when it is
    not this one) as the serif section head, and the day's notices as
    compact rows on the card's rule (`BellRow`, `data-bell-row`) — a 40
    face (`BELL_FACE`) with the kind badged on its corner, the title
    whole across the row's full width (bold while unread), and under it
    the detail as `Facts` (each fact whole, broken only at its dot) with
    the time on the clock at the right (`bellClock`: "6:40 pm" under
    Yesterday, never "Yesterday" again) and the unread dot beside it. A
    notice was a pale card of its own on a ledge, its title wrapping
    round a time column on its right. A row swipes to Clear as before
    (`.nsc-group > .nsc-swipe`).
  - **Requests stay on top**, a white card of their own (`BellAsk`,
    `data-bell-ask`): the name; the day and the time of a lesson asked
    for as one fact on one line (`data-ask-when`, nowrap — "Tue 1 Dec"
    sat over "9:00 am" beside Accept · Decline); the player's note,
    whole; Accept · Decline beside the name only where the whole name
    fits on its line beside them (measured, `textWidthOf`; `data-beside`),
    else a line of their own at the foot of the request, on the right,
    44 tall either way. They were a sky card each.
  - **Thirty are drawn** (`BELL_SHOWN`), the newest; **Show earlier**
    (`alerts-earlier`) draws thirty more, kept across a Back, so three
    hundred are never laid out at once. A filter (`FilterBox`) still
    appears only past eight of more than one kind, and starts the thirty
    again.
  - **The catch-up is the app's one sheet** (`CatchUpBody`, the
    `catchUp` sheet): "While you were away" in the serif, the count
    ("3 new"), the bell's own rows on their days' cards with every
    notice whole — the title and the detail wrap, nothing is cut — thirty
    at a time, and **Done** (`catchup-done`, the one key, kept in reach
    at the sheet's foot while the list scrolls), which marks every one
    read as Dismiss did. The scrim and the handle do the same. It rises
    once the splash has gone and nothing else holds the screen, and once
    shown it never comes back in that sitting (`catchUpShown`). It was a
    dark takeover over everything: six rows cut to a line each, "and 4
    more under the bell", a Dismiss pill.
  - **Every notice opens what it is about** (`openNotification`, from the
    catch-up, the bell, and a push opened cold): a lesson, a clip, a
    practice, a rating asked for, a reply on a clip — its page; a join
    request — Requests; a message — its thread; a booking — the Diary on
    its day (above); a coach's "asked for a lesson" or "asked to move" —
    that request in its hour on the Diary (`cal-ask`, Decline · Accept),
    Today once the Diary no longer holds it; an adult's notice about a
    child — the child's lesson, the child's day in the Diary For the
    child (`landOnDay(at, b, kid)`, a group's lesson by `forIds`), or the
    child's own screen (`familyKid:<id>`) for a drill, a tip or an import
    taken away — the triggers carry the child's id on those three now
    (`trg_drills_notify`, `trg_tips_notify`, `trg_lesson_imports_notify`;
    a row written before is found by the first name its title opens
    with); "accepted you" — the coach's profile; "can't take you on" —
    Add your coach (a coachless player's home, the code boxes ready; a
    parent's, Add a coach in the switcher), where the next ask is made; a
    junior's "messaged your family" — Family; an import's — its newest
    lesson, or for the coach the player's file. Only a notice about
    nothing in particular lands on a tab. The face is `notifFaceFor`,
    one lookup for the bell and the catch-up.
  This supersedes, where they say otherwise: the bell's rows in "One
  person row" (the badged face in PersonRow's face slot, the title
  unclamped beside the time, the body clamped at two lines), the bell's
  request row in "A request carries words both ways" (`textMin` 220),
  the bell's requests in the sky card of "A hue a function", the 10px
  dot of the visual audit's "The bell", and "a junior's adults' notices
  still land on Family". `notifications.cjs` (a), (b), (f), (g1)–(g17),
  (h) — a hundred and fifty notices, thirty drawn, Show earlier to the
  end, and the time the bell takes to come up; `person-row.cjs`
  (q1)–(q6) at 375 and 320 for the coach, an adult, a parent and a
  junior; behaviour.sql 4 (the adult's drill notice carries the child).
- **The bell reads itself.** Opening the list shows its days — Today,
  Yesterday, then the date, one card each (the bullet above) — with the
  unread ones in bold beside the sport's dot; tapping one marks it, and
  closing the list marks the rest read. The right-hand button is "Mark
  all read" while anything is unread and "Clear all" after. The
  catch-up's Done is the same mark-all.
- **An alert is a face and a badge.** Whatever happened, happened
  because of a person, and a face is read before any word beside it:
  `notifFaceFor` matches the name the title opens with, and falls back to the
  coach for the kinds only a coach sends a player (`tip`, `lesson`,
  `drill`, `rating`). The kind rides as a small glyph badged on the
  corner of that face, so the line does not have to spell it out; where
  nobody is named the glyph is the disc itself and there is no badge. A
  filter over the list appears only past a screenful, like every other
  narrowing control.
- **The feed is the player's home, and it stays.** A player's Home tab
  (the house icon; there is no separate Lessons tab for a player) opens
  on the feed: a full-bleed clip that runs from the very top of the
  screen to the very bottom — `LessonFeed` sets `BleedCtx` while it is
  mounted, the shell drops the safe-area spacer and lays the tab bar
  over the content instead of above it, and the bar's glass goes
  nearly solid (`TabBar solid`) so its labels read over a clip; the
  glass panel and the fade sit `BAR_H` higher to stay clear of it —
  the List · Feed switch top left (the same `Segmented` as the player
  file, the archive and the list view, at the height of the header
  pill; the feed had its own two-icon pill once and the founder asked
  for one style), the
  header's own controls (profile pill, search, bell) on a light pill
  top right so they are reachable from every screen, a glass panel
  bottom (the focus in display type as a set of areas — split on the
  " · " the log joined them with, each kept whole, the size stepping
  down with the count so five areas read on two balanced lines rather
  than one line cut mid-word; one tag line of the day, the kind and
  the level, never the coach's name — a player has one and a coach
  knows their own, and the founder asked for the box cleaned; the note
  cut to a line with "more", the sound toggle beside the title for a
  video; the sound and the ½× are kept for the sitting in
  `FEED_MEMORY`, because the feed unmounts under every lesson page and
  a state that started over turned the sound off again every time a
  lesson was opened and closed) ending on a full-width **View lesson**
  button with the star beside it, and the strip. Between areas the dot
  rides inside the next area's nowrap span, so a line never ends on it. No
  arrow-in-a-disc and no coach's face: the founder found the arrow
  unclear and the face confusing. List is the second view — a poster
  of the first file, the focus, one grey line — and the lesson page is
  the player (`LessonStage`: one play disc, the clip at its own shape,
  browser controls only once it plays). A parent keeps the Family tab
  as home and Lessons as the feed. A lesson with nothing attached is
  `SportGround` — the sport's mark with its glyph high on the card —
  never a black void (which read as a clip that failed) and never a
  drawn picture the lesson did not take. The feed was deleted once on
  a research finding that no competitor has one; the founder wanted it
  back within the hour — improve it, never remove it.
- **One clip plays, and the picture is the player.** `Evidence` has
  one rule, `live`: the card on screen plays from its start with the
  sound the switch says, and every other card is paused, muted and
  back on its first frame — and the clip that starts hushes every
  other feed video in the document (`hushOthers`). No `autoPlay`
  attribute anywhere in the feed: it started every mounted neighbour
  the moment it loaded, and the sound switch reached all of them, so a
  scroll with the sound on was three clips talking over each other,
  which the founder called the most important thing to get right. A
  voice note stops with its card. A tap on the picture pauses (a
  translucent play disc centred in the picture above the glass panel,
  the way the failure notice sits — centred on the whole card it lay
  over the title — and a tap resumes); **½×** beside the sound
  button halves the speed and stays on from card to card, because a
  swing is watched slow; the **strip** under the panel is one line per
  file — before full, the one on screen filling, after empty — a thumb
  on the playing segment holds the clip and scrubs it with the time on
  a pill, a tap on another segment goes to that file (it replaced a row
  of dots and a separate progress line); **every clip fills the
  screen**, a landscape one too — the feed is looked at, and the lesson
  page is where a clip takes its own shape (landscape clips were
  contained for a round and the founder wanted the full screen back).
  **Leaving the app stops the clip dead**: on `visibilitychange` to
  hidden (and `pagehide`) every feed video is paused, muted and has its
  source let go, so the phone's lock screen and control centre have
  nothing to offer play on — a merely paused clip stayed there as a Now
  Playing card with a play button, which no social feed does; coming
  back, the card on screen picks its clip up again. The gradient floor
  under the panel is `pointer-events: none`, or it eats the taps on the
  lower half of the picture. `scripts/e2e/feed.cjs` walks all of it.
- **Starred, never favourites.** A person's own mark on a lesson — a
  coach's on the ones they taught, a player's on their own — is
  `preferences.starred`, a list of lesson ids, theirs alone and never
  shown to the other side (the founder's word: a coach "favouriting"
  clips of children reads wrong). `StarCtx` (provided by Nosca:
  `ids`, `has(id)`, `toggle(lesson)`) is how every surface reads it, so
  nothing threads it through props. The control is a star: beside View
  lesson on the feed card (`feed-star`), in the header of the lesson
  page (`lesson-star`), filled once starred; a starred row carries a
  small filled star on its poster's top-right corner (`data-star-badge`,
  28 November: a column of its own cut a riding coach's "Showjumping" at
  320), a mark, not a control. The section is the
  Starred half of **Saved** (below); it was a row above a player's
  lesson list and under All lessons on the coach's home for a day, and
  the founder could not find it there. Until the SQL has been
  re-run the star lives on the device (`nosca.starred.<id>` in
  localStorage) and the preferences write fails quietly; once it has,
  the row wins whenever it carries the list. No toast on a star — the
  fill is the confirmation. The Starred screen with nothing on it reads
  "Nothing starred", never the archive's "No lessons yet". `feed.cjs`
  (k) and (l) walk both sides.
- **A player's profile pill is the switcher.** Face, first name and a
  chevron in the header; tapping it opens `FamilySheet`: their coaches
  (or Add a coach), Family (their code and who is in it, or Start /
  Join), and Settings. It was cut to a bare face that opened Settings
  once, and the founder asked for it back the same day. A coach's face
  still opens their settings directly.
- **A row of content sits on the sport's wash with no edge; the edge is
  for what is chosen from or acted on.** The founder's visual-ease ask
  of 13 November: people found the app too much at once — a rimmed box
  per row, every list a column of outlined boxes — and could not find
  their way to the features. Since 14 November `.nsc-list > *` is the
  wash (`--wash`, the theme's `wash` beside `--surface` and `--edge` on
  the root) with a transparent 1.5px border, so nothing moves and no
  line is drawn: the home's day rows, the folded next day, the Actions
  rows and All lessons, the roster's players and groups, Chat, the
  bell, Settings' rows (one that unfolds lays its options on the
  surface inside the wash row), the sheets' person rows, the Calendar
  view's blocks and the reason lists — a screen reads as paper with a
  few soft objects on it. The sport's edge stays on `ActTile`,
  `TileGrid`, `TimeGrid`, `Card`, the outlined `Button`s and tick boxes,
  and on `.nsc-day` (a container of rows: the Diary's day box, the
  register, the tip prompts keep their rimmed box and their rules
  inside). The home breathes `SPACE.section` where it changes subject
  (the date → Today, the folded next day → Actions, Actions → All
  lessons), the roster between its two tiles and the people. This
  supersedes the bullet below where it says every list box carries the
  edge; the rest of that bullet (one list language, no rule inside a
  box, `.nsc-swipe` / `.nsc-flush`, the empty-state line) stands.
  `scripts/e2e/ease.cjs`; `boxes.cjs`, `lists.cjs`, `calendar-day.cjs`,
  `join-requests.cjs` and `recurring.cjs` read the wash where they read
  the edge.
- **15 November, from the sprint's audit (the third batch).** One
  search field: `SearchField` — a pill on the wash, 46 tall, the words
  at 16px, the size under which iOS Safari zooms the page when a finger
  lands in the box, the microphone giving way to the clear cross — on
  the roster, the archive, the pick-a-player and New message sheets,
  the log's Who page (`wiz-who-search`, Return still picks the top
  match), the drill library and Settings; it was one field drawn five
  ways, three of them zooming. Call off's Which lessons are `PersonRow`s
  (the time under the name as the grey line, a request's in the caution
  colour, a group's booking the group's glyph) on the control's corner
  with DANGER whole on a ticked row's edge, so a name takes a second
  line rather than "Maximili…" at 320. One head across Call off · Cancel
  · End · Decline · Move: the facts in `TYPE.small` under the title (Call
  off's is the day it was opened from), then Why as the eyebrow in
  `t.sub` over the reasons. The peek's Log, the register's Submit and the
  password sheet's confirm are the app's `Button` (it was three primary
  shapes in one flow: 10px corners with a glow, 16px with the cast
  shadow, 10px with none). Hours' and EditDay's tiles carry the start
  time alone — the length is one value for the day and reads in the
  Slots row and the sheet's sub; "10:00–10:45 am" wrapped at 320 — a
  booked tile's name takes two lines before an ellipsis, and Add a time
  stacks its plus over the words so nothing breaks mid-phrase. The
  recurring manager's day chips are 44 tall on the control's corner, as
  the Set up sheet's, and End sits on a line of its own under the
  Segmented, which read "WeeklyFortnightlyMonthly" beside it at 320. The
  Add player sheet's four routes are `ActTile`s in a `TileGrid` — the
  glyph in ink, the sport's edge — where four hand-drawn 10px tiles
  carried four accent glyphs. The group page's members are `PersonRow`s
  (40 face, 64 tall), not 36px `Row`s. The same day's second batch:
  the sheet's red secondary action is the one outlined red `Button`
  (`dangerQuiet`) — EditDay's Call off and the Set up sheet's End were
  bare red words beside the manager's outlined End; a length reads
  "45 min" wherever it is read (Hours' tiles and the open block's Stat
  read "45m"); the player's requested box carries the eyebrow
  "Requested", the List row's word, not a sentence with "your" in it;
  "No lessons this day" is drawn only on a day with nothing on it,
  never under the person's own lesson box; the Diary's For strip names
  the adult (`me`, the account by name, so FaceCtx gives the photo) where
  it read "You" with a Y in the disc; Drifting's grey line is the day of
  the last lesson ("Last lesson · Tue 13 Oct", the roster's form) and
  its Message is a quiet `TextBtn` (in ink until 22 November, the sport's
  colour since: a text action that acts, as Log and Accept are) — it read "31 days" with three
  accents down the screen; the log's title takes a second line for a
  long name rather than "Maximiliano Ó S…"; the lesson page's second
  row of outlined controls is the stage's size (46, `TYPE.body`), not a
  lesser 44 at 12.5. `scripts/e2e/sprint-3.cjs` (g). On 16 November:
  the Move sheet's head is the person on one line and the day and time
  on the next (three facts on one grey line before); a coach's Calendar
  day with hours and nothing booked reads "Nothing booked" as a line
  (`cal-nothing`) and offers no Set hours — the button sent a coach to
  set hours they had; the Diary's List foot, Recurring lessons, is a box
  of its own lined up with the day boxes (it was a bare row on a section
  rule); Set drills' title is `TYPE.title` and its labels `RowHead`s on
  the cards' edge; the register's way back to All lessons is the label
  grey, never the accent. `sprint-3.cjs` (h). On 17 November: the
  lesson's peek carries the whole name on two lines before an
  ellipsis, its actions three to a row under 350 (six labels in 45px
  columns ran together as "CaptureRegister" at 320), its last lessons
  as rows with a chevron and All lessons as the home's grey row at the
  list's foot (it was an accent link under the boxes, a second accent
  beside Log), and a group's peek carries no Move (it opened the Cancel
  sheet beside Cancel); the month grid marks a coach's day with lessons
  with the List view's ink dot, 4px, a day merely open with the
  hairline one, and a day gone reads in the trace grey (it was the
  hairline, 1.2:1); the group page's sessions are the archive's
  `LessonRow` — the poster, what was worked on, the day and the head
  count, the Download disc — and open the write-up (they were static
  boxes in three literal sizes); Set drills' first stage is **Who**
  over `PersonRow`s (`assign-who`; it was "Who's playing" over hairline
  rows), Show N more is in ink, and the asleep button reads Set drills,
  never "Pick or write a drill". `sprint-3.cjs` (i), (i320). On 18
  November: Today's upload banner's Retry is on the control's corner,
  36 drawn and 44 to a finger, and its cross reaches 44 (they answered
  30 and 21; `core-loop.cjs` (h)); the register heads the roster "Not in
  the diary" whether or not anything is booked, as `PersonRow`s (with
  nothing booked the roster read as the day's lessons), and a fresh
  register reads "3 to mark" — the figure and "of N present" come with
  the first mark, never a large nought; the coach's Cancel sheet
  carries no box of copy (the password step says the promise) and a
  player's ends on one grey line, "The coach is told straight away with
  the reason" — never "We'll tell your coach"; the coach's Away row in
  the Calendar view is the column's own box (the wash, 8px, 14 in) with
  its line in `t.sub` (`away.cjs` (c)); a running arrangement's grey line
  is two facts, "Tuesdays · 10:30 am" (the cadence is the Segmented
  under it); the Set up sheet's cadence is that Segmented, its stepper
  44 square on the edge, and its preview one grey line, "First · Tue 24
  Nov" (it was a box of sentences); the coach's Book sheet is headed
  with the day and the time under it, as the player's request sheet
  is. `sprint-3.cjs` (j), (j0). On 19 November: a group's face tile
  on Who carries its whole name, two lines before an ellipsis (it ran
  every name through `wizFirst` and read "Saturday" for Saturday
  clinic); the log's Drills and Tip bring their tiles and the panel
  into view the moment one opens (`wiz-next-block`, `nearest`, still
  under Reduce Motion) — they unfolded below the footer, out of sight;
  New group's Weeks stepper is the Set up sheet's, 44 square on the
  edge (two 34px wash circles). `sprint-3.cjs` (k). On 20 November:
  one empty line — `EmptyLine`, centred, `TYPE.body` in `t.faint`, 40 of
  air — on every screen whose list is empty (it was py-8 to py-16 at 12.5
  or 14.5, so "Nothing starred" sat lower and smaller than "Nothing
  waiting"); a section inside a page with nothing in it says so where its
  rows would sit, on the left in `TYPE.small` (the group page's "No
  sessions yet" under the Message key, the player file's "No lessons
  yet" under the keys); the player file on the scale (the keys to the
  switch `SPACE.block`, the switch to the list `tight`, the list to All
  lessons `row`, then `block`); the lesson page's note, reply and tip on
  `TYPE.title` (they were private 17, 17 and 21); the drill library's
  Area row on its rule; the log's focus tiles 52, as Drills · Tip are
  (58 since 22 November, the art direction bullet).
  `sprint-3.cjs` (l). On 21 November: the group page's members are the
  roster's own rows — where each one stands on the grey line in its
  tone, the level on the right (`rosterStanding()`, one function the
  roster and the group route both call; it was built inside the
  roster's branch) — and the family screen's "No children yet" is the
  same left line in the small size. The recurring manager's End stays a
  word key (R.control, 40, the key's lip): a key repeated down a list is
  the list's, where the sheets' End and Call off are the sheet's
  `Button`. `sprint-3.cjs` (m).
- **14 November, from the sprint's audit (the second batch of the
  day).** The offline strip's words and glyph are the ink on the
  caution colour (white read 2.86:1); Away's line is `t.sub`, the red
  Call off beside it the signal. The Who page's filter tiles are 44
  tall; the live row's Register 44 inside its 60px row; the log's Mark
  it up on the control's corner at 44, not a 36px pill. Every row of a
  diary day's box is 56 tall (they stepped 48, 50 and 56 by kind).
  Nothing today on the home is a line, not a box of its own. Hours'
  Slots row carries no clock in a disc and reads "5 times · 45 min";
  its "Tap a time to add it" is gone; EditDay's add grid is three
  across, as Hours' is. `ease.cjs`, `boxes.cjs`, `edit-day.cjs`,
  `hit-areas.cjs`, `narrow.cjs`, `refresh.cjs` and `away.cjs` read it.
- **A list is a column of boxes, and every edge is one line, 1.5px,
  with nothing glowing around it.** Since 21 November `EDGE(t)` is
  `#E2E2E7`, Duolingo's card line, in every sport, with a 2px ledge of
  it under each box; until then it was the sport's `mark` at 72% over
  the paper (the brand green before a sport) — never black or ink — and
  `EDGE_W` is 1.5. It is the `--edge` of
  `.nsc-list` boxes, `.nsc-day`, `ActTile`, `Card`, `Tile` and
  `TimeGrid` (so the setup's Days · Length · Times read as the same
  tile as the board), and a bordered surface casts no shadow (the resting shadow under a bordered
  tile read as a glow; the founder asked for it gone). Depth stays on
  the raised plus, the filled `Button`, the sheet and a dragged tile.
  `.nsc-list` draws every child as its own surface — a fill, the edge,
  8px corners, 10px between — and `.nsc-day` boxes a diary day with its
  times as rows inside. A child that pads itself (a swipe row, a
  Settings row that unfolds) is `.nsc-swipe` / `.nsc-flush`, or its
  label sits 20px further in than the row above it — the coach's day
  on the home (`DayRow`) did, 20px in and 16px short at the right of
  every other box there, until `boxes.cjs` (a5), (a6) measured it.
  The sheets and the screens that kept the old hairline rows are the
  same list now: the lesson's peek (its last lessons and what the
  player is building towards, which reads its own day off the
  competition's `iso` — `Fri 30 Oct`, the lessons above it the same
  form in the same column — never "12d", and never one that has
  been), the Message picker, the pick-a-player sheet, the
  register's day of lessons and its Not in the diary, Drifting, the
  roster's Groups half, the player file's foot (Progress · Notes ·
  Recurring lessons) and the child's Next · Drills — and, the weekly
  ones, the lesson page's drills (an undone tick on the strong grey
  ring, `LINE_STRONG`, a done one filled in the sport's colour with the
  name struck in grey, as the Drills tab's), the Compare picker ("No other clips yet" a line under
  it), the Calendar view's free times (`TimeList`, one `.nsc-day`, as
  the List view's day), the group page's sessions (`group-sessions`,
  each on its day, `Thu 15 Oct`, kept whole on one line beside a long
  focus) and members, New group's people
  (`PersonPicker`), the setup's Drills (`DrillPicker boxed` — the log's
  own picker keeps its hairline rows, the log being the founder's) and
  Tips, the attendance record (its day `Thu 8 Oct`, off
  `registerDays`, never "08 Oct") and the push prompt over the alerts.
  Hours' days stay one `Card` with the days as rows on the hairline,
  and Slots and lesson length sits on the edge above it at the same
  corner; the profile's Remove <sport> rows are rows of the profile's
  own card on its 1px hairline — never a box inside a box
  (`scripts/e2e/lists.cjs`). The register's
  people and the tip sheet's prompts are one `.nsc-day` box with rows
  inside it on a `1px` `t.hair`, the way a diary day holds its times;
  a register name is never cut — it takes a second line before it
  takes an ellipsis, because two "Saoirse K…" are two players a coach
  cannot tell apart (the box's edge and padding cost the name 35px at
  375, and `boxes.cjs` (b2) reads every name whole there).
  The roster's All lessons is a box of its own under the players, as
  on the coach's home. `LessonRow` and the roster's `row()` draw no
  foot rule — every list they sit in is boxed, and a `SwipeRow`'s box
  showed theirs as a line inside it. An empty tick box (a drill, a
  Settings toggle row) is on `EDGE(t)`: on the hairline it read at
  1.2:1, under the 3:1 a control's edge needs; the edge reads 3.0 to
  4.1:1 across the sports. The register's unchosen Present and Absent
  and its "Someone not in the diary" (the white key since 22 November,
  where it was the one dashed outline) are on `EDGE(t)` at
  `EDGE_W` too: on a 0.5px ink hairline they read 1.5:1 and 1.8:1
  (`boxes.cjs` (r1)–(r4), golf and a riding coach). An empty state ("Nobody
  by that name") is a line under the field, never a box.
  `scripts/e2e/boxes.cjs` walks every one as the coach, the player and
  a parent, and fails on a box off the edge or a rule inside one.
- **No control on the hairline.** Every outlined control is on
  `EDGE(t)` at `EDGE_W`, the way every box, tile and tick box has been
  since October: the `Button`'s `quiet` and `dangerQuiet` tones (Just
  decline, Keep my account), Decline on a join request, the Recurring
  manager's End (the control's corner and 40 tall; it was a 34px pill),
  Message and Stay on the coach's profile, Copy, Cancel and Stay on the
  family screen (Copy and Share on the control's corner, not pills),
  Keep it beside a competition's Remove, Dismiss on a lesson to write
  up, Pick from Contacts, the bin in the drill library, the lesson
  page's second row of actions, Saved's Remove all, the layout editor's
  Reset and its Remove minus (since 21 November iOS's red delete disc
  with a white minus, as Hours' Edit draws it — an outline alone on the
  light grey line read 1.3:1), the lesson edit sheet's Add a clip, the
  Add player sheet's tiles, the coach's Drills button, sign-up's
  `Choice` tiles, New group's chips, the lessons
  ticked to end or call off, the sporting record's rows and the
  main-sport rows (chosen in ink or the accent, the edge at rest) —
  and the harness's Close, transcribe, capture cards, annotate tools,
  check-ins and family filter chips, for the one rule. The first pass took the
  twenty-four on `t.hair` and the three on the ink at 14% and 18%; the
  review found eleven more drawn at 0.5px, as a surface fill on the
  hairline, or as `on ? t.ink : t.hair`, which no grep for `t.hair` on
  a `<button>` sees — the sweep below counts a white fill on the white
  sheet as nothing. They were `1px solid t.hair` (1.21:1 on golf's paper) or the
  ink at 14% and 18% (1.33 and 1.45:1): a word in a box whose box could
  not be seen, under WCAG 1.4.11's 3:1 for a control's boundary — the
  outline is the only thing that says where the control is. The edge
  reads 3.42:1 on golf's paper and 3.0 to 4.1:1 across the sports; a
  filled control (Accept, Share, Leave) carries no outline; the
  manager's ended arrangements are one boxed list of muted person
  rows. Material's outlined button draws its side in the `outline`
  role for the same reason. `boxes.cjs` (s1)–(s11) measures Decline,
  Just decline, End, the bin, Reset, New group's chips, Message, both
  Stays, Copy and Cancel as the coach, a player and a parent, and sweeps every outlined control met on the way for one
  under 3:1.
- **The paper is `#FFFFFF` since 21 November (it was `#FEFEFE`, one
  step off pure white), the same for every sport.** Every theme's
  `page` is that value; `surface` is
  white; the sport's colour lives in `wash`, the accent, the mark, the
  edges and the tab bar, which stays as it was. The off-white creams
  read as busy and the founder asked three times for backgrounds
  closer to white. The `<body>` background in index.html, the
  `theme-color` meta, the manifest's `theme_color`, `LOADER_PAPER` and
  the gate's error page are the same value, because a phone paints the
  status bar (and Safari its chrome) from them: a cream body and a
  green theme-colour put a band of another colour above a white app,
  which the founder saw as blank space at the top.
  `apple-mobile-web-app-status-bar-style` stays `default` —
  `black-translucent` paints the clock white, invisible on this paper. The bell, Chat, the coach's day (`Ruled`), the diary and the
  Lessons list all use it. Rows of text separated by hairlines were the
  thing the founder called out on the bell, Chat and the diary; a box
  per item is what reads as compartmentalised. Square-ish corners are
  fine; the app does not need round-edged boxes everywhere.
- **Tapping a lesson on the coach's home opens the lesson, never the
  diary.** Today's rows and tomorrow's foot row open `LessonPeek`, whose
  Profile action opens the player's file; the foot row used to jump to
  the diary and the founder did not want to be taken there.
- **The coach's day is two lists, not one.** *To log* is everything
  finished and not written up — today's, then the days before that were
  never written up — and every row carries Log. Below it is what is
  still to come, with the live one marked. One list where a lesson at
  nine this morning and one at five this evening were the same row was
  the thing the founder could not read.
- **A player's file is simple, and shows the lessons the way the player
  sees them.** The four tiles first, then the last five lessons as
  `LessonRow`s in a boxed list — the lesson's first file as a 56px
  poster, or the sport's glyph (`SportGlyph`: flag, racket, oar, squash
  racket, padel bat, horseshoe) in the same box when nothing was filmed,
  so every row lines up — with the app's full-width `Segmented` List ·
  Feed above the list (the same control as the Diary's List · Calendar;
  the small pill beside a heading was missed, and the founder asked
  twice for the switch to be easier to find; the feed is `LessonFeed`
  over that player's lessons, with Back on its header pill) and
  All lessons as a row in a box of its own under them (it was a button). No hero count
  above the tiles. Settings › Lesson logs (`LessonLogs`) is the same
  boxed poster rows with a Download disc on each. `CoachArchive` (the roster's
  foot, the coach home's To do row, the file's All lessons) always
  shows its search and its filters — Year, Month, Player, Worked on,
  Kind, behind one Filter row that unfolds (what is set reads on the
  row while it is folded; since 28 November Filter and the five are the
  rows of one white group card, `archive-filter`, as Settings' are) —
  one boxed list of the same `LessonRow`s
  with the same poster box, no month headings, and the same full-width
  List · Feed `Segmented` at the top: the feed runs over whatever the
  filters left, so a coach flicks through a month's clips the way a
  player does. The
  archive is the player file's lesson list at full length, not a
  different screen.
- **Mark it up is a coach drawing on a clip, and the take is a new clip
  on the lesson — with or without a voice.** `ClipReview` (route
  `review:<lessonId>:<mediaId>`, reached from "Mark it up" under a
  video on the coach's lesson page) is laid out like a phone's markup
  sheet over a screenshot: the clip on a dark stage that fills the
  screen from the header to a compact bar (`Screen fill`, the route is
  `bare` so no tab bar sits under it; the canvas is sized to the
  measured stage in real pixels, never object-fit, because the pointer
  maths reads its box), Undo and Clear in the header, one row of icon
  tools (pen · line · arrow · circle · angle — the angle reads degrees
  from vertical, for a swing plane or a spine) with the three inks, the
  transport (play, a frame either way, scrub, ½×), a pinch to zoom the
  working view (a `1×` pill resets; the take is always the whole
  frame), and **two actions, never only a Record**. **Every mark
  belongs to a moment — the video time it was drawn at.** Pausing
  somewhere new and drawing starts a new moment and the old marks fade
  (`FADE_MS`); on playback a moment's marks draw themselves in when
  the head reaches its time and stay until the next moment's. That is
  what the coach sees pressing Play in the editor, what the take
  holds, and so what the player sees — never every mark at 0:00 (it
  was that for a round and the founder saw the drawings out of time
  with the clip). **Save** is the end of it for the coach: the
  moments and the clip go to `startTakeJob()`, a video and a canvas on
  a 2px host on the body (`nosca-take-host`), created inside the tap so
  the one `play()` a browser wants a gesture for has one, which plays
  the clip through once from the start, resting on each moment
  (`HOLD_MS` after its marks arrive) then going on, records the canvas
  as it goes with no microphone asked for (the clip's own sound rides
  along through Web Audio where the browser allows it; the recorder is
  fed a steady 30 frames a second by `requestFrame`, because a canvas
  track left to itself came back from Safari running fast) and then
  uploads the take — the coach is back on the lesson the moment they
  tap, Today's banner reads "Making 1 clip" and then "Uploading", and
  a failed render is there with Retry (`queueTake`; from the log,
  `queueWizardTake`: the row reads "Making…", the file joins the
  attachments if it is ready before Log it and follows the lesson up
  if not, `claimTakes` in `publish()`; the clip it was drawn on comes
  back if the take fails). It played through on the screen with a timer
  for a round, and the founder did not want to sit and watch it; **Talk over it**
  takes the microphone, lets the coach play, pause, scrub and draw
  live — the pause and the fade are in the take — and plays it back
  (Again · Save) before it goes. **The take stands in for the clip it
  was drawn on**: `onSend(file, original)` adds the take and removes
  the original, so a lesson carries one video, not two (the founder
  asked; a live-capture clip already has its copy on the phone). The
  camera in the tool row is **Photo**: the frame as it stands, marks
  and all, onto the lesson as a still (`onStill`), the coach staying
  where they are. The feed carries no badge for a marked-up clip: a
  pencil sat beside the focus for a round and the founder cut it — the
  drawing is in the clip, and the clip says so itself. Both paths use
  the same MediaRecorder negotiation as live
  capture (`pickMime`, `VIDEO_TYPES` from useCapture) and
  `addLessonMedia`. It was one Record button with no Save for a round,
  at 330px tall under the tab bar, and the founder found no way to
  keep a drawing and could not work at that size. The drawing is IN
  the recording — never a layer only this app could replay — and
  `review.cjs` decodes the file the app sent and reads the ink's
  pixels back out of it. This is the shape of OnForm, CoachNow,
  Dartfish and Coach's Eye: the athlete receives a recording of the
  coach's own session; drawings anchored to a moment (Dartfish still
  shots, Kinovea key images) rather than persisting through the whole
  clip, which is a complaint about Coach's Eye; a camera icon for a
  snapshot (CoachNow); CoachNow replaces the original when a pending
  post is marked up. The viewer sees every mark drawn
  live: a stroke made while recording is in the take as it happens,
  and marks drawn before Record reveal themselves one after another
  over `REVEAL_MS` when it starts (`paintShape(g, sh, w, h, f)` draws a
  fraction of a shape), so a prepared page never pops in whole. No microphone records the
  picture alone and says so; a declined microphone stops and says why.
  The `<video>` the canvas reads must carry `crossOrigin="anonymous"`
  or the canvas is tainted and `captureStream` throws. A file added to
  a lesson more than half an hour after it was logged is news of its
  own: `trg_lesson_media_notify` tells the player (and a junior's
  adults) "New clip on <focus>" and opens the lesson; the mock's
  `onMediaInsert` says the same. The old harness `VideoAnnotate` is the
  design sketch this replaced and is reached only from the harness.
  The headless test browser has no microphone at all, so
  `scripts/e2e/review.cjs` exercises the picture-only path end to end;
  the microphone path is the same code as live capture. **It is also
  reached from the log itself**: every clip row on the write-up carries
  a Mark it up button, `ClipReview` takes the File directly (`file=`,
  no lesson yet), and the take joins the attachments and uploads with
  the lesson like any other file. The founder could not find annotation
  from the log once; it stays on the row.
- **Compare is two clips of the same player side by side, and both
  sides have it; each clip is in its own hands (28 November).**
  `ClipCompare` (route `compare:<lessonId>:<mediaId>`, reached from
  **Compare** beside Mark it up under a video on the lesson page — the
  coach's row carries both, the player's Compare alone) is the one tool
  every video-coaching product carries (V1, OnForm, CoachNow, Skillest)
  and the first thing a golf or tennis coach reaches for after drawing.
  The picker first: this clip at the top, then every other clip of that
  person's lessons as rows, newest first, `Clip 1 · Clip 2` where a
  lesson has several (the person's lessons come in as `compareLessons`,
  `sameSubject()` keeps the same player's or the same group's,
  `compareable()` decides whether the button is there at all — another
  clip on this lesson, or another lesson with a clip where its files are
  known and anything attached where they are not; a player with nothing
  to set a clip beside is not offered it). Then the two stages on a dark
  `Screen fill`: two portrait clips stand side by side, anything else
  stacks. The founder, 28 November: "you should be able to pause and
  change the timestamp of both separately. And also you should be able
  to change 'this clip'. Just find a better more accessible system for
  the comparison." So **each clip carries its own controls in its own
  pane** (`data-compare-pane`, a labelled group; the picture at the
  clip's own shape, the group centred on the dark): over the picture its
  name as a white key with a chevron (`compare-a-change`,
  `compare-b-change`) that opens the picker **for that side** — the
  first clip too; the other clip is the picker's top row, marked Stays
  (This clip the first time), the one up now ticked, Back from it the
  pair as it was, and the clip that stays comes back on the moment it
  was left at — and under the picture a frame back (`compare-a-back`),
  **play or pause for that clip alone** (`compare-a-play`, the white
  disc), a frame on (`compare-a-fwd`), **its own scrub**
  (`compare-a-scrub`) and **its own time** to the tenth
  (`data-compare-time`, "0:01.2"); side by side the scrub is a row over
  the three keys, stacked the keys and the scrub share one row. Every
  one is 44 to a finger, named for its clip ("Play · First clip",
  "Scrub · Second clip"), white or white-glyphed on the dark as the
  feed's View lesson is, and nothing is behind a gesture alone — the
  drag across a paused picture still moves that clip a frame at a time,
  as an extra. **The pair's own controls are on the paper under the
  stage:** **Play both** (`compare-both`, the screen's one deep key,
  Pause both while both run) starts the two together **from where each
  stands** — that is the lining-up: put each clip on its moment, play
  both, and the gap between them is held, A leading and B pulled back
  into step whenever it drifts more than a few frames, the pair ending
  when the first clip does (Play both then starts again from the first
  moment both clips have, the gap kept); a clip's own Pause while both
  run stops that clip alone, and moving one clip stops the pair so the
  other does not run away; **½×** (`compare-slow`) is both clips';
  **Swap** (`compare-swap`) changes their sides, each keeping its
  moment; and the coach's **Save** (`compare-save`, the quiet key under
  them), which leaves the screen at once: the pair, lined up as the
  coach left it (`lined()`: the gap between the two wound back to the
  first moment both have), goes to `startCompareJob` on the off-screen
  host (`queueCompare` in Nosca, the same making → uploading → Retry
  shape as a take), which plays it through once drawing both halves to a
  recorded canvas and puts the file on the lesson as a new clip
  (`addLessonMedia`; the originals stay; the trigger tells the player
  "New clip on <focus>"), so the player sees the comparison in their
  feed. A player's and a parent's Compare is the same screen with no
  Save. On a phone too short for two panes' controls (two landscape
  clips at 320 by 568) the stage scrolls rather than a pane give up a
  control. It was one transport for both with a shared scrub, the
  lining-up behind a pill's ‹ › and a drag nobody could see, and Change
  for the second clip only. It played through on the stage under a
  Saving pill for a round; the founder asked for every render and upload
  to happen behind the coach's back. Sound is off throughout: two clips
  talking at once is noise, and a comparison is looked at. Save is the
  coach's because only the lesson's coach may add to it, the same
  asymmetry as Mark it up. The title names the other person — the
  coach's player, a parent's child — never the person themselves. A
  clip a browser recorded can carry no length in its header; asking
  for a time past its end makes the browser find the real one
  (`onMeta`). The harness's `VideoCompare` sheet is the design sketch
  this replaced and is reached only from the harness.
  `scripts/e2e/compare.cjs` walks the coach — each clip paused and moved
  alone, Play both with the gap kept, either side changed, Save — the
  player, a parent on a child's lesson, and a player with nothing to
  compare; the mock serves a `compare-<n>.webm` take as a real clip like
  a markup take.
- **Study is one clip on the dark stage with the whole transport, for
  both sides.** `ClipStudy` (route `study:<lessonId>:<mediaId>`, `bare`
  like Compare's, reached from **Study** beside Mark it up and Compare
  under a video on the lesson page — `lesson-study`; the player's row
  carries Compare · Study, the coach's all three, and with three words
  in the row the glyphs go so no label is cut) plays the clip at its
  own shape on `#0B0F10` with play (`study-play`), a frame either way
  (`study-back`, `study-fwd`, `STUDY_FRAME` of a thirtieth), the scrub
  (`study-scrub`), a speed pill that cycles 1× · ½× · ¼× (`study-rate`,
  `data-rate`) and **Loop** (`study-loop`, `data-loop` off · from · on):
  From here marks the start at the head, To here the end, the span is
  drawn on the picture's foot in the accent, and a frame callback
  (`requestVideoFrameCallback`, else `requestAnimationFrame`) sends
  the head back to the start whenever it reaches the end — every frame
  and only while the clip plays, because `timeupdate` arrives four
  times a second and let a short span overrun, and a paused scrub past
  the end must stay where the finger put it; `ended` starts a closed
  loop again, since the element has paused itself by then. A third tap
  clears it, and an end on top of the start is no loop. The clip opens
  with its sound off, like Compare's, and one button (`study-sound`)
  brings the clip's own sound in — a talked-over take; leaving the app
  pauses and mutes it, as the feed does, so the lock screen has nothing
  to offer play on. One clip is enough — no `compareable()` gate — and
  a photo or a voice note offers nothing. The Study, Compare and Mark
  it up routes resolve a downloaded lesson through `savedLessonOf`, as
  the lesson page does, so a lesson opened from Saved after the list
  let it go does not dead-end on its tools; `LessonDetail` keeps the
  clip on its stage (`useKept("clip")`) across a Back from any of them. The lesson page's own player keeps its approved shape (one
  play disc, the clip at its own shape, the browser's controls once it
  plays); the feed keeps its ½×; Compare keeps its pair. V1 Golf steps
  frames at full, half and quarter speed; Kinovea loops a working zone;
  OnForm goes to frame by frame. The title names the other person, as
  Compare's does. `scripts/e2e/study.cjs`.
- **The unread dot sits only where opening clears it.** `LessonRow`
  draws its 6px mark (the sport's colour since 22 November) from a `dot` prop, and only `ClipsToReview` passes
  one (`l.unread` on a sent clip, cleared by `markLessonSeen` when the
  coach opens it). `lessons.unread` defaults true and nothing on the
  player's side or the coach's own lists flips it, so for a long time
  every row a person had already read carried a mark they could not
  remove. The family's child row carries what is undone ("1 drill"),
  never a lesson total — the lessons live on the child's own screen.
- **A clip from the player to the coach.** The asynchronous loop every
  video-coaching product is built on (Skillest's whole product; V1
  Coach, OnForm, CoachNow): a player films a practice swing and the
  coach marks it up between lessons. The camera sits in the thread's
  composer, beside the message field (`thread-clip`), for a player on
  their own thread and an adult on a child's — the thread is where a
  person already talks to their coach, so no tab bar or home changed.
  It opens `LiveCapture` itself (the `clipCapture` overlay, no bookings
  pill); the first capture goes straight to the send sheet
  (`ClipSendBody`, `clip-send`): "Send to <coach>", the clip, the
  sport's areas as one optional tap (`clip-focus`), a note, **Send**.
  `data.sendClip()` writes a `lessons` row of the player's own —
  `sent_by` them, for themselves or the child, addressed to that
  player's coach, kind private, focus the area or "Practice" — uploads
  the file behind their back under the sender's folder (the thread
  carries the banner), and puts one line in the thread, "Sent a clip",
  with `messages.lesson_id`, drawn in the bubble as **Open the clip**
  (`thread-clip-card`) on both sides. Nothing is asked of the coach's
  side to receive it: `trg_lessons_notify` tells the coach once
  ("Cian sent a clip" · the focus, kind `clip`, landing on their own
  lesson page), the player not at all; `trg_lesson_media_notify` says
  nothing for the sender's own upload and tells the player at once
  when the coach's take lands, inside the half hour a logged lesson
  would hold. On the coach's home it is **To review** under Actions
  (`today-review`) → `ClipsToReview` (route `clips`, `data-clip-row`:
  the archive's `LessonRow` — the clip's poster, what it is about, the
  player and the day; it was a face and a name for a round, which read
  as a roster) → the lesson page, where Mark it up is;
  opening it marks it seen (`markLessonSeen`, `unread` false) and the
  row goes. A sent lesson reads **Practice** wherever a kind is shown.
  The policies: "lessons: a player sends a clip to their coach"
  (insert only, sent_by = me, the player me or a junior I look after,
  the coach that player's own) and "lesson_media: the sender attaches
  their clip"; a player still cannot log a lesson any other way. Until
  the founder re-runs `supabase/nosca.sql` no camera is offered
  anywhere: the hook probes `lessons.sent_by` once (`canSendClip`),
  the same quiet no as a drill's day. `scripts/e2e/send-clip.cjs`
  walks the player, a parent for a child, the coach's To review and
  bell, and a project without the column; behaviour.sql 8b the
  policies and the triggers.
- **Add to Home Screen is one guide, reached three ways, and the
  business card's code opens it.** `InstallGuide` in Nosca:
  iPhone (an iPad, named so) · Android · Computer on the app's
  `Segmented` (`install-platform`, behind Change, below), opened on the
  device it is read on (`platformOf` in `lib/install.js`), the steps in
  the phone's own words with a drawing of the phone's own control where
  one helps (Safari's Share square, the Page Menu's three lines, Chrome's
  three dots — the plain ones a phone already uses), the one or two
  steps that differ by browser read off `browserOf`. Where the browser offers to
  install (Chrome and Edge fire `beforeinstallprompt`; `lib/install.js`
  catches it at module load and keeps it, without cancelling Chrome's
  own bar) the guide leads with **Install Nosca** (`install-now`), the
  browser's own sheet in one tap, the steps under it as "Or by hand";
  Safari never offers, so an iPhone always reads the steps, and its
  last step says "sign in there once" — iOS gives a Home Screen app its
  own storage, so a person who signed up in Safari signs in again
  inside the app. Under the platform, the choice that actually changes
  the taps (`install-version`: iOS 27 · iOS 26 · iOS 18 or earlier,
  Chrome · Samsung, Chrome or Edge · Safari) sits behind one quiet row
  naming this device's (`install-device`, Change, the two choices 44 to
  a finger), opened on the one this device is (`installSubFor`;
  `iosMajor` reads Safari's own `Version/`, because Safari freezes the
  OS in its user agent at 18_6), with "Settings › General › About › iOS
  Version" under it for a person who does not know. Only this device's
  steps are drawn, each a numeral on a thread, a few words and a drawn
  picture of what to tap; every tap is a step, and every step is true of
  the phone it names (the sources and their dates are in the comment
  over `INSTALL_TABS`). Step one names the control that Safari shows by
  default — iOS 27's Page Menu, three lines at the left of the address
  bar; iOS 26's More, three dots at its right; Share in the toolbar
  before — with Share drawn beside it for the Bottom and Top layouts and
  the line "Or Share, then go to step 3" (a step that said "three dots"
  to an iOS 27 phone showing three lines is the mistake the founder was
  handed); View More is one chevron; then Add, with Open as Web App on.
  Chrome on Android carries "Install and create shortcut" and its older
  "Add to Home screen"; Samsung is Samsung (Samsung Internet, then
  Samsung Browser). Chrome on an iPhone reads its own Share at the right
  of its address bar, Edge and Firefox their Share key — never Safari's
  toolbar under another browser's name — and an app's own browser (a
  link opened inside a messaging or social app) reads one step, "Open
  this page in Safari". The last step draws Nosca's real icon among
  three on a Home Screen. A dismissed install sheet says Not installed.
  The page's X (`install-close`) is the way out to the app. Once the app
  is on a Home Screen (`isStandalone`, `navigator.standalone` or
  `display-mode: standalone`) the guide reads "Nosca is on your Home
  Screen" (a computer, "Nosca is installed") and nothing else. The three
  ways in: **/install** (`pages/Install.jsx`, read by the gate in
  App.jsx before anything else, never in the harness) — the page the
  card's code opens, for anyone, signed in or not, and **the cards laid
  on paper** (23–24 November; the founder found the first page "a bit
  anticlimactic … too much text, too much going on"): the paper is the
  card's own back, white with a rule in gold; the founder hands out two
  designs — the deep green (`CARD_GREEN`, `#183D3A`, the press's render
  of business-card.py's GREEN) and the olive (`CLUB.olive`) — so both lie
  on it, drawn from the print file's numbers (`install-card`, one
  `role="img"`; `OneCard`, `data-card`), the deep green in front and the
  olive behind it with each mark in sight, each showing the white side
  just scanned with its printed words and turning over once, the second
  `CARD_GAP` after the first ("otherwise people might get confused",
  `install.cjs` (a3)); one line says what Nosca is (`install-what`); then the
  guide in its card dress (`dress="card"`: the gold for the numerals,
  the thread and the ring), its last step "Sign up or sign in there" for
  a person with no account yet (the app's guide keeps "Sign in there
  once"); and at the foot the white key **Continue in the browser**
  (`install-open`; Open Nosca once installed) over About Nosca
  (`install-about`) — a filled Open Nosca under "Tap Nosca on the Home
  Screen" read as the next step. From 720 wide it is two columns, the
  card and the words standing still on the left while the steps scroll
  on the right; **Settings › Add to Home Screen** (`settings-install`,
  found by "install", "phone", "icon", "dock"), a row that is not there
  once the app is installed; and the arrival screen's quiet line
  **Add Nosca to your Home Screen** (`arrival-install`, above Show me
  around, in a browser tab only), which hands on with
  `nosca.install.now` as the walkthrough hands on with `nosca.tour.now`,
  and the app opens on the guide with Home under it. The card itself:
  `scripts/business-card.py` writes MOO's four files (a colour PDF and
  a black-foil PDF a side, 88 × 59 mm with the 84 × 55 trim boxed) and
  the previews into `docs/brand/business-card/`; the codes carry the
  one code, `/install`, drawn as vector squares (it was two — the app and
  the guide — and the founder asked for one that opens the guide first);
  the front is the olive ground with gold pinstripes in two opposing
  corner wedges, the back white with the mark, NOSCA and a rule in gold —
  MOO foils both sides or neither. The README there is the order, and
  `public/card/` serves the files at `/card/` for a phone (copy them
  there after a re-run). `scripts/e2e/install.cjs`.
  **Tidied (28 November).** The founder: people "thought that they just
  tapped on the buttons on it, rather than following those instructions
  … way too much text … really complex." So no step draws a key: the
  control is a glyph inside the sentence at the words' height ("Tap
  [three lines], then Share [share]", `insSay`, `InsIn`, its name for a
  screen reader beside it), and step one alone carries a flat sketch of
  the browser's bar with a gold loop drawn round the spot (`InsScene`) —
  no face, no ledge, no shadow. Four steps at most: two taps in one sheet
  are one step, and "Leave Open as Web App on" and "Scroll down the list"
  are gone (the phone does both); the device row (`install-device`) is a
  quiet line under the title, above the steps, so a choice never moves it
  from under the finger. The page has ONE key: Install Nosca where the
  browser offers it, with the steps folded behind "Or by hand"
  (`install-hand`; `InsFold` opens it out rather than jumping when the
  offer comes late, and a folded part is not in the page at all), else
  Continue in the browser, filled in the olive. The two cards are small
  and quiet — 168 wide on a phone, 188 on a computer, enough to say which
  card was scanned (the founder: "taking the focus away from the business
  cards") — and lie still, no turn, no foil drawn in, one soft rise; the
  page is one column on a computer too (it was two, the cards standing
  large beside the steps). **The hand-over is in place**: Continue and the X
  push "/" and the gate swaps the page for sign-up opened on its first
  question, Join as (the app for a member), under a view-transition
  cross-fade where the browser has one (`leaveInstall`, `crossFade` in
  App.jsx) — no reload, no white page; Back returns to the guide. Opened
  from a Home Screen at /install (iOS can keep the address an app was
  added from) the app goes straight to "/" (`installAtStart`).
  **The cards on the paper, the light on the foil, three choices (28
  November).** The founder, after a photograph and then a green field had
  each led the page: "Continue to simplify it … have the same kind of
  color background as all the rest of it, so that the business cards are
  just sitting on the background … when you're scrolling, the shine kind
  of changes on them, so that the gold is like reflecting the light". So
  nothing is fetched and nothing stands under the cards: they lie on the
  warm paper (`#F8F5EE`) with a contact shadow, as on a desk, and a light
  crosses their foil with the scroll (`FoilShine`: a bright copy of the
  stripes, and of the mark and the word, seen through a band; the band's
  layer and the copy inside it move opposite ways by as much, so only the
  light travels; CSS scroll-driven animation over the first 260px, the
  mark's layer and the olive card a little behind, inside `@supports`;
  one slow pass on arrival where scroll timelines are missing; none under
  Reduce Motion; never a script on the scroll — iOS holds scripts back
  through a momentum scroll). The first screen is the two cards, one
  sentence ("One coaching app for lessons, video and drills.") and three
  finished keys (`install-three`): **Add to your phone** (`install-add`,
  the one deep key — the guide opens in place under it, its chevron
  turning, and on a phone the key comes up to the top with the steps
  under it; tapped again it folds away), **Continue in the browser** or
  **Open Nosca** (`install-open`, the way out — there is no X) and
  **About Nosca** (`install-about`). Whole on the first screen at 320 by
  568 and 390 by 844; the paper goes on under them to the woven mark in
  gold, so there is a scroll for the light. From 720 wide the cards stand
  in the middle of the left half and the page is the right half, hung
  level with them. `install.cjs` (a), (m), (o), (j).
- **Two Netlify sites, one repository; the first address is a signpost
  (23 November).** The business cards are printed, and the code on them
  opens `nosca-pilot-2.netlify.app/install` for good — so that site is
  never renamed and never deleted: a rename frees the name for anybody
  and every card in a pocket dies. The app lives on a second Netlify
  site, `nosca.netlify.app` (at nosca.ie since 12 December, the next
  bullet), built from this repository and the same branch with the same
  environment. `index.html` carries one inline script
  ahead of the bundle that sends any page of the old host to the same
  page of the new, the path, the query and the fragment kept — so a
  scanned card lands on `/install` at the address the app is then added
  to a Home Screen from (an installed app lives at the address it was
  added from, so the guide should not be followed on the old one). It
  hops only once the new address WORKS: it first asks it for
  `/ready.png`, a picture only a build given its Supabase address and
  key writes (`vite.config.js`; a picture loads across sites where a
  fetch may not, and a missing one is the catch-all's index.html, which
  no `<img>` takes), and anything but a picture leaves the person on the
  old address, which still carries the whole app. On the day of the
  move the new site stood behind Netlify's site protection — a 401
  "Login Redirect" for everyone but the founder's own signed-in browser;
  the next morning it went public built WITHOUT its environment, so its
  app threw "supabaseUrl is required" on a blank page while its icons
  loaded — and the first probe, a picture every build ships
  (`/icons/icon-192.png`), sent every scanned card there for the half
  hour it took to see it. A card can never land on a dead page now.
  **No site needs a variable set by hand (24 November).** The founder,
  busy, asked for no manual step: the database's address, its anon key
  and the push service's public key are public by design (every
  visitor's browser is handed them; row-level security guards the data),
  so a Netlify build that names no database reads the three off the old
  site's live app, as a browser would, and takes them only once each
  checks out — a Supabase project's address, an anon key of that same
  project (never a service key, never another project's), a P-256 point
  (`scripts/public-settings.mjs`, called from `vite.config.js` when
  `NETLIFY` is true). A value set on the site, in the shell or in a .env
  file wins and then nothing is read — once it is usable: the address is
  tidied as it is usually pasted (`cleanUrl`: a bare host takes https://,
  the REST endpoint and a trailing slash go), and an address that still
  will not parse, or no key beside it, is no database (`usable`), so the
  three are read in its place and no build writes `/ready.png` over an
  app that throws on its first line. **A secret named where the bundle
  reads it stops the build** (`secretNamed`): a service key under
  `VITE_SUPABASE_ANON_KEY`, an `sb_secret_` key, or the push service's
  private key under `VITE_VAPID_PUBLIC_KEY` would be handed to every
  visitor; the last good deploy is served instead. The e2e mock builds are untouched;
  a build off Netlify reads nothing. **They are never written into the
  repository**: the old site holds the same three as variables, and
  Netlify's secret scanning fails a build that finds a site variable's
  value in a repository file — written into `vite.config.js` for an
  hour, the old site's deploy failed while the new one built the same
  commit. Leaving that file out of the scan is the founder's call, not a
  session's. **A build left with no database never shows a blank page at
  the app's own address**: it forwards every address of the app's own
  site to the same page of the old site (`forwardScript`), and writes no
  `/ready.png`, so the old site never hops back to it. So both sites build a working app
  and write `/ready.png`, and the hop is on. The secrets — the service
  role key, the VAPID private key, the webhook secret — never enter the
  repository: they live in the old site's environment, which is why the
  relay and the summary keep running there (below). **The move is
  seamless.** An app on a Home Screen at the old address is left there
  (`navigator.standalone` or `display-mode: standalone`): iOS opens
  another address inside it as a sheet of browser, so it would bounce
  out on every open. A browser tab carries the person across signed in:
  their session rides in the fragment the way Supabase's own email links
  carry one (`#access_token=…&refresh_token=…&type=signpost`; the app's
  `detectSessionInUrl` reads it and clears it), only while the access
  token has two minutes and more to run, so neither side refreshes it on
  the way, and the old address's copy is cleared as the tab goes — or it
  would later hand over, or refresh, a token the new address has since
  rotated, and Supabase revokes the whole sign-in when a used refresh
  token comes back. **What is handed on is the page as it was opened,**
  read before the app's bundle runs: the old page's app starts while the
  picture is asked for and tidies its own address (a join code, a
  notification's screen), and a slow answer handed on the tidied page.
  **An email link's own sign-in is taken out of the old address before
  its app can read it, and travels whole**: read there, the reset link
  was kept, cleared from the address and handed on as a plain
  `type=signpost` sign-in, so a password reset never reached "set a new
  password" (`signpost.cjs` (t5), (t6) reproduced both). If the new
  address does not answer, the link goes back and the page opens on it
  again once (`signpost=stay`), and the old address's app takes it (t7). The
  app reads `?demo`, `#demo` and `/demo` as the word itself, never four
  letters inside a token (`isDemoUrl`). Only that exact host hops: a
  deploy preview, a branch deploy and localhost are other hosts and stay
  where they are. `netlify/functions/lib/signpost.mjs` names the two.
  **Exactly one site sends, and it is the old one.** The daily summary
  goes out from the old site, whose keys have sent every push and every
  summary there has been, and never from the app's own (`isAppSite`); a
  site that is neither — one site built from this repository on its own
  — sends, and a site without the keys says so and sends nothing (it was
  a 500). For a morning the signpost stood down regardless while the
  app's site held no keys; then for an hour it stood down whenever the
  app's site said it held them (an `armed` endpoint) — and on the day of
  the move it did hold them while its database address would not parse
  ("Failed to parse URL", read off its `resub`), so the summary would
  have gone out from nowhere. Holding a key is not sending with it. The
  relay is called by address (the database's `push_url`, the old site's)
  and answers there; a worker whose own site cannot repair a rotated
  subscription asks the signpost's `resub`, which answers that one
  origin across sites. The functions' `projectUrl` takes a bare host as
  https too. `scripts/business-card.py`'s `--site` default stays
  the OLD address — it is the printed code; never "correct" it.
  `website/site.config.json` names the app and the guide by relative address (`../`, `../install`) — the site lives inside the app's own deploy, so its Open Nosca can never point at an address that is not answering (for an hour it named the new site while that stood behind a login wall). The real
  domain, nosca.ie, is the app's own site's since 12 December (the next
  bullet).
  `scripts/e2e/signpost.cjs` plays a scanned card, a Home Screen app, a
  signed-in tab and an email link, and runs the summary on both sites.
- **nosca.ie is the app's address (12 December).** Netlify's DNS points
  nosca.ie and www.nosca.ie at the app's own site, and the card's host
  now hops to `https://nosca.ie` with the same probe of `/ready.png`; a
  Home Screen app is never moved, and `nosca.netlify.app` still serves
  the app and never hops. Four places name it and change together:
  index.html's hop, `PUBLIC_ORIGIN` (src/lib/native.js), and
  `APP_HOST`/`APP_HOSTS` in scripts/public-settings.mjs and in
  netlify/functions/lib/signpost.mjs; `signpost.cjs` (h3) fails when
  they disagree. Netlify hands a site with a domain that domain as its
  `URL`, so `isAppSite` knows the app's site by every host (nosca.ie,
  www, its Netlify name), or the summary and the sweep would run from
  both sites ((j5), (k2b), the sweep's node test). `resub` answers those
  origins and no other (q), and a build with no database forwards from
  every one of them to the first site (p8). Supabase's Site URL is to be
  `https://nosca.ie`, with `/**` redirect lines for nosca.ie,
  www.nosca.ie and both Netlify names (`supabase/email/README.md` Part
  8, the founder's to do).
- **The website is `website/`, shipped inside the same deploy at
  `/about/`.** Home, Product, Story and Partners, static pages built by
  `website/build.mjs` (plain Node, relative URLs; a page whose name
  starts with `_` is the kit and is not shipped); `npm run build` is
  `vite build && node website/build.mjs --out dist/about`, so a deploy
  that builds the app builds the site. Its pictures of the app are
  stills of the real app from a mock build (`website/assets`), its
  colours are the app's own (`website/src/css/palette.css`, written by
  `scripts/club-palette.py`), and its words say only what this file
  establishes — the name line is "From the Irish nascadh, linking."
  `website/BRIEF.md` is the founder's words for it, `API.md` the
  foundation's contract. It is reached from the app by **About Nosca**:
  a quiet line under Sign in on the landing page (`auth-about`) and the
  first row of Settings' Help & About (`settings-about`, found by
  "website", "story", "partners", "name"), both `openAbout()` — `/about/`
  in a new tab. `install.cjs` (a2), (f2).
  **The site is the morning sprint's of 5 December (PR #179) and the
  splash phones' colour to the top (#182), nothing else.** That
  afternoon's changes (#181, #183–#185: the phone motion, the beat clock,
  the serif headlines, the header key) were taken out at the founder's
  word that the morning's was better; a restore to 30 November (#186) was
  a misreading and was undone the same hour ("I said the morning was
  better I didn't say get rid of it"). Change the site only with a
  screenshot the founder has seen and said yes to.
  One change since, seen as a recording and said yes to: a scroll that
  stops on the seam between two beats of a scene glides on to the beat
  it was heading for (live.js `settle()`); anywhere else a scene rests
  where it was left. A CSS snap was tried and pulled every short scroll
  back to its beat. The founder asked the same evening for the opening's rings
  to go ("choppy") and the six sports to stop being skipped by one flick:
  the opening is one screen whose mark rises in on its own clock (no
  `data-pin`), and the six sports take a screen each (`--len:6`).
  **On a phone or a tablet nothing is pinned and nothing moves with the
  scroll (6 December, seen as a recording and said yes to).** The
  founder's iPhone recordings: "glitching so much and jumping around".
  `html.tap` (`(hover: none), (pointer: coarse)`, set in shell.html
  before the first paint) turns every scroll-driven and pinned rule off
  (they are under `html.glide:where(:not(.tap))`, no specificity added),
  so each scene stands in its at-rest layout, and **nothing arrived
  either (10 December; since 12 December a part arrives once on its own
  clock, below)**: from 6 December each piece played an entrance as
  it came on screen, and the founder found the page "jumpy and jittery
  and messy" scrolling up and down, worst in the story part, where the
  cast gold turned with the scroll and the finger and redrew its shadow
  every frame. On a phone every piece then stood where it was from the
  first paint (site.css 15e; `arrivals()` only tells the shell the
  script runs), and the gold is drawn once and stands still (index.js,
  `still || touch`); measured on a simulated iPhone, the gold changed 327
  times in six swipes and now never, and the 95th-percentile frame went
  from 33 ms to 17. `settle()` and `beats()` do nothing there, and a film
  plays only while it is on screen. Six sports on a phone
  plays as a film of its own (below). A computer is unchanged to the
  pixel. `website/tools/glide-check.cjs` knows the phone's mode.
  **The opening is a film one swipe plays (6 December, tried by the
  founder on the deploy preview of #193: "absolutely amazing … works so
  much better than what we had with the scrolling").** After a reference
  site whose scroll drives one camera move, a scroll-scrubbed image
  sequence on a sticky canvas was tried first and read "very shakey …
  low quality" on the iPhone; what shipped is a real `<video>`
  (`website/assets/film/open-p.mp4` 1080×1920 and `open-l.mp4`
  1920×1080, H.264, a drone move through dawn mist from Pexels 18309548,
  graded to the bottle green and gold, credited in
  `website/assets/film/CREDITS.md`; `website/tools/film/open-video.py`
  cuts them). The page opens on its first frame with the cast mark and
  NOSCA; the first move down (a swipe, which starts `play()` inside
  `touchend` so Low Power Mode plays it, a wheel, a scroll key, a tap on
  Scroll) holds the page and plays it, the proposition coming up on its
  own clock, and as it ends the page glides by itself to #product. While
  it plays no scroll skips it (the founder: a visitor who kept scrolling
  "missed the whole thing"), and there is no Skip key ("messy … I don't
  think we need it"; Escape on a keyboard). **Whatever the phone does with the film, the
  opening plays and then glides** (6 December, the founder on the iPhone:
  "the second that I press it, it just skips through all of it … no
  matter what size scroll I do … it just starts playing the video until
  the video is done, and then it pushes up the next screen"). A tap on
  Scroll played the film where a swipe did not: Low Power Mode and Low
  Data Mode refuse a film started by anything but a tap, and a refused
  film let every line up at once and the page go. Now a film that is
  refused, or has not started 2.5 s after the swipe (Safari fetches
  nothing for `preload`; it is warmed as the page opens, muted and
  unseen, where the phone allows), plays as **the still film**
  (`stillFilm`, `.is-still`): the page stays held, the first frame pushes
  slowly in as the drone does, the lines come up on their own clock, the
  last frame's sunrise comes up over it, and the page glides on at 8.6 s.
  A film that stalls once begun, or runs past 20 s, glides on too.
  **The phones on the site read the visitor's own time again** (live.js
  `clocks()`; the founder: "not synced with my phone time like they used
  to be"): switched to 9:41 for a day from 5 December because the time
  jumped on phones in the first screen, and no phone stands there since
  the opening became a film. Reduce Motion, Save-Data and no script: the
  still with every line. `website/src/js/index.js`.
  **The six sports on a phone or a tablet play as a film (6 December, a
  preview; the founder of the part at rest: "it only shows golf").** On
  `html.tap` the part is one screen (title, the six names, two phones),
  never pinned; as it holds the middle of the screen it plays the six by
  itself, 2.6 s a sport, round again, pausing as it leaves and carrying
  on where it was: the sport's own ground comes up over the last, its
  name lights while the other five stay readable at .46, both phones
  turn to that sport. One CSS animation a piece on a 15.6 s cycle,
  opacity only (index.css, "the six play as a film"); `index.js` only
  says when it may play (`.is-film` as it nears, which lays out and asks
  for the other five grounds, `.is-run` while on screen) and plays a
  ground's loop only while it can be seen. The desk's scene is unchanged
  to the pixel. Reduce Motion: the part at rest; Save-Data or no script:
  the one screen with golf and every name. The same preview cut the
  home page's paragraphs to one short line each (the founder: "get rid
  of some of the bulky text").
  **The home page explains itself (7 December, the founder's refinement
  brief: "make it more intuitive … REFINE, CLARIFY AND STRENGTHEN. DO NOT
  REINVENT").** The film, the four beats and the six sports are untouched.
  The opening's line under the proposition says what Nosca holds
  (lessons, video, drills and bookings); each role carries what it gains;
  **Moving from WhatsApp** (`#whatsapp`, after the roles) is the import's
  own three steps and its own privacy lines, one phone of its first page —
  the one place the home page names WhatsApp (glide-check holds it,
  replacing "the home page names no import"); the name's part says what
  Nosca does and "Made in Ireland. Tested with over 1,500 automated checks
  before every release."; the pilot carries three steps to start and
  **Who pays**, only what DECISIONS.md decided (coaches subscribe, players
  and parents free) and no price — the founding coaches' price is left
  off until the founder confirms it. **Why it matters** (`#why`, after the
  six sports) is three published findings beside the part of Nosca each
  speaks to, sourced under each (57% of feedback kept, Januario et al.
  2016; written exercises done twice as consistently, Schneiders et al.
  1998; 87% against 48% recall with drawings on clips, Smith et al. 2022):
  never a participation figure (the founder: "doesn't really encourage
  people to use our product"), never a number that is not traced to its
  source, and nothing that says a study tested Nosca. **On a phone the
  app's four beats are one screen that plays them as a film** (`.app.
  is-film`, index.js: a line filling under each name, a tap on a name or
  the phone to move on, a link to a beat landing on the part with it
  showing), as the six sports do; the founder found the four phones down
  the page "jumpy and messy … a bit hard to follow". A desk is unchanged.
  **The app's films are played at a person's pace, and no finger is drawn
  (9 and 11 December).** The founder, 9 December: "things are clicked in
  a very robotic manner and it is very orderly, and things are also
  clicked very, very, very fast". A tap lasted three hundredths of a
  second, with under a second between taps. So the hand looks at each
  screen before it taps (1 to 1.5 s) and longer at what the tap brought,
  and a pen stroke takes three quarters of a second (demos.cjs,
  feed-demo.cjs). For two days a soft disc (`TOUCH`) showed where the
  finger came down; the founder, 11 December: "I don't really like that
  you can see a shadow of where the finger is pointing. It just looks
  tacky and cheap." It is gone, and the four films were taken again from
  that day's app. The phone's film (`DWELL` in index.js) follows the
  films' lengths: refilm, then set it. **The story names the
  founder in one modest clause** ("founded in 2026 by Fionn Breathnach,
  at fifteen, alongside his studies"): he asked for it less
  self-glorifying and more eloquent, so no "third business" and no
  "secondary school student" unless he asks again. The site's words are
  full, established sentences — never a clipped slogan ("Every lesson,
  kept." read as machine-written to him and came out on 8 December).
  **The premium rebuild (10 December, live).** The founder, of the site,
  after the Premium Design Directive: "absolutely no visual improvement
  … It's not premium yet. There's no more dynamics". A restyle that only
  took things away, with white grounds and smaller headings, was
  rejected as bland and reverted: "you made the colors more bland … you
  made the text smaller". Premium here means rich, not empty: the
  directive's §4 techniques, in a mix of two mock-ups he saw
  (scratchpad `directions/` A and B).
  - **The opening is the film of 6 December again (11 December).** For a
    day it was a deep green stage with the cast gold rings large and lit
    (WebGL on a computer). The founder: "The huge rings, I'm not sure I'm
    loving it", then "I actually really liked the first section of the
    old about page. Maybe just bring that whole thing back exactly as it
    was. It was much more fluid, more dynamic and it even had a scroll
    note so people knew to scroll."
    - Section 1 (`#top`, `.op`) is 5b0d7b3's to the rule: the film's
      first frame, with the small cast-gold mark over NOSCA.
    - The lines come at 1.3, 2.2 and 3.1 s, the line under them at
      4.4 s, the month at 5.5 s, and the Scroll note (`op__cue`) stands
      at its foot.
    - The first move down, or a tap on Scroll or anywhere on the stage,
      plays the film and glides on to #product.
    - Only its type is the page's: Fraunces in sentence case at the old
      sizes, Scroll in sentence case, and the spaced capitals calmer
      (.24em, the wordmark .42em).
    - The lit stage's pictures and `tools/gold-stage.cjs` are gone.
      film-check's Scroll checks (19) hold it.
  - **Every other part** alternates warm ivory (#F4F1E8) and the deep
    green. Each has ONE monumental Fraunces headline in sentence case
    (52–68px on a phone, 96–152px on a computer). Full-width photographs
    sit behind the parts: golf mist behind the app's phone, which is the
    page's one overlap; the riding school behind the roles; the sculler
    behind privacy.
  - **The phones** have a titanium edge and a two-layer shadow.
  - **The header** is the one frosted glass.
  - **No ornament:** no tracked capitals but "Open to all coaches", no
    counters, arrows or gold lines over headlines. Features matches.
  - **The app's pictures** were retaken from the app as it was on 10
    December (56 stills and the four films), and again from the Pavilion
    build on 12 December, every file name and size kept (`shoot.cjs`
    now measures the Diary's scroll rather than a fixed 150; `DWELL`
    follows the new films' lengths).
  - **Checks:** glide-check passes 73 of 75; main's build passed 70.
    film-check passes 17 of 17; its Skip and refused-film checks were
    brought to the 6 December behaviour.
  - **Words:** the second research line now says "in writing as well as
    aloud", which is what the study compared, and "Januário" carries its
    accent.
  - **Going live:** the founder, the same night: "you don't need to do
    preview of anything I give you permission to go live straight away
    PR and merge". So this went live on passing checks, with no preview
    round.
  - **The About page arrives, and ends at sunrise (12 December).** The
    founder, 11 December: "the dynamics are just not there whatsoever on
    the About page". Phones jittered when things moved with the scroll
    (6 December) and when the gold redrew itself (10 December), so no
    motion depends on where the page is.
    - **On a phone a part arrives once, on its own clock** (`data-rv`,
      live.js `reveals`, site.css 15f): a headline's words rise out of
      their own lines (`data-words`, `riseWords` in build.mjs), a
      photograph comes up out of the dark, the phones fan out, the steps
      come down their gold thread, the printed cards are dealt.
      Transform and opacity only, each inside 1.6 s, filling
      `backwards`, the distances written into the keyframes and never a
      `var()`. `.rv-in` as a piece comes on at the screen's foot, never
      above it (at −12% the page's last lines never arrived); `.rv-done`
      for one the page went past, so a scroll back up sets nothing
      moving. No script, Reduce Motion or `tap-safe`: every piece
      stands. A desk keeps its scroll-driven version.
    - **The light over the story's gold** is nine pictures of a lamp's
      light (`tools/shine.py`, from cast-mark.py's `glints`) faded one
      after another over the still, every seven seconds while on screen
      (`ambient`): never a film, whose green decoded darker than the
      page.
    - The close is the opening film's last frame (`.foot--sky`), and the
      phones' band is brushed titanium. glide-check 79 of 79, film-check
      19 of 19, the p95 frame 17 ms as before.
- **Away is a span of days on the coach's hours, and no diary offers a
  time on them.** Settings › Away (`settings-away`, a coach only, found
  by "holiday", "vacation", "off", "closed"; its `sub` the next span
  ahead, nothing when none) opens `AwayScreen` (route `away`): the
  spans ahead as a boxed list of `SwipeRow`s — "Mon 20 Oct – Sun 26
  Oct", under it the days and "3 lessons booked" in the caution colour
  with **Call off** beside it, which opens the call-off sheet on the
  first of those days — and **Add days away** (`away-add`), which
  unfolds From and To as two rows reading the day the app's way with
  the phone's picker over them (`away-from`, `away-to`), and **Add**
  (`away-save`). It rides on `availability.away` as `[{ from, to }]`
  ISO days beside `days`, `slots` and `blocked`, so a player reads it
  through `coach_availability()` with no new column, no SQL and no
  mock change; `awayDays()` turns the spans into the set of days,
  `awayRangeDays()` a span into its days. Both diaries honour it: the
  month grid strikes an away day through and counts it as nothing
  open, the List view's box for the day leads with an Away row (a
  coach still sees what was booked before they marked it, a player
  sees the row and their own booked lesson under it, "no lessons" only
  when there is none), the coach's selected day reads Away · "2
  lessons still booked" with Edit (`cal-away`) and no free times, a
  player's reads "Niamh is away". A parent booking for a child reads
  the child's coach's. PGA Coach's Blocked Times, FreshLearn's days
  off; before this a holiday meant emptying each day by hand and a
  player could ask for a lesson in the middle of it.
  `scripts/e2e/away.cjs`.
- **A coach's own note on a player.** **Notes** is a row at the foot
  of the player file (`player-notes`, between Progress and Recurring
  lessons), its value the note's first line; the sheet
  (`PlayerNoteBody`, `player-note`: Notes · Cian Murphy · Private, one
  `VoiceArea`, Save asleep until something changed, `player-note-save`)
  reads and writes the whole of it. It rides on the coach's own
  `preferences.player_notes` (jsonb keyed by the player's id, through
  `savePrefs`), so the player never reads it and it follows the coach
  to another phone; a project without the column keeps it on the
  device (`nosca.notes.<uid>`, the way the board's layout is kept) and
  still says Saved (`saveNote` in Nosca). Clearing the field and saving
  takes it off. SportMember, BridgeAthletic and TrainingPeaks all carry
  a private note only the writing coach sees. `scripts/e2e/notes.cjs`.
- **A player logs a practice of their own, in words.** **Log a
  practice** sits under the Drills tab's list (`drills-log-practice`,
  drills or none — a player practises either way), for a player with a
  coach and a junior alike, never a parent; it opens the app's sheet
  (`PracticeLogBody`, `practice-log`: Practice · Today, the sport's
  areas as tiles with a tap per area — `practice-focus` — a note with
  dictation, Save asleep until there is something to save,
  `practice-save`) and writes one `lessons` row of the player's own
  through `logPractice`: `kind = 'practice'`, `sent_by` them,
  addressed to their coach, the areas joined with " · " the log's way,
  no file and no line in the thread. It reads **Practice** in their
  list and feed and on the coach's archive; `trg_lessons_notify` tells
  the coach once, "Cian practised" · the areas, kind `practice`,
  landing on the coach's page for it (Sent by Cian Murphy, the note);
  it never joins To review (`!l.practice`) — there is no clip to mark
  up — but **Reply** stands on the coach's page for it as on a sent
  clip, which is Tennispreneur's coach comment on a journal entry.
  Progress keeps the lesson count to the lessons and carries
  **Practice** apart (`data-progress="practice"`: the sessions, the
  last day, the areas most worked on), on both sides and in the
  season report. The `lessons_kind_check` constraint is replaced to
  admit 'practice' where a project still has the first one; until the
  founder re-runs the SQL, Save says logging a practice isn't available yet.
  Tennispreneur's whole product is a player's journal the coach reads
  and comments on; Ace It carries a practice log with a coach
  dashboard. `scripts/e2e/practice.cjs`; behaviour.sql 8e.
- **A WhatsApp chat comes in as dated lessons: built, and off until the
  founder switches it on (28 November).** The founder, 28 November: "The
  WhatsApp import, do it." `docs/import/SPEC.md` is the whole of it
  (revision 2: three designs, a judge, and two critics, one for privacy
  and safeguarding, one for correctness). What a later session keeps:
  - **Code decides every fact; the model only labels.** The phone reads
    the export (`src/lib/chatImport/`).
    - `source`: one .zip, one .txt, or a .txt and its loose files. It
      checks what is inside, never a name; a zip is read an entry at a
      time.
    - `whatsapp`: the parser, for iPhone and Android. Each message's day
      comes from the header's own digits. A group chat is told by
      WhatsApp's own system lines, never by counting authors, and is
      read like any other (29 November, below).
    - `days`: one calendar day is one proposed lesson. The coach's lines
      are cut into numbered segments.
    - `plan`: what a sorted day becomes, ticked or not, and why.
    - `job`: the sort, the review and the upload.
    Only the coach's own words leave the phone, one day at a time. They
    are scrubbed first of the names Nosca knows, numbers, links, places,
    and the common health and payment words. They go to
    `netlify/functions/lesson-import.mjs`, which answers three things:
    the kind of day (lesson, practice, recap, unsure, chat), which of the
    sport's areas the words support, and which numbered lines carry the
    coaching. The note is built on the phone from the coach's exact
    words, and nothing the model answers is stored as text. No file, no
    file name and no other person's words is ever sent. Nothing is
    written until the person ticks it, and an unsure day starts unticked.
  - **A recap's files join the lesson it recaps, as its lines do (28
    November, the launch).** The founder asked for "the videos and media
    from that date": a clip the coach sends the morning after is that
    lesson's. The recap day still reads Left out ("Recap · added to Thu
    13 Mar"); its chosen lines join the lesson's note and its files the
    lesson's files, each by its own day's default — the coach's ticked,
    the player's side's and a screenshot not, a recap being neither a
    lesson nor a practice day — naming the day it was sent ("Fri 14 Mar
    · 9:06 am · Niamh"), following the lesson's tick and ticked in one
    place, the lesson's, on either day's page. A file the lesson already
    has comes in once: the upload's hash check and `import_lessons`'
    `import_hash` both skip it. import.cjs (w10), (w11).
  - **The opening page is the app's own (28 November, the launch).** The
    founder asked for it "very professional, very classy", and to say how
    the chat is kept safe. Under the serif title:
    - the three steps on the lessons' Lares card (`import-how`): Export
      the chat from WhatsApp · Nosca sorts it into lessons · Tick the ones
      to keep;
    - Privacy and security, six plain lines on the sky card
      (`import-safe`): the chat is read on your phone; only the coach's
      words go to the AI ("your words" to a coach), the names Nosca knows,
      numbers and links taken out first; videos, photos and voice notes
      never go to the AI; nothing is added until you tick it; nobody else
      sees it until it is finished; it can be removed at any time — and
      Privacy Policy under it (`import-start-privacy`). Each is a fact of
      the code; a line that stops being true comes off;
    - In WhatsApp, iPhone · Android (`import-platform`), the steps on the
      gold card (`import-steps`), Android's three dots drawn in the
      sentence as the Home Screen guide draws them;
    - Choose file (`import-choose`), the one deep key, held at the foot
      (`import-foot`) under a fade while the page scrolls; a refusal is
      the red line under it. The coach's Imports from players is a white
      group at the end. While an import runs or waits, its box is the
      page. import.cjs (v) at 390 and 320.
  - **Sorting never loses a day.** Per part, two whole calls, then each
    half once, then "Not sorted": the day stays a row, unticked, its
    words and files there to open and tick by hand.
    - Retry sends a not-sorted day again. A part's spent calls are kept
      in the manifest so a reload never bills it twice; the person's tap
      lets the spent calls of a part with no answer go. It sent nothing
      for a round and the day went straight back to Not sorted.
    - The phone gives a sort request up at `IMPORT_FETCH_MS` (30 s, in
      `useNoscaData`: past Netlify's 26-second ceiling) and reads it as
      busy. A stalled mobile connection held one of the three places in
      the queue for as long as the browser kept the socket.
    - The function's own timeout is `min(NOSCA_IMPORT_TIMEOUT_MS or 7000,
      NOSCA_FN_LIMIT_MS or 10000, less what it has spent and 1,500)`, so
      it answers inside Netlify's 10 seconds. If support raises the limit
      to 26, set both from the measured p95.
    import.cjs (o2), (o5), (o6).
  - **The legal words are filled in, on one switch.** `IMPORT_LEGAL`
    holds the region (the United States, Netlify Functions' default) and
    Anthropic's retention for the API: deleted within 30 days unless
    flagged under its usage policy or kept longer by law, Anthropic a
    processor under its data processing agreement with the European
    Commission's standard contractual clauses. `withImportLegal` shows the
    Import paragraph in Privacy and Messaging, the Terms' Import section
    (took part and may share it, nothing added until ticked, marked as
    imported, who may remove) and Data & permissions' line (only the
    lessons chosen and their files, nothing of the chat). Empty
    `IMPORT_LEGAL` and the import's words leave every page at once. It is
    a draft for legal review. import.cjs (v8), (v10), (v11).
  - **Held until done.** Lessons are written newest first, in waves
    (`import_lessons`), each the moment its last file is up. Files go
    under `import/<batch uuid>/<uuid>.<ext>`.
    - A restrictive policy hides them from everyone but the importer
      until the batch is done. Then the other side is told once
      (`lesson_imports_notify`).
    - `netlify/functions/import-sweep.mjs` runs hourly. It deletes every
      file under an import folder that no `lesson_media` row names, and
      finishes a batch left idle for seven days.
    - `trg_import_guard` on `lessons` and `lesson_media` makes a client's
      media row name a path in its writer's own folder. Re-running the
      SQL closes that hole for every user, import or not.
  - **Who.**
    - A coach imports for a player on their roster.
    - A player or a parent imports only once their coach has switched
      on Imports from players (`import-allow`). Their imports read
      "Imported by Orla" wherever a lesson's facts are printed.
    - A junior imports nothing. A junior's lessons come in with no note
      unless lines are added by hand.
    - The ways in: Settings › Import (`settings-import`), the player
      file's Import row (`player-import`), and a player's empty Lessons
      (`lessons-import`).
  - **The gate is `canImport` and `importReady`, both.**
    - The hook probes the SQL (`import_targets`; PGRST202 means no) and
      asks the function's GET once for `{ ready }`. It answers true only
      when the site has `ANTHROPIC_API_KEY`, the database's address and
      its service key.
    - Until both say yes, no row, door, key or banner is drawn anywhere,
      and nothing toasts. `ImportScreen` is never routed in the harness.
    - `ANTHROPIC_API_KEY` lives in Netlify's Functions scope only, never
      as a `VITE_` variable. The build stops if `sk-ant-` or the SDK
      reaches the bundle (`NEVER_SHIPPED` in vite.config.js).
    - `lesson_imports` is in the publication with a realtime channel of
      its own, opened once the probe finds the table. No client can read
      `import_usage`, so it is not published.
    - `taxonomy.js` is the one copy of the sports' areas. `npm run check`
      fails when the SQL's `import_areas` drifts from it
      (`scripts/import-areas-sql.mjs`).
    - Sync says "Importing · wait or stop it first" rather than reload
      over a running import (`importBusy`).
  - **Switch-on is the founder's** (the spec's "What only the founder
    can do"):
    - four real exports and 30–50 judged days;
    - a DPIA, the legitimate-interests assessment and the privacy
      paragraph;
    - Anthropic's DPA and Netlify's;
    - a dedicated key with a spend limit, and zero data retention asked
      for;
    - the Supabase plan: Pro before the first real import;
    - the key on both sites;
    - the SQL re-run;
    - the product calls confirmed.
  `scripts/e2e/import.cjs`; behaviour.sql 8i.
- **A sent clip is answered, and the player sees where it stands.**
  The coach's reply in words lives on the clip: **Reply** is the one
  action (the accent) on the coach's page for a sent clip, with Set
  drills and Message beside it and no Log — there is no lesson there to
  log again. It opens the app's sheet (`ClipReplyBody`, `clip-reply`,
  `clip-reply-sheet`, `clip-reply-send`: Reply · To Cian Murphy ·
  Chipping, a `VoiceArea`, Send asleep until there are words) and
  writes one `messages` row with `lesson_id` through `sendMessage`, so
  the line sits in the thread tied to the clip and on both lesson pages
  under the player's question (`lesson-reply`: "Replied · Tue 6 Oct"
  for the coach, "Niamh · Tue 6 Oct" for the player; `clipReplies()`
  reads the threads, nothing is stored twice). `trg_messages_notify`
  tells the player "Niamh Byrne replied" with the words, landing on the
  clip — a junior too, the clip is their own — and a junior's adults
  "Niamh Byrne replied to Saoirse" on the thread; and the player's own
  "Sent a clip" line no longer tells the coach a second time (the clip
  itself did). On the player's side the clip reads **Waiting on Niamh**
  (`clip-standing`, under the tags) until the coach's words or their
  take land — a file under any folder but the sender's own is the
  coach's, which is why `lessonMedia` items carry `path` — and the line
  goes the moment either does. V1 Golf shows Sent · Accepted · Completed
  on the athlete's list; Skillest and CoachNow send words back with the
  video. A line in a thread that carries a clip is drawn as a card with
  the clip's poster (`ClipCard`, the same `Poster` as a lesson row,
  asked for once as the card mounts through `liveThread.needFor`), on
  the player's line and the coach's reply alike. The coach's `clesson:`
  route falls back to the lesson's own `who` when it is opened with no
  name (the thread's card, the bell), so the page still reads Sent by
  Cian. `scripts/e2e/clip-reply.cjs`; behaviour.sql 8d.
- **Lessons go into the phone's calendar from Settings › Add to phone calendar.**
  The row (`settings-calendar`, found by "ical", "export", "sync"; it
  read "Calendar" until the coach's Diary Manage sheet named the same
  thing "Add to phone calendar" — one name per thing)
  carries the count of confirmed bookings ahead and is not there when
  there are none — never a nought. A tap hands out one iCalendar file
  (`icsOf`, `shareTextFile`: the share sheet where there is one, else a
  download that says Saved): a VEVENT per booking in floating local
  time, the booking's id as the UID so a second import updates rather
  than doubles, named for the other person — the coach's "Lesson · Cian
  Murphy" or the group, a player's "Lesson · Niamh Byrne" with the
  coach's club as the location, a parent's "Lesson · Saoirse · Niamh
  Byrne" (`calendarEvents` in Nosca, off `liveBookingRows`). Nothing
  requested and nothing past goes in. TeamSnap and CoachIQ sync a
  calendar from a server; this is the same thing with no server and no
  account on anyone's calendar. Both sides have the one row, so no
  per-booking control was added to the coach's peek alone.
  `scripts/e2e/calendar.cjs`.
- **Seen sits under the last line a person sent, once the other side
  has opened the thread.** `messages.readAt` from the hook; the Thread
  finds the newest line of mine (`seenKey`) and its time line reads
  `3:56 pm · Seen` (`msg-seen`) only when that line is read — a newer
  line nobody has opened says nothing, like a messenger's. The phone's
  own convention, and what CoachNow's read receipts give a coach. No
  other read signal joins it: the list keeps its dot, the tab bar its
  number. The line Seen sits under always ends a run (below).
  `messaging.cjs` (k).
- **A thread is drawn in runs.** Consecutive lines from one person
  within five minutes of the run's first line (`RUN_MS`, `runsOf`) sit
  `SPACE.knit` apart, with the time and the tail (the 8px corner on the
  sender's side) on the last bubble only; between runs the air is
  `SPACE.tight`. A run is keyed on the sender's id (`who`, from
  `senderId`), never on the side: in a junior's thread the coach and
  two adults are all "not me", and a run by side would fold a parent's
  line under the coach's tail. A parent's label is on every bubble of a
  parent's run, so no line of hers can read as the child's, and it
  names her wherever her row can be read — the coach reads a junior's
  guardians (`data.people`, `my_players_guardian_ids`), so it says
  "Orla · parent" where it said "Parent". A line whose sender was its
  own row's coach (`fromCoach`) is a coach's line whoever coaches the
  player now — a child's former coach, readable through a sibling, read
  "Niamh · parent" for a round of review. A day divider ends a run; a
  line carrying a clip sits inside one; a coach's broadcast lines are
  the coach's lines; the harness thread runs too. Every line was its
  own bubble with its own time and tail, so three quick lines from a
  coach read as three messages and half the thread was timestamps.
  `ThreadBubble` is a top-level component: defined inside `Thread` it
  was a new component on every render, and every keystroke in the
  composer remounted every line. Signal keys a group on the author and
  the day within three minutes and hides the time on all but the last;
  Telegram joins a run within five minutes, one sender in a group.
  `scripts/e2e/thread-runs.cjs`.
- **Progress is a player's journey read off the lessons, the same
  screen on both sides, and it stores nothing.** `ProgressScreen`
  (route `progress` for your own, `progress:<id>` for a player's) is
  reached from the first foot row of the coach's player file
  (`player-progress`) and from the level under the name on that file
  (`player-level`, 24 November: "HI 18.4" in the sub grey with a
  chevron after it, 44 to a finger without moving a pixel; no level, no
  door; the file's four keys and its last five lessons as they were —
  `progress.cjs` (g2)–(g7)), from the profile pill's switcher for a
  player (`sheet-progress`), and from the child's screen for a parent
  (`kid-progress`). `progressOf()` reads the lessons: the level over
  time as one hand-drawn SVG line (`LevelLine`) where the sport's stage
  is a number (HI, WTN, a padel level — the number behind the stage tag
  on each lesson, first and last labelled), or the ladder with the
  steps reached ticked and the current one carrying "since" its first
  lesson where the stage is a name (the tennis balls, J15, the ball
  dot, the Pony Club tests — golf shows both when both are there);
  what was worked on as counts with a bar, split on the " · " the log
  joined; the last six months as columns (`MonthBars`); **attendance
  off the coach's registers** (`data-progress="attendance"`: "7 of 8
  lessons" and the percentage, a disc per register — the accent with a
  tick for there, a red ring with a cross for missed — newest last, and
  "Missed · Sat 12 Sep" naming the last three; the hook's
  `registerDays` carries each register's day beside `registers`, and
  `attendanceOf(pid)` in the progress route reads both; the season
  report carries the same line; no section where no register was
  taken — what TennisLocker gives a parent, read here by all three
  sides); drills done of set. With no lessons it says "No lessons yet"
  and draws nothing.
  Nothing is asked and no SQL: it is what TennisLocker draws for the
  parents and the golf apps chart as the handicap, and perceived
  progress is most of why a paying client stays. The calendar's `today`
  is a 1-based month and a day with the year beside it, never a Date —
  `progressToday()` turns it into one. `scripts/e2e/progress.cjs`
  walks the coach, the player, a parent on a child, a player with
  nothing and a tennis ladder.
- **A season report is Progress as one page for the share sheet.**
  `shareSeasonReport()` at the foot of `ProgressScreen` ("Share a
  report", `progress-report`) writes `seasonReportHtml()` — the lesson
  log's own style: the player, the span of the lessons and the coach;
  the level then and now (or the ladder's steps reached); the lessons
  by month; what was worked on; the drills set and done; the coach's
  tips; every lesson with the first line of its note — and hands it
  out through `shareHtmlFile()`, the share-or-download path the lesson
  log uses too. The coach's names the coach, a player's names their
  coach, a parent's is the child's under the child's name (the child
  comes from `data.dependants`, which knows the child's coach; the
  roster's row for the same child does not). It is what TennisLocker
  sells to parents as an evaluation at the end of a term. Nothing in
  it is invented; a section with nothing to say is left out.
  `progress.cjs` (f2)–(f4), (i2), (l2) read the file back.
- **The feed's header is one row, and nothing in it overlaps.** The
  List · Feed switch top left and the header's pill top right were two
  absolutely placed boxes, the switch a fixed 172 wide; on a home whose
  pill carried a longer first name the pill sat over the word Feed.
  They are one flex row now — the switch takes what is left, never
  wider than 172 nor narrower than 108, the pill never shrinks — with
  the row letting taps through to the picture and only the controls
  taking them. `progress.cjs` (m2) measures it on a junior's home.
- **A boxed row carries no hairline of its own.** Inside `.nsc-list`
  the box is the edge; a row that also drew its 0.5px foot rule
  (`DayRow` on the home with `last={false}`, the bell's `Line` and
  `Ask`) put a dark line inside every box, visible on the coach's home
  and the alerts. Pass `last`, or leave the rule off.
- **A drill carries a day, and the day comes from the next lesson.**
  `drills.due` is one date column (`alter table … add column if not
  exists`). The Set-drills sheet (`AssignBody`) carries a **By** row
  (`assign-due`, the second Settings shape) above Set, offering No day,
  Next lesson · `Thu 8 Oct`, Tomorrow, In a week and In two weeks
  (`dueOptions`), each a named day and never a native value; it opens
  on the player's next booked lesson (`nextLessonIsoFor`, read off
  `data.bookings`), because a drill is practice for the next lesson
  and a coach should not have to say so. `assignDrills(playerId,
  titles, due)` sends the day only when the column exists: the hook
  probes `drills.due` once (`drillsDue`) and the sheet shows no By row
  until the SQL has been re-run, so a drill still saves. The player's
  Drills screen (`PlayerPractice`) orders the dated ones first, soonest
  first, then the undated, done last, and each dated row carries one
  grey line — "By Thu 8 Oct", "By today", or "Was by Thu 1 Oct" in the
  warning colour once the day has gone (`dueLine`). The notification
  that sets it reads "Gate drill · by Thu 8 Oct" (`trg_drills_notify`),
  and `remind_due_drills()` writes "Gate drill due today" once per
  drill per day, at the hour the player chose (two bullets on;
  `nosca-drill-reminders` on pg_cron, hourly; the status row's
  `drill_reminders` says whether the extension is on). Skillest attaches a due date to a
  follow-up drill; nothing else in the field does, and a dated drill is
  what brings a player back between lessons. `scripts/e2e/drills-due.cjs`
  walks the coach, the player and a project without the column.
- **The evening before a lesson, everyone is reminded once.**
  `remind_bookings(p_hour)` runs on pg_cron every hour beside the
  drills' job (`nosca-lesson-reminders`) and acts at six in the
  evening by Ireland's clock: for every confirmed booking tomorrow the
  player is told "Lesson tomorrow · 10:00 am" with the coach's name
  (kind `booking`, landing on the Diary), a junior's adults "Ellie's
  lesson tomorrow · 10:00 am" (landing on Family), and the coach once,
  "3 lessons tomorrow", private and group together. A requested
  booking is not a lesson yet and says nothing; the notification
  carries the booking (`data.remind`) so a second run of the same
  evening adds nothing. Nothing is asked of anyone and nothing lives
  on the phone: the database sends it, the bell already draws it, and
  the status row's `lesson_reminders` says whether pg_cron is on. The
  day before is what the field does (TeamSnap's days-before notice,
  CoachAccountable's day-before mail with a second half an hour out —
  one is enough here). behaviour.sql 8c counts it.
- **The Drills tab is what is to do; All drills is the record.**
  `PlayerPractice` shows every drill not yet done, every drill from the
  last day drills were set (so a set reads whole once it is ticked
  off), and anything ticked this sitting (`justDone`, kept) — a drill
  never vanishes under the thumb. Under the list, "All N drills"
  (`drills-all`) opens `PlayerDrillLibrary` (route `drillsAll`; Settings
  › Drills carries the count and opens it too): every drill ever set
  under the day it was set (`setDayOf` on `createdAt` — Today ·
  Yesterday · `Thu 1 Oct`, newest day first), done ones ticked and
  struck, a search above eight, and the same `DrillRow` on both screens
  so a drill looks the same wherever it is read; a tap there toggles it
  for real. The founder asked for a library of past drills and when
  they were given, easy to reach and plain. `scripts/e2e/drill-library.cjs`.
- **The day's reminder arrives at the hour the person chose.**
  `preferences.reminder_time` (a `time`, on the hour; null is eight in
  the morning; Ireland's clock). `remind_due_drills(p_hour)` runs on
  pg_cron every hour (`0 * * * *`) and says a drill due today once, in
  the player's own hour — the zero-argument version is dropped first,
  because `create or replace` cannot change a signature and a second
  overload is what the job would have gone on calling. Set from the
  Reminder row at the foot of the Drills tab (`drills-reminder`, a
  `FilterRow` in a `Card`, there once the first drills land) and from
  Settings › Notifications › Reminder (`settings-reminder`, the second
  shape, 6:00 am to 9:00 pm); a coach is offered it only when they take lessons
  themselves. The database sends it, so nothing lives on the phone: the
  hook probes the column once (`reminderOn`) and until the SQL has been
  re-run no row is offered anywhere — a setting that stores nothing is
  worse than none. It is not asked at sign-up; nothing joins that flow.
  `supabase/test/run.sh` now adds up a FAIL from the upgrade-path run
  of behaviour.sql as well — one printed under a `uniq -c` count for a
  day and was never counted.
- **Ask for a rating answers on the burst, and the player is told.**
  The Logged burst's button (`PublishedBurst`, `data-ask`) marks the
  lesson (`requestRating`, `.select()` proving the row changed) and
  turns into **Asked** with a tick; a refused write is said on the burst
  in red with **Try again** under it; once asked, with nothing else to
  offer, the burst clears itself. Its only word back used to be a toast
  drawn under the burst (the toast was layer 50, the burst 70), so the
  coach tapped and saw nothing happen — the founder reported it dead.
  The toast now sits above every layer (90). A `rating_requested` that
  flips true on a logged lesson fires `trg_lessons_rating_notify`:
  "<Coach> asked for a rating", the focus as the body, kind `rating`,
  landing on the lesson (each attendee, for a group); the mock's
  `onRatingAsk` says the same. The lesson page's "<Coach> asked for a
  rating" line goes to the coach's profile, where the review is left
  for real (`submitReview`, one per player per coach); the `rate` sheet
  (`RateLesson`) is the harness's sketch and writes nothing, so no live
  path opens it. `scripts/e2e/rating.cjs` walks both sides and a project
  whose lessons table has no `rating_requested` column.
- **One face per person, everywhere.** `FaceCtx` (provided by Nosca)
  is a lookup by name over every profile row the person can read —
  `data.people` from the hook: their players, their coach, their
  family, their children's coaches, their juniors' guardians — then
  the roster, the family, `data.coach` (the coach's own row: name,
  sport, picture, bio, club) under `myCoachName`, and me; `Avatar`
  falls back to it whenever it is not handed a `src`, so a person's
  photo is the same disc on the home rows, the roster, Chat, the bell,
  the register, the switcher's coach rows and the pill. Half the
  surfaces drew a photo and half drew initials for the same person,
  which read as two people. For a long time the coach was looked for
  under a `data.coach` the hook never gave and the harness's coach
  name, so a coach's picture was initials on every player surface —
  the founder reported it; `scripts/e2e/faces.cjs` walks the player,
  a junior, a parent on a child's coach, and the coach's roster. A
  picture that will not load (removed, renamed, no network) is
  initials, never the browser's broken-picture glyph in a disc
  (`onError` in `Avatar`); the mock's `db.failPublic` plays that.
- **There is no player home page besides the feed.** `PlayerHome` (next
  lesson, tip, coming up, recent lessons) is no longer routed; the
  founder asked for Home and Lessons to be one thing. Booking lives in
  the Diary, the tip on the lesson and the player file, the coach in
  the profile pill's switcher.
- **The player's side is the coach's object (28 November, the render of
  the player's, the parent's and the junior's side).** The founder: "everything
  upgraded … luxurious, classy, premium … have me stunned". Judged at 390 and
  320 against the study (one hero surface a screen, one deep key, one left
  edge, whitespace between blocks):
  - **The next lesson is the deep card on every side.** `NextLessonCard` —
    the business card's deep green (`deepOf`), the pinstripe corner
    (`CardFoil strong`), "Next · Today" or the day in the light foil over the
    time in the serif at 36 — stands over a player's and a junior's own
    Lessons list (`lessons-next`, `myNextLesson`: their own confirmed lesson
    not yet begun; a parent's is on the child's screen) and heads the child's
    screen (`kid-next`); a tap lands on that day in the Diary (`landOnDay`),
    where the lesson's own block and its Cancel · Reschedule are, as a
    booking's notice does. Who it is with is said elsewhere on the screen, so
    the card says the time and the day alone.
  - **The child's screen** (`FamilyKid`): the card, then Book a lesson ·
    Message coach, then Drills as a value on the card's row, then the lessons
    as the app's `LessonRow` (`kid-lessons`: the poster or the sport's tile,
    what was worked on at 16/600 over the day) — they were a two-column table
    with "Next" a grey caption beside the day, and 14.5 rows under a grey date
    column, the one list of lessons drawn another way.
  - **The coach's profile is the membership card.** Titled **Your coach** (the
    Settings row's word), the coach is Settings' own card dress
    (`data-coach-card`: the face in a gold ring, "Golf coach" in the light
    foil, the name in the serif, the club under it) — it was a lone monogram
    centred under a title set on the left; no rule crosses the page between
    the coach, the review and the way out; Leave a review is a `RowHead`.
  - **One left edge**: the Diary List's day heads and the switcher's labels
    (Your coaches, Main sport) stand where the card under them starts (they
    were 4 and 24 in); the lesson page's level pill carries no dot after it;
    Progress's areas drop the rule over each bar, and each bar is the share of
    the lessons that worked on it (scaled to the top area, a player whose
    areas were level read four full-width rules); a drill to do is a row's
    16/600, a done one the body's weight, struck; the Calendar view's Your
    lesson sets its time as the serif's figure (`data-mine-time`, the head's
    24).
  `narrow.cjs` (e), `boxes.cjs` (n), (n3), (n4), `families-requests.cjs` (f).
- **The header is two keys; a request is answered on keys (28 November,
  the night).** The founder: "There are no improvements to the top menu bar"
  — improve it, align it with the rest of the app, Duolingo-cohesive and bold;
  and of a request row with Accept and Decline as coloured words and its day
  and time on two lines, "does not look like the improvement I have asked for".
  So, on every root screen of both sides and over the feed's film:
  - **One capsule of glyphs** (`HeaderKeys`, `data-header-keys`): the star, the
    search and the bell inside one paper key — the white face, the warm ring,
    the three-point ledge, 40 tall (`HEADER_KEY_H`) — each glyph a 33-wide stop
    (30 at 400 and under: later that night the six points went to the compact
    title, which was cut at 320) at 21 across on the bold 2.4 stroke, 44 tall
    to a finger through `HIT_REACH` (`--hit-gap` 0 inside the capsule) and its
    whole stop wide — 32 at 400 and under where Apple asks 44, the trade for a
    title that is never cut (`hit-areas.cjs` (b)); **the
    profile pill** beside it is the same height, corner, ring and ledge, the
    face 29, the name 14/700, the chevron in the ink. The mark stays left in
    its foil. On the feed the two stand on the film themselves (the white pill
    round the glyphs is gone), the switch never under 100 at 320. Every
    `aria-label` and `data-tour` (saved, search, alerts, profile-pill) is kept.
  - **`AskKeys`**: Accept is a small Duolingo key — the sport's deep lead, the
    white word, its own ledge (`ACCEPT_KEY`) — and Decline the red quiet key
    beside it (`DECLINE_KEY`, `redKey`), both 40 tall: Today's Actions, the
    bell's requests, the Diary's `agenda-ask` and Join requests; the Calendar
    view's `cal-accept` is the deep key too. A request row gives the keys a
    line of their own under the name (`textMin` 168) before the day and the
    time give way, so "Tue 1 Dec · 9:00 am" reads on one line.
  `person-row.cjs` (g), (q4), `join-requests.cjs` (d), (e), (f), (i).
- **Nothing blurs, except the tab bar's own frosted glass.** `Screen`'s
  header, the thread's header and composer, the sheet's scrim, the
  feed's switch and glass panel, the celebration: none carries a
  `backdropFilter`. A header that blurred what scrolled under it hid
  the top of every screen; the founder asked three times for the blur
  gone, so the only frosted surface left is the tab bar, which they
  asked to keep as it was.
- **The approved look has depth: a tile rests on `ELEV.rest`, the
  plus is raised out of the bar.** `ActTile`, `Card`, `Tile`, the
  segmented control, the face tiles and the time grid carry the soft
  resting shadow; a filled `Button` carries `ELEV.cast`; the tab bar is
  cut by `barPath(w, true)` around a 56px plus in the sport's ink with
  the sliding mark-tinted bubble under the active tab. Every one of
  these was flattened to a hairline in one round on the strength of
  the reference sets, and the founder called the result terrible the
  same day, and asked where the plus had gone. Do not flatten it again.
- **One add control in a header.** `HeaderAdd` — 40 square, the
  control's corner (`R.control`), the accent (it is the screen's one
  action), `ELEV.cast` and a plus in `t.onAccent` — is the + on Chat
  (`chat-new`, "New message"), Ahead ("Add"), Recurring lessons
  (`recur-add`) and the harness's check-ins ("Send"). Chat's was a
  circle and the others sharp squares, three of them with an ink plus
  on the accent: 2.06 to 3.39:1 across the six sports, under WCAG's
  3:1 for a control's glyph. The white plus reads 5.03 to 8.23:1. A
  new header add uses it. `boxes.cjs` (d), (h), (j), (l).
- **One name per thing.** The tab label is the screen's H1 — Diary opens
  "Diary" for everyone, Drills opens "Drills" — and a control carries the
  same word on every surface: the plus sheet's foot says "Edit" and the
  Settings row "Shortcuts", and the tile says Drills, not Practise. A
  title is a noun or a verb, never a sentence or a question: "Who",
  "Book", "Request", "Hours". A placeholder is the noun of what goes in
  it ("Notes", "Tip").
  Labels never carry "you", "yourself", "someone" or "it" — "Log it" is
  the one the founder chose and keeps.
- **A count lives in one place, and only where it is acted on.** The tab
  bar badges unread messages and nothing else; a tile carries a plain
  figure only for what is undone (drills to do, lessons to log), never a
  total of the list beneath it; unread is one ink dot. No countdowns
  ("13h 39m away"), no relative ages ("1 day ago") — a row states the
  day and time. Two facts on a grey line, never three.
- **One date, one time.** `Thu 24 Sep`, `9:00 am`, everywhere — rows,
  headers, sheets, the diary's rail. Never an uppercase month, never
  "Sept", never a time stripped of am/pm to fit a column — a span
  keeps the start's am where it crosses noon (`span()`: "11:00 am–12:00
  pm", "4:00–4:45 pm" within one half; it read "11:00–12:00 pm", eleven
  at night to midday). The time
  column on the bell and in Chat is `relTime` in `useNoscaData`, the
  one place: `3:24 pm` today, Yesterday, else `Thu 24 Sep` — it read
  "30m" and a 24-hour "15:24" once. A notification's own date comes
  from `nice_date()` in nosca.sql, `Tue 8 Sep` with no leading zero,
  and the mock's `niceDate` says the same.
- **A roster row reads where the player stands, never a total.** The
  grey line under the name is the next confirmed lesson ("Thu 15 Oct ·
  10:00 am", in `t.sub`), else the last one taught ("Last lesson · Sun
  11 Oct"), with **Drifting** in the caution colour where `atRisk()` —
  the home's own rule — names them, else "No lessons yet"; the level
  (`lastFor`) sits on the right as a value, and the lesson count stays
  on the player's file ("All 3 lessons"). It read "HI 18.4 · 2 lessons"
  for a long time, which told a coach nothing they would act on. The
  harness, with no bookings to read, keeps its count. `standingFor` is
  built in the roster route; `data-standing` on the line carries its
  tone for the suite. `scripts/e2e/roster.cjs`.
- **One person row.** A face, a name, one grey line and what sits on
  the right is `PersonRow` — the face 44 since 21 November, Chat's 54
  (it was 40, `PERSON_FACE`: the roster's,
  and Material's 40dp list avatar), a 14px gap, the name at 16/600 (700
  on an unread thread; it was `TYPE.body` at 400, 600 only as a state),
  `TYPE.small` for the line under it (it was `TYPE.caption`), 64 tall at
  rest and never a fixed height. The roster's
  players and groups, Chat's threads, the family's children, Today's
  requests, the bell's requests and its notices (the badged face in the
  `face` slot; 12px of air above and below, `py-3`, so a wrapped notice
  never touches its box; the title unclamped — `nameLines={0}`: a
  notification's title carries the fact and is never cut, and
  "Maximiliano Ó Súilleabháin can't make Saturday clinic" lost the group
  at 320 under the three-line clamp; the body at 12 — it was 12.5 on a
  36px face), Drifting, the message picker (Everyone, each group, the
  people), the pick-a-player sheet, New group's `PersonPicker` (the tick
  in `trailing`), the book-for sheet's roster and the recurring sheet's
  who (one boxed list, `recur-who`, "Already has one" as its grey line —
  it was a column of tiles) are it; the register, the home's day rows
  and Join requests keep their own shape for now. Nothing on it is cut:
  the name takes a second line, and a third, before an ellipsis (as the
  register's does — two Saoirse K… are two players), breaking at a space
  or a hyphen and never inside a word; the grey line two lines at most
  with each fact kept whole (`Sat 31 Oct · 9:00 am` breaks at its dot,
  which rides with the second fact as the feed's areas do, never between
  9:00 and am); a part of the line longer than 28 characters (`FACT`) is
  words, not a fact — a typed reason, a tip's title — and wraps like
  words, or it ran off the box at 320; a notice's body alone may end on
  an ellipsis after two lines, the preview the phone's own list draws,
  and never runs past its box; `muted` fades the face and the words of a
  row that cannot be picked (the recurring sheet's "Already has one"),
  never its box, so the edge stays the sport's; a value on the right
  (`HI 16.4`, `1 drill`) never gives way; a pair of actions (Accept ·
  Decline) is a line of its own under the name, right-aligned and 44
  tall (the buttons stretch to the line, not only their wrapper), when
  the row cannot give the name `textMin` beside them (84, which keeps
  the pair beside a name at 375 and Drifting's Message beside a name at
  320 — at 120 every Drifting row was 100 tall with Message alone on a
  second line; a long surname wraps inside its three lines instead). The
  face is looked up by the whole name (`faceName`) where the label is a
  first name alone, as the family's child row is — the disc read one
  initial and lost the child's photo for a round of review. A `TextBtn`
  inside it is `quiet`: the handler buzzes, so the button does not, or a
  tap read as two beats. It was drawn ten ways — faces 30 to 46, the
  name 54 to 73px in, 13.5 to 15px at 400, 500 or 600, rows 56 to 76 —
  and at 320 the roster cut a standing line beside the level, the family
  cut a child's name beside "1 drill", a request's day and time were cut
  beside Accept, and Chat cut every long name. Material 3's 40dp avatar
  and 16dp inset; UIKit's value cell, which stacks the text at a narrow
  width rather than cutting it. `scripts/e2e/person-row.cjs` measures
  every row as the coach and a parent at 375 and 320 — the twelve
  surfaces, counting only a sheet's own rows, the overflow of every grey
  line and the air above a notice's title.
- **One New group sheet, and Join requests are person rows.** New group
  is `CreateGroup` (the `newGroup` sheet) from every control that opens
  it — the roster's tile, the roster's Groups-half foot row
  (`roster-newgroup`, which reads New group, not "Create a group") and
  the plus: "Group name", the people as the rows of ONE grouped box
  (`PersonPicker`: Settings' own `.nsc-group`, the card's line round it
  and the group's rule between the rows), each ending on a square tick
  box (`TickBox`, the one `Row` draws: the strong grey ring at rest, the
  sport's colour with a white tick once ticked), picked by id and
  counted over the box as `countOf` counts ("1 player"; it read
  "1 players") — several are chosen, so never a box a person with a
  round radio ring, which it was until 24 November — the week as a day
  row with the chosen day in ink (it was the success green; the accent
  is spent on Create group), the coach's own start times — Hours' pool
  and every time a day holds, in order, `evenCols` across, nine to eight
  on the hour (`DEFAULT_SLOTS`) for a coach with none set, two o'clock
  picked where it is one of them and else the first (until 24 November a
  fixed eight, `ALL_TIMES`, so a coach whose hours are 9:00, 10:30,
  12:00, 2:00, 4:00 and 5:00 could pick two of their six; before that
  the first six, ending at half three, and a junior clinic is after
  school) — the weeks, Create group. The foot row opened a second sheet
  (`GroupCreate`) of round chips, "e.g. Saturday clinic", four times to
  a row and "Create · 8 Fridays from now" — one thing drawn two ways
  under two names, carried as found since 9 November; it is gone.
  `JoinRequests` is one boxed list of `PersonRow`s (`request-card`): the
  face, the whole name, one grey line of the facts — the sport, Under
  18, the day they asked in the app's form (`Thu 12 Nov`, off
  `createdAt`; the hook's `when` read "8 Nov") — and Accept · Decline as
  the row's text actions, Accept in the sport's colour (a text action
  that acts, since 21 November; it was ink), Decline in `t.faint`, as
  Today's booking requests and the bell's; beside the name where it
  fits, a line of their own under it at 320. With nothing waiting the
  screen is the line "Nothing waiting" and no subtitle. The empty state
  was a card with a tick in a disc and a sentence, and each request a
  card with a 46px face, a filled STEADY Accept and an outlined Decline
  — the one person in the app drawn as a card. Instagram's follow
  requests are rows with Confirm · Delete beside each name; Material 3's
  list item carries its actions in the trailing slot.
  `scripts/e2e/new-group.cjs`, `scripts/e2e/join-requests.cjs`;
  `boxes.cjs` (s1), (s11); `new-group.cjs` (b3), (b4), (f0), (g0), (g2),
  (i2), (j), (k); `lists.cjs` (t); `ease.cjs` (i).
- **One sheet title, and empty states are lines.** Every sheet's `h2`
  is `TYPE.title` (19px, the ladder's title): New group, Invite
  players, New message, Next time, the recurring Set up sheet, Your
  account and the harness's Rate it, Who's playing and Book the next
  one were 24 or 25 beside the twenty-two at 19. The recurring sheet's
  chosen day and cadence are the ink, as a chosen tile is (they were
  the accent, which is Save's). **To log** (`UnloggedLessons`) is one
  boxed list of `PersonRow`s — the face, the name, `Thu 10 Nov · 9:00
  am`, Log as the row's text action (the tile's word; it read "Log
  lesson") — and reads "Nothing outstanding" as a line with no
  subtitle; each was a card with a date tile, an outlined Dismiss and
  a filled Log lesson, the To log cousin of the Join requests cards.
  An empty state is a line everywhere: the player's tips screen
  ("Nothing yet"), the coach's Drills screen with nobody on the
  roster, the search with nothing matching — never a `Card p-8`.
  `boxes.cjs` (s12)–(s14).
- **The evening sprint of 13 November, second batch — from a six-lens
  visual audit of every surface (the findings are in
  `docs/cycles/2026-11-13-sprint.md`).** One name: Today's Actions row
  reads To log, as the screen it opens and the tile (it read "To write
  up"); the Calendar view's open block says Log, not "Log lesson"; the
  home's "Don't log" password sheet is headed Cancel lesson and says
  "They are told" (it promised a freed time for a lesson already
  taught); the recurring pick-a-player sheet is headed Who. The home's
  column of boxes on one rhythm: `HomeRow` and the folded next-day row
  are 60 tall with their labels in ink, as the lesson rows are (they
  were 52 and 56, grey beside ink). The last seven sheet titles off the
  ladder — Message <group>, Send to, Reply, Notes, Practice, Invite a
  player, Delete your account — are `TYPE.title`. One label grey:
  every `TYPE.eyebrow` label is `t.sub`, as `Eyebrow` and `RowHead`
  are (forty-three were `t.faint`, 4.4:1 at 12.5px). Drifting's empty
  state is the line "Nobody drifting" with no subtitle (it was a
  breathing disc with a success-green tick over "Everyone's booked
  in"). Contrast: the register's unmarked count is `t.sub`, not CAUTION
  (2.86:1); the burst's "logged today" was `TYPE.caption` at 55% white,
  not tracked capitals, and Ask for a rating sat on a 1px 50% line
  (it was 0.5px at 28%, 2.4:1) — since 22 November the burst is the
  white page and Ask for a rating the white key (the visual audit's
  bullet); a ticked lesson on Call off and End
  carries DANGER whole on its edge (it was DANGER at 27%, 1.5:1); the
  password field is a field like every other since 22 November — the
  wash on the soft foot, a red ring only on a refusal (it was on
  `EDGE(t)` at `EDGE_W`, and before that the hairline). The
  Diary's day heading is `TYPE.heading` in List and `TYPE.title` in
  Calendar (16 and 21, off the ladder), and the open count reads "N
  free" on both sides (the player's read "available").
- **Nothing is cut at 320.** The narrowest phone is a real one (the
  first SE, the small Androids; WCAG 1.4.10 asks for the content whole
  at 320 CSS pixels), and four places gave way there: the compact
  header, once a screen had scrolled, cut its own title to "D…" between
  the mark and the right-hand cluster (the title had 33px, the cluster
  225); the register's row gave "Maximiliano Ó Súilleabháin" 52px and
  five hyphenated lines beside two 66px marks; the coach's live row on
  the home gave the name 32 of the 85px it needs beside Register and cut
  it on a two-line clamp; and the Diary's List row read "Maximiliano Ó
  Súil…" beside the time. Width changes the shape in one place only
  (a second since 22 November: a day's row on the coach's home gives
  its face to the name there — the art direction bullet):
  the header's pill drops its first name at 350 and under (`useNarrow`,
  a `matchMedia` hook; `data-narrow` on the pill) — it was the one thing
  in the row that could give, and with it gone the title has 80px, which
  every tab's name fits; the icons the founder approved do not move, and
  at 375 the pill keeps its name. Everything else gives way by content:
  a control that cannot sit beside a name takes a line of its own under
  it, on the right — the person row's `textMin` rule. The register's
  name asks for `PERSON_TEXT_MIN` (84) beside Present · Absent and the
  pair wraps under it (`flex-wrap`, the pair in one `ml-auto` span, 44
  tall with 6px of air); the live row's Register sits beside the name
  while every word of the name fits beside it and takes a line of its
  own under the name where one would not — the body's flex basis is 0
  and its least width its content's, so the row breaks its line on the
  name's longest word (a fixed basis of rail + face + 84 dropped
  Register under "Cian Murphy" on every 360px phone, the common Android
  width, and sat 3px from doing so at 375); a name takes a second line,
  and a third, before an ellipsis (the live row's clamp was 2, the
  Diary's rows were `truncate`). At 375 the marks stay beside the
  long name, whole on three lines; a short name keeps Register beside it
  on a 60px row at 360 and 375, and the long name drops it under at both
  (since the 16px names of 21 November; at 14.5 it stayed beside at 375).
  The Diary's rows carry `data-name` for the suites (`rsvp.cjs` read
  them by `.truncate`). The parent's Diary, booking for a child, is
  titled **Book** with "For Saoirse" on the grey line under it (28
  November): "Book for Saoirse", the carried decision since 24 October,
  was sixteen letters the 80px a root screen's row leaves at 320 could
  not hold whatever the pill did, and it was cut there. Material's
  app bar guidance: do not truncate a title; SAP Fiori's top app bar:
  avoid truncating or shrinking text. `scripts/e2e/narrow.cjs` measures
  all of it at 320, 360 and 375. Since 22 November the lesson on now is
  the day's coloured card, not a row, and Register the white key inside
  it: beside the name while the whole name fits on its line, under it
  where it does not — a short name keeps it beside at 360 and 375, the
  long name drops it under at every width (the art direction bullet;
  `narrow.cjs` (c1)–(c8)). **Since 24 November the same holds at 390**
  (the class study found six cuts there and three more at 320). A lesson
  row's areas and its grey line are `Facts`: each part a box of its own
  that moves whole to the next line, its dot riding at its head in the
  strip the clip takes, and a name or an area wider than the line wraps
  inside itself — Saved and the archive read "Cian Murphy · Sun 22 …"
  and "Short game · Pu…". A starred row's star is the poster's badge
  (28 November): in a column of its own beside the words it left a
  riding coach's areas 95 at 320, under the 106 "Showjumping" needs, and
  the word broke inside itself (`sprint-3.cjs` (n3)). The camera's filing pill is the same, grown to
  its words where it was held to 150 ("Saoirse · 10:30…"). A door's
  value is `Row`'s: beside the label while both fit, whole on the line
  under it where they do not (the player file's Recurring lessons read
  "Tue 10:30…"); a note's first line is the one preview still cut beside
  its label. `Row`'s caption wraps, two lines before an ellipsis. A round
  key's word may stand in half the grid's gutter (`TILE_GAP`), so
  "Message" is whole four across at 320. Mark it up's three inks take a
  line of their own under the camera wherever the row cannot hold them
  too (it needs 400, more than any phone gives it), and every tool and
  ink answers 44 to a finger — at 320 the red and the white stood off
  the screen. Settings › Notifications' switch is the **Push** row, its
  sentence ("Tell me even when Nosca is closed") the caption under it,
  as every row of that screen carries one; the header's search says
  **Search**. `narrow.cjs` (f), (g), `sprint-3.cjs` (n), `downloads.cjs`
  (n2), `capture.cjs` (j), `review.cjs` (m), `ease.cjs` (l1); `ease.cjs`
  (l2) and (l3) hold a coach's Lessons as a player's Back and Data &
  permissions' words.
- **Rows, not cards, and one accent action a screen.** Roster, Drifting,
  Chat, Coming up, the family's people, the bell: rows with an avatar,
  a name and one grey line, each in its own box on the sport's edge
  (above) — a row in a box is still a row, never a card. A search field appears only when
  the list is long (Roster: more than eight). Settings rows carry a
  `sub` only when it holds a value (the coach's name, the address),
  never a sentence explaining the label. A border is earned by the
  bottom `Sheet` and the player's tip block, and by nothing else.
- **Settings is three shapes and no fourth.** Label and chevron; label,
  a value on the right and a list that unfolds as rows with a tick; or
  label and a toggle. No bespoke control ever lives inside the list. A
  category on the first page is the first shape — its word and a
  chevron, no value and no glyph — and every page under it is drawn in
  the same three.
- **Chat is a list of people, so it is rows.** Do not tile it, the
  thread, the alerts list, the roster or the Who page's Everyone
  section. One unread signal a surface: a dot beside the time in the
  list, the number only in the tab bar. A parent's own conversation and
  their children's are two sections; the adult's name sits inside the
  bubble it belongs to, never floating above it.
- **Routes carry ids.** `player:`, `history:` and `archive:` take the
  roster id; `byKey()` in Nosca resolves a name from an older entry
  point. Two players with one name are two files.
- **The walkthrough is seven steps at most a role**, each an imperative
  naming the control it rings (Log a lesson · Tap what you worked on ·
  Add a clip · Log it · Take the register · Book a lesson · Add a
  player), a body of five words or none, dots for progress, Skip and one
  button. No area label, no breadcrumb, no counter, no Back. It was 26
  steps narrating settings rows; the founder asked for "Add a player".
- **The walkthrough is the app.** Each tour step renders a second
  `<Nosca showcase={…}>` (harness data, inert, scaled) and rings a real
  control found by its `data-tour` attribute. Add a step by adding the
  attribute and a TOUR entry; never type ring coordinates.
- **One bottom sheet.** Nosca renders sheet bodies inside its single
  `<Sheet>`; a body that wraps itself in another `<Sheet>` ends up 760px
  off-screen with pointer events off (Delete account and Live capture
  opened empty panels this way). Overlays that stay mounted while idle
  must set `pointer-events: none` (the toast strip swallowed taps).
- **A fill-mode of `both` pins what it ends on, and beats an inline
  style.** An animation that is filling wins over the element's own
  `style=` in the cascade, forever, because `both` holds the 100%
  frame after the animation ends. Three separate bugs in one round
  were this: `headerSettle` ended at `opacity: 1` over an inline
  `opacity: y > 24 ? 0 : 1`, so the large header never faded on
  scroll; `setIn` ended at `transform: none` over the press's
  `scale(0.985)`, so every tile in the app lost its movement and kept
  only its shadow; and `celebFade` ends at `opacity: 0`, which under
  Reduce Motion — where duration is forced to 0.01ms — held the
  Celebration invisible for its whole 1750ms while it blocked every
  tap. Use `backwards`: it applies the FROM frame during the delay
  and releases the element afterwards, so the element's own style is
  what remains. Anything whose visible state comes only from an
  animation needs that state in its `style=` as well.
- **Back puts you where you were.** Every navigation remounts the
  screen (the route is the last entry of `stack`), so React keeps
  nothing across a Back on its own. `NavCtx` carries the screen's key
  — `depth:screen`, or `"sc"` inside the walkthrough's showcase where
  nothing is kept — and `SCREEN_MEMORY`, a module Map, holds what a
  screen wants back under that key. `Screen` keeps its scroll (the box
  is `data-scroll="screen"`) and puts it back before the first paint,
  then again over the next moments while skeletons become rows;
  `LessonFeed` keeps the card it was on and jumps there with its smooth
  scroll switched off. `useKept(name, initial)` is `useState` that
  survives the remount: the archive's List · Feed, search, filters and
  page; the player file's view; the roster's tab and search; the home's
  folded day and Actions filter; the Diary's month, day, For and
  List · Calendar; the drill library's filter and the drill unfolded;
  Settings' search and the row unfolded; the bell's filter; the tips
  filter; the lesson-logs page; a practice row. `push` drops the new
  key's memory so a fresh open starts at the top; `pop` drops the key
  it leaves; `go` (a tab) drops everything deeper than the roots, so a
  tab away and back lands on that root where it was; a notification's
  deep link (`land`) does the same. The tab you are already on, at its
  root, goes to its top (`nosca:top`, the phone's own convention), and
  the memory is cleared when the account changes, so a second person on
  the same phone starts every screen fresh. Before this every Back landed at
  the top of a fresh screen, which the founder called very, very
  frustrating. `scripts/e2e/back.cjs` walks both sides — a lesson
  opened from deep in the archive and two Backs, the feed's card, a
  filter, a tab away, the Diary.
- **Default view: a coach opens on List, a player on Feed, and Settings
  › Default view changes it.** `preferences.default_view` (`list` |
  `feed`; null means the role's own) with the phone's copy in
  `nosca.view.<uid>`, so a project whose SQL has not been re-run still
  does what was asked; `defaultView` in Nosca resolves the row, then
  the phone, then the role; `homeView` is the sitting's own switch on
  top of it, and the archive and the player file start on
  `nav.defaultView`. The row is the first of Coaching / Playing
  (`settings-view`), the second Settings shape (a value and rows that
  unfold), so it is found in a second and by the search. Saved opens on
  its list whoever is looking (`startView="list"`): a row is where a
  download's size, how far it is and why it failed are read, and where
  a swipe removes it; the feed is the tap beside it.
- **The plus never opens on a swipe up.** The phone's home gesture
  starts on the tab bar: the bar's `pointerdown` began a drag along the
  tabs and `pointercancel` — which is what the phone sends when it
  takes the gesture — committed to the cell under the finger, so every
  swipe up to leave the app opened the plus, and the founder saw it
  every time. `TabBar` now selects only on a `pointerup` that was
  neither vertical (`|dy| > 10` and more than `|dx|`) nor cancelled,
  and ignores the click the browser fires after a drag while `settle()`
  holds; a real tap still opens the plus. `back.cjs` (h), (h2), (i).
- **Don't unmount the app on a refresh.** `loading` in `useNoscaData`
  is true for the first load only; the gate keeps `SignedIn` mounted
  while a profile refresh runs; `account` is memoised on its fields.
  Any of these regressing sends people back to the splash on every
  save.
- **Links are read fresh.** `hasCoach` / `hasGuardian` come from the
  person's own row on each load, not the cached sign-in profile.
- **Supabase updates blocked by RLS return success with zero rows.**
  Always `.select()` and check the length.
- **iOS Safari has no `navigator.vibrate`.** Haptics go through a hidden
  switch-type checkbox label click. Don't "fix" this.
- **Safari media URLs:** video needs object URLs; photos need data URLs.
- **Netlify's catch-all redirect strips query strings** unless
  `query = {}` is set in `netlify.toml`.
- Search for `new Date(20` before trusting any date logic.
- No pricing anywhere. No progress bar in sign-up. No region or
  language screens. Plain labels, no sales copy.

## The native shell — App Store and Google Play

- **The same bundle, carried by Capacitor 8; everything native is behind
  `isNative()` (28 November).** The founder: "please build the iPhone
  shell around it … so that the website would be optimized to move into
  the iOS after when we get to the stage in about 2 months' time", and
  Google Play beside it. `capacitor.config.json` (the id `ie.nosca.app`,
  changed everywhere at once by `npm run native:id -- <id>` before the
  first upload, never after), `ios/` (Swift Package Manager — no CocoaPods,
  no Mac needed to generate it; iPhone only, portrait; `Info.plist` words
  the camera, microphone, photo and dictation asks) and `android/` are
  committed; their copies of the bundle are not. `npm run native:sync`
  builds for the shell (`NOSCA_NATIVE=1`: the public settings are read off
  the first site as Netlify reads them, and a build with no database
  stops) and copies it in; `codemagic.yaml` builds, signs and uploads both
  on Codemagic's machines; `node scripts/icons.mjs` draws the native icons
  and launch screens from the mark's numbers with the web's.
  `docs/native/README.md` is how it ships and the founder's list. What the
  shell does differently is `src/lib/native.js` and nothing else, every
  plugin a dynamic import the web never loads: the launch screen (the
  brand's green and the mark in the card's gold, the splash's own first
  colours) holds until something other than the white loader
  is drawn, then fades; the status bar is read off what is drawn under it
  (light over the splash, the feed, the camera and the dark stages, dark
  over the white app); `haptic`, `hapticSuccess`, `hapticWarn` and
  `hapticCommit` go to the phone's engine; `shareTextFile` and
  `shareOrCopy` to the share sheet (Android's WebView has no Web Share,
  and a download in a WebView goes nowhere); `saveToDevice` to the app's
  Documents; `openAbout` to the phone's browser at the public address;
  `joinLink` and the reset email's `redirectTo` carry
  `PUBLIC_ORIGIN` (`https://nosca.ie` since 12 December; it changes with
  index.html's hop and the `APP_HOST` of public-settings.mjs and
  signpost.mjs, which `signpost.cjs` (h3) holds together), never the
  shell's localhost;
  Android's back presses the topmost reachable way back — a `Close`, an
  open sheet's `data-sheet-scrim`, a `Back` (aria-labels: a new screen's
  Back gets it for free) — else the app goes to the background.
  `isStandalone()` is true in the shell, so the Add to Home Screen guide,
  its Settings row and the arrival line never show, and `registerSw()`
  registers nothing; the signpost hops only from its own host. Push: a
  device token is filed in `push_subscriptions` as `apns:<token>` or
  `fcm:<token>` with no keys — no new column — through the same
  `subscribePush`, `syncSubscription`, `unsubscribePush` and
  `currentSubscription`; the web relay sends only to `https://` endpoints
  (`push-relay.mjs` holds it), and the native sender is written down in
  the README, not built, until the founder's APNs and Firebase keys exist.
  Android's push is offered only when `android/app/google-services.json`
  was there at build (`VITE_NATIVE_PUSH_ANDROID`): without it the push
  library takes the app down. A tapped notification reaches Nosca through
  `onNativeOpen` with the worker's own keys. Nothing that sells or points
  to a purchase, ever (Apple 3.1.3(f), Google's payments policy): the
  harness's mock plan picker, its Subscription screen and its prices are
  gone from the bundle (5 December, above), so there is nothing to keep
  behind `?demo`. The web is unchanged — `install.cjs`, `refresh.cjs`,
  `notifications.cjs` and `capture.cjs` on a mock build; the shell itself
  is checked on a phone (the README's last section).

## Database

`supabase/nosca.sql` is the only SQL file. Adding a column is one
`alter table … add column if not exists` line beside the others, and
`supabase/test/run.sh` must pass before it ships; the project itself
only picks it up when the file is re-run in the SQL editor, so anything
that writes a new column degrades gracefully until then
(`preferences.layout` keeps the coach's plus on the device).
 It sets up a fresh project
and upgrades an existing one, and is safe to run again — every
statement is idempotent, nothing in it deletes an account (the wipe at
the top is commented out; the hourly job it schedules,
`nosca-access-release`, removes only an account nobody ever confirmed
or signed in to that holds a coach's access code). Every policy,
function, foreign key and storage rule lives there; change the database by changing that file
and re-running it. Its final block runs the reads as the
`authenticated` and `anon` roles — the only way to exercise row-level
security from the SQL editor, which otherwise runs as the table owner
and bypasses policies entirely — and stops the file if a policy errors
or leaks. The editor shows only the last statement's result, so the
file ends with one row that says what state everything is in.

**Banning an account (29 November).** Set `auth.users.banned_until`
far ahead (`now() + interval '100 years'`, never `'infinity'`, which
the auth server cannot read) and delete the account's rows in
`auth.sessions` and `auth.refresh_tokens`, so it is signed out within
the hour its current token has left. Sign-in then says "This account has
been banned from Nosca" (`friendly` in Auth.jsx). Nothing is deleted;
setting `banned_until` back to null lifts it. Since 12 December the
admin panel does both in one tap with a reason, and clears the
account's push devices too (`admin_ban`, `admin_unban`).

## How the founder works

Root cause, not patches. Verify before claiming — render it, build it,
prove it. Fewer clicks, less clutter; every extra step gets challenged.
Coach and player parity: asymmetries are bugs. Feedback is direct and
usually precisely right about what is wrong, even when the cause is
somewhere unexpected.
