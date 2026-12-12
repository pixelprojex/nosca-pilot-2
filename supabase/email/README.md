# Nosca's emails: the sender and the six templates

Written 11 December 2026 for the domain nosca.ie, and brought up to date on 12 December, once the sender was working.

**Where things stand (12 December).**

| | What | State |
|---|---|---|
| 1 | Resend sends for nosca.ie (Parts 1 to 5) | **Done**, 11 December |
| 2 | Supabase sends through Resend (Part 6) | **Done**. Working since 21:51 on 11 December |
| 3 | Rate Limits (Part 7) | Check it says 60 |
| 4 | URL Configuration: the Site URL becomes `https://nosca.ie` (Part 8) | The Site URL works: the emails' mark loads from it (12 December). Check the Redirect URLs |
| 5 | The six templates, Nosca's own design (Part 9) | The second design pasted and working on 12 December (a reset arrived at 12:54). **The third, a white page, is on the new setup page to paste** |
| 6 | Test (Part 10) | The reset email works. The other five after 5 |
| 7 | The Nosca rings beside "Nosca" in Gmail, where a pink N is now (Part 17) | **To do**: a Google Account for info@nosca.ie with the picture, about ten minutes with a parent |

**The setup page does 4, 5 and 6 for you.** It is the **Email setup** page published with this work: every template with a Copy button for its subject and another for its body, a preview of how it arrives, and the exact clicks; then the URL Configuration with Copy buttons, and the test. You do not need to open these files to follow it.

**The Supabase project is named nosca.test.** Wherever this guide says "Supabase", it means that project.

**What is in this folder:**

- the six emails Supabase sends, in Nosca's own design: `confirm-signup.html`, `invite-user.html`, `magic-link.html`, `change-email.html`, `reset-password.html` and `reauthentication.html`;
- this guide.

The six files are written by `node scripts/email-templates.mjs` from one design and one list of words. To change a word, change it there, run it, and paste the new file into Supabase. The mark they show is `public/email/mark.png` (Part 16).

---

## The short version

1. ~~Find where nosca.ie's DNS lives (Part 1).~~ Done: it is Netlify DNS.
2. ~~Make a Resend account and add nosca.ie in the Ireland region (Part 3).~~ Done.
3. ~~Add Resend's records to nosca.ie's DNS, copied from Resend's own page (Part 4).~~ Done, and verified.
4. ~~Make a key that can only send (Part 5).~~ Done.
5. ~~In Supabase, SMTP Settings (Part 6).~~ Done. Then check Rate Limits (Part 7).
6. **Now:** on the setup page, URL Configuration (Part 8) and the six templates (Part 9).
7. **Then:** test (Part 10).

---

## Before 11 December: why the sender came first

Until 11 December Supabase sent Nosca's emails through its own built-in test service. Supabase's guide says that service "will refuse to deliver messages to addresses that are not part of the project's team", sends two emails an hour for the whole project, and offers "No SLA guarantee". So anyone outside the Supabase team who signed up while **Confirm email** was on (**Authentication › Sign In / Providers › User Signups**) was refused at Create account ("Email can't be sent to this address yet"), and no account was made. They can sign up now.

On the Free plan, a project created on or after 3 June 2026 cannot edit its email templates while it uses the built-in service ("Set up custom SMTP to edit templates"). That is why the sender came before the templates.

---

## Part 1. Where nosca.ie's DNS lives (done)

DNS is nosca.ie's public list of settings: where its email goes, who may send email for it, where the website is.

`https://dns.google/resolve?name=nosca.ie&type=NS` names the company that keeps that list. For nosca.ie it answers `dns1.p07.nsone.net` to `dns4.p07.nsone.net`: names ending `nsone.net` like these are **Netlify DNS**, so nosca.ie's records are kept in Netlify, beside the site.

If nosca.ie ever moves, the same check names the new host:

| The nameservers end in | DNS is managed at |
|---|---|
| `nsone.net` (dns1 to dns4) | Netlify DNS: Netlify › **Domains** › nosca.ie |
| `blacknight.com` | Blacknight |
| `reg365.net` | Register365 |
| `dnsireland.com` | LetsHost |
| `ns.cloudflare.com` | Cloudflare |

Two checks that should never change because of email:

- `https://dns.google/resolve?name=nosca.ie&type=MX`: the servers that receive mail for info@nosca.ie. **Leave these alone.**

**Where nosca.ie's mailbox lives (12 December).** fionn@nosca.ie is a **Titan** mailbox, on Titan's European servers (bought through the domain's registrar), and info@nosca.ie is an extra address that delivers into it. The Google code for info@'s Google Account arrived there. To read it in iPhone Mail: Settings › Apps › Mail › Mail Accounts › Add Account › Mail Account, IMAP, incoming `imap0101.titan.email` (993, SSL), outgoing `smtp0101.titan.email` (465, SSL), username fionn@nosca.ie and the Titan password, in both password boxes. The plain `imap.titan.email` answers "wrong password" for a European account. Titan blocks other apps while two-step login is on unless an application password is used. Before DMARC is ever moved past `p=none`, Titan must sign nosca.ie mail with DKIM too, or mail sent from Titan goes to spam.
- `https://dns.google/resolve?name=nosca.ie&type=TXT`: a line starting `v=spf1` is nosca.ie's own SPF record. **Leave it alone.**

On these pages, `"Status": 0` means the name exists and `"Status": 3` means it does not. Both are normal.

---

## Part 2. Why Resend (done)

- Supabase lists it first among the services that work with it, and Resend publishes a Supabase guide.
- Its free plan covers the pilot: 3,000 emails a month, 100 a day.
- It sends from Ireland (Amazon's eu-west-1 region), chosen when nosca.ie was added.
- Open and click tracking are off by default. Click tracking rewrites links, which would break the emails' links.
- Its data processing agreement covers every account automatically.

Resend is a US company, and keeps account data, email metadata and logs in the United States whatever the region (Part 14). Brevo, a French company that keeps its data in the EU, is the alternative if that ever matters more than ease.

---

## Part 3. The Resend account and nosca.ie (done)

In Resend, **Domains** lists nosca.ie, in the region **Ireland (eu-west-1)**, with the records it asked for and their state. The region cannot be changed without removing the domain and adding all its records again.

Until a domain is verified, Resend sends test emails only to your own address.

---

## Part 4. The DNS records (done; for reference and for any fix)

### Copy every record from Resend's page, never from this guide

Resend's page for nosca.ie (**Domains › nosca.ie**) lists the records it needs, with a copy button beside each value. **Those are the records.** Resend has changed which records it asks for before: on 11 December this guide listed an older set, and following it cost an evening. So copy each one from Resend's own page, every time.

What Resend's page asked for on 11 December, as an example only:

| Where on Resend's page | Type | Name | Value (nosca.ie's, as an example) |
|---|---|---|---|
| Domain Verification (DKIM) | TXT | `resend._domainkey` | a long value starting `p=`, unique to the account: copy it whole |
| Enable Sending | CNAME | `send` | `send.forge.rmta.net` |
| Enable Sending | CNAME | `rsend` | `rsend-euw1.forge.rmta.net` |

And one record Resend recommends but does not make for you:

| What it is for | Type | Name | Value |
|---|---|---|---|
| DMARC: what an inbox does with mail that fails the checks | TXT | `_dmarc` | `v=DMARC1; p=none;` |

What they do, in a line each:

- **DKIM** (`resend._domainkey`): Resend signs every email as nosca.ie's own, and inboxes check the signature against this record.
- **The two CNAMEs** (`send`, `rsend`): they point two names under nosca.ie at Resend's sending service, which then answers for them itself (where bounces go, and the check that Resend may send for nosca.ie).
- **DMARC** (`_dmarc`): `p=none` reports only and blocks nothing. A domain has one `_dmarc` record, never two. Stay on `p=none` until you know your own mailbox also signs nosca.ie mail.

### A CNAME stands alone on its name

**A CNAME cannot share its name with any other record.** If `send` already has another record (the older guide asked for an MX and a TXT on `send`), the CNAME cannot be added, or does not work, until those are gone. So:

1. In your DNS (Netlify › **Domains** › nosca.ie › the DNS records), find every record whose name is `send` (shown as `send.nosca.ie`) or `rsend`.
2. **Delete every one that is not the CNAME Resend asked for.**
3. Then add the CNAME, copied from Resend's page.

None of this touches info@nosca.ie: mail *to* nosca.ie follows nosca.ie's own MX records, and `send` and `rsend` are different names.

### How to type a record

- **Name:** most DNS hosts add `nosca.ie` themselves, so type `send`, `rsend`, `resend._domainkey` or `_dmarc`. If the saved record then reads `send.nosca.ie.nosca.ie`, delete it and add it again with the short name.
- **Value:** copy it with the button on Resend's page and paste it. A CNAME's value has no `http` and no `@`. Some hosts show a dot at its end, which is fine.
- **TXT values** go in without quotes. Many hosts show quotes around them afterwards; that is normal.
- **TTL:** leave the host's default (or 3600).

### Check, then verify

1. **Wait ten minutes, then open these.** Each should show the value Resend's page shows:
   - `https://dns.google/resolve?name=resend._domainkey.nosca.ie&type=TXT`: a value starting `p=`.
   - `https://dns.google/resolve?name=send.nosca.ie&type=CNAME`: `send.forge.rmta.net.` on 11 December.
   - `https://dns.google/resolve?name=rsend.nosca.ie&type=CNAME`: `rsend-euw1.forge.rmta.net.` on 11 December.
   - `https://dns.google/resolve?name=_dmarc.nosca.ie&type=TXT`: `v=DMARC1; p=none;`, if you added it.
   - `https://dns.google/resolve?name=nosca.ie&type=MX`: exactly what it showed before. Your mail still goes where it went.

   Use `type=CNAME` for the two CNAMEs: asked with another type, the page answers through the CNAME and the result is confusing.
2. **In Resend, Domains › nosca.ie shows each record's state.** Verification usually completes within minutes of the records appearing, and sometimes takes a few hours.
3. **If a record failed, fix it, then press Restart** on Resend's domain page: it starts the verification again.
4. **Tracking stays off:** on the domain's **Configuration** tab, leave click tracking and open tracking off.

---

## Part 5. The key Supabase uses (done)

In Resend, **API Keys** holds the key Supabase uses: permission **Sending access**, domain **nosca.ie**. A key that can only send cannot change the account if it ever leaks.

Resend shows a key once, and it starts `re_`. It lives only in Supabase's SMTP Settings: never in an email, a note or the repository. If it is lost, delete it in Resend, make another, and paste the new one into Part 6.

---

## Part 6. Supabase: SMTP Settings (done)

**Where:** Supabase › **nosca.test** › **Authentication** › **Emails** › the **SMTP Settings** tab.

| Field | What it holds |
|---|---|
| Enable custom SMTP | on |
| Sender email address | `info@nosca.ie` |
| Sender name | `Nosca` |
| Host | `smtp.resend.com` |
| Port number | `465` |
| Username | `resend` |
| Password | the key from Part 5 (it starts `re_`; the field reads "Stored password is hidden") |

- **info@ as the sender** means a reply reaches you: it is Nosca's public address.
- **Port 465, never 2465.** Supabase encrypts the connection from the first moment only on 465. If sending ever times out, try 587. Never 25, never 2465.

---

## Part 7. Supabase: Rate Limits (check)

**Where:** Supabase › **nosca.test** › **Authentication** › **Rate Limits**.

- **Rate limit for sending emails:** Supabase sets 30 an hour when custom SMTP goes on. **For the pilot, 60.** Every sign-up, every "Resend email" and every reset counts. 60 is enough for a squad signing up in one evening.
- **Minimum interval per user:** leave it at 60 seconds. It stops anyone being sent two emails within a minute.
- **Save changes.**

**Resend's free plan stops at 100 emails a day** (the day resets at midnight UTC), and a sign-up whose email fails is not created. Before a launch day, move Resend to Pro, then raise this limit.

---

## Part 8. Supabase: URL Configuration (to do: on the setup page)

**Where:** Supabase › **nosca.test** › **Authentication** › **URL Configuration**. Write down what is there now, so you can undo it.

1. **Site URL:** `https://nosca.ie`, with no slash at the end. **Save changes.**
   - Every email's link is built on it: `{{ .SiteURL }}/confirm?…` is `https://nosca.ie/confirm?…`.
   - The mark in every email is `{{ .SiteURL }}/email/mark.png`, `https://nosca.ie/email/mark.png`.
2. **Redirect URLs:** **Add URL**. In the box, add these four, choosing **Add URL** for each new line, then **Save URLs**:
   - `https://nosca.ie/**`
   - `https://www.nosca.ie/**`
   - `https://nosca.netlify.app/**`
   - `https://nosca-pilot-2.netlify.app/**`

**Why these.**

- nosca.ie is the app's address now; nosca.netlify.app serves the same app, and nosca-pilot-2.netlify.app is the address on the printed cards, which forwards.
- The Site URL's own host is always allowed. The list matters only for links Supabase builds itself (`{{ .ConfirmationURL }}`), which Nosca's six emails no longer use, so a bare address (with no `/**`) is not needed here.
- Never add `**` alone: it would allow sending people anywhere. Leave any `localhost` lines; remove anything that is not yours.
- **The App Store and Google Play app needs nothing here.** Only if it later opens email links itself, with its own scheme (`ie.nosca.app://…`), would that scheme go here.

---

## Part 9. Supabase: the six templates (to do: on the setup page)

**Where:** Supabase › **nosca.test** › **Authentication** › **Emails** › the **Templates** tab. Under **Authentication** the six are listed by these names. For each: open it, paste the subject into **Subject**, paste the body into **Body** (it opens on **source**: click into the box, select everything, paste), then **Save changes**.

| The template, as Supabase names it | Subject | Body | When Supabase sends it |
|---|---|---|---|
| Confirm sign up | `Welcome to Nosca` | `confirm-signup.html` | after sign-up |
| Invite user | `You’re invited to Nosca` | `invite-user.html` | when you invite someone from **Authentication › Users** |
| Magic link or OTP | `Your Nosca sign-in link` | `magic-link.html` | when a one-tap sign-in link is asked for |
| Change email address | `Confirm your new email for Nosca` | `change-email.html` | when an account's email is changed |
| Reset password | `Reset your Nosca password` | `reset-password.html` | when someone taps Forgot password? |
| Reauthentication | `{{ .Token }} is your Nosca code` | `reauthentication.html` | when the app asks for a code to confirm it's you |

The setup page has a Copy button for each subject and each body, so nothing is typed.

**The design (12 December, the third).** The founder, of the second design (the website's ivory edge to edge) as it arrived in the Gmail app: "it just looks very tacky having that one color box in the middle … a white background might be better, or like a dynamic background that changes to white or black depending on whether your phone is on light or dark mode". So an email paints no background at all: it is the mail app's own page with the words on it, white in light and black in dark, with no box and no edge, as Apple's, Airbnb's and Linear's emails sit in Gmail. One column of 560 at most, on the left like a letter: the cast gold mark beside NOSCA, small, as the business card sets it; a headline in Fraunces (Georgia in Gmail, which loads no font); "Hello Cian,"; one or two short sentences; the key; one quiet line; a hairline and "Nosca · Made in Ireland · nosca.ie". The key is the app's own: a capsule of the bottle green on a 4px ledge of a deeper green, its word white and bold, as wide as its words. The gold mark and the green key are the only colour. Every word is text, so an email still reads with pictures off. It supersedes the ivory card with the green top of the first design (11 December) and the ivory page of the second (the morning of 12 December).

**Hello Cian.** Every email opens with the person's first name, from the account's `user_metadata.first_name`: sign-up sends it, and `supabase/nosca.sql` gives every older account one from its profile's name and keeps it in step when the name changes on Account (section 5, "THE EMAILS' FIRST NAME"), once the file is run again. Until then an older account is greeted by its whole name ("Hello Cian Murphy,"), and an account with no name at all by "Hello,".

**Keep the links exactly as written.** Each key goes to the app's own page, `{{ .SiteURL }}/confirm?token_hash={{ .TokenHash }}&type=…`, where the person taps once (Part 12). Supabase's own `{{ .ConfirmationURL }}` is not used: a mail scanner spends it by opening it.

**What Supabase checks.** It runs each template through SpamAssassin and lists any "Issues to resolve". With custom SMTP on, a template still saves. **Preview** shows roughly how it looks ("Email rendering may differ").

**Tested before it reached you:** each file filled the way Supabase fills it (Go's `html/template`), with a first name, with only a whole name, with no name, with no details at all, and with a name holding an apostrophe and HTML: it parses, and the email sent is the file with the values put in. Previews of each at 390 and 600 wide: light; dark as Apple Mail draws it; with every style thrown away; as Gmail draws it; and as the Gmail apps recolour it in dark (an approximation: see Part 16).

**The variables a template can use** (each template lists its own under the box):

| Variable | What it holds |
|---|---|
| `{{ .SiteURL }}` | the Site URL from Part 8 |
| `{{ .TokenHash }}` | the one-time token, hashed: Nosca's links are built from it |
| `{{ .Token }}` | a six-digit code: the Reauthentication email shows it |
| `{{ .Email }}` | the account's email address |
| `{{ .NewEmail }}` | the new address (Change email address only) |
| `{{ .ConfirmationURL }}` | Supabase's own link. Opening it spends it, so Nosca's emails do not use it |
| `{{ .RedirectTo }}` | the address the app asked for |
| `{{ .Data }}` | the account's details (`user_metadata`), handed to all six. Only the first name is used ("Hello Cian,"), falling back to the whole name, then to none |

---

## Part 10. Test it (to do)

**First, the quick test.** On nosca.ie, choose **Sign in › Forgot password?**, and enter the email your own Nosca account uses. "Reset your Nosca password" arrives in Nosca's design; **Choose a new password** opens the app on **New password**.

- **Supabase sends nothing to an address with no account,** but the app still says it was sent: that is on purpose, so nobody can find out who has an account. If nothing arrives, check the address is your account's.
- Each address gets one email a minute at most, only the newest link works, and a link lasts an hour.

**Then, if you have time,** with a Gmail address and an Outlook or Hotmail address:

1. Make a test account at nosca.ie: **Create account › Join as › Player** (a player needs no access code). "Confirm your email for Nosca" arrives.
2. Check it is in the Inbox, from **Nosca <info@nosca.ie>**, with the mark showing (if not, "Show images"), and that **Confirm email** opens the app signed in.
3. **Gmail:** open the email, **⋮** (More) › **Show original**. It should read **SPF: PASS**, **DKIM: 'PASS' with domain nosca.ie** and **DMARC: 'PASS'**.
4. **Outlook.com,** on a computer: **…** › **View** › **View message source**. The `Authentication-Results:` line should hold `spf=pass`, `dkim=pass` with `header.d=nosca.ie` and `dmarc=pass`.
5. **mail-tester.com** gives a score out of 10 for one email sent to the address it shows. Aim for 9 or better. A small deduction for "HTML only" is expected: Supabase sends no plain-text version.
6. Tidy up in **Authentication › Users**: open each test account and **Delete user**. **Send password recovery** there sends a reset to any account, a quick way to test again later.

---

## Part 11. When something goes wrong

**Where to look:** the app's own message at that moment; then Supabase › **nosca.test** › **Logs › Auth** (one day of logs on the Free plan); then Resend's list of emails (if nothing is there, Supabase never reached Resend).

| What you see | What it means | What to do |
|---|---|---|
| The app says "Email can't be sent to this address yet" | Supabase is not using Resend | Part 6: check Enable custom SMTP is on and saved |
| "Error sending … email", with `535 … Authentication credentials invalid` in the log | The username or the key is wrong | Username `resend`; Password the whole key starting `re_`. A deleted key fails too: make a new one |
| The same error with a timeout, "EOF", "connection reset" or a TLS error | The port or the host is wrong | Host `smtp.resend.com`, Port `465` (or 587) |
| The same error with "not verified" or "domain" | nosca.ie is not verified in Resend, or the sender is not on nosca.ie | Part 4, then Restart; Part 6 |
| Resend shows a record failed, or a CNAME will not save | Another record is on the same name | Part 4, "A CNAME stands alone on its name", then Restart |
| "Too many emails just now. Try again in an hour" | Supabase's hourly limit | Part 7 |
| "For security purposes, you can only request this after 42 seconds." | The one-minute rule for each person | Wait a minute |
| An error about a daily or monthly quota | Resend's free plan: 100 a day, 3,000 a month | Wait for the next UTC day, or move Resend to Pro |
| The email lands in Spam, or DMARC fails | DKIM is missing or mistyped | Part 4 |
| The email arrives in the old plain design | The template was not saved, or Saved on another template | Part 9 |
| The mark is missing but the words are there | The mail app blocks pictures, or the Site URL is not `https://nosca.ie` | "Show images"; Part 8 |
| "That link has expired or was already used" | The link is over an hour old, a newer email was asked for since, or it was already tapped | Tap the key under the message: it goes where a new one is asked for |
| No email arrives, and nothing shows in Resend or in the logs | That address has no account, or it was mistyped | Check the address |

---

## Part 12. Links a mail scanner can't use up

### Why

Some mail systems open every link in a new email before the person sees it, to check it for danger (Microsoft Defender's Safe Links, many schools', clubs' and companies'). Supabase's own link is single-use and opening it spends it, so the scanner used it first and the person met "That link has expired or was already used". Supabase's docs describe this ("Email prefetching") and give the fix Nosca uses: a link to the app's own page, where only a person's tap spends the token.

### How every link works

- **Each email links to** `{{ .SiteURL }}/confirm?token_hash=…&type=…`, and the type says which email it was: `email` (Confirm sign up), `invite`, `magiclink`, `email_change` or `recovery` (Reset password).
- **Opening the page spends nothing.** The app reads the link off the address before anything else, keeps it for the tab and clears the address (`HELD_LINK` in `src/lib/supabase.js`).
- **The page says what the email was for, and has one key** (`ConfirmLink` in `src/pages/Auth.jsx`). Only that tap asks Supabase to check the link (`verifyOtp`), with the type Supabase documents for it (`LINK_KINDS`): `email`, `invite`, `email_change` or `recovery`. A magic link is checked as `email`: Supabase calls `magiclink` and `signup` deprecated.

| The email | The page | The key | After the tap |
|---|---|---|---|
| Confirm sign up | Confirm your email | Confirm email | the app, signed in |
| Invite user | You're invited | Accept invitation | **Choose a password**, then the app |
| Magic link or OTP | Sign in | Sign in | the app, signed in |
| Change email address | Confirm your new email | Confirm change | the app on the new address; where the email went to both addresses, the first tap says to confirm at the other |
| Reset password | Reset password | Continue | **New password**, then the app |

- **A reset is never checked as `email`:** the server would sign the person in instead of opening New password.
- **An invitation asks for a password** because the invited person has none of their own yet (the auth server leaves that to the app).
- **A spent or expired link says so,** and its key goes where a new one is asked for: Reset password for a reset or an invitation, Sign in for a sign-up or a magic link, Done for a change of email. With no connection, it says so and keeps the key. Back sets the link aside.
- **Links sent before 11 December still work** (`detectSessionInUrl`, `LINK_ERROR`).
- **Reauthentication has no link.** It shows a six-digit code to type into the app. The app does not ask for one yet: Supabase sends it only if the app calls for a code (`reauthenticate`). Keep **Secure password change** off (Authentication › Sign In / Providers › Email) until it does, or a password change in an older session would need a code the app cannot take.
- **Proof:** `scripts/e2e/email-link.cjs` (13 checks): opening and reloading send nothing; one tap is one request of the right type; a reset opens New password; a sign-up, a magic link and a change of email open the app; an invitation asks for a password first; a change of email at both addresses; spent links; Back; no network; 320 wide.

---

## Part 13. Costs

- **Resend Free: nothing.** 3,000 emails a month and 100 a day, with no pay-as-you-go: email 101 of the day fails.
- **Resend Pro: $20 a month,** with no daily cap. Move to it when a day might pass 100 emails (a launch, a big club joining) or a month 3,000. Check resend.com/pricing for the current numbers.
- **Supabase:** nothing for custom SMTP on the Free plan.
- **DNS:** nothing.

---

## Part 14. GDPR

- **Resend is one of your processors.** It receives each recipient's email address and the email itself, and keeps records of what it sent.
- **The agreement is already in place:** Resend's data processing agreement (resend.com/legal/dpa) covers every account and includes the EU standard contractual clauses. Download a copy for your records.
- **Where the data is:** it sends from Ireland, and keeps account data, email metadata and logs in the United States, under those clauses. Its sub-processors are listed at resend.com/legal/subprocessors; the sending runs on Amazon SES.
- **The Privacy Policy should say so.** Suggested wording for `LEGAL.privacy` in `src/Nosca.jsx`:

  > **Who helps us run Nosca.** Supabase stores your account and what you add to Nosca, and Netlify serves the app. Resend sends the emails that confirm your address and reset your password. Each is our processor under a data processing agreement. Resend sends from Ireland and keeps its records in the United States, under the European Commission's standard contractual clauses.
- **Your own records:** add Resend to your record of processing (Article 30), with the agreement's date and the basis for the transfer.
- **Personal details stay out of the emails.** Only Change email address names an address, and only the account's own two.

---

## Part 15. Undo

- **One template:** open it under **Templates** and choose **Reset template**. It goes back to Supabase's own.
- **URL Configuration:** put back the Site URL you wrote down, and delete the lines you added under Redirect URLs.
- **The sender,** in this order:
  1. Supabase's **SMTP Settings**: switch off **Enable custom SMTP**. Supabase warns this "will reset any custom email templates and reduce the email rate limit to 2 emails per hour".
  2. Resend's **API Keys**: delete the key. Then, under **Domains**, remove nosca.ie.
  3. DNS: delete the records you added (`resend._domainkey`, `send`, `rsend`, and `_dmarc` if you added it). Nothing else was changed, so mail to info@ is exactly as before.
- **Rate Limits:** put back 30 emails an hour.

---

## Part 16. Good to know

- **The mark** in every email is `public/email/mark.png`, at `{{ .SiteURL }}/email/mark.png`, shown at 32 by 20 beside NOSCA: the cast gold piece on no ground, rendered by `python3 scripts/cast-mark.py`, with `mark@2x.png` for the mail apps that read `srcset`. It reads on a white page and on a black one. Where pictures are blocked, "Nosca" shows in its place, and every word is still there.
- **Outlook.** Supabase fills a template with Go's `html/template`, which removes HTML and CSS comments, so nothing relies on Outlook's conditional comments. The key is a padded cell: in Outlook on Windows its corners are square and its ledge a straight 4px band. That program also draws the column the width of its reading pane (it reads no `max-width`); every other mail app keeps it at 560.
- **Dark mode.** The emails say they have a dark of their own (`color-scheme: light dark`). Apple Mail and the iPhone's Mail use it: a black page, light words, the key a step lighter. Outlook.com's dark mode is answered through the marks it leaves (`data-ogsc`, `data-ogsb`). The Gmail apps read none of it and recolour an email themselves: Android darkens light grounds and lightens dark words; the iPhone app turns every colour over, dark grounds and white words too. Because the email paints no ground, Gmail's own page shows through in both; the key's green is painted as a picture (a `linear-gradient` of one colour), which Gmail leaves alone; and its white word is kept white on the iPhone by two blended layers only Gmail reads (Rémi Parmentier's fix with `mix-blend-mode`). The previews approximate Gmail's recolouring, which Google does not document and changes without notice: **look at one email in the Gmail app on an iPhone in dark mode** before calling the design done.
- **Fonts.** Fraunces, from Google Fonts, where a mail app loads it (Apple Mail does); Georgia elsewhere, Gmail included. The body is the phone's own face.
- **The inbox preview** (the grey line under the subject) is a hidden sentence at the top of each email, "Choose a new password for your Nosca account.", so the inbox does not read "Nosca NOSCA Reset your password". It never opens with "Hello": with only a whole name on the account it read "Hello Fionn Breathnach, here's …". A hidden line at the very end carries the email's own token, so Gmail, threading two resets together, does not fold the second one's foot away as repeated text.
- **How long a link lasts** is **Authentication › Sign In / Providers › Email › Email OTP expiration**: 3600 seconds by default, an hour. The emails say a link works once, and not how long, until that setting has been checked.
- **Security notices** (Password changed, Email address changed and the others under **Security** on the Templates tab) are separate templates, sent only when switched on there. They are not designed yet.
- **The app's own Resend email link,** on the screen after sign-up, sends Confirm sign up again. It has nothing to do with Resend the company.

---

## Part 17. The picture beside Nosca's name in an inbox (to do)

**What the founder saw (12 December):** in the Gmail app on an iPhone, a pink circle with an N beside "Nosca" ("How do I change it to the Nosca logo?").

**Why.** Gmail shows a picture beside a sender only when the address the email came from (info@nosca.ie) belongs to a Google Account with a profile picture, or the reader has saved the sender in their contacts with one, and only when the email passes Gmail's sender checks (Nosca's do: Resend signs them for nosca.ie, Part 4). info@nosca.ie has no Google Account, so Gmail draws an N on a colour it picks. Nothing in a template can change it.

**The picture** is `docs/brand/nosca-sender-picture.png`, 1024 square: the cast gold rings on the brand's bottle green (`#123C30`), two thirds of the width, so they read in Gmail's 40-point circle and the corners of their box stay well inside it. `python3 scripts/sender-picture.py` writes it with `scripts/cast-mark.py`'s own renderer.

**Today: €0, about ten minutes, with a parent.** Google's minimum age for an account in Ireland is 16, so a parent makes the account with their own birthday and keeps it for Nosca. nosca.ie's email is with Titan, not Google Workspace, so info@nosca.ie is free to have a Google Account of its own. On a computer:

1. Save `docs/brand/nosca-sender-picture.png` (the setup page has a **Save picture** key).
2. Open a private window: in Chrome, **⋮** › **New Incognito window**; in Safari, **File** › **New Private Window**.
3. Go to **accounts.google.com/signup**.
4. Type `Nosca` as the first name, leave the last name empty, and click **Next**.
5. The parent types their birthday and gender, and clicks **Next**.
6. On the page that offers a new Gmail address, click **Use your existing email**.
7. Type `info@nosca.ie` and click **Next**.
8. Open the inbox where info@nosca.ie's email arrives and find Google's email with a six-digit code.
9. Type the code into Google's page and click **Next**.
10. Make a strong password, save it in the parent's password manager, and click **Next**.
11. If Google asks for a phone number, use the parent's, and type in the code it texts.
12. Click **I agree**.
13. Go to **myaccount.google.com** and click **Personal info**.
14. Click **Profile picture**, then **Change** (or **Add profile picture**).
15. Click **Upload from computer** and choose `nosca-sender-picture.png`.
16. Leave the crop as it is and click **Save as profile picture**.
17. Go to **aboutme.google.com**, click **Profile picture**, and check it says **Anyone**; if not, choose **Anyone**.

If step 7 says the address is already used, info@nosca.ie already has a Google Account: sign in to it at accounts.google.com (**Forgot password?** if need be) and do steps 13 to 17.

**Check it the next day:** on nosca.ie, **Sign in › Forgot password?** with your own email, and open the reset in the Gmail app: the rings should be where the N was. Gmail usually takes up to a day, at most about three. A red question mark in its place would mean the email failed Gmail's sender checks.

**Where it shows:** the Gmail app on iPhone and Android, and gmail.com. Apple's Mail and Outlook keep their letter.

**Optional, €0:** the `_dmarc` record of Part 4 (`v=DMARC1; p=none;`), if nosca.ie does not have one yet. `p=none` blocks nothing. Never move it to `quarantine` or `reject` before both senders, Resend and the Titan mailbox, have been seen to pass aligned DKIM: until then it could send the founder's own mail to spam (Google's own DMARC rollout guide says the same).

**Later, once the company is registered** (BIMI, the standard behind brand logos in an inbox, needs `_dmarc` at `quarantine` or `reject` first):

- **Apple's Mail:** Apple's **Branded Mail** (Apple Business, free) shows the logo, for a company Apple has verified.
- **Gmail and Yahoo:** BIMI with a **CMC** certificate, about $1,000 to $1,400 a year (list prices, November and December 2026). A CMC needs the logo to have been on the domain for 12 months, checked against the Internet Archive, so December 2027 at the earliest; saving `nosca.ie/about/` in the Wayback Machine (**Save Page Now**) starts that record today, for free. The certificate's logo is an SVG (SVG Tiny PS), and should match what the archive shows.
- **Gmail's blue tick, and Apple's Mail:** BIMI with a **VMC**, about $1,450 to $1,750 a year, which needs a registered trade mark first (an EU trade mark: €850 for one class, roughly four to six months if nobody objects).
- **Outlook** shows none of these yet. **Gravatar** is read by none of Gmail, Outlook and Apple Mail.

---

## Sources (checked 11 and 12 December 2026)

**Supabase documentation**

- [Send emails with custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp): team-only sending, not for production, 30 an hour after custom SMTP.
- [Rate limits](https://supabase.com/docs/guides/auth/rate-limits) and the [Production Checklist](https://supabase.com/docs/guides/deployment/going-into-prod).
- [Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates): the variables, "Email prefetching", and `token_hash` with `verifyOtp`.
- [verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp): for an email, the types email, recovery, invite and email_change, with signup and magiclink deprecated (read through a search summary on 12 December).
- [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

**The code of Supabase's dashboard** (github.com/supabase/supabase, `apps/studio/components/interfaces/Auth/EmailTemplates/`, as of 12 December 2026): the six templates' names and purposes, the Subject and Body fields, the editor opening on source, Save changes, the Security notices, and the Free-plan template lock.

**The code of Supabase's Auth server** (github.com/supabase/auth): how a `token_hash` is checked for each type, the two-address email change, that an invited account is left for the app to give a password, that templates are filled with `html/template`, and that the mail sender encrypts from the start only on port 465. And, as of its commit of 11 December 2026 (`internal/mailer/templatemailer/templatemailer.go`), that all six templates are handed the account's `user_metadata` as `.Data`: the invitation, the confirmation, the magic link, the reset, the email change (to both addresses) and the reauthentication alike.

**Dark mode in mail apps (checked 12 December 2026):** the Discourse team's own investigation of their digest email in dark mode ([meta.discourse.org, 2023](https://meta.discourse.org/t/investigating-activity-summary-email-dark-mode-issues/282272)) and [Really Good Emails](https://reallygoodemails.com/school/feedback-fridays/stop-treating-email-dark-mode-like-an-afterthought-annett-forcier), both on Gmail for iPhone inverting every colour but leaving a one-colour `linear-gradient` as it is; Rémi Parmentier's fix for Gmail's dark mode with `mix-blend-mode` (screen round difference); [Bird's notes on each client's dark mode](https://docs.bird.com/taxi/email-and-taxi-for-email-best-practice/dark-mode/different-email-clients-in-dark-mode) (full inversion on Gmail for iPhone, partial on Android). None of it is Google's own word, which is why Part 16 asks for a look on a real iPhone. caniemail.com could not be reached from the session that wrote this.

**This repository:** `node_modules/@supabase/auth-js` 2.120.0 (`verifyOtp` raises `PASSWORD_RECOVERY` for `recovery`, and signs in with no event when the server answers with no session); `scripts/e2e/email-link.cjs`.

**Resend:** nosca.ie's own domain page, as the founder saw it on 11 December (the DKIM record and the two Enable Sending CNAMEs); [Send with Supabase SMTP](https://resend.com/docs/send-with-supabase-smtp); [Regions](https://resend.com/docs/dashboard/domains/regions); [DMARC](https://resend.com/docs/dashboard/domains/dmarc); [Open and click tracking](https://resend.com/docs/dashboard/domains/tracking); [Pricing](https://resend.com/docs/knowledge-base/what-is-resend-pricing); [DPA](https://resend.com/legal/dpa).

**DNS:** Netlify DNS answers on `nsone.net` nameservers; [dns.google](https://dns.google) for every check.

**The picture beside the name (Part 17), read through search summaries on 12 December 2026:** Resend's "How do I send with an avatar?" and its BIMI page (a CMC shows in Gmail and Yahoo); Google Account Help, "Create a Google Account" with an existing email address, "Age requirements on Google Accounts" (16 in Ireland) and "Change who can see your profile picture"; Customer.io on Gmail taking 24 to 72 hours to show a new picture; Google Workspace Admin Help, "Set up BIMI" (a VMC or a CMC, DMARC at quarantine or reject) and the Workspace Updates post of September 2024 (Gmail accepts a CMC, without the blue tick); DigiCert on a CMC's twelve months of prior use, checked against the Internet Archive; Apple's "Prepare to use Branded Mail"; Google's "Recommended DMARC rollout"; the EUIPO's fee for one class; the certificate prices from Suped's, SSL Dragon's and Verified Everywhere's comparisons (November 2026).
