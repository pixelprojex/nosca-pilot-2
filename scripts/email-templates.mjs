#!/usr/bin/env node
/* NOSCA'S SIGN-IN EMAILS, WRITTEN FROM ONE PLACE (12 December, the third pass).

The founder, 12 December at 13:00, with the reset email of the second pass open in the Gmail app on an iPhone: "it
just looks very tacky having that one color box in the middle … a white background might be better, or like a
dynamic background that changes to white or black depending on whether your phone is on light or dark mode", and
"the Duolingo style buttons … make it super classy and just kind of blend it into the background". The second pass
painted the website's ivory edge to edge, and Gmail framed it as a box inside its own white page. So:

  NO GROUND AT ALL. The email paints no background of its own: it is the mail app's own page with the words on it,
  as Apple's, Airbnb's and Linear's letters sit in Gmail. White in light, the app's own black in dark, with no edge
  anywhere. One column, 560 at most, on the left like a letter: the cast gold mark and NOSCA, small, as the business
  card sets it; a Fraunces headline in the ink (Georgia where a mail app loads no font, which is Gmail); "Hello
  Cian,"; one or two short sentences; the key; one quiet line; a hairline and one line of footer. The gold mark and
  the green key are the only colour: everything else is the phone's own black and greys, so the email reads as part
  of the mail app in light and in dark.

  THE KEY IS THE APP'S DUOLINGO KEY. A capsule of the bottle green standing on a 4px ledge of a deeper green, its
  word white and bold, padded to its words, never full width. The ledge is a second capsule under the face, not a
  border or a shadow, so every client that rounds a corner draws both, and the whole capsule is the link. Outlook on
  Windows draws it square on a straight 4px ledge (no conditional comments are possible: see below).

  READ AGAIN THE SAME AFTERNOON, against Linear's, Apple's and Airbnb's own letters: the headline no longer repeats
  the key word for word ("Reset your password" over Choose a new password); no sentence says "tap below" (half the
  people read it on a computer); the inbox's preview line is a sentence of its own, never "Hello Fionn Breathnach,
  here's the link …"; a change of email is two short paragraphs, the addresses first; the dark key stands on the
  brand's own green (#123C30), where a near-black ledge vanished into a black page; the footer's link is plain grey.

  What the mail apps do in dark mode was read from Litmus's and Email on Acid's dark-mode guides, hteumeuleu's
  tests, caniemail.com and Rémi Parmentier's Gmail blend-mode fix; the Gmail-app half (2 and 3 below) is checked on a
  real iPhone in dark mode before anybody calls it done, because Gmail changes its recolouring without notice.

What an email may and may not do, and why it is drawn this way:
  - Supabase fills the subject and the body with Go's html/template (supabase/auth, internal/mailer/templatemailer):
    every HTML and CSS comment is removed, so nothing relies on Outlook's conditional comments; and a value put into a
    SUBJECT is HTML-escaped (O'Brien arrives as O&#39;Brien), so no name goes in a subject, only the code. All six
    templates are handed the account's user_metadata as .Data (the invitation, the confirmation, the email change,
    the reset, the magic link and the reauthentication alike).
  - The name is `.Data.first_name`: written by sign-up (src/pages/Auth.jsx) and, for every other account, by
    nosca.sql (section 5, "THE EMAILS' FIRST NAME": a backfill, and a trigger that keeps it in step with the
    profile's name). Asked as `with .Data` then `if .first_name`, it reads "Hello Cian," with a first name, the
    whole name where an older account has only that, and "Hello," with neither, whatever the metadata holds, and it
    never raises: a body that fails to fill makes Supabase send its own plain default instead.
  - Every colour and size is inline, so a mail app that reads no <style> still shows the light design. Each <style>
    block holds one kind of rule, so a mail app that refuses a block (Gmail drops one it cannot read) loses only that:
    the fonts and the narrow phone; the dark appearance (Apple Mail and the iPhone's Mail read prefers-color-scheme,
    and color-scheme "light dark" tells them the email has its own dark, so they do not invert it); Outlook.com's
    dark (its data-ogsc and data-ogsb attributes); Apple's detected addresses and dates; and Gmail's own.
  - THE GMAIL APPS read no prefers-color-scheme and recolour an email by themselves in dark mode: Android lightens
    dark text and darkens light grounds; the iPhone app inverts everything, dark grounds and white words included.
    Three things make the design hold there:
      1. nothing is painted behind the words, so there is no light box for Gmail to turn into a dark one: its own
         page shows through in both modes, and the inks turn light by Gmail's own rule;
      2. the key's face and ledge are each a background-image of one colour (linear-gradient(c, c)) over the same
         background-color: Gmail recolours colours, never images, so the green stays the green;
      3. the key's word sits in two spans that Gmail alone styles (u + .body / u + #body: Gmail puts a <u> before
         the body), a black ground blended by "screen" round one blended by "difference" — Rémi Parmentier's fix for
         Gmail on the iPhone: where Gmail has turned the white word black and the black grounds white, the
         difference turns the word white again, and the screen lays it on the green; where Gmail recoloured nothing
         the two blends cancel. A mail app that reads none of it draws the word white, as written.
  - The mark is the cast gold piece on no ground (public/email/mark.png and mark@2x.png, live on nosca.ie), which
    reads on white and on black; with pictures off its alt text reads Nosca and every word is still there.
  - The links wait for a tap: each goes to the app's own {{ .SiteURL }}/confirm?token_hash=…&type=…, never to
    Supabase's {{ .ConfirmationURL }}, which a mail scanner spends by opening it (CLAUDE.md, "An email's link waits for
    a tap"). A reset's type is recovery, or the server would sign the person in instead of opening New password.
  - A hidden line at the very end carries the one thing that differs from one email to the next (the token), so Gmail,
    threading two resets together, does not fold the second one's foot away behind "…" as repeated text.

Usage: node scripts/email-templates.mjs [dir]   writes <dir or supabase/email>/<file> for each email below.
The words are the emails'; change them here, run it, commit what it writes, and paste each body into Supabase
(Authentication › Emails › Templates). supabase/email/README.md lists the names and subjects from EMAILS. */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/* THE COLOURS. Light: the app's own neutrals (ink #1C1C1E, faint #6E6E73 in src/Nosca.jsx), the headline in the ink
   too (a green headline turned mint in Gmail's dark), so the one colour in the email is the key: the brand's bottle
   green (BRAND #123C30, src/lib/brandmark.jsx) lifted one step to #174A3A, on a ledge of it made deeper, so the ledge
   reads under the face as it does under the website's key (website/src/css/site.css .key: #123C30 on #0A231C). Dark
   (Apple Mail, the iPhone's Mail, Outlook.com): the iPhone's own light inks, and the key a step lighter again so the
   capsule still stands off a black page. */
const C = {
  head: "#1C1C1E", ink: "#1C1C1E", body: "#3A3A3C", quiet: "#6E6E73", hair: "#E5E5EA",
  face: "#174A3A", ledge: "#0B2920", word: "#FFFFFF",
};
const D = {
  head: "#F5F5F7", ink: "#F5F5F7", body: "#D1D1D6", quiet: "#98989D", hair: "#38383A",
  face: "#1F5A47", ledge: "#123C30",
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif";
const FRAUNCES = "'Fraunces',Georgia,'Times New Roman',serif";
const PHONE = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const PHONE_FIGURES = "-apple-system,BlinkMacSystemFont,'SF Pro Display','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/* the person's first name where the account carries one ("Hello Cian,"), else the whole name sign-up stored before
   first_name existed ("Hello Cian Murphy,"), else nothing ("Hello,") */
export const HELLO = "Hello{{ with .Data }}{{ if .first_name }} {{ .first_name }}{{ else if .name }} {{ .name }}{{ end }}{{ end }},";

/* where a link goes: the app's own page, which spends nothing until the tap */
const link = (type) => `{{ .SiteURL }}/confirm?token_hash={{ .TokenHash }}&amp;type=${type}`;
const strong = (v) => `<strong class="n-ink" style="font-weight:600; color:${C.ink};">${v}</strong>`;

/* THE SIX, in the order the dashboard lists them (Authentication › Emails › Templates), each under the dashboard's
   own name. `type` is the kind the app reads off the link (LINK_KINDS in src/lib/supabase.js). `preheader` is the
   inbox's preview line, a sentence of its own (a whole name or none read badly after "Hello"); `says` is the email's one or two sentences under "Hello Cian,", a paragraph each where it is a list. */
export const EMAILS = [
  {
    file: "confirm-signup.html", name: "Confirm sign up", purpose: "After sign-up",
    subject: "Welcome to Nosca",
    preheader: "Confirm your address to finish setting up your account.",
    title: "Confirm your email",
    says: "Welcome to Nosca. Confirm this is your address to finish setting up your account.",
    key: { label: "Confirm email", type: "email" },
    note: "Didn&rsquo;t sign up? You can ignore this email.",
  },
  {
    file: "invite-user.html", name: "Invite user", purpose: "When you invite someone from the dashboard",
    subject: "You’re invited to Nosca",
    preheader: "Accept the invitation, then choose a password.",
    title: "You&rsquo;re invited to Nosca",
    says: "Accept the invitation, then choose a password to finish setting up your account.",
    key: { label: "Accept invitation", type: "invite" },
    note: "Not expecting this? You can ignore it.",
  },
  {
    file: "magic-link.html", name: "Magic link or OTP", purpose: "A one-tap link to sign in",
    subject: "Your Nosca sign-in link",
    preheader: "Your link to sign in. It works once.",
    title: "Sign in to Nosca",
    says: "Use the button below to sign in.",
    key: { label: "Sign in", type: "magiclink" },
    note: "It works once. Didn&rsquo;t ask to sign in? You can ignore this email.",
  },
  {
    file: "change-email.html", name: "Change email address", purpose: "When an account’s email changes",
    subject: "Confirm your new email for Nosca",
    preheader: "Confirm the new address for your Nosca account.",
    title: "Confirm your new email",
    says: [
      `Your Nosca email is changing from ${strong("{{ .Email }}")} to ${strong("{{ .NewEmail }}")}.`,
      "If this email reached both addresses, confirm from each.",
    ],
    key: { label: "Confirm change", type: "email_change" },
    note: "Didn&rsquo;t ask for this? Don&rsquo;t confirm it. Sign in to Nosca and change your password.",
  },
  {
    file: "reset-password.html", name: "Reset password", purpose: "When someone taps Forgot password",
    subject: "Reset your Nosca password",
    preheader: "Choose a new password for your Nosca account.",
    title: "Reset your password",
    says: "Someone asked to reset the password for your Nosca account. If it was you, choose a new one below.",
    key: { label: "Choose a new password", type: "recovery" },
    note: "If it wasn&rsquo;t you, ignore this email. Your password stays as it is.",
  },
  {
    file: "reauthentication.html", name: "Reauthentication", purpose: "A code to confirm it’s you",
    subject: "{{ .Token }} is your Nosca code",
    preheader: "Your one-time code to confirm it’s you.",
    title: "Confirm it&rsquo;s you",
    says: "Enter this code in Nosca to continue.",
    code: true,
    note: "It works once. Didn&rsquo;t ask for it? Change your password.",
  },
];

/* the fonts where a mail app reads them (inline, Georgia and Segoe UI, Helvetica or Arial: Outlook on Windows draws
   Times New Roman when the first font of a list is one it cannot find), and the narrow phone */
const STYLE_BASE = `
  body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
  table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
  img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
  .n-serif { font-family: ${FRAUNCES} !important; }
  .n-sans { font-family: ${PHONE} !important; }
  .n-figures { font-family: ${PHONE_FIGURES} !important; font-variant-numeric: tabular-nums; }
  @media only screen and (max-width: 600px) {
    .n-outer { padding: 32px 20px 40px 20px !important; }
    .n-h { font-size: 30px !important; line-height: 36px !important; }
    .n-gap { padding-top: 36px !important; }
  }`;
/* the dark appearance, for the mail apps that ask the phone (Apple Mail, the iPhone's Mail) */
const STYLE_DARK = `
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (prefers-color-scheme: dark) {
    .n-h { color: ${D.head} !important; }
    .n-ink, .n-word, .n-code { color: ${D.ink} !important; }
    .n-body { color: ${D.body} !important; }
    .n-quiet, .n-quiet a { color: ${D.quiet} !important; }
    .n-hair { background-color: ${D.hair} !important; }
    .n-face { background-color: ${D.face} !important; background-image: linear-gradient(${D.face}, ${D.face}) !important; }
    .n-ledge { background-color: ${D.ledge} !important; background-image: linear-gradient(${D.ledge}, ${D.ledge}) !important; }
  }`;
/* Outlook.com's dark mode, which marks what it recoloured with data-ogsc (a word) and data-ogsb (a ground) */
const STYLE_OUTLOOK = `
  [data-ogsc] .n-h { color: ${D.head} !important; }
  [data-ogsc] .n-ink, [data-ogsc] .n-word, [data-ogsc] .n-code { color: ${D.ink} !important; }
  [data-ogsc] .n-body { color: ${D.body} !important; }
  [data-ogsc] .n-quiet, [data-ogsc] .n-quiet a { color: ${D.quiet} !important; }
  [data-ogsc] .n-keytext { color: ${C.word} !important; }
  [data-ogsb] .n-hair { background-color: ${D.hair} !important; }
  [data-ogsb] .n-face { background-color: ${D.face} !important; }
  [data-ogsb] .n-ledge { background-color: ${D.ledge} !important; }`;
/* an address or a date Apple's Mail would otherwise turn into a blue link */
const STYLE_APPLE = `
  a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; font-size: inherit !important; font-family: inherit !important; font-weight: inherit !important; line-height: inherit !important; }`;
/* Gmail alone: the key's word kept white where the iPhone app inverts it (above), and no side margin of our own
   inside Gmail's, so the words start where Gmail's own do */
const gmail = (sel) => `
  u + ${sel} .n-outer { padding-left: 0 !important; padding-right: 0 !important; }
  u + ${sel} .n-gs { background: #000000; mix-blend-mode: screen; }
  u + ${sel} .n-gd { background: #000000; mix-blend-mode: difference; }`;
const STYLE_GMAIL = gmail(".body") + gmail("#body");

const row = (pad, inner, cls = "") => `          <tr>
            <td${cls ? ` class="${cls}"` : ""} align="left" style="padding:${pad};">
${inner}
            </td>
          </tr>`;

/* one colour as a ground that no mail app recolours: the colour itself, and over it an image of that colour */
const ground = (c) => `background-color:${c}; background-image:linear-gradient(${c},${c});`;

/* the one action: the app's Duolingo key. The ledge is a capsule of the deeper green with 4px of room under the
   face; the face is the green capsule on it; the link fills the face. */
const key = (e) => `              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="border-collapse:separate;">
                <tr>
                  <td class="n-ledge" bgcolor="${C.ledge}" style="padding:0 0 4px 0; border-radius:999px; ${ground(C.ledge)}">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="border-collapse:separate;">
                      <tr>
                        <td class="n-face" align="center" bgcolor="${C.face}" style="border-radius:999px; ${ground(C.face)} mso-padding-alt:15px 28px;">
                          <a class="n-sans n-keytext" href="${link(e.key.type)}" target="_blank" rel="noopener" style="display:inline-block; padding:15px 28px; font-family:${SANS}; font-size:17px; line-height:20px; font-weight:700; letter-spacing:-0.005em; color:${C.word}; text-decoration:none; border-radius:999px; mso-line-height-rule:exactly;"><span class="n-gs"><span class="n-gd">${e.key.label}</span></span></a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>`;

/* the six figures of a reauthentication, large and calm, spaced as a code is read out, on nothing */
const code = () => `              <p class="n-figures n-code" style="margin:0; font-family:${SANS}; font-size:40px; line-height:48px; font-weight:500; letter-spacing:0.2em; color:${C.ink}; mso-line-height-rule:exactly;">{{ .Token }}</p>`;

const hidden = "display:none; font-size:1px; line-height:1px; max-height:0; max-width:0; opacity:0; overflow:hidden; mso-hide:all;";
const preheader = (text) => `<div style="${hidden}">${text}${"&#847;&zwnj;&nbsp;".repeat(90)}</div>`;

/** One email, whole, as Supabase is given it. */
export function render(e) {
  const label = e.title.replace(/&rsquo;/g, "’");
  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${label}</title>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400&amp;display=swap" rel="stylesheet">
<style>${STYLE_BASE}
</style>
<style>${STYLE_DARK}
</style>
<style>${STYLE_OUTLOOK}
</style>
<style>${STYLE_APPLE}
</style>
<style>${STYLE_GMAIL}
</style>
</head>
<body class="body" id="body" style="margin:0; padding:0; width:100%; -webkit-font-smoothing:antialiased;">
${preheader(e.preheader)}
<div role="article" aria-roledescription="email" aria-label="${label}" lang="en" dir="ltr" style="margin:0; padding:0;">
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;">
  <tr>
    <td class="n-outer" align="left" valign="top" style="padding:40px 24px 48px 24px;">
      <table role="presentation" width="560" align="left" border="0" cellpadding="0" cellspacing="0" style="width:100%; max-width:560px;">
${row("0", `              <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="middle"><img src="{{ .SiteURL }}/email/mark.png" srcset="{{ .SiteURL }}/email/mark@2x.png 2x" width="32" height="20" alt="Nosca" style="display:block; width:32px; height:20px; border:0; outline:none; text-decoration:none; font-family:${SERIF}; font-size:14px; line-height:20px; color:${C.head};"></td>
                  <td valign="middle" style="padding-left:11px;"><span class="n-sans n-word" aria-hidden="true" style="font-family:${SANS}; font-size:11px; line-height:11px; font-weight:500; letter-spacing:0.42em; color:${C.ink};">NOSCA</span></td>
                </tr>
              </table>`)}
${row("44px 0 0 0", `              <h1 class="n-serif n-h" style="margin:0; font-family:${SERIF}; font-size:34px; line-height:40px; font-weight:400; letter-spacing:-0.015em; color:${C.head}; mso-line-height-rule:exactly;">${e.title}</h1>`, "n-gap")}
${row("22px 0 0 0", `              <p class="n-sans n-body" style="margin:0; font-family:${SANS}; font-size:17px; line-height:26px; color:${C.body}; mso-line-height-rule:exactly;">${HELLO}</p>
${[].concat(e.says).map((p) => `              <p class="n-sans n-body" style="margin:10px 0 0 0; font-family:${SANS}; font-size:17px; line-height:26px; color:${C.body}; mso-line-height-rule:exactly;">${p}</p>`).join("\n")}`)}
${row(e.code ? "26px 0 0 0" : "30px 0 0 0", e.code ? code() : key(e))}
${row(e.code ? "22px 0 0 0" : "26px 0 0 0", `              <p class="n-sans n-quiet" style="margin:0; font-family:${SANS}; font-size:15px; line-height:22px; color:${C.quiet}; mso-line-height-rule:exactly;">${e.note}</p>`)}
${row("48px 0 0 0", `              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                <tr><td class="n-hair" height="1" bgcolor="${C.hair}" style="height:1px; line-height:1px; font-size:1px; background-color:${C.hair}; mso-line-height-rule:exactly;">&nbsp;</td></tr>
              </table>`)}
${row("18px 0 0 0", `              <p class="n-sans n-quiet" style="margin:0; font-family:${SANS}; font-size:13px; line-height:20px; color:${C.quiet}; mso-line-height-rule:exactly;">Nosca &middot; Made in Ireland &middot; <a href="https://nosca.ie" target="_blank" rel="noopener" style="color:${C.quiet}; text-decoration:none;">nosca.ie</a></p>`)}
      </table>
    </td>
  </tr>
</table>
</div>
<div style="${hidden}">${e.code ? "{{ .Token }}" : "{{ .TokenHash }}"}</div>
</body>
</html>
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "email");
  for (const e of EMAILS) {
    const html = render(e);
    writeFileSync(join(dir, e.file), html);
    console.log(`wrote ${e.file}  ${html.length} bytes  · ${e.name} · "${e.subject}"`);
  }
}
