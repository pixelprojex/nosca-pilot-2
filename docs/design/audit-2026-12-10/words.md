# The words — detail

Part of the design audit of 10 December 2026 (`docs/design/AUDIT-2026-12-10.md`). Line numbers are at commit 46c9b30.

**Summary in ten lines**
1. **Hard rules are almost clean.** No exclamation marks, emoji or italic words in shipped copy, and no American spelling on screen. The live app uses no banned words; three appear in harness seeds. Four live strings use a pictograph as a word (★, ✓, →).
2. **Statutory, high:** the Terms say 16+, Privacy says "18 … Ireland's digital age of consent" (Ireland's is 16), and sign-up lets anyone under 18 create a junior account. All three disagree.
3. **Statutory, high:** Privacy promises a consent step for health notes and deletion of them when coaching ends; neither exists. Its "visible only to the coach, the player and the managing parent" is wrong for group lessons and for families.
4. **Statutory, high:** "By continuing you accept the Terms and Privacy Policy." has no links, and both pages can only be reached after sign-up. "Last updated 1 July 2026" predates the 28 November import sections.
5. **Developer instructions reach people (high):** "run supabase/nosca.sql again" (three places), "The database returned:" with the raw error, and VAPID, service worker and "subscription" wording on the notifications switch.
6. The splash line "Coaching that carries" is a fragment slogan. This is a soft conflict, because the founder approved the splash as a whole.
7. 89 of 111 error messages say what failed but not what to do next, including "Couldn't save the lesson" behind Log it.
8. The wordmark constant "NOSCA" appears in about 25 sentences, including the Terms, the invitations people send ("Join me on NOSCA") and exported files.
9. 21 strings use an interpunct where a sentence belongs. The ~250 date-and-time detail-line joins are the iOS convention and stay. Ratings and progress figures need a scale, the change, or a plain "not yet".
10. The public `?demo` harness shows invented figures ("watched 95%", "12°C"), made-up testimonials, "They join free", "revenue" and integrations Nosca doesn't have. Notifications mostly meet the directive; six titles need fixing ("Something to work on", "Cian Murphy cancelled", "Move asked for"). The auth emails are Supabase's dashboard templates and aren't in the repository.

---

# Nosca — copy and voice audit (read-only)

10 December 2026 · against the Premium Design Directive §3 (items 2, 5, 6, 8, 15, 16, 17), §11 and §12 · visuals and the website are other lanes · nothing in the repository was changed.

**Method.** I parsed every source that can put words in front of a person: `src/Nosca.jsx`, `src/pages/*`, `src/App.jsx`, `src/lib/**`, `netlify/functions/**` and `public/sw.js`. That gave 17,438 literals. A filter for words a person actually reads kept 5,573 (2,995 unique), including 2,336 `tr()` calls (1,205 unique). Every rule was grepped across these, and each hit was read in context. I also read in full:
- section 10 of `supabase/nosca.sql` (69 `notify()` calls) and its 66 `raise exception` messages;
- the statutory pages;
- the native permission strings.

"Harness" means the design harness at `?demo`, `#demo` and `/demo`, which is public.

**Where I drew the line on §3.2.** An interpunct between facts on a grey detail line ("Thu 24 Sep · 9:00 am", "Short game · Niamh Byrne") is the iOS metadata convention and CLAUDE.md's "two facts on a grey line". There are about 250 of these runtime joins, and they stay. An interpunct used in place of a full stop or comma between clauses ("Uploading · try again in a moment") is filler, and those are flagged.

---

## 1. Summary: the ten that matter most

1. **The age rules contradict each other, and one is wrong (high, statutory).**
   - Terms: "You must be 16 or older to hold an account, or have a parent or guardian create one on your behalf." (`Nosca.jsx:2477`)
   - Privacy: "Accounts are for people aged 18 and over, which is Ireland's digital age of consent." (`2489`, where `CONSENT_AGE = ADULT_AGE = 18` at `1023`)
   - Ireland's digital age of consent is 16, as the code's own comment at `513` says.
   - Sign-up lets anyone under 18 create their own junior account with a family code (`Auth.jsx:425`).
   - All three should say one thing, and it should be what sign-up actually does.
2. **The Privacy Policy promises things the app does not do (high).**
   - "We ask for your explicit consent before a coach can record it" (health information, `2487`): there is no such step in the live app.
   - "Health-related notes are deleted as soon as a coaching relationship ends" (`2492`): nothing does this.
   - "visible only to the coach, the player, and … the managing parent" (`2490`): people who attended a group lesson can see it too, and so can every adult in a junior's family.
3. **Sign-up asks people to accept documents they can't open (high).** "By continuing you accept the Terms and Privacy Policy." (`Auth.jsx:434`) is plain text. Both pages can only be reached from Settings after sign-up. A privacy policy informs people; nobody "accepts" it.
4. **Developer instructions reach people (high).**
   - "Storage refused it — run supabase/nosca.sql again." (`useNoscaData.js:1036`, on Today's upload strip)
   - "The database needs updating. Run supabase/nosca.sql, then try again." (`1994`, behind every join and family action on an older project)
   - "If nosca.sql hasn't been run in Supabase yet, that's the reason" (`App.jsx:317`)
   - "The database returned:" over the raw error (`App.jsx:302`)
   - "No VAPID key configured" and "Couldn't start the service worker" (`push.js:229, 242`)
5. **The splash carries a fragment slogan (high; soft conflict).** "Coaching that carries" (`Nosca.jsx:3069`) sits under the wordmark on the brand splash. Either drop it, or use the founder's own line, "From the Irish nascadh, linking.", which the About card already carries. Ask the founder first (§7).
6. **Most error messages stop at what failed (medium; 89 of 111).**
   - Examples: "Couldn't save the lesson" (`25505`, behind Log it), "Couldn't book that." (`27503`), "Couldn't send" (`19764`).
   - Several also pass the server's raw words through: `res.error.message || …`, and `friendly()` in `Auth.jsx:90` falls back to `msg`.
7. **The name is printed in capitals inside sentences (medium, about 25 places).** `BRAND = "NOSCA"` (`88`) is the wordmark, but it is used in prose:
   - "These terms govern your use of NOSCA" (`2476`)
   - "NOSCA is an Irish company" (`2485`)
   - the invitation people send to others, "Join me on NOSCA. Code RD4K9P" (`Arrival.jsx:50`; `Nosca.jsx:4111, 8215, 18175, 21685`)
   - "Saved from NOSCA" on exported files (`12645, 12771`)

   Prose should say "Nosca".
8. **Interpuncts stand in for full stops (medium; 21 strings).** For example "Uploading · try again in a moment" (`24033`), "Every lesson they import is marked as theirs · you can remove any of them" (`22454`) and "Lessons cancelled · couldn't end the arrangement" (`24490`).
9. **Real numbers are shown without enough context (medium).**
   - The coach's rating "4.6 ★ · 3 reviews" (`7739`) shows an "average" even from a single review, and uses a pictograph.
   - Reviews shows "4.3 · 2 reviews" with no scale, and a large "–" when there are none (`4106`).
   - Progress never states the change in level, and "one reading so far" (`16862`) doesn't say when the line will appear.
10. **The public harness shows invented figures and selling lines (medium).**
    - "Marcus watched 95% of your review" and "You've coached 100 lessons on Nosca" (`2398, 2400`)
    - "12°C, light wind" (`2405`)
    - three made-up testimonials, including "My handicap is down four in a season" (`4099`)
    - "Share this with players. They join free, in seconds." (`11804`)
    - "… completed drills and revenue" (`20927`)
    - integrations that don't exist: Strava, Apple Health, Playtomic (`5279–5291`)

**Hard rules:** no exclamation marks, emoji or italic words anywhere in shipped copy. No American spelling on screen. The live app uses none of the banned words; three appear in harness seeds. Appendix A lists every breach.

---

## 2. Counts per rule

| Rule | Breaches | Where |
|---|---|---|
| §3.6 emoji | **0** | — |
| §3.6 pictographs used as words (★ ✓ →) | 6 | 4 live, 2 harness (Appendix A) |
| §11 exclamation marks | **0** | One sits in a code comment quoting the founder (`874`), never shown |
| §3.8 / §11 banned words | **0 live**, 3 harness | "real" ×2 and "Quiet hours" in the harness; "journey" appears only as 3 hidden search synonyms |
| §11 American spelling on screen | **0** | Hidden search synonyms ("vacation", "trash", "licenses") and a proper name ("SIL Open Font License") are correct as they are. "Roster" (10 strings) leans American (§7) |
| §3.2 interpunct used as clause filler | 21 | Appendix C (about 250 metadata joins accepted) |
| §3.5 one italic emotional word | **0** | No italic anywhere |
| §3.15 pill badges | **0 live**, 1 harness | "Handicap and WTN now live …" (`20816`) |
| §3.16 invented statistics | **0 live**, 9 harness | Appendix D |
| §3.17 fragment slogan | 1 | "Coaching that carries" |
| §11 questions in copy | 6 live | §3.3 (the 4 harness FAQ rows are genuine questions) |
| §11 button that isn't a verb or outcome | 6 | §3.4 |
| §11 error with no next step | 89 of 111 | Appendix B |
| §11 developer jargon or raw server text | 17 strings + 3 pass-through paths | §3.5 |
| §11 name in capitals in prose | ~25 places | §1.7 |
| §12 data without a unit, context or a plain "not yet" | 6 | §3.7 |
| Statutory inaccuracies | 11 | §5 |
| Notification copy to improve | 6 | §4 (none breaks a hard rule) |

---

## 3. Findings by rule

### 3.1 Fragment slogans (§3.17, §11)

| Where | Text | Sev | Rewrite |
|---|---|---|---|
| `Nosca.jsx:3069` (brand splash) | "Coaching that carries" | High · CONFLICT (soft) | Remove the line, or use "From the Irish nascadh, linking." |

### 3.2 Interpuncts used as filler (§3.2): the eight most seen (all 21 are in Appendix C)

| Where | Text | Sev | Rewrite |
|---|---|---|---|
| `24033` Sync | "Uploading · try again in a moment" | Med | "A file is still uploading. Try again in a moment." |
| `24032` Sync | "Importing · wait or stop it first" | Med | "An import is running. Let it finish, or stop it, then sync." |
| `24490` | "Lessons cancelled · couldn't end the arrangement" | Med | "The lessons are cancelled, but the arrangement is still running. Open it and tap End again." |
| `25420` Today strip | "Couldn't make the mark-up · the clip went up as filmed" | Med | "Your drawing couldn't be added, so the clip was uploaded as filmed." |
| `22704` | "Videos take a while to upload · the lessons reach the player once every file is in" | Med | "Videos take a while to upload. The player sees the lessons once every file is in." |
| `22454` | "Every lesson they import is marked as theirs · you can remove any of them" | Med | "Every lesson they import is marked as theirs, and you can remove any of them." |
| `13225` | "Asked to delete · waiting on the player" | Med | "You've asked to delete this lesson. It goes once the player agrees." |
| `digest.mjs:61–62` (lock screen) | "5 things since yesterday", with titles joined by " · " | Med | Title "Since yesterday"; body "2 lessons logged, 1 lesson request and 2 messages" (a count for each kind) |

### 3.3 Questions (§11: no rhetorical questions)

| Where | Text | Sev | Rewrite |
|---|---|---|---|
| `Auth.jsx:539` (every coach's sign-up) | "No code? Message @noscasports on Instagram with your name, sport and club" | Med | "To ask for a code, message @noscasports on Instagram with your name, sport and club." |
| `Auth.jsx:971` (Home Screen app's first screen) | "Signed up in Safari? Sign in once here." | Med | "If you signed up in Safari, sign in here once more." |
| `Auth.jsx:677` | "Forgot password?" | Low | "Reset password" (the screen's own title) |
| `App.jsx:329` | "Taking too long? Sign out" | Low | "This is taking longer than usual. Sign out" |
| `Nosca.jsx:12984` | "Remove it? Tap again" | Low | "Tap again to remove" |
| `useNoscaData.js:1544` | "Which day?" (an error) | Low | "Choose a day." |

### 3.4 Buttons (§11: a verb that describes the outcome)

| Where | Text | Sev | Rewrite |
|---|---|---|---|
| `8009` invitation sheet | "OK" | Low | "Close" |
| `21977` bell's push row on iPhone Safari | "OK" | Med | "Show me how" (opens the Home Screen guide), or "Hide" |
| `18669`, `18770` plus key's name | "New" | Low | "Add a drill", "Add a tip" (read aloud by VoiceOver) |
| `14046` Talk over it | "Again" | Low | "Record again" |
| `22565` import stop sheet | "Carry on" | Low | "Keep importing" |
| `7903` | "Meanwhile, your family · Byrne family" | Low | "Open Byrne family" |

### 3.5 Errors (§11: say what happened and what to do, politely, without blame)

**Jargon and raw server text (high, except the push row, which is medium):**

| Where | Text | Rewrite |
|---|---|---|
| `useNoscaData.js:1036` | "Storage refused it — run supabase/nosca.sql again." | "Nosca couldn't store this file. Tap Retry, and contact us if it fails again." |
| `useNoscaData.js:1808` | "The avatars bucket is missing — run supabase/nosca.sql again." | "Your photo couldn't be saved. Try again later." |
| `useNoscaData.js:1994` (any function call that returns PGRST202) | "The database needs updating. Run supabase/nosca.sql, then try again." | "This isn't available yet. Try again later, or contact us." |
| `useNoscaData.js:1602, 1890, 1913`; `Nosca.jsx:24447` | "The coach's app needs updating before …" / "The database needs updating before …" | "Moving a lesson isn't available yet." (the server is behind, not the coach's phone; the same pattern for clips and practice) |
| `App.jsx:302` | "Couldn't load your account" / "The database returned:" with the raw error in monospace | "Nosca couldn't load your account. Try again in a moment, and contact us if it keeps happening." Put the raw error behind "Details" for support. |
| `App.jsx:317` | "… If nosca.sql hasn't been run in Supabase yet, that's the reason — run it, then press Try again." | "Your account is there, but its details couldn't be read. Try again in a moment." |
| `App.jsx:172–173`; `AuthContext.jsx:141` | "Couldn't load your data." with the raw error; "Couldn't reach the database." | Use NO_REACH's sentence: "Couldn't reach the server. Check your connection and try again." |
| `push.js:161–163, 183, 229, 231, 242–243, 282–283, 300` (Med) | "No VAPID key configured", "The VAPID key is not valid", "Couldn't start the service worker", "The subscription wasn't saved", "Not granted", "Couldn't turn notifications on (${name})" … | "Notifications can't be turned on in this version of Nosca yet." / "Couldn't turn notifications on for this phone. Close Nosca, open it again and try once more." Avoid "subscription", which reads as payment. |
| Pass-through paths | `Nosca.jsx:25505` `res.error.message ‖ …`; `Auth.jsx:90` `return msg ‖ …`; the hook's `m ‖ "The upload failed."` (`1037`) | Map any unknown server text to a sentence, and keep the raw text in the console. |

**No next step (medium; all 89 in Appendix B).** Pattern to adopt:
- "Couldn't save the lesson. Your notes are still here; tap Log it to try again."
- "Couldn't book that time. Pick another, or try again in a moment."
- "Your message didn't send. Tap Send to try again."
- "Couldn't change your password. Check your connection and try again."

Models already in the app: "Couldn't share. Copy the code instead." (`8218`), "Couldn't save the photo — it's on Today with Retry" (`13756`), and NO_REACH.

### 3.6 Specificity and accuracy (§11)

| Where | Text | Sev | Rewrite |
|---|---|---|---|
| `7899` (a new player's first screen) | "Niamh Byrne will accept you from their app. You'll be told the moment they do." | Med | "Niamh Byrne has your request. You'll be told when they answer." (the coach may decline) |
| `4132` Reviews | "Shown on your profile to new players" | Low | "Your players see this on your profile." |
| `Auth.jsx:85` | "Email can't be sent to this address yet" | Med | "We can't send email to this address yet. Use another address, or contact us." |
| `Auth.jsx:87, 90` | "Something went wrong. Try again" | Med | Name the step: "Your account couldn't be created. Try again in a moment." |
| `Auth.jsx:533` | "Couldn't check it just now. Carry on" | Low | "We couldn't check the code just now. Carry on, and it will be checked when your account is made." |
| `20854`, `21961` | "This device will be told" / "This phone will be told" | Low | "Notifications are on for this phone." |
| `nosca.sql:1840` (a refusal) | "That is when it is." | Low | "The lesson is already at that time." |
| `Nosca.jsx:12637–12641` exported lesson | "Sub-focus", "Takeaway", "Media" | Low | "Details", "Tip", "Clips and photos" (the app's own names) |
| `1660` STRINGS (unused but shipped in the bundle) | "You teach and get paid", "You take lessons — always free" | Low | Delete the dead entries |
| `lesson-import.mjs:39` (the sorting prompt, which writes notes coaches read) | Has no spelling or tone rule | Low | Add "British and Irish spelling, no exclamation marks", and bump `PROMPT_V` |

### 3.7 Data (§12: real data, with units and context, or a plain "not yet")

| Where | Text | Sev | Rewrite |
|---|---|---|---|
| `7739` Your coach (seen by players and parents) | "4.6 ★ · 3 reviews" (also "5.0 ★ · 1 review") | Med | "Rated 4.6 out of 5 by 3 players". Show the average only from three reviews; below that, "1 review so far". |
| `4106, 4117` Reviews | Large "–" when there are none; "4.3 · 2 reviews" | Med | None: no figure, and "No reviews yet. Players can leave one from your profile." Otherwise: "4.3 out of 5 · 2 reviews". |
| `16857` Progress | "HI 14.2" over "from HI 18.4 · Sat 12 Sep 2026" | Low | Add the change: "Down 4.2 since Sat 12 Sep 2026". |
| `16862` Progress | "Sat 12 Sep 2026 · one reading so far" | Med | "One reading so far, on Sat 12 Sep 2026. The line appears after the next." |
| `20450` Settings | Invite code shown as "——————" | Low | "None yet" |
| `12484` empty Lessons | "No lessons yet" | Low | "No lessons yet. They appear here once your coach logs one." |

---

## 4. Notification copy (SQL section 10, the digest and push)

The one-shape rule holds throughout:
- the title carries the fact, with the name first;
- no full stops, exclamation marks, emoji or instructions;
- dates come from `nice_date()` ("Tue 8 Sep") and times read "10:00 am".

Six titles should change:

| Where | Title / body | Sev | Rewrite |
|---|---|---|---|
| `nosca.sql:3114, 3117` (tip) | "Something to work on" · "Tempo over speed · Niamh Byrne"; "Cian has something to work on" | Med | "New tip from Niamh Byrne" · "Tempo over speed"; "New tip for Cian" |
| `2732` (to the coach) | "Cian Murphy cancelled" · "Unwell · Sat 10 Oct 10:00 am" | Med | "Cian Murphy cancelled a lesson" (on a lock screen the bare verb reads as if the person was cancelled) |
| `2606` (to a junior) | "Lesson asked for" | Med | "Lesson requested" |
| `2653` (to a junior) | "Move asked for" | Med | "Lesson move requested" |
| `2554` | "Niamh Byrne accepted you" | Low | "Niamh Byrne accepted your request" |
| `digest.mjs:61` | "5 things since yesterday" | Med | See §3.2 |

Optional: "Lesson logged" (`2360`) could name the coach ("Niamh Byrne logged a lesson"). Adding "with 3 clips" would need the media trigger, because the file count isn't known when the row is written.

Already compliant: the service worker's fallback title "Nosca" (`sw.js:124`), and its offline page, "Nosca needs a connection. Try again when you are back online."

---

## 5. Statutory pages (`LEGAL`, `Nosca.jsx:2474–2533`; `Legal`, `21432`)

The words must match the product; legal review is the founder's call.

| # | Where | Finding | Sev |
|---|---|---|---|
| S1 | `2477`, `2489`, `1023`, `Auth.jsx:425` | The ages contradict each other (16 against 18). "18 … Ireland's digital age of consent" is false, and neither matches sign-up (§1.1). | High |
| S2 | `2487`, `2492`, `2490` | Promises the app doesn't keep: a consent step for health notes, deletion of health notes when coaching ends, and "visible only to …" (§1.2). | High |
| S3 | `Auth.jsx:434`; harness `11762–11763` | The acceptance line has no links, and nobody "accepts" a privacy policy. Rewrite: "By creating an account you agree to the Terms. The Privacy Policy explains how your details are used." Link both. | High |
| S4 | `2475`, `2484` | Both say "Last updated 1 July 2026", but the Terms and Privacy gained Import sections on 28 November (`IMPORT_TERMS`, `withImportLegal`). Date each change. | Med–High |
| S5 | `2485`, `21442` | "NOSCA is an Irish company and the data controller … privacy@nosca.app" and "Registered in Ireland". No legal name, address or number is given, and `nosca.app` appears nowhere else in the repository. Confirm the mailbox exists, and name the controller with contact details (GDPR Art. 13(1)(a)). | Med–High (verify) |
| S6 | `2476, 2478, 2480, 2485, 21442` | "NOSCA" in prose should be "Nosca". | Med |
| S7 | `2491`, `2525` | "Use Data & permissions in Settings, or email us" leads to "Request an export or deletion … at any time.", but that page has no control and no address. Rewrite: "Email privacy@… for a copy of your data. Delete account (Settings › Account) erases it." | Med |
| S8 | `2489` against `2524` | Privacy says a parent "can see that profile's lessons, notes and coach messages". Data & permissions says "a coach's own notes … the player and their family never read them". Say "lesson notes". | Med |
| S9 | `2486`, `2517` | "basic device and usage information" is vague: name what it is (the push address a phone gives for notifications, and the app version). The Microphone line omits dictation, which the native prompt names. | Low |
| S10 | `2528`, `2493` | "Full attribution text ships with the app": say where to read it. Give the Data Protection Commission's address (dataprotection.ie). | Low |
| S11 | `2495–2514` `record`, `messaging` | Not linked from anywhere, but shipped in the bundle. Messaging describes "group threads" (the app deliberately has none), deleting a message "for everyone", and reporting a message; none of these exist. Delete both pages, or correct them before linking. | Low |

What already works: the headings are clear and the sentences full and plain. "We respond within one month." and "Ending your account" are already specific. Typography is the visual lane's.

---

## 6. Emails

The confirmation and reset emails are not in this repository. They are Supabase's built-in templates, set in the dashboard (Authentication › Emails), and the sender is Supabase's test mailer (CLAUDE.md, 28 November).

If unedited, the defaults read "Confirm your signup … Follow this link to confirm your user" and "Reset Password … Follow this link to reset the password for your user": generic, title case, and calling the person a "user".

Proposed:
- **Confirm.** Subject: "Confirm your email for Nosca". Body: "Confirm this address to finish setting up your Nosca account. [Confirm email] If you didn't create an account, you can ignore this email." State the link's expiry exactly as the project sets it.
- **Reset.** Subject: "Reset your Nosca password". Body: "Someone asked to reset the password for this Nosca account. If it was you, choose a new one here: [Choose a new password]. The link works once. If it wasn't you, ignore this email and your password stays as it is."

Send both from a real sender on the founder's own domain (custom SMTP), as CLAUDE.md already records.

---

## 7. Conflicts with recorded founder decisions

- **"Log it"** is the founder.s choice and stays (CLAUDE.md, "One name per thing"). The directive's example "Publish lesson" doesn't override it. Keep.
- **"Every lesson, kept."** was already removed from the website (8 December), which agrees with §3.17. Nothing to do.
- **"From the Irish nascadh, linking."** is the founder's own line. It explains the name; it isn't a slogan. Keep.
- **Metadata interpuncts and two facts on a grey line** are a CLAUDE.md convention and stay. Only the clause joins are flagged.
- **One-word confirmations with a detail line** (`done(text, sub)`, "Sent" · "Saturday clinic · 3 players") follow CLAUDE.md's "A confirmation is a line". The specifics live in the second line. Keep.
- **"Coaching that carries" (soft conflict).** The founder approved the splash as it stands ("that splash looks very, very good"; the code says "the founder wants it kept exactly so", `23478`). Ask before changing it.
- **"This account has been banned from Nosca"** (`Auth.jsx:78`) is recorded in CLAUDE.md (29 November). The directive asks for no blame and a next step: "This account has been suspended. If you think this is a mistake, email us." The founder's call.
- **"Just decline"** is named in CLAUDE.md. It isn't banned, but "Decline without a time" is clearer. Low.
- **"Roster"** is the app's word throughout CLAUDE.md but reads as American; Irish coaches say "players" or "squad" ("They're no longer one of your players."). The founder's call.
- **"Group chat · untick any file that isn't Cian's"** is recorded in CLAUDE.md. Turning it into a sentence ("This is a group chat. Untick any file that isn't Cian's.") is the directive's rule.

---

## 8. Already meets

- **Hard rules:** no exclamation marks, emoji or italic emphasis in any shipped string.
- **Spelling:** British and Irish spelling is consistent — colour, centre, organisation, licence (noun), cancelled, defence, minimise, and practise (verb) / practice (noun), as in "Cian practised" and "Log a practice". Dictation runs in `en-IE`.
- **Words and buttons:** the live app uses no banned or hype words. Buttons are mostly plain verbs: "Add a player", "Take the register", "Delete permanently", "Keep my account", "Send reset link".
- **Notifications:** the one-shape rule matches the directive's tone — names first, one fact per line, no instructions or encouragement.
- **Native prompts and import privacy:** the native permission prompts (`ios/App/App/Info.plist`) are full, specific sentences. The import's privacy lines (`22339–22346`) are specific and true.
- **Honest empty states:** Progress shows "No lessons yet" and draws nothing; Attendance shows "No register taken yet" rather than a 100% nobody earned. Progress uses real lesson data with units (HI, WTN).
- **Errors, pricing and badges:** there are good error models to copy (§3.5). The live app shows no price and no "New" or "Now live" badge.

---

## Appendix A — hard-rule breaches, in full

**Emoji:** none. **Exclamation marks:** none. **Italic words:** none.

**Pictographs used as words:**
1. `Nosca.jsx:7739`: "★" in "4.6 ★ · 3 reviews" on the Your coach screen (live). Rewrite as in §3.7.
2. `Nosca.jsx:12741`: "✓" and "·" as drill markers in the shared season report (live). Rewrite: "4 of 6 done", then each drill followed by "Done" or "Not yet".
3. `Nosca.jsx:27154`: "Empty ✓" in the harness toolbar. Rewrite: "Empty", with the pressed state shown by style.
4. `push.js:222`: "(Share → Add to Home Screen)" (live). Rewrite: "On an iPhone or iPad, add Nosca to your Home Screen first: tap Share, then Add to Home Screen. Turn notifications on from there."
5. `Nosca.jsx:20870`: the same sentence on the Notifications screen (live). Same rewrite.
6. `Nosca.jsx:1160`: "40 beginner → 1", the WTN field's placeholder (live). Rewrite: "From 40 (new) to 1".

**Banned words** (all in the harness; none live):
1. `Nosca.jsx:1107`: "indecision is the real distance killer." Rewrite: "Once you've picked the club, commit to it — indecision costs more distance than the wrong club."
2. `Nosca.jsx:1438`: "get real height on it". Rewrite: "When you're in trouble, lob high — a flat lob is a free smash for them."
3. `Nosca.jsx:20932`: "Quiet hours" in the harness Notifications. It's the standard name for the setting; if the rule is absolute, use "Overnight".
- "journey" appears at `21794, 21797, 21799` only as search synonyms and is never shown. No action.

**American spellings on screen:** none. The hidden search synonyms "vacation" (`20441`), "trash" (`20498`) and "licenses" (`20560`) help people find things and should stay. "SIL Open Font License" (`2530`) is a proper name.

## Appendix B — error messages with no next step (89; a few are status labels)

**Nosca.jsx:**
- 3664 "Couldn't move that lesson."
- 3973 "Not available."
- 3975 "Couldn't add that."
- 4112 "Couldn't share."
- 4284 "Couldn't ask"
- 6741 "Download failed"
- 7732 "Couldn't save that."
- 7995 "Couldn't join."
- 8220 "Couldn't copy"
- 9974 "Couldn't start the microphone"
- 12048 "Couldn't join that coach."
- 12688 "Couldn't share"
- 12852 "Couldn't load this clip"
- 13069 "Couldn't load this one"
- 13460 "Couldn't finish the recording"
- 13476 "Couldn't load the clip"
- 13523 "Couldn't play the clip"
- 13753 "Couldn't make the photo"
- 14136 "Couldn't load the clips"
- 14185 "Couldn't play the clips"
- 16178 "Couldn't make the mark-up"
- 18338 "Couldn't save the group."
- 19764 "Couldn't send"
- 19803 "That didn't send"
- 19856 "That didn't save"
- 20855 "Couldn't turn that on"
- 21323 "Couldn't open the install sheet"
- 21738 "Couldn't change your password."
- 22415 "Couldn't import"
- 22576 "Couldn't remove the import"
- 23291 "Couldn't remove it."
- 23764 "Couldn't confirm that."
- 24038 "Couldn't reach the server"
- 24066 "Couldn't record that"
- 24443 "Couldn't change that arrangement."
- 24465 "Couldn't read those lessons."
- 24486 "Couldn't cancel those."
- 24490 "Couldn't end that."
- 24778 "Couldn't save the hours"
- 25028 "Couldn't download"
- 25505 "Couldn't save the lesson"
- 25553 "Couldn't send that request."
- 25563 "Couldn't cancel that."
- 25662 "Couldn't save the tips"
- 25689 "Couldn't set those drills."
- 25703 "Couldn't set that."
- 25889 "Couldn't remove the group."
- 27503 "Couldn't book that."
- 27585 "Couldn't find that booking."
- 27742 "Couldn't offer that time."
- 27817 "Not available here"

**App.jsx:**
- 172 "Couldn't load your data."
- 302 "Couldn't load your account"

**useNoscaData.js:**
- 1037 "The upload failed."
- 1215 "Couldn't save that lesson."
- 1216 "Couldn't change that lesson."
- 1231 "Couldn't delete that lesson for the coach."
- 1238 "Couldn't ask for that."
- 1254 "Couldn't remove that lesson."
- 1267 "Couldn't remove that file."
- 1334 "Couldn't change that drill."
- 1342 "Couldn't remove that drill."
- 1356 "Couldn't change that one."
- 1512 "Couldn't change that booking."
- 1552 "Couldn't call that day off."
- 1567 "Couldn't call those off."
- 1620 "Couldn't confirm that booking."
- 1643 "Couldn't remove that."
- 1719 "Couldn't end that arrangement."
- 1776 "Couldn't save your details."
- 1805 "Couldn't read that picture."
- 1808 "Couldn't save the picture."
- 1890 "That didn't send."
- 1913 "That didn't save."
- 1967 "Couldn't update that lesson."
- 1983 "Couldn't save that review."
- 2022 "Couldn't read the codes."
- 2031 "Couldn't make a code."
- 2037 "Couldn't revoke that code."
- 2042 "Couldn't change that."
- 2071 "Couldn't answer that request."
- 2082 "Couldn't withdraw that."
- 2108 "Couldn't rename it."
- 2427 "Couldn't confirm your account."

**Other files:**
- AuthContext.jsx:123 "Couldn't read your profile."
- AuthContext.jsx:141 "Couldn't reach the database."
- push.js:242 "Couldn't start the service worker"
- useDownloads.js:163 "The download failed"

Many of these are fallbacks shown when the server refuses, because a lost connection already becomes NO_REACH. A next step is still owed.

## Appendix C — interpuncts joining clauses (21)

**Nosca.jsx:**
- 13225 "Asked to delete · waiting on the player"
- 23312 "… is asked first · deleted for both once they say yes" → "Cian is asked first. If they agree, it's deleted for both of you."
- 22401 and 22414 "Import paused · choose the file again" → "The import is paused. Choose the same file again to carry on."
- 22454 "Every lesson they import is marked as theirs · you can remove any of them" (§3.2)
- 22704 "Videos take a while to upload · the lessons reach the player once every file is in" (§3.2)
- 22833 "Group chat · untick any file that isn't Cian's"
- 22852 and 22853 "… messages go to Anthropic to be sorted · no photo, video or voice note is sent" → two sentences
- 22905 and 22908 "Notes start empty for Saoirse · tap a line to add it" → "Saoirse's notes start empty. Tap a line to add it."
- 22970 "Recap · added to …" → use a comma
- 24032 "Importing · wait or stop it first" (§3.2)
- 24033 "Uploading · try again in a moment" (§3.2)
- 24490 "Lessons cancelled · couldn't end the arrangement" (§3.2)
- 25420 "Couldn't make the mark-up · the clip went up as filmed" (§3.2)
- 25690 "… · not added to your drills" → "3 drills set for Cian. Gate drill wasn't added to your library."
- 16862 "… · one reading so far" (§3.7)
- 7903 "Meanwhile, your family · Byrne family" (§3.4)

**Other files:**
- chatImport/source.js:14 "Couldn't read the file · choose it again"
- chatImport/job.js:927 "… · videos may take a moment to show" → "12 lessons imported. Videos may take a moment to appear."
- chatImport/plan.js:54–55 "Tip · …", "Drills · …" in the note draft → "Tip: …"
- digest.mjs:61–62 (§3.2)

## Appendix D — the public harness (?demo, #demo, /demo)

Medium as a whole, because the public reads the harness as the product.

**Invented figures:**
- "Marcus watched 95% of your review" and "You've coached 100 lessons on Nosca" (`2396–2406`)
- "Dan Okafor hasn't booked in 21 days" · "Consider a check-in" (an instruction inside a notification) (`2396–2406`)
- "Lesson tomorrow at 4:30 pm" · "12°C, light wind" (`2396–2406`)
- "About 3 sessions left before … Worth sharpening …" (`4015`)
- a phone-frame battery reading "82%" (`27257`)
- "Twelve years coaching, mostly short game." (`20784`)

**Made-up testimonials** (`4098–4100`): "Completely changed how I practise …", "My handicap is down four in a season.", "Would like a bit more on course management."

**Selling or money copy:**
- "Share this with players. They join free, in seconds." (`11804`)
- "… completed drills and revenue." (`20927`)
- "Package running low", "told, packages extended", "Returned to their package." (`27207, 24137, 27603`)
- "Pays in cash" (`144`)

**Features that don't exist:**
- Connections to Apple Health, Universal Tennis, Concept2, Strava and Playtomic (`5279–5291`)
- "Handicap and WTN now live under your stats — tap "Edit stats" …" (`20816`)
- "Change delivery time" and the FAQ rows, which do nothing (`20928, 21449`)
- "Milestones · Streaks and anniversaries", "Progress worth celebrating", "Product news" (`2409–2415`)

**Breaks the app's own rules:**
- relative ages "9m", "3d ago", "2 days ago" (`2396, 24266, 5455`)
- "02 Jun" with a leading zero (`143`, `23524–23527`)
- 24-hour "09:15" (`2455`)
- "published" where the app says "logged" (`2403, 14736, 27194, 27220`)
- "Go to dashboard" (`11801`)
- "Morning, Saoirse", shown at any hour (`27066`)
- a group thread, which the live app deliberately doesn't have (`2458`)