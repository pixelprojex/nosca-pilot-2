# Growing up, parting ways, deletion and families — the design (11 December 2026)

The founder, 11 December: "when they turn 16, they begin to get more controls … a month before, they
get told, it's like Revolut … your parent needs to accept this … when they become 18, they move on to
the adult account … a very, very comprehensive transfer method so that it is all done seamlessly";
"after a player leaves … find out a very, very good and adequate system for that … maybe it should be
a two-way street"; "continue looking for problems like this, as these are gaps that would have been
very severe if we didn't look into them at this stage."

Three research reports stand behind this page (the session's scratchpad; their sources are listed at
the foot): how Revolut, Google, Apple, Instagram, Spond, Heja and the Irish rules handle turning 16
and 18; what TrainingPeaks, TrueCoach, Trainerize, Everfit, CoachNow, V1, OnForm, Practice Better,
Healthie, CoachAccountable, Mindbody, Spond and TeamSnap do when a coach and a client part; and an
audit of this repository for gaps of the same kind (15 found, ranked). Nothing here is legal advice.

Four parts, built side by side and shipped together:

1. **Growing up** — 16 and 18.
2. **Parting ways** — either side ends it; nothing is lost; earlier lessons can go to a new coach.
3. **Deletion and data rights** — what an account's deletion does to everybody else, a copy of your
   data, files that outlive their rows.
4. **The family's door** — a code no longer admits a stranger to a child's account.

Words in the app never guess a person's pronouns: "Saoirse can book lessons and message the coach",
never "her coach". Dates are the app's (`Sat 14 Mar`), notices are the app's one shape (the title the
fact, the body the detail, no instructions, no full stops).

---

## 1 · Growing up

### What the research says

- **18 is the law; 16 is Ireland's convention.** Full age is reached at the start of the 18th
  birthday (Age of Majority Act 1985 s.2, s.4). The digital age of consent is 16 (Data Protection Act
  2018 s.31) — it decides when a young person may consent for themselves; on any other legal basis it
  does not apply, so 16 is a choice Nosca makes. A child is anybody under 18 (s.29; Children First Act
  2015; Sport Ireland's Safeguarding Guidance 2019).
- **Irish sport keeps under-18 contact with the parents in sight.** GAA: "Do not communicate
  individually by text/email with underage players" save with the parents' permission. Squash Ireland
  (2024): parental permission first, and parents included. Basketball Ireland (2025): "Direct
  messaging between coaches and minors is prohibited". None relaxes this at 16. Nosca's junior
  thread — the coach writes, the parents read every line — is exactly the channel they allow.
- **The children's regulator wants the child to see the watching.** The DPC's Fundamentals (2021):
  children may exercise their rights "at any age so long as they have the capacity"; if parental
  controls exist, it should be visible to the child that a parent has sight.
- **What others do.** Revolut: a step at 16 (an independent teen account) and the adult account at
  18; both parent and child are told. Instagram: under 16 a parent must approve looser settings; at 18
  supervision ends by itself and both sides are told, with a reminder before. Google: 16 in Ireland;
  since January 2026 a parent must approve before an under-18 leaves supervision. Spond: guardians see
  every message to a child; ageing up is an admin's switch. Heja: the child claims the account and a
  parent approves.

### The rules

1. **Who is a junior.** A player whose date of birth says under 18 on Ireland's calendar; with no date
   of birth, what they chose at sign-up (`account_type = 'junior'`). A birthday counts from the start
   of the day; a 29 February birthday counts from 1 March in other years. (Until now `account_type =
   'junior'` held for ever, and an 18-year-old stayed a junior until somebody changed the database.)
2. **Who looks after a junior.** The adults of the family: a member who is not a junior — and not a
   graduate who still carries `account_type = 'junior'` (the minutes between a birthday and the job
   that tidies it). Every "the adults of the family" reads this one rule.
3. **The 16 step: books and messages.** From the 16th birthday, once ONE adult of the family has said
   yes, the junior may:
   - write in their own thread with each of their coaches — the adults still read every line, and are
     still told of the coach's lines (not of the junior's own);
   - send a clip;
   - ask for a lesson, ask to move one, withdraw a request, answer Not going for a group lesson (a
     junior could already cancel their own lesson);
   - leave a coach (the adults are told).
   Until 18 the adults keep: reading everything they read today; booking and writing on the junior's
   behalf; switching the step off; the family; the date of birth. Imports stay at 18.
4. **The answer.** One adult is enough, and every other adult and the junior are told who answered.
   Silence is never a yes. **Not yet** is the junior's to ask again after 30 days. Any adult may switch
   the step off later (the junior is told who did). A yes given before the birthday takes effect on
   the day.
5. **18 needs nobody's yes and nobody can stop it.** On the birthday the account becomes an adult's:
   - `account_type` becomes `adult`;
   - the graduate **leaves the family** — an adult in a family looks after its juniors, so a graduate
     who stayed would read a younger brother's lessons and thread. They can rejoin with the code, on
     purpose;
   - the adults' notices about the graduate are cleared in the same transaction, and their phones drop
     the graduate's downloaded lessons at the next load (part 3);
   - the coaches are told.
   What carries over is everything that was the graduate's: the thread (the parents' lines keep the
   parent's first name — `messages.sender_name`, written as each line is sent, because the coach can
   no longer read a former parent's row), the bookings (outcomes now go to the graduate alone),
   imports ("Imported by Orla" stays), Progress, Saved and settings.
6. **The date of birth is the adults'.** A junior can no longer change their own (a 15-year-old could
   set a date that made them 18 tomorrow). An adult of the family sets or corrects it from the child's
   screen, never across 18 (a support job, as today). A junior with no date of birth: the child's
   screen asks an adult for one; nothing happens automatically until there is one.
7. **The junior sees the watching.** Every junior's thread reads, at its head, which adults can read
   it: "Orla and Dara can read this".
8. **On the SQL re-run.** A junior already past 18 graduates at once, with the day's notices. The
   adults of a 16- or 17-year-old get the card at once.

### Notices (the hourly job acts at 9 am, Ireland's clock; each one once — `data.age`, `data.kid`)

| When | To | Title | Body |
|---|---|---|---|
| 30 days before 16 | junior | You turn 16 on Sat 14 Mar | A parent can then let you book lessons and message your coach |
| 30 days before 16 | each adult | Saoirse turns 16 on Sat 14 Mar | Saoirse can then book lessons and message the coach, if you allow it |
| 7 days before 16 | adults, unanswered | Saoirse turns 16 on Sat 14 Mar | Nobody has answered yet |
| the day, allowed | junior | You can book lessons and message your coach now | Orla and Dara still see your lessons and messages |
| the day, allowed | each adult | Saoirse books lessons and messages the coach now | You still see everything until Saoirse is 18 |
| the day, allowed | each coach | Saoirse Kelly can message you now | Saoirse's parents still read the thread |
| the day, unanswered | junior | You're 16 today | Waiting for a parent to answer |
| the day, unanswered | each adult | Saoirse is 16 today | Nobody has answered yet |
| 14 days after, unanswered | each adult | Saoirse is 16 | Still waiting for an answer |
| an adult allows | junior · other adults | Orla allowed booking and messages · Orla allowed Saoirse to book lessons and message the coach | From Sat 14 Mar (before the day), else none |
| an adult allows after the day | each coach | Saoirse Kelly can message you now | Saoirse's parents still read the thread |
| an adult says not yet | junior · other adults | Orla said not yet · Orla said not yet for Saoirse | You can ask again from Sat 13 Apr (the junior's) |
| an adult switches it off | junior · other adults · coaches | Booking and messages are with your parents again · Orla switched off Saoirse's booking and messages · Saoirse Kelly's messages go through the parents again | Orla switched it off (the junior's) |
| the junior asks again | each adult | Saoirse asked to book lessons and message the coach | — |
| 30 days before 18 | junior | Your account becomes yours alone on Sat 14 Mar | Your parents stop seeing your lessons and messages then |
| 30 days before 18 | each adult | Saoirse turns 18 on Sat 14 Mar | Saoirse's lessons and messages stop showing to you then |
| 7 days before 18 | junior · adults · each coach | as at 30 days · as at 30 days · Saoirse Kelly turns 18 on Sat 14 Mar | … · … · Saoirse books and messages you from then |
| 18th birthday | junior | Your account is yours alone now | You've left the Kelly family on Nosca |
| 18th birthday | each former adult | Saoirse is 18 today | Saoirse has left the family on Nosca |
| 18th birthday | each coach | Saoirse Kelly is 18 today | Saoirse books and messages you now |

### In the app

- **The card on the parent's side** (the Family screen, and the top of the child's screen): "Saoirse
  turns 16 on Sat 14 Mar" (or "Saoirse is 16"), one line — "Let Saoirse book lessons and message the
  coach? You'll still see everything until 18." — and **Allow** (the screen's deep key) · **Not yet**
  (the quiet key). From 30 days before the birthday until answered; after Not yet, again only when the
  junior asks again. Once allowed, the child's screen carries a row: **Books and messages** · On, its
  grey line "Since Sat 14 Mar · Orla allowed it", a switch that turns it off (with a plain confirm).
- **The junior's side**: in the profile pill's sheet, under their own row, one card while it matters:
  "At 16 you can book lessons and message your coach, once a parent allows it" · "Waiting for a parent"
  · "Orla said not yet" with **Ask again** (from the 30th day) · "From Sat 14 Mar you can book lessons
  and message your coach" · before 18, "Your account becomes yours alone on Sat 14 Mar". The thread
  composer, the Diary's request, Move, Not going, Send a clip and Leave appear as the step allows.
- **Date of birth**: the child's screen for an adult (**Date of birth** · the date, or Add) → a sheet
  with day · month · year; the junior's own Account shows the date with "A parent can change this".
- **The coach** sees "Under 18" on the roster as now; nothing else changes until the notices.

---

## 2 · Parting ways

### What the research says

- **No coaching platform makes an ending wait for the other side.** Athlete-owned products
  (TrainingPeaks, CoachNow, V1, OnForm) let either side end it alone; coach-owned ones (TrueCoach,
  Trainerize, Everfit) let only the coach, and the client has to ask. Approval exists only in formal
  sport registration. Holding a child to a coach until the coach agrees would be a safeguarding risk.
- **Nothing disappears.** Names never vanish while both accounts exist (FITR shows a placeholder only
  after a deletion); archived clients still read their history (Everfit, Healthie, CoachAccountable);
  an archived client's chat stays readable and cannot send (My PT Hub).
- **History follows the athlete** (TrainingPeaks: whoever coaches the athlete sees the calendar, and
  nobody asks the old coach) or **moves** (TrueCoach: the old coach transfers it). No product shares
  lesson by lesson.
- **GDPR.** Article 20 covers what the player provided; it must not hurt others (20(4)) — the old
  coach's private notes and other children in a group clip. Article 15 gives a copy of the rest.

### The rules

1. **Either side ends it, at once, alone.** The player leaves (for a junior, any adult of the family;
   a 16- or 17-year-old with the 16 step, themselves too). The coach removes a player from the roster,
   behind the coach's password, because it cancels lessons. To start again the player asks with the
   code as before; nothing was deleted, so everything reconnects. (The founder asked whether the coach
   should accept a leaving: nobody in the field does it, and nobody may be held.)
2. **What ending does, in one transaction:** the lessons ahead between them (requested or confirmed,
   not begun) are cancelled with the reason "Coaching ended"; standing arrangements end; open requests
   between them close; the link goes; the ended link is kept (`former_links`: when, who ended it).
   **One notice each side, never one per lesson.**
3. **What each side keeps reading:** every lesson between them, with names — the ended link lets each
   read the other's name and photo for the lessons between them; the thread, read-only, ending on one
   line ("Cian Murphy left · Fri 11 Dec", "Removed from your roster · Fri 11 Dec", "You left · Fri 11
   Dec", "Niamh Byrne ended coaching · Fri 11 Dec"); drills not done leave the to-do list (All drills
   keeps them) and their reminders stop.
4. **The coach's Past players**, at the foot of the roster: each with "Left Fri 11 Dec" or "Removed
   Fri 11 Dec", opening a read-only file — the lessons, Progress, the thread — with no Log, Message,
   Tip or Drills.
5. **The player's history stays in view.** Home and Lessons show lessons with a former coach (narrowed
   only between coaches the player has now: a former coach's lessons go with the coach of the same
   sport, else the first); with no coach left, Home is their lessons with the code entry above them,
   never the code screen alone; Chat keeps the old threads, read-only.
6. **A new coach: share, never move.** On a coach's profile the player (an adult for a junior; a 16-
   or 17-year-old with the step, too) finds **Earlier lessons** → a sheet: the lessons with other
   coaches, grouped by coach, every one ticked, untick any; **Share 24 lessons**. The new coach reads
   them read-only as **Earlier lessons** on the player's file, each under "Earlier coach" (never the
   old coach's name), and Progress's level line carries on through them. **Stop sharing** at any time.
   The old coach is neither asked nor told; their private notes and the old thread never travel.
7. **Juniors.** The adults are told when a junior asks to join a coach and of the coach's answer; any
   adult leaves a coach for the junior (the child's screen → the coach → Leave); a coach's removal is
   told to the junior and every adult, who keep reading the closed thread.

### Notices

| When | To | Title | Body |
|---|---|---|---|
| a player leaves | the coach | Cian Murphy left | 2 lessons ahead cancelled (none: no body) |
| an adult ends it for a junior | the coach · the junior · other adults | Saoirse Kelly left · Orla ended coaching with Niamh Byrne · Orla ended Saoirse's coaching with Niamh Byrne | count |
| a 16/17 leaves alone | each adult | Saoirse left Niamh Byrne | count |
| the coach removes | the player · each adult | Niamh Byrne ended your coaching · Niamh Byrne ended Saoirse's coaching | count |
| lessons shared | the new coach | Cian Murphy shared 24 earlier lessons (an adult: Orla shared 24 of Saoirse's earlier lessons) | — |
| a junior asks a coach | each adult | Saoirse asked to join Niamh Byrne | — |
| the coach says yes · no | each adult | Niamh Byrne accepted Saoirse · Niamh Byrne can't take Saoirse on | — |

---

## 3 · Deletion and data rights

1. **A player deletes their account:** their lessons go (the founder: "If the player deletes their
   account, their lessons will just be deleted"), with their files — the ones in a coach's folder
   too. First the lessons ahead are cancelled and the coaches (and a junior's adults) are told: "Cian
   Murphy left Nosca" · "2 lessons ahead cancelled".
2. **A coach deletes their account: the players keep their lessons.** The history is the player's
   record too (V1's "lessons remain stored … in My Lessons"; TrainingPeaks; FITR the opposite — the
   founder's to reverse). Each lesson with a player, or with people at it, stays with its notes and
   files under **Former coach** (the coach's name goes with the account); the lessons ahead are
   cancelled; each player and a junior's adults are told — "Niamh Byrne left Nosca" · "Your lessons
   stay with you · 2 lessons ahead cancelled". The coach's threads, private notes, drill library,
   groups and drills and tips go. The delete sheet says so.
3. **A parent deletes their account:** what they did for a child stays the child's — a clip sent for
   the child keeps its file, their lines in the child's thread stay (as "Parent"). The last adult of a
   family with a junior may still delete (erasure cannot be refused); the sheet says the child will
   have nobody looking after the account, the junior and the junior's coaches are told, and the
   junior's Family shows the family's code so a parent can join.
4. **One transaction, then the files.** The database deletes the account in one go; every file no
   row names any more — a deleted lesson's, a deleted account's, an import whose batch has gone, a
   picture of an account that is gone — is cleared by the hourly sweep once it is two days old (the
   outbox's files on a phone land well inside that). The app no longer deletes storage before the
   account: a lost connection between the two left a coach's account standing with every player's
   clips gone.
5. **Download my data** (Settings › Account & Privacy): one file with everything Nosca holds about you
   — your profile, lessons, notes, bookings, messages, drills, tips, notifications, preferences — and
   the list of your files (Articles 15 and 20).
6. **What has gone leaves the phone.** After a load that reached the server, a downloaded lesson the
   account can no longer read — deleted, deleted for both, a graduate's for a former parent, a family
   left — is removed from the phone, and its poster with it.
7. **Erasure leaves no name behind** where Nosca can find it: a deleted player comes off the coaches'
   private notes and groups; a used access code's label is cleared.
8. **A coach cannot quietly delete a player's lesson.** The database lets a coach delete only a lesson
   with no player (a group's); a player's lesson is deleted for both only through the ask (29
   November). A coach could delete any of a former player's lessons, and a player's own practice.

---

## 4 · The family's door

The audit's first finding: a family code admits anybody who has it, at once, as an adult of every
child in the family — their lessons, clips and coach threads, messaging the coach as the parent — and
there is no way to remove anybody or change the code.

1. **A new adult needs an adult's yes** where the family has a junior: entering the code (in the app
   or at sign-up) asks; the adults get a card — "Dara Kelly asked to join · Accept · Decline" — and a
   notice; until then Dara reads nothing of the family. A junior joins at once (they are the ones
   looked after); a family with no junior is joined at once.
2. **New code**: any adult; the old one stops working; the other adults are told.
3. **Remove from the family**: any adult may remove another adult; everybody is told. A junior is never
   removed (they leave with the adults' account, or at 18).
4. **The last adult cannot leave** while a junior is in the family: "Saoirse would have nobody looking
   after the account. Add another adult first." (Deleting the account is still allowed — part 3.)
5. **A junior cannot leave** a family that has an adult in it.
6. **Wrong codes are counted** as access codes are: eight from one address in ten minutes, two
   hundred from everywhere in an hour, and the answer is then "wait".

---

## Sources

Growing up: Data Protection Act 2018 (s.29, s.31); Age of Majority Act 1985 (s.2, s.4); GDPR Art. 8;
DPC, Fundamentals for a Child-Oriented Approach to Data Processing (Dec 2021); Children First Act 2015;
Sport Ireland Safeguarding Guidance (2019); GAA, Athletics Ireland, Squash Ireland (2024), IRFU (2019)
and Basketball Ireland (2025) codes on communication with under-18s; revolut.com/en-IE/legal/revolut-
under18 and help.revolut.com's graduation pages; support.google.com/accounts/answer/1350409 and
families/answer/7106787; support.apple.com/en-ie/125666; help.instagram.com/658522825492278 and
about.fb.com (17 Sep 2024); help.spond.com 175925, 383083; help.heja.io 12731204.

Parting: help.trainingpeaks.com 204072344; support.trainheroic.com 18156935334541; coachnow.com FAQs;
v1sports.com; onform.com; support.coachwithfitr.com 6653109; help.truecoach.co 2393611;
help.trainerize.com 208689116; help.everfit.io 4166092; help.practicebetter.io 360001972311;
help.gethealthie.com 159; coachaccountable.com knowledge base; support.mindbodyonline.com 203257863;
help.spond.com 133097; helpme.teamsnap.com 287; Article 29 WP242 rev.01 (portability); EDPB 07/2020.

Several pages could not be opened directly from the research session (their hosts were not reachable);
their wording comes from search extracts and is marked as such in the reports.
