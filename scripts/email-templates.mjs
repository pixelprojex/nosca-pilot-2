#!/usr/bin/env node
/* NOSCA'S SIGN-IN EMAILS, WRITTEN FROM ONE PLACE (12 December).

The founder, of the first reset email the real sender delivered (Supabase's plain default): "very, very rudimentary
and basic and mundane … austere … align the style of these notifications with this sort of brand philosophy that we
have and the class that is maintained throughout the About page and the website." So the six emails Supabase sends
for Nosca are one design, drawn here once and written into supabase/email/ for pasting into the dashboard
(Authentication › Emails › Templates):

  the warm ivory of the website (#F4F1E8) around one card; the card's top is the bottle green (#123C30) with the cast
  gold mark over NOSCA, as the website opens; under it a headline in Fraunces in sentence case, a short gold rule,
  plain sentences in the phone's own face, and one key in the green on its darker ledge, the website's own key.

What an email may and may not do, and why it is drawn this way:
  - Supabase fills a template with Go's html/template, which removes every HTML comment and every CSS comment, so
    nothing relies on Outlook's conditional comments: the key is a padded table cell, square-cornered in Outlook on
    Windows and whole everywhere else.
  - Every colour and size is inline, so a mail app that reads no <style> (the Gmail app with another provider's
    address) still shows the light design, at the width of the phone: the column is 100% wide up to 560. Outlook on
    Windows (the desktop program) reads no max-width and, with no conditional comment to hold it, draws the card
    the width of its reading pane; every other mail app keeps it at 560. The <style> blocks only add: Fraunces and the phone's face where a mail app
    reads them (inline, Georgia and Segoe UI, Helvetica or Arial, because Outlook on Windows falls back to Times New
    Roman when the first font of a list is one it cannot find), the narrow phone, and the dark appearance.
  - Dark: Apple Mail and the iPhone's Mail read prefers-color-scheme, and Outlook.com's dark mode is answered through
    its data-ogsc and data-ogsb attributes, each in a <style> of its own so that a mail app refusing one rule drops
    only that block. The Gmail apps recolour by themselves; the design holds there because the mark is gold on no
    ground and every word is plain text.
  - With pictures off, the mark's alt text reads Nosca on the green, and every word is still there.
  - The links wait for a tap: each goes to the app's own {{ .SiteURL }}/confirm?token_hash=…&type=…, never to
    Supabase's {{ .ConfirmationURL }}, which a mail scanner spends by opening it (HELD_LINK in src/lib/supabase.js,
    ConfirmLink in src/pages/Auth.jsx; CLAUDE.md, "An email's link waits for a tap").

Usage: node scripts/email-templates.mjs        writes supabase/email/<file> for each email below
The words are the emails'; change them here, run it, and commit what it writes. supabase/email/README.md and the
setup page read the names and subjects from EMAILS. */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/* the colours: the website's own (website/src/css/site.css), and their dark appearance */
const C = {
  page: "#F4F1E8", card: "#FFFFFF", edge: "#E3DED1", hair: "#ECE8DE",
  green: "#123C30", greenDeep: "#0A231C", onGreen: "#F4F1E8",
  ink: "#123C30", sub: "#3F5D53", faint: "#5E7169",
  gold: "#C39236", goldPin: "#D9BE7C", codeGround: "#F4F1E8",
};
const D = {
  page: "#0B1A15", card: "#11261F", edge: "#21403A", hair: "#203B33",
  ink: "#F4F1E8", sub: "#C9D0C7", faint: "#9AA9A1",
  key: "#F4F1E8", keyLedge: "#B9AE93", keyText: "#123C30", link: "#D9BE7C", codeGround: "#0B1A15",
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif";
const FRAUNCES = "'Fraunces',Georgia,'Times New Roman',serif";
const PHONE = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const FIGURES = `'Fraunces',${PHONE}`;   /* a code's figures: Fraunces's lining ones, else the phone's (Georgia's are old-style) */

/* where a link goes: the app's own page, which spends nothing until the tap */
const link = (type) => `{{ .SiteURL }}/confirm?token_hash={{ .TokenHash }}&amp;type=${type}`;

/* THE SIX, in the order the dashboard lists them (Authentication › Emails › Templates), each under the dashboard's
   own name. `type` is the kind the app reads off the link (LINK_KINDS in src/lib/supabase.js): a magic link's is
   `magiclink`, and the app checks it with Supabase's `email`, the documented type for it. */
export const EMAILS = [
  {
    file: "confirm-signup.html", name: "Confirm sign up", purpose: "After sign-up",
    subject: "Confirm your email for Nosca",
    preheader: "One tap and your account is ready.",
    title: "Confirm your email",
    body: ["Tap the button to confirm this address and finish setting up your Nosca account."],
    key: { label: "Confirm email", type: "email" },
    note: "If you didn&rsquo;t create a Nosca account, you can ignore this email.",
  },
  {
    file: "invite-user.html", name: "Invite user", purpose: "When you invite someone from the dashboard",
    subject: "You’re invited to Nosca",
    preheader: "Accept the invitation, then choose a password.",
    title: "You&rsquo;re invited to Nosca",
    body: ["You&rsquo;ve been invited to join Nosca, the coaching app for lessons, video and drills.",
      "Accept the invitation, then choose a password for your account."],
    key: { label: "Accept invitation", type: "invite" },
    note: "If you weren&rsquo;t expecting an invitation, you can ignore this email.",
  },
  {
    file: "magic-link.html", name: "Magic link or OTP", purpose: "A one-tap link to sign in",
    subject: "Your link to sign in to Nosca",
    preheader: "One tap signs you in.",
    title: "Sign in to Nosca",
    body: ["Tap the button to sign in. The link works once."],
    key: { label: "Sign in", type: "magiclink" },
    note: "If you didn&rsquo;t ask to sign in, you can ignore this email.",
  },
  {
    file: "change-email.html", name: "Change email address", purpose: "When an account’s email changes",
    subject: "Confirm your new email for Nosca",
    preheader: "Confirm the change to your Nosca account.",
    title: "Confirm your new email",
    body: [`Your Nosca account&rsquo;s email is changing from <strong class="n-strong" style="font-weight:600; color:${C.ink};">{{ .Email }}</strong> to <strong class="n-strong" style="font-weight:600; color:${C.ink};">{{ .NewEmail }}</strong>. Tap the button to confirm the change.`,
      "If this email reached both addresses, tap the button in each."],
    key: { label: "Confirm change", type: "email_change" },
    note: "If you didn&rsquo;t ask for this change, don&rsquo;t tap the button. Sign in to Nosca and change your password.",
  },
  {
    file: "reset-password.html", name: "Reset password", purpose: "When someone taps Forgot password",
    subject: "Reset your Nosca password",
    preheader: "A link to choose a new password.",
    title: "Choose a new password",
    body: ["Someone asked to reset the password for this Nosca account. If it was you, tap the button to choose a new one."],
    key: { label: "Choose a new password", type: "recovery" },
    note: "The link works once. If it wasn&rsquo;t you, ignore this email and your password stays as it is.",
  },
  {
    file: "reauthentication.html", name: "Reauthentication", purpose: "A code to confirm it’s you",
    subject: "Your code for Nosca",
    preheader: "Enter it in Nosca to confirm it’s you.",
    title: "Confirm it&rsquo;s you",
    body: ["Enter this code in Nosca to continue."],
    code: true,
    note: "The code works once. If you didn&rsquo;t ask for it, change your password: on Nosca&rsquo;s sign-in page, choose Forgot password?",
  },
];

/* the dark appearance and the narrow phone: classes the inline design carries, and nothing a mail app needs */
const STYLE_BASE = `
  body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
  table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
  img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
  a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; font-size: inherit !important; font-family: inherit !important; font-weight: inherit !important; line-height: inherit !important; }
  @media screen {
    .n-serif { font-family: ${FRAUNCES} !important; }
    .n-sans { font-family: ${PHONE} !important; }
    .n-code { font-family: ${FIGURES} !important; font-variant-numeric: lining-nums tabular-nums; }
  }
  @media only screen and (max-width: 600px) {
    .n-outer { padding: 20px 12px 36px 12px !important; }
    .n-band { padding: 34px 20px 28px 20px !important; }
    .n-main { padding: 32px 24px 4px 24px !important; }
    .n-tail { padding: 24px 24px 30px 24px !important; }
    .n-h { font-size: 30px !important; line-height: 36px !important; }
    .n-code { font-size: 34px !important; letter-spacing: 0.14em !important; }
  }`;
const STYLE_DARK = `
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (prefers-color-scheme: dark) {
    .n-page { background-color: ${D.page} !important; }
    .n-card { background-color: ${D.card} !important; border-color: ${D.edge} !important; }
    .n-h, .n-strong { color: ${D.ink} !important; }
    .n-body { color: ${D.sub} !important; }
    .n-small, .n-foot { color: ${D.faint} !important; }
    .n-rule { background-color: ${C.goldPin} !important; }
    .n-hair { background-color: ${D.hair} !important; }
    .n-key { background-color: ${D.key} !important; border-bottom-color: ${D.keyLedge} !important; }
    .n-keytext { color: ${D.keyText} !important; }
    .n-link, .n-foot a { color: ${D.link} !important; }
    .n-codebox { background-color: ${D.codeGround} !important; border-color: ${D.edge} !important; }
    .n-code { color: ${D.ink} !important; }
  }`;
const STYLE_OUTLOOK = `
  [data-ogsb] .n-page { background-color: ${D.page} !important; }
  [data-ogsb] .n-card { background-color: ${D.card} !important; }
  [data-ogsb] .n-band { background-color: ${C.green} !important; }
  [data-ogsb] .n-key { background-color: ${D.key} !important; }
  [data-ogsc] .n-h, [data-ogsc] .n-strong, [data-ogsc] .n-code { color: ${D.ink} !important; }
  [data-ogsc] .n-body { color: ${D.sub} !important; }
  [data-ogsc] .n-small, [data-ogsc] .n-foot { color: ${D.faint} !important; }
  [data-ogsc] .n-keytext { color: ${D.keyText} !important; }
  [data-ogsc] .n-word { color: ${C.onGreen} !important; }`;

const para = (html, first) =>
  `              <p class="n-sans n-body" style="margin:${first ? 22 : 16}px 0 0 0; font-family:${SANS}; font-size:17px; line-height:27px; color:${C.sub}; mso-line-height-rule:exactly;">${html}</p>`;

function keyBlock(e) {
  if (e.code) {
    return `              <p class="n-sans n-small" style="margin:28px 0 8px 0; font-family:${SANS}; font-size:14px; line-height:20px; color:${C.faint}; mso-line-height-rule:exactly;">Your code is</p>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="border-collapse:separate;">
                <tr>
                  <td class="n-codebox" align="center" bgcolor="${C.codeGround}" style="background-color:${C.codeGround}; border:1px solid ${C.edge}; border-radius:14px; padding:16px 26px 16px 32px;">
                    <span class="n-code" style="display:block; font-family:${SANS}; font-size:40px; line-height:48px; font-weight:400; letter-spacing:0.18em; color:${C.ink}; mso-line-height-rule:exactly;">{{ .Token }}</span>
                  </td>
                </tr>
              </table>`;
  }
  if (!e.key) return "";
  const href = e.key.href || link(e.key.type);
  return `              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:32px 0 0 0; border-collapse:separate;">
                <tr>
                  <td class="n-key" align="center" bgcolor="${C.green}" style="background-color:${C.green}; border-radius:14px; border-bottom:4px solid ${C.greenDeep}; mso-padding-alt:15px 30px;">
                    <a class="n-sans n-keytext" href="${href}" target="_blank" rel="noopener" style="display:inline-block; padding:15px 30px; font-family:${SANS}; font-size:17px; line-height:22px; font-weight:600; color:${C.onGreen}; text-decoration:none; border-radius:14px; mso-line-height-rule:exactly;">${e.key.label}</a>
                  </td>
                </tr>
              </table>`;
}

/* the link written out under the key: for a one-time link only (an email whose key goes somewhere fixed, or with no
   key, has nothing to copy) */
const hasTail = (e) => !e.code && !!e.key && !e.key.href;
function tail(e) {
  if (!hasTail(e)) return "";
  const href = link(e.key.type);
  return `
          <tr>
            <td class="n-tail" style="padding:28px 40px 34px 40px;">
              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                <tr><td class="n-hair" height="1" bgcolor="${C.hair}" style="height:1px; line-height:1px; font-size:1px; background-color:${C.hair}; mso-line-height-rule:exactly;">&nbsp;</td></tr>
              </table>
              <p class="n-sans n-small" style="margin:22px 0 0 0; font-family:${SANS}; font-size:13px; line-height:20px; color:${C.faint}; mso-line-height-rule:exactly;">If the button doesn&rsquo;t work, copy this link into your browser:</p>
              <p class="n-sans" style="margin:6px 0 0 0; font-family:${SANS}; font-size:13px; line-height:20px; word-break:break-all; overflow-wrap:anywhere; mso-line-height-rule:exactly;"><a class="n-link" href="${href}" target="_blank" rel="noopener" style="color:${C.sub}; text-decoration:none; word-break:break-all;">${href}</a></p>
            </td>
          </tr>`;
}

/* the line under the key: who may ignore it, or what to do if it was not you; the card's last line when no link follows */
const note = (e) => e.note
  ? `              <p class="n-sans n-small" style="margin:28px 0 ${hasTail(e) ? 0 : 36}px 0; font-family:${SANS}; font-size:14px; line-height:22px; color:${C.faint}; mso-line-height-rule:exactly;">${e.note}</p>`
  : `              <div style="height:${hasTail(e) ? 0 : 36}px; line-height:${hasTail(e) ? 0 : 36}px; font-size:1px;">&nbsp;</div>`;

/* the preview line a mail app shows beside the subject, and room after it so nothing of the email follows it in */
const preheader = (text) =>
  `<div style="display:none; font-size:1px; line-height:1px; max-height:0; max-width:0; opacity:0; overflow:hidden; mso-hide:all;">${text}${"&nbsp;&zwnj;".repeat(40)}</div>`;

/** One email, whole, as Supabase is given it. */
export function render(e) {
  const plainTitle = e.subject;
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
<title>${plainTitle}</title>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;1,9..144,400&amp;display=swap" rel="stylesheet">
<style>${STYLE_BASE}
</style>
<style>${STYLE_DARK}
</style>
<style>${STYLE_OUTLOOK}
</style>
</head>
<body class="n-page" style="margin:0; padding:0; width:100%; background-color:${C.page}; -webkit-font-smoothing:antialiased;">
${preheader(e.preheader)}
<div role="article" aria-roledescription="email" aria-label="${plainTitle}" lang="en" dir="ltr" class="n-page" style="margin:0; padding:0; background-color:${C.page};">
<table role="presentation" class="n-page" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${C.page}" style="width:100%; background-color:${C.page};">
  <tr>
    <td class="n-outer" align="center" valign="top" style="padding:40px 16px 48px 16px;">
      <table role="presentation" class="n-wrap" width="560" border="0" cellpadding="0" cellspacing="0" style="width:100%; max-width:560px;">
        <tr>
          <td>
        <table role="presentation" class="n-card" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${C.card}" style="width:100%; background-color:${C.card}; border:1px solid ${C.edge}; border-radius:20px; border-collapse:separate; box-shadow:0 1px 2px rgba(10,35,28,0.06), 0 18px 36px -18px rgba(10,35,28,0.22);">
          <tr>
            <td class="n-band" align="center" valign="top" bgcolor="${C.green}" style="background-color:${C.green}; border-radius:19px 19px 0 0; padding:40px 24px 32px 24px;">
              <img src="{{ .SiteURL }}/email/mark.png" srcset="{{ .SiteURL }}/email/mark@2x.png 2x" width="64" height="40" alt="Nosca" style="display:block; margin:0 auto; width:64px; height:40px; border:0; outline:none; text-decoration:none; font-family:${SERIF}; font-size:14px; line-height:40px; color:${C.onGreen}; text-align:center;">
              <p class="n-sans n-word" aria-hidden="true" style="margin:16px 0 0 0; padding:0 0 0 0.42em; font-family:${SANS}; font-size:12px; line-height:12px; font-weight:500; letter-spacing:0.42em; color:${C.onGreen}; mso-line-height-rule:exactly;">NOSCA</p>
            </td>
          </tr>
          <tr>
            <td class="n-main" align="left" valign="top" style="padding:40px 40px 4px 40px;">
              <h1 class="n-serif n-h" style="margin:0; font-family:${SERIF}; font-size:34px; line-height:40px; font-weight:400; letter-spacing:-0.02em; color:${C.ink}; mso-line-height-rule:exactly;">${e.title}</h1>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:20px 0 0 0;">
                <tr><td class="n-rule" width="32" height="2" bgcolor="${C.gold}" style="width:32px; height:2px; line-height:2px; font-size:2px; background-color:${C.gold}; mso-line-height-rule:exactly;">&nbsp;</td></tr>
              </table>
${e.body.map((h, i) => para(h, i === 0)).join("\n")}
${keyBlock(e)}
${note(e)}
            </td>
          </tr>${tail(e)}
        </table>
          </td>
        </tr>
        <tr>
          <td class="n-foot" align="center" style="padding:28px 24px 0 24px;">
            <p class="n-sans n-foot" style="margin:0; font-family:${SANS}; font-size:13px; line-height:20px; color:${C.faint}; mso-line-height-rule:exactly;">Nosca &middot; From the Irish <i class="n-serif" lang="ga" style="font-family:${SERIF}; font-style:italic;">nascadh</i>, linking.</p>
            <p class="n-sans n-foot" style="margin:4px 0 0 0; font-family:${SANS}; font-size:13px; line-height:20px; color:${C.faint}; mso-line-height-rule:exactly;">Questions? Write to <a href="mailto:info@nosca.ie" style="color:${C.sub}; text-decoration:underline;">info@nosca.ie</a></p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</div>
</body>
</html>
`;
}

/** The plain words of an email (its subject, its sentences, its key), for a page that shows them as text. */
export const plain = (html) => html.replace(/<[^>]+>/g, "").replace(/&rsquo;/g, "’").replace(/&amp;/g, "&").replace(/&middot;/g, "·").replace(/&nbsp;/g, " ");

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "email");
  for (const e of EMAILS) {
    const html = render(e);
    writeFileSync(join(dir, e.file), html);
    console.log(`wrote supabase/email/${e.file}  ${html.length} bytes  · ${e.name} · "${e.subject}"`);
  }
}
