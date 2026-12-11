# The sign-up and reset emails

Nosca's own versions of the only two emails the app sends. Supabase sends both, and until these are pasted in it sends its defaults ("Confirm your signup … Follow this link to confirm your user").

## To do, once

1. In Supabase, open **Authentication › Emails › Templates** ([direct link](https://supabase.com/dashboard/project/_/auth/templates)).
2. **Confirm signup.** Subject: `Confirm your email for Nosca`. Message body: replace everything with the whole of [`confirm-signup.html`](confirm-signup.html). Save.
3. **Reset password.** Subject: `Reset your Nosca password`. Message body: the whole of [`reset-password.html`](reset-password.html). Save.
4. Keep `{{ .ConfirmationURL }}` exactly as written. It appears three times in each file: once in the key, twice in the link printed under it. It carries the app's own way back, so sign-up and reset work exactly as they do now.
5. Set a real sender on your own domain under **Authentication › Emails › SMTP Settings** ([direct link](https://supabase.com/dashboard/project/_/auth/smtp)). You need an email service's host, port, username and password; the sender email is an address on your domain, and the sender name is Nosca. Set up SPF, DKIM and DMARC for the domain with that service. Until this is done, Supabase's built-in test mailer sends a couple of emails an hour and delivers poorly (CLAUDE.md, 28 November). Supabase's own guide ("Send emails with custom SMTP") adds that it sends only to members of the project's team.
6. Once the sender is set, Supabase allows 30 emails an hour. If a busy sign-up day needs more, raise it under **Authentication › Rate Limits**.
7. Send yourself one of each, and open them on your phone. Sign up with a spare address, then use Forgot password on the sign-in screen.

## Good to know

- **The mark** loads from `https://nosca.netlify.app/email/mark.png` (`public/email/mark.png` here), which ships with the app's next deploy. Until then, and wherever a mail app blocks pictures, "Nosca" shows in its place. The heading and the key still say everything.
- **How long a link lasts** is set under **Authentication › Providers › Email › Email OTP Expiration**. Supabase's default is 3600 seconds, one hour. The emails don't say it. Add a line such as "The link works for an hour." only once you have checked the setting.
- **Only these two.** The app never sends a magic link, an invitation or an email change, so Supabase's other templates can stay as they are. Resend, on the screen after sign-up, sends Confirm signup again.
- **Outlook.** Supabase fills a template with Go's html/template, which removes HTML comments, so nothing here relies on Outlook's conditional comments. The key is a padded table cell, so it shows everywhere. In Outlook on Windows its corners are square.
- **The picture** is `src/assets/mark-cast.webp` with its side margins cut away (195 × 150, shown at 52 × 40), so the rings stand on the text's left edge. To remake it: `ffmpeg -i src/assets/mark-cast.webp -vf format=rgba,crop=195:150:22:0 -pred mixed -compression_level 9 public/email/mark.png`
