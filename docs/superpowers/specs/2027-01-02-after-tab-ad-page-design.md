# "After" tab: ClickAdilla pop-under landing page

Date: 2027-01-02. Status: choices agreed with Gladwyn ("all recommended").

**Later the same day:** the email box is off the page (Gladwyn: "remove the email feature from the page for now")
until the friend who owns untempted.org adds the three Resend records for `updates.untempted.org`. The table and the
function stay deployed. Reverting the commit "After page: email box off for now" brings the box and the privacy
line back.

## What it is

A page at `untempted.org/after`, bought as a ClickAdilla pop-under. The pop-under opens behind the porn tab, so people
see the page when they close that tab, usually right after. The page gives them two ways in:

1. **Start now**: one button to the site (`/`), where the signed-out welcome screen and the quiz already begin.
2. **Later, by email**: type an address and get one email with the link.

The mockup Gladwyn sent (2027-01-02) is a guide for the look, not something to copy exactly: dark page, Anton
headline with one word in purple, one big purple button, a small email row under it.

## Page

- `quitp-app/after.html`, `quitp-app/after.css`, `quitp-app/js/after.js`. It stands alone like `purity-test.html`:
  none of the app's scripts, so it loads fast. It uses the site's own fonts (Anton, Nunito, Geist) and colours
  (`#08080c` background, `#7b45ee` purple).
- Top bar with the wordmark (the site is a website; no phone frame).
- Headline in the "leave this tab open" idea, one line of copy that says porn directly, and one small row of 30
  dashes with the first one lit ("Day 1 of 30"). It shows the plan and adds no extra decoration.
- Main button → `/`. A small line under it says the plan starts with a short quiz.
- "Not now? Email it to yourself": an email field and a Send button. A line says what the subject will be, so people
  know nothing on their lock screen will say porn. Once sent, the form is swapped for "Sent. Look for …".
- Works on phones first and on a desktop pop-under window too. Quick or no motion (no fades or particles).

## Email

- **Provider: Resend** (free tier: 100 a day, 3,000 a month). The subdomain `updates.untempted.org` is verified in
  Resend (three records at Namecheap, added by the friend who owns the domain), so spam reports from ad traffic stay
  off the team's Google mail on `untempted.org`. The API key is kept as the Supabase secret
  `RESEND_API_KEY` and in `.env.local`, moved without being shown, as in the clipboard rule.
- **Supabase function `after-email`** (`verify_jwt = false`: no account exists yet). It takes `{ email, website }`:
  `website` is a hidden field that a person never fills in, so a bot that fills it gets a fake "sent".
  - The address is trimmed, lower-cased and checked (the shape and at most 254 characters). If it fails: `bad_email`.
  - Each address gets at most one email a day. A repeat returns `sent` without sending, so the page never shows
    whether an address is already on the list.
  - Each IP address gets at most 5 in an hour (`slow_down`). Only a hash of the IP is stored.
  - Each request saves a row, then calls Resend; a failure gives `send_failed` and the row says `sent = false`.
- **Table `public.after_emails`** (`id`, `email`, `source`, `ip_hash`, `sent`, `created_at`). Row-level security
  is on with no policies, so only the function (service role) can read or write it. The addresses are kept so
  the ad can be counted and people followed up later.
- **The email**: from `Untempted <hello@updates.untempted.org>`, replies go to `CONTACT_EMAIL`. Subject: "The link you saved
  for later" (discreet). Inside it is direct: it names porn, has one button to `https://untempted.org/`, and says
  why the reader got it. It has an HTML part and a plain-text part.
- The privacy page gets one line: an address typed on this page is kept to send the link and may get a later
  email from Untempted.

## Out of scope now

Conversion tracking back to ClickAdilla (postbacks), follow-up emails and their unsubscribe link, and A/B headlines.

## Checks

- Headless Chrome screenshots at the phone sizes in the memory notes and at a desktop window size, then the page
  opened in a new tab of Gladwyn's Chrome.
- `deno check` on the function. Throwaway sends to Resend's test address `delivered@resend.dev`, then check
  the row and the limits (repeat address, six from one IP, the hidden field).
- Nothing is deployed and `main` is not touched without Gladwyn's go-ahead. The migration and function deploy get
  `--yes` only after approval.
