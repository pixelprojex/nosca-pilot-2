# A real email sender for Nosca's sign-up and reset emails

Written 11 December 2026, for the domain nosca.ie. The two files beside this one, `confirm-signup.html` and `reset-password.html`, are Nosca's own versions of the only two emails the app sends.

**What this fixes.** Nosca sends two emails: "Confirm your email" after sign-up, and "Reset your password". Today Supabase sends both through its own built-in test service. That service sends only to the people on your Supabase team, at most two emails an hour, with no promise of delivery. After this guide, both emails come from `info@nosca.ie`, signed for nosca.ie, through a service called Resend, to anyone.

**Time.** About an hour of clicking, plus waiting for the DNS records to show up. That is usually minutes, and sometimes a few hours.

**What you need:**

- your Supabase login (the Nosca project);
- the login for wherever nosca.ie's DNS is managed (Part 1 tells you where that is);
- your own mailbox, the one that receives info@nosca.ie;
- a Gmail address and an Outlook or Hotmail address for testing (yours or a friend's);
- the two template files in the repository: `supabase/email/confirm-signup.html` and `supabase/email/reset-password.html`.

**Cost.** Nothing for the pilot (Part 13).

---

## The short version

1. Find out who runs nosca.ie's DNS, and note the records it has now (Part 1).
2. Make a Resend account and add nosca.ie in the Ireland region (Part 3).
3. Add four records to nosca.ie's DNS (Part 4). They sit beside your current email settings and do not change them.
4. When Resend says Verified, make a key that can only send (Part 5).
5. In Supabase, in this order: SMTP Settings (Part 6), Rate Limits (Part 7), URL Configuration (Part 8), the two templates (Part 9).
6. Test with Gmail, Outlook and mail-tester.com (Part 10).
7. Nothing more to build: the app already opens the new links on a page that waits for a tap, so a company's mail scanner cannot use them up (Part 12).

---

## Part 0. Why this comes first: what the built-in service does today

Checked against Supabase's own docs, the code of Supabase's dashboard and the code of its Auth server, on 11 December 2026.

- **It sends only to your own team.** Supabase's guide says: "Unless you configure a custom SMTP server for your project, Supabase Auth will refuse to deliver messages to addresses that are not part of the project's team." Every other address fails with "Email address not authorized" ([Send emails with custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)).
- **It sends 2 emails an hour, for the whole project.** That one allowance covers every sign-up, every "Resend email" and every reset. Supabase may change the number without notice.
- **It is not meant for real users.** The same guide says there is "No SLA guarantee on message delivery or uptime", and calls the service fit for demos and testing only.

**What this meant for Nosca's pilot** depends on one switch. In Supabase, open **Authentication › Sign In / Providers**, and look under **User Signups** at **Confirm email**.

- **If Confirm email is on:**
  - Anyone outside your Supabase team who tried to create an account was refused at Create account. The app showed "Email can't be sent to this address yet".
  - No account was made. The Auth server sends the confirmation email in the same step that creates the account, so a refused email undoes the whole sign-up.
  - Those people need to sign up again once this guide is done.
- **If Confirm email is off:** accounts were made without any email. But every password reset for someone outside your team was refused, with the same line.
- **Either way**, the people on your team (you) got a couple of emails an hour, often late or in spam. That matches the reset links of 28 November.
- **There is no lasting record of who was refused.** Their accounts were never created, and on the Free plan Supabase keeps logs for one day (**Logs › Auth**; search for `not authorized`). Asking the pilot's coaches is the only sure way to know.

**Do SMTP before the templates.** On the Free plan, projects created on or after 3 June 2026 cannot edit their email templates while they use the built-in service. The dashboard then says "Set up custom SMTP to edit templates". So Nosca's own templates may not even paste in until Part 6 is done. The old README had these steps the other way round.

---

## Part 1. Find where nosca.ie's DNS lives (5 minutes)

DNS is nosca.ie's public list of settings: where its email goes, who may send email for it, and so on. You will add four lines to it. First, find out which company keeps that list.

This could not be looked up from where this guide was written, so this step is yours. It takes a minute.

1. On a computer, open this address in a browser:
   `https://dns.google/resolve?name=nosca.ie&type=NS`
   You will see a page of text. Under `"Answer"`, each `"data"` is one of nosca.ie's nameservers. For example: `"data": "ns1.blacknight.com."`.
2. Find those names in this table:

   | The nameservers end in | DNS is managed at | Instructions |
   |---|---|---|
   | `blacknight.com` (ns1 to ns4) | Blacknight | Part 4, Blacknight |
   | `reg365.net` (ns0, ns1, ns2) | Register365 | Part 4, Register365 |
   | `dnsireland.com` (ns9 and ns10; or ns5 to ns7) | LetsHost | Part 4, LetsHost |
   | `ns.cloudflare.com` | Cloudflare | Part 4, Cloudflare |
   | anything else | the company those names belong to | Part 4, any other DNS host |

3. While you are there, save what nosca.ie has now. Take a screenshot of each page, or copy it into a note. You need this to undo anything, and to answer two questions in Part 4.
   - `https://dns.google/resolve?name=nosca.ie&type=MX`. These are the servers that receive mail for info@nosca.ie, and their names tell you who runs your mailbox (google.com is Google Workspace, outlook.com is Microsoft 365). **Leave these alone.**
   - `https://dns.google/resolve?name=nosca.ie&type=TXT`. Look for a line that starts `v=spf1`: that is nosca.ie's own SPF record. **Leave it alone.** If you see two lines that start `v=spf1`, that is an existing fault; mention it to whoever set up your mailbox.
   - `https://dns.google/resolve?name=_dmarc.nosca.ie&type=TXT`. If the Answer holds a line that starts `v=DMARC1`, you already have DMARC, and you will skip record 4 in Part 4.
   - `https://dns.google/resolve?name=send.nosca.ie&type=TXT`. This should have no Answer. If something is there, stop and ask before going on.

   On these pages, `"Status": 0` means the name exists and `"Status": 3` means it does not. Both are normal.

---

## Part 2. Which service sends the emails: Resend

**Resend is the recommendation**, for these reasons:

- Supabase lists it first among the services that work with it. Resend publishes a Supabase guide, and also offers a one-click connection.
- Its free plan covers the pilot: 3,000 emails a month, 100 a day.
- It sends from Ireland (Amazon's eu-west-1 region) if you choose that when you add the domain.
- Setting it up means four DNS records, on names nosca.ie uses for nothing else. Your existing email is untouched.
- Open and click tracking are off by default. Click tracking rewrites links, which breaks Supabase's links.
- Its data processing agreement covers every account automatically.

**What to know about it:**

- Resend is a US company.
- Whichever region you pick, Resend keeps account data, email metadata and logs in the United States. Its regions page says so.
- Its data processing agreement includes the EU's standard contractual clauses.
- If keeping all data inside the EU matters more to you than ease, choose Brevo instead (table below).

| Service | Free allowance | Where it sends and stores | Ease for Nosca | Notes |
|---|---|---|---|---|
| **Resend** (recommended) | 3,000 a month, 100 a day | Sends from Ireland if chosen; stores data in the US; DPA with SCCs | The easiest: Supabase guide, one-click connection, 4 DNS records | Pro is $20 a month when needed |
| **Brevo** | 300 a day | French company; says all its data centres are in the EU | Medium: separate SMTP login and SMTP key; Brevo approves the account before it can send; free-plan emails are reported to carry a "Sent with Brevo" footer | Best if EU-only hosting is a must |
| **Postmark** | 100 a month | US | Easy; known for very good delivery | Basic is $15 a month for 10,000; the free allowance is too small |
| **Amazon SES** | No lasting free tier for new accounts (AWS credits instead) | Ireland region available | The hardest: an AWS account, a "sandbox" that sends only to addresses you verify until AWS approves a request, separate SMTP credentials | Cheapest at volume; AWS changed SES pricing for new accounts in July 2026 |
| **ZeptoMail (Zoho)** | The first 10,000 emails, once | Zoho has EU data centres | Medium: the account is reviewed; transactional email only | Pay as you go: about $2.50 per 10,000 at last check, and bought credits expire after 6 months |

---

## Part 3. Make the Resend account and add nosca.ie (10 minutes)

1. Go to **resend.com** and sign up with your own mailbox. Confirm the email Resend sends you.
2. In Resend, open **Domains** (left side) and choose **Add Domain**.
3. **Name:** `nosca.ie`. Type exactly that, with no `www` and no `https://`.
4. **Region:** **Ireland (eu-west-1)**.
   - You cannot change this later without removing the domain and adding all its records again.
5. Leave any advanced options (a "custom return path") as they are. Resend uses `send` by default, and Part 4 assumes `send`.
6. Add the domain. Resend now shows a list of DNS records for nosca.ie, and a button to verify them.
   - Keep this page open: you will copy from it in Part 4.

Until nosca.ie is verified, Resend lets you send test emails only to your own address.

---

## Part 4. Add the DNS records (15 minutes, then a wait)

### The four records

| # | What it is for | Type | Name / Host | Value | TTL | Priority |
|---|---|---|---|---|---|---|
| 1 | **DKIM.** Resend signs every email as nosca.ie's own | TXT | `resend._domainkey` | The long value Resend shows. It starts `p=` and is unique to your account. Copy it whole | Auto, or 3600 | — |
| 2 | **SPF** for the hidden bounce address | TXT | `send` | `v=spf1 include:amazonses.com ~all` | Auto, or 3600 | — |
| 3 | **Bounces**: where undeliverable mail reports go | MX | `send` | `feedback-smtp.eu-west-1.amazonses.com` | Auto, or 3600 | 10 |
| 4 | **DMARC**: what an inbox should do with mail that fails the checks | TXT | `_dmarc` | `v=DMARC1; p=none;` | Auto, or 3600 | — |

- **Records 1 to 3:** copy the values from Resend's page, not from here. If Resend shows anything different, such as another priority, Resend is right.
- **Record 4:** Resend recommends DMARC but does not make the record for you. Skip it if Part 1 found a line that starts `v=DMARC1`.
- **Optional, for record 4:** to receive daily DMARC reports, use `v=DMARC1; p=none; rua=mailto:dmarc@nosca.ie` instead, after making `dmarc@` an alias of your mailbox. The reports are machine-readable attachments, a few a day. Leaving `rua` out is fine.

### Why none of this touches info@nosca.ie

- **Your incoming mail is untouched.** Mail *to* info@nosca.ie goes wherever nosca.ie's own MX records say (Part 1). Record 3 is an MX record on `send.nosca.ie`, which is a different name. Mail for info@ never looks at it.
- **The SPF record is on a different name too.** Record 2 is on `send.nosca.ie`, not on nosca.ie. Resend uses `send.nosca.ie` as each email's hidden bounce address, and SPF is checked against that name.
- **Only one SPF record per name.** A name may have only one TXT record that starts `v=spf1`; two on the same name break SPF for both. So:
  - never add a second `v=spf1` record on nosca.ie itself;
  - never add Resend to nosca.ie's existing SPF record. It is not needed.
  The only SPF record you add is on `send`, which has none.
- **DKIM has its own name.** Record 1 is on `resend._domainkey`. If your mailbox provider signs mail, it uses a different name (Google Workspace uses `google._domainkey`, for example).
- **DMARC covers the whole domain, so it starts gently.** Record 4 also applies to mail you send from info@ through your own mailbox. That is why it says `p=none`: report only, block nothing.
  - Stay on `p=none` until you know your mailbox provider also signs nosca.ie mail with DKIM. Only then is a stricter policy (`p=quarantine`) safe.
  - A domain has one `_dmarc` record, never two.

### How to type the Name

DNS hosts want the name written in different ways.

- **Most add `nosca.ie` themselves.** Type `send`, `resend._domainkey` and `_dmarc`.
- **Some want the full name:** `send.nosca.ie`, `resend._domainkey.nosca.ie` and `_dmarc.nosca.ie`. LetsHost's own example writes it in full.
- **Check the list after saving.** It should read `send.nosca.ie`. If it reads `send.nosca.ie.nosca.ie`, delete that record and add it again with the short name.
- **Type TXT values without quotes.** Many hosts show quotes around TXT values; that is normal.
- **The MX value** has no `@` and no `http`. It must read exactly `feedback-smtp.eu-west-1.amazonses.com`. Some hosts show a dot at the end, which is fine. Some add your domain to the end, which is not: remove it.

### Blacknight

**The newer control panel (cp.blacknighthosting.com):**

1. Sign in. Choose **Domains › Manage DNS** (sometimes called "Manage DNS Records"), then the **pencil** beside nosca.ie.
2. **Add Record.** Type **TXT**, Name `resend._domainkey`, value from Resend (record 1), TTL 3600. Save.
3. **Add Record.** Type **TXT**, Name `send`, value `v=spf1 include:amazonses.com ~all`. Save.
4. **Add Record.** Type **MX**, Mail Domain `send`, mail server `feedback-smtp.eu-west-1.amazonses.com`, priority `10`. Save.
5. **Add Record.** Type **TXT**, Name `_dmarc`, value `v=DMARC1; p=none;`. Save.

**The older control panel (cp.blacknight.com):** go to **Hosted Domains › nosca.ie › DNS › DNS Records** and add the same four. Blacknight's help says to leave the MX's "Mail Domain" blank for the main domain. Here it is not the main domain, so type `send`.

Blacknight's help says it can take an hour or two before the rest of the internet sees a new record.

### Register365

- If the nameservers are `reg365.net`, Register365 holds the DNS (Register365's own support centre says records go wherever the nameservers are).
- Sign in to Register365 and open nosca.ie's DNS settings.
  - Older guides call the page "DNS Zones" and "Add/Modify DNS Zone". Today's menu names were not confirmed, so look for "DNS".
- Add the four records from the table. Where it asks for "Host", use the short names.

### LetsHost

1. In the client area (billing.letshost.ie), go to **Domains › Managed DNS**.
2. Choose **Edit** beside nosca.ie, then **Add Record** for each record.
3. LetsHost's own guide writes the full name (for example `_dmarc.nosca.ie`) and uses a TTL of 14400.
4. For the MX record, the guide puts the priority and the server together in one field (**Rdata**): `10 feedback-smtp.eu-west-1.amazonses.com`.

If the nameservers are ns5 to ns7 at dnsireland, or your site is a cPanel hosting account, the records go in cPanel's **Zone Editor** instead.

### Cloudflare

Go to **DNS › Records › Add record**, and add the four rows of the table: Type, Name, Content, and Priority for the MX record; TTL Auto. TXT and MX records have no proxy switch to worry about.

### Any other DNS host

Look for "DNS", "DNS records", "Zone editor" or "Manage DNS" for nosca.ie, and add the four rows of the table.

### Check the records, then verify

1. **Wait ten minutes, then open these:**
   - `https://dns.google/resolve?name=resend._domainkey.nosca.ie&type=TXT` should show a value starting `p=`.
   - `https://dns.google/resolve?name=send.nosca.ie&type=TXT` should show `v=spf1 include:amazonses.com ~all`.
   - `https://dns.google/resolve?name=send.nosca.ie&type=MX` should show `10 feedback-smtp.eu-west-1.amazonses.com.`.
   - `https://dns.google/resolve?name=_dmarc.nosca.ie&type=TXT` should show `v=DMARC1; p=none;`.
   - `https://dns.google/resolve?name=nosca.ie&type=MX` must show exactly what Part 1 showed: your mail still goes where it went.
2. **In Resend, open Domains › nosca.ie and press the verify button.** The status should change to **Verified**.
   - This is often within 15 minutes of the records appearing, and sometimes takes a few hours.
   - If it fails, compare each record with Resend's page, character by character. The usual mistakes are the doubled name (`send.nosca.ie.nosca.ie`) and a DKIM value cut short at the end.
3. **Check tracking is off.** On the domain's page, open the **Configuration** tab. Leave **click tracking** and **open tracking** off. They are off unless someone turned them on, and Supabase says to keep link tracking off because it rewrites the links.

---

## Part 5. Make the key Supabase will use (2 minutes)

1. In Resend, open **API Keys** and choose **Create API Key**.
2. **Name:** `Supabase Auth (Nosca)`.
3. **Permission:** **Sending access**. **Domain:** **nosca.ie**. A key that can only send cannot change your account if it ever leaks.
4. Create it. Resend shows the key **once**, and it starts `re_`. Copy it straight into Part 6.
   - Do not email it, keep it in a note, or put it in the repository.
   - If you lose it, delete it and make another.

---

## Part 6. Supabase: SMTP Settings (5 minutes)

**Where:** the Supabase dashboard › the Nosca project › **Authentication** › **Emails** (under Notifications) › the **SMTP Settings** tab. Direct link: https://supabase.com/dashboard/project/_/auth/smtp

1. Switch on **Enable custom SMTP**.
2. Fill in the fields exactly as written:

   | Field | Type exactly |
   |---|---|
   | Sender email address | `info@nosca.ie` |
   | Sender name | `Nosca` |
   | Host | `smtp.resend.com` |
   | Port number | `465` |
   | Username | `resend` |
   | Password | the key from Part 5 (it starts `re_`) |

3. Supabase then says: "The email rate limit will be increased to 30 emails per hour after enabling custom SMTP." That is expected (Part 7).
4. Choose **Save changes**. Afterwards the Password field reads "Stored password is hidden. Enter a new password to replace it." That is normal.

**Why info@ as the sender.** If somebody replies, the reply reaches you, and info@ is already Nosca's public address.

- Any address ending `@nosca.ie` works; Resend does not check that the mailbox exists.
- `no-reply@nosca.ie` would send replies nowhere, unless you make it an alias of your mailbox.
- `hello@nosca.ie` works too, once it is an alias of your mailbox.

**Why port 465, and never 2465.**

- Supabase's mail sender encrypts the connection from the first moment only on port 465. On any other port it starts unencrypted and then upgrades.
- Resend accepts both 465 and 587, and recommends 465.
- If sending fails with a timeout, try 587.
- Never use 25 (often blocked), and never Resend's 2465: Supabase would not encrypt it from the start, so it fails.

**A shortcut, if you prefer.** Resend can fill these fields in for you:

1. In Resend, open **Settings › Integrations** and choose **Connect to Supabase**. Sign in to Supabase if asked.
2. **Select Project** (Nosca), choose nosca.ie, then **Add API Key** (Resend makes the key).
3. Sender name `Nosca`, then **Configure SMTP Integration**.
4. Then open Supabase's SMTP Settings and check every field against the table above, especially the Sender email address.

---

## Part 7. Supabase: Rate Limits (2 minutes)

**Where:** **Authentication › Rate Limits** (under Configuration).

- **Rate limit for sending emails** (emails/h): Supabase sets 30 when custom SMTP goes on. **For the pilot, set 60.**
  - Every sign-up, every "Resend email" and every reset counts.
  - 60 is enough for a coach's whole squad signing up in one evening.
- **Minimum interval per user** (seconds): **leave it at 60**, the default.
  - It stops anyone being sent two emails within a minute ("For security purposes, you can only request this after 42 seconds.").
  - It applies only once custom SMTP is on.
- **Save changes.**

**Resend's free plan stops at 100 emails a day** (the day resets at midnight UTC).

- Past that, Supabase's sends fail. A sign-up whose email fails is not created.
- Before a launch day (for example February's open sign-up for coaches), move Resend to its Pro plan, then raise this limit.
- If bots ever sign up in bulk, **Authentication › Attack Protection** can add a CAPTCHA. That needs an app change too.

---

## Part 8. Supabase: URL Configuration (3 minutes)

**Where:** **Authentication › URL Configuration**. First, write down what is there now, so you can undo it.

1. **Site URL:** `https://nosca.ie`, with no slash at the end. Choose **Save changes**.
   - This is where a link goes when the app does not say where, or names an address that is not allowed.
   - It is also the `{{ .SiteURL }}` the two templates put in front of `/confirm`, so every new email links to nosca.ie.
   - The app lives at nosca.ie since 12 December. nosca.netlify.app still serves it, and the first address, the one on the cards, forwards to nosca.ie.
2. **Redirect URLs:** choose **Add URL**. In the "Add new redirect URLs" box, add these four, choosing **Add URL** for each new line, then **Save URLs**:
   - `https://nosca.ie/**`
   - `https://www.nosca.ie/**`
   - `https://nosca.netlify.app/**`
   - `https://nosca-pilot-2.netlify.app/**`

**What the four lines do.**

- Each lets a link bring someone back to any page of that address: the app's own two names, the Netlify name that still serves it, and the first address on the cards.
- Any address on the Site URL's own host (nosca.ie) is always allowed, with or without a page after it.
- When someone asks for a reset, the app names the address they are on, bare, with no slash (for example `https://nosca.netlify.app`). Supabase compares it as a pattern, and `…app/**` needs a slash after the address, so a bare address from any host but nosca.ie matches none of the four: Supabase then uses the Site URL, and the person lands on nosca.ie. That is where the app lives now, so nothing more is needed.

**What else to know:**

- **The App Store and Google Play app needs nothing here.** Inside it, the app asks for `https://nosca.ie`. Only if it later opens email links itself, with its own scheme (`ie.nosca.app://…`), would that scheme go here.
- **Deploy previews are optional:** `https://**--nosca.netlify.app/**` is Supabase's own pattern for Netlify previews. It is not needed.
- **Leave any `localhost` lines; remove anything that is not yours.** Never add `**` alone: it would allow sending people anywhere.
- **If an address is missing from the list, nothing breaks.** Supabase uses the address of the page the request came from, if that is allowed, else the Site URL. The person simply lands on nosca.ie.

---

## Part 9. Supabase: the two templates (10 minutes)

**Where:** **Authentication › Emails ›** the **Templates** tab. If the page says "Set up custom SMTP to edit templates", Part 6 has not been saved yet.

1. Open **Confirm sign up**.
   - **Subject:** `Confirm your email for Nosca`
   - **Body:** choose **Source**, select everything in the box, delete it, and paste the whole of `supabase/email/confirm-signup.html`.
   - Choose **Save changes**.
2. Open **Reset password**.
   - **Subject:** `Reset your Nosca password`
   - **Body:** choose **Source** and replace everything with the whole of `supabase/email/reset-password.html`.
   - Choose **Save changes**.
3. **Keep the links exactly as written.**
   - Each file's key, and the link printed under it, go to `{{ .SiteURL }}/confirm?token_hash={{ .TokenHash }}&type=…`: the app's own page at nosca.ie/confirm, where the person taps once (Part 12).
   - That page is in the app from the build of 11 December. On your phone, Settings › Version should show that build or a later one before you paste the templates.
   - Links sent before the change still work: the app reads both kinds.
4. **Supabase checks each template for spam signs (SpamAssassin).** If it lists "Issues to resolve", read them. With custom SMTP on, the template still saves.
5. **Preview** shows roughly how the email looks. Supabase notes that "Email rendering may differ".
6. **Leave the other templates as they are** (Invite user, Magic link or OTP, Change email address, Reauthentication). The app never sends them.

**The variables a template can use:**

| Variable | What it holds |
|---|---|
| `{{ .ConfirmationURL }}` | The whole one-time link, on Supabase's own address (`…supabase.co/auth/v1/verify?token=…&type=…&redirect_to=…`). Opening it spends it, so Nosca's templates no longer use it (Part 12) |
| `{{ .Token }}` | A 6-digit code that can be used instead of the link |
| `{{ .TokenHash }}` | The same token in hashed form. Nosca's templates build their link from it (Part 12) |
| `{{ .SiteURL }}` | The Site URL from Part 8 |
| `{{ .RedirectTo }}` | The address the app asked for, or the fallback |
| `{{ .Email }}` | The person's email address |
| `{{ .Data }}` | The account's sign-up details. Avoid it: Supabase advises keeping personal data out of these emails |

---

## Part 10. Test it (20 minutes)

**Before you start, know these rules:**

- Each address gets one email a minute at most.
- The hourly limit from Part 7 applies.
- Only the newest link works: a new email of the same kind replaces the earlier link.
- A link lasts an hour (Email OTP expiration, 3600 seconds).
- Supabase refuses test addresses such as anything at example.com, or test@gmail.com.

### A. Gmail and Outlook

1. **Make a test account with the Gmail address.** At nosca.ie, choose **Create account › Join as › Player** (a player needs no access code). Use the Gmail address, a date of birth over 18, and go through to the end. You get "Confirm your email for Nosca".
2. **In Gmail, check that:**
   - the email is in the **Inbox**, not in Spam or Promotions;
   - it is from **Nosca <info@nosca.ie>**;
   - the Nosca mark shows (if not, choose "Show images");
   - **Confirm email**, tapped on your phone, opens the app signed in.
3. **Read the checks.** Open the email, choose **⋮** (More, at the top right of the message), then **Show original**. The table at the top should read:
   - **SPF: PASS** (Gmail adds an IP address; the "Mailed-by" line names `send.nosca.ie`)
   - **DKIM: 'PASS' with domain nosca.ie**
   - **DMARC: 'PASS'**
4. **Test the reset.** Sign out, then **Sign in › Forgot password?**. Enter the Gmail address and choose **Send reset link**.
   - "Reset your Nosca password" arrives. Check it the same way.
   - Tap **Choose a new password**: the app opens on **New password**.
5. **Repeat steps 1 to 4 with the Outlook or Hotmail address.** To read the checks in Outlook.com:
   - Use a computer; the phone apps cannot show this.
   - Open the message and choose **…** (More actions) › **View** › **View message source**. Microsoft renames this menu from time to time; it is sometimes **View message details**.
   - Find the line that starts `Authentication-Results:`. It should contain `spf=pass`, `dkim=pass` with `header.d=nosca.ie`, and `dmarc=pass` with `header.from=nosca.ie`.

### B. mail-tester.com

1. Open **mail-tester.com** and copy the address it shows. It looks like `test-xxxx@srv1.mail-tester.com`.
2. In the app, choose **Create account › Join as › Player** and use that address.
3. Back on mail-tester, choose **Then check your score**. **Aim for 9 out of 10 or better.**
   - Expect a small deduction for "HTML only" (no plain-text version). Supabase sends HTML only, and nothing in its SMTP settings changes that.
   - The free version gives 3 tests a day.
4. Read any red items. The usual ones are a DNS record not yet visible (wait, then test again) and a DKIM value cut short.

### C. Tidy up

- Go to **Authentication › Users**, open each test account (the mail-tester one, and the Gmail and Outlook ones if you do not want to keep them) and choose **Delete user**.
- Also in **Users**: anyone still waiting to confirm can be sent a fresh link with **Send confirmation email**, now that sending works.
- The same panel's **Send password recovery** sends a reset to any account. It is a quick way to test again later.

### D. Tell the pilot

Anyone who was refused earlier ("Email can't be sent to this address yet") can now sign up.

---

## Part 11. When something goes wrong

### Where to look

1. **The app's own message**, at the moment it failed.
2. **Supabase › Logs › Auth.** This lists each request the Auth server handled. Open the line for `/signup`, `/recover` or `/resend` at the time of your test; the error is written in it. The Free plan keeps one day of logs.
3. **Resend's dashboard.** Its email list shows each message Resend accepted, and what happened to it (delivered, bounced and so on). If nothing is there, Supabase never reached Resend, and the problem is in Part 6.

### Common problems

| What you see | What it means | What to do |
|---|---|---|
| The app says "Email can't be sent to this address yet"; the log says `Email address "…" cannot be used as it is not authorized` | Supabase is still using the built-in service | Part 6: check that Enable custom SMTP is on and saved |
| "Error sending confirmation email" or "Error sending recovery email", with `535 … Authentication credentials invalid` in the log | The username or the key is wrong | The Username must be `resend`. The Password must be the whole key that starts `re_`, not your Resend login password. A deleted key fails too: make a new one and paste it in |
| The same 500 error, with a timeout, "EOF", "connection reset" or a TLS or handshake error | The port or the host is wrong | Host `smtp.resend.com`, Port `465` (or 587). Not 25, not 2465 |
| The same 500 error, with a 550 or 450 code and "not verified" or "domain" | nosca.ie is not verified in Resend yet, or the Sender email is not on nosca.ie | Part 4 (check, then verify); Part 6 (sender address) |
| A message about sending only to your own email address | Resend's test mode: the domain is not verified yet | Part 4 |
| The app says "Too many emails just now. Try again in an hour" (the log says `email rate limit exceeded`) | Supabase's hourly limit was reached | Part 7: raise it |
| "For security purposes, you can only request this after 42 seconds." | The one-minute rule for each person | Wait a minute |
| A 500 error, with Resend talking about a daily or monthly quota | Resend's free plan: 100 a day, 3,000 a month | Wait for the next UTC day, or move Resend to Pro |
| A refusal, with `email_address_invalid` in the log | A test address such as example.com, or test@gmail.com | Use a real address |
| The email lands in Spam, or DMARC fails | Record 1 (DKIM) is missing or mistyped, or the sender is on another domain | Check Part 4 and Part 6 |
| The page's key says "That link has expired or was already used. Send a new one" | The link is over an hour old, a newer email was asked for since, or it was already tapped once. A mail scanner can no longer cause this (Part 12) | Tap **Send a new one** |
| No email arrives, and nothing shows in Resend or in the logs | That address has no account (Supabase deliberately sends no reset to an unknown address), or it was mistyped | Check the address |

---

## Part 12. Links a mail scanner can't use up (built 11 December)

### What used to happen

- **Some mail systems open every link in a new email before the person sees it,** to check it for danger. Supabase's docs name Microsoft Defender's Safe Links, used in many work and school Microsoft 365 accounts; some clubs, schools and companies use tools like it.
- **Opening Supabase's own link used it up.** The link is single-use, and simply opening it confirms the address or signs the person in.
- **So the scanner spent it first,** and when the person tapped it they met "That link has expired or was already used".
- **Supabase's docs describe exactly this** ([Email Templates › Email prefetching](https://supabase.com/docs/guides/auth/auth-email-templates)) and give two fixes: a code the person types in, or a link to your own page with a button, so that only a person's tap spends the token. Nosca does the second.

### How it works now

- **The emails link to the app's own page:** `https://nosca.ie/confirm?token_hash=…&type=email` for a sign-up, `…&type=recovery` for a reset (the two templates beside this file).
- **Opening the page spends nothing.** The app reads the link off the address before anything else, keeps it for the tab (a reload still has it) and clears the address (`HELD_LINK` in `src/lib/supabase.js`).
- **The page has one key:** "Confirm email" for a sign-up, "Continue" for a reset (`ConfirmLink` in `src/pages/Auth.jsx`). Only that tap asks Supabase to check the link (`verifyOtp`).
  - A sign-up then opens the app, signed in.
  - A reset then opens **New password**, exactly as before.
  - A link that has expired or was already tapped says so, and its key goes where a new one is asked for: Reset password, or Sign in (whose sign-in offers Resend email).
  - With no connection, it says so and keeps the key.
  - Back sets the link aside, and the front door opens.
- **The reset link must say `type=recovery`.** The Auth server treats a reset token checked as `type=email` as a sign-in link, and the app would open signed in instead of on New password.
- **Links sent before the change still work,** because the app goes on reading Supabase's own links too (`detectSessionInUrl`, `LINK_ERROR`).
- **Proof:** `scripts/e2e/email-link.cjs` (7 checks): opening the page and reloading it send nothing; one tap is one request and opens New password; a spent link says so; a sign-up's link opens the app; a link of another kind is the front door; Back; no network; 320 wide.
- **A side benefit:** the links point at nosca.ie instead of supabase.co, which spam filters also prefer.

### Not built: a 6-digit code

Supabase's other fix is a code typed into the app (`{{ .Token }}` in the template, six boxes on the **Check your inbox** screen, `verifyOtp({ email, token, type })`). It would keep a person inside the iPhone Home Screen app or the store's app, where an email link opens Safari instead. Worth building once the store apps are live.

---

## Part 13. Costs

- **Resend Free: nothing.**
  - 3,000 emails a month and 100 a day (the day resets at midnight UTC), with 3 domains.
  - It was 1 domain until late August 2026.
  - There is no pay-as-you-go on Free: email number 101 of the day fails.
- **Resend Pro: $20 a month,** with no daily cap.
  - Third-party pages of 2026 put its monthly allowance at 50,000 emails; check resend.com/pricing.
  - Move to Pro when a day might pass 100 emails (a launch, a big club joining) or a month 3,000.
- **Supabase:** no charge for custom SMTP, and the Free plan is fine. You do not need Supabase's paid custom domain for this.
- **DNS:** no charge.

---

## Part 14. GDPR

- **Resend becomes one of your processors.** It receives each recipient's email address and the email itself, which holds a one-time link, and it keeps records of what it sent.
- **The agreement is already in place.**
  - Resend's data processing agreement is at resend.com/legal/dpa. Its GDPR page says the agreement is in force for every account, so nothing needs signing.
  - It includes the EU standard contractual clauses (Module Two: you are the controller, Resend your processor).
  - Download a copy for your records.
- **Where the data is.**
  - It sends from Ireland, but Resend keeps account data, email metadata and logs in the United States whatever the region. That is a transfer, and the standard contractual clauses cover it.
  - Its sub-processors are listed at resend.com/legal/subprocessors. The sending itself runs on Amazon SES, which is why the DNS records mention amazonses.com.
  - Not confirmed here: whether Resend is certified under the EU–US Data Privacy Framework.
- **The Privacy Policy should say so.**
  - Today it names no processor at all. It says only "Our hosting providers keep short technical logs".
  - GDPR (Article 13) asks you to name who receives the data, or what kind of company receives it.
  - Suggested wording, added to the app's Privacy Policy (`LEGAL.privacy` in `src/Nosca.jsx`) in the same update that switches the sender on:

    > **Who helps us run Nosca.** Supabase stores your account and what you add to Nosca, and Netlify serves the app. Resend sends the emails that confirm your address and reset your password. Each is our processor under a data processing agreement. Resend sends from Ireland and keeps its records in the United States, under the European Commission's standard contractual clauses.
- **Your own records.** Add Resend to your record of processing (Article 30), with the agreement's date and the basis for the transfer.
- **Keep personal details out of the emails.** The two templates carry no name, as Supabase advises.

---

## Part 15. Undo

- **Turn off the sender in Supabase.**
  1. Open **SMTP Settings** and switch off **Enable custom SMTP**.
  2. The "Disable custom SMTP" box warns that this "will reset any custom email templates and reduce the email rate limit to 2 emails per hour". You also cannot edit templates again until custom SMTP is back, or the plan is upgraded.
  3. Choose **Disable custom SMTP**.
  4. To bring the templates back later, paste them again from the repository files.
- **Undo one template only:** open it under Templates and choose **Reset template**, then **Reset**. It goes back to Supabase's default.
- **URL Configuration:** put back the Site URL you wrote down, and delete the lines you added under Redirect URLs.
- **Rate Limits:** put back 30 emails an hour and 60 seconds.
- **Resend:** under **API Keys**, delete the key. Turn off Supabase's custom SMTP first, or emails will start failing. Then, under **Domains**, remove nosca.ie.
- **DNS:** delete the four records you added. Nothing else was changed, so mail to info@ is exactly as before.
- **If you undo everything,** go in this order: Supabase's SMTP off, then Resend's key, then DNS.

---

## Part 16. Good to know (kept from the old README)

- **The mark** loads from `https://nosca.ie/email/mark.png` (`public/email/mark.png` in the repository).
  - It is live on both addresses (checked 11 December).
  - Where a mail app blocks pictures, "Nosca" shows in its place. The heading and the key still say everything.
- **How long a link lasts** is set under **Authentication › Sign In / Providers › Email › Email OTP expiration**.
  - The default is 3600 seconds, one hour. The dashboard warns if it is set above an hour.
  - The emails do not say how long a link lasts. Add a line such as "The link works for an hour." only once you have checked the setting.
- **Only these two emails.** The app never sends a magic link, an invitation or an email change.
  - The app's own **Resend email** link, on the screen after sign-up, sends Confirm sign up again. It has nothing to do with Resend the company.
  - Supabase's security notices (Password changed and so on) are separate templates, and are sent only if they are switched on for the project.
- **Outlook.** Supabase fills a template with Go's `html/template`, which removes HTML comments. So nothing here relies on Outlook's conditional comments.
  - The key is a padded table cell, so it shows everywhere.
  - In Outlook on Windows its corners are square.
- **The picture** is `src/assets/mark-cast.webp` with its side margins cut away (195 × 150, shown at 52 × 40), so the rings stand on the text's left edge. To remake it:
  `ffmpeg -i src/assets/mark-cast.webp -vf format=rgba,crop=195:150:22:0 -pred mixed -compression_level 9 public/email/mark.png`

---

## Sources (checked 11 December 2026)

**Supabase documentation**

- [Send emails with custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp): team-only sending, "Email address not authorized", not for production, 30 an hour after custom SMTP.
- [Rate limits](https://supabase.com/docs/guides/auth/rate-limits) and the [Production Checklist](https://supabase.com/docs/guides/deployment/going-into-prod): the limits, the 60-second rule, "Email link validity" (scanners), and "disable link tracking".
- [Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates): the variables, "Email prefetching", "Email tracking", and `token_hash` with `verifyOtp`.
- [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls): Site URL, wildcards, and Netlify previews.
- [Password-based Auth](https://supabase.com/docs/guides/auth/passwords): the reset flow and the `token_hash` link shapes.
- [Error codes](https://supabase.com/docs/guides/auth/debugging/error-codes): `email_address_not_authorized`, `over_email_send_rate_limit`, `otp_expired` and `email_address_invalid`.

**The code of Supabase's dashboard** (github.com/supabase/supabase, apps/studio, as of 11 December 2026)

- The SMTP form, the Rate Limits page, the Email Templates page (including the Free-plan template lock from 3 June 2026), URL Configuration, the Authentication menu, Users and Logs. Every label in this guide is copied from there.
- `packages/shared-data/config.ts`: the built-in service's 2 emails an hour.
- `pricing.ts`: logs are kept 1 day on the Free plan.

**The code of Supabase's Auth server** (github.com/supabase/auth)

- How redirect addresses are matched, and the fallback to the Referer and then the Site URL.
- That the confirmation email is sent inside the sign-up's own transaction.
- The team-only check, and the error messages.
- How `token_hash` links are verified.
- That the mail sender (gomail) encrypts from the start only on port 465.
- That templates are filled with `html/template`.
- That test addresses are refused.

**This repository**

- `node_modules/@supabase/auth-js` 2.120.0: `verifyOtp` with `type: 'recovery'` raises `PASSWORD_RECOVERY`.

**Resend**

- [Send with Supabase SMTP](https://resend.com/docs/send-with-supabase-smtp) and [Getting started with Resend and Supabase](https://resend.com/docs/knowledge-base/getting-started-with-resend-and-supabase): host, port, username, and the one-click integration.
- [Regions](https://resend.com/docs/dashboard/domains/regions): Ireland is eu-west-1; data is stored in the US.
- [DMARC](https://resend.com/docs/dashboard/domains/dmarc), [Open and click tracking](https://resend.com/docs/dashboard/domains/tracking) and [API keys](https://resend.com/docs/create-an-api-key).
- [Pricing](https://resend.com/docs/knowledge-base/what-is-resend-pricing).
- [DPA](https://resend.com/legal/dpa) and [GDPR](https://resend.com/security/gdpr).

**DNS hosts**

- Blacknight help: [Adding MX Records](https://help.blacknight.com/hc/en-us/articles/212512109-Adding-MX-Records) and [Google Verification DNS Record](https://help.blacknight.com/hc/en-us/articles/212512369-Google-Verification-DNS-Record).
- Register365's support centre.
- LetsHost's knowledgebase: Managed DNS, and SPF, DKIM and DMARC.

**Other services**

- Brevo: its [Supabase SMTP guide](https://developers.brevo.com/docs/supabase-smtp-integration) and its [data storage location](https://help.brevo.com/hc/en-us/articles/360001005510-Data-storage-location).
- AWS: [SES production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html).
- Postmark, ZeptoMail and Amazon SES pricing: third-party summaries of 2026 only.
- [mail-tester FAQ](https://mail-tester.com/faq).
- Gmail's "Show original" and Outlook's "View message source": university IT pages and Microsoft's own.

**Read only through web-search summaries, because this session could not open those sites directly:** the Resend, Brevo, AWS, Blacknight, Register365, LetsHost and mail-tester pages. Before relying on a price, check the provider's page.
